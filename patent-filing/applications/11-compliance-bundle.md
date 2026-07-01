# Non-Provisional Utility Application Packet — #11 Verifiable Compliance Bundle

> Source disclosure: `inventions/11-verifiable-compliance-bundle.md`. Honesty rules
> per `_TEMPLATE.md`. This packet is filing-preparation assistance, not legal advice.

---

## Filing checklist (this application)
- [ ] PART A saved as DOCX for upload
- [ ] PART B drawings drafted
- [ ] PART C ADS entered (PTO/AIA/14)
- [ ] PTO/AIA/01 declaration signed (title matches PART A)
- [ ] Entity status decided (micro vs small)
- [ ] PART E references searched + filed as IDS
- [ ] Fees paid; receipt saved; STATUS.md updated

---

## PART A — SPECIFICATION

### Title of the Invention
VERIFIABLE COMPLIANCE BUNDLE BINDING A FIXED SIX-ARTIFACT LEAF SCHEMA OF AN AI VERIFICATION RUN UNDER A DOMAIN-SEPARATED COMMITMENT WITH SELECTIVE DISCLOSURE OF NON-PRIVILEGED LEAVES AND A PER-RUN TRANSPARENCY CHAIN

### Cross-Reference to Related Applications
Not applicable.

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to data integrity, selective disclosure, and audit
of automated decision systems, and more particularly to cryptographically binding the several
machine-readable compliance artifacts produced by a single automated verification run into one
per-run commitment that supports third-party verification of a disclosable subset without
revealing privileged artifacts.

**The problem.** An automated verification run, such as a run of an AI legal-verification
pipeline, can emit several independently-produced machine-readable compliance artifacts on a
single audit receipt — for example a hash of the run input, a hash of the run output, a hash
of retrieved grounding passages, the head of a citation-attestation chain, a hash of a
calibrated-confidence certificate, and a hash of a regulatory-evidence map. When these
artifacts exist only as separate fields on a receipt, three failure modes remain. First, there
is no single binding tying the artifacts of one run together, so a receipt can be assembled
from artifacts belonging to different runs — for instance combining the confidence certificate
of a favorable run with the output of an unfavorable one — without that recombination being
detectable. Second, disclosure is all-or-nothing: a party that wishes to demonstrate to a
regulator or to opposing counsel that its calibrated-confidence certificate and its
regulatory-evidence map are genuine must hand over the entire receipt, including the
privileged run input, the work-product output, and the grounded passages. Third, where runs
are recorded by a single writer in sequence, the writer can silently drop, insert, or reorder
runs because no per-run linkage makes that detectable downstream. There is a need for a
mechanism that binds the specific compliance artifacts of one run into a single commitment,
that allows a third party to verify a designated non-privileged subset of those artifacts
against a published commitment without being shown the privileged artifacts, and that links
each run's commitment to the previous run's commitment so that deletion, insertion, or
reordering of runs is detectable.

### Brief Summary of the Invention

A system commits the six per-run compliance artifacts of an automated verification run into a
single hash-tree root over a fixed, canonically-ordered set of labeled leaves
`[input, output, grounding, lcra-head, confidence-cert, regulatory-map]`, where each leaf
value is itself a hash or an explicit absent-sentinel and never raw privileged text. Leaf
hashing and internal-node hashing use distinct domain-separation prefixes so a leaf preimage
can never be reinterpreted as an internal-node preimage, and an odd node at any tree level is
promoted unchanged rather than duplicated. For each of exactly two designated non-privileged
leaves — the calibrated-confidence certificate and the regulatory-evidence map — the system
emits a hash-tree inclusion proof so that a third party can recompute the leaf hash from the
disclosed label and value, fold it up through the supplied sibling hashes, and confirm the
result equals the published root, while the privileged leaves appear only as opaque sibling
hashes and are never revealed. Each run further stores the previous run's root and a chained
head computed as a domain-separated hash of the previous root (or a genesis sentinel) and the
current root, so that editing a run, or deleting, inserting, or reordering a run, breaks
reproduction of a downstream chained head and is thereby detectable. The technical effect is a
single per-run binding that supports privilege-preserving selective disclosure and cross-run
tamper-evidence.

### Brief Description of the Several Views of the Drawing

- FIG. 1 is a block diagram of a verification engine, a single-writer ledger, and a
  third-party verifier embodying the verifiable compliance bundle.
- FIG. 2 illustrates the fixed six-leaf schema in canonical order and the domain-separated
  leaf and node hashing that fold the leaves into a per-run root.
- FIG. 3 is a flowchart of the selective-disclosure verification method for a non-privileged
  leaf against a published root.
- FIG. 4 illustrates the promote-odd folding of an odd number of nodes at a tree level.
- FIG. 5 is a diagram of the per-run transparency chain binding each run's root to the
  previous run's root through the chained head, and the detection of edit, deletion,
  insertion, and reordering.

### Detailed Description of the Invention

The following describes embodiments in sufficient detail to enable a person of ordinary skill
to make and use the invention, and discloses the best mode contemplated.

**System context (FIG. 1).** An automated verification engine performs a verification run and
produces six machine-readable compliance artifacts. A bundle builder commits those artifacts
into a per-run verifiable bundle. A single-writer ledger persists, per run, the bundle root,
the previous run's root, and a chained head. A third-party verifier — for example a regulator
or opposing counsel operating its own software, including in a browser without trusting the
serving system — verifies a disclosed subset of artifacts against a published root and verifies
the cross-run chain.

