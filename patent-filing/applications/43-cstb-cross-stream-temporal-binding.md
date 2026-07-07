# Non-Provisional Utility Application Packet — #43 Multi-Sensor Stream Synchronization Merkle Root with Proved Monotone Jitter Bound

> Source disclosure: `inventions/43-cstb-cross-stream-temporal-binding.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings attached — `43-cstb-cross-stream-temporal-binding-drawings.pdf` (3 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR BINDING MULTIPLE INDEPENDENTLY-VERIFIED SENSOR VIDEO STREAMS TO A SYNCHRONIZATION MERKLE ROOT WITH A FORMALLY PROVED MONOTONE JITTER BOUND

### Cross-Reference to Related Applications
Not applicable. *(This application relates to co-pending CRTA chain applications; claims the
specific multi-stream synchronization Merkle root and jitter bound described herein.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to multi-stream synchronization attestation for
multi-sensor video systems (nuclear facility camera arrays, multi-feed drone surveillance,
industrial telemetry), in which independent VeriGate-verified streams must be proved to have
been captured within a bounded time window.

**Problem.** Each camera in a multi-sensor array produces an independent VeriGate-verified
stream with its own CRTA chain. No existing mechanism proves that all streams were captured
within a bounded time window. An adversary can mix streams from different time periods —
one stream from a safe moment, others from a hazardous moment — and present them as
synchronous. The individual per-stream attestations do not detect temporal mixing because
they are independently verified without reference to each other.

### Brief Summary of the Invention
A Cross-Stream Temporal Binding (CSTB) system produces a Synchronization Merkle root over
sorted tuples of (streamId ‖ ptsUs ‖ crtaChainHead) from N independently-verified streams,
gates admission on a configurable maximum jitter bound, and chains the synchronization tag
off the master stream's CRTA chain head. Three formal properties are proved: CSTB.1
(substituting any stream changes the Merkle root); CSTB.2 (jitter is monotone-increasing
in stream count); CSTB.3 (synchronization tag inherits the master's temporal ordering).
Four verdicts are emitted: SYNC_BOUND_ADMITTED, JITTER_EXCEEDED, TOO_FEW_STREAMS,
TOO_MANY_STREAMS.

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a block diagram of the CSTB system: N stream CRTA heads + timestamps → sort
by streamId → leaf construction → syncMerkleRoot → jitter gate → CSTB tag → verdict.

**FIG. 2** illustrates the Synchronization Merkle tree with four streams (Cam α/β/γ/δ),
their ptsUs offsets, and the jitter calculation: jitterUs = max(ptsUs) − min(ptsUs).

**FIG. 3** is a four-verdict state machine: SYNC_BOUND_ADMITTED (jitterUs ≤ maxJitterUs, N
in range) → JITTER_EXCEEDED / TOO_FEW_STREAMS / TOO_MANY_STREAMS.

### Detailed Description of the Invention

**Synchronization Merkle root.** For N streams at a synchronization point, the streams are
sorted by streamId (lexicographic) to ensure deterministic leaf ordering. For each stream i:

    syncLeaf[i] = SHA-256(streamId[i] ‖ ptsUs[i] ‖ crtaChainHead[i])

where ‖ denotes byte concatenation with fixed-width fields (streamId UTF-8 padded to 64
bytes; ptsUs as uint64-le; crtaChainHead as 32 bytes), and:

    syncMerkleRoot = merkleRoot([syncLeaf[0], ..., syncLeaf[N−1]])

using the standard binary Merkle construction with SHA-256 internal nodes.

**Jitter gate.** The jitter is computed as:

    jitterUs = max(ptsUs[0..N-1]) − min(ptsUs[0..N-1])

Admission requires jitterUs ≤ maxJitterUs. Default: 33,333 µs (one frame period at 30 fps).

**Synchronization tag (chained off master).** The CSTB tag is chained off the master stream
(stream 0, lexicographically first by streamId):

    cstbTag = HMAC-SHA256(key, {masterCrtaChainHead, syncMerkleRoot, jitterUs, N, seq})

**CSTB.1 (proved).** For any two distinct input tuples (streamId, ptsUs, crtaChainHead),
the corresponding syncLeaf values differ (SHA-256 collision resistance applied to the leaf
preimage). Substituting any stream changes its syncLeaf and thus syncMerkleRoot. Formalized
in `formal/LeapB/CrossStreamTemporalBinding_Properties.thy` (Isabelle/HOL, no sorrys).

**CSTB.2 (proved).** jitterUs is monotone-increasing in N: adding a stream with ptsUs
outside the current [min, max] interval strictly increases jitterUs. Proved via monotonicity
of Max and Min over HOL.List sorted sets.

**CSTB.3 (proved).** cstbTag inherits the temporal ordering guarantee of the master CRTA
chain: masterCrtaChainHead is preimage-resistant, so changing the master stream breaks
cstbTag. HMAC preimage resistance axiom applied to masterCrtaChainHead.

**Best mode.** N = 4 cameras at a nuclear facility; ptsUs sourced from a common GPS/PTP
clock synchronized across cameras; maxJitterUs = 33,333 µs; masterStream = lexicographically
first streamId.

**Embodiments.** (a) Hierarchical CSTB: per-rack sync root + facility-level root.
(b) Sliding-window CSTB: continuous re-binding as streams arrive.
(c) CSTB + TPR (#42): bind multi-stream sync root into a transcoding provenance receipt.

### Claims

**Claim 1.** A computer-implemented multi-stream synchronization system, comprising: a leaf
construction module configured to compute, for each of N video streams, a SHA-256 hash of a
concatenation of a stream identifier, a presentation timestamp in microseconds, and a CRTA
chain head; a Merkle root module configured to compute a binary Merkle root over the N
leaves sorted by stream identifier; and a jitter module configured to compute the difference
between the maximum and minimum presentation timestamps across the N streams.

**Claim 2.** The system of claim 1, further comprising a gate module configured to emit a
SYNC_BOUND_ADMITTED verdict when the jitter is at most a configured maximum jitter bound and
the stream count is within a configured range.

**Claim 3.** The system of claim 1, wherein substituting any stream changes its leaf value
and thereby the Merkle root.

**Claim 4.** The system of claim 1, wherein the jitter is monotone-increasing in the stream
count, such that adding a stream with a timestamp outside the current range strictly increases
the jitter.

**Claim 5.** The system of claim 1, further comprising a synchronization tag module that
computes an HMAC-SHA-256 over inputs comprising the Merkle root, the jitter, the stream
count, a sequence number, and the CRTA chain head of a master stream.

**Claim 6.** The system of claim 5, wherein the synchronization tag inherits the temporal
ordering guarantee of the master stream's CRTA chain.

**Claim 7.** The system of claim 2, wherein the gate module further emits: JITTER_EXCEEDED
when the jitter exceeds the maximum bound; TOO_FEW_STREAMS when the stream count is below
a minimum; and TOO_MANY_STREAMS when the stream count exceeds a maximum.

**Claim 8.** A method for multi-sensor video stream synchronization attestation, comprising:
collecting CRTA chain heads and presentation timestamps from N independently-verified video
streams; sorting streams by identifier; computing a leaf SHA-256 hash for each stream over
its identifier, timestamp, and chain head; computing a binary Merkle root over the leaves;
computing the timestamp jitter; gating admission on the jitter and stream count; computing
a synchronization tag chained off the master stream's CRTA head; and emitting a four-verdict
synchronization attestation.

### Abstract
A multi-sensor video stream synchronization system that produces a Merkle root over sorted
tuples of (streamId ‖ ptsUs ‖ crtaChainHead) from N independently-verified streams and gates
admission on a configurable maximum jitter bound. A synchronization tag is chained off the
master stream's CRTA chain head, inheriting its temporal ordering guarantee. Three formal
properties — stream substitution detection, monotone jitter, and master chain inheritance —
are proved in a mechanized proof assistant. Four verdicts are emitted per synchronization event.

---

## PART B — DRAWINGS
See attached `43-cstb-cross-stream-temporal-binding-drawings.pdf` (3 sheets).
FIG. 1: CSTB system block diagram. FIG. 2: Sync Merkle tree + jitter calculation.
FIG. 3: Four-verdict state machine.

---

## PART C — COVER SHEET DATA
- **Docket:** GP-NP-43 · **Inventor:** James Michael Collins · **Entity:** Micro entity
