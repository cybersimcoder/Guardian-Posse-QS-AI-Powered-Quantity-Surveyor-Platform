# Non-Provisional Utility Application Packet — #46 Codebook-Version Rollback Detection via a Dedicated Quantization Provenance Chain

> Source disclosure: `inventions/46-qpb-quantization-provenance-binding.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings attached — `46-qpb-quantization-provenance-binding-drawings.pdf` (3 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR DETECTING QUANTIZATION CODEBOOK VERSION ROLLBACK VIA A DEDICATED CRYPTOGRAPHIC PROVENANCE CHAIN INDEPENDENT OF PER-SYMBOL ATTESTATION

### Cross-Reference to Related Applications
Not applicable. *(This application relates to co-pending CRTA chain applications; claims the
specific codebook-version provenance chain and rollback classification described herein.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to provenance attestation for a quantization
codebook itself — as distinct from provenance of the individual symbols or codewords it
produces — in a system that already cryptographically binds a codebook identifier into each
produced symbol's attestation tag.

**Problem.** A per-symbol attestation tag that commits to a codebook identifier proves which
codebook produced a given symbol, but does not commit to the codebook's VERSION. An adversary
who silently re-points the encoder at an older, previously superseded version of the same
codebook identifier — for example a version already flagged for retraining or predating a
security-relevant update — changes no field inspected by the existing per-symbol tag. The
codec continues to produce validly tagged symbols; no existing per-symbol evidence family
detects the version regression, because such families reason about individual symbols or
streams, not about the version history of the quantizer that produced them over time.

### Brief Summary of the Invention
A Quantization Provenance Binding (QPB) system records each new binding of a codebook version
for a given codebook identifier as an entry in a dedicated cryptographic hash chain,
independent of and orthogonal to any per-symbol attestation chain. Each new binding is
classified against the maximum version previously bound for that identifier into one of four
verdicts: CURRENT (strictly greater), REPEAT (equal), VERSION_ROLLBACK (strictly less), or
UNKNOWN_CODEBOOK (first sighting). Two formal properties are proved: chain integrity via
message-authentication-code preimage resistance, and rollback classification soundness.

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a block diagram: codebook binding event {codebookId, version, epoch} → classify
against per-identifier max-version history → four-verdict output → chain tag computed over
{previous tag, binding fields} → provenance chain.

**FIG. 2** illustrates the classification rule as a decision diagram over
(version vs. priorMax) producing CURRENT / REPEAT / VERSION_ROLLBACK / UNKNOWN_CODEBOOK.

**FIG. 3** is a worked chain example: three successive bindings of the same codebookId at
versions 1, 2, then 1 again, showing the resulting CURRENT, CURRENT, VERSION_ROLLBACK
verdicts and the corresponding chain-tag linkage.

### Detailed Description of the Invention

**Binding record.** Each binding comprises `{codebookId, codebookVersion, epoch, boundAtMs}`.

**Classification.** Maintaining, per codebookId, the maximum version ever previously bound
(`priorMax`, or none on first sighting):

    CURRENT           codebookVersion  >  priorMax
    REPEAT            codebookVersion  =  priorMax
    VERSION_ROLLBACK  codebookVersion  <  priorMax
    UNKNOWN_CODEBOOK  priorMax undefined (first binding for this codebookId)

**Provenance chain.** Each binding's chain tag is computed as a keyed cryptographic hash over
the previous chain tag concatenated with the binding's fields:

    tag_n = HMAC-SHA256(key, {tag_{n-1}, codebookId, codebookVersion, epoch, boundAtMs})

beginning from a fixed genesis tag. A verification routine recomputes the entire chain — both
tags and verdicts — from a stored log of bindings and reports the first index at which either
diverges from what is recomputed.

**QPB.1 (proved, chain integrity).** If two binding materials hash to the same keyed tag under
the chain construction, the materials are equal (message-authentication-code preimage
resistance). Formalized in
`formal/LeapB/QuantizationProvenanceBinding_Properties.thy` (Isabelle/HOL, no sorrys).

**QPB.2 (proved, rollback soundness).** The classification is VERSION_ROLLBACK if, and only
if, the newly bound version is strictly less than the maximum version previously bound for
that codebook identifier — proved directly from the classification rule and, separately, as a
corollary derived from a fold over the full binding history for that identifier, so a real
version regression is never misclassified CURRENT and VERSION_ROLLBACK is never produced absent
an actual decrease.

**Best mode.** `epoch` sourced from an existing wear/maintenance cycle counter already
computed elsewhere in the system (e.g., a codebook retraining counter), so a codebook retrain
event is itself a chained provenance event without introducing a new counter.

**Embodiments.** (a) A single chain instance tracking multiple codebook identifiers
concurrently, each with its own independently maintained maximum-version history. (b) Binding
the provenance chain's current head tag into a higher-level system attestation bundle
alongside per-symbol evidence, as an additional, independently verifiable evidence family.
(c) Unkeyed (plain hash) chain mode for deployments without a provisioned signing key, with
the classification (QPB.2) unaffected by whether the chain-integrity layer (QPB.1) is keyed.

### Claims

**Claim 1.** A computer-implemented provenance system for a quantization codebook,
comprising: a binding-record module configured to receive a codebook identifier, a codebook
version, and an epoch value; a classification module configured to compare the received
codebook version against a maximum codebook version previously received for the same codebook
identifier, and to output one of a plurality of verdicts including a rollback verdict when the
received version is strictly less than the maximum previously received version; and a chain
module configured to compute a cryptographic tag over a previous chain tag and the received
binding record, forming a hash chain of binding records independent of any per-symbol
attestation chain.

**Claim 2.** The system of claim 1, wherein the classification module outputs a first verdict
when the received version is strictly greater than the maximum previously received version, a
second verdict when the received version equals the maximum previously received version, and a
third verdict when no version has previously been received for the codebook identifier.

**Claim 3.** The system of claim 1, wherein the chain module's cryptographic tag is computed
using a keyed hash-based message authentication code, such that two binding records producing
the same tag under the same key are equal.

**Claim 4.** The system of claim 1, further comprising a verification module configured to
recompute the chain of tags and the sequence of verdicts from a stored log of binding records
and to report a first position at which a recomputed tag or verdict diverges from a stored
tag or verdict.

**Claim 5.** A method for detecting quantization codebook version rollback, comprising:
receiving a binding record comprising a codebook identifier and a codebook version; comparing
the received codebook version to a maximum codebook version previously observed for the same
codebook identifier; classifying the binding record as a rollback when the received version is
strictly less than the maximum previously observed version; computing a cryptographic chain
tag over the binding record and a previous chain tag; and updating the maximum previously
observed version for the codebook identifier when the received version exceeds it.

**Claim 6.** The method of claim 5, wherein the rollback classification is independent of, and
does not modify, any per-symbol attestation chain associated with symbols produced using the
codebook identifier.

### Abstract
A quantization provenance binding system detects codebook version rollback via a dedicated
cryptographic hash chain over codebook-version binding events, independent of any per-symbol
attestation chain that may already bind a codebook identifier (but not its version) into
individual symbol tags. Each new binding is classified against the maximum version previously
bound for the same codebook identifier into CURRENT, REPEAT, VERSION_ROLLBACK, or
UNKNOWN_CODEBOOK. Chain integrity is proved via message-authentication-code preimage
resistance, and rollback classification is proved sound: rollback is reported if, and only if,
an actual version regression has occurred.

---

## PART B — DRAWINGS
See attached `46-qpb-quantization-provenance-binding-drawings.pdf` (3 sheets).
FIG. 1: QPB system block diagram. FIG. 2: four-verdict classification diagram.
FIG. 3: worked three-binding chain example.

---

## PART C — COVER SHEET DATA
- **Docket:** GP-NP-46 · **Inventor:** James Michael Collins · **Entity:** Micro entity