**The six artifacts (best-mode source values).** For a run of an AI legal-verification
pipeline the six artifacts are, in canonical order:
1. `input` — a hash of a canonical serialization of the run input (for example question,
   jurisdiction, and effective configuration).
2. `output` — a hash of a canonical serialization of the run output (for example verdict,
   answer, and citations).
3. `grounding` — a hash of the retrieved corpus passages, or an explicit grounding
   absent-sentinel when no grounding is present.
4. `lcra-head` — the head tag of a citation round-trip attestation chain for the run, or an
   explicit absent-sentinel when no such chain is present.
5. `confidence-cert` — a hash of a canonical serialization of a calibrated-confidence
   certificate, in the best mode a hash of `{rawConfidence, calibratedConfidence,
   calibrationApplied, verdict}`.
6. `regulatory-map` — a hash of a canonical serialization of a regulatory-evidence map.

Every leaf value is therefore itself a fixed-shape hash or tag (or a sentinel), never raw
privileged text, so that even a revealed leaf hash discloses nothing about the underlying
content beyond the fact that the leaf commits to that artifact.

**Constants and labels.** A version tag `BUNDLE_VERSION` (best mode `"vcb-1"`) identifies the
commitment scheme. Three distinct domain-separation prefixes are used, each terminated by a NUL
byte (`\u0000`, denoted below as `\0`):
- `LEAF_PREFIX = "VCB-LEAF-v1\0"`
- `NODE_PREFIX = "VCB-NODE-v1\0"`
- `CHAIN_PREFIX = "VCB-CHAIN-v1\0"`

The six leaf labels are the literal strings `input`, `output`, `grounding`, `lcra-head`,
`confidence-cert`, and `regulatory-map`. The canonical leaf order `LEAF_ORDER` is exactly
`[input, output, grounding, lcra-head, confidence-cert, regulatory-map]`; the tree is built in
exactly this order, and changing the order is a breaking change to the commitment scheme. The
set of leaves designated disclosable is exactly `{confidence-cert, regulatory-map}`.

**Domain-separated leaf and node hashing (FIG. 2).** Let `SHA-256(·)` denote a cryptographic
hash function (the best mode), `‖` denote byte-string concatenation, and `label` and `value`
be the leaf label and its hash value. The leaf and node hashes are:

```
leafHash(label, value) = SHA-256( LEAF_PREFIX ‖ label ‖ "\0" ‖ value )
nodeHash(left, right)  = SHA-256( NODE_PREFIX ‖ left ‖ right )
```

Because the leaf and node preimages carry different prefixes and are separated by NUL bytes,
and because internal-node children are fixed-length hexadecimal hash strings whose
concatenation is therefore unambiguous, a leaf preimage can never collide with a node
preimage. This domain separation is a second-preimage / type-confusion defense.

**Absent sentinels.** When the grounding artifact or the citation-attestation head is absent,
a fixed sentinel value is used as the leaf value so that the leaf remains a well-defined,
distinct commitment rather than an empty or ambiguous field:

```
GROUNDING_ABSENT = SHA-256( LEAF_PREFIX ‖ "grounding:absent" )
LCRA_ABSENT      = SHA-256( LEAF_PREFIX ‖ "lcra:absent" )
```

**Root computation with promote-odd (FIG. 2, FIG. 4).** The six leaf hashes, in canonical
order, are folded into a per-run root. At each level the nodes are combined pairwise with
`nodeHash`; if a level has an odd number of nodes, the lone final node is promoted unchanged
to the next level rather than being duplicated:

```
buildLevels(leafHashes):
    levels ← [leafHashes]
    cur ← leafHashes
    while length(cur) > 1:
        next ← []
        for i = 0, 2, 4, … while i < length(cur):
            if i + 1 < length(cur):  next.append( nodeHash(cur[i], cur[i+1]) )
            else:                    next.append( cur[i] )      # promote lone node
        levels.append(next); cur ← next
    return levels

merkleRoot(leafHashes) = last(buildLevels(leafHashes))[0]
```

Promotion of the lone node, rather than duplication, avoids the duplicate-leaf ambiguity that
arises when an odd node is duplicated to complete a pair.

**Inclusion proof and selective disclosure (FIG. 3).** For a leaf at index `index`, an
inclusion proof is the ordered list of sibling hashes and positions on the path from the leaf
to the root:

```
inclusionProof(leafHashes, index):
    levels ← buildLevels(leafHashes); proof ← []; idx ← index
    for level = 0 … length(levels) − 2:
        nodes ← levels[level]
        isRight ← (idx mod 2 = 1)
        sibIdx ← isRight ? idx − 1 : idx + 1
        if sibIdx < length(nodes):
            proof.append({ hash: nodes[sibIdx], position: isRight ? "left" : "right" })
        # if no sibling exists, this node was promoted; the fold skips this level
        idx ← floor(idx / 2)
    return proof
```

A verifier folds a disclosed leaf hash up through the proof and compares to the published root:

```
verifyInclusion(leafHash, proof, root):
    acc ← leafHash
    for step in proof:
        acc ← (step.position = "left") ? nodeHash(step.hash, acc)
                                       : nodeHash(acc, step.hash)
    return acc = root
```

