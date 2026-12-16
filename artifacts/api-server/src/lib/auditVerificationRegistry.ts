import { createHash } from "node:crypto";

interface VerificationKey {
  keyId: string;
  authority: "local" | "pqc";
  algorithms: string[];
  status: "active" | "retired" | "revoked";
  validFrom: string;
  validUntil: string;
  publicKey?: string;
  fingerprint?: string;
}

export type VerificationRegistry =
  | { configured: false }
  | { configured: true; valid: false; reason: string }
  | { configured: true; valid: true; digest: string; keys: Map<string, VerificationKey> };

export interface KeyTrustVerdict { trusted: boolean; reason: string }

function canonicalTime(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
}

export function readVerificationRegistry(
  raw = process.env.AUDIT_VERIFY_KEY_REGISTRY,
  expected = process.env.AUDIT_VERIFY_KEY_REGISTRY_SHA256,
): VerificationRegistry {
  if (!raw && !expected) return { configured: false };
  if (!raw || Buffer.byteLength(raw, "utf8") > 65536 || !expected || !/^[a-f0-9]{64}$/.test(expected)) {
    return { configured: true, valid: false, reason: "registry_input_unavailable" };
  }
  const digest = createHash("sha256").update(raw, "utf8").digest("hex");
  if (digest !== expected) return { configured: true, valid: false, reason: "registry_checksum_mismatch" };
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || JSON.stringify(parsed) !== raw || parsed.schema !== "gp.audit-verify-key-registry.v1"
      || Object.keys(parsed).some(k => !["schema", "keys"].includes(k))
      || !Array.isArray(parsed.keys) || parsed.keys.length > 128) throw new Error();
    const keys = new Map<string, VerificationKey>();
    for (const entry of parsed.keys) {
      if (!entry || Array.isArray(entry) || typeof entry !== "object"
        || typeof entry.keyId !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(entry.keyId)
        || keys.has(entry.keyId) || !["active", "retired", "revoked"].includes(entry.status)
        || !canonicalTime(entry.validFrom) || !canonicalTime(entry.validUntil) || entry.validUntil < entry.validFrom
        || !Array.isArray(entry.algorithms) || !entry.algorithms.length
        || new Set(entry.algorithms).size !== entry.algorithms.length) throw new Error();
      const fields = ["keyId", "authority", "algorithms", "status", "validFrom", "validUntil"];
      if (entry.authority === "local") {
        if (entry.keyId.startsWith("aws-kms:") || entry.keyId.startsWith("mldsa65:")
          || entry.algorithms.some((a: unknown) => !["HMAC-SHA256", "HMAC-SHA384", "HMAC-SHA512"].includes(a as string))) throw new Error();
      } else if (entry.authority === "pqc") {
        fields.push("publicKey", "fingerprint");
        if (entry.algorithms.length !== 1 || entry.algorithms[0] !== "ML-DSA-65"
          || typeof entry.publicKey !== "string" || !/^[a-f0-9]{3904}$/.test(entry.publicKey)
          || typeof entry.fingerprint !== "string" || !/^[a-f0-9]{64}$/.test(entry.fingerprint)
          || createHash("sha256").update(Buffer.from(entry.publicKey, "hex")).digest("hex") !== entry.fingerprint
          || entry.keyId !== `mldsa65:${entry.fingerprint.slice(0, 24)}`) throw new Error();
      } else throw new Error();
      if (Object.keys(entry).some(k => !fields.includes(k))) throw new Error();
      keys.set(entry.keyId, entry);
    }
    return { configured: true, valid: true, digest, keys };
  } catch {
    return { configured: true, valid: false, reason: "registry_invalid" };
  }
}

export function verificationKeyTrust(
  registry: VerificationRegistry, keyId: string | undefined, algorithm: string | undefined,
  authority: "local" | "pqc", signedAt: string | undefined,
): KeyTrustVerdict {
  if (!registry.configured) return { trusted: false, reason: "registry_unconfigured" };
  if (!registry.valid) return { trusted: false, reason: registry.reason };
  const key = keyId ? registry.keys.get(keyId) : undefined;
  if (!key) return { trusted: false, reason: "key_unknown" };
  if (key.authority !== authority || !algorithm || !key.algorithms.includes(algorithm)) return { trusted: false, reason: "key_algorithm_or_authority_mismatch" };
  if (key.status === "revoked") return { trusted: false, reason: "key_revoked" };
  if (!canonicalTime(signedAt) || signedAt < key.validFrom || signedAt > key.validUntil) return { trusted: false, reason: "issuance_window_not_satisfied" };
  return { trusted: true, reason: "key_trusted_for_claimed_issuance" };
}
