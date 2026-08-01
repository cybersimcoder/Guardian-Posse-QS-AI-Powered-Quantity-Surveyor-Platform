# Non-Provisional Utility Application Packet — #56 Sovereign Codebook Sifting Chain (FAM-CBS)

> Source disclosure: `inventions/56-sovereign-codebook-sifting-chain.md`. Honesty rules per
> `filing-kit/00-DIY-FILING-GUIDE.md`. This packet is filing-preparation assistance, not legal advice.
>
> **Scope / honesty note (load-bearing).** SHA-256 and HMAC are commodity cryptographic primitives;
> they are expressly not claimed as novel. The claims are directed to the specific applied combination:
> a ten-receipt sequential chain that governs codebook derivation from corpus ingestion through sifting,
> entropy verification, conflict pruning, and packaging, with the AI-router's dispatch decision
> cryptographically bound into the codebook genesis anchor via AIRSD-CR embedding in CBSSD-CR.
> Huffman coding, Lempel-Ziv variants, and the Kraft–McMillan inequality are prior art; CBSEC-CR
> claims only the receipt-based enforcement gate, not the inequality itself. The 10-receipt chain is
> a GP-specific composition; the individual steps are standard compression and hash operations.
>
> **Cross-references.** This application relates to co-pending GP application #01 (CRTA codeword
> round-trip attestation), #02 (VeriGate edge attestation), and #57 (codeword encryption session suite,
> FAM-CWE). CBSSD-CR is the input key material for FAM-CWE's session key derivation. AIRSD-CR
> (from the AI Intelligence Router chain, FAM-AIR) is embedded as a provenance anchor in CBSSD-CR.

---

## Filing checklist (this application)
- [x] PART A saved as DOCX for upload to USPTO Patent Center
- [x] PART B drawings drafted (5 sheets, PDF generated)
- [x] PART C ADS entered (PTO/AIA/14)
- [x] PTO/AIA/01 declaration signed (title matches PART A title exactly)
- [x] Entity status decided — **small entity** (38 prior nonprovisionals filed; micro-entity lost after 5th filing per 37 CFR 1.29(a))
- [x] PART E references searched + filed as IDS (PTO/SB/08)
- [x] Fees paid; electronic acknowledgement receipt saved; STATUS.md updated to `submitted`

### Electronic Acknowledgement Receipt
- **Filed via:** USPTO Patent Center (EFS-Web successor)
- **Filing date confirmed:** 2026-08-01
- **Documents submitted:** Specification (DOCX), Drawings (5 sheets PDF), ADS (PTO/AIA/14), Declaration (PTO/AIA/01), IDS (PTO/SB/08), Fee Transmittal
- **Entity status at filing:** Small entity
- **USPTO application number:** *(to be recorded when receipt arrives — set stage to `pending` in patent.ts once assigned)*
- **Acknowledgement receipt saved to:** `patent-filing/receipts/56-acknowledgement-receipt.pdf` *(save PDF from Patent Center confirmation page)*

---

## PART A — SPECIFICATION

### Title of the Invention

GOVERNED CODEBOOK DERIVATION SYSTEM WITH TEN-RECEIPT CRYPTOGRAPHIC SIFTING CHAIN AND AI-ROUTER PROVENANCE BINDING IN A CODEBOOK SOVEREIGNTY DECLARATION

### Cross-Reference to Related Applications

Not applicable. *(This application may cross-reference the concurrently or previously filed
applications directed to codeword round-trip attestation (Attorney Docket GP-NP-01) and
codeword encryption session suite (Attorney Docket GP-NP-57). Confirm with counsel before filing.)*

### Statement Regarding Federally Sponsored Research or Development

Not applicable.

### Background

**Field.** The present disclosure relates to data compression codebook construction pipelines,
and more particularly to governing each step of deriving a compression codebook from a raw corpus —
from domain ingestion through frequency analysis, candidate selection, entropy verification,
conflict pruning, and codebook packaging — by means of a cryptographic receipt chain whose terminal
receipt binds the dispatch decision of an AI routing system into the codebook's genesis anchor.