To perform selective disclosure, the bundle ships, for each of exactly the two disclosable
leaves (`confidence-cert` and `regulatory-map`), the tuple `(label, value, leafHash, proof)`.
A third party recomputes `leafHash(label, value)` from the disclosed label and value, runs
`verifyInclusion`, and accepts the leaf only if the fold equals the published root. The four
privileged leaves (`input`, `output`, `grounding`, `lcra-head`) are never revealed; only their
opaque sibling hashes can appear in a proof path, and those are already one-way hashes.

**Per-run transparency chain (FIG. 5).** Each run stores the previous run's root `prevRoot`
(or null for the genesis run) and a chained head:

```
chainedHead(prevRoot, root) = SHA-256( CHAIN_PREFIX ‖ (prevRoot ?? "GENESIS") ‖ root )
```

Editing any leaf value of a run changes that run's `root`, which changes its `chainedHead`.
Deleting, inserting, or reordering a run changes the `prevRoot` observed by the following run,
which changes that following run's `chainedHead`. Either way a downstream chained head no
longer reproduces when the chain is re-folded from the stored roots, so the tampering is
detectable. A non-genesis run cannot be silently moved to the front of the chain because its
chained head was computed over a non-null `prevRoot` and would not reproduce under the genesis
sentinel.

**Bundle assembly (best mode).** For a run, the builder computes each leaf value per the
six-artifact mapping, computes `leafHash(label, value)` for each, marks each leaf disclosable
iff its label is in `{confidence-cert, regulatory-map}`, computes the `root` via `merkleRoot`,
computes an `inclusionProof` for each disclosable leaf, computes `chainedHead(prevRoot, root)`,
and emits a bundle object carrying the version, the leaf and node prefixes, the root, the six
leaves, `prevRoot`, the `chainedHead`, and the two disclosure proofs.

**Worked example.** Consider a single run with six leaf values `v1…v6` for the labels in
canonical order. The builder computes `h_i = leafHash(label_i, v_i)` for `i = 1…6`. Folding
six nodes: level 0 has `[h1,h2,h3,h4,h5,h6]`; level 1 has `[nodeHash(h1,h2),
nodeHash(h3,h4), nodeHash(h5,h6)]= [a,b,c]`; level 2 has an odd count of three, so `c` is
promoted: `[nodeHash(a,b), c] = [d, c]`; level 3 has `[nodeHash(d,c)] = root`. To disclose the
`confidence-cert` leaf (index 4, i.e. `h5`), its proof is `[{hash:h6, position:"right"},
{hash:nodeHash(a,b)=d, position:"left"}]` — note that at level 2 the node `c` containing the
`confidence-cert` and `regulatory-map` pair is promoted, so that level contributes no step and
is skipped. A regulator given `(label="confidence-cert", value=v5, leafHash=h5, proof)`
recomputes `h5` from `("confidence-cert", v5)`, folds `nodeHash(h5, h6) = c`, then
`nodeHash(d, c) = root`, and accepts because the fold equals the published root — all without
ever seeing `v1` (the privileged input), `v2` (the privileged output), `v3` (grounding), or
`v4` (the citation head), which appear, if at all, only as opaque hashes. If a second run is
recorded with `prevRoot = root`, its `chainedHead = SHA-256(CHAIN_PREFIX ‖ root ‖ root2)`;
should the first run later be deleted, the second run's stored `prevRoot` no longer matches the
recomputed previous root and its chained head fails to reproduce.

**Best mode.** The best mode uses `SHA-256` over the three domain-separated, NUL-terminated
prefixes above; canonical (stable key order) JSON serialization for the certificate and
regulatory-map values before hashing; the fixed six-leaf canonical order; promote-odd folding;
selective disclosure of exactly the `confidence-cert` and `regulatory-map` leaves; and a
single-writer ledger that, before computing a run's bundle, reads the latest persisted root as
`prevRoot` and serializes concurrent writers (for example under a database advisory lock) so
that the persisted chain is globally linear and append-only.

**Formal properties (honest framing).** Structural properties of the construction have been
formalized in Isabelle/HOL with no `sorry` items (sorry-free), under an explicit hypothesis,
stated as a locale, that idealizes the hash as collision-resistant and the fixed-length,
domain-separated encodings as injective leaf, node, and chain operators: the root is injective
in all six leaf values; any change to any leaf value changes the root; an inclusion proof for
the `confidence-cert` leaf (and, separately, for the `regulatory-map` leaf) that folds to the
root pins exactly the committed leaf, so a tampered disclosed value cannot verify; editing a
run's root changes its chained head; changing the previous root (by delete, insert, or
reorder) changes the chained head; and a non-genesis run cannot be silently moved to the front.
Consistency of the hypotheses is witnessed by a free-datatype interpretation, so the properties
are not vacuously true. These proofs establish the structural binding the construction relies
on under the stated collision-resistance hypothesis; they do not prove, and are not asserted to
prove, the computational hardness of SHA-256 itself. The Isabelle theory was
**machine-checked in Isabelle/HOL 2025** (sorry-free) in the development environment while
Isabelle was installed; Isabelle was subsequently removed to keep the deployment image under the
8 GiB Autoscale limit, so the kernel check is not re-runnable in the deployed environment, but the
theory source is preserved and re-verifiable with a standard Isabelle/HOL install (`isabelle build
-d formal LegalVerify_Compliance`). The same structural core is additionally machine-checked by
the Z3 SMT solver, in-environment, by the unsat-of-negation method under the identical injectivity
axioms, with each obligation additionally shown to be falsifiable when those axioms are removed (so
the check is non-vacuous and each property is shown to depend on collision resistance). Both
automated checks operate under the same collision-resistance idealization; neither proves the
computational hardness of SHA-256. The honest characterization is that the structural core is
machine-checked in Isabelle/HOL (sorry-free) and independently corroborated in-environment by SMT
(Z3), under the collision-resistance idealization; it is not asserted to prove SHA-256 hardness,
nor to be tamper-proof.

