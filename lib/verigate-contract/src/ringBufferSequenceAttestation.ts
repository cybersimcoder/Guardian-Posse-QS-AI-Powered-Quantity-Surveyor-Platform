/**
 * Ring-Buffer Sequence Attestation (RBSA) — Invention #47
 *
 * Extension of CRTA (Invention #01) to a cross-thread producer/consumer
 * hand-off (e.g. the bounded ring buffer between the ingest thread and the
 * codec thread in `native/maritime-linux-harness`).
 *
 * ──────────────────────────────────────────────────────────────────────────
 * THE GAP: CRTA's `sequence` FIELD IS CONSUMER-SUPPLIED AND UNVERIFIED
 *
 * Standard CRTA (lib/verigate-contract/src/crta.ts) binds a `sequence` field
 * into every tag, but that number is whatever the CONSUMER (the thread that
 * drains the hand-off and calls codewordTag) says it is. In the maritime
 * harness's real ring buffer (`ab_maritime_harness.cpp`), the ingest thread
 * maintains its own monotonic write position (`s_ring_head`, wrapped modulo
 * `kRingCapacity`) and the codec thread maintains its own read position
 * (`s_ring_tail`, likewise wrapped) — but nothing downstream of the codec
 * thread ever sees BOTH counters together. A verifier that only observes the
 * codec thread's numbered output stream (0, 1, 2, ...) cannot distinguish
 * "the codec thread numbered every frame the ingest thread actually
 * produced, in order" from "the codec thread numbered whatever frames
 * happened to reach it" — the two threads' bookkeeping is never
 * cross-checked, cryptographically or otherwise. This is a structural gap
 * in the hand-off pattern itself (bounded ring buffer, lock-free queue, or
 * network relay alike), not a defect in the specific harness build today:
 * the current implementation is a *blocking* bounded queue (the ingest
 * thread blocks on `s_ring_not_full` rather than overwriting), which
 * prevents silent overwrite-drop under THIS build, but provides no
 * cryptographic evidence of that fact to a downstream verifier, and would
 * not protect a future non-blocking or distributed variant of the same
 * hand-off pattern.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * RBSA FIX (sequence-pair binding, analogous to Rotor CRTA's rotor binding):
 *
 * Each thread additionally maintains a TOTAL, never-wrapped monotonic
 * counter (distinct from the wrapped array index used for addressing):
 *   producerSeq — total frames the ingest thread has ever written
 *   consumerSeq — total frames the codec thread has ever read
 *
 * The tag for the frame delivered as consumerSeq = n binds BOTH counters at
 * delivery time, plus the hand-off's fixed capacity:
 *
 *   tau_n = HMAC(key, {producerSeqAtDelivery, consumerSeq: n, capacity,
 *                       contentHash[, prevTag]})
 *
 * A verifier holding the chain can now recompute, from producerSeqAtDelivery
 * and consumerSeq alone (no access to the ring buffer's internal state),
 * whether the hand-off could possibly have delivered this frame without a
 * stale overwrite: RBSA.1 below.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * THREE FORMAL PROPERTIES (formal/LeapB/RingBufferSequenceAttestation_Properties.thy):
 *
 *   RBSA.1 (Stale-overwrite detection):
 *     producerSeqAtDelivery - consumerSeq > capacity  =>  verdict = STALE.
 *     If the producer has written more than `capacity` frames beyond the
 *     one the consumer is about to read, that slot's original content has
 *     necessarily already been overwritten by a wrapping producer — the
 *     content the consumer reads (and CRTA validates) is NOT the frame the
 *     sequence number claims it to be, even if its own bits are internally
 *     well-formed.
 *
 *   RBSA.2 (Fresh-delivery non-interference):
 *     producerSeqAtDelivery - consumerSeq <= capacity  =>  verdict = FRESH.
 *     RBSA makes no further claim in this case — standard CRTA content
 *     verification governs unchanged; RBSA and CRTA compose without either
 *     overriding the other's positive result.
 *
 *   RBSA.3 (Monotonic delivery order):
 *     consumerSeq must increase by exactly 1 between consecutive delivered
 *     frames; any other delta is REORDER_OR_DUP, distinguished from STALE.
 *
 * SCOPE (honest): this is a proposed cryptographic extension to the hand-off
 * pattern used in `native/maritime-linux-harness`; the current C++ harness
 * tracks only the wrapped `s_ring_head` / `s_ring_tail` indices internally
 * and does not yet emit `producerSeq` / `consumerSeq` or compute this tag —
 * wiring it in requires adding the two total counters to the existing
 * mutex-protected struct. RBSA closes a class-of-hand-off gap; it does not
 * claim the current blocking build has silently dropped a frame. Security
 * reduces to HMAC-SHA256 pseudorandomness, the same base as CRTA #01.
 */

