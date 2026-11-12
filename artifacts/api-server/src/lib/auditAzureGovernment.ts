// Optional audit-envelope MAC provider only. No AUR migration, provisioning or key export.
import { createHash } from "node:crypto";
import type { MacOutcome } from "./auditKeyAuthority.js";

const PREFIX = "azure-gov-hsm:HS384:";
const DEADLINE_MS = 10000;
const MAX_PAYLOAD_BYTES = 4096;
const VERSION_URL = /^https:\/\/[a-z0-9](?:[a-z0-9-]{1,22}[a-z0-9])?\.managedhsm\.usgovcloudapi\.net\/keys\/[A-Za-z0-9-]{1,127}\/[a-f0-9]{32}$/;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const unavailable = (reason: string): MacOutcome => ({ ok: false, cmvpValidated: false, reason });
function keyIdentity(version: string) {
  return PREFIX + createHash("sha256").update(version, "utf8").digest("hex");
}
function configuration() {
  if (process.env.AUDIT_AZURE_GOV_ENABLED !== "1") throw new Error("Azure Government audit adapter is disabled");
  if (process.env.ENCLAVE_OFFLINE === "1") throw new Error("Azure Government audit adapter is not permitted in offline enclave mode");
  const current = process.env.AUDIT_AZURE_GOV_KEY_VERSION;
  const tenant = process.env.AUDIT_AZURE_GOV_TENANT_ID;
  const clientId = process.env.AUDIT_AZURE_GOV_MANAGED_IDENTITY_CLIENT_ID;
  if (!current || !VERSION_URL.test(current) || !tenant || !UUID.test(tenant) || (clientId && !UUID.test(clientId)))
    throw new Error("Azure Government audit key version or managed identity configuration is invalid");
  const raw = process.env.AUDIT_AZURE_GOV_VERIFY_KEY_VERSIONS ?? "[]";
  let history: unknown;
  try { if (raw.length > 65536) throw new Error(); history = JSON.parse(raw); }
  catch { throw new Error("Azure Government historical key configuration is invalid"); }
  if (!Array.isArray(history) || history.length > 128 || history.some(value => typeof value !== "string" || !VERSION_URL.test(value)))
    throw new Error("Azure Government historical key configuration is invalid");
  const versions = [current, ...history] as string[];
  if (new Set(versions).size !== versions.length) throw new Error("Azure Government key versions must be distinct");
  return { current, tenant, clientId, versions: new Map(versions.map(value => [keyIdentity(value), value])) };
}
export function azureGovernmentIdentity() {
  try { return { keyId: keyIdentity(configuration().current) }; }
  catch (error) { return { keyId: "azure-gov-hsm:unavailable", unavailable: (error as Error).message }; }
}
export function azureGovernmentStatus() {
  const identity = azureGovernmentIdentity();
  return { authority: "azure-government-hsm" as const, configured: !identity.unavailable,
    potentialCmvpValidated: false,
    note: identity.unavailable ?? "Azure Government audit adapter configured; live service/module qualification is not established. Managed identity only; approved network egress is required. Covers audit envelopes, not AUR receipts or offline verification." };
}
export function isAzureGovernmentIdentity(value: string) { return value.startsWith("azure-gov-hsm:"); }

/** A stored identity is resolved only against protected configuration, never used as a URL. */
export async function azureGovernmentMac(payload: string, identity: string, mac?: string): Promise<MacOutcome> {
  let config: ReturnType<typeof configuration>;
  try { config = configuration(); } catch (error) { return unavailable((error as Error).message); }
  const version = config.versions.get(identity);
  if (!version) return unavailable("Azure Government key identity is not in the approved version registry");
  if (mac === undefined && identity !== keyIdentity(config.current))
    return unavailable("Azure Government signing identity changed; no MAC was accepted");
  if (Buffer.byteLength(payload, "utf8") > MAX_PAYLOAD_BYTES)
    return unavailable("Azure Government audit payload exceeds the 4096-byte adapter limit");
  if (mac !== undefined && !/^1:[a-f0-9]{96}$/.test(mac))
    return unavailable("Malformed Azure Government HS384 MAC");
  const controller = new AbortController();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const operation = (async (): Promise<MacOutcome> => {
      const [{ CryptographyClient }, { ManagedIdentityCredential }] = await Promise.all([
        import("@azure/keyvault-keys"), import("@azure/identity"),
      ]);
      if (controller.signal.aborted) throw new Error();
      // No DefaultAzureCredential: no developer CLI, environment-secret or public-cloud fallback.
      const managed = new ManagedIdentityCredential(config.clientId ? { clientId: config.clientId } : {});
      const credential = {
        async getToken(scopes: string | string[], options?: Parameters<typeof managed.getToken>[1]) {
          const token = await managed.getToken(scopes, options);
          if (!token || controller.signal.aborted) throw new Error("Managed identity unavailable");
          // Tenant guard on the SDK-issued token; the HSM validates its signature and authorization.
          const claims = JSON.parse(Buffer.from(token.token.split(".")[1], "base64url").toString("utf8"));
          if (typeof claims.tid !== "string" || claims.tid.toLowerCase() !== config.tenant.toLowerCase())
            throw new Error("Managed identity tenant mismatch");
          return token;
        },
      };
      const client = new CryptographyClient(version, credential, {
        serviceVersion: "2025-07-01", retryOptions: { maxRetries: 0 }, redirectOptions: { maxRetries: 0 },
      });
      const bytes = Buffer.from(payload, "utf8");
      // signData/verifyData pre-hash input. HMAC must receive the exact canonical message bytes.
      if (mac === undefined) {
        const signed = await client.sign("HS384", bytes, { abortSignal: controller.signal });
        if (signed.keyID !== version || signed.algorithm !== "HS384" || signed.result?.length !== 48)
          return unavailable("Azure Government returned an unexpected key version, algorithm or MAC");
        return { ok: true, mac: "1:" + Buffer.from(signed.result).toString("hex"),
          algName: "HMAC-SHA384", cmvpValidated: false };
      }
      const verified = await client.verify("HS384", bytes, Buffer.from(mac.slice(2), "hex"), { abortSignal: controller.signal });
      if (verified.keyID !== version) return unavailable("Azure Government verification key version did not match");
      return { ok: verified.result === true, algName: "HMAC-SHA384", cmvpValidated: false };
    })();
    return await Promise.race([operation, new Promise<MacOutcome>(resolve => {
      timeout = setTimeout(() => { controller.abort(); resolve(unavailable("Azure Government audit operation timed out")); }, DEADLINE_MS);
      timeout.unref();
    })]);
  } catch {
    // Never echo SDK errors: they can contain token, request, tenant or private payload details.
    return unavailable("Azure Government audit operation failed; no local fallback was attempted");
  } finally { if (timeout) clearTimeout(timeout); controller.abort(); }
}
