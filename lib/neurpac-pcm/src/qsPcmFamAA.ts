/**
 * PCM-XCVIII · FAM-AA: QS Regulatory Calculation Receipt (RCR)
 *
 * Invention: seal every Guardian QS calculator run with its regulatory citation
 * into a CRTA-chained tamper-evident receipt.  Any post-hoc alteration of inputs,
 * outputs, or the regulation mapping is detected by rcrRoot divergence.
 *
 * rcrRoot = sha256(calcId ∥ calcVersion ∥ inputHash ∥ outputHash
 *                  ∥ regulationCitation ∥ userId)
 * rcrTag  = HMAC-SHA-256(key, rcrRoot ∥ issuedAt ∥ prevRcrTag)
 *
 * CMMC coverage (single receipt):
 *   AU.2-3.3.1  — tamper-evident audit trail of every calculation
 *   AC.3-3.1.2  — user identity bound in receipt root
 *   IA.3-3.5.3  — userId sealed — cannot be re-attributed post-hoc
 *
 * NRC / regulatory coverage:
 *   10 CFR 20.2003   — survey record retention (3-year tamper-evident)
 *   10 CFR 50.75(g)  — decommissioning record retention
 *   NUREG-1757 Vol.1 §4.2 — calculation traceability
 *   MARSSIM Ch. 5 §5.5.2 — scan coverage calculation provenance
 *
 * Browser-safe: Web Crypto API only — no Node.js imports.
 */

export const GENESIS_RCR_TAG =
  "0000000000000000000000000000000000000000000000000000000000000000";

export interface RcrInput {
  calcId: string;              // e.g. "marssim-dcgl", "alara-estimator", "marsame-dose"
  calcVersion: string;         // semver of the calculator logic version
  inputHash: string;           // sha256 of serialized calculator inputs (caller-computed)
  outputHash: string;          // sha256 of serialized calculator outputs (caller-computed)
  regulationCitation: string;  // e.g. "10 CFR 20.2003", "MARSSIM Ch. 5 §5.5.2"
  userId: string;              // Clerk userId or email of who ran the calculation
}

export interface RcrResult {
  rcrRoot: string;             // sha256(calcId ∥ calcVersion ∥ inputHash ∥ outputHash ∥ citation ∥ userId)
  rcrTag: string;              // HMAC(key, rcrRoot ∥ issuedAt ∥ prevRcrTag) — always present in browser
  prevRcrTag: string;
  issuedAt: string;            // ISO-8601 timestamp
  keyed: boolean;
}

// ── Helpers (Web Crypto) ─────────────────────────────────────────────────────

function hex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
}

async function sha256(msg: string): Promise<string> {
  const buf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(msg),
  );
  return hex(buf);
}

async function hmacSha256(key: string, msg: string): Promise<string> {
  const k = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    k,
    new TextEncoder().encode(msg),
  );
  return hex(sig);
}

// ── Core construction ────────────────────────────────────────────────────────

/**
 * Build an RCR receipt for a single calculator run.
 *
 * @param key       32-byte hex string (or any string used as HMAC key in tests)
 * @param input     calculator run parameters
 * @param prevRcrTag previous chain tag (use GENESIS_RCR_TAG for the first receipt)
 */
export async function buildRcrResult(
  key: string,
  input: RcrInput,
  prevRcrTag: string = GENESIS_RCR_TAG,
): Promise<RcrResult> {
  const issuedAt = new Date().toISOString();

  const rcrRoot = await sha256(
    [
      input.calcId,
      input.calcVersion,
      input.inputHash,
      input.outputHash,
      input.regulationCitation,
      input.userId,
    ].join("|"),
  );

  const rcrTag = await hmacSha256(
    key,
    [rcrRoot, issuedAt, prevRcrTag].join("|"),
  );

  return { rcrRoot, rcrTag, prevRcrTag, issuedAt, keyed: true };
}

/**
 * Verify that a previously-built rcrTag still matches the stored rcrRoot.
 * Returns true if and only if the receipt is internally consistent.
 */
export async function verifyRcrTag(
  key: string,
  rcrRoot: string,
  issuedAt: string,
  prevRcrTag: string,
  expectedTag: string,
): Promise<boolean> {
  const recomputed = await hmacSha256(
    key,
    [rcrRoot, issuedAt, prevRcrTag].join("|"),
  );
  return recomputed === expectedTag;
}

/**
 * Hash a calculator's input or output object to a stable sha256 hex string.
 * Sorts keys before serialisation so field-order differences don't break equality.
 */
export async function hashCalcPayload(
  payload: Record<string, unknown>,
): Promise<string> {
  const sorted = Object.fromEntries(
    Object.entries(payload).sort(([a], [b]) => a.localeCompare(b)),
  );
  return sha256(JSON.stringify(sorted));
}
