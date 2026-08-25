import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { Request } from "express";

const MAX_CLOCK_SKEW_SECONDS = 300;
const NONCE_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;
const KEY_ID_PATTERN = /^[A-Za-z0-9._-]{1,80}$/;
const SIGNATURE_PATTERN = /^[a-f0-9]{64}$/i;

export type RelayCallbackKey = {
  id: string;
  secret: string;
  service?: string;
  allowedTenants?: string[];
  allowedProjectIds?: number[];
};

export type VerifiedRelayCallback = {
  keyId: string;
  service: string;
  bodyDigest: string;
  nonce: string;
  timestamp: number;
  canonicalPath: string;
  allowedTenants: string[];
  allowedProjectIds: number[];
};

type RelayAuthFailure =
  | "relay_callback_auth_unconfigured"
  | "relay_callback_key_unknown"
  | "relay_callback_timestamp_invalid"
  | "relay_callback_timestamp_stale"
  | "relay_callback_nonce_invalid"
  | "relay_callback_signature_invalid"
  | "relay_callback_raw_body_missing";

export type RelayCallbackVerification =
  | { ok: true; value: VerifiedRelayCallback }
  | { ok: false; error: RelayAuthFailure };

/**
 * Configure RELAY_CALLBACK_KEY_RING as a JSON array:
 * [{"id":"gp-platform-2026-q3","secret":"...","service":"gpcybersecurity",
 *   "allowedTenants":["owner@example.com"],"allowedProjectIds":[42]}].
 * Old keys stay in the ring during the sender migration and are then removed.
 * GP_RELAY_JWT_SECRET remains a named, single-key compatibility fallback for
 * existing deployed relays; it is not used when an explicit ring is configured.
 */
export function configuredRelayCallbackKeys(env = process.env): RelayCallbackKey[] {
  const configured = env.RELAY_CALLBACK_KEY_RING?.trim();
  if (configured) {
    try {
      const parsed = JSON.parse(configured);
      if (!Array.isArray(parsed)) return [];
      return parsed.flatMap((entry): RelayCallbackKey[] => {
        if (!entry || typeof entry !== "object") return [];
        const { id, secret, service, allowedTenants, allowedProjectIds } = entry as Record<string, unknown>;
        if (typeof id !== "string" || !KEY_ID_PATTERN.test(id) || typeof secret !== "string" || secret.length < 32) return [];
        if (service !== undefined && (typeof service !== "string" || service.length > 80)) return [];
        const tenants = Array.isArray(allowedTenants) && allowedTenants.every(value => typeof value === "string" && value.length <= 320)
          ? allowedTenants.map(value => value.trim().toLowerCase()).filter(Boolean) : [];
        const projectIds = Array.isArray(allowedProjectIds) && allowedProjectIds.every(value => Number.isSafeInteger(value) && value > 0)
          ? allowedProjectIds : [];
        return [{ id, secret, service: service || "gpcybersecurity", allowedTenants: tenants, allowedProjectIds: projectIds }];
      });
    } catch {
      return [];
    }
  }
  const fallback = env.GP_RELAY_JWT_SECRET?.trim();
  const tenants = (env.RELAY_CALLBACK_ALLOWED_TENANTS ?? "").split(",").map(value => value.trim().toLowerCase()).filter(Boolean);
  return fallback && fallback.length >= 32
    ? [{ id: "gp-relay-jwt-v1", secret: fallback, service: "gpcybersecurity", allowedTenants: tenants, allowedProjectIds: [] }]
    : [];
}

export function relayCanonicalPath(req: Pick<Request, "originalUrl" | "baseUrl" | "path">): string {
  // originalUrl retains the signed query string and the /api mount prefix.
  return (req.originalUrl || `${req.baseUrl}${req.path}`).split("#", 1)[0];
}

export function relayBodyDigest(rawBody: Buffer): string {
  return createHash("sha256").update(rawBody).digest("hex");
}

export function relayCanonicalMessage(
  method: string,
  path: string,
  bodyDigest: string,
  timestamp: string,
  nonce: string,
  keyId: string,
): string {
  return `${method.toUpperCase()}\n${path}\n${bodyDigest}\n${timestamp}\n${nonce}\n${keyId}`;
}

function safeEqualHex(received: string, expected: string): boolean {
  if (!SIGNATURE_PATTERN.test(received) || received.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(received, "hex"), Buffer.from(expected, "hex"));
}

export function signRelayCallback(
  key: RelayCallbackKey,
  input: { method: string; path: string; rawBody: Buffer; timestamp: string; nonce: string },
): { bodyDigest: string; signature: string } {
  const bodyDigest = relayBodyDigest(input.rawBody);
  const message = relayCanonicalMessage(input.method, input.path, bodyDigest, input.timestamp, input.nonce, key.id);
  return { bodyDigest, signature: createHmac("sha256", key.secret).update(message).digest("hex") };
}

export function verifyRelayCallback(
  req: Pick<Request, "method" | "headers" | "originalUrl" | "baseUrl" | "path">,
  rawBody: Buffer | undefined,
  nowSeconds = Math.floor(Date.now() / 1000),
  keys = configuredRelayCallbackKeys(),
): RelayCallbackVerification {
  if (!keys.length) return { ok: false, error: "relay_callback_auth_unconfigured" };
  if (!rawBody) return { ok: false, error: "relay_callback_raw_body_missing" };
  const header = (name: string) => {
    const value = req.headers[name];
    return Array.isArray(value) ? value[0] : value;
  };
  const keyId = String(header("x-relay-key-id") ?? "");
  const timestampValue = String(header("x-relay-timestamp") ?? "");
  const nonce = String(header("x-relay-nonce") ?? "");
  const signature = String(header("x-relay-signature") ?? "");
  const key = keys.find(candidate => candidate.id === keyId);
  if (!key || !KEY_ID_PATTERN.test(keyId)) return { ok: false, error: "relay_callback_key_unknown" };
  if (!/^\d{10}$/.test(timestampValue)) return { ok: false, error: "relay_callback_timestamp_invalid" };
  const timestamp = Number(timestampValue);
  if (!Number.isSafeInteger(timestamp) || Math.abs(nowSeconds - timestamp) > MAX_CLOCK_SKEW_SECONDS) {
    return { ok: false, error: "relay_callback_timestamp_stale" };
  }
  if (!NONCE_PATTERN.test(nonce)) return { ok: false, error: "relay_callback_nonce_invalid" };
  const canonicalPath = relayCanonicalPath(req);
  const { bodyDigest, signature: expected } = signRelayCallback(key, {
    method: req.method,
    path: canonicalPath,
    rawBody,
    timestamp: timestampValue,
    nonce,
  });
  if (!safeEqualHex(signature, expected)) return { ok: false, error: "relay_callback_signature_invalid" };
  return {
    ok: true,
    value: {
      keyId: key.id, service: key.service ?? "gpcybersecurity", bodyDigest, nonce, timestamp, canonicalPath,
      allowedTenants: key.allowedTenants ?? [], allowedProjectIds: key.allowedProjectIds ?? [],
    },
  };
}