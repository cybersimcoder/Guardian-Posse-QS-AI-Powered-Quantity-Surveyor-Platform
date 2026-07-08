# Invention Disclosure #46 — Quantization Provenance Binding (QPB, PCM-XXV): Codebook-Version Rollback Detection via a Dedicated Provenance Chain

> Source-of-truth disclosure. Filing packet in `applications/46-qpb-quantization-provenance-binding.md`.
> Honesty rules: claim the specific dedicated hash chain that classifies each new codebook
> binding against the maximum version previously bound for that codebookId, not codebook
> versioning or rollback detection in the abstract.

## Inventor / assignee
- Inventor: James Michael Collins
- Assignee: Guardian Posse, LLC
- Conception: 2026-07-08; reduction to practice: live in `lib/neurpac-pcm/src/quantizationProvenanceBinding.ts`
- Status: preparing (not yet filed — conceived after the 2026-07-07 filing batch)

## Field
Cryptographic provenance for the quantizer/codebook itself, as distinct from provenance of
individual codewords it produces. Creates VeriGate evidence family J.

## The problem — codebook identity is bound, codebook VERSION is not
Every NeurPac codeword's CRTA tag already commits to `codebookId` (see
`TobenSdkAdapter._surrogateEncode`), so a verifier can tell WHICH codebook produced a
codeword. The per-block tag material never includes `codebookVersion`. A rollback attack —
silently re-pointing the encoder at an older, already-superseded version of the SAME
codebookId (e.g. a version WearOracle had already flagged for retraining, or one predating a
security-relevant retrain) — changes no field the existing per-block tag inspects. The codec
keeps encoding successfully; no existing evidence family would ever flag it, because every
existing family (A/F/G/H/I) reasons about individual codewords or streams, not about the
quantizer's own version history over time.

## The construction

### Binding classification
Each time a codebook is (re)bound for use, the caller records a binding
`{codebookId, codebookVersion, epoch, boundAtMs}`. QPB tracks, per `codebookId`, the maximum
version ever previously bound, and classifies the new binding:

    CURRENT           codebookVersion  >  priorMax
    REPEAT            codebookVersion  =  priorMax
    VERSION_ROLLBACK  codebookVersion  <  priorMax
    UNKNOWN_CODEBOOK  no priorMax recorded (first sighting of this codebookId)

### Provenance chain (family J)
Bindings are chained, independent of and orthogonal to the per-block CRTA chain:

    qpbTag = HMAC-SHA256(key, {prevQpbTag, codebookId, codebookVersion, epoch, boundAtMs})

The chain starts at `QPB_GENESIS_TAG`. `verifyQpbChain` recomputes the entire chain — tags
AND verdicts — from a stored receipt log and reports the first index where either diverges.

### Formal properties (proved, Isabelle/HOL, no sorrys)
**QPB.1 (chain integrity):** if two binding materials hash to the same keyed tag, the
materials are equal (HMAC preimage resistance) — the standard CRTA-style chain argument used
throughout this portfolio (same pattern as CSTB.3, TPR.1).

**QPB.2 (rollback soundness):** the verdict is `VERSION_ROLLBACK` if and only if the newly
bound version is strictly less than the maximum version ever previously bound for that
codebookId — proved both directly from the classification rule and, separately, as a
corollary over the version-history fold (`priorMaxOf`), so a real rollback is never
misclassified `CURRENT`, and `VERSION_ROLLBACK` is never produced on a version that is not
in fact a decrease from history.

### Evidence family J
| Verdict | Condition |
|---------|-----------|
| `CURRENT` | version strictly greater than every previously bound version for this codebookId |
| `REPEAT` | version equal to the last bound version (re-bind, e.g. process restart) |
| `VERSION_ROLLBACK` | version strictly less than the maximum previously bound |
| `UNKNOWN_CODEBOOK` | first binding ever observed for this codebookId in the chain |

### Integration with VeriGate
VeriGate re-derives the QPB chain from a stored binding log the same way it re-derives every
other evidence family: the family J verdict is emitted alongside the per-codeword CRTA
attestation and the other lettered families, but answers a different question — not "is this
codeword valid" but "is the quantizer that produced it the version it claims to be, relative
to what has been observed before."

## Embodiments
- **WearOracle-triggered rebinding.** `epoch` is sourced from WearOracle's own retrain/clone
  counter, so a codebook retrain is itself a QPB-chained event.
- **APWR-epoch cross-reference.** `epoch` may alternatively track APWR epoch count, binding
  wear-leveling maintenance cycles into the same provenance chain.
- **Multi-tenant codebook registry.** One `QuantizationProvenanceChain` instance tracks
  multiple `codebookId`s simultaneously (per-id `priorMax`), suited to a fleet running several
  concurrently active codebooks.

## What is claimed
(1) A provenance chain that classifies each new codebook-version binding against the maximum
version ever previously bound for the same codebook identifier into one of four verdicts,
including a `VERSION_ROLLBACK` verdict for a strict version decrease. (2) A hash chain over
binding records, orthogonal to and independent of any per-codeword attestation chain, keyed by
HMAC. (3) QPB.1/2 formal properties (proved). Not claimed: codebook versioning, rollback
detection, or provenance chains in the abstract — only this specific classification rule and
its dedicated chain, closing the gap left by codebookId-only binding in the existing per-block
tag.

## Honesty / scope note
QPB.1/2 proved in `formal/LeapB/QuantizationProvenanceBinding_Properties.thy` (Isabelle/HOL,
no sorrys). Isabelle absent from the deployment image; source-audited via `proofs:check`,
pending kernel confirmation. Live in `lib/neurpac-pcm/src/quantizationProvenanceBinding.ts`.
QPB detects a version downgrade relative to bindings it has itself observed in this chain; it
cannot detect a rollback to a version that was never bound while QPB was running, and — like
every other unkeyed CRTA-style tag in this codebase — is tamper-evident, not tamper-proof,
unless HMAC-keyed.
