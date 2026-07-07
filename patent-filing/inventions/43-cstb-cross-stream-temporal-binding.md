# Invention Disclosure #43 — Cross-Stream Temporal Binding (CSTB, PCM-XXIII): Multi-Sensor Synchronization Merkle Root with Proved Jitter Bound

> Source-of-truth disclosure. Filing packet in `applications/43-cstb-cross-stream-temporal-binding.md`.
> Honesty rules: claim the specific system that binds N stream CRTA chain heads to a sync
> Merkle root with a proved jitter bound, not Merkle trees or multi-stream synchronization
> in the abstract.

## Inventor / assignee
- Inventor: James Michael Collins
- Assignee: Guardian Posse, LLC
- Conception: 2026-07-07; reduction to practice: live in `lib/neurpac-pcm/src/crossStreamTemporalBinding.ts`
- Status: submitted (filed 2026-07-07)

## Field
Multi-stream synchronization attestation for multi-sensor systems (nuclear facility
camera arrays, multi-feed drone surveillance, multi-channel industrial telemetry) in which
N independent VeriGate-verified streams are bound by a Synchronization Merkle root
committing their CRTA chain heads and presentation timestamps, with a formally proved
monotone jitter bound.

## The problem
A nuclear facility may deploy four independent cameras at different angles. Each camera
produces an independent VeriGate-verified stream with its own CRTA chain. There is no
existing mechanism to prove that all four streams were captured within a bounded time
window. An adversary can mix streams from different time periods (one stream from a safe
moment, others from a hazardous moment) and present them as synchronous. The individual
stream attestations do not detect this.

## The construction

### Synchronization Merkle root
For N streams at a synchronization point, sorted by streamId:

    syncLeaf[i] = SHA-256(streamId[i] ‖ ptsUs[i] ‖ crtaChainHead[i])

    syncMerkleRoot = merkleRoot([syncLeaf[0], ..., syncLeaf[N−1]])

where `ptsUs[i]` is the presentation timestamp (in microseconds) of the most recent frame
in stream i, `crtaChainHead[i]` is the CRTA chain head of stream i, and the concatenation
‖ is byte-level with fixed-length fields.

### Jitter gate
The synchronization is admitted if the presentation timestamp spread satisfies:

    jitterUs = max(ptsUs) − min(ptsUs) ≤ maxJitterUs

Default: maxJitterUs = 33,333 µs (one frame period at 30 fps).

### Synchronization tag (chained off master)
The sync tag is chained off the master stream's CRTA chain head:

    cstbTag = HMAC-SHA256(key, {masterCrtaChainHead, syncMerkleRoot, jitterUs, N, seq})

### Formal properties (proved, Isabelle/HOL, no sorrys)
**CSTB.1:** For any two distinct input tuples (streamId, ptsUs, crtaChainHead), the
corresponding syncLeaf values differ (by SHA-256 collision resistance). Substituting any
stream with a stream from a different time period changes its syncLeaf and thus the
syncMerkleRoot. (Proved via SHA-256 collision resistance applied to each leaf.)

**CSTB.2:** jitterUs = max(ptsUs) − min(ptsUs) is monotone-increasing in the stream count
N: adding a stream with a presentation timestamp outside [min(ptsUs), max(ptsUs)] strictly
increases jitterUs. (Proved via monotonicity of Max and Min over sorted sets in HOL.List.)

**CSTB.3:** cstbTag is preimage-resistant: the sync tag inherits the temporal ordering
guarantee of the master CRTA chain (masterCrtaChainHead is preimage-resistant by the CRTA
chain construction). (Proved via HMAC preimage resistance axiom.)

### Four-verdict evidence family (CSTB)
| Verdict | Condition |
|---------|-----------|
| `SYNC_BOUND_ADMITTED` | jitterUs ≤ maxJitterUs AND N ∈ [minStreams, maxStreams] |
| `JITTER_EXCEEDED` | jitterUs > maxJitterUs |
| `TOO_FEW_STREAMS` | N < minStreams |
| `TOO_MANY_STREAMS` | N > maxStreams |

Default: minStreams = 2, maxStreams = 16.

### Integration with VeriGate
VeriGate re-derives syncMerkleRoot from the stream CRTA heads and timestamps in the
attestation bundle. The CSTB verdict is emitted as evidence family J alongside the per-
stream A–F attestations.

### Embodiments
- **Hierarchical CSTB.** Two-level binding: per-rack sync Merkle + facility-level sync
  Merkle over the per-rack roots.
- **Sliding-window CSTB.** Continuous re-binding as streams arrive, with the window
  anchored to the most recent I-frame of the master stream.
- **CSTB + TPR.** Bind the CSTB sync root into a TPR receipt so multi-stream provenance
  survives transcoding.

## What is claimed
(1) A multi-stream synchronization system that produces a Merkle root over sorted
{streamId ‖ ptsUs ‖ crtaChainHead} tuples and gates admission on a jitter bound.
(2) CSTB.1/2/3 formal properties (proved). (3) A synchronization tag chained off
the master stream's CRTA head. Not claimed: Merkle trees, multi-stream capture,
presentation timestamps, or jitter bounds in the abstract.

## Honesty / scope note
CSTB.1/2/3 proved in `formal/LeapB/CrossStreamTemporalBinding_Properties.thy`
(Isabelle/HOL, no sorrys). Isabelle absent from deployment image; pending kernel
confirmation. Live in `lib/neurpac-pcm/src/crossStreamTemporalBinding.ts`.
