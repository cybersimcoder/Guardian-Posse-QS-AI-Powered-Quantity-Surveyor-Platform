# Non-Provisional Utility Application Packet — #73 Cryptographically Chained Audit Trail Receipt for Tamper-Evident AI Event Logs

> Source: `inventions/73-aur-audit-trail-receipt.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings drafted — `73-aur-audit-trail-receipt-drawings.pdf` (2 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
CRYPTOGRAPHIC RECEIPT CHAIN SYSTEM FOR TAMPER-EVIDENT AI AUDIT LOG EVENTS DETECTABLE WITHOUT ACCESS TO THE LOG STORE

### Cross-Reference to Related Applications
This application relates to co-pending application GP-NP-01 (CRTA chain binding) and
GP-NP-45 (Audit Head-Anchor Checkpoint). Claims the specific audit event receipt
construction and deletion-detection property described herein.

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to audit logging systems for artificial intelligence
deployments, specifically cryptographic chaining of individual audit events into a tamper-
evident receipt sequence in which deletion, reorder, or modification of any event is
detectable by recomputation.

**Problem.** AI governance frameworks including EU AI Act Article 17 and NIST AI RMF GOVERN
5.2 require that organizations maintain audit records of AI system operations. Current audit
log implementations store events in databases or log files. These records are susceptible to
silent deletion, modification, and reordering — common attack vectors in incident cover-up
scenarios. An auditor examining a retrieved audit log cannot determine whether it reflects
the complete original log or a subset from which inconvenient records have been removed.
Hash-chaining of log records exists in general computer science but has not been applied
specifically to AI governance audit event types with the combination of event-type binding,
actor binding, and outcome binding described herein.

### Brief Summary of the Invention
An Audit Trail Receipt (AUR) system binds each AI audit event into a hash-chained HMAC
receipt. Each receipt seals the event type, the actor performing the action, the resource
identifier, a hash of the action summary, the outcome, the issuance timestamp, and the
preceding AUR tag. Because each tag chains to the preceding tag, any deletion, modification,
or reordering of a sealed event causes the chain to diverge from the expected sequence,
detectable by recomputation without access to the original log store.

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a data-flow diagram: AI system produces audit event (eventType, actor,
resourceId, actionSummary, outcome) → AUR builder computes AUR-n tag → receipt appended to
AUR chain store.

**FIG. 2** is a deletion-detection diagram: AUR chain with records 1–5; record 3 deleted;
recomputation of AUR-4 using prevAurTag=AUR-2 produces a different tag than stored AUR-4;
divergence at record 4 detected.

### Detailed Description of the Invention

**AUR tag construction.** Given key K:

    AUR-n = HMAC(K, eventType ∥ actor ∥ resourceId ∥ actionSummaryHash
                     ∥ outcome ∥ issuedAt ∥ prevAurTag)

where `eventType` is a string identifying the class of AI system action (e.g.,
"model-inference", "policy-change", "user-data-access", "override-decision");
`actor` is the identifier of the system or person performing the action; `resourceId`
identifies the AI system resource or data subject involved; `actionSummaryHash` is the
SHA-256 hash of a structured action summary stored separately; `outcome` is the result of
the action (e.g., "completed", "blocked", "escalated"); `issuedAt` is the event timestamp;
and `prevAurTag` chains to the preceding receipt.

**Deletion detection.** Deleting AUR record k from the chain causes AUR-(k+1)'s prevAurTag
(which references AUR-k) to no longer match the tag of the record now occupying position k.
An auditor recomputing AUR-(k+1) from stored fields but providing the tag of the record
now at position k–1 as prevAurTag will compute a different tag than stored, detecting the
deletion.

**Reorder detection.** Swapping AUR records j and k (j < k) causes the prevAurTag field of
the record moved to position j+1 to reference AUR-(j), but the tag of the swapped record
was computed with a different prevAurTag. The divergence is detected at the first
reordered position.

**Action summary binding.** The `actionSummaryHash` seals the content of the structured
action record. Modifying the action summary after receipt issuance changes its hash and
causes AUR divergence.

**Best mode.** AUR chain externally anchored via AHAC (GP-NP-45) on a periodic schedule.
Events appended synchronously at action time. Key in environment variable.

**Scope limit.** AUR proves that an event record with the stated fields was sealed at the
stated time, forming a chain. It does not independently verify the accuracy of the event's
content — it proves the content has not changed since sealing.

### Claims

**Claim 1.** A computer-implemented system for tamper-evident recording of AI system audit
events, comprising: a receipt construction module configured to compute, for each audit event,
a message authentication code tag over a concatenation comprising an event type, an actor
identifier, a resource identifier, a hash of an action summary, an outcome, an issuance
timestamp, and a preceding receipt tag; and a chain store configured to persist each receipt
such that deletion, modification, or reordering of any receipt causes the computed tag of a
subsequent receipt to diverge from its stored tag.

**Claim 2.** The system of claim 1, wherein deletion of a receipt at position k is detected
by recomputing the tag of the receipt at position k+1 using the tag of the receipt at
position k–1 as the preceding tag and observing that the recomputed tag differs from the
stored tag of the receipt at position k+1.

**Claim 3.** The system of claim 1, wherein the action summary hash comprises a
cryptographic hash of a structured action record stored separately, such that modification
of the action record after receipt issuance causes the recomputed hash to differ from the
sealed hash.

**Claim 4.** The system of claim 1, wherein the event type field is one of a defined
enumeration of AI system action classifications, enabling automated auditing tools to filter
and analyze the chain by action class.

**Claim 5.** A method for detecting deletion of a record from a cryptographically chained
AI audit log, comprising: for each receipt in the chain, recomputing a message authentication
code tag from stored field values and a preceding tag; comparing the recomputed tag to the
stored tag; and classifying a position as tampered when the recomputed tag differs from the
stored tag, indicating that either the record at that position was modified or a preceding
record was deleted.

**Claim 6.** The system of claim 1, further comprising an external anchor module that
periodically records the chain's current record count and head tag to a storage medium
separate from the chain store, enabling detection of tail truncation of the audit chain.

### Abstract of the Disclosure
An Audit Trail Receipt (AUR) system produces a tamper-evident, hash-chained record of AI
system audit events. Each event — type, actor, resource, action summary hash, and outcome —
is bound into an HMAC tag chaining to the preceding receipt. Deletion, modification, or
reordering of any receipt causes subsequent tags to diverge, detectable by recomputation
without access to the original log store. The system addresses AI governance requirements for
audit records that are verifiable for integrity and completeness independent of the
trustworthiness of the underlying storage medium.

---

## PART B — DRAWINGS
**FIG. 1** (Sheet 1): AUR construction and chain append data-flow.
**FIG. 2** (Sheet 2): Deletion-detection diagram (record 3 removed, divergence at record 4).
Total: 2 sheets. Suggested publication figure: FIG. 2.

---

## PART C — ADS DATA
- **Title:** CRYPTOGRAPHIC RECEIPT CHAIN SYSTEM FOR TAMPER-EVIDENT AI AUDIT LOG EVENTS DETECTABLE WITHOUT ACCESS TO THE LOG STORE
- **Docket:** GP-NP-73 · **Inventor:** James Michael Collins · **Entity:** Micro entity
- **Domestic benefit:** Not applicable
- **Drawing sheets:** 2 · **Suggested figure:** FIG. 2

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD *(prosecution support — do not file)*
- **§101:** Practical application — produces a specific chained receipt structure enabling
  audit event deletion detection without log-store access; not abstract idea alone.
- **§103:** Hash-chained logs exist (certificate transparency, blockchain). This application's
  novel contribution is the specific AI governance event-type vocabulary + actor + resource +
  actionSummaryHash + outcome combination with deletion-detection claims and the
  AHAC external anchor integration for tail truncation.
- **KSR:** The combination of AI-governance-specific event type enumeration + actionSummaryHash
  + deletion detection by tag recomputation + external anchor integration is a non-obvious
  combination not predictable from general hash-chain log literature.

---

## PART E — IDS REFERENCES
- EU Regulation 2024/1689 (EU AI Act) Art. 17 (record keeping) — NPL
- NIST AI RMF 1.0 GOVERN 5.2 — NPL
- RFC 6962 (Certificate Transparency) — NPL (distinguished prior art)
- Nakamoto, S. (Bitcoin whitepaper, 2008) — NPL (general hash chain, distinguished)
- GP prior disclosures: GP-NP-01, GP-NP-45 — NPL