**Scope and limitations (honest disclosure).** Hash trees and hash chains are classical
primitives and are used here, not claimed; the matter regarded as the invention is the specific
applied combination of the fixed six-artifact compliance leaf schema, the domain-separated
commitment with promote-odd folding, selective disclosure of exactly the two designated
non-privileged leaves, and the per-run `prevRoot`→`chainedHead` transparency chain. The
construction is single-writer and tamper-EVIDENT, not tamper-PROOF: a writer who controls the
store can rewrite the entire chain; what the construction prevents is forging a
selective-disclosure proof that folds to a previously published root, and silently editing the
chain without a downstream head changing; there is no distributed consensus or external witness.
Each leaf value is a hash of an artifact, so the binding is structural, not semantic: two
semantically-equivalent outputs with different bytes commit to different leaves. The bundle does
not certify that the underlying analysis is correct, that any citation is good law, or that the
confidence is well-founded; those are the responsibility of the upstream components that produce
the artifacts. Methodology and notation referenced by the artifacts are aligned with, not
certified under, any external assurance framework. A standalone offline verifier that re-folds
the commitment in a downloadable browser or command-line tool, and the publication of signed
checksums of that tool so a recipient can confirm it was not doctored, are standard
verification-client and software-distribution-integrity practices; they realize the
construction's trust-no-server property but add no inventive matter and are not claimed. The
authenticity of any such published, signed verifier checksums depends entirely on signing-key
custody — an auditor's anchor of trust is a version-controlled public key pinned out of band,
not a signature echoed by any live surface — which is an operational key-management property of
the embodiment, not a property of the claimed construction.

### Claims

What is claimed is:

1. A method for producing and verifying a per-run compliance commitment of an automated
   verification run, the method comprising:
   forming exactly six labeled leaves of the verification run in a fixed canonical order
   consisting of an input leaf, an output leaf, a grounding leaf, a citation-attestation-head
   leaf, a confidence-certificate leaf, and a regulatory-map leaf, wherein each leaf has a leaf
   value that is a hash or an explicit absent-sentinel and is not raw privileged content;
   computing, for each leaf, a leaf hash as a hash of a concatenation of a leaf
   domain-separation prefix, the leaf label, a separator, and the leaf value, and computing,
   for each internal node, a node hash as a hash of a concatenation of a node
   domain-separation prefix that is distinct from the leaf domain-separation prefix and the two
   child hashes;
   folding the six leaf hashes in the fixed canonical order into a per-run root by combining
   nodes pairwise with the node hash at each level and, when a level has an odd number of
   nodes, promoting the lone node unchanged to the next level rather than duplicating it;
   emitting, for exactly two designated non-privileged leaves consisting of the
   confidence-certificate leaf and the regulatory-map leaf, a respective inclusion proof
   comprising a sibling hash and a position at each level on a path from the leaf to the
   per-run root, while not revealing the input leaf value, the output leaf value, the grounding
   leaf value, or the citation-attestation-head leaf value;
   computing a chained head as a hash of a concatenation of a chain domain-separation prefix, a
   previous root of an immediately preceding run or a genesis sentinel when there is no
   preceding run, and the per-run root, and storing the previous root and the chained head with
   the run; and
   verifying a disclosed one of the two designated non-privileged leaves by recomputing its
   leaf hash from its disclosed label and disclosed value, folding the recomputed leaf hash up
   through the respective inclusion proof, and accepting the disclosed leaf only when a result
   of the folding equals a published per-run root, such that an alteration of any leaf value, or
   a deletion, insertion, or reordering of a run, is detectable by a failure of a recomputed
   root or a recomputed chained head to reproduce.

2. The method of claim 1, wherein the hash is SHA-256 and each of the leaf, node, and chain
   domain-separation prefixes is a respective fixed string terminated by a NUL byte.

3. The method of claim 1, wherein the grounding leaf value is a fixed grounding absent-sentinel
   when no grounding is present, and the citation-attestation-head leaf value is a fixed
   citation absent-sentinel when no citation-attestation chain is present, so that each absent
   artifact remains a well-defined and distinct commitment.

4. The method of claim 1, wherein the confidence-certificate leaf value is a hash of a
   canonical serialization of a raw confidence, a calibrated confidence, a calibration
   identifier, and a verdict, and the regulatory-map leaf value is a hash of a canonical
   serialization of a regulatory-evidence map.

5. The method of claim 1, wherein the recomputing of the leaf hash from the disclosed label and
   disclosed value, and the folding through the inclusion proof, are performed by a third-party
   verifier executing independently of a system that produced the per-run root, such that the
   disclosed leaf is verified against the published per-run root without trusting that system.

6. The method of claim 1, wherein, when a level on the path from a designated non-privileged
   leaf to the per-run root has no sibling for the node on the path because that node was
   promoted, the inclusion proof omits a step for that level and the folding skips that level.

7. The method of claim 1, wherein the previous root is read from a single-writer ledger and
   concurrent writes are serialized so that a persisted sequence of per-run roots is linear and
   append-only, and wherein editing a run's leaf value changes that run's chained head and
   deleting, inserting, or reordering a run changes a chained head of a following run.

