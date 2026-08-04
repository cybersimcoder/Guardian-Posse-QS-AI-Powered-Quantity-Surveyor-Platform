# Non-Provisional Utility Application Packet — #68 Evidence Freshness Receipt for Compliance Receipt Expiry and Reevaluation Binding

> Source: `inventions/68-efr-evidence-freshness-receipt.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings drafted — `68-efr-evidence-freshness-receipt-drawings.pdf` (2 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
CRYPTOGRAPHIC RECEIPT SYSTEM FOR SEALING EXPIRY AND REEVALUATION CONDITIONS INTO COMPLIANCE EVIDENCE RECEIPTS

### Cross-Reference to Related Applications
This application relates to co-pending applications GP-NP-61 (Human Oversight Receipt),
GP-NP-63 (Accountability Assignment Receipt), GP-NP-64 (Compliance Lifecycle Chain),
GP-NP-67 (Incident Closure Receipt), and GP-NP-73 (Audit Trail Receipt). Claims the specific
freshness-sealing and reevaluation-trigger mechanism applicable across all compliance receipt
types described herein.

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to compliance audit systems for artificial
intelligence deployments, specifically cryptographic sealing of expiry and reevaluation
conditions into existing compliance evidence receipts.

**Problem.** AI compliance receipts — human oversight records, accountability assignments,
audit trail snapshots, incident closures — are issued at a point in time. Regulatory
frameworks including EU AI Act recertification obligations and NIST AI RMF monitoring
requirements impose periodic reevaluation requirements. A receipt issued two years ago may
no longer accurately reflect the current state of an AI system. Current practice presents
receipts to auditors without any tamper-evident expiry declaration: a verifier cannot
determine whether a displayed receipt is current or stale, whether the producing system ever
committed to a reevaluation date, or whether a reevaluation-triggering event has occurred
since issuance. No prior system provides a cryptographic mechanism binding an expiry epoch
and a reevaluation trigger condition to an existing compliance receipt.

### Brief Summary of the Invention
An Evidence Freshness Receipt (EFR) system wraps any existing compliance receipt with a
freshness binding: an HMAC tag sealing the target receipt type, the target receipt
identifier, the target receipt's own tag, a valid-until epoch, a reevaluation trigger
condition, the issuance timestamp, and the preceding EFR chain tag. The sealed tag proves
"this compliance evidence was certified fresh on issuedAt and is declared valid until
validUntil." A verifier answers the staleness question by checking the clock against
validUntil — without accessing the original system. The reevaluation trigger condition seals
the conditions under which a new review is required independent of the calendar expiry.

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a wrapping diagram: existing compliance receipt (e.g., HOR-m) → EFR builder
receives targetReceiptType, targetReceiptId, targetReceiptTag, validUntil,
reevaluationTrigger → computes EFR-n tag → EFR receipt persisted to EFR chain.

**FIG. 2** is a verification flow: auditor queries EFR-n → checks issuedAt, validUntil vs.
current time → fresh (current time ≤ validUntil) or stale (current time > validUntil) →
checks reevaluationTrigger condition has not fired → certifies current or flags for review.

### Detailed Description of the Invention

**EFR tag construction.** Given key K:

    EFR-n = HMAC(K, targetReceiptType ∥ targetReceiptId ∥ targetReceiptTag
                     ∥ validUntil ∥ reevaluationTrigger ∥ issuedAt ∥ prevEfrTag)

where `targetReceiptType` identifies the class of receipt being wrapped (e.g., "HOR", "AAR",
"CLC", "ICR", "AUR"); `targetReceiptId` is the unique identifier of the specific receipt
being wrapped; `targetReceiptTag` is the HMAC tag of the wrapped receipt, binding the freshness
assertion to the exact receipt content; `validUntil` is an ISO 8601 epoch declaring the
calendar expiry of the freshness assertion; `reevaluationTrigger` is a hash or enumeration of
the condition(s) that require reevaluation independent of the calendar (e.g., "model version
change", "regulatory update", "incident-of-type:critical"); `issuedAt` is the EFR issuance
timestamp; and `prevEfrTag` chains to the preceding EFR receipt.

**Target receipt binding.** By sealing `targetReceiptTag` into the EFR, any modification of
the target receipt after the EFR was issued changes the target receipt's tag, causing a
mismatch between the sealed `targetReceiptTag` and the current target receipt tag. An auditor
verifying both the EFR and the target receipt independently detects this mismatch.

**Freshness check (pure computation).** A verifier computes: if current time > validUntil,
the receipt is stale and a new EFR is required. The check requires no access to the
producing system — the sealed validUntil provides a self-contained freshness declaration.

**Reevaluation trigger.** The `reevaluationTrigger` field seals a commitment to the
conditions requiring reevaluation. An auditing system can evaluate whether any sealed trigger
condition has fired (e.g., a model version change has occurred) and flag the wrapped receipt
for reevaluation regardless of the calendar expiry.

**Cross-receipt applicability.** The EFR mechanism is applicable to any CRTA-chained
compliance receipt type. A single EFR chain can wrap receipts of heterogeneous types,
distinguished by the `targetReceiptType` field.

**Best mode.** EFR issued at the same time as the underlying compliance receipt, with
`validUntil` set by organizational policy (e.g., 90 days for HOR, 1 year for AAR).
EFR chain externally anchored via AHAC (GP-NP-45).

**Scope limit.** EFR proves that a freshness declaration was sealed at issuedAt. It does not
independently verify that the underlying receipt's content is still accurate at verification
time; it proves only that the issuer committed to the stated expiry and trigger conditions.

### Claims

**Claim 1.** A computer-implemented system for cryptographically sealing expiry and
reevaluation conditions into compliance evidence receipts, comprising: a receipt construction
module configured to compute a message authentication code tag over a concatenation comprising
a target receipt type identifier, a target receipt identifier, a target receipt tag, a
valid-until epoch, a reevaluation trigger condition, an issuance timestamp, and a preceding
chain tag; and a store configured to persist each freshness receipt, such that a verifier can
determine receipt staleness by comparing the current time to the sealed valid-until epoch
without accessing the producing system.

**Claim 2.** The system of claim 1, wherein the target receipt tag is the message
authentication code tag of the specific compliance receipt being wrapped, such that
post-issuance modification of the wrapped receipt causes a mismatch between the sealed target
receipt tag and the current target receipt tag.

**Claim 3.** The system of claim 1, wherein the reevaluation trigger condition is a sealed
field identifying one or more events whose occurrence requires reevaluation of the wrapped
receipt independent of the calendar expiry epoch.

**Claim 4.** The system of claim 1, wherein the target receipt type identifier enables a
single freshness receipt chain to wrap compliance receipts of multiple heterogeneous types,
distinguished by the target receipt type field.

**Claim 5.** A method for producing a tamper-evident freshness declaration for a compliance
evidence receipt, comprising: receiving a target receipt identifier, the target receipt's
message authentication code tag, a valid-until epoch, and a reevaluation trigger condition;
computing a message authentication code over those fields together with an issuance
timestamp and a preceding chain tag; and persisting the tag and fields as an append-only
receipt, enabling a verifier to classify the wrapped receipt as fresh or stale by comparing
the current time to the sealed valid-until epoch.

### Abstract of the Disclosure
An Evidence Freshness Receipt (EFR) system cryptographically seals expiry and reevaluation
conditions into any existing compliance evidence receipt. An HMAC tag binds the target
receipt's identifier and tag, a valid-until epoch, a reevaluation trigger condition, and a
chain-linking predecessor tag. A verifier determines staleness by comparing the current time
to the sealed epoch — without system access. Post-issuance modification of the wrapped
receipt causes a tag mismatch detectable by the verifier. The system addresses the stale-
receipt problem that arises when compliance records issued at one point in time are presented
to auditors much later without any declared expiry.

---

## PART B — DRAWINGS
**FIG. 1** (Sheet 1): EFR wrapping diagram (target receipt → EFR construction).
**FIG. 2** (Sheet 2): Freshness verification flow (fresh / stale / trigger-fired paths).
Total: 2 sheets. Suggested publication figure: FIG. 2.

---

## PART C — ADS DATA
- **Title:** CRYPTOGRAPHIC RECEIPT SYSTEM FOR SEALING EXPIRY AND REEVALUATION CONDITIONS INTO COMPLIANCE EVIDENCE RECEIPTS
- **Docket:** GP-NP-68 · **Inventor:** James Michael Collins · **Entity:** Micro entity
- **Domestic benefit:** Not applicable
- **Drawing sheets:** 2 · **Suggested figure:** FIG. 2

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD *(prosecution support — do not file)*
- **§101:** Practical application — produces a specific self-contained freshness data
  structure that enables offline staleness determination; not abstract.
- **§103:** No prior art known sealing both a validUntil epoch and a reevaluation trigger
  into an HMAC tag chained to a target receipt's own tag. Certificate expiry exists in TLS
  but lacks the reevaluation-trigger field and the target-receipt-tag binding.
- **KSR:** The combination of target-receipt-tag binding + calendar expiry + trigger
  condition + EFR chain construction produces a non-obvious offline-verifiable freshness
  proof not predictable from TLS certificate practice and HMAC alone.

---

## PART E — IDS REFERENCES
- EU Regulation 2024/1689 (EU AI Act) Art. 9 (risk management system, periodic review) — NPL
- NIST AI RMF 1.0 MEASURE 2.7 (AI system performance monitoring) — NPL
- ISO/IEC 42001:2023 §9.1 (monitoring and measurement) — NPL
- RFC 5280 (X.509 certificate validity period) — NPL (distinguished prior art)
- GP prior disclosures: GP-NP-01, GP-NP-28, GP-NP-61, GP-NP-63, GP-NP-64 — NPL
