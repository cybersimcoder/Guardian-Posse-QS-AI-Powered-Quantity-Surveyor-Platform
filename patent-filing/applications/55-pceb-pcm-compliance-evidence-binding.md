# Non-Provisional Utility Application Packet — #55 Structurally Rejecting a Compliance-Evidence Claim Whose Attached-Evidence State Contradicts Its Declared Relevance

> Source disclosure: `inventions/55-pceb-pcm-compliance-evidence-binding.md`. Honesty rules
> per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings attached — `55-pceb-pcm-compliance-evidence-binding-drawings.pdf` (2 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR CLASSIFYING A COMPLIANCE EVIDENCE CLAIM AND GATING
RECEIPT EMISSION BASED ON CONSISTENCY BETWEEN A DECLARED RELEVANCE VALUE AND THE PRESENCE OF AN
ATTACHED EVIDENCE ARTIFACT

### Cross-Reference to Related Applications
Not applicable. *(This application relates to co-pending applications directed to the underlying
hash-chain attestation constructions whose outputs may serve as an attached evidence artifact.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to compliance evidence management for a computing system
that both produces cryptographically-verifiable artifacts and maintains a separately-authored
catalog associating control identifiers with a relevance classification.

**Problem.** When a control catalog associates each of a plurality of control identifiers with a
relevance classification selected from a set including at least a "requirement-governing" value,
an "evidence-demonstrating" value, and a "process-gated" value, and the catalog is authored
independently of any evidence-artifact-producing subsystem, nothing in the catalog's data structure
prevents a control identifier classified with the evidence-demonstrating value from lacking any
associated evidence artifact, nor prevents a control identifier classified with a
non-evidence-demonstrating value from having an evidence artifact associated with it. The former
permits an unsubstantiated claim of demonstrated evidence; the latter permits an undetected
classification drift when an evidence artifact is later associated with a control identifier
without updating its classification.

### Brief Summary of the Invention
A compliance evidence claim, comprising a control identifier, a relevance value, and an optional
evidence-artifact hash, is classified into one of three classes based on whether the relevance
value equals a designated evidence-demonstrating value and whether the evidence-artifact hash is
present: a missing-evidence class when the relevance value equals the designated value and no hash
is present; an unauthorized-evidence class when the relevance value does not equal the designated
value and a hash is present; and a valid class otherwise. A receipt-emission function computes and
returns a cryptographic receipt, chained to a previously emitted receipt via inclusion of the
previous receipt's chain tag in the receipt's hashed material, only for a claim classified valid;
for a claim classified missing-evidence or unauthorized-evidence, the function returns a rejection
indication without computing any receipt tag and without altering the chain. A re-verification
function recomputes a chain of stored receipts from an initial value and confirms both the tag
linkage between successive receipts and that every claim underlying a stored receipt still
classifies as valid.

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a block diagram showing a compliance evidence claim's relevance value and
evidence-artifact-hash presence feeding a classification module producing one of three classes,
the class then feeding a receipt-emission module producing either a chained receipt or a rejection
indication.

**FIG. 2** is a flow diagram showing re-verification of a stored receipt chain, recomputing each
receipt's chain tag from its predecessor and independently reclassifying each receipt's underlying
claim.

### Detailed Description of the Invention

**Claim classification.** For a compliance evidence claim comprising a relevance value `r` and a
boolean `h` indicating whether an evidence-artifact hash is present:

    classify(r, h) = missing-evidence        if r = evidence-demonstrating AND h = false
    classify(r, h) = unauthorized-evidence   if r != evidence-demonstrating AND h = true
    classify(r, h) = valid                   otherwise

**PCEB.1 (proved, classification soundness).** For any relevance value and any hash-presence
state, `classify` returns missing-evidence if and only if the relevance value equals the
evidence-demonstrating value and no hash is present; returns unauthorized-evidence if and only if
the relevance value does not equal the evidence-demonstrating value and a hash is present; and
returns valid in every other case. Formalized in
`formal/LeapB/PcmComplianceEvidenceBinding_Properties.thy` (Isabelle/HOL, no sorrys).

**Gated receipt emission.** For a claim whose classification has been determined, together with a
chain state comprising a previous chain tag:

    bind(claim, prevTag) = emit(receipt chained to prevTag)   if classify(claim) = valid
    bind(claim, prevTag) = reject                              otherwise

where the emitted receipt's chain tag is computed as a keyed or unkeyed cryptographic hash of
material comprising the previous chain tag and the claim's fields, and where emission advances the
chain state to the newly computed tag; rejection leaves the chain state unchanged and computes no
tag.

**PCEB.2 (proved, binding soundness).** A receipt is emitted for a claim if and only if the claim
classifies as valid, for any relevance value and hash-presence state.

**Re-verification.** A stored sequence of receipts is re-verified by recomputing, for each receipt
in sequence beginning from an initial chain value, the expected chain tag from the immediately
preceding receipt's chain tag and the receipt's own claim fields, confirming the recomputed tag
matches the stored tag, and independently confirming the receipt's underlying claim classifies as
valid; the sequence is reported invalid, together with the index of the first discrepancy, upon
any tag mismatch, chain-linkage mismatch, or reclassification away from valid.

**Best mode.** The evidence-artifact hash attached to a claim classified valid is the chain-head
hash or tag output of a separate, independently-operating evidence-producing subsystem, so that a
valid claim's evidence is traceable to a specific, independently re-derivable artifact.

**Embodiments.** (a) Applying the classification and gating to a plurality of claims drawn from a
compliance control catalog to detect any control identifier whose relevance value and
evidence-artifact-hash presence are inconsistent. (b) Computing the receipt's chain tag as a keyed
HMAC over the hashed material, using a shared secret key, to render the chain tamper-resistant
rather than merely tamper-evident. (c) Re-running the classification against a compliance catalog
after an edit to surface a classification drift introduced by the edit.

### Claims

**Claim 1.** A computer-implemented method for gating emission of a compliance evidence receipt,
comprising: classifying a compliance evidence claim, comprising a relevance value and an indication
of whether an evidence-artifact hash is present, into one of a missing-evidence classification, an
unauthorized-evidence classification, or a valid classification, based on whether the relevance
value equals a designated evidence-demonstrating value and whether the evidence-artifact hash is
present; and emitting a cryptographic receipt for the compliance evidence claim only when the
classification is the valid classification, and rejecting emission of any receipt when the
classification is the missing-evidence classification or the unauthorized-evidence classification.

**Claim 2.** The method of claim 1, wherein the classification is the missing-evidence
classification when the relevance value equals the designated evidence-demonstrating value and no
evidence-artifact hash is present.

**Claim 3.** The method of claim 1, wherein the classification is the unauthorized-evidence
classification when the relevance value does not equal the designated evidence-demonstrating value
and an evidence-artifact hash is present.

**Claim 4.** The method of claim 1, wherein emitting the cryptographic receipt comprises computing
a chain tag from material comprising a previously emitted receipt's chain tag and the compliance
evidence claim's fields, such that the cryptographic receipt is chained to the previously emitted
receipt.

**Claim 5.** The method of claim 4, further comprising: re-verifying a stored sequence of
cryptographic receipts by recomputing each receipt's chain tag from its predecessor and confirming
that each receipt's underlying compliance evidence claim independently classifies as the valid
classification.

**Claim 6.** The method of claim 4, wherein computing the chain tag comprises applying a keyed
hash-based message authentication code using a shared secret key.

**Claim 7.** A system comprising one or more processors and memory storing instructions that, when
executed, cause the system to perform the method of claim 1.

**Claim 8.** The method of claim 1, further comprising: classifying a plurality of compliance
evidence claims drawn from a compliance control catalog, to identify any claim whose relevance
value is inconsistent with its evidence-artifact-hash presence.

### Abstract
A compliance evidence claim, comprising a control identifier, a relevance value, and an optional
evidence-artifact hash, is classified based on whether the relevance value equals a designated
evidence-demonstrating value and whether the hash is present, into a valid class, a
missing-evidence class, or an unauthorized-evidence class. A cryptographic receipt, chained to a
prior receipt, is emitted only for a claim classified valid; claims classified missing-evidence or
unauthorized-evidence are rejected without computing any receipt — closing a gap in which a
compliance control catalog's relevance labeling could silently drift out of consistency with
whether real supporting evidence is actually attached.

---

## PART B — DRAWINGS
See attached `55-pceb-pcm-compliance-evidence-binding-drawings.pdf` (2 sheets).
FIG. 1: claim classification and receipt-gating block diagram. FIG. 2: chain re-verification flow
diagram.

---

## PART C — COVER SHEET DATA
- **Docket:** GP-NP-55 · **Inventor:** James Michael Collins · **Entity:** Micro entity
