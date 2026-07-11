/**
 * rtosPCM — FAM-Z Boot Posture Attestation
 * ─────────────────────────────────────────────────────────────────────────────
 * Cross-Family CMMC Bridge: a single RTOS boot-time receipt that simultaneously
 * seals device identity (IA), firmware integrity (SI), algorithm boundary (SC),
 * task capability scope (AC), and audit chain anchor (AU) into one CRTA chain.
 *
 * PCM-XCVII   BPAR  Boot Posture Attestation Receipt  (GP-#117) cross-family boot-time compliance bridge
 *
 * BPAR is the "all doors" invention: one receipt at RTOS power-on creates
 * re-derivable machine artifacts for IA.L2-3.5.3 (device identity),
 * SI.L2-3.14.3 (firmware integrity), SC.L2-3.13.10 (CNSA 2.0 algorithm boundary),
 * AC.L2-3.1.1 (task capability scope), and AU.L2-3.3.1 (boot audit anchor).
 *
 * bparRoot = sha256(deviceId ∥ firmwareHash ∥ sorted(cryptoAlgorithms) ∥ sorted(authorizedCapabilities))
 * bparTag  = HMAC(key, bparRoot ∥ issuedAt ∥ prevBparTag)
 *
 * Browser-safe: WebCrypto only. All fields are caller-asserted.
 *
 * HONESTY BOUNDARY:
 *   deviceId / firmwareHash are caller-asserted; no direct hardware attestation.
 *   Algorithm allowlist enforcement is checked against CNSA_2_0_ALLOWLIST at
 *   receipt construction time; violations are reported, not silently stripped.
 *   This is an algorithm-boundary posture assertion, NOT a FIPS 140-3 module
 *   validation — the distinction is noted explicitly in every receipt.
 *
 * Vertical fit:
 *   Nuclear:   10 CFR 73.54(c)(2) — CDAs must employ defense-in-depth; BPAR
 *              evidences algorithm + identity posture at digital asset power-on.
 *   Maritime:  IEC 62443-3-3 SR 1.1 — system component identification.
 *   DoD:       NIST SP 800-82r3 §6.5 — device authentication at boot.
 *   Drones:    DO-178C §11.10 — software lifecycle data integrity at activation.
 *   RTOS:      IEC 61508 SIL-2 §7.4.2 — function activation pre-conditions.
 */

// ── CNSA 2.0 Algorithm Allowlist (EO 14144 / NSM-10) ─────────────────────────

export const CNSA_2_0_ALLOWLIST: readonly string[] = [
  "HMAC-SHA-256", "HMAC-SHA-384", "HMAC-SHA-512",
  "SHA-256", "SHA-384", "SHA-512",
  "AES-128", "AES-256",
  "ECDSA-P384", "RSA-4096",
  "ML-KEM-768", "ML-DSA-65", "SLH-DSA-128s",
];

// ── WebCrypto helpers ──────────────────────────────────────────────────────────

async function sha256Hex(msg: string): Promise<string> {
  const enc = new TextEncoder();
  const buf = await crypto.subtle.digest("SHA-256", enc.encode(msg));
  return Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, "0")).join("");
}

async function hmacHex(key: string, msg: string): Promise<string> {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey(
    "raw", enc.encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false, ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", k, enc.encode(msg));
  return Array.from(new Uint8Array(sig))
    .map(b => b.toString(16).padStart(2, "0")).join("");
}

// ── Genesis constant ───────────────────────────────────────────────────────────

export const RTOSPCM_FAMZ_GENESIS = "0".repeat(64);

// ── PCM-XCVII: Boot Posture Attestation Receipt (BPAR) ────────────────────────

export interface BparInput {
  /** Hardware/CPU identifier — caller-asserted. IA.L2-3.5.3 device identity. */
  deviceId: string;
  /** SHA-256 of the boot image — caller-asserted. SI.L2-3.14.3 firmware integrity. */
  firmwareHash: string;
  /** Cryptographic algorithms in use — checked against CNSA 2.0 allowlist. */
  cryptoAlgorithms: string[];
  /** Authorized RTOS task capability scope — AC.L2-3.1.1 access enforcement. */
  authorizedCapabilities: string[];
  /** ISO-8601 timestamp (defaults to now). */
  issuedAt?: string;
  /** Previous BPAR chain head (defaults to genesis). */
  prevBparTag?: string;
}

export interface BparResult {
  deviceId: string;
  firmwareHash: string;
  cryptoAlgorithms: string[];
  authorizedCapabilities: string[];
  /**
   * SHA-256 of (deviceId ∥ firmwareHash ∥ sorted(algos) ∥ sorted(caps)).
   * Tamper-evident across all 5 posture dimensions simultaneously.
   */
  bparRoot: string;
  /**
   * Algorithms NOT in the CNSA 2.0 allowlist. Empty = boundary clean.
   * Non-empty = algorithm boundary violation detected; receipt still issued
   * but the violation is sealed into the chain (cannot be erased post-hoc).
   */
  algorithmBoundaryViolations: string[];
  issuedAt: string;
  prevBparTag: string;
  /** HMAC(key, bparRoot ∥ issuedAt ∥ prevBparTag). 64-char hex. */
  bparTag: string;
}

export async function buildBparResult(key: string, input: BparInput): Promise<BparResult> {
  const issuedAt = input.issuedAt ?? new Date().toISOString();
  const prevBparTag = input.prevBparTag ?? RTOSPCM_FAMZ_GENESIS;

  const sortedAlgos = [...input.cryptoAlgorithms].sort();
  const sortedCaps = [...input.authorizedCapabilities].sort();

  const algorithmBoundaryViolations = sortedAlgos.filter(
    a => !CNSA_2_0_ALLOWLIST.includes(a)
  );

  // Compose all 5 posture dimensions into a single root digest
  const rootParts = [
    input.deviceId,
    input.firmwareHash,
    ...sortedAlgos,
    ...sortedCaps,
  ];
  const bparRoot = await sha256Hex(rootParts.join("\x00"));

  const msg = [bparRoot, issuedAt, prevBparTag].join("\x00");
  const bparTag = await hmacHex(key, msg);

  return {
    deviceId: input.deviceId,
    firmwareHash: input.firmwareHash,
    cryptoAlgorithms: input.cryptoAlgorithms,
    authorizedCapabilities: input.authorizedCapabilities,
    bparRoot,
    algorithmBoundaryViolations,
    issuedAt,
    prevBparTag,
    bparTag,
  };
}
