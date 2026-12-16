// ─── Post-quantum hybrid overlay for audit-record origin (AU-3.3) ───────────
//
// ADDITIVE, opt-in, dormant-until-configured. The classical HMAC-SHA256 tag in
// audit-integrity.ts/auditKeyAuthority.ts remains the primary, always-on
// authenticated-origin mechanism — this overlay adds a SECOND, independent
// ML-DSA-65 (FIPS 204) signature over the exact same canonical payload, using
// the real primitives in pqcCrypto.ts. Breaking either signature alone does
// not forge a record; an attacker would need both the classical key AND the
// PQC secret key.
//
// WHY hybrid, not a replacement: HMAC-SHA256 is not vulnerable to Shor's
// algorithm (it has no discrete-log/factoring structure) and CNSA 2.0 already
// treats it as acceptable through the transition. The exposure this overlay
// addresses is narrower — a "harvest now, decrypt/forge later" adversary who
// might one day break the classical primitive is not sufficient here since
// HMAC keys aren't asymmetric, but wiring an actual FIPS 204 signature keeps
// the audit chain honestly ahead of asymmetric-crypto risk (e.g. if a future
// authority swaps in an asymmetric classical scheme) and gives PQC-asymmetric
// readiness a REAL, load-bearing artifact instead of a standalone demo.
//
// HONEST BOUNDARY:
//   * Dormant unless BOTH AUDIT_PQC_SECRET_KEY and AUDIT_PQC_PUBLIC_KEY are
//     configured (hex-encoded ML-DSA-65 key pair, provisioned out of band —
//     never generated on the fly, never shipped to a client). Records written
//     while unconfigured carry no `pqc` field at all — never a fabricated one.
//   * @noble/post-quantum is not a FIPS-140 validated MODULE. This overlay is
//     honestly "the standardized ML-DSA-65 algorithm, non-validated
//     implementation" — the same honesty boundary the local HMAC authority
//     already draws for itself.
//   * Optional PQC verification is reported alongside classical authentication.
//     AUDIT_REQUIRE_PQC=1 requires both for the record/chain acceptance verdict;
//     the record policy result retains the separate classical verdict.
//   * Signing uses only the current key pair. An explicitly configured, pinned
//     verification registry can retain historical public keys without secrets.

import { createHash } from "node:crypto";
import { sigSign, sigVerify, toHex, fromHex, PQC_SIG_ALG } from "./pqcCrypto.js";
import { readVerificationRegistry, type VerificationRegistry } from "./auditVerificationRegistry.js";

export const AUDIT_PQC_ALG = PQC_SIG_ALG;

export interface PqcOverlayIdentity {
  keyId: string;
  configured: boolean;
}

export interface PqcSignOutcome {
  ok: boolean;
  sig?: string;
  reason?: string;
}

export interface PqcVerifyOutcome {
  ok: boolean;
  reason?: string;
}

function readKeys(): { secretHex: string | null; publicHex: string | null; keyId: string } {
  const publicHex = process.env.AUDIT_PQC_PUBLIC_KEY ?? null;
  let keyId = "mldsa65:unconfigured";
  if (publicHex) {
    try {
      keyId = `mldsa65:${createHash("sha256").update(fromHex(publicHex)).digest("hex").slice(0, 24)}`;
    } catch {
      keyId = "mldsa65:malformed";
    }
  }
  return {
    secretHex: process.env.AUDIT_PQC_SECRET_KEY ?? null,
    publicHex,
    keyId,
  };
}

export function auditPqcRequired(): boolean {
  return process.env.AUDIT_REQUIRE_PQC === "1";
}

