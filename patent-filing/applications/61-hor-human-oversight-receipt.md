# Non-Provisional Utility Application Packet — #61 Cryptographically Chained Human Oversight Receipt for AI Decision Audit Compliance

> Source: `inventions/61-hor-human-oversight-receipt.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings drafted — `61-hor-human-oversight-receipt-drawings.pdf` (2 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
CRYPTOGRAPHIC RECEIPT CHAIN SYSTEM FOR TAMPER-EVIDENT RECORDING OF HUMAN OVERSIGHT DECISIONS ON AI-GENERATED OUTPUTS

### Cross-Reference to Related Applications
This application relates to co-pending application GP-NP-01 (CRTA chain binding) and
GP-NP-28 (Attestation Composition Algebra). Claims the specific human oversight event binding
and chain construction described herein.

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to audit systems for artificial intelligence
decision-making, specifically tamper-evident cryptographic recording of human reviewer
decisions made in oversight of AI-generated outputs.

**Problem.** Regulatory frameworks including the EU AI Act Article 22 require that high-risk
AI systems support human oversight and that records of oversight decisions be maintained.
Existing oversight workflows record reviewer decisions in mutable databases or log files.
These records are susceptible to post-hoc deletion, alteration, or fabrication. An auditor
examining such records cannot determine whether a displayed decision reflects what the
reviewer actually decided or whether the record was subsequently modified. No prior system
provides a tamper-evident, chain-linked record proving that a specific human reviewer made a
specific decision on a specific AI output at a specific time, in a form verifiable without
access to the original system.

### Brief Summary of the Invention
A Human Oversight Receipt (HOR) system binds each human reviewer decision into a
hash-chained receipt using a keyed message authentication code. Each receipt seals the
run identifier of the AI output under review, the reviewer identifier, the decision
(approve/reject/escalate), the stated basis for that decision, the issuance timestamp, and
the authentication code tag of the preceding receipt in the chain. Any post-hoc alteration
of a sealed decision field causes the chain to diverge, making tampering detectable without
access to the original system or its database.

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a data-flow diagram: AI run produces output → reviewer interface captures
decision + basis → HOR builder constructs tag HOR-n = HMAC(key, runId ∥ reviewerId ∥
decision ∥ basis ∥ issuedAt ∥ prevHorTag) → receipt appended to HOR chain store.

**FIG. 2** is a tamper-detection diagram: auditor queries HOR-3 from store; independently
recomputes tag from stored fields; tag mismatch → tampered; tag match + prevHorTag references
HOR-2 whose tag also verifies → chain intact.

### Detailed Description of the Invention

**HOR tag construction.** Given a key K (not disclosed externally), a Human Oversight Receipt
tag is computed as:

    HOR-n = HMAC(K, runId ∥ reviewerId ∥ decision ∥ basis ∥ issuedAt ∥ prevHorTag)

where ∥ denotes string concatenation with a field separator; `runId` identifies the AI
inference run; `reviewerId` identifies the human reviewer; `decision` is one of
{approve, reject, escalate}; `basis` is a hash or summary of the stated justification;
`issuedAt` is the ISO 8601 timestamp of receipt issuance; and `prevHorTag` is the HOR tag
of the immediately preceding receipt (the chain head), or a genesis marker for the first
receipt.

**Chain property.** Because each HOR-n binds `prevHorTag` (= HOR-(n-1)), any alteration
of a sealed field in receipt k causes HOR-k to diverge, which causes every subsequent tag
to diverge. An auditor recomputing tags from stored field values detects the first
divergence point.

**Basis binding.** The `basis` field binds the content hash of the reviewer's stated
justification. The justification text may be stored separately; the receipt seals its
SHA-256 hash. Altering the justification text changes its hash, causing the HOR tag to
diverge.

**Dormant key operation.** When no key is configured, the system produces receipts with
`tag: null`. The remaining fields are still recorded and verifiable for ordering and
completeness, but not cryptographically bound. Production deployments configure a key.

**Scope limits.** HOR provides tamper-evidence, not proof of reviewer identity beyond
the identifier bound in the tag. Reviewer authentication is a prerequisite in the calling
system. HOR does not prove the reviewer read the AI output — it proves that a decision
record bearing the reviewer's identifier was sealed at the stated time.

**Best mode.** Key stored in environment variable, not in database. HOR chain stored
append-only. External AHAC checkpoint (related application GP-NP-45) applied to the
HOR chain to detect tail truncation.

### Claims

**Claim 1.** A computer-implemented system for tamper-evident recording of human oversight
decisions on AI-generated outputs, comprising: a receipt construction module configured
to compute, for each human reviewer decision, a message authentication code tag by applying
a keyed hash function to a concatenation comprising a run identifier of the AI output under
review, a reviewer identifier, a decision value, a basis field, an issuance timestamp, and
a preceding receipt tag; and a chain store configured to persist each receipt such that
alteration of any sealed field causes the computed tag to diverge from the stored tag.

**Claim 2.** The system of claim 1, wherein the basis field comprises a hash of a reviewer
justification text stored separately from the receipt, such that alteration of the
justification text is detectable by recomputing the hash and comparing it to the basis field.

**Claim 3.** The system of claim 1, wherein the preceding receipt tag is the message
authentication code tag of the most recently appended receipt in the chain, such that
alteration of any receipt in the chain causes all subsequent receipt tags to diverge.

**Claim 4.** The system of claim 1, wherein the decision value is one of a fixed enumeration
of human oversight outcomes including approval, rejection, and escalation.

**Claim 5.** A computer-implemented method for producing a tamper-evident audit trail of
human oversight decisions on AI-generated outputs, comprising: receiving from a human
reviewer a decision value and a stated basis for a specific AI inference run; computing a
message authentication code tag over a concatenation of the run identifier, the reviewer
identifier, the decision value, a hash of the stated basis, a timestamp, and a preceding
chain tag; and persisting the tag and the associated fields as an append-only receipt.

**Claim 6.** The method of claim 5, further comprising verifying the audit trail by
recomputing, for each receipt, the message authentication code tag from the stored field
values and comparing it to the stored tag, classifying the trail as intact when all tags
verify and as tampered when any tag diverges.

### Abstract of the Disclosure
A Human Oversight Receipt (HOR) system produces a tamper-evident, hash-chained record of
human reviewer decisions on AI-generated outputs. Each decision event — comprising a run
identifier, reviewer identifier, decision value, justification basis, and timestamp — is
bound into an HMAC tag that chains to the preceding receipt. Post-hoc alteration of any
field causes the chain to diverge, making tampering detectable by recomputation without
access to the original system. The system addresses the audit requirements of regulatory
frameworks that mandate tamper-evident human oversight records for high-risk AI deployments.

---

## PART B — DRAWINGS
**FIG. 1** (Sheet 1): HOR construction data-flow diagram.
**FIG. 2** (Sheet 2): Chain verification and tamper-detection diagram.
Total: 2 sheets. Suggested publication figure: FIG. 1.

---

## PART C — ADS DATA
- **Title:** CRYPTOGRAPHIC RECEIPT CHAIN SYSTEM FOR TAMPER-EVIDENT RECORDING OF HUMAN OVERSIGHT DECISIONS ON AI-GENERATED OUTPUTS
- **Docket:** GP-NP-61 · **Inventor:** James Michael Collins · **Entity:** Micro entity
- **Domestic benefit:** Not applicable
- **Drawing sheets:** 2 · **Suggested figure:** FIG. 1

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD *(prosecution support — do not file)*
- **§101:** Practical application — produces a specific receipt data structure for AI
  governance audit; not the abstract idea of "recording a decision."
- **§103:** No prior art known applying CRTA-style hash chaining specifically to human
  oversight decision events in AI systems with a basis-hash field. Audit logging exists;
  chained receipts for AI governance do not.
- **KSR:** The basis-hash field + chain construction + dormant-key fallback is a non-obvious
  combination producing a specific technical effect (chain-verifiable oversight record)
  not predictable from combining audit logging with HMAC.

---

## PART E — IDS REFERENCES
- EU Regulation 2024/1689 (EU AI Act), Art. 22 — NPL
- NIST AI RMF 1.0 GOVERN 5.2 — NPL
- RFC 2104 (HMAC) — NPL
- GP prior disclosures: GP-NP-01 (CRTA), GP-NP-28 (Trust Monoid), GP-NP-45 (AHAC) — NPL
