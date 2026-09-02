/**
 * Rotor CRTA — Invention #37
 *
 * Extension of CRTA (Invention #01) to rotor-encoded sourceblocks.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * THE REPLAY GAP IN STANDARD CRTA
 *
 * Standard CRTA (lib/verigate-contract/src/crta.ts) computes:
 *   τ_n = HMAC(key, {codebookId, codebookVersion, bits_n, seq_n[, τ_{n−1}]})
 *
 * The `bits_n` field binds the codeword bytes. For most Nucleus streams this
 * is sufficient. However, humanoid sensorimotor streams carry each sourceblock
 * with an associated rotor R_n ∈ G_k^+ (a unit quaternion encoding the joint
 * rotation applied between frames n−1 and n). If the codec is rotation-invariant
 * at the byte level — i.e., two sourceblocks (R_n, P) and (R_n', P) produce
 * the same encoded codeword bytes — then substituting R_n → R_n' is invisible
 * to standard CRTA.
 *
 * ATTACK: Eve intercepts a valid CRTA chain. She substitutes the rotor on
 * frame n from R_n (representing "raise arm") to R_n' (representing "lower arm")
 * while preserving the exact same encoded bytes. Standard CRTA's HMAC accepts
 * the substituted frame because `bits_n` has not changed. The robot acts on
 * the wrong rotation command without any chain verification failure.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * ROTOR CRTA FIX (RotorCRTA.1 — geometric-state binding):
 *
 *   τ_n = HMAC(key, {rotorHex: ser(R_n), sourceHash: sha256(S_n), seq: n[, τ_{n−1}]})
 *
 * Where:
 *   ser(R_n) = IEEE 754 float32 LE × 4 → 16 bytes → 32-hex-char string ("rotor-f32le-v1")
 *   sourceHash = sha256hex(bytesToHex(sourceblock_bytes))
 *
 * The explicit binding of R_n as a separate canonical field — independent of
 * the sourceblock's byte encoding — detects any rotor substitution regardless
 * of codec rotation-invariance.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * THREE FORMAL PROPERTIES (formal/LeapB/RotorCRTA_Properties.thy):
 *
 *   RotorCRTA.1 (Geometric-state binding):
 *     ∀ R ≠ R', same (S, seq, prevTag, key) → different tags.
 *     Follows directly from HMAC collision-resistance.
 *
 *   RotorCRTA.2 (Gap closure):
 *     Standard CRTA does NOT bind R_n; Rotor CRTA does. Under standard CRTA,
 *     the rotor-substitution attack succeeds. Under Rotor CRTA, it requires
 *     forging HMAC(key, ·), which is computationally infeasible.
 *
 *   RotorCRTA.3 (Null-rotor sentinel guard):
 *     R = [1,0,0,0] (identity) is reserved. A live chain MUST NOT use it —
 *     callers that omit the rotor should use standard codewordTag() instead,
 *     to prevent silent null-rotor forgery.
 *
 * Patent application filed 2026-07-07 (Invention #37).
 * Live production backing: rotorCrtaTag / rotorCrtaVerify used in Nucleus C2 telemetry.
 *
 * SCOPE (honest):
 * - Security reduces to HMAC-SHA256 pseudorandomness (same base as CRTA #01).
 * - ser() uses float32 (≈7 significant digits); deterministic, not bit-exact for
 *   subsequent floating-point arithmetic. Suitable for HMAC binding, not reconstruction.
 * - This module is browser-safe (no node:crypto); uses @workspace/verigate-contract hmac.
 */

import { canonicalize } from "./canonical.js";
import { hmacSha256hex } from "./hmac.js";
import { sha256hex, bytesToHex } from "./sha256.js";

// ---------------------------------------------------------------------------
// Rotor type and serialization protocol "rotor-f32le-v1"
// ---------------------------------------------------------------------------

/** Unit quaternion [w, x, y, z] — even-grade G_k^+ motor element. */
export type Rotor = readonly [number, number, number, number];

/** Protocol identifier embedded in VeriGate payload metadata. */
export const ROTOR_CRTA_PROTOCOL = "rotor-crta-f32le-v1" as const;

/**
 * Serialize a Rotor to a 32-char hex string.
 *
 * Encoding: [w, x, y, z] as 4× IEEE 754 float32, little-endian.
 *   Bytes 0-3: w, bytes 4-7: x, bytes 8-11: y, bytes 12-15: z.
 *
 * The serialisation is deterministic and canonical: two rotors with identical
 * float32 representations produce the same hex string, regardless of tiny
 * floating-point differences beyond float32 precision.
 *
 * Protocol version: "rotor-f32le-v1" — embed in VeriGate payload metadata so
 * the verifier can detect a protocol mismatch before attempting HMAC comparison.
 */
export function serializeRotor(r: Rotor): string {
  const buf = new ArrayBuffer(16);
  const view = new DataView(buf);
  view.setFloat32(0, r[0], true);
  view.setFloat32(4, r[1], true);
  view.setFloat32(8, r[2], true);
  view.setFloat32(12, r[3], true);
  return bytesToHex(new Uint8Array(buf));
}

/**
 * Deserialize a 32-char hex string back to a Rotor.
 * Throws RangeError if the input is not exactly 32 hex characters.
 */