function validateKeyConfiguration(): { configured: boolean; ready: boolean; reason: string } {
  const { secretHex, publicHex } = readKeys();
  if (!secretHex || !publicHex) {
    return {
      configured: false,
      ready: false,
      reason: "AUDIT_PQC_SECRET_KEY and AUDIT_PQC_PUBLIC_KEY must both be configured",
    };
  }
  try {
    const secretKey = fromHex(secretHex);
    const publicKey = fromHex(publicHex);
    if (secretKey.length !== 4032 || publicKey.length !== 1952) {
      return {
        configured: true,
        ready: false,
        reason: "configured key material does not match ML-DSA-65 key sizes",
      };
    }
    const probe = new TextEncoder().encode("guardian-posse-audit-pqc-key-pair-check");
    const signature = sigSign(probe, secretKey);
    if (!sigVerify(probe, signature, publicKey)) {
      return {
        configured: true,
        ready: false,
        reason: "configured ML-DSA-65 public and secret keys are not a matching pair",
      };
    }
    return { configured: true, ready: true, reason: "matching ML-DSA-65 key pair verified" };
  } catch {
    return {
      configured: true,
      ready: false,
      reason: "configured ML-DSA-65 key material is malformed",
    };
  }
}

/** Is the PQC overlay configured right now? Non-secret — safe for status surfaces. */
export function pqcOverlayIdentity(): PqcOverlayIdentity {
  const { secretHex, publicHex, keyId } = readKeys();
  return { keyId, configured: Boolean(secretHex && publicHex) };
}

/** Sign `payload` with the configured ML-DSA-65 secret key, if any. */
export function signPqcOverlay(payload: string): PqcSignOutcome {
  const { secretHex, publicHex } = readKeys();
  if (!secretHex || !publicHex) {
    return { ok: false, reason: "AUDIT_PQC_SECRET_KEY and AUDIT_PQC_PUBLIC_KEY must both be configured" };
  }
  try {
    const secretKey = fromHex(secretHex);
    const publicKey = fromHex(publicHex);
    const sig = sigSign(new TextEncoder().encode(payload), secretKey);
    if (!sigVerify(new TextEncoder().encode(payload), sig, publicKey)) {
      return { ok: false, reason: "configured ML-DSA-65 public and secret keys are not a matching pair" };
    }
    return { ok: true, sig: toHex(sig) };
  } catch (err: any) {
    return { ok: false, reason: `ML-DSA-65 signing failed: ${err?.message ?? String(err)}` };
  }
}

/** Mathematical verification only; the caller separately evaluates key trust. */
export function verifyPqcOverlay(payload: string, sig: string, expectedKeyId?: string, registry: VerificationRegistry = readVerificationRegistry()): PqcVerifyOutcome {
  const selected = registry.configured && registry.valid && expectedKeyId ? registry.keys.get(expectedKeyId) : undefined;
  const { publicHex, keyId } = registry.configured
    ? { publicHex: selected?.authority === "pqc" ? selected.publicKey : null, keyId: selected?.keyId }
    : readKeys();
  if (!publicHex) {
    return { ok: false, reason: registry.configured ? "verification registry public key unavailable" : "AUDIT_PQC_PUBLIC_KEY not configured — cannot verify" };
  }
  if (expectedKeyId && expectedKeyId !== keyId) {
    return { ok: false, reason: `ML-DSA-65 key identity mismatch: record=${expectedKeyId} configured=${keyId}` };
  }
  try {
    const publicKey = fromHex(publicHex);
    const sigBytes = fromHex(sig);
    const valid = sigVerify(new TextEncoder().encode(payload), sigBytes, publicKey);
    return { ok: valid, reason: valid ? undefined : "ML-DSA-65 signature mismatch — record altered or wrong key" };
  } catch (err: any) {
    return { ok: false, reason: `ML-DSA-65 verification failed: ${err?.message ?? String(err)}` };
  }
}

/** Non-secret status for ops/posture surfaces. */
export function auditPqcOverlayStatus(): {
  alg: typeof AUDIT_PQC_ALG;
  configured: boolean;
  ready: boolean;
  required: boolean;
  keyId: string;
  note: string;
} {
  const { keyId, configured } = pqcOverlayIdentity();
  const validation = validateKeyConfiguration();
  const required = auditPqcRequired();
  return {
    alg: AUDIT_PQC_ALG,
    configured,
    ready: validation.ready,
    required,
    keyId,
    note: validation.ready
      ? `ML-DSA-65 hybrid overlay ready${required ? " and required" : ""} — every successfully written signed audit record carries an independently verified post-quantum signature.`
      : `${validation.reason}${required ? " — required policy is NOT satisfied" : " — records carry no PQC overlay field when signing cannot be verified"}.`,
  };
}
