import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { hubIntelligenceMode } from "./hubIntelligencePolicy.js";

export const GP_READ_CONTRACT_VERSION = "gp-readonly-v2" as const;
export const GP_READ_SERVICES = [
  "manifest",
  "governance",
  "ot-intelligence",
  "pcm-telemetry",
  "portfolio",
  "security-overview",
  "security-alerts",
  "security-capabilities",
  "compliance-posture",
  "threat-intelligence",
] as const;

export type GpReadService = (typeof GP_READ_SERVICES)[number];
export type GpReadProtocol = "legacy-hmac" | typeof GP_READ_CONTRACT_VERSION;
export type GpReadErrorOrigin = "upstream" | "configuration";
export type GpReadResult =
  | { ok: true; status: 200; body: unknown }
  | {
      ok: false;
      status: number;
      body: {
        error: string;
        origin: GpReadErrorOrigin;
        endpoint: GpReadService | "unknown";
        upstreamStatus?: number;
        readOnly: true;
      };
    };

export interface GpReadSuccess {
  contractVersion: typeof GP_READ_CONTRACT_VERSION;
  service: GpReadService;
  tenantId: string;
  generatedAt: string;
  readOnly: true;
  data: Record<string, unknown>;
}

const BASE_URL = "https://gpcybersecurity.com";
const MAX_RESPONSE_BYTES = 1024 * 1024;
const TIMEOUT_MS = 10_000;
const EMPTY_BODY_SHA256 = createHash("sha256").update("").digest("hex");
export const GP_LEGACY_SERVICES = [
  "manifest",
  "governance",
  "ot-intelligence",
  "pcm-telemetry",
  "portfolio",
] as const satisfies readonly GpReadService[];
export const GP_V2_ONLY_SERVICES = [
  "security-overview",
  "security-alerts",
  "security-capabilities",
  "compliance-posture",
  "threat-intelligence",
] as const satisfies readonly GpReadService[];

export function gpReadPath(service: GpReadService, protocol: GpReadProtocol = GP_READ_CONTRACT_VERSION): string {
  return protocol === "legacy-hmac" && GP_LEGACY_SERVICES.includes(service as (typeof GP_LEGACY_SERVICES)[number])
    ? `/api/relay/${service}`
    : `/api/relay/read-v2/${service}`;
}

export function gpLegacyRequestSignature(key: string, path: string, timestamp: string): string {
  return createHmac("sha256", key).update(`GET\n${path}\n${timestamp}`).digest("hex");
}

export function gpReadRequestSignature(input: {
  key: string;
  path: string;
  timestamp: string;
  nonce: string;
  keyId: string;
  tenantId: string;
  relayId: string;
}): string {
  const canonical = [
    "GP-READ-V2",
    "GET",
    input.path,
    EMPTY_BODY_SHA256,
    input.timestamp,
    input.nonce,
    input.keyId,
    input.tenantId,
    input.relayId,
  ].join("\n");
  return createHmac("sha256", input.key).update(canonical).digest("hex");
}

export function gpReadResponseSignature(input: {
  key: string;
  status: number;
  path: string;
  rawResponseBytes: Uint8Array;
  requestTimestamp: string;
  requestNonce: string;
  keyId: string;
  tenantId: string;
  relayId: string;
}): string {
  const responseHash = createHash("sha256").update(input.rawResponseBytes).digest("hex");
  const canonical = [
    "GP-READ-RESPONSE-V2",
    input.status.toString(),
    input.path,
    responseHash,
    input.requestTimestamp,
    input.requestNonce,
    input.keyId,
    input.tenantId,
    input.relayId,
  ].join("\n");
  return createHmac("sha256", input.key).update(canonical).digest("hex");
}

function equalHexSignature(actual: string | null, expected: string): boolean {
  if (!actual || !/^[a-f0-9]{64}$/i.test(actual)) return false;
  const actualBytes = Buffer.from(actual, "hex");
  const expectedBytes = Buffer.from(expected, "hex");
  return actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes);
}

