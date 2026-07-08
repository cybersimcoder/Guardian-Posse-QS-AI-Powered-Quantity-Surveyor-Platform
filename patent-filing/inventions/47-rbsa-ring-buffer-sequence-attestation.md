# Invention Disclosure #47 — Ring-Buffer Sequence Attestation (RBSA): Cryptographic Cross-Checking of a Bounded Producer/Consumer Hand-Off's Two Independent Sequence Counters

> Source-of-truth disclosure. Filing packet in `applications/47-rbsa-ring-buffer-sequence-attestation.md`.
> Honesty rules: claim the specific dual-counter binding rule that lets a downstream verifier detect
> a stale overwrite or a delivery-order fault from the chain alone, not ring buffers or wear-leveling
> in the abstract, and not that the current maritime harness build has dropped a frame.

## Inventor / assignee
- Inventor: James Michael Collins
- Assignee: Guardian Posse, LLC
- Conception: 2026-07-08; reduction to practice: live in `lib/verigate-contract/src/ringBufferSequenceAttestation.ts`
- Status: preparing (not yet filed)

## Field
CRTA-family (Invention #01) chain-tag extension for bounded, cross-thread or cross-process
producer/consumer hand-offs (a fixed-capacity ring buffer, lock-free queue, or network relay).

## The problem — a structural blind spot in every bounded hand-off
Standard CRTA binds a `sequence` field into every tag, but that number is supplied by whichever
side of the hand-off calls the tagging function — typically the consumer. In a real bounded
hand-off such as `native/maritime-linux-harness`'s ring buffer, the producer thread tracks its
own wrapped write index (`s_ring_head` modulo `kRingCapacity`) and the consumer thread tracks its
own wrapped read index (`s_ring_tail`), but nothing downstream of the consumer ever observes both
counters together. A verifier watching only the consumer's numbered output stream (0, 1, 2, ...)
cannot distinguish "every frame the producer wrote was delivered in order" from "the consumer
numbered whatever frames happened to reach it" — the two threads' bookkeeping is never
cross-checked, cryptographically or otherwise. This is a gap in the hand-off PATTERN, present
whether the specific implementation is currently blocking (preventing silent drop) or a future
non-blocking/distributed variant that could overwrite an unread slot.

## The construction
### Dual-counter binding rule
Each side additionally maintains a TOTAL, never-wrapped monotonic counter distinct from its
wrapped array index:
- `producerSeq` — total frames ever written
- `consumerSeq` — total frames ever read

The tag for the frame delivered as `consumerSeq = n` binds both counters plus the hand-off's
fixed capacity:

    tau_n = HMAC(key, {producerSeqAtDelivery, consumerSeq: n, capacity, contentHash[, prevTag]})

A verifier holding only the chain — no access to the ring buffer's internal state — can now
recompute, from `producerSeqAtDelivery` and `consumerSeq` alone, whether the hand-off could
possibly have delivered this frame without a stale overwrite.

### Gate rule (RBSA.1 / RBSA.3)
    verdict = SEQUENCE_FAULT        if consumerSeq did not increase by exactly 1
    verdict = STALE_OVERWRITTEN     if producerSeqAtDelivery - consumerSeq > capacity
    verdict = FRESH                 otherwise

### Formal properties (proved, Isabelle/HOL, no sorrys)
**RBSA.1 (stale-overwrite soundness):** in-order delivery with a producer lead exceeding
`capacity` is always classified STALE_OVERWRITTEN — a bounded hand-off of capacity C can only
ever hold the most recent C unread frames, so a lead beyond C means the slot has necessarily
already been reused.

**RBSA.2 (fresh iff safe):** the gate outputs FRESH exactly when delivery is in order AND the
producer lead is within capacity — RBSA makes no further claim in this case; standard CRTA
content verification governs unchanged, so RBSA and CRTA compose without either overriding the
other's positive result.

**RBSA.3 (monotonicity / sequencing-fault priority):** any consumer sequence delta other than
exactly +1 is classified SEQUENCE_FAULT regardless of what the producer/consumer lead would
otherwise indicate — a gap or reorder is never silently reinterpreted as a stale-but-in-order
delivery.

## Embodiments
- **First-frame delivery.** `prevConsumerSeq = null` on the first frame; the in-order check is
  vacuously satisfied and the verdict reduces to the capacity check alone.
- **Chain composition.** `prevTag` links successive RBSA tags into a chain, mirroring CRTA's own
  `prevTag` linkage, so tampering with an earlier delivery's recorded counters is independently
  detectable via chain-break, not only via the gate's per-frame verdict.
- **Pattern generality.** The same dual-counter binding applies to any bounded hand-off with a
  fixed capacity — ring buffer, lock-free SPSC queue, or a network relay with a bounded
  in-flight window — not only the specific harness that motivated it.

## What is claimed
(1) A tagging scheme that binds a producer's total write count and a consumer's total read count,
together with the hand-off's fixed capacity, into every delivered-frame's authentication tag.
(2) A gate that classifies each delivery as fresh, stale-overwritten, or a sequencing fault from
those two counters and the capacity alone, without access to the hand-off's internal wrapped
indices. (3) RBSA.1/2/3 formal properties (proved). Not claimed: ring buffers, wear-leveling, or
producer/consumer synchronization in the abstract — only this specific dual-counter binding and
three-way verdict rule.

## Honesty / scope note
RBSA.1/2/3 proved in `formal/LeapB/RingBufferSequenceAttestation_Properties.thy` (Isabelle/HOL,
no sorrys). Isabelle absent from the deployment image; source-audited via `proofs:check` (see
`formal-proofs-honesty-gate` convention), pending kernel confirmation. Live in
`lib/verigate-contract/src/ringBufferSequenceAttestation.ts`. This is a proposed extension to the
hand-off pattern used in `native/maritime-linux-harness`; that harness's current C++ build tracks
only the wrapped `s_ring_head`/`s_ring_tail` indices and does not yet emit the two total counters
or compute this tag — RBSA closes a class-of-hand-off gap; it does not claim the current build
has dropped a frame. Security reduces to HMAC-SHA256 pseudorandomness, the same base as CRTA #01.
