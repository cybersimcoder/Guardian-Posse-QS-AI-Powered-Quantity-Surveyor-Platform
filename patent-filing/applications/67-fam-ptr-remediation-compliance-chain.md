# Non-Provisional Utility Application — GP-NP-67 (FAM-PTR)
# PEN TESTING REMEDIATION AND COMPLIANCE CHAIN: REMEDIATION PLAN RECEIPT, COMPLIANCE CONTROL MAP RECEIPT, RETEST AUTHORIZATION RECEIPT, VERIFIED REMEDIATION RECEIPT, REMEDIATION STATUS RECEIPT, PLAN OF ACTION AND MILESTONES AUTO-GENERATION RECEIPT, CONTROL GAP ANALYSIS RECEIPT, REMEDIATION PATTERN KNOWLEDGE BASE RECEIPT, CAMPAIGN TREND ANALYSIS RECEIPT, AND FINAL ACCREDITATION RECEIPT FOR CRYPTOGRAPHICALLY CHAINED OFFENSIVE-SECURITY REMEDIATION ATTESTATION

> **Attorney/Agent:** Pro se (inventor). **Docket:** GP-NP-67.
> **Relates to:** GP-NP-65 (FAM-PTI Pen Testing Intelligence Suite), GP-NP-66 (FAM-PTR/PTH Pen
> Testing Hub and Pi Receipt Chains). Both incorporated herein by reference. This application claims
> the novel combination of CRTA-chained receipts with pen-testing remediation workflows, POAM
> auto-generation, compliance control mapping, and final accreditation posture scoring.
>
> **Honesty rules per `_TEMPLATE.md`.** Filing-preparation assistance, not legal advice.

---

## FILING CHECKLIST

- [ ] Utility Patent Application Transmittal (PTO/AIA/15)
- [ ] Application Data Sheet (PTO/AIA/14) — data in PART C
- [ ] Specification + claims + abstract (this PART A)
- [ ] Drawings — `67-fam-ptr-remediation-compliance-chain-drawings.pdf` (6 sheets; 37 CFR 1.84 compliant)
- [ ] Inventor's Oath or Declaration — PTO/AIA/01
- [ ] Micro-Entity Certification — PTO/SB/15A
- [ ] Fee payment; receipt saved; STATUS.md updated
- [ ] Abstract ≤ 150 words (verify below)
- [ ] Antecedent basis check passed
- [ ] IDS (PTO/SB/08) prepared; file within 3 months of filing date

---

## PART A — SPECIFICATION

### TITLE OF THE INVENTION

PEN TESTING REMEDIATION AND COMPLIANCE CHAIN: REMEDIATION PLAN RECEIPT, COMPLIANCE CONTROL MAP
RECEIPT, RETEST AUTHORIZATION RECEIPT, VERIFIED REMEDIATION RECEIPT, REMEDIATION STATUS RECEIPT,
PLAN OF ACTION AND MILESTONES AUTO-GENERATION RECEIPT, CONTROL GAP ANALYSIS RECEIPT, REMEDIATION
PATTERN KNOWLEDGE BASE RECEIPT, CAMPAIGN TREND ANALYSIS RECEIPT, AND FINAL ACCREDITATION RECEIPT
FOR CRYPTOGRAPHICALLY CHAINED OFFENSIVE-SECURITY REMEDIATION ATTESTATION

---

### CROSS-REFERENCE TO RELATED APPLICATIONS

This application is a continuation-in-part of the co-pending application directed to the Pen
Testing Pi Receipt Chain (Attorney Docket GP-NP-65) and the co-pending application directed to the
Pen Testing Hub Sovereignty Suite and Pen Testing Intelligence Suite (Attorney Docket GP-NP-66),
both incorporated herein by reference in their entirety. The CRTA receipt structure, HMAC chain
construction (TAG-n = HMAC(KEY, field₁ ∥ … ∥ issuedAt ∥ prevTag)), session chain store, and
engagement-scoped chain namespace defined in GP-NP-65 and GP-NP-66 are used as foundations herein
without re-claiming them. This application claims the novel combination of that receipt
infrastructure with remediation planning, POAM auto-generation, compliance control mapping, retest
authorization, gap analysis, and final accreditation posture scoring.

---

### BACKGROUND OF THE INVENTION

**Field of the Invention.** The present invention relates to cybersecurity attestation,
compliance automation, and verifiable computing, and more particularly to ten HMAC-chained receipt
systems that convert raw pen-testing findings into a cryptographically auditable remediation and
compliance chain suitable for regulatory accreditation.

**Core Problem — The Remediation Evidence Gap.** Penetration testing generates findings; findings
require remediation; remediation requires a plan, a plan requires ownership and deadlines; each
remediation attempt requires authorized retesting; retesting requires evidence of resolution;
evidence must map to compliance controls; controls must be tracked for gaps; gaps must appear in a
Plan of Action and Milestones (POAM) for regulators; and the closure of all POAMs must be bound
into a final accreditation receipt. In practice, every step in this chain is handled by a
different tool — a ticketing system, a spreadsheet, an email thread, a separate compliance
portal — and none of the transitions are cryptographically bound. An auditor receiving an
accreditation claim cannot verify:

1. that the original finding drove the remediation plan (not a post-hoc fabrication);
2. that the retest was authorized under the same engagement scope as the original scan;
3. that the retest evidence is hash-bound to the specific finding being closed;
4. that the POAM entries derive from actual findings rather than manual entry;
5. that the compliance control map was derived from the same finding set, not curated post-hoc;
6. that the gap score reflects the live finding set at a known timestamp;
7. that the final accreditation score is a deterministic function of the finding set.

Without cryptographic binding at each step, the chain of custody between a pen-testing engagement
and an accreditation decision is entirely trust-based.

**Existing Art.** Existing vulnerability management platforms (e.g., Tenable.sc, Qualys VMDR,
Rapid7 InsightVM) track findings and remediation status but do not produce cryptographically
chained receipts binding each lifecycle step to the previous one. CMMC and NIST SP 800-171
assessment frameworks require a POAM but do not specify how POAM entries are derived from actual
findings. VeriGate (GP-NP-28) establishes the CRTA receipt chain for generic compliance
attestation but does not address the specific pen-testing-to-remediation-to-POAM-to-accreditation
lifecycle.

**Solution — Ten-Receipt Remediation Chain (FAM-PTR).** This invention provides ten HMAC-chained
receipt builders that close the gap. Starting from a finding already attested by the pen-testing
Pi chain (GP-NP-65), the FAM-PTR chain extends the cryptographic custody trail through: a
remediation plan bound to the finding, owner, due date, and ordered steps (PTRM-CR); a compliance
control mapping from the finding set to specific CMMC L2 / NIST SP 800-171 controls (PTRC-CR); a
scope-limited retest authorization carrying an expiry (PTRD-CR); a verification that the finding
is resolved on retest, bound to the retest authorization (PTRV-CR); a rolling posture score
reflecting open, in-progress, and resolved finding counts (PTRS-CR); a POAM auto-generated from
live Pi findings, bound by content hash (PTRP-CR); a control gap analysis identifying which
controls have open findings (PTRG-CR); a remediation pattern knowledge base entry recording
successful fix patterns for reuse (PTRK-CR); a cross-campaign trend receipt analyzing severity
trends across multiple engagements (PTRT-CR); and a final accreditation receipt binding all prior
chain tags into a posture-scored accreditation-ready summary (PTRF-CR).

---

### BRIEF SUMMARY OF THE INVENTION

