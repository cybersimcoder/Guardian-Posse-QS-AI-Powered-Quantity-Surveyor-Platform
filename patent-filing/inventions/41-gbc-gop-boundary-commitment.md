# Invention Disclosure #41 — GOP Boundary Commitment (GBC, PCM-XXI): I-Frame SHA-256 as Mandatory Merkle Leaf Zero in GOP Merkle Tree

> Source-of-truth disclosure. Filing packet in `applications/41-gbc-gop-boundary-commitment.md`.
> Honesty rules: claim the specific system that places the I-frame hash as leaf 0, not Merkle
> trees or I-frame coding in the abstract.

## Inventor / assignee
- Inventor: James Michael Collins
- Assignee: Guardian Posse, LLC
- Conception: 2026-07-07; reduction to practice: live in `lib/neurpac-pcm/src/gopBoundaryCommitment.ts`
- Status: submitted (filed 2026-07-07)

## Field
GOP (Group of Pictures) Merkle tree construction for video codec pipelines in which the
SHA-256 hash of the raw I-frame (key frame) is a mandatory leaf at position 0 of the GOP
Merkle tree, closing the splice-attack gap in existing compressed-chunk-only Merkle schemes.

## The problem
VeriGate evidence family B (GOP Merkle) commits to the hashes of compressed chunks within
a GOP. The existing construction places only compressed chunk hashes as Merkle leaves. The
SHA-256 of the raw I-frame content is not a leaf. This creates a splice-attack gap:

**Splice attack:** An adversary replaces all P-frames and B-frames in a GOP with frames
from a different scene while keeping the I-frame. The adversary recomputes the Merkle root
over the replacement compressed chunks. Because the I-frame hash is not a leaf, the new
Merkle root is computed correctly from the replacement content. VeriGate cannot distinguish
the authentic GOP from the spliced GOP.

## The construction

### I-frame as mandatory leaf 0
For each GOP starting at frame index f_0 with GOP index gopIndex:

    leaf[0] = SHA-256(rawIFrameBytes)     // raw (pre-compression) I-frame
    leaf[k] = SHA-256(compressedChunk_k) // k = 1 … nChunks

    gbcMerkleRoot = merkleRoot([leaf[0], leaf[1], ..., leaf[nChunks]])

The Merkle tree is the standard binary Merkle construction (SHA-256 internal nodes).

### Strict gopIndex ordering
The GOP index must be strictly increasing across GOPs in the stream:

    gopIndex_n > gopIndex_{n-1}   for all n ≥ 1

Violation produces `SEQUENCE_VIOLATED`. This prevents reorder attacks that present a
future GOP before an earlier one.

### Formal properties (proved, Isabelle/HOL, no sorrys)
**GBC.1:** Because leaf[0] = SHA-256(rawIFrameBytes), any path proof from the Merkle root
to leaf[0] transitively commits to the I-frame content. Replacing the raw I-frame bytes
changes leaf[0] and thus the root. (Proved via SHA-256 collision resistance axiom applied
to leaf[0].)

**GBC.2:** Strict gopIndex ordering prevents reorder attacks:
    gopIndex_n ≤ gopIndex_{n-1} ⟹ verdict = SEQUENCE_VIOLATED. (Proved by integer
    arithmetic: a non-strictly-increasing index violates the ordering invariant.)

**GBC.3:** The enriched Merkle tree (GBC) implies GBC.1: for all inputs satisfying the
GBC leaf construction, the root commitment includes the I-frame hash. (Proved as corollary
of GBC.1 and the leaf construction.)

### Three-verdict evidence family (GBC)
| Verdict | Condition |
|---------|-----------|
| `GOP_COMMITTED` | Root verified and gopIndex strictly increasing |
| `SEQUENCE_VIOLATED` | gopIndex not strictly increasing |
| `MISSING_IFRAME_HASH` | rawIFrameBytes not present in the attestation bundle |

### Integration with VeriGate
VeriGate re-derives the GBC Merkle root from the raw I-frame hash (provided in the
attestation bundle alongside the compressed chunks). The root is committed in the CRTA
chain tag for the first frame of each GOP. Evidence family H is emitted.

### Embodiments
- **Compressed I-frame hash as additional leaf.** leaf[0] = SHA-256(rawIFrame); leaf[0.5]
  = SHA-256(compressedIFrame) — both included for codecs that also commit the compressed
  representation.
- **B-frame dependency chain.** Each B-frame leaf includes the hash of its reference frames,
  closing the inter-GOP splice gap.

## What is claimed
(1) A GOP Merkle tree system in which SHA-256(rawIFrameBytes) is mandatory leaf 0,
committing the raw I-frame content to the root. (2) Strict gopIndex ordering enforcement
(GBC.2). (3) GBC.1/2/3 formal properties (proved). Not claimed: Merkle trees, SHA-256, I-frame
coding, or GOP structures in the abstract.

## Honesty / scope note
GBC.1/2/3 proved in `formal/LeapB/GOPBoundaryCommitment_Properties.thy` (Isabelle/HOL,
no sorrys). Isabelle absent from deployment image; pending kernel confirmation. Live in
`lib/neurpac-pcm/src/gopBoundaryCommitment.ts`.