export function deserializeRotor(hex: string): Rotor {
  if (hex.length !== 32) {
    throw new RangeError(`deserializeRotor: expected 32-char hex, got length ${hex.length}`);
  }
  const bytes = new Uint8Array(16);
  for (let i = 0; i < 16; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  const view = new DataView(bytes.buffer);
  return [
    view.getFloat32(0, true),
    view.getFloat32(4, true),
    view.getFloat32(8, true),
    view.getFloat32(12, true),
  ];
}

/**
 * Null-rotor sentinel: identity rotation [1, 0, 0, 0].
 *
 * RESERVED — do not use in a live Rotor CRTA chain (RotorCRTA.3).
 * A chain containing this value is treated as a non-rotor stream.
 */
export const NULL_ROTOR: Rotor = [1, 0, 0, 0];
export const NULL_ROTOR_HEX: string = serializeRotor(NULL_ROTOR);

/** True iff r is the identity rotation within tolerance `tol`. */
export function rotorIsNull(r: Rotor, tol = 1e-6): boolean {
  return Math.abs(r[0] - 1) < tol && Math.abs(r[1]) < tol
      && Math.abs(r[2]) < tol   && Math.abs(r[3]) < tol;
}

// ---------------------------------------------------------------------------
// Rotor CRTA tag
// ---------------------------------------------------------------------------

/** Fields bound by a Rotor CRTA tag. */
export interface RotorCrtaTagInput {
  /**
   * Serialised rotor (geometric state). Produce with serializeRotor().
   * MUST NOT be NULL_ROTOR_HEX — use standard codewordTag() for identity rotors.
   */
  rotorHex: string;
  /** sha256hex(bytesToHex(sourceblock_bytes)) — content hash of the sourceblock. */
  sourceHash: string;
  /** Monotonic sequence number (same role as in codewordTag). */
  sequence: number;
  /**
   * Previous tag for chain binding (omit on first block).
   *   τ_n = HMAC(key, {rotorHex, sourceHash, sequence, prevTag})  [chained]
   *   τ_0 = HMAC(key, {rotorHex, sourceHash, sequence})           [first]
   */
  prevTag?: string;
}

/**
 * Compute a Rotor CRTA tag.
 *
 * RotorCRTA.1: τ_n = HMAC(key, canon({rotorHex, sourceHash, sequence[, prevTag]}))
 *
 * The canonical JSON serialisation (lib/verigate-contract/src/canonical.ts) ensures
 * field-order independence and prevents ambiguity from string concatenation.
 *
 * Throws if rotorHex is the null-rotor sentinel (RotorCRTA.3 guard).
 */
export function rotorCrtaTag(keyHex: string, input: RotorCrtaTagInput): string {
  if (input.rotorHex === NULL_ROTOR_HEX) {
    throw new Error(
      "rotorCrtaTag: null-rotor sentinel [1,0,0,0] is reserved (RotorCRTA.3). " +
      "Use standard codewordTag() for non-rotor streams to prevent " +
      "silent null-rotor forgery."
    );
  }
  const fields: Record<string, unknown> = {
    rotorHex: input.rotorHex,
    sourceHash: input.sourceHash,
    sequence: input.sequence,
  };
  if (input.prevTag !== undefined) fields["prevTag"] = input.prevTag;
  return hmacSha256hex(keyHex, canonicalize(fields));
}

/**
 * Verify a Rotor CRTA tag.
 *
 * Returns true iff the recomputed tag matches `expectedTag`.
 * A mismatch signals one of: rotor substitution, content tampering,
 * chain link break, or wrong key.
 */
export function rotorCrtaVerify(
  keyHex: string,
  input: RotorCrtaTagInput,
  expectedTag: string,
): boolean {
  try {
    return rotorCrtaTag(keyHex, input) === expectedTag;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Convenience constructors
// ---------------------------------------------------------------------------

/**
 * Build a RotorCrtaTagInput from a Rotor and raw sourceblock bytes.
 *
 * The sourceHash is computed as sha256hex(bytesToHex(sourcebytes)) — the
 * verifier must use the same formula on the same bytes.
 *
 * Throws if `rotor` is the null-rotor sentinel.
 */
export function buildRotorCrtaInput(
  rotor: Rotor,
  sourcebytes: Uint8Array,
  sequence: number,
  prevTag?: string,
): RotorCrtaTagInput {
  if (rotorIsNull(rotor)) {
    throw new Error(
      "buildRotorCrtaInput: identity rotor [1,0,0,0] is reserved. " +
      "Humanoid sensorimotor streams must carry non-trivial rotations."
    );
  }
  const input: RotorCrtaTagInput = {
    rotorHex: serializeRotor(rotor),
    sourceHash: sha256hex(bytesToHex(sourcebytes)),
    sequence,
  };
  if (prevTag !== undefined) input.prevTag = prevTag;
  return input;
}

/**
 * Build and sign in one step (encoder convenience).
 *
 * Returns { tag, input } — the encoder embeds both in the stream; the verifier
 * reconstructs input from the live stream and calls rotorCrtaVerify.
 */
export function rotorCrtaSign(
  keyHex: string,
  rotor: Rotor,
  sourcebytes: Uint8Array,
  sequence: number,
  prevTag?: string,
): { tag: string; input: RotorCrtaTagInput } {
  const input = buildRotorCrtaInput(rotor, sourcebytes, sequence, prevTag);
  return { tag: rotorCrtaTag(keyHex, input), input };
}