function errorResult(
  service: GpReadService | "unknown",
  status: number,
  error: string,
  origin: GpReadErrorOrigin,
  upstreamStatus?: number,
): GpReadResult {
  return {
    ok: false,
    status,
    body: {
      error,
      origin,
      endpoint: service,
      ...(upstreamStatus === undefined ? {} : { upstreamStatus }),
      readOnly: true,
    },
  };
}

function isGpReadService(value: unknown): value is GpReadService {
  return typeof value === "string" && GP_READ_SERVICES.includes(value as GpReadService);
}

function asciiSafeHeaderValue(value: string): boolean {
  return value.length > 0 && /^[\x21-\x7e]+$/.test(value);
}

export function isGpReadSigningKeyConfigured(): boolean {
  const selectedKey = process.env.GP_RELAY_READ_SIGNING_KEY;
  return Boolean(selectedKey?.trim());
}

function parsePayload(
  raw: Uint8Array,
  service: GpReadService,
  tenantId: string,
): GpReadSuccess | null {
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw));
  } catch {
    return null;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const payload = value as Record<string, unknown>;
  if (
    payload.contractVersion !== GP_READ_CONTRACT_VERSION ||
    payload.service !== service ||
    payload.tenantId !== tenantId ||
    payload.readOnly !== true ||
    typeof payload.generatedAt !== "string" ||
    !Number.isFinite(Date.parse(payload.generatedAt)) ||
    !payload.data ||
    typeof payload.data !== "object" ||
    Array.isArray(payload.data)
  ) {
    return null;
  }
  return payload as unknown as GpReadSuccess;
}