8. The method of claim 1, wherein a non-genesis run whose chained head was computed over a
   non-null previous root does not reproduce its chained head under the genesis sentinel, such
   that silently moving the non-genesis run to a front of a chain is detectable.

9. The method of claim 1, wherein the leaf values committed by the input leaf and the output
   leaf are privileged work-product artifacts that remain undisclosed while the disclosed
   confidence-certificate leaf and regulatory-map leaf are verified against the published per-run
   root, and wherein only opaque sibling hashes of the undisclosed leaves appear in the
   inclusion proofs.

10. The method of claim 1, wherein the per-run root is injective in the six leaf values and any
    change to any one of the six leaf values changes the per-run root, under a hypothesis that
    the hash is collision-resistant and the domain-separated encodings are injective.

11. The method of claim 1, wherein an inclusion proof for the confidence-certificate leaf or the
    regulatory-map leaf that folds to the per-run root pins exactly the committed leaf value, such
    that a tampered disclosed value for that leaf fails to fold to the per-run root.

12. The method of claim 1, further comprising assembling an audit pack comprising, for each of a
    plurality of persisted runs in chain order, the run's per-run root, leaves, previous root,
    chained head, and the inclusion proofs for the two designated non-privileged leaves, together
    with a commitment scheme block specifying the leaf, node, and chain domain-separation prefixes
    and the genesis sentinel, such that the chain is re-foldable for contiguity from the audit
    pack alone.

13. The method of claim 1, wherein the automated verification run is a run of an artificial-
    intelligence legal-verification pipeline, the input leaf value is a hash of a run input
    comprising a question, a jurisdiction, and an effective configuration, and the output leaf
    value is a hash of a run output comprising a verdict, an answer, and citations.

14. A system for producing and verifying a per-run compliance commitment of an automated
    verification run, the system comprising one or more processors and memory storing
    instructions that, when executed, cause the system to:
    form exactly six labeled leaves of the verification run in a fixed canonical order
    consisting of an input leaf, an output leaf, a grounding leaf, a citation-attestation-head
    leaf, a confidence-certificate leaf, and a regulatory-map leaf, each leaf having a leaf value
    that is a hash or an explicit absent-sentinel and not raw privileged content;
    compute, for each leaf, a leaf hash as a hash of a leaf domain-separation prefix, the leaf
    label, a separator, and the leaf value, and compute, for each internal node, a node hash as
    a hash of a node domain-separation prefix distinct from the leaf domain-separation prefix and
    the two child hashes;
    fold the six leaf hashes in the fixed canonical order into a per-run root by combining nodes
    pairwise and promoting a lone odd node unchanged to a next level rather than duplicating it;
    emit, for exactly two designated non-privileged leaves consisting of the
    confidence-certificate leaf and the regulatory-map leaf, a respective inclusion proof of
    sibling hashes and positions on a path to the per-run root while not revealing the input,
    output, grounding, or citation-attestation-head leaf values;
    compute and store, with the run, a previous root of an immediately preceding run or a
    genesis sentinel and a chained head as a hash of a chain domain-separation prefix, the
    previous root or genesis sentinel, and the per-run root; and
    verify a disclosed one of the two designated non-privileged leaves by recomputing its leaf
    hash from its disclosed label and value, folding the recomputed leaf hash up through the
    respective inclusion proof, and accepting the disclosed leaf only when a result equals a
    published per-run root.

15. The system of claim 14, wherein the memory further stores a single-writer ledger that
    serializes concurrent writes so a persisted sequence of per-run roots is linear and
    append-only, and wherein editing a run's leaf value, or deleting, inserting, or reordering a
    run, causes a recomputed chained head to fail to reproduce.

16. The system of claim 14, wherein the hash is SHA-256 and each of the leaf, node, and chain
    domain-separation prefixes is a respective fixed string terminated by a NUL byte.

17. A non-transitory computer-readable medium storing instructions that, when executed by one or
    more processors, cause the one or more processors to:
    form exactly six labeled leaves of an automated verification run in a fixed canonical order
    consisting of an input leaf, an output leaf, a grounding leaf, a citation-attestation-head
    leaf, a confidence-certificate leaf, and a regulatory-map leaf, each leaf having a leaf value
    that is a hash or an explicit absent-sentinel and not raw privileged content;
    compute a leaf hash for each leaf over a leaf domain-separation prefix, the leaf label, a
    separator, and the leaf value, and a node hash for each internal node over a distinct node
    domain-separation prefix and two child hashes;
    fold the six leaf hashes in the fixed canonical order into a per-run root, promoting a lone
    odd node unchanged rather than duplicating it;
    emit, for exactly two designated non-privileged leaves consisting of the
    confidence-certificate leaf and the regulatory-map leaf, a respective inclusion proof on a
    path to the per-run root without revealing the input, output, grounding, or
    citation-attestation-head leaf values;
    compute and store a chained head over a chain domain-separation prefix, a previous root or a
    genesis sentinel, and the per-run root; and
    verify a disclosed one of the two designated non-privileged leaves by recomputing its leaf
    hash from its disclosed label and value, folding the recomputed leaf hash up through the
    respective inclusion proof, and accepting the disclosed leaf only when a result equals a
    published per-run root.

