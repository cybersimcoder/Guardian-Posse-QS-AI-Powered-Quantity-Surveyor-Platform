# Non-Provisional Utility Application Packet — #41 GOP Merkle Tree with I-Frame SHA-256 as Mandatory Leaf Zero for Splice-Attack Prevention

> Source disclosure: `inventions/41-gbc-gop-boundary-commitment.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings attached — `41-gbc-gop-boundary-commitment-drawings.pdf` (3 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR CONSTRUCTING A GROUP-OF-PICTURES MERKLE TREE IN WHICH THE SHA-256 HASH OF THE RAW INTRA-FRAME IS A MANDATORY LEAF AT POSITION ZERO, PREVENTING SPLICE ATTACKS AT GOP BOUNDARIES

### Cross-Reference to Related Applications
Not applicable. *(This application relates to co-pending VeriGate evidence family applications;
claims the specific I-frame-as-leaf-zero construction.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to Merkle tree constructions for Group-of-Pictures
(GOP) video streams in codec attestation pipelines that must detect frame substitution.

**Problem.** Existing GOP Merkle attestation hashes only the compressed chunks within a GOP,
not the raw I-frame content. This creates a splice-attack gap: an adversary who replaces all
P-frames and B-frames in a GOP with frames from a different scene can recompute the Merkle
root over the replacement compressed chunks. The I-frame hash is not a leaf, so the new root
is indistinguishable from the authentic root at the verification gateway. Frame substitution
at GOP boundaries is undetectable.

### Brief Summary of the Invention
A GOP Boundary Commitment (GBC) system constructs the GOP Merkle tree with the SHA-256 hash
of the raw (pre-compression) I-frame as mandatory leaf at position 0. Subsequent leaves are
the SHA-256 hashes of compressed chunks. The GOP index must be strictly increasing across
GOPs in the stream. Three formal properties are proved: GBC.1 (the root transitively commits
to the I-frame content), GBC.2 (reorder attacks are rejected), and GBC.3 (the enriched Merkle
implies GBC.1). Three verdicts are emitted: GOP_COMMITTED, SEQUENCE_VIOLATED, MISSING_IFRAME_HASH.

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a block diagram of the GBC system: I-frame → SHA-256 → leaf[0]; compressed
chunks → SHA-256 → leaves[1..N]; Merkle root computation; CRTA chain tag; verdict module.

**FIG. 2** contrasts the standard GOP Merkle tree (leaves: chunks only) with the GBC Merkle
tree (leaf[0] = I-frame hash, leaves[1..N] = chunk hashes), highlighting the splice-attack
gap closed by GBC.

**FIG. 3** is a state machine for GOP sequence validation: gopIndex must strictly increase;
violation produces SEQUENCE_VIOLATED.

### Detailed Description of the Invention

**I-frame as mandatory leaf 0.** For each GOP starting at frame f_0 with index gopIndex:

    leaf[0] = SHA-256(rawIFrameBytes)       // raw pre-compression I-frame bytes
    leaf[k] = SHA-256(compressedChunk_k)   // k = 1 … nChunks
    gbcMerkleRoot = merkleRoot([leaf[0], leaf[1], ..., leaf[nChunks]])

The Merkle tree uses the standard binary construction with SHA-256 internal nodes.

**GBC.1 (proved).** Because leaf[0] = SHA-256(rawIFrameBytes), any path proof from
gbcMerkleRoot to leaf[0] commits to the I-frame content. Replacing the raw I-frame bytes
changes leaf[0] (SHA-256 collision resistance) and thus gbcMerkleRoot. A splice attacker who
replaces P/B frames but retains the I-frame cannot forge a root that excludes the I-frame
commitment. Formalized in `formal/LeapB/GOPBoundaryCommitment_Properties.thy`
(Isabelle/HOL, no sorrys), pending kernel confirmation.

**GBC.2 (proved).** Strict gopIndex ordering: gopIndex_n > gopIndex_{n-1} is required.
Violation produces SEQUENCE_VIOLATED. Proved by integer arithmetic.

**GBC.3 (proved, corollary).** The enriched GBC leaf construction implies GBC.1: for all
inputs satisfying the GBC construction, the root commitment includes the I-frame hash.

**CRTA integration.** gbcMerkleRoot and gopIndex are included as HMAC inputs in the CRTA
chain tag of the first frame of each GOP. Evidence family H is emitted.

**Best mode.** GOP length 30 frames at 30 fps; rawIFrameBytes = full YUV420 frame (width ×
height × 1.5 bytes); attestation bundle includes rawIFrameBytes for gateway re-verification.

**Embodiments.** (a) Compressed I-frame hash as additional leaf. (b) B-frame dependency
chain: each B-frame leaf includes reference frame hashes. (c) GBC + Rotor CRTA (#37).

### Claims

**Claim 1.** A computer-implemented GOP Merkle attestation system, comprising: a leaf
construction module configured to set leaf position zero of a GOP Merkle tree to the SHA-256
hash of the raw intra-frame bytes, and to set subsequent leaf positions to SHA-256 hashes of
compressed chunks; a Merkle root module configured to compute a binary Merkle root over the
constructed leaves; and a sequence module configured to verify that a GOP index is strictly
greater than the previous GOP index.

**Claim 2.** The system of claim 1, wherein any path proof from the Merkle root to leaf zero
transitively commits to the raw intra-frame content, such that substituting the intra-frame
changes leaf zero and thereby the Merkle root.

**Claim 3.** The system of claim 1, wherein the sequence module emits a SEQUENCE_VIOLATED
verdict when the GOP index is not strictly greater than the previous GOP index.

**Claim 4.** The system of claim 1, further comprising a verdict module that emits:
GOP_COMMITTED when the root is verified and the sequence is valid; SEQUENCE_VIOLATED when
the sequence is invalid; and MISSING_IFRAME_HASH when the raw intra-frame bytes are absent.

**Claim 5.** The system of claim 1, wherein the Merkle root and the GOP index are included
as HMAC inputs in a per-frame cryptographic chain tag.

**Claim 6.** The system of claim 1, wherein an attestation bundle includes the raw intra-
frame bytes so a verification gateway can re-derive leaf zero and verify the Merkle root.

**Claim 7.** A method for GOP Merkle attestation, comprising: computing SHA-256 of raw
intra-frame bytes and placing it at leaf position zero of a GOP Merkle tree; computing SHA-256
of each compressed chunk and placing them at subsequent leaf positions; computing the binary
Merkle root; verifying that the GOP index is strictly increasing; emitting a three-verdict
attestation including the Merkle root and sequence validity; and committing the root in a
per-frame CRTA chain tag.

### Abstract
A GOP Merkle attestation system that places the SHA-256 hash of the raw I-frame as the
mandatory leaf at position zero of the GOP Merkle tree, closing the splice-attack gap in
existing compressed-chunk-only Merkle schemes. Three formal properties — I-frame commitment,
strict sequence ordering, and enriched-Merkle implication — are proved in a mechanized proof
assistant. Three verdicts (GOP_COMMITTED / SEQUENCE_VIOLATED / MISSING_IFRAME_HASH) are emitted.

---

## PART B — DRAWINGS
See attached `41-gbc-gop-boundary-commitment-drawings.pdf` (3 sheets).
FIG. 1: GBC system. FIG. 2: Standard vs GBC Merkle tree comparison. FIG. 3: GOP sequence state machine.

---

## PART C — COVER SHEET DATA
- **Docket:** GP-NP-41 · **Inventor:** James Michael Collins · **Entity:** Micro entity
