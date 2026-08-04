# Non-Provisional Utility Application Packet — #63 Cryptographic Accountability Assignment Receipt for AI Governance Role Binding

> Source: `inventions/63-aar-accountability-assignment-receipt.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings drafted — `63-aar-accountability-assignment-receipt-drawings.pdf` (2 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
CRYPTOGRAPHIC RECEIPT CHAIN SYSTEM FOR TAMPER-EVIDENT BINDING OF ACCOUNTABILITY ROLE ASSIGNMENTS IN AI GOVERNANCE FRAMEWORKS

### Cross-Reference to Related Applications
This application relates to co-pending application GP-NP-01 (CRTA chain binding) and
GP-NP-61 (Human Oversight Receipt). Claims the specific accountability role assignment
receipt construction described herein.

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to governance record systems for artificial
intelligence deployments, specifically tamper-evident cryptographic recording of formal
accountability role assignments.

**Problem.** AI governance frameworks including NIST AI RMF GOVERN functions 2.2, 2.4, and
2.5 require that organizations establish, document, and maintain clear accountability for AI
system decisions, risks, and impacts. Current practice records accountability assignments in
organizational charts, policy documents, and databases — all mutable artifacts susceptible to
retroactive alteration. An auditor cannot determine whether a displayed accountability record
reflects an assignment made before or after an AI incident occurred. No prior system provides
a tamper-evident, chain-linked record proving that a specific accountability role was assigned
to a specific person with a defined scope and review cadence at a specific time.

### Brief Summary of the Invention
An Accountability Assignment Receipt (AAR) system binds each formal role assignment into a
hash-chained receipt using a keyed message authentication code. Each receipt seals the role
identifier, the accountable owner's identifier, the effective date, the accountability scope,
the review cadence, the issuance timestamp, and the tag of the preceding receipt. Any
post-hoc modification of the assignment or scope causes the chain to diverge, making
retroactive alteration detectable without access to the original system.

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a data-flow diagram: governance officer assigns role → AAR builder constructs
tag AAR-n = HMAC(key, roleId ∥ ownerEmail ∥ effectiveDate ∥ scope ∥ reviewCadence ∥
issuedAt ∥ prevAarTag) → receipt persisted to AAR chain store.

**FIG. 2** is an audit diagram showing two scenarios: (a) chain intact — all recomputed
tags match stored tags; (b) retroactive scope change — tag at modification point diverges,
all subsequent tags diverge.

### Detailed Description of the Invention

**AAR tag construction.** Given a key K, an Accountability Assignment Receipt tag is:

    AAR-n = HMAC(K, roleId ∥ ownerEmail ∥ effectiveDate ∥ scope ∥ reviewCadence
                     ∥ issuedAt ∥ prevAarTag)

where `roleId` identifies the governance role (e.g., "AI System Owner", "Risk Officer");
`ownerEmail` identifies the person accepting accountability; `effectiveDate` is the
ISO 8601 date the assignment takes effect; `scope` is a hash or content summary of the
written scope of accountability; `reviewCadence` is the committed review interval (e.g.,
"90d"); `issuedAt` is the issuance timestamp; and `prevAarTag` chains to the preceding
receipt.

**Scope binding.** The `scope` field binds the SHA-256 hash of the written scope document.
Changing the scope document after receipt issuance changes its hash, causing AAR tag
divergence detectable on audit.

**Review cadence commitment.** The `reviewCadence` field seals the committed interval
between accountability reviews. An auditor can verify whether reviews occurred within the
committed cadence by checking for MRR receipts (related application GP-NP-62) within the
sealed interval.

**Chain temporal ordering.** Because AAR-n binds prevAarTag = AAR-(n-1), the chain
establishes a verifiable chronological record of all accountability changes. An auditor can
determine whether an accountability assignment predates or postdates an AI incident by
examining the chain.

**Best mode.** AAR chain persisted append-only; external checkpoint (AHAC, GP-NP-45)
applied to detect tail truncation; scope documents stored in a content-addressable store
referenced by hash.

**Scope limit.** AAR proves that an assignment record was sealed at the stated time with
the stated fields. It does not independently verify that the named owner accepted the role
or had authority to make the assignment.

### Claims

**Claim 1.** A computer-implemented system for tamper-evident recording of AI governance
accountability role assignments, comprising: a receipt construction module configured to
compute a message authentication code tag over a concatenation comprising a role identifier,
an owner identifier, an effective date, a scope field, a review cadence field, an issuance
timestamp, and a preceding receipt tag; and an append-only store configured to persist each
receipt such that modification of any field causes the computed tag to diverge from the
stored tag.

**Claim 2.** The system of claim 1, wherein the scope field comprises a cryptographic hash
of a written scope document stored separately, such that post-hoc modification of the scope
document is detectable by recomputing the hash.

**Claim 3.** The system of claim 1, wherein the review cadence field seals a committed
review interval, enabling an auditor to verify whether periodic reviews occurred within
the committed interval by examining receipts of a co-pending monitoring review receipt type.

**Claim 4.** The system of claim 1, wherein the chain ordering proves, for any two
accountability assignments in the chain, which preceded the other.

**Claim 5.** A method for producing a tamper-evident accountability assignment record,
comprising: receiving a role identifier, owner identifier, effective date, scope, and
review cadence; computing a message authentication code over those fields together with an
issuance timestamp and a preceding chain tag; and persisting the tag and fields as an
append-only receipt.

### Abstract of the Disclosure
An Accountability Assignment Receipt (AAR) system produces tamper-evident records of AI
governance role assignments. Each assignment — role identifier, owner, effective date, scope
hash, and review cadence — is bound into an HMAC tag chaining to the preceding receipt.
Post-hoc modification of any assignment field causes the chain to diverge, making retroactive
alteration detectable without access to the original system. The system converts AI
accountability from an org-chart assertion into a chain-verifiable technical record.

---

## PART B — DRAWINGS
**FIG. 1** (Sheet 1): AAR construction data-flow. **FIG. 2** (Sheet 2): Audit / retroactive-alteration detection diagram.
Total: 2 sheets. Suggested publication figure: FIG. 1.

---

## PART C — ADS DATA
- **Title:** CRYPTOGRAPHIC RECEIPT CHAIN SYSTEM FOR TAMPER-EVIDENT BINDING OF ACCOUNTABILITY ROLE ASSIGNMENTS IN AI GOVERNANCE FRAMEWORKS
- **Docket:** GP-NP-63 · **Inventor:** James Michael Collins · **Entity:** Micro entity
- **Domestic benefit:** Not applicable
- **Drawing sheets:** 2 · **Suggested figure:** FIG. 1

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD *(prosecution support — do not file)*
- **§101:** Practical application — produces a specific chain receipt data structure for AI
  governance audit; not the abstract idea of "recording an assignment."
- **§103:** No prior art known applying CRTA-style hash chaining to AI accountability
  role assignments with a scope-hash field and review-cadence commitment.
- **KSR:** The review-cadence commitment + scope-hash binding + chain construction is a
  non-obvious combination not predictable from HMAC and HR record-keeping practices.

---

## PART E — IDS REFERENCES
- NIST AI RMF 1.0, GOVERN 2.2/2.4/2.5 — NPL
- ISO/IEC 42001:2023, §6.2 (AI Management System objectives) — NPL
- RFC 2104 (HMAC) — NPL
- GP prior disclosures: GP-NP-01, GP-NP-45, GP-NP-61 — NPL