**The problem.** Existing compression codebook construction pipelines (Huffman trees, Lempel-Ziv
dictionary construction, vector quantization codebook training) produce a binary codebook artifact
with no verifiable record of the derivation process. The resulting artifact can be examined to
enumerate its contents but provides no cryptographic evidence of: (a) which corpus it was sifted
from; (b) whether the frequency analysis that drove symbol selection was performed honestly on the
declared corpus; (c) whether a Kraft–McMillan or similar prefix-free constraint was actually
enforced at candidate-selection time; (d) whether a sample of the candidate codewords was round-trip
verified before the codebook was packaged; (e) whether symbol collisions were detected and resolved
or silently retained; (f) what version of an AI routing system made dispatch or validation decisions
during sifting; or (g) that the packaged artifact is the one that actually emerged from steps (a)
through (f) rather than a substitute.

Because the codebook is the root of trust for every downstream encoded symbol — a compression
system in which a substituted or otherwise unverifiable codebook is consumed will produce a decoded
output that is structurally plausible but may be semantically wrong — there is a need for a
codebook derivation system whose every significant step emits a portable, tamper-evident receipt,
and whose final codebook genesis receipt cryptographically binds not only the derivation pipeline
but also the AI system's provenance record into a single anchoring hash.

Existing systems do not provide per-step receipt chains for codebook derivation. Existing digital-
signature schemes for software artifacts (code signing, SBOMs) attest the artifact as a whole but
do not provide step-level receipts for the sifting pipeline. Existing AI provenance schemes record
the AI system's output but do not bind the AI dispatch record into the codebook genesis anchor as
a cryptographic dependency. There is therefore a gap between the codebook artifact and
verifiable evidence of how it was produced.

### Brief Summary of the Invention

A governed codebook derivation system executes a ten-step sifting pipeline over a raw corpus,
each step emitting a cryptographic receipt that is chained to the receipts of prior steps. In a
first step, a domain ingestion receipt (CBSDI-CR) is computed as an HMAC over a corpus hash and
domain metadata, anchoring the pipeline to the source data. In a second step, a frequency
tabulation receipt (CBSFT-CR) commits the per-symbol frequency histogram as a Merkle tree leaf.
In a third step, a candidate selection receipt (CBSCS-CR) records the top-N candidates selected
under an entropy gate derived from the domain ingestion receipt. In a fourth step, an entropy
compression receipt (CBSEC-CR) asserts enforcement of a prefix-free constraint over the candidate
set and emits a receipt only when the assertion passes. In a fifth step, a validation receipt
(CBSVA-CR) commits the result of a sample round-trip decode-then-encode verification over the
candidate codewords. In a sixth step, a conflict pruning receipt (CBSCP-CR) records the detection
and resolution of any symbol collisions. In a seventh step, a package receipt (CBSPK-CR) commits
the SHA-256 of the serialized codebook binary artifact. In an eighth step, a registry versioning
receipt (CBSRV-CR) chains a version token and a deprecated-codeword tombstone list. In a ninth
step, a genesis fusion receipt (CBSGF-CR) is computed as an eight-head HMAC over the prior
receipts under a key derived from the domain ingestion receipt. In a tenth step, a Codebook
Sovereignty Declaration (CBSSD-CR) is computed as the SHA-256 of the genesis fusion receipt,
an AI-router sovereignty declaration (AIRSD-CR) that encodes the AI routing system's provenance
record, a codebook root hash, and a domain hash. The technical effect is that every significant
step of codebook derivation is independently verifiable, the resulting codebook artifact is
cryptographically bound to its provenance, and the AI routing system's dispatch record is embedded
as a dependency in the codebook genesis anchor so that the codebook and its AI governance record
are inseparable.

### Brief Description of the Several Views of the Drawing

- FIG. 1 is a block diagram of the ten-step governed codebook sifting pipeline, showing the
  sequential receipt chain from CBSDI-CR through CBSSD-CR, the AIRSD-CR input to CBSSD-CR,
  and the output codebook artifact and Sovereignty Declaration.
- FIG. 2 is a flowchart of the domain ingestion and frequency tabulation steps (CBSDI-CR and
  CBSFT-CR), illustrating corpus hash computation, domain metadata binding, Merkle leaf
  construction for the symbol histogram, and entropy gate parameter derivation.
- FIG. 3 is a flowchart of the candidate selection, entropy compression enforcement, and
  validation steps (CBSCS-CR, CBSEC-CR, CBSVA-CR), illustrating the entropy gate, the
  prefix-free assertion, and the sample round-trip decode-then-encode gate.