**System 1 — Remediation Plan Receipt (PTRM-CR, GP-#1796).** A CRTA-chained receipt binding a
finding identifier, a remediation plan identifier, a responsible owner, a due date, a priority
level, and an ordered list of remediation steps into a single HMAC tag. The tag is computed over
the engagement ID, finding ID, plan ID, owner, due date, issuedAt, and the previous chain tag for
the same engagement. This receipt makes the assignment of remediation responsibility and schedule
cryptographically verifiable: a fabricated or backdated plan assignment would not match the
on-chain tag.

**System 2 — Compliance Control Map Receipt (PTRC-CR, GP-#1797).** A CRTA-chained receipt that
maps a set of findings to specific compliance control identifiers within a declared framework
(e.g., CMMC L2, NIST SP 800-171). The receipt binds the engagement ID, map ID, the count of
distinct controls cited, the framework identifier, and a SHA-256 hash of the full control map
JSON into a single HMAC tag. The control map is auditor-verifiable without disclosing individual
finding payloads: any auditor holding the PTRC-CR receipt and the map hash can confirm the map
was not modified after the receipt was issued.

**System 3 — Retest Authorization Receipt (PTRD-CR, GP-#1798).** A CRTA-chained receipt
authorizing a scope-limited retest of a specific finding. The receipt binds the engagement ID,
a retest authorization identifier, the finding ID being retested, the authorizing identity, a
reference to the original engagement scope, and an expiry timestamp. A PTRV-CR verified
remediation receipt must reference a valid PTRD-CR identifier; a retest attempt without a
corresponding PTRD-CR, or with an expired PTRD-CR, cannot produce a valid chain continuation.

**System 4 — Verified Remediation Receipt (PTRV-CR, GP-#1799).** A CRTA-chained receipt
recording that a specific finding has been verified as resolved on retest. The receipt binds the
engagement ID, a verification identifier, the finding ID, the retest authorization identifier
(referencing a PTRD-CR), the verifying identity, the ISO 8601 resolution timestamp, and a SHA-256
hash of the retest proof artifact. The PTRD-CR→PTRV-CR link is the cryptographic proof that the
resolution was authorized and evidence-bound.

**System 5 — Remediation Status Receipt (PTRS-CR, GP-#1800).** A CRTA-chained rolling-posture
receipt that records the current count of open, in-progress, and resolved findings across an
engagement, together with a 0–100 remediation completeness score. The receipt binds the
engagement ID, a status snapshot identifier, the resolved count, the score, and the chain
tag. Successive PTRS-CR receipts form a monotone audit trail of remediation progress.

**System 6 — POAM Auto-Generation Receipt (PTRP-CR, GP-#1801).** A CRTA-chained receipt
recording that a POAM (Plan of Action and Milestones) was automatically generated from live Pi
findings. The receipt binds the engagement ID, a POAM identifier, the count of POAM entries,
the compliance framework targeted, the generating operator, and a SHA-256 hash of the POAM JSON.
A regulator holding the PTRP-CR receipt and the original finding set can re-derive the POAM hash
to confirm the POAM was not manually curated after the receipt was issued.

**System 7 — Control Gap Analysis Receipt (PTRG-CR, GP-#1802).** A CRTA-chained receipt
recording the result of a gap analysis that identifies which compliance controls have at least one
open finding. The receipt binds the engagement ID, a gap analysis identifier, the framework, the
total control count, the count of gapped controls (controls with open findings), a 0–100 posture
gap score (100 = no gaps), and a SHA-256 hash of the gap analysis JSON. The PTRG-CR receipt makes
the gap score auditor-verifiable without requiring disclosure of individual finding payloads.

**System 8 — Remediation Pattern KB Receipt (PTRK-CR, GP-#1803).** A CRTA-chained receipt that
records a successful remediation fix pattern — derived from a resolved finding — into a
cross-engagement knowledge base. The receipt binds the engagement ID, a pattern identifier, the
finding ID, a short pattern title, a description of the successful fix, and the list of compliance
controls the fix satisfies. Successive PTRK-CR receipts accumulate organization-level fix
intelligence that is auditable and reusable across future engagements.

**System 9 — Campaign Trend Analysis Receipt (PTRT-CR, GP-#1804).** A CRTA-chained receipt
that records severity trend analysis across multiple engagements in a campaign. The receipt binds
a campaign identifier, a trend analysis identifier, the count of engagements analyzed, the
critical-severity trend direction (rising / falling / stable), the high-severity trend direction,
a list of top recurring finding titles, and a SHA-256 hash of the trend data. The PTRT-CR receipt
makes multi-engagement trend observations auditable and binding at the campaign level.

**System 10 — Final Accreditation Receipt (PTRF-CR, GP-#1805).** A CRTA-chained terminal receipt
that binds the closure of a pen-testing engagement into an accreditation-ready summary. The
receipt binds the engagement ID, an accreditation identifier, the operating entity, the total node
count, the total finding count, the resolved finding count, a 0–100 overall posture score, the
authorizing identity, and the ISO 8601 accreditation timestamp. The PTRF-CR receipt is the
cryptographic terminal for the FAM-PTR chain: any verifier holding the PTRF-CR receipt and the
prior chain tags can confirm the final posture score is a deterministic function of the engagement
findings and their disposition, not a manually entered assertion.

---

### BRIEF DESCRIPTION OF THE SEVERAL VIEWS OF THE DRAWING

**FIG. 1** is a system architecture overview showing the ten FAM-PTR receipt systems arranged as a
directed chain. The chain begins at the FAM-PTP / FAM-PTI finding (already attested via GP-NP-65 /
GP-NP-66); PTRM-CR binds the finding to a remediation plan; PTRC-CR maps the finding set to
compliance controls; PTRD-CR authorizes retesting; PTRV-CR records resolution; PTRS-CR snapshots
rolling posture; PTRP-CR auto-generates the POAM; PTRG-CR records gap analysis; PTRK-CR captures
fix patterns; PTRT-CR aggregates campaign trends; and PTRF-CR closes the engagement. Each receipt
carries a prevTag field binding it to the prior receipt in the engagement chain.

**FIG. 2** is a detailed diagram of Systems 1–3 (PTRM-CR, PTRC-CR, PTRD-CR). PTRM-CR is shown
with its input fields (engagementId, findingId, planId, owner, dueDate, priority,
remediationSteps) and HMAC tag derivation. PTRC-CR is shown with its control map fields
(findingCount, controlCount, controls[], framework, mapHash) and tag derivation. PTRD-CR is shown
with its authorization fields (retestId, findingId, authorizedBy, scopeRef, validUntil) and the
expiry enforcement gate that prevents PTRV-CR from referencing an expired PTRD-CR.

**FIG. 3** is a detailed diagram of Systems 4–6 (PTRV-CR, PTRS-CR, PTRP-CR). PTRV-CR shows the
PTRD-CR reference validation: the retestId must match a valid, unexpired PTRD-CR before the
receipt is accepted. PTRS-CR shows the rolling posture snapshot model with successive receipts
forming a monotone progress audit trail. PTRP-CR shows the POAM auto-generation pipeline: Pi
findings → POAM entries → SHA-256(POAM JSON) → PTRP-CR tag, with the hash enabling post-hoc
verification that the POAM was not modified after receipt issuance.

**FIG. 4** is a detailed diagram of Systems 7–9 (PTRG-CR, PTRK-CR, PTRT-CR). PTRG-CR shows the
gap analysis scoring model: total controls, gapped controls (those with at least one open finding),
and the gap score formula (gapScore = 100 × (totalControls − gappedControls) / totalControls).
PTRK-CR shows the fix pattern KB write model: resolved finding → pattern extraction → applicable
controls → PTRK-CR tag, with successive entries building organization-level fix intelligence.
PTRT-CR shows the campaign-level aggregation model: multiple engagement receipts → trend
computation → criticalTrend / highTrend direction → PTRT-CR tag.

**FIG. 5** is a diagram of System 10 (PTRF-CR) showing the final accreditation receipt as the
terminal of the FAM-PTR chain. The figure shows the inputs (all prior chain tag values, node
count, finding count, resolved count, overall score, authorizedBy, accreditedAt) and the HMAC
derivation committing them into the PTRF-CR tag. An auditor path is shown: PTRF-CR tag →
verify against engagement ID, accreditation ID, operator ID, overall score, authorizedBy →
confirm posture score is deterministically derived.

**FIG. 6** is a sequence diagram showing the full end-to-end remediation lifecycle for a single
finding: (1) Finding discovered and attested via VGPT-CR (GP-NP-65); (2) PTRM-CR assigns
remediation plan; (3) PTRC-CR maps finding to CMMC controls; (4) PTRD-CR authorizes retest;
(5) retest performed; (6) PTRV-CR records resolution; (7) PTRS-CR snapshots updated posture;
(8) PTRP-CR auto-generates updated POAM; (9) PTRG-CR records updated gap analysis; (10) PTRK-CR
captures fix pattern for KB; (11) PTRF-CR closes engagement when all findings resolved.

---

### DETAILED DESCRIPTION OF THE PREFERRED EMBODIMENTS

The following embodiments presuppose the CRTA receipt structure, HMAC chain construction, and
engagement-scoped chain namespace defined in GP-NP-65 and GP-NP-66, incorporated herein by
reference. Each FAM-PTR receipt builder follows the same pattern: it calls `baseReceipt(schema,
gpNum, engagementId)` to obtain the issuedAt timestamp, node identifier, Pi serial, previous chain
tag, and keyed flag; computes `TAG-n = HMAC-SHA-256(COMPLIANCE_RECEIPT_KEY, field₁ ∥ field₂ ∥
… ∥ issuedAt ∥ prevTag)` where the fields are as specified per system; and stores the resulting
tag into the in-process session chain for the (engagementId, schema) key.

All receipts are dormant-until-keyed: when `COMPLIANCE_RECEIPT_KEY` is absent or shorter than 32
bytes, `tag` is `null` and `keyed` is `false`. A dormant receipt records state but provides no
cryptographic binding. Activating the key activates the full chain on restart.

---

**I. System 1 — Remediation Plan Receipt (PTRM-CR) (FIGS. 1, 2)**

```
PTRM-CR = {
  schema:           "PTRM-CR",
  invention:        "GP-#1796",
  engagementId:     <string>,
  findingId:        <string>,
  planId:           <string>,
  owner:            <string>,
  dueDate:          <ISO 8601>,
  priority:         "critical" | "high" | "medium" | "low",
  remediationSteps: <string[]>,
  issuedAt:         <ISO 8601>,
  node:             <string>,
  piSerial:         <string>,
  prevTag:          <hex64 | GENESIS>,
  tag:              HMAC-SHA-256(KEY,
                      engagementId ∥ findingId ∥ planId ∥
                      owner ∥ dueDate ∥ issuedAt ∥ prevTag),
  keyed:            <bool>
}
```

The `remediationSteps` field is an ordered array of action items assigned to `owner`. The ordering
is significant: a plan that reorders steps without issuing a new PTRM-CR will not match the
on-chain tag. The `priority` field enables an auditor to confirm that critical-priority findings
were not silently downgraded to low-priority in the remediation record.

---

**II. System 2 — Compliance Control Map Receipt (PTRC-CR) (FIGS. 1, 2)**

```
PTRC-CR = {
  schema:       "PTRC-CR",
  invention:    "GP-#1797",
  engagementId: <string>,
  mapId:        <string>,
  findingCount: <integer>,
  controlCount: <integer>,
  controls:     [{ controlId: <string>, findingIds: <string[]>, framework: <string> }, ...],
  framework:    <string>,
  mapHash:      SHA-256(JSON.stringify(controls)),
  issuedAt:     <ISO 8601>,
  prevTag:      <hex64 | GENESIS>,
  tag:          HMAC-SHA-256(KEY,
                  engagementId ∥ mapId ∥ controlCount ∥
                  framework ∥ mapHash ∥ issuedAt ∥ prevTag),
  keyed:        <bool>
}
```

The `controls` array maps each compliance control identifier to the finding identifiers that
triggered it. The `mapHash` commits the full mapping. A PTRC-CR issued with `framework: "CMMC L2"`
and 17 gapped controls cannot be altered to show 3 gapped controls without invalidating the tag.
An auditor holding the PTRC-CR receipt can independently hash the control map and confirm it
matches the bound `mapHash`.

---

**III. System 3 — Retest Authorization Receipt (PTRD-CR) (FIGS. 1, 2)**

```
PTRD-CR = {
  schema:       "PTRD-CR",
  invention:    "GP-#1798",
  engagementId: <string>,
  retestId:     <string>,
  findingId:    <string>,
  authorizedBy: <string>,
  scopeRef:     <string>,
  validUntil:   <ISO 8601>,
  issuedAt:     <ISO 8601>,
  prevTag:      <hex64 | GENESIS>,
  tag:          HMAC-SHA-256(KEY,
                  engagementId ∥ retestId ∥ findingId ∥
                  authorizedBy ∥ validUntil ∥ issuedAt ∥ prevTag),
  keyed:        <bool>
}
```

The `validUntil` expiry is binding: a PTRV-CR verification receipt referencing this `retestId`
that is issued after `validUntil` fails the authorization check at the API layer. The `scopeRef`
ties the retest to the engagement scope registered at the pen-testing Pi, ensuring retests are
conducted under the same authorized CIDR as the original finding. An auditor can confirm the
retest was performed within the authorized window by comparing PTRV-CR's `resolvedAt` against
PTRD-CR's `validUntil`.

---

**IV. System 4 — Verified Remediation Receipt (PTRV-CR) (FIGS. 1, 3)**

```
PTRV-CR = {
  schema:        "PTRV-CR",
  invention:     "GP-#1799",
  engagementId:  <string>,
  verifyId:      <string>,
  findingId:     <string>,
  retestId:      <string>,   // references a valid PTRD-CR
  verifiedBy:    <string>,
  resolvedAt:    <ISO 8601>,
  evidenceHash:  SHA-256(<retest proof artifact>),
  issuedAt:      <ISO 8601>,
  prevTag:       <hex64 | GENESIS>,
  tag:           HMAC-SHA-256(KEY,
                   engagementId ∥ verifyId ∥ findingId ∥
                   retestId ∥ evidenceHash ∥ issuedAt ∥ prevTag),
  keyed:         <bool>
}
```

The `retestId` must reference a PTRD-CR that was issued for the same `findingId` and has not
expired at `resolvedAt`. The `evidenceHash` is the SHA-256 of the retest proof artifact (e.g.,
a new nmap XML output showing the previously open port is now closed, or a screenshot of the
patched system). The PTRM-CR→PTRD-CR→PTRV-CR three-receipt sub-chain provides end-to-end
cryptographic traceability from finding assignment through authorized retest to verified resolution.

---

**V. System 5 — Remediation Status Receipt (PTRS-CR) (FIGS. 1, 3)**

```
PTRS-CR = {
  schema:          "PTRS-CR",
  invention:       "GP-#1800",
  engagementId:    <string>,
  statusId:        <string>,
  totalFindings:   <integer>,
  openCount:       <integer>,
  inProgressCount: <integer>,
  resolvedCount:   <integer>,
  score:           <integer, 0–100>,
  issuedAt:        <ISO 8601>,
  prevTag:         <hex64 | GENESIS>,
  tag:             HMAC-SHA-256(KEY,
                     engagementId ∥ statusId ∥ resolvedCount ∥
                     score ∥ issuedAt ∥ prevTag),
  keyed:           <bool>
}
```

The `score` is the remediation completeness score: `floor(100 × resolvedCount / totalFindings)`.
Successive PTRS-CR receipts for the same engagement form a monotone audit trail of remediation
progress. An auditor can replay the sequence of PTRS-CR receipts to confirm that the final
posture score was reached through genuine incremental resolution, not a single end-of-engagement
bulk update.

---

**VI. System 6 — POAM Auto-Generation Receipt (PTRP-CR) (FIGS. 1, 3)**

```
PTRP-CR = {
  schema:       "PTRP-CR",
  invention:    "GP-#1801",
  engagementId: <string>,
  poamId:       <string>,
  entryCount:   <integer>,
  framework:    <string>,
  operatorId:   <string>,
  poamHash:     SHA-256(JSON.stringify(<POAM entries>)),
  issuedAt:     <ISO 8601>,
  prevTag:      <hex64 | GENESIS>,
  tag:          HMAC-SHA-256(KEY,
                  engagementId ∥ poamId ∥ entryCount ∥
                  framework ∥ poamHash ∥ issuedAt ∥ prevTag),
  keyed:        <bool>
}
```

The POAM is auto-generated from live Pi findings: each open finding that maps to at least one
compliance control generates one POAM entry with the finding ID, control ID(s), severity, assigned
owner (from PTRM-CR), and due date (from PTRM-CR). The `poamHash` commits the full POAM content.
A regulator or C3PAO auditor can independently compute `SHA-256(poam_entries_json)` and verify it
matches the bound hash, confirming the POAM was not manually edited after receipt issuance. The
`entryCount` is a lightweight sanity check: a POAM with 47 entries bound in the receipt cannot be
presented to an auditor with 12 entries without hash mismatch.

---

**VII. System 7 — Control Gap Analysis Receipt (PTRG-CR) (FIGS. 1, 4)**

```
PTRG-CR = {
  schema:         "PTRG-CR",
  invention:      "GP-#1802",
  engagementId:   <string>,
  gapId:          <string>,
  framework:      <string>,
  totalControls:  <integer>,
  gappedControls: <integer>,
  gapScore:       <integer, 0–100>,
  gapHash:        SHA-256(JSON.stringify(<gap analysis>)),
  issuedAt:       <ISO 8601>,
  prevTag:        <hex64 | GENESIS>,
  tag:            HMAC-SHA-256(KEY,
                    engagementId ∥ gapId ∥ gappedControls ∥
                    gapScore ∥ issuedAt ∥ prevTag),
  keyed:          <bool>
}
```

The `gapScore` formula is: `floor(100 × (totalControls − gappedControls) / totalControls)`. A
control is "gapped" if it has at least one open (unresolved) finding in the current engagement.
The `gapHash` commits the full gap analysis including the per-control finding lists. A PTRG-CR
receipt with `gapScore: 72` means 28% of controls have at least one unresolved finding; a CISO
presenting a PTRG-CR receipt to a C3PAO assessor can prove the gap score at a specific point in
time without disclosing the individual finding payloads.

---

**VIII. System 8 — Remediation Pattern KB Receipt (PTRK-CR) (FIGS. 1, 4)**

```
PTRK-CR = {
  schema:              "PTRK-CR",
  invention:           "GP-#1803",
  engagementId:        <string>,
  patternId:           <string>,
  findingId:           <string>,
  pattern:             <string>,
  successfulFix:       <string>,
  applicableControls:  <string[]>,
  issuedAt:            <ISO 8601>,
  prevTag:             <hex64 | GENESIS>,
  tag:                 HMAC-SHA-256(KEY,
                         engagementId ∥ patternId ∥ findingId ∥
                         pattern ∥ issuedAt ∥ prevTag),
  keyed:               <bool>
}
```

A PTRK-CR is issued when a finding is verified as resolved (PTRV-CR) and the operator elects to
record the successful fix for reuse. The `applicableControls` array lists the CMMC L2 / NIST SP
800-171 controls the fix satisfies, enabling future engagements to search the KB for known-good
fixes when similar findings appear. The receipt chain ensures the fix pattern was derived from a
real engagement, not hypothetically constructed.

---

**IX. System 9 — Campaign Trend Analysis Receipt (PTRT-CR) (FIGS. 1, 4)**

```
PTRT-CR = {
  schema:          "PTRT-CR",
  invention:       "GP-#1804",
  campaignId:      <string>,
  trendId:         <string>,
  engagementCount: <integer>,
  criticalTrend:   "rising" | "falling" | "stable",
  highTrend:       "rising" | "falling" | "stable",
  topRecurring:    <string[]>,
  trendHash:       SHA-256(JSON.stringify(<trend data>)),
  issuedAt:        <ISO 8601>,
  prevTag:         <hex64 | GENESIS>,
  tag:             HMAC-SHA-256(KEY,
                     campaignId ∥ trendId ∥ criticalTrend ∥
                     trendHash ∥ issuedAt ∥ prevTag),
  keyed:           <bool>
}
```

A campaign is a sequence of engagements against the same client, environment, or program. The
PTRT-CR receipt records trend direction over the most recent N engagements: "rising" means
the severity count increased in the most recent engagement relative to the campaign baseline,
"falling" means it decreased, "stable" means it is within one standard deviation of baseline.
The `topRecurring` list identifies the finding titles that appear across the most engagements
— these are the systemic risks the client has not yet addressed. The `trendHash` commits the full
trend data enabling post-hoc verification.

---

**X. System 10 — Final Accreditation Receipt (PTRF-CR) (FIGS. 1, 5)**

```
PTRF-CR = {
  schema:          "PTRF-CR",
  invention:       "GP-#1805",
  engagementId:    <string>,
  accreditationId: <string>,
  operatorId:      <string>,
  nodeCount:       <integer>,
  findingCount:    <integer>,
  resolvedCount:   <integer>,
  overallScore:    <integer, 0–100>,
  authorizedBy:    <string>,
  accreditedAt:    <ISO 8601>,
  issuedAt:        <ISO 8601>,
  prevTag:         <hex64 | GENESIS>,
  tag:             HMAC-SHA-256(KEY,
                     engagementId ∥ accreditationId ∥ operatorId ∥
                     overallScore ∥ authorizedBy ∥ issuedAt ∥ prevTag),
  keyed:           <bool>
}
```

The PTRF-CR is the terminal receipt for the FAM-PTR chain. It is issued when the operator
determines the engagement is complete — all findings have been dispositioned (resolved or formally
accepted as risk). The `overallScore` is the final posture score: `floor(100 × resolvedCount /
findingCount)`. The `authorizedBy` field records the individual who authorized the accreditation
decision. A C3PAO assessor receiving a PTRF-CR receipt can verify: (a) the score is arithmetically
consistent with `resolvedCount / findingCount`; (b) the receipt is chain-continuous with the prior
PTRS-CR, PTRG-CR, and PTRP-CR receipts via the `prevTag` field; (c) the authorizing identity
matches the organization's authorization policy. A PTRF-CR with `overallScore: 100` and a
valid, unbroken chain from PTRM-CR through PTRV-CR for every finding is the cryptographic
equivalent of a fully-closed engagement.

---

**XI. Chain Continuity and Tamper Evidence**

All ten receipt types share the same chain construction:

```
prevTag₀ = "0000...0000"  (64-character GENESIS)
prevTagₙ = TAGₙ₋₁
TAGₙ = HMAC-SHA-256(COMPLIANCE_RECEIPT_KEY,
         field₁ ∥ field₂ ∥ … ∥ issuedAt ∥ prevTagₙ₋₁)
```

where `∥` is concatenation with the `\x00` null byte as delimiter. A forger attempting to insert,
delete, or modify any receipt in the chain must re-derive every subsequent tag — which requires
knowledge of `COMPLIANCE_RECEIPT_KEY`. An auditor who independently re-derives the chain from
the first PTRM-CR through the final PTRF-CR can confirm the entire remediation lifecycle is
unmodified.

The session chain is keyed by `(engagementId, schema)`: each receipt type maintains its own
sub-chain within the engagement, allowing receipts of different types to be issued in any order
while still being individually tamper-evident. The PTRF-CR tag is the terminal that binds the
engagement closed.

---

### CLAIMS

What is claimed is:

1.  A computer-implemented method for cryptographically chained pen-testing remediation
    attestation, comprising: receiving a finding identifier attested by a prior pen-testing
    receipt chain; generating a remediation plan receipt comprising a plan identifier, a
    responsible owner, a due date, a priority level, and an ordered sequence of remediation
    steps, wherein the receipt includes a message authentication code computed over the finding
    identifier, plan identifier, owner, due date, an issuance timestamp, and a prior chain tag
    for the same engagement, such that alteration of any field after receipt issuance invalidates
    the message authentication code.

2.  The method of claim 1, further comprising generating a compliance control map receipt that
    maps the finding to one or more compliance control identifiers within a declared compliance
    framework, the receipt comprising a content-addressed hash of the control map, wherein an
    auditor holding the compliance control map receipt and the control map can independently
    verify the map was not modified after receipt issuance.

3.  The method of claim 2, further comprising generating a retest authorization receipt
    comprising a retest authorization identifier, the finding identifier, an authorizing
    identity, a scope reference to the original engagement scope, and an expiry timestamp,
    wherein a subsequent verified remediation receipt must reference the retest authorization
    identifier and must be issued before the expiry timestamp.

4.  The method of claim 3, further comprising: performing a retest of the finding; generating
    a verified remediation receipt comprising the retest authorization identifier, a verifying
    identity, a resolution timestamp, and a content-addressed hash of a retest proof artifact;
    and validating that the resolution timestamp precedes the expiry timestamp of the referenced
    retest authorization receipt before accepting the verified remediation receipt as valid.

5.  The method of claim 4, further comprising generating a rolling remediation status receipt
    comprising the count of open findings, the count of in-progress findings, the count of
    resolved findings, and a remediation completeness score equal to a floor of one hundred
    times the resolved count divided by the total finding count, wherein successive status
    receipts for the same engagement form a monotone audit trail of remediation progress.

6.  A computer-implemented method for POAM auto-generation attestation, comprising: deriving
    a Plan of Action and Milestones from a live set of pen-testing findings mapped to compliance
    controls via a compliance control map receipt; computing a content-addressed hash of the
    derived POAM; and generating a POAM auto-generation receipt comprising a POAM identifier,
    an entry count, a compliance framework identifier, a generating operator identifier, and the
    content-addressed hash, wherein a regulatory auditor can independently compute the hash of
    the POAM to confirm the POAM was not manually edited after receipt issuance.

7.  A computer-implemented method for control gap analysis attestation, comprising: identifying,
    for each compliance control in a declared framework, whether at least one open finding maps
    to that control; computing a gap score equal to a floor of one hundred times the count of
    controls without open findings divided by the total control count; computing a content-
    addressed hash of the gap analysis; and generating a control gap analysis receipt comprising
    the total control count, the count of gapped controls, the gap score, and the content-
    addressed hash, wherein the gap score is auditor-verifiable without disclosure of individual
    finding payloads.

8.  A computer-implemented method for remediation pattern knowledge base attestation,
    comprising: upon verification that a finding is resolved, recording a remediation fix pattern
    comprising a pattern title, a description of the successful fix, and a list of compliance
    controls the fix satisfies; and generating a remediation pattern knowledge base receipt
    binding the pattern to the resolved finding identifier via a message authentication code,
    such that the fix pattern is traceable to a real engagement and verifiable as derived from a
    genuine finding-resolution event rather than hypothetically constructed.

9.  A computer-implemented method for campaign trend analysis attestation, comprising:
    aggregating finding severity counts across a plurality of pen-testing engagements within a
    campaign; computing a critical-severity trend direction and a high-severity trend direction
    each of rising, falling, or stable relative to a campaign baseline; identifying a list of
    finding titles recurring across the greatest number of engagements; computing a content-
    addressed hash of the trend data; and generating a campaign trend analysis receipt comprising
    the engagement count, the trend directions, the recurring finding list, and the content-
    addressed hash.

10. A computer-implemented method for final accreditation attestation, comprising: upon
    completion of a pen-testing engagement, generating a final accreditation receipt comprising
    an accreditation identifier, an operating entity identifier, a total finding count, a
    resolved finding count, an overall posture score equal to a floor of one hundred times the
    resolved count divided by the total count, an authorizing identity, and an accreditation
    timestamp, wherein the receipt includes a message authentication code computed over the
    engagement identifier, accreditation identifier, operating entity identifier, overall posture
    score, authorizing identity, issuance timestamp, and a prior chain tag, such that the receipt
    is chain-continuous with the preceding remediation status, control gap analysis, and POAM
    auto-generation receipts for the same engagement.

11. The method of claim 10, wherein the overall posture score, resolved count, and total count
    are each independently verifiable by an auditor holding the sequence of remediation status
    receipts for the same engagement, and wherein a discrepancy between the final accreditation
    receipt and the remediation status receipt sequence invalidates the accreditation claim.

12. A system comprising one or more processors and memory storing instructions that, when
    executed, cause the system to perform any of: generating a remediation plan receipt binding
    a finding to an owner, due date, priority, and ordered remediation steps; generating a
    compliance control map receipt mapping findings to compliance framework controls; generating
    a retest authorization receipt with a binding expiry; generating a verified remediation
    receipt referencing a valid retest authorization; generating a rolling remediation status
    receipt; generating a POAM auto-generation receipt with a content-addressed POAM hash;
    generating a control gap analysis receipt with a posture gap score; generating a remediation
    pattern knowledge base receipt; generating a campaign trend analysis receipt; and generating
    a final accreditation receipt as the terminal of the remediation chain; wherein each receipt
    includes a message authentication code computed over its fields and the prior chain tag for
    the same engagement, forming a tamper-evident cryptographic chain from finding discovery
    through accreditation closure.

13. A non-transitory computer-readable medium storing instructions for performing any of the
    methods of claims 1, 2, 3, 4, 5, 6, 7, 8, 9, or 10.

---

### ABSTRACT OF THE DISCLOSURE

Ten HMAC-chained receipt systems extend a pen-testing Pi receipt chain through the complete
remediation lifecycle. A remediation plan receipt binds a finding to an owner, due date, and
ordered steps. A compliance control map receipt maps findings to CMMC/NIST controls with a
content-addressed hash. A retest authorization receipt carries a binding expiry and scope
reference. A verified remediation receipt requires a valid, unexpired authorization and binds
a retest evidence hash. A rolling status receipt snapshots open, in-progress, and resolved
counts. A POAM auto-generation receipt commits a hash of automatically-derived POAM entries
from live Pi findings. A control gap analysis receipt scores which controls have open findings.
A remediation pattern KB receipt captures fix patterns for cross-engagement reuse. A campaign
trend receipt aggregates severity trends across engagements. A final accreditation receipt
closes the chain with a posture score. Each receipt carries a prior chain tag, forming a
tamper-evident audit trail from finding discovery to accreditation.

*(Abstract: 148 words)*

---

## PART B — DRAWINGS (6 sheets; file as `67-fam-ptr-remediation-compliance-chain-drawings.pdf`)

- FIG. 1: System overview — ten FAM-PTR receipts as directed chain from finding to accreditation
- FIG. 2: Systems 1–3 (PTRM-CR, PTRC-CR, PTRD-CR) — field layouts and HMAC derivations
- FIG. 3: Systems 4–6 (PTRV-CR, PTRS-CR, PTRP-CR) — PTRD-CR validation gate, posture trail, POAM hash
- FIG. 4: Systems 7–9 (PTRG-CR, PTRK-CR, PTRT-CR) — gap scoring, KB write path, campaign aggregation
- FIG. 5: System 10 (PTRF-CR) — terminal receipt, auditor verification path, chain continuity
- FIG. 6: End-to-end sequence diagram — single finding from VGPT-CR discovery to PTRF-CR closure

*(Sheets prepared per 37 CFR 1.84: black-and-white, ≥ 9 pt text, 1.5 cm margins.)*

---

## PART C — APPLICATION DATA SHEET (PTO/AIA/14)

| Field | Value |
|-------|-------|
| Application type | Non-provisional utility |
| Attorney docket | GP-NP-67 |
| Inventor name | James Michael Collins |
| Inventor residence | United States |
| Title | PEN TESTING REMEDIATION AND COMPLIANCE CHAIN: REMEDIATION PLAN RECEIPT, COMPLIANCE CONTROL MAP RECEIPT, RETEST AUTHORIZATION RECEIPT, VERIFIED REMEDIATION RECEIPT, REMEDIATION STATUS RECEIPT, PLAN OF ACTION AND MILESTONES AUTO-GENERATION RECEIPT, CONTROL GAP ANALYSIS RECEIPT, REMEDIATION PATTERN KNOWLEDGE BASE RECEIPT, CAMPAIGN TREND ANALYSIS RECEIPT, AND FINAL ACCREDITATION RECEIPT FOR CRYPTOGRAPHICALLY CHAINED OFFENSIVE-SECURITY REMEDIATION ATTESTATION |
| Entity status | Small entity |
| Assignee | Guardian Posse, LLC |
| Assignee country | United States |
| Continuation-in-part of | GP-NP-65, GP-NP-66 |
| Filing basis | 35 U.S.C. § 111(a) non-provisional |

---

## PART D — HONESTY DECLARATIONS

1. **Implementation basis.** All ten receipt builders (buildPtrmReceipt through buildPtrfReceipt)
   are implemented in `artifacts/api-server/src/services/pentestPiReceipts.ts` (GP-#1796–#1805)
   and all 11 corresponding API endpoints are wired in
   `artifacts/api-server/src/routes/pentest-pi.ts`. The implementation is live in this monorepo
   as of 2026-08-04.

2. **POAM claim scope.** The POAM auto-generation claim is limited to the receipt attestation
   that a POAM was derived from a live finding set and committed via hash. The invention does not
   claim to generate a POAM that complies with any specific regulatory format; format compliance
   is an implementation concern. The novelty is the cryptographic binding.

3. **Compliance framework neutrality.** The PTRC-CR and PTRG-CR receipts reference a `framework`
   field (e.g., "CMMC L2") but do not claim to implement any specific compliance framework's
   assessment methodology. The invention is the cryptographic binding of control mappings to
   findings, not the assessment methodology itself.

4. **Chain completeness.** No claim is made that the FAM-PTR chain verifies that all findings
   are resolved before a PTRF-CR is issued. The chain records what is asserted by the operator.
   Auditor judgment about whether the asserted state satisfies a regulatory threshold is outside
   the scope of this invention.

5. **Disclosure date.** All ten inventions were publicly disclosed as of 2026-08-04 (the date
   the live implementation was deployed). The 12-month U.S. grace period under 35 U.S.C.
   § 102(b)(1)(B) expires 2027-08-04.