async function readBoundedBody(response: Response): Promise<Uint8Array | null> {
  if (!response.body) return new Uint8Array();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export async function readGpService(
  service: GpReadService,
  fetchImpl: typeof fetch = fetch,
  options: { qualificationV2Probe?: boolean } = {},
): Promise<GpReadResult> {
  if (!isGpReadService(service)) {
    return errorResult("unknown", 503, "gp_relay_configuration_unavailable", "configuration");
  }
  const hubMode = hubIntelligenceMode();
  const allInOneHub = hubMode !== "existing-policy";
  if (allInOneHub) {
    if (hubMode === "offline") {
      return errorResult(service, 503, "gp_relay_offline_local_mode", "configuration");
    }
    if (hubMode !== "opportunistic") {
      return errorResult(service, 503, "gp_relay_configuration_unavailable", "configuration");
    }
  }
  const key = process.env.GP_RELAY_READ_SIGNING_KEY ?? "";
  const relayId = process.env.GP_RELAY_ID ?? "";
  const keyId = process.env.GP_RELAY_READ_KEY_ID || "kojie-relay-read";
  const tenantId = process.env.GP_RELAY_READ_TENANT_ID || "kojie.works";
  if (options.qualificationV2Probe && service !== "security-capabilities") {
    return errorResult(service, 503, "gp_relay_configuration_unavailable", "configuration");
  }
  // An explicit read-only qualification probe does not migrate legacy feeds,
  // change configuration, fall back to another credential or enable a channel.
  const protocol = options.qualificationV2Probe ? GP_READ_CONTRACT_VERSION
    : process.env.GP_RELAY_READ_PROTOCOL || "legacy-hmac";
  const isLegacy = GP_LEGACY_SERVICES.includes(service as (typeof GP_LEGACY_SERVICES)[number]);
  if (protocol === "legacy-hmac" && GP_V2_ONLY_SERVICES.includes(service as (typeof GP_V2_ONLY_SERVICES)[number])) {
    return errorResult(service, 503, "gp_relay_receiver_upgrade_required", "configuration");
  }
  if (protocol !== "legacy-hmac" && protocol !== GP_READ_CONTRACT_VERSION) {
    return errorResult(service, 503, "gp_relay_configuration_unavailable", "configuration");
  }
  if (!key.trim() || (!isLegacy && !relayId.trim())) {
    return errorResult(service, 503, "gp_relay_configuration_unavailable", "configuration");
  }
  if (!isLegacy && (!asciiSafeHeaderValue(keyId) || !asciiSafeHeaderValue(tenantId) || !asciiSafeHeaderValue(relayId))) {
    return errorResult(service, 503, "gp_relay_configuration_unavailable", "configuration");
  }

  const path = gpReadPath(service, isLegacy ? "legacy-hmac" : GP_READ_CONTRACT_VERSION);
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const nonce = isLegacy ? "" : randomUUID();
  const signature = isLegacy
    ? gpLegacyRequestSignature(key, path, timestamp)
    : gpReadRequestSignature({ key, path, timestamp, nonce, keyId, tenantId, relayId });
  const controller = new AbortController();
  let timedOut = false;
  let rejectTimeout!: (error: Error) => void;
  const timeoutPromise = new Promise<never>((_, reject) => {
    rejectTimeout = reject;
  });
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
    rejectTimeout(new Error("timeout"));
  }, TIMEOUT_MS);
  try {
    const requestHeaders: Record<string, string> = isLegacy
      ? {
          "X-GP-Timestamp": timestamp,
          "X-GP-Signature": `sig=${signature}`,
          "X-Relay-ID": relayId,
          "Content-Type": "application/json",
        }
      : {
          Accept: "application/json",
          "X-GP-Protocol": GP_READ_CONTRACT_VERSION,
          "X-GP-Timestamp": timestamp,
          "X-GP-Nonce": nonce,
          "X-GP-Key-Id": keyId,
          "X-GP-Tenant-Id": tenantId,
          "X-Relay-ID": relayId,
          "X-GP-Signature": signature,
        };
    const response = await Promise.race([fetchImpl(`${BASE_URL}${path}`, {
      method: "GET",
      redirect: "manual",
      signal: controller.signal,
      headers: requestHeaders,
    }), timeoutPromise]);
    if (response.status >= 300 && response.status < 400) {
      void response.body?.cancel().catch(() => {});
      return errorResult(service, 502, "gp_relay_protocol_error", "upstream");
    }
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      const status = [401, 403, 404, 501].includes(response.status) ? response.status : 502;
      return errorResult(
        service,
        status,
        "gp_relay_upstream_rejected",
        "upstream",
        [401, 403, 404, 501].includes(response.status) ? response.status : undefined,
      );
    }
    const raw = await Promise.race([readBoundedBody(response), timeoutPromise]);
    if (raw === null) return errorResult(service, 502, "gp_relay_response_too_large", "upstream");
    const responseType = response.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
    if ((!isLegacy && response.status !== 200) || !response.ok || responseType !== "application/json") {
      return errorResult(service, 502, "gp_relay_protocol_error", "upstream");
    }
    if (isLegacy) {
      try {
        const payload: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw));
        if (
          !payload ||
          typeof payload !== "object" ||
          Array.isArray(payload) ||
          "error" in payload ||
          ("success" in payload && payload.success === false)
        ) {
          return errorResult(service, 502, "gp_relay_protocol_error", "upstream");
        }
        return { ok: true, status: 200, body: payload };
      } catch {
        return errorResult(service, 502, "gp_relay_protocol_error", "upstream");
      }
    }
    const expected = gpReadResponseSignature({
      key,
      status: response.status,
      path,
      rawResponseBytes: raw,
      requestTimestamp: timestamp,
      requestNonce: nonce,
      keyId,
      tenantId,
      relayId,
    });
    if (!equalHexSignature(response.headers.get("X-GP-Response-Signature"), expected)) {
      return errorResult(service, 502, "gp_relay_response_authentication_failed", "upstream");
    }
    const payload = parsePayload(raw, service, tenantId);
    if (!payload) return errorResult(service, 502, "gp_relay_protocol_error", "upstream");
    if (allInOneHub) {
      const age = Date.now() - Date.parse(payload.generatedAt);
      // Signed transport cannot make an old intelligence snapshot current.
      if (age < -60_000 || age > 10 * 60_000) {
        return errorResult(service, 502, "gp_relay_stale_intelligence", "upstream");
      }
    }
    return { ok: true, status: 200, body: payload };
  } catch {
    return errorResult(
      service,
      timedOut ? 504 : 502,
      timedOut ? "gp_relay_timeout" : "gp_relay_unreachable",
      "upstream",
    );
  } finally {
    clearTimeout(timeout);
  }
}