18. The non-transitory computer-readable medium of claim 17, wherein the instructions further
    cause the one or more processors to assemble an audit pack comprising, for a plurality of
    persisted runs in chain order, each run's per-run root, leaves, previous root, chained head,
    and the inclusion proofs for the two designated non-privileged leaves, together with a
    commitment scheme block specifying the leaf, node, and chain domain-separation prefixes and
    the genesis sentinel.

### Abstract of the Disclosure

A system commits the six per-run compliance artifacts of a verification run into one
hash-tree root over a fixed, ordered set of labeled leaves: input, output,
grounding, citation-attestation head, confidence certificate, and regulatory map. Each leaf
value is a hash or an absent-sentinel, never raw privileged content. Leaf and internal-node
hashing use distinct domain-separation prefixes, and an odd node at any level is promoted
unchanged, not duplicated. For exactly two non-privileged leaves — the
confidence certificate and the regulatory map — the system emits an inclusion proof so a third
party recomputes the leaf hash from the disclosed label and value, folds it through supplied
sibling hashes, and confirms the published root, while privileged leaves remain opaque
hashes. Each run stores the previous root and a domain-separated chained head, so editing,
deleting, inserting, or reordering a run breaks a downstream head and is detectable. The
construction is single-writer and tamper-evident.

---

## PART B — DRAWINGS (draft as black-and-white line art; ~5 sheets)

- **FIG. 1** Block diagram: verification engine (produces six artifacts) → bundle builder
  (leaves → root, prevRoot → chainedHead, disclosure proofs) → single-writer ledger
  (bundleRoot / bundlePrevRoot / bundleChainedHead) → third-party verifier (recompute leaf hash
  → fold → compare to published root; re-fold chain). Label leaf values as hashes only.
- **FIG. 2** The fixed six-leaf canonical order `[input, output, grounding, lcra-head,
  confidence-cert, regulatory-map]` with domain-separated `leafHash` and `nodeHash` folding into
  the per-run root; mark the two disclosable leaves.
- **FIG. 3** Flowchart of selective-disclosure verification: receive `(label, value, leafHash,
  proof)` → recompute `leafHash(label,value)` → fold up siblings → compare to published root →
  accept/reject; privileged leaves never revealed.
- **FIG. 4** Promote-odd folding: a level with three nodes `[a,b,c]` folds to `[nodeHash(a,b),
  c]`, the lone `c` promoted unchanged; contrast with duplication.
- **FIG. 5** Per-run transparency chain: run_{N-1}.root → run_N.prevRoot →
  `chainedHead = hash(CHAIN_PREFIX ‖ prevRoot ‖ root)`; annotate detection of edit (root
  changes), delete/insert/reorder (downstream prevRoot changes), and front-move (genesis
  sentinel mismatch).

Total drawing sheets: 5. Suggested figure for publication: **FIG. 1**.

---

## PART C — APPLICATION DATA SHEET (PTO/AIA/14) DATA
- **Title:** VERIFIABLE COMPLIANCE BUNDLE BINDING A FIXED SIX-ARTIFACT LEAF SCHEMA OF AN AI VERIFICATION RUN UNDER A DOMAIN-SEPARATED COMMITMENT WITH SELECTIVE DISCLOSURE OF NON-PRIVILEGED LEAVES AND A PER-RUN TRANSPARENCY CHAIN
- **Inventor:** James Michael Collins — residence: Russellville, Arkansas, USA; mailing: 3509 E 4th St, Russellville, AR 72802, USA
- **Applicant:** inventor (or Guardian Posse, LLC if assignment executed)
- **Attorney docket no.:** GP-NP-11
- **Domestic benefit:** none (no provisional filed; Cross-Reference is "Not applicable.")
- **Drawing sheets:** 5 · **Suggested figure for publication:** FIG. 1

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD  *(prosecution support — DO NOT file in the spec)*

**§101 eligibility — LOW risk.** The claims recite concrete cryptographic operations over a
specific data structure (a fixed six-leaf schema, domain-separated leaf/node hashing,
promote-odd folding into a per-run root, inclusion proofs for two designated leaves, and a
domain-separated previous-root→chained-head computation) producing a concrete technical effect
(privilege-preserving selective disclosure verifiable against a published root without trusting
the producing system, and cross-run tamper-evidence whereby edit/delete/insert/reorder breaks a
downstream head). This is a practical application improving audit-data-integrity and
selective-disclosure technology, not an abstract idea; the inventive concept is the specific
applied combination evaluated at verification time. Argue Step 2A prong 2 (practical
application) and Step 2B (inventive concept) on the concrete operations and effect. Honesty
note for prosecution: the classical primitives (hash trees, hash chains, SHA-256, inclusion
proofs) are not claimed as such and are expressly disclaimed in the specification; the claimed
matter is the specific combination, which is where the practical application / inventive concept
resides.

**Controlling legal authorities (quoted).** *(Verbatim from `filing-kit/legal-authorities.md`;
re-verify each quote and pin-cite against the official source before filing.)*