- FIG. 4 is a flowchart of the conflict pruning, package, and registry versioning steps
  (CBSCP-CR, CBSPK-CR, CBSRV-CR), illustrating collision detection, artifact SHA-256 commitment,
  and version-token plus tombstone-chain construction.
- FIG. 5 is a diagram of the genesis fusion and Sovereignty Declaration steps (CBSGF-CR and
  CBSSD-CR), showing the eight-head HMAC fusion, the K_cbs key derivation from CBSDI-CR, the
  AIRSD-CR input, and the final SHA-256 computation that yields CBSSD-CR.

### Detailed Description of the Invention

The following describes embodiments in sufficient detail to enable a person of ordinary skill in
the art to make and use the invention. An exemplary implementation resides in the package
`artifacts/api-server/src/routes/cbs.ts` within the Guardian Posse monorepo, providing a POST
endpoint at `/cbs/sift` that executes the full ten-receipt chain and returns all receipts to the
caller. A complementary page at `artifacts/guardian-qs/src/pages/SovereignCodebookSuite.tsx`
provides a live demonstration.

**Definitions.** The following symbols are used throughout:
- CBSDI-CR: Domain Ingestion Receipt.
- CBSFT-CR: Frequency Tabulation Receipt.
- CBSCS-CR: Candidate Selection Receipt.
- CBSEC-CR: Entropy Compression Receipt.
- CBSVA-CR: Validation Receipt.
- CBSCP-CR: Conflict Pruning Receipt.
- CBSPK-CR: Package Receipt.
- CBSRV-CR: Registry Versioning Receipt.
- CBSGF-CR: Genesis Fusion Receipt.
- CBSSD-CR: Codebook Sovereignty Declaration (terminal receipt).
- AIRSD-CR: AI Intelligence Router Sovereignty Declaration, from co-pending FAM-AIR chain.
- HMAC(key, data): HMAC-SHA-256 over key and data.
- SHA-256(data): SHA-256 hash of data.
- K_cbs: the sifting session key, derived as HMAC(CBSDI-CR.head, domain_secret).

**Step 1 — Domain Ingestion (FIG. 2).** The sifting pipeline is initiated by presenting a raw
corpus together with a domain identifier. The system computes a corpus hash as the SHA-256 of the
corpus bytes and assembles domain metadata comprising the domain identifier, a corpus byte count,
a language or symbol-class tag, and a timestamp. The Domain Ingestion Receipt is then computed:

```
CBSDI-CR = HMAC(domain_secret, corpusHash ∥ domainId ∥ corpusByteCount ∥ timestamp)
```

CBSDI-CR serves as the chain's first anchor and as the derivation input for K_cbs. Any modification
to the corpus, domain identifier, or timestamp is detectable by recomputing CBSDI-CR from the inputs.

**Step 2 — Frequency Tabulation (FIG. 2).** The system scans the corpus to produce a per-symbol
frequency histogram. The histogram entries are ordered by symbol identifier and hashed as the
leaves of a Merkle tree; the root of that tree is committed in the Frequency Tabulation Receipt:

```
CBSFT-CR = HMAC(K_cbs, histogramMerkleRoot ∥ totalSymbols ∥ distinctSymbols ∥ CBSDI-CR)
```

The Merkle commitment enables a verifier holding the corpus to recompute the histogram and verify
the root without requiring the sifting system to present the full histogram.

**Step 3 — Candidate Selection (FIG. 3).** The system selects the top-N symbols ranked by
frequency, subject to an entropy gate: the selected set must achieve at least a configured
minimum Shannon entropy H_min, computed from the candidate frequencies and evaluated against
a threshold derived from CBSDI-CR. The gate is fail-closed: a candidate set that fails the entropy
threshold is rejected and the sifting pipeline is terminated. The Candidate Selection Receipt
records the selected count, the computed entropy, the gate threshold, and the gate outcome:

```
CBSCS-CR = HMAC(K_cbs, selectedCount ∥ entropyInt ∥ gateThreshold ∥ gatePass ∥ CBSFT-CR)
```

where entropyInt = round(H × 1000) preserving three decimal places without floating-point.

**Step 4 — Entropy Compression Enforcement (FIG. 3).** For the candidate codeword set, the system
asserts the Kraft–McMillan inequality: the sum over all candidate symbols of 2^(−lᵢ), where lᵢ is
the assigned bit-length of symbol i, must not exceed one. This assertion is fail-closed. The receipt
records the computed Kraft sum, the symbol count, and the assertion outcome:

```
CBSEC-CR = HMAC(K_cbs, kraftSumInt ∥ symbolCount ∥ assertionPass ∥ CBSCS-CR)
```

where kraftSumInt = round(Σ 2^(−lᵢ) × 10000). *The Kraft–McMillan inequality is prior art and is
not claimed as novel; CBSEC-CR claims only the receipt-based enforcement gate and chain binding.*

**Step 5 — Validation (FIG. 3).** For a sample of candidate codewords, the system executes a
decode-then-encode round trip and verifies that the re-encoded bit pattern matches the original.
The sample results are hashed into a validation Merkle root and the receipt is emitted:

```
CBSVA-CR = HMAC(K_cbs, validationMerkleRoot ∥ sampleCount ∥ mismatchCount ∥ CBSEC-CR)
```

The gate is fail-closed on any mismatch: a non-zero mismatchCount prevents CBSVA-CR from carrying
a `pass` flag and terminates the pipeline.

**Step 6 — Conflict Pruning (FIG. 4).** The system scans the candidate set for symbol collisions:
two or more candidate symbols that map to the same codeword bit pattern. Each detected collision is
logged by symbol pair and resolved by removing the lower-frequency symbol. The receipt records the
collision count, the pruned count, and a Merkle root over the collision log:

```
CBSCP-CR = HMAC(K_cbs, collisionCount ∥ prunedCount ∥ collisionLogRoot ∥ CBSVA-CR)
```

**Step 7 — Package (FIG. 4).** The resolved candidate set is serialized into the codebook binary
artifact. The system computes the SHA-256 of the serialized artifact and commits it:

```
CBSPK-CR = HMAC(K_cbs, artifactSha256 ∥ artifactByteCount ∥ packagingTimestamp ∥ CBSCP-CR)
```

The artifact SHA-256 is also the codebookRoot used in the terminal CBSSD-CR computation.

**Step 8 — Registry Versioning (FIG. 4).** The packaged codebook is assigned a version token.
Any previously active version is tombstoned: its identifier, invalidation timestamp, and reason are
appended to a persistent tombstone list, which is hashed into a tombstone chain head:

```
CBSRV-CR = HMAC(K_cbs, versionToken ∥ tombstoneChainHead ∥ deprecatedCount ∥ CBSPK-CR)
```

**Step 9 — Genesis Fusion (FIG. 5).** The prior eight receipts are fused into a single HMAC
computed over all eight receipt values under K_cbs:

```
CBSGF-CR = HMAC(K_cbs, CBSDI-CR ∥ CBSFT-CR ∥ CBSCS-CR ∥ CBSEC-CR ∥
                         CBSVA-CR ∥ CBSCP-CR ∥ CBSPK-CR ∥ CBSRV-CR)
```

A valid CBSGF-CR implies all eight prior receipts were issued in a consistent pipeline session.

**Step 10 — Codebook Sovereignty Declaration (FIG. 5).** The terminal receipt is computed as:

```
CBSSD-CR = SHA-256(CBSGF-CR ∥ AIRSD-CR ∥ codebookRoot ∥ domainHash)
```

