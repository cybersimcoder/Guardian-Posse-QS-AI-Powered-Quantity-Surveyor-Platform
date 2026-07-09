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
//   * Verification of the `pqc` field is independent of, and does not gate,
//     the primary HMAC verification result — a record missing/failing its PQC
//     overlay is reported as such but the classical result stands on its own.
//   * No rotation/ring story exists yet for the PQC key pair — single current
//     key only, matching the local HMAC authority's pre-ring behavior.

import { sigSign, sigVerify, toHex, fromHex, PQC_SIG_ALG } from "./pqcCrypto.js";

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
  return {
    secretHex: process.env.AUDIT_PQC_SECRET_KEY ?? null,
    publicHex: process.env.AUDIT_PQC_PUBLIC_KEY ?? null,
    keyId: process.env.AUDIT_PQC_KEY_ID ?? "env",
  };
}

/** Is the PQC overlay configured right now? Non-secret — safe for status surfaces. */
export function pqcOverlayIdentity(): PqcOverlayIdentity {
  const { secretHex, publicHex, keyId } = readKeys();
  return { keyId, configured: Boolean(secretHex && publicHex) };
}

/** Sign `payload` with the configured ML-DSA-65 secret key, if any. */
export function signPqcOverlay(payload: string): PqcSignOutcome {
  const { secretHex } = readKeys();
  if (!secretHex) {
    return { ok: false, reason: "AUDIT_PQC_SECRET_KEY not configured" };
  }
  try {
    const secretKey = fromHex(secretHex);
    const sig = sigSign(new TextEncoder().encode(payload), secretKey);
    return { ok: true, sig: toHex(sig) };
  } catch (err: any) {
    return { ok: false, reason: `ML-DSA-65 signing failed: ${err?.message ?? String(err)}` };
  }
}

/** Verify a stored `sig` (hex) over `payload` using the configured public key. */
export function verifyPqcOverlay(payload: string, sig: string): PqcVerifyOutcome {
  const { publicHex } = readKeys();
  if (!publicHex) {
    return { ok: false, reason: "AUDIT_PQC_PUBLIC_KEY not configured — cannot verify" };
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
export function auditPqcOverlayStatus(): { alg: typeof AUDIT_PQC_ALG; configured: boolean; keyId: string; note: string } {
  const { keyId, configured } = pqcOverlayIdentity();
  return {
    alg: AUDIT_PQC_ALG,
    configured,
    keyId,
    note: configured
      ? "ML-DSA-65 hybrid overlay active — every new signed audit record also carries an independent post-quantum signature."
      : "AUDIT_PQC_SECRET_KEY / AUDIT_PQC_PUBLIC_KEY not set — records carry no PQC overlay field (classical HMAC-SHA256 origin only).",
  };
}