*Statutes.* 35 U.S.C. § 101: "Whoever invents or discovers any new and useful process, machine,
manufacture, or composition of matter, or any new and useful improvement thereof, may obtain a
patent therefor, subject to the conditions and requirements of this title." 35 U.S.C. § 103: "A
patent for a claimed invention may not be obtained, notwithstanding that the claimed invention is
not identically disclosed as set forth in section 102, if the differences between the claimed
invention and the prior art are such that the claimed invention as a whole would have been
obvious before the effective filing date of the claimed invention to a person having ordinary
skill in the art to which the claimed invention pertains. Patentability shall not be negated by
the manner in which the invention was made." Because enablement and best mode are foregrounded in
this packet (an enabling Detailed Description with pseudocode for `buildLevels`,
`inclusionProof`, `verifyInclusion`, and `chainedHead`, plus a stated best mode and
machine-checked structural properties), 35 U.S.C. § 112(a) is also pertinent: "The specification
shall contain a written description of the invention, and of the manner and process of making and
using it, in such full, clear, concise, and exact terms as to enable any person skilled in the
art to which it pertains, or with which it is most nearly connected, to make and use the same, and
shall set forth the best mode contemplated by the inventor or joint inventor of carrying out the
invention."

*§ 101 — Alice/Mayo applied to this invention.* At Alice step one, under *Enfish, LLC v.
Microsoft Corp.*, 822 F.3d 1327, 1335-36 (Fed. Cir. 2016), the inquiry "asks whether the focus of
the claims is on the specific asserted improvement in computer capabilities … or, instead, on a
process that qualifies as an 'abstract idea' for which computers are invoked merely as a tool."
The claims here focus on a specific technical improvement — committing a fixed six-artifact
compliance leaf schema of one verification run under a domain-separated, promote-odd hash-tree
root, emitting inclusion proofs for exactly the two designated non-privileged leaves, and binding
each run's root to the prior run's via a domain-separated `prevRoot`→`chainedHead` chain — so that
a third party can verify a disclosable subset against a published root without trusting the
producing system, privileged leaves stay opaque, and edit/delete/insert/reorder of runs becomes
detectable. That is the specific improvement, not the abstract idea of "auditing" or "selective
disclosure." At step two, under *Alice Corp. v. CLS Bank Int'l*, 573 U.S. 208, 217-18 (2014), the
search is for "an element or combination of elements that is 'sufficient to ensure that the patent
in practice amounts to significantly more than a patent upon the [ineligible concept] itself'";
and under *Mayo Collaborative Servs. v. Prometheus Labs., Inc.*, 566 U.S. 66, 72 (2012), one "must
do more than simply state the law of nature while adding the words 'apply it.'" The inventive
concept is the specific applied combination — the fixed six-leaf schema, the domain-separated
leaf/node/chain prefixes with promote-odd folding, selective disclosure of exactly
`{confidence-cert, regulatory-map}`, and the per-run transparency chain — not the classical hash
tree or hash chain (which the specification expressly disclaims as unclaimed primitives). Under
*DDR Holdings, LLC v. Hotels.com, L.P.*, 773 F.3d 1245, 1257 (Fed. Cir. 2014), the claimed
solution is "necessarily rooted in computer technology in order to overcome a problem specifically
arising in the realm of computer networks": the failure modes addressed — cross-run recombination
of receipt artifacts, all-or-nothing disclosure of privileged work product, and silent
single-writer run deletion/reordering — arise only because the artifacts are machine-produced
digests verified by independent (including in-browser, trust-no-server) recomputation. The
existing **LOW** § 101 risk rating is retained.

*§ 103 — Graham/KSR applied to this invention.* Under *Graham v. John Deere Co.*, 383 U.S. 1,
17-18 (1966): "Under § 103, the scope and content of the prior art are to be determined;
differences between the prior art and the claims at issue are to be ascertained; and the level of
ordinary skill in the pertinent art resolved. Against this background, the obviousness or
nonobviousness of the subject matter is determined. Such secondary considerations as commercial
success, long felt but unsolved needs, failure of others, etc., might be utilized to give light to
the circumstances surrounding the origin of the subject matter sought to be patented." The Graham
factual record for this invention — scope/content of the art, the point-by-point differences, the
level of ordinary skill, and the secondary-considerations posture ("none established to date,"
with long-felt need raised solely as the unaddressed technical gap) — is set out in the
"**§103 Graham analysis**" subsection immediately below and is not repeated here. Under *KSR Int'l
Co. v. Teleflex Inc.*, 550 U.S. 398, 416 (2007), "[t]he combination of familiar elements according
to known methods is likely to be obvious when it does no more than yield predictable results."
This combination does more than yield predictable results: binding exactly these six run artifacts
in a fixed canonical order under domain-separated, promote-odd hashing, disclosing exactly the two
non-privileged leaves against a published root while the privileged leaves appear only as opaque
siblings, and chaining each run's root to the prior run's, simultaneously closes the
recombination, all-or-nothing-disclosure, and silent-run-tampering failure modes that the separate
primitives (Merkle inclusion proofs, transparency logs, blockchain anchoring, BBS+ credential
disclosure) leave open — a non-predictable result the references do not supply. The honesty
constraints stated below are maintained: the construction is tamper-EVIDENT not tamper-PROOF and
single-writer; the machine-checked properties hold only under the explicit collision-resistance
hypothesis and prove structural binding, not the hardness of SHA-256; methodology and notation are
aligned with, not certified under, any external framework; and the standalone offline verifier and
its signed checksums are standard distribution-integrity practice and are NOT claimed.

**§103 Graham analysis.**
1. *Scope/content of prior art:* Merkle hash trees (Merkle, 1979) and Merkle inclusion proofs;
   Certificate Transparency / transparency logs (RFC 6962) as multi-writer, gossip-audited
   public logs; blockchain anchoring of a single opaque document hash; verifiable-credential /
   BBS+ signature-based selective disclosure of issued-credential attributes; SHA-256
   (FIPS 180-4).