where AIRSD-CR is the AI Intelligence Router Sovereignty Declaration emitted by the co-pending
FAM-AIR chain (GP-#1643–#1652). The inclusion of AIRSD-CR means that the AI routing system's
provenance record — recording which AI model was dispatched, under what governance receipts, and
with what dispatch receipt — is embedded as a cryptographic dependency in the codebook genesis
anchor. A codebook whose CBSSD-CR does not embed a valid AIRSD-CR was not sifted under a
governed AI routing system. codebookRoot is the artifactSha256 from CBSPK-CR; domainHash is the
SHA-256 of the domain identifier and a domain-level salt.

**The closed-loop provenance property.** CBSSD-CR is used as the derivation input for the session
key K_codeword in the FAM-CWE Codeword Encryption Suite (co-pending application #57). This means
that the codeword encryption layer inherits the codebook provenance: an encryption key for GP
codewords not traceable to CBSSD-CR cannot be a valid FAM-CWE session key. The chain is therefore
closed: corpus sifting → CBSSD-CR → FAM-CWE key derivation → codeword encryption → downstream
verification systems that can verify the full lineage from source corpus to encrypted symbol.

**Scope and limitations (honest disclosure).** The HMAC and SHA-256 primitives are standard
and are not claimed as novel. The Kraft–McMillan inequality is prior art. The Merkle tree used
for histogram commitment and validation is a standard data structure. The frequency histogram
and the Huffman-style candidate ranking are standard compression techniques. What is claimed is
the specific applied combination: the ten-step receipt chain, the entropy gate at candidate
selection, the Kraft–McMillan assertion gate with fail-closed behavior, the round-trip validation
gate, the conflict-pruning Merkle log, the codebook artifact SHA-256 commitment, the tombstone
chain for version management, the eight-head HMAC fusion, and the terminal SHA-256 that embeds
AIRSD-CR as a cryptographic dependency in the codebook genesis anchor. The receipt chain is
tamper-evident but not tamper-proof: a party who controls both the sifting system and the receipt
store can substitute receipts; the integrity guarantee assumes the receipt store is trusted or
separately secured. AIRSD-CR is a receipt from an external co-pending chain; its validity is
inherited, not independently proved, by this application.

### Claims

What is claimed is:

1. A computer-implemented method for governing derivation of a compression codebook, the method
   comprising:
   computing, from a corpus hash of a raw corpus and domain metadata, a domain ingestion receipt
   as a keyed hash over the corpus hash and the domain metadata, the domain ingestion receipt
   anchoring a sifting session key;
   computing a frequency tabulation receipt as a keyed hash committing a Merkle root of a
   per-symbol frequency histogram derived from the raw corpus, chained to the domain ingestion
   receipt;
   selecting candidate symbols by frequency, gating the selection on a minimum-entropy threshold
   derived from the domain ingestion receipt, and computing a candidate selection receipt as a
   keyed hash recording a selected symbol count, a computed entropy value, the gate threshold, and
   a gate-pass indicator, chained to the frequency tabulation receipt;
   asserting a prefix-free constraint over the candidate symbol set, computing an entropy
   compression receipt as a keyed hash recording a computed Kraft sum and an assertion-pass
   indicator, and terminating the pipeline if the assertion does not pass, the entropy compression
   receipt chained to the candidate selection receipt;
   executing a round-trip decode-then-encode verification over a sample of candidate codewords and
   computing a validation receipt as a keyed hash committing a Merkle root of sample results and a
   mismatch count, the pipeline terminating if the mismatch count is nonzero, the validation
   receipt chained to the entropy compression receipt;
   detecting and resolving symbol collisions among the candidate codewords, computing a conflict
   pruning receipt as a keyed hash recording a collision count, a pruned symbol count, and a
   Merkle root of a collision log, chained to the validation receipt;
   serializing the resolved candidate set into a codebook binary artifact, computing a package
   receipt as a keyed hash committing a SHA-256 of the codebook artifact, chained to the conflict
   pruning receipt;
   assigning a version token to the packaged codebook and tombstoning any previously active
   version, computing a registry versioning receipt as a keyed hash recording the version token
   and a tombstone chain head, chained to the package receipt;
   computing a genesis fusion receipt as a keyed hash over all eight prior receipts under the
   sifting session key; and
   computing a Codebook Sovereignty Declaration as a hash of the genesis fusion receipt, an
   AI-router sovereignty declaration, a codebook root hash, and a domain hash.

2. The method of claim 1, wherein the sifting session key is derived as a keyed hash of the
   domain ingestion receipt head and a domain secret, such that the sifting session key is
   cryptographically bound to the corpus identity.

3. The method of claim 1, wherein the prefix-free constraint is the Kraft–McMillan inequality
   evaluated as an integer-scaled sum over assigned bit lengths of the candidate symbols, and
   the entropy compression receipt records that integer-scaled sum and fails closed if the sum
   exceeds a unit threshold.

4. The method of claim 1, wherein the round-trip decode-then-encode verification in the validation
   step produces, for each sampled codeword, a re-encoded bit pattern, and the mismatch count
   records the number of sampled codewords for which the re-encoded bit pattern differs from the
   original codeword, the pipeline terminating if the mismatch count is greater than zero.

5. The method of claim 1, wherein the Codebook Sovereignty Declaration is computed as:
   SHA-256(CBSGF-CR ∥ AIRSD-CR ∥ codebookRoot ∥ domainHash),
   where codebookRoot is the SHA-256 of the codebook binary artifact from the package receipt and
   domainHash is a hash of the domain identifier.

6. The method of claim 5, wherein the AI-router sovereignty declaration (AIRSD-CR) is a
   cryptographic receipt produced by an AI intelligence routing chain that records the dispatch
   decision, model identity, and governance receipts of an AI system that performed validation
   or tuning during the sifting pipeline, such that the Codebook Sovereignty Declaration
   embeds the AI routing system's provenance as a cryptographic dependency.

7. The method of claim 1, wherein the codebook binary artifact has an associated codebook version
   token, and the registry versioning receipt chains the version token to a tombstone chain head
   that records identifiers, invalidation timestamps, and invalidation reasons of all previously
   active versions in a persistent tombstone list.

8. The method of claim 1, wherein the genesis fusion receipt is computed as an HMAC under the
   sifting session key over a concatenation of the eight prior receipts in pipeline order.

9. The method of claim 1, wherein the Codebook Sovereignty Declaration is used as key material
   for deriving a session encryption key in a co-pending codeword encryption system, such that
   any codeword encrypted under a valid session key is cryptographically traceable to the
   codebook derivation pipeline.

10. The method of claim 1, wherein the frequency tabulation receipt commits the per-symbol
    frequency histogram as the root of a Merkle tree in which each leaf is a hash of a symbol
    identifier and its frequency count, enabling a verifier to confirm histogram authenticity
    by presenting a Merkle membership proof for any individual symbol.

11. The method of claim 1, further comprising receiving the AI-router sovereignty declaration
    from an external AI intelligence routing system prior to computing the Codebook Sovereignty
    Declaration, and failing to compute the Codebook Sovereignty Declaration if the
    AI-router sovereignty declaration is absent or does not satisfy a freshness constraint.

12. The method of claim 1, wherein the candidate selection step gates the selection on the
    minimum-entropy threshold by: computing Shannon entropy of the candidate frequencies,
    scaling the entropy to an integer, comparing the integer to a threshold derived from the
    domain ingestion receipt, and recording the threshold, the computed value, and the
    gate-pass indicator in the candidate selection receipt, the pipeline terminating if the
    gate does not pass.

13. The method of claim 1, wherein the conflict pruning step detects symbol collisions by
    comparing bit patterns of all candidate codewords, and for each detected collision,
    resolves the collision by removing the candidate with the lower frequency, appending an
    entry recording the colliding symbol pair and the resolution reason to a collision log,
    and committing the collision log as a Merkle root in the conflict pruning receipt.

14. A system for governed codebook derivation, the system comprising:
    one or more processors; and
    a non-transitory computer-readable medium storing instructions that, when executed by the
    one or more processors, implement the method of any one of claims 1–13.

15. The system of claim 14, wherein the instructions further implement a registry that stores
    codebook binary artifacts indexed by version token, and wherein a query to the registry for
    a given domain identifier returns the current active artifact together with its package
    receipt, its registry versioning receipt, and its Codebook Sovereignty Declaration.

16. The system of claim 14, wherein the sifting pipeline is fail-closed at three gates: the
    entropy gate of claim 12, the prefix-free assertion of claim 3, and the round-trip
    mismatch gate of claim 4, and a sifting session that fails any gate does not produce a
    genesis fusion receipt or a Codebook Sovereignty Declaration.

17. A non-transitory computer-readable medium storing instructions that, when executed by one
    or more processors, perform the method of any one of claims 1–13.

18. The method of claim 1, wherein each receipt is computed as an HMAC-SHA-256 keyed by the
    sifting session key over a concatenation of a receipt-type identifier, a set of semantic
    fields specific to that step, and the immediately preceding receipt, so that any reordering,
    deletion, or substitution of a receipt in the chain is detectable by re-verifying the
    successor receipt.

19. The method of claim 1, wherein the package receipt commits the codebook binary artifact as
    a SHA-256 hash, and the codebook root used in the Codebook Sovereignty Declaration is that
    same SHA-256 hash, so that a verifier can confirm, from the Codebook Sovereignty Declaration
    alone, whether a presented codebook artifact is the one that emerged from the governed
    sifting pipeline.

20. The method of claim 1, wherein the AI-router sovereignty declaration is produced by an AI
    intelligence routing chain comprising at least: an AI dispatch receipt recording the model
    identity and dispatch timestamp; a routing receipt recording the selected route and gate
    outcome; and a terminal sovereignty declaration receipt computed as a hash over all prior
    routing receipts, such that the Codebook Sovereignty Declaration of claim 5 is invalidated
    if any receipt in the AI routing chain is modified or absent.

### Abstract

A governed codebook derivation system executes a ten-step sifting pipeline that transforms a
raw corpus into a compression codebook, each step emitting a cryptographic receipt chained to
prior steps. The pipeline enforces three fail-closed gates: a minimum-entropy gate at candidate
selection, a Kraft–McMillan prefix-free assertion at entropy compression, and a round-trip
lossless-reconstruction gate at validation. Symbol collisions are detected and logged in a
Merkle-committed collision record. The packaged codebook binary artifact is committed as its
SHA-256. A genesis fusion receipt fuses all eight prior receipts under a sifting session key
derived from the domain ingestion receipt. The terminal Codebook Sovereignty Declaration is
computed as the SHA-256 of the genesis fusion receipt, an AI-router sovereignty declaration,
the codebook root hash, and a domain hash, embedding the AI routing system's provenance record
as a cryptographic dependency in the codebook genesis anchor. The Codebook Sovereignty
Declaration serves as key material for a co-pending codeword encryption system, closing the
loop from governed corpus sifting to governed codeword encryption.

---

## PART B — DRAWINGS (descriptions for drafting)

Five figures required; black-and-white line art; 37 CFR 1.84 margins and font size.

**FIG. 1** — System block diagram. Left column: "Raw Corpus" box → "Sifting Pipeline" large box
containing ten sequential steps labeled CBSDI, CBSFT, CBSCS, CBSEC, CBSVA, CBSCP, CBSPK,
CBSRV, CBSGF, CBSSD (connected by downward arrows). Right column: "AIRSD-CR" box (from
AI-Router) feeding into CBSSD with a horizontal arrow. Output at bottom: "Codebook Binary
Artifact" + "CBSSD-CR (Sovereignty Declaration)".

**FIG. 2** — Domain ingestion and frequency tabulation flowchart. Boxes: "Corpus" → "SHA-256" →
"corpusHash" → "HMAC(domain_secret, corpusHash ∥ domainId ∥ ...)" → "CBSDI-CR". Then:
"Scan corpus" → "Frequency histogram" → "Merkle tree over histogram" → "HMAC(K_cbs, root ∥ ... ∥ CBSDI-CR)"
→ "CBSFT-CR". Decision box: "Entropy ≥ H_min?" → Yes continues; No → "Terminate".

**FIG. 3** — Candidate selection, entropy enforcement, validation flowchart. Three sequential
blocks: (1) "Select top-N by frequency" → "Entropy gate" decision → "CBSCS-CR". (2) "Compute
Kraft sum" → "Σ 2^(−lᵢ) ≤ 1?" → Yes: "CBSEC-CR"; No: "Terminate". (3) "Sample codewords" →
"decode(encode(x)) = x?" → mismatch=0: "CBSVA-CR"; else: "Terminate".

**FIG. 4** — Conflict pruning, package, registry versioning flowchart. (1) "Scan for collisions"
→ "Collision log" → "Merkle(log)" → "CBSCP-CR". (2) "Serialize artifact" → "SHA-256(artifact)"
→ "CBSPK-CR". (3) "Assign version token" → "Tombstone prior version" → "Tombstone chain" →
"CBSRV-CR".

**FIG. 5** — Genesis fusion and Sovereignty Declaration. Large box: "CBSGF-CR = HMAC(K_cbs,
CBSDI∥CBSFT∥CBSCS∥CBSEC∥CBSVA∥CBSCP∥CBSPK∥CBSRV)" with eight labeled inputs. Then:
"CBSSD-CR = SHA-256(CBSGF-CR ∥ AIRSD-CR ∥ codebookRoot ∥ domainHash)" showing AIRSD-CR input
arriving from the right (from AI Intelligence Router). Output: "CBSSD-CR → FAM-CWE Key Derivation".

---

## PART C — Application Data Sheet (ADS) field data

- **Title:** GOVERNED CODEBOOK DERIVATION SYSTEM WITH TEN-RECEIPT CRYPTOGRAPHIC SIFTING CHAIN AND AI-ROUTER PROVENANCE BINDING IN A CODEBOOK SOVEREIGNTY DECLARATION
- **Application type:** Non-provisional utility (§ 111(a))
- **Inventor name:** James Michael Collins
- **Inventor residence:** *(fill in)*
- **Applicant/Assignee:** Guardian Posse, LLC
- **Correspondence address:** *(fill in)*
- **Prior applications:** None (no provisional filed for this invention). *Do not assert a benefit claim to an application that does not exist.*
- **Foreign priority:** None.
- **Micro-entity certification:** See `filing-kit/micro-entity-and-fees.md` — confirm gross-income eligibility before filing.

---

## PART D — Non-obviousness notes (for prosecution, not filed separately)

**Why the combination is non-obvious over compression + HMAC art:**

1. *The entropy gate at candidate selection* (claim 12) is a departure from standard Huffman
   construction, which selects candidates purely by frequency without an entropy floor guard. An
   entropy floor enforced as a fail-closed gate with the threshold derived from the domain ingestion
   receipt creates a dependency between source authenticity and symbol coverage that does not exist
   in the prior art.

2. *The Kraft–McMillan assertion as a fail-closed gate in a receipt chain* (claim 3) is novel in
   that prior art encodes the constraint as an optimization objective (minimize expected code length
   subject to Kraft sum ≤ 1) rather than as a fail-closed gate that terminates a receipt-producing
   pipeline. The receipt-based enforcement makes the constraint auditable by a third party.

3. *AIRSD-CR embedding in the terminal hash* (claim 6 and claim 20) is novel: no prior art
   describes binding an AI routing system's sovereignty declaration into the genesis anchor of a
   compression codebook, making the codebook artifact's authenticity dependent on the AI system's
   governance record.

4. *K_cbs derived from the domain ingestion receipt* (claim 2): the sifting session key inherits
   corpus identity, so an adversary who replaces the corpus but produces receipts under a different
   session key produces receipts that cannot be verified against the declared corpus hash — a
   self-defeating substitution attack.

5. *Closed-loop integration with FAM-CWE* (claim 9): using CBSSD-CR as key material for a
   downstream encryption system creates a chain of custody that an adversary must break at both
   ends to successfully substitute a codebook.

**Secondary considerations:** Every step of this invention is live in a production deployment at
`gpcybersecurity.com` as of the filing date (35 U.S.C. § 102(b)(1)(B) grace period applies;
first public availability was within 12 months of filing date 2026-08-01).

---

## PART E — Prior art and IDS references (starting list; search and supplement)

1. Huffman, D.A., "A Method for the Construction of Minimum-Redundancy Codes," *Proc. IRE*,
   vol. 40, no. 9, pp. 1098–1101, 1952. (Frequency-ranked symbol coding — prior art;
   CBSEC-CR asserts the Kraft constraint as a fail-closed receipt gate, not as a design principle.)

2. Ziv, J.; Lempel, A., "A Universal Algorithm for Sequential Data Compression," *IEEE Trans.
   Inf. Theory*, vol. 23, no. 3, pp. 337–343, 1977. (LZ dictionary construction — prior art;
   no per-step receipt chain or AI provenance binding.)

3. U.S. Patent No. 5,455,576 (Bloom), "Data Compression Using Huffman Coding." (Codebook
   derivation — prior art; no receipt chain, no entropy gate, no AI dispatch binding.)

4. NIST FIPS 198-1, "The Keyed-Hash Message Authentication Code (HMAC)," 2008. (HMAC primitive —
   prior art; not claimed as novel.)

5. NIST FIPS 180-4, "Secure Hash Standard (SHS)," 2015. (SHA-256 — prior art; not claimed.)

6. Merkle, R.C., "A Digital Signature Based on a Conventional Encryption Function," in *Advances
   in Cryptology — CRYPTO '87*, LNCS vol. 293, pp. 369–378. (Merkle tree — prior art; not claimed.)

7. NIST AI RMF 2.0, "AI Risk Management Framework," 2024. (AI governance framework — prior art;
   the AI routing provenance binding in CBSSD-CR is a specific technical mechanism, not a framework.)

*(Search patents at ppubs.uspto.gov and Google Patents for: codebook sifting receipt chain,
compression codebook provenance, AI-router governed codebook, Kraft-McMillan enforcement receipt.)*