import { canonicalize } from "./canonical.js";
import { hmacSha256hex } from "./hmac.js";

/** Delivery-time cursor snapshot for one hand-off frame. */
export interface RbsaCursorInput {
  /** Total (never-wrapped) frames the producer has written, as of this delivery. */
  producerSeqAtDelivery: number;
  /** Total (never-wrapped) frames the consumer has read, including this one. */
  consumerSeq: number;
  /** Fixed slot capacity of the bounded hand-off (e.g. kRingCapacity = 4). */
  capacity: number;
}

export type RbsaVerdict = "fresh" | "stale_overwritten" | "sequence_gap_or_reorder";

export interface RbsaGateResult {
  verdict: RbsaVerdict;
  producerLead: number;
}

/**
 * RBSA.1 + RBSA.3 — classify one delivery against the previous delivered
 * consumerSeq (null on the very first frame).
 */
export function rbsaGate(
  input: RbsaCursorInput,
  prevConsumerSeq: number | null,
): RbsaGateResult {
  if (input.capacity <= 0) {
    throw new Error(`rbsaGate: capacity must be positive, got ${input.capacity}`);
  }
  if (input.producerSeqAtDelivery < input.consumerSeq) {
    throw new Error(
      "rbsaGate: producerSeqAtDelivery must be >= consumerSeq " +
      "(the consumer cannot have read a frame the producer has not yet written)",
    );
  }

  const expectedConsumerSeq = prevConsumerSeq === null ? input.consumerSeq : prevConsumerSeq + 1;
  if (input.consumerSeq !== expectedConsumerSeq) {
    return { verdict: "sequence_gap_or_reorder", producerLead: input.producerSeqAtDelivery - input.consumerSeq };
  }

  const producerLead = input.producerSeqAtDelivery - input.consumerSeq;
  if (producerLead > input.capacity) {
    return { verdict: "stale_overwritten", producerLead };
  }
  return { verdict: "fresh", producerLead };
}

/** Fields bound by an RBSA tag. */
export interface RbsaTagInput extends RbsaCursorInput {
  /** sha256hex/HMAC-ready content hash of the delivered frame's bytes. */
  contentHash: string;
  /** Chain link to the previous frame's tag (omit on the first frame). */
  prevTag?: string;
}

/**
 * Compute an RBSA tag.
 *
 * tau_n = HMAC(key, canon({producerSeqAtDelivery, consumerSeq, capacity,
 *                           contentHash[, prevTag]}))
 */
export function rbsaTag(keyHex: string, input: RbsaTagInput): string {
  const fields: Record<string, unknown> = {
    producerSeqAtDelivery: input.producerSeqAtDelivery,
    consumerSeq: input.consumerSeq,
    capacity: input.capacity,
    contentHash: input.contentHash,
  };
  if (input.prevTag !== undefined) fields["prevTag"] = input.prevTag;
  return hmacSha256hex(keyHex, canonicalize(fields));
}

/** Verify an RBSA tag (content/sequence authenticity only; call rbsaGate separately for the freshness verdict). */
export function rbsaVerify(keyHex: string, input: RbsaTagInput, expectedTag: string): boolean {
  try {
    return rbsaTag(keyHex, input) === expectedTag;
  } catch {
    return false;
  }
}
