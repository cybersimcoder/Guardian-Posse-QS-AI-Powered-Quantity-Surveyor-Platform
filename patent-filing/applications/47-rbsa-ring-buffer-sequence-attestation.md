# Non-Provisional Utility Application Packet — #47 Cryptographic Cross-Checking of a Bounded Producer/Consumer Hand-Off's Two Independent Sequence Counters

> Source disclosure: `inventions/47-rbsa-ring-buffer-sequence-attestation.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings attached — `47-rbsa-ring-buffer-sequence-attestation-drawings.pdf` (2 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR CRYPTOGRAPHICALLY BINDING INDEPENDENT PRODUCER AND CONSUMER SEQUENCE COUNTERS ACROSS A BOUNDED HAND-OFF TO DETECT STALE OVERWRITES AND DELIVERY-ORDER FAULTS

### Cross-Reference to Related Applications
Not applicable. *(This application relates to co-pending applications directed to the base
chained-tag authentication scheme (CRTA) this construction extends.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to authenticated, chained-tag verification of data
delivered across a bounded, fixed-capacity hand-off between a producer process or thread and a
consumer process or thread.

**Problem.** In a bounded hand-off such as a ring buffer, each side tracks its own wrapped
position counter (a write index and a read index, each modulo the hand-off's fixed capacity), but
a verifier observing only the consumer's numbered output stream has no way to determine whether
every frame the producer wrote was in fact delivered in order, or whether the producer's write
position has advanced far enough beyond the consumer's read position that the slot about to be
read has already been overwritten with newer content. Because the two sides' position counters
are never jointly presented to a downstream verifier, this class of hand-off provides no
cryptographic evidence of delivery freshness or order.

### Brief Summary of the Invention
A tagging scheme requires each side of a bounded hand-off to additionally maintain a total,
never-wrapped monotonic counter distinct from its wrapped array index. The authentication tag
computed for each delivered unit of data binds both counters, together with the hand-off's fixed
capacity, at the moment of delivery. A gate function computes, from the two counters and the
capacity alone, one of three verdicts: a stale-overwrite verdict when the producer's counter has
advanced beyond the consumer's counter by more than the capacity; a sequencing-fault verdict when
the consumer's counter has not advanced by exactly one delivered unit since the prior delivery;
and a fresh verdict otherwise. Three formal properties are proved: stale-overwrite soundness,
fresh-iff-safe equivalence, and sequencing-fault priority over the stale-overwrite check.

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a block diagram: producer total counter and consumer total counter, together with
the hand-off's fixed capacity and a content hash, feeding a tag-computation module and a
three-way gate module.

**FIG. 2** is a decision diagram over the three possible verdicts (fresh, stale-overwritten,
sequencing fault), showing the sequencing-fault check's priority over the capacity comparison.

### Detailed Description of the Invention

**Inputs.** For each delivered unit `n`: `producerSeqAtDelivery` (the producer's total write
count as of this delivery), `consumerSeq = n` (the consumer's total read count, including this
delivery), the hand-off's fixed `capacity`, a `contentHash` of the delivered bytes, and an
optional `prevTag` chaining this tag to the immediately preceding delivery's tag.

**Tag computation.**

    tau_n = HMAC(key, canon({producerSeqAtDelivery, consumerSeq, capacity, contentHash[, prevTag]}))

**Gate computation**, given the immediately preceding delivery's `consumerSeq` (or none, on the
first delivery):

    if consumerSeq != previousConsumerSeq + 1 (or this is not the first delivery and no prior value is available): SEQUENCE_FAULT
    else if producerSeqAtDelivery - consumerSeq > capacity: STALE_OVERWRITTEN
    else: FRESH

**RBSA.1 (proved, stale-overwrite soundness).** When delivery is in order and the producer's
counter exceeds the consumer's counter by more than `capacity`, the gate outputs
STALE_OVERWRITTEN. Formalized in
`formal/LeapB/RingBufferSequenceAttestation_Properties.thy` (Isabelle/HOL, no sorrys).

**RBSA.2 (proved, fresh-iff-safe).** The gate outputs FRESH if and only if delivery is in order
and the producer/consumer counter difference does not exceed `capacity`.

**RBSA.3 (proved, sequencing-fault priority).** Any consumer counter value other than the prior
value plus one is classified SEQUENCE_FAULT regardless of the producer/consumer counter
difference, so a gap or reorder is never reclassified as a stale-but-in-order delivery.

**Best mode.** The two total counters are maintained independently by the producer and consumer
sides of the existing hand-off implementation and are never wrapped, distinguishing them from any
addressing index already used to locate a slot within the fixed-capacity storage.

**Embodiments.** (a) A hand-off with no prior delivery, in which the sequencing check is
vacuously satisfied. (b) Chaining successive tags via `prevTag` so that tampering with an earlier
delivery's recorded counters is independently detectable through chain breakage. (c) Application
of the same dual-counter binding to a lock-free single-producer/single-consumer queue or a
network relay with a bounded in-flight window, in addition to a ring buffer.

### Claims

**Claim 1.** A computer-implemented system for authenticating data delivered across a bounded
hand-off, comprising: a tagging module configured to compute an authentication tag over a data
unit's content together with a producer-side total delivery count, a consumer-side total delivery
count, and a fixed capacity value of the hand-off; and a gate module configured to classify the
data unit's delivery as fresh, stale-overwritten, or a sequencing fault, based solely on the
producer-side total count, the consumer-side total count, and the fixed capacity value.

**Claim 2.** The system of claim 1, wherein the gate module outputs a stale-overwritten
classification when the producer-side total count exceeds the consumer-side total count by more
than the fixed capacity value.

**Claim 3.** The system of claim 1, wherein the gate module outputs a sequencing-fault
classification when the consumer-side total count does not equal the immediately preceding
delivery's consumer-side total count incremented by exactly one, irrespective of the values of
the producer-side total count or the fixed capacity value.

**Claim 4.** The system of claim 1, wherein the authentication tag further incorporates a
preceding data unit's authentication tag, forming a chained sequence of tags.

**Claim 5.** A method for detecting a stale overwrite in a bounded producer/consumer hand-off,
comprising: maintaining, on a producer side, a total, non-wrapping count of data units written;
maintaining, on a consumer side, a total, non-wrapping count of data units read; computing, for
each delivered data unit, an authentication tag binding both counts and a fixed capacity value of
the hand-off; and classifying the delivery, from the two counts and the fixed capacity value
alone, as fresh when the producer-side count does not exceed the consumer-side count by more than
the fixed capacity value, and otherwise as stale-overwritten.

**Claim 6.** The method of claim 5, further comprising classifying a delivery as a sequencing
fault, in priority over the stale-overwritten classification, when the consumer-side count does
not increase by exactly one relative to the immediately preceding delivery.

### Abstract
A tagging and gating scheme for a bounded producer/consumer hand-off in which each side maintains
an independent, non-wrapping total delivery count. Each delivered unit's authentication tag binds
both counts and the hand-off's fixed capacity. A gate function classifies each delivery, from
those two counts and the capacity alone, as fresh, stale-overwritten (the producer has advanced
far enough to have overwritten the slot before it was read), or a sequencing fault (the consumer's
count did not advance by exactly one). Three formal properties — stale-overwrite soundness,
fresh-iff-safe equivalence, and sequencing-fault priority — are proved in a mechanized proof
assistant.

---

## PART B — DRAWINGS
See attached `47-rbsa-ring-buffer-sequence-attestation-drawings.pdf` (2 sheets).
FIG. 1: dual-counter tagging block diagram. FIG. 2: three-way verdict decision diagram.

---

## PART C — COVER SHEET DATA
- **Docket:** GP-NP-47 · **Inventor:** James Michael Collins · **Entity:** Micro entity
