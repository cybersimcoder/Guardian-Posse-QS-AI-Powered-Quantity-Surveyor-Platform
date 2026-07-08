/**
 * AIS Identity-Transition Binding (AITB) — Invention #49
 *
 * Extension of CRTA (Invention #01), sibling to Rotor CRTA (#37), applied to
 * maritime Automatic Identification System (AIS) frame streams such as those
 * carried through the ingest -> ring buffer -> codec hand-off implemented in
 * `native/maritime-linux-harness`.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * THE GAP: IDENTITY METADATA CARRIED ALONGSIDE, NOT INSIDE, THE CODEWORD
 *
 * An AIS frame reports a vessel's identity (MMSI — Maritime Mobile Service
 * Identity, a 9-digit number) and navigational status (e.g. "under way",
 * "at anchor", "not under command") alongside its position/kinematic
 * payload. Standard CRTA binds the encoded `bits` of the payload codeword.
 * If the codec is invariant to identity metadata carried in an adjacent
 * header field rather than inside the coded bits — the same class of gap
 * Rotor CRTA (#37) closed for rotation-invariant codecs and quaternion
 * state — an attacker who substitutes the MMSI or navigational status on a
 * frame while leaving the coded payload bytes unchanged (a vessel-identity
 * swap mid-stream, e.g. attributing one vessel's kinematics to another) is
 * invisible to standard CRTA: `bits` has not changed, so the HMAC still
 * verifies.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * AITB FIX (identity-state binding, same pattern as Rotor CRTA):
 *
 *   tau_n = HMAC(key, {mmsi, navStatus, payloadHash, sequence[, prevTag]})
 *
 * Explicit binding of (mmsi, navStatus) as canonical fields — independent of
 * the payload's own byte encoding — detects any identity substitution
 * regardless of whether the codec itself is identity-invariant.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * THREE FORMAL PROPERTIES (formal/LeapB/AisIdentityTransitionBinding_Properties.thy):
 *
 *   AITB.1 (Identity-state binding): for fixed (payloadHash, sequence,
 *     prevTag, key), (mmsi, navStatus) != (mmsi', navStatus') implies
 *     different tags. Follows from HMAC collision-resistance, same
 *     reduction as RotorCRTA.1.
 *
 *   AITB.2 (Gap closure): standard CRTA does not bind (mmsi, navStatus);
 *     AITB does. Under standard CRTA the identity-substitution attack
 *     succeeds against a payload-invariant codec; under AITB it requires
 *     forging HMAC(key, .), computationally infeasible.
 *
 *   AITB.3 (Null-identity sentinel guard): mmsi = 0 is not a valid AIS MMSI
 *     (real MMSIs are 9-digit, non-zero) and is reserved as a sentinel; a
 *     live chain MUST NOT use it, so a caller who forgets to populate mmsi
 *     cannot silently produce a chain that "verifies" against an
 *     unpopulated identity field.
 *
 * SCOPE (honest): this is a proposed cryptographic extension applicable to
 * AIS-carrying streams through the maritime ingest/codec hand-off; the
 * current `native/maritime-linux-harness` build does not yet parse or emit
 * MMSI/navStatus fields (its frames are synthetic port-traffic stand-ins),
 * so AITB is not yet wired into that harness. Security reduces to
 * HMAC-SHA256 pseudorandomness, the same base as CRTA #01 and Rotor CRTA #37.
 * This module is browser-safe (no node:crypto).
 */

import { canonicalize } from "./canonical.js";
import { hmacSha256hex } from "./hmac.js";

/** Reserved sentinel: not a valid 9-digit AIS MMSI. AITB.3 guard. */
export const NULL_MMSI = 0;

export const AITB_PROTOCOL = "aitb-mmsi-navstatus-v1" as const;

/** AIS navigational status codes relevant to identity-transition binding (ITU-R M.1371 subset). */
export type AisNavStatus =
  | "under_way_using_engine"
  | "at_anchor"
  | "not_under_command"
  | "restricted_maneuverability"
  | "moored"
  | "aground"
  | "unknown";

/** Fields bound by an AITB tag. */
export interface AitbTagInput {
  /** 9-digit AIS Maritime Mobile Service Identity. MUST NOT be NULL_MMSI. */
  mmsi: number;
  navStatus: AisNavStatus;
  /** sha256hex content hash of the AIS payload bytes (position/kinematics). */
  payloadHash: string;
  sequence: number;
  prevTag?: string;
}

function assertValidMmsi(mmsi: number): void {
  if (mmsi === NULL_MMSI) {
    throw new Error(
      "aitbTag: MMSI sentinel 0 is reserved (AITB.3) — a live AIS identity chain " +
      "must carry a real (non-zero) MMSI. Use standard codewordTag() for non-AIS streams.",
    );
  }
  if (!Number.isInteger(mmsi) || mmsi < 0 || mmsi > 999_999_999) {
    throw new Error(`aitbTag: mmsi must be a 9-digit non-negative integer, got ${mmsi}`);
  }
}

/**
 * Compute an AITB tag.
 *
 * AITB.1: tau_n = HMAC(key, canon({mmsi, navStatus, payloadHash, sequence[, prevTag]}))
 */
export function aitbTag(keyHex: string, input: AitbTagInput): string {
  assertValidMmsi(input.mmsi);
  const fields: Record<string, unknown> = {
    mmsi: input.mmsi,
    navStatus: input.navStatus,
    payloadHash: input.payloadHash,
    sequence: input.sequence,
  };
  if (input.prevTag !== undefined) fields["prevTag"] = input.prevTag;
  return hmacSha256hex(keyHex, canonicalize(fields));
}

/** Verify an AITB tag. A mismatch signals identity substitution, payload tampering, chain break, or wrong key. */
export function aitbVerify(keyHex: string, input: AitbTagInput, expectedTag: string): boolean {
  try {
    return aitbTag(keyHex, input) === expectedTag;
  } catch {
    return false;
  }
}

/** Build an AitbTagInput from raw fields, throwing on the reserved null-MMSI sentinel. */
export function buildAitbInput(
  mmsi: number,
  navStatus: AisNavStatus,
  payloadHash: string,
  sequence: number,
  prevTag?: string,
): AitbTagInput {
  assertValidMmsi(mmsi);
  const input: AitbTagInput = { mmsi, navStatus, payloadHash, sequence };
  if (prevTag !== undefined) input.prevTag = prevTag;
  return input;
}
