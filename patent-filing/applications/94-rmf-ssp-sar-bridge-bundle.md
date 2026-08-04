# Non-Provisional Utility Application Packet — #94 SSP/SAR/RMF Compliance Chain System for Cryptographic Binding of System Security Plans, Security Assessment Plans and Reports, Authorization to Operate Decisions, and Continuous Monitoring in Edge Deployments

> Source: `inventions/94-rmf-ssp-sar-bridge-bundle.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings drafted — `94-rmf-ssp-sar-bridge-bundle-drawings.pdf` (4 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
SSP/SAR/RMF COMPLIANCE CHAIN SYSTEM WITH CRYPTOGRAPHIC RECEIPT BINDING FOR SYSTEM SECURITY PLANS, PRE-ASSESSMENT METHOD SEALING, SECURITY ASSESSMENT REPORT FINDINGS, PLAN OF ACTION AND MILESTONES TRACKING, CONTROL INHERITANCE AGREEMENTS, AND RISK MANAGEMENT FRAMEWORK AUTHORIZATION IN EDGE COMPUTING DEPLOYMENTS

### Cross-Reference to Related Applications
This application relates to co-pending applications GP-NP-01 (CRTA Chain Binding),
GP-NP-28 (Trust Monoid), GP-NP-45 (AHAC Anchor), GP-NP-55 (PCM Compliance Evidence
Binding), GP-NP-67 (Remediation Chain — FAM-PTR), GP-NP-87 (Formal Compliance Predicate
Receipt), GP-NP-89 (CCB Compliance Chain Bridge), GP-NP-92 (Air-Gapped Pen Testing),
and GP-NP-93 (STIG Compliance Chain). Claims the specific SSP, SAP, SAR, POA&M, ATO,
control inheritance, and RMF governance receipts described herein.

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to Risk Management Framework (RMF) compliance
management systems for edge computing deployments — specifically, a set of cryptographic
receipt mechanisms binding System Security Plan (SSP) control statements, Security
Assessment Plan (SAP) methodology pre-sealing, Security Assessment Report (SAR) per-
control findings, Plan of Action and Milestones (POA&M) item tracking, Authorization to
Operate (ATO) decisions, control inheritance agreements, and continuous monitoring
reports into tamper-evident chains.

**Problem.** The NIST SP 800-37 Revision 2 Risk Management Framework is mandatory for
all federal information systems (FISMA 2014, OMB Circular A-130) and is adopted by
DoD (DoDI 8510.01), FedRAMP, CMMC, and nuclear operators (NRC Regulatory Guide 5.71).
The required documentation artifacts — SSP, SAP, SAR, POA&M, ATO — have five
critical integrity gaps when produced for edge AI computing deployments:

(1) **SSP control statement integrity gap.** An SSP may list 325+ control implementation
    statements. No prior system seals each control's narrative, responsible role, and
    inheritance status into a tamper-evident chain receipt. A post-audit substitution
    of a narrative (changing "partially implemented" to "implemented") is undetectable
    without an integrity receipt.

(2) **SSP baseline downgrade gap.** An SSP references a control baseline (Low, Moderate,
    High, LI-SaaS, Tailored). No prior system seals the baseline identifier into a
    versioned receipt. A baseline downgrade (e.g., from High to Moderate, which reduces
    the control count from 325 to 261) performed without producing a new receipt is
    undetectable.

(3) **SAP pre-assessment methodology gap.** A Security Assessment Plan (SP 800-53A)
    documents how each control will be assessed before the assessment occurs. Current
    tools record methodology only in the final SAR, after findings are known. No prior
    system seals the assessment method and assessment objects per-control BEFORE the
    assessment begins. This allows post-facto methodology substitution — changing the
    method after a failing result to justify a passing interpretation.

(4) **Control inheritance integrity gap.** SP 800-53 allows a system to inherit controls
    from a FedRAMP-authorized service provider (e.g., AWS GovCloud). The Customer
    Responsibility Matrix (CRM) documenting this inheritance is a plain-text spreadsheet.
    No prior system seals the inheritance agreement — the set of inherited control
    identifiers, the leveraged ATO identifier, the provider system identifier, and the
    agreement status — into a tamper-evident receipt. Unauthorized removal of an inherited
    control (e.g., claiming "not inherited" for AC-2 to avoid implementing it) is
    undetectable.

(5) **RMF governance composite gap.** An ATO authorization decision depends on both the
    SAR findings and the open POA&M count. Current authorization documentation is produced
    as a static PDF letter. No prior system produces a composite governance receipt that
    seals the SSP version tag, SAR aggregate tag, ATO decision tag, open POA&M count, and
    continuous monitoring status into one HMAC-bound anchor, such that a status of
    AUTHORIZED is computable only when the upstream conditions are met and is chained
    with prior authorization decisions.

### Brief Summary of the Invention
An SSP/SAR/RMF Compliance Chain system is disclosed, comprising ten cryptographic receipt
chain mechanisms:

(1) **SSP Control Implementation Receipt (SSPC):** seals each SP 800-53 control's
    implementation narrative, responsible role, and inheritance status.

(2) **SSP Version Receipt (SSPV):** seals a complete SSP revision with the system
    categorization and control baseline identifier — baseline downgrade is detectable.

(3) **SAP Control Assessment Receipt (SAPC):** seals assessment methodology and objects
    per-control BEFORE the assessment begins — prevents post-facto methodology substitution.

(4) **SAR Finding Receipt (SARV):** seals each per-control finding (SATISFIED /
    OTHER_THAN_SATISFIED / NOT_APPLICABLE), evidence items, and risk level — unauthorized
    risk downgrade is detectable.

(5) **SAR Aggregate Roll-Up Receipt (SARA):** seals the full assessment roll-up; overall
    verdict = PASS only when otherThanSatisfiedCount = 0.

(6) **POA&M Item Receipt (POAM):** seals each POA&M item's weakness, scheduled
    completion date, milestone notes, and status — status regression (CLOSED→OPEN) without
    a new receipt is detectable.

(7) **ATO Authorization Receipt (ATOA):** seals the ATO decision, authorizing official,
    conditions hash, authorization dates, and upstream SAR aggregate tag.

(8) **Continuous Monitoring Report Receipt (CMRP):** seals periodic monitoring status per
    SP 800-137 — ACCEPTABLE status sealed only when open POA&M count is within threshold.

(9) **Control Inheritance Receipt (INHR):** seals the inheritance agreement between a
    customer system and a service provider — inherited control set, leveraged ATO ID, and
    agreement status all cryptographically bound.

(10) **RMF Head Receipt (RMFH):** top-level governance anchor sealing SSP version tag,
     SAR aggregate tag, ATO decision tag, open POA&M count, and monitoring status —
     AUTHORIZED only when ATO=AUTHORIZE and openPoamCount ≤ acceptablePoamThreshold.

### Brief Description of the Several Views of the Drawing

**FIG. 1** is the full RMF lifecycle chain diagram:
SSPC (per-control) → SSPV (version) → INHR (inheritance) → SAPC (SAP pre-seal) →
SARV (per-control finding) → SARA (aggregate) → POAM (items) → ATOA (ATO) →
CMRP (monitoring) → RMFH (head).

**FIG. 2** is the SAPC pre-assessment sealing sequence: SAP method + objects sealed per
control T-0 → assessment executed T+N → SARV finding sealed T+N; the SAPC tag appears
as a field in the SARV tag, proving the method preceded the finding.

**FIG. 3** is the INHR control inheritance lattice: inheritingSystem → inheritedControlsHash
(sorted control IDs) + leveragedAtoId → INHR receipt; providingSystem ATO must be ACTIVE
for INHR to produce agreementStatus=ACTIVE.

**FIG. 4** is the RMFH composite gate: sspvTag + saraTag (verdict=PASS or CONDITIONAL) +
atoaTag (decision=AUTHORIZE) + openPoamCount ≤ threshold + monitoringStatus=CURRENT →
authorizationStatus=AUTHORIZED.

### Detailed Description of the Invention

#### Section I — SSP Phase

**SSPC tag construction.** Per SP 800-53 control:

    narrativeHash = SHA-256(controlNarrative)
    responsibleRoleHash = SHA-256(responsibleRole)
    SSPC-n = HMAC(K, systemId ∥ controlId ∥ implementationStatus
                      ∥ narrativeHash ∥ responsibleRoleHash
                      ∥ inheritanceStatus ∥ issuedAt ∥ prevSspcTag)

`inheritanceStatus` values: IMPLEMENTED (fully implemented by this system),
INHERITED (fully inherited from a leveraged service provider), SHARED (partially
inherited). An INHERITED control with no corresponding INHR receipt is a detectable
integrity gap.

**SSPV tag construction.** Per SSP version:

    systemNameHash = SHA-256(systemName)
    sspVersionHash = SHA-256(sspVersionContent)
    authorizedByHash = SHA-256(authorizedBy)
    SSPV-n = HMAC(K, systemId ∥ systemNameHash ∥ systemCategorization
                      ∥ controlBaselineId ∥ totalControlsImplemented
                      ∥ sspVersionHash ∥ authorizedByHash ∥ issuedAt ∥ prevSspvTag)

A `controlBaselineId` downgrade (HIGH→MODERATE) produces a new SSPV receipt with the
new baseline. An auditor comparing the two chain entries observes the transition without
the recipient being able to deny it.

#### Section II — Pre-Assessment Sealing Phase

**SAPC tag construction.** Per control, BEFORE assessment begins:

    assessmentMethodHash = SHA-256(assessmentMethod)
    assessmentObjectsHash = SHA-256(sort(assessmentObjects).join("\x00"))
    SAPC-n = HMAC(K, assessmentId ∥ systemId ∥ controlId
                      ∥ assessmentMethodHash ∥ assessmentObjectsHash
                      ∥ assessorFingerprint ∥ plannedDate ∥ issuedAt ∥ prevSapcTag)

The `sapcTag` is a required input to the corresponding SARV receipt. If the SARV
receipt contains a `sapcTag` that does not match any entry in the SAPC chain, the
finding was produced without a pre-sealed methodology — a chain integrity violation.

#### Section III — Assessment Findings Phase

**SARV tag construction.** Per control finding:

    findingNarrativeHash = SHA-256(findingNarrative)
    evidenceHash = SHA-256(sort(evidenceItems).join("\x00"))
    SARV-n = HMAC(K, assessmentId ∥ systemId ∥ controlId ∥ sapcTag
                      ∥ findingType ∥ findingNarrativeHash ∥ evidenceHash
                      ∥ riskLevel ∥ issuedAt ∥ prevSarvTag)

The presence of `sapcTag` in the SARV tag construction proves the assessment method
(sealed in SAPC) preceded this finding. An auditor can verify the SAPC chain entry
for the corresponding `sapcTag` to confirm what method was planned.

**SARA tag construction.** Aggregate roll-up:

    overallVerdict = "PASS"        iff otherThanSatisfiedCount = 0
                   = "CONDITIONAL" iff otherThanSatisfiedCount > 0 AND riskAcceptable = true
                   = "FAIL"        iff otherThanSatisfiedCount > 0 AND riskAcceptable = false
    SARA-n = HMAC(K, assessmentId ∥ systemId ∥ satisfiedCount
                      ∥ otherThanSatisfiedCount ∥ criticalCount ∥ highCount
                      ∥ riskAcceptable ∥ overallVerdict ∥ assessorFingerprint
                      ∥ issuedAt ∥ prevSaraTag)

#### Section IV — Authorization Phase

**POAM tag construction.** Per POA&M item:

    weaknessHash = SHA-256(weaknessDescription)
    milestoneHash = SHA-256(milestoneNotes)
    POAM-n = HMAC(K, poamId ∥ systemId ∥ controlId ∥ weaknessHash
                      ∥ scheduledCompletionDate ∥ remediationStatus
                      ∥ milestoneHash ∥ issuedAt ∥ prevPoamTag)

Status transitions (OPEN→IN_PROGRESS→CLOSED) each produce a new receipt. A status
regression (CLOSED→OPEN) without a new receipt causes the chain to diverge from
the independently-held chain head.

**ATOA tag construction.** ATO decision:

    authorizingOfficialHash = SHA-256(authorizingOfficial)
    conditionsHash = SHA-256(conditions)
    ATOA-n = HMAC(K, systemId ∥ authorizationDecision ∥ authorizingOfficialHash
                      ∥ conditionsHash ∥ authorizationDate ∥ authorizationTerminationDate
                      ∥ saraTag ∥ issuedAt ∥ prevAtoaTag)

The `saraTag` chains the SAR aggregate tag into the ATO decision. An ATO produced
without a corresponding SARA receipt is a detectable chain gap.

#### Section V — Inheritance and Monitoring Phase

**INHR tag construction.** Control inheritance agreement:

    inheritedControlsHash = SHA-256(sort(inheritedControlIds).join("\x00"))
    inheritanceAgreementHash = SHA-256(inheritanceAgreementContent)
    INHR-n = HMAC(K, inheritingSystemId ∥ providingSystemId ∥ inheritedControlsHash
                      ∥ leveragedAtoId ∥ inheritanceAgreementHash
                      ∥ agreementStatus ∥ issuedAt ∥ prevInhrTag)

An INHR receipt with `agreementStatus=EXPIRED` or `TERMINATED` proves the inheritance
is no longer valid. If the corresponding SSPC receipt still carries `inheritanceStatus=INHERITED`
for controls in the expired agreement, the mismatch is detectable.

**CMRP tag construction.** Continuous monitoring:

    CMRP-n = HMAC(K, systemId ∥ monitoringFrequency ∥ controlsMonitored
                      ∥ controlsWithFindings ∥ openPoamCount ∥ overallStatus
                      ∥ nextReviewDate ∥ issuedAt ∥ prevCmrpTag)

**RMFH tag construction.** Governance head:

    RMFH-n = HMAC(K, systemId ∥ sspvTag ∥ saraTag ∥ atoaTag
                      ∥ openPoamCount ∥ acceptablePoamThreshold
                      ∥ monitoringStatus ∥ authorizationStatus ∥ issuedAt ∥ prevRmfhTag)

    authorizationStatus = "AUTHORIZED" requires:
      atoaDecision = AUTHORIZE AND openPoamCount ≤ acceptablePoamThreshold

### Claims

**Claim 1 (SSPC — SSP Control Implementation).** A computer-implemented system for
sealing System Security Plan control implementation statements, comprising: a receipt
construction module configured to compute a message authentication code tag over a
concatenation comprising a system identifier, a control identifier, an implementation
status, a cryptographic hash of a control narrative, a cryptographic hash of a
responsible role, an inheritance status, a timestamp, and a preceding chain tag, such
that a substitution of the narrative or a change in inheritance status without producing
a new receipt is detectable.

**Claim 2 (SSPV — SSP Version + Baseline).** The system of claim 1, further comprising
a version receipt module configured to seal a control baseline identifier bound into a
versioned SSP receipt, wherein a downgrade of the baseline identifier produces a new
receipt in chain order, making the downgrade detectable.

**Claim 3 (SAPC — Pre-Assessment Method Sealing).** A computer-implemented system for
sealing a security assessment methodology before the assessment is conducted, comprising:
a pre-assessment receipt module configured to compute a message authentication code tag
over a concatenation comprising an assessment identifier, a system identifier, a control
identifier, a hash of an assessment method description, a hash of assessment objects, an
assessor fingerprint, a planned date, a timestamp, and a preceding chain tag, wherein the
resulting tag is a required input to a subsequent finding receipt for the same control.

**Claim 4 (SARV — SAR Finding with Pre-Sealed Method Reference).** The system of claim 3,
further comprising a finding receipt module configured to include the pre-assessment chain
tag as a field in a message authentication code tag sealing the finding type, finding
narrative, evidence items, and risk level, such that a finding lacking a corresponding
pre-sealed methodology receipt is a detectable chain gap.

**Claim 5 (SARA — SAR Aggregate).** The system of claim 4, further comprising an
aggregate receipt module configured to compute a message authentication code tag sealing
satisfied count, other-than-satisfied count, critical and high finding counts, a risk
acceptable flag, a derived overall verdict, and an assessor fingerprint.

**Claim 6 (INHR — Control Inheritance Agreement).** A computer-implemented system for
sealing control inheritance agreements between a customer system and a service provider,
comprising: an inheritance receipt module configured to compute a message authentication
code tag over a concatenation comprising an inheriting system identifier, a providing
system identifier, a hash of a sorted list of inherited control identifiers, a leveraged
ATO identifier, a hash of the inheritance agreement content, an agreement status, a
timestamp, and a preceding chain tag, such that unauthorized removal of an inherited
control from the agreement is detectable by comparison of the sealed sorted-list hash.

**Claim 7 (ATOA — ATO Authorization with Conditions).** A computer-implemented system
for sealing an Authorization to Operate decision, comprising: an authorization receipt
module configured to compute a message authentication code tag sealing an authorization
decision, an authorizing official hash, a conditions hash, authorization dates, a
preceding SAR aggregate chain tag, a timestamp, and a preceding authorization chain tag,
wherein unauthorized removal of conditions from a conditional ATO is detectable.

**Claim 8 (RMFH — RMF Composite Head).** The system of claims 2, 5, 6, and 7, further
comprising a governance head module configured to compute a message authentication code
tag sealing an SSP version chain tag, a SAR aggregate chain tag, an ATO authorization
chain tag, an open POA&M count, an acceptable POA&M threshold, a monitoring status, a
derived authorization status, a timestamp, and a preceding chain tag, wherein an
authorization status of AUTHORIZED is produced only when the authorization decision is
AUTHORIZE and the open POA&M count does not exceed the acceptable threshold.

**Claim 9.** A method for producing a tamper-evident RMF compliance evidence chain for
an edge computing system, comprising: sealing SSP control implementation receipts; sealing
an SSP version receipt binding the control baseline; sealing SAP methodology receipts
before assessment begins; sealing SAR per-control finding receipts referencing the
pre-sealed methodology; sealing SAR aggregate receipts; sealing POA&M item receipts;
sealing an ATO authorization receipt referencing the SAR aggregate tag; sealing
continuous monitoring receipts; and sealing an RMF head receipt linking all upstream
chain tags.

**Claim 10.** The method of claim 9, wherein a control inheritance receipt sealing the
set of inherited control identifiers, a leveraged ATO identifier, and an agreement status
is produced for each service provider inheritance agreement, such that an expired or
terminated inheritance agreement produces a detectable discrepancy with any corresponding
SSP control receipt still carrying an INHERITED status.

### Abstract of the Disclosure
An SSP/SAR/RMF Compliance Chain system is disclosed for edge computing deployments in
federal, DoD, FedRAMP, and nuclear environments. Ten cryptographic receipt chain
mechanisms address the SSP control narrative integrity gap (SSPC), the SSP baseline
downgrade gap (SSPV), the pre-assessment methodology substitution gap (SAPC), the SAR
finding risk-downgrade gap (SARV/SARA), the control inheritance agreement integrity gap
(INHR), the conditional ATO conditions-removal gap (ATOA), and the RMF composite
governance gap (RMFH). All mechanisms are offline-capable and designed for Raspberry Pi
edge deployments. The RMF head receipt (RMFH) computes an AUTHORIZED status only when
both the ATO decision is AUTHORIZE and the open POA&M count does not exceed a sealed
threshold.

---

## PART B — DRAWINGS
**FIG. 1** (Sheet 1): Full RMF chain — SSPC/SSPV/INHR → SAPC → SARV/SARA → POAM/ATOA → CMRP → RMFH.
**FIG. 2** (Sheet 2): SAPC pre-sealing sequence — method sealed T-0, finding sealed T+N with sapcTag reference.
**FIG. 3** (Sheet 3): INHR inheritance lattice — customer ↔ provider, sorted controlIds hash, leveragedAtoId.
**FIG. 4** (Sheet 4): RMFH composite gate — sspvTag + saraTag + atoaTag + poamCount ≤ threshold → AUTHORIZED.
Total: 4 sheets. Suggested publication figure: FIG. 1.

---

## PART C — ADS DATA
- **Title:** SSP/SAR/RMF COMPLIANCE CHAIN SYSTEM WITH CRYPTOGRAPHIC RECEIPT BINDING…
- **Docket:** GP-NP-94 · **Inventor:** James Michael Collins · **Entity:** Micro entity
- **Domestic benefit:** Not applicable
- **Drawing sheets:** 4 · **Suggested figure:** FIG. 1

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD *(prosecution support — do not file)*
- **§101:** Practical application — produces specific data structures solving five documented
  compliance evidence integrity gaps; not abstract.
- **§103:** FedRAMP SSP templates + GovReady-Q exist. CRTA chains exist (GP-NP-01). The
  combination of SAPC pre-assessment sealing (method sealed before findings) + INHR
  sorted-control-hash inheritance binding + RMFH composite gate requiring both
  SARA=PASS/CONDITIONAL and atoaDecision=AUTHORIZE and openPoamCount≤threshold is not in
  any prior RMF tool or GovReady/Compliance.gov literature.
- **KSR:** GovReady-Q produces static SSP docs; no HMAC chain. NIST SP 800-53 defines
  inheritance conceptually; no prior system produces an integrity receipt. The SAPC→SARV
  method-reference chain (sapcTag in SARV construction) is specifically non-obvious from
  GovReady + NIST literature combined.

---

## PART E — IDS REFERENCES
- NIST SP 800-37 Rev.2 (RMF) — NPL
- NIST SP 800-53 Rev.5 (Controls) — NPL
- NIST SP 800-53A Rev.5 (Assessment Procedures) — NPL
- NIST SP 800-18 Rev.1 (System Security Plans) — NPL
- NIST SP 800-137 (Continuous Monitoring) — NPL
- OMB Circular A-130 (Managing Federal Information as a Strategic Resource) — NPL
- FedRAMP Authorization Boundary Guidance (2023) — NPL
- FISMA (44 U.S.C. § 3541 et seq.) — NPL
- CMMC Assessment Process Guide v2.1 — NPL
- CNSSI No. 1253 — NPL
- NRC Regulatory Guide 5.71 (Cyber Security for Nuclear Facilities) — NPL
- GovReady-Q (open-source, no CRTA chaining) — NPL
- GP prior disclosures: GP-NP-01, GP-NP-28, GP-NP-45, GP-NP-55, GP-NP-87, GP-NP-89, GP-NP-92, GP-NP-93 — NPL
