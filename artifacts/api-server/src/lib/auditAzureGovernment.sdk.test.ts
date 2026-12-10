/** Real Azure crypto SDK and pipeline, intercepted transport. No live identity/HSM or FIPS acceptance. */
import { afterEach, expect, it, vi } from "vitest";
import { createHash, createHmac } from "node:crypto";
const wire = vi.hoisted(() => ({ requests: [] as any[], errors: [] as string[], secret: "public-azure-sdk-transport-fixture" }));
vi.mock("@azure/identity", () => ({ ManagedIdentityCredential: class {
  async getToken() { return { token: "fixture." + Buffer.from('{"tid":"11111111-1111-4111-8111-111111111111"}').toString("base64url") + ".fixture",
    expiresOnTimestamp: Date.now() + 3600000 }; }
} }));
vi.mock("@azure/keyvault-keys", async importOriginal => {
  const sdk = await importOriginal<typeof import("@azure/keyvault-keys")>();
  return { ...sdk, CryptographyClient: class extends sdk.CryptographyClient {
    override async sign(...args: Parameters<InstanceType<typeof sdk.CryptographyClient>["sign"]>) {
      try { return await super.sign(...args); }
      catch (error) { wire.errors.push((error as Error).stack ?? String(error)); throw error; }
    }
    constructor(uri: string, credential: any, options: any) {
      super(uri, credential, { ...options, httpClient: {
        async sendRequest(request: any) {
          wire.requests.push({ url: request.url, method: request.method, body: request.body });
          const reply = (status: number, body: unknown, challenge?: string) => ({ request, status, headers: {
            get: (name: string) => name.toLowerCase() === "www-authenticate" ? challenge :
              name.toLowerCase() === "content-type" ? "application/json" : undefined,
            toJSON: () => ({ "content-type": "application/json", ...(challenge ? { "www-authenticate": challenge } : {}) }),
          } as any, bodyAsText: JSON.stringify(body) });
          if (request.method === "GET") return reply(403, { error: { code: "Forbidden", message: "metadata access not granted" } });
          if (!request.body) return reply(401, {}, 'Bearer authorization="https://login.microsoftonline.us/11111111-1111-4111-8111-111111111111", resource="https://managedhsm.usgovcloudapi.net"');
          const body = JSON.parse(request.body);
          if (request.url.includes("/sign?")) {
            const value = createHmac("sha384", wire.secret).update(Buffer.from(body.value, "base64url")).digest("base64url");
            return reply(200, { kid: uri, value });
          }
          const expected = createHmac("sha384", wire.secret).update(Buffer.from(body.digest, "base64url")).digest("base64url");
          return reply(200, { value: body.value === expected });
        },
      } });
    }
  } };
});
import { signPayload, verifyPayload } from "./auditKeyAuthority.js";
afterEach(() => { vi.unstubAllEnvs(); wire.requests.length = 0; });
it("sends exact HS384 message bytes to a pinned Government version using the real SDK without metadata-read permission", async () => {
  const uri = "https://fixture-sdk.managedhsm.usgovcloudapi.net/keys/audit/" + "a".repeat(32);
  vi.stubEnv("AUDIT_KEY_AUTHORITY", "azure-government-hsm"); vi.stubEnv("AUDIT_AZURE_GOV_ENABLED", "1");
  vi.stubEnv("AUDIT_AZURE_GOV_KEY_VERSION", uri); vi.stubEnv("AUDIT_AZURE_GOV_TENANT_ID", "11111111-1111-4111-8111-111111111111");
  vi.stubEnv("AUDIT_AZURE_GOV_VERIFY_KEY_VERSIONS", "[]"); vi.stubEnv("AUDIT_AZURE_GOV_MANAGED_IDENTITY_CLIENT_ID", "");
  vi.stubEnv("ENCLAVE_OFFLINE", "0");
  const payload = '{"exact":"raw canonical message"}', signed = await signPayload(payload);
  expect(signed.ok, wire.errors.join("; ")).toBe(true);
  expect(signed.mac).toBe("1:" + createHmac("sha384", wire.secret).update(payload).digest("hex"));
  const sign = wire.requests.find(row => row.url.includes("/sign?") && row.body);
  const destination = new URL(sign.url);
  expect(destination.origin + destination.pathname).toBe(uri + "/sign");
  expect(destination.searchParams.get("api-version")).toBe("2025-07-01");
  const body = JSON.parse(sign.body);
  expect(body.alg).toBe("HS384"); expect(Buffer.from(body.value, "base64url").toString()).toBe(payload);
  const id = "azure-gov-hsm:HS384:" + createHash("sha256").update(uri).digest("hex");
  expect((await verifyPayload(payload, id, signed.mac!)).ok).toBe(true);
  expect((await verifyPayload(payload + "tampered", id, signed.mac!)).ok).toBe(false);
});