2. *Differences:* none of the references binds a fixed six-artifact compliance leaf schema of a
   single automated-verification run (input, output, grounding, citation-attestation head,
   calibrated-confidence certificate, regulatory-evidence map) under one domain-separated,
   promote-odd commitment, with selective disclosure of exactly the two designated
   non-privileged leaves (confidence certificate and regulatory map) while withholding the
   privileged leaves, and a per-run prevRoot→chainedHead transparency chain making
   edit/delete/insert/reorder of runs detectable; transparency logs are multi-writer public
   logs without a per-run compliance leaf schema or selective privilege withholding; blockchain
   anchoring commits a single opaque hash with no labeled multi-artifact schema and no selective
   disclosure; BBS+ provides signature-based attribute disclosure over issued credentials, not a
   hash-tree commitment over the live artifacts of a verification run chained across runs.
3. *Level of ordinary skill:* a practitioner in applied cryptography and secure systems with
   working knowledge of hash trees, inclusion proofs, and audit-log integrity.
4. *Secondary considerations:* none established to date; a long-felt-but-unsolved-need argument
   is available on the technical gap — separate compliance fields permit cross-run artifact
   recombination, force all-or-nothing disclosure of privileged matter, and leave single-writer
   run deletion/reordering undetectable — asserted as the unaddressed failure mode, not as market
   success.

**Why non-obvious (KSR-proof).** The closest references keep separate the things this
combination binds: transparency logs and blockchain anchoring provide integrity over opaque or
multi-writer log entries but neither defines a per-run, fixed compliance-artifact leaf schema
nor selectively withholds designated privileged leaves while proving the non-privileged ones;
verifiable-credential selective disclosure operates over signed issued attributes, not over a
hash-tree commitment to the live artifacts of a verification run chained run-to-run. Binding
exactly these six run artifacts in a fixed canonical order under domain-separated, promote-odd
hashing, disclosing exactly the two non-privileged leaves against a published root with the
privileged leaves appearing only as opaque siblings, and linking each run's root to the prior
run's via a domain-separated chained head, is a non-predictable combination that simultaneously
closes the recombination, all-or-nothing-disclosure, and silent-run-tampering failure modes the
separate elements leave open. The attorney/examiner inquiry to anticipate: whether a per-run
compliance commitment with selective disclosure is obvious over Merkle inclusion proofs plus
Certificate Transparency — distinguish on the fixed six-artifact compliance schema, the
withholding of exactly the privileged leaves, and the per-run transparency chain semantics.
Honesty constraints for prosecution: maintain that the construction is tamper-EVIDENT not
tamper-PROOF and single-writer; that the machine-checked properties hold only under the
explicit collision-resistance hypothesis and prove structural binding, not the hardness of
SHA-256; and that the standalone offline verifier and its signed published checksums are
standard distribution-integrity practice and are NOT claimed.

---

## PART E — IDS REFERENCES (file as PTO/SB/08; expand with your own ppubs.uspto.gov search)
- R. C. Merkle, "Protocols for Public Key Cryptosystems," Proceedings of the 1980 IEEE Symposium
  on Security and Privacy, IEEE, 1980, pp. 122-134 (introducing the Merkle hash-tree
  construction) (NPL — attach copy).
- B. Laurie, A. Langley, and E. Kasper, RFC 6962, "Certificate Transparency," Internet
  Engineering Task Force (IETF), June 2013 (NPL — attach copy).
- National Institute of Standards and Technology, FIPS PUB 180-4, "Secure Hash Standard (SHS),"
  U.S. Department of Commerce, August 2015 (defining SHA-256) (NPL — attach copy).
- Literature/specifications on verifiable credentials and BBS+ selective disclosure — e.g., W3C,
  "Verifiable Credentials Data Model v1.1," W3C Recommendation, March 2022 (search & add; attach
  copies of those relied upon).
- Literature/patents on blockchain anchoring of document hashes for timestamping/integrity —
  e.g., S. Haber and W. S. Stornetta, "How to Time-Stamp a Digital Document," Journal of
  Cryptology, vol. 3, no. 2, 1991, pp. 99-111 (search & add).
- "CVE-2012-2459" (Bitcoin Merkle-tree duplicate-node block-malleability ambiguity), National
  Vulnerability Database, 2012, motivating the promote-odd folding (NPL — attach copy if relied
  upon).
- **Applicant's own public disclosure (NPL — attach capture + date):** the Verified Legal AI
  compliance-bundle demonstration at https://kojie.works/verified-legal-ai/demo and this monorepo
  describing the six-leaf domain-separated Merkle compliance commitment, selective-disclosure
  inclusion proofs over the two non-privileged leaves, and the per-run prevRoot→chainedHead
  transparency chain, first publicly disclosed 2026-06-23 (see the invention's public disclosure
  log; bar date 2027-06-23 under 35 U.S.C. § 102(b)(1)(B)). Capture a dated PDF/screenshot on
  filing day; the 35 U.S.C. § 102(b)(1)(A) grace period applies but the disclosure must still be
  listed in the IDS.
- **Applicant's own public disclosure (NPL — attach capture + date):** the standalone offline
  verifier and its ed25519-signed published verifier hashes, disclosed 2026-06-23 — disclosed for
  completeness as a client/distribution-integrity embodiment that is expressly NOT claimed.
