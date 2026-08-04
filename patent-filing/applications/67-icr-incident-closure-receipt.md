# Non-Provisional Utility Application Packet — #67 Tamper-Evident AI Incident Lifecycle Chain with Cryptographic Closure Receipt

> Source: `inventions/67-icr-incident-closure-receipt.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings drafted — `67-icr-incident-closure-receipt-drawings.pdf` (2 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
CRYPTOGRAPHIC RECEIPT CHAIN SYSTEM FOR TAMPER-EVIDENT CLOSURE OF AI INCIDENT INVESTIGATION LIFECYCLES

### Cross-Reference to Related Applications
This application relates to co-pending application GP-NP-01 (CRTA chain binding), GP-NP-61
(Human Oversight Receipt), and GP-NP-73 (Audit Trail Receipt). Claims the specific incident
closure receipt construction and evidence-chain-head binding described herein.

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to incident management systems for artificial
intelligence deployments, specifically tamper-evident cryptographic recording of the full
incident investigation lifecycle from detection through root-cause analysis to formal closure.

**Problem.** AI governance frameworks including EU AI Act Articles 73 and 74 require that
serious incidents be reported and their investigations documented. Current incident management
systems record investigation progress in mutable ticket systems or databases. Records of an
incident can be retroactively suppressed, modified, or closed without trace. An auditor
cannot verify that an incident closure record reflects the actual investigation outcome or
whether the stated root cause was the one documented during investigation. No prior system
provides a cryptographic binding between the investigation evidence chain and the formal
closure event.

### Brief Summary of the Invention
An Incident Closure Receipt (ICR) system produces a hash-chained HMAC receipt sealing the
incident identifier, the closer's identifier, the resolution classification, the chain head
of the investigation evidence chain at the time of closure, a hash of the root-cause
analysis document, the issuance timestamp, and the preceding ICR tag. Because the
evidenceChainHead is sealed at closure time, any subsequent addition or removal of
investigation records causes a mismatch between the sealed chain head and the current chain
state, making retroactive evidence manipulation detectable.

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a lifecycle diagram: incident detected → investigation records appended to
evidence chain → AUR/HOR receipts produced → ICR closure seals evidenceChainHead and
rootCauseHash → ICR receipt persisted.

**FIG. 2** is a tamper-detection diagram: auditor recomputes ICR tag from stored fields;
auditor also queries current evidence chain head; mismatch between stored evidenceChainHead
and current chain head → post-closure evidence manipulation detected.

### Detailed Description of the Invention

**ICR tag construction.** Given key K:

    ICR-n = HMAC(K, incidentId ∥ closedBy ∥ resolution ∥ evidenceChainHead
                     ∥ rootCauseHash ∥ issuedAt ∥ prevIcrTag)

where `incidentId` uniquely identifies the AI incident; `closedBy` is the identifier of the
person or system formally closing the incident; `resolution` is one of a defined enumeration
(e.g., {mitigated, false-positive, accepted-risk, escalated}); `evidenceChainHead` is the
HMAC tag of the most recent record in the investigation evidence chain at the time of
closure; `rootCauseHash` is the SHA-256 hash of the root-cause analysis document;
`issuedAt` is the closure timestamp; and `prevIcrTag` chains to the preceding ICR receipt.

**Evidence chain binding.** By sealing `evidenceChainHead` at closure time, the ICR creates
a verifiable snapshot of the investigation record state at the moment of formal closure.
If investigation records are added or removed after closure, the current evidence chain head
will diverge from the sealed `evidenceChainHead`. An auditor comparing these two values
detects post-closure manipulation.

**Root-cause integrity.** The `rootCauseHash` field seals the SHA-256 hash of the written
root-cause analysis. Post-closure modification of the root-cause document changes its hash
and diverges from the sealed field, detectable by recomputation.

**Retroactive suppression prevention.** Because ICR-n binds prevIcrTag, suppressing an
incident closure (deleting the ICR receipt) causes all subsequent ICR tags to diverge,
provided the chain is externally anchored (AHAC, GP-NP-45).

**Resolution enumeration.** The defined resolution vocabulary prevents ambiguous entries and
ensures that each closure is classifiable by automated auditing tools.

**Best mode.** ICR chain externally anchored via AHAC; evidence chain is an AUR chain
(GP-NP-73); root-cause documents stored in a content-addressable store.

**Scope limit.** ICR proves that a closure record binding stated fields was sealed at the
stated time. It does not verify the accuracy of the stated root cause or the completeness
of the evidence chain.

### Claims

**Claim 1.** A computer-implemented system for tamper-evident recording of AI incident
investigation closures, comprising: a receipt construction module configured to compute a
message authentication code tag over a concatenation comprising an incident identifier, a
closer identifier, a resolution classification, a chain head tag of an investigation evidence
chain at the time of closure, a root-cause document hash, an issuance timestamp, and a
preceding receipt tag; and a store configured to persist each receipt such that post-closure
addition or removal of investigation evidence records is detectable by comparing the current
evidence chain head to the sealed evidence chain head.

**Claim 2.** The system of claim 1, wherein the chain head tag of the investigation evidence
chain is the message authentication code tag of the most recently appended record in an
audit trail receipt chain, such that any record added or removed after the incident closure
receipt is issued causes the current chain head to diverge from the sealed chain head.

**Claim 3.** The system of claim 1, wherein the root-cause document hash comprises a
cryptographic hash of a written root-cause analysis stored separately, such that post-hoc
modification of the root-cause analysis is detectable by recomputing the hash.

**Claim 4.** The system of claim 1, wherein the resolution classification is selected from
a defined enumeration, and the enumeration is sealed in the tag such that reclassification
after closure causes the tag to diverge.

**Claim 5.** A method for producing a tamper-evident AI incident closure record, comprising:
obtaining the chain head of an investigation evidence chain; computing a cryptographic hash
of a root-cause analysis document; computing a message authentication code over a
concatenation of an incident identifier, a closer identifier, a resolution value, the
evidence chain head, the root-cause hash, a timestamp, and a preceding chain tag; and
persisting the tag and its fields as an append-only receipt.

### Abstract of the Disclosure
An Incident Closure Receipt (ICR) system produces a tamper-evident record of AI incident
investigation closures. At formal closure, an HMAC tag seals the incident identifier, closer,
resolution, the investigation evidence chain head at that moment, and the root-cause analysis
hash. Post-closure addition or removal of evidence records causes a mismatch between the
sealed evidence chain head and the current chain state, detectable by an auditor without
system access. The system addresses AI governance requirements for verifiable incident
investigation records.

---

## PART B — DRAWINGS
**FIG. 1** (Sheet 1): Incident lifecycle and ICR construction diagram.
**FIG. 2** (Sheet 2): Post-closure tamper detection: sealed vs. current chain head comparison.
Total: 2 sheets. Suggested publication figure: FIG. 1.

---

## PART C — ADS DATA
- **Title:** CRYPTOGRAPHIC RECEIPT CHAIN SYSTEM FOR TAMPER-EVIDENT CLOSURE OF AI INCIDENT INVESTIGATION LIFECYCLES
- **Docket:** GP-NP-67 · **Inventor:** James Michael Collins · **Entity:** Micro entity
- **Domestic benefit:** Not applicable
- **Drawing sheets:** 2 · **Suggested figure:** FIG. 1

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD *(prosecution support — do not file)*
- **§101:** Practical application — produces a specific chain receipt that solves a concrete
  retroactive-suppression detection problem; not an abstract idea.
- **§103:** No prior art known applying CRTA-style hash chaining to incident closures with
  an evidenceChainHead snapshot binding. Incident tracking systems and HMAC exist
  independently; this specific combination is novel.
- **KSR:** The evidenceChainHead-at-closure snapshot + rootCauseHash + chain construction
  produces a non-obvious retroactive-suppression-detection capability not predictable from
  combining incident management software with HMAC.

---

## PART E — IDS REFERENCES
- EU Regulation 2024/1689 (EU AI Act) Art. 73, 74 — NPL
- NIST AI RMF 1.0 RESPOND 1.1, RECOVER 1.1 — NPL
- ISO/IEC 42001:2023 §10.1 (Nonconformity and corrective action) — NPL
- RFC 2104 (HMAC) — NPL
- GP prior disclosures: GP-NP-01, GP-NP-45, GP-NP-61, GP-NP-73 — NPL
