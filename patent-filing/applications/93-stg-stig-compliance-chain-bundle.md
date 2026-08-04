# Non-Provisional Utility Application Packet — #93 STIG Compliance Chain System for Offline Testbed Scanning, White-Label Publishing, and Production Image Updates in Fielded Edge Deployments

> Source: `inventions/93-stg-stig-compliance-chain-bundle.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings drafted — `93-stg-stig-compliance-chain-bundle-drawings.pdf` (4 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
STIG COMPLIANCE CHAIN SYSTEM WITH CRYPTOGRAPHIC RECEIPT BINDING FOR OFFLINE TESTBED SCANNING, WHITE-LABEL CONTROL OVERLAY PUBLISHING, PRODUCTION IMAGE FIELD UPDATES, AND CVE-TO-STIG CROSS-REFERENCE ATTESTATION IN EDGE DEPLOYMENTS

### Cross-Reference to Related Applications
This application relates to co-pending applications GP-NP-01 (CRTA Chain Binding),
GP-NP-45 (AHAC Anchor), GP-NP-55 (PCM Compliance Evidence Binding), GP-NP-67
(Remediation Chain — FAM-PTR), GP-NP-87 (Formal Compliance Predicate Receipt),
GP-NP-89 (CCB Compliance Chain Bridge), and GP-NP-92 (Air-Gapped Pen Testing — FAM-AGP).
Claims the specific STIG offline testbed receipt, white-label STIG publisher receipt,
production image STIG update receipt, CVE+STIG synchronization receipt, CVE-to-STIG
cross-reference receipt, and top-level STIG verification receipt described herein.

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to Security Technical Implementation Guide (STIG)
compliance management systems for edge computing deployments — specifically, a set of
cryptographic receipt mechanisms providing offline testbed scanning, white-label
operator customization, production image updates for fielded devices, and CVE-to-STIG
cross-reference attestation.

**Problem.** STIGs are mandatory security hardening baselines published by the Defense
Information Systems Agency (DISA) for U.S. Department of Defense information systems
(DoDI 8500.01; CNSSI No. 1253). Commercial and government edge computing platforms
deployed in DoD, DHS, nuclear, and critical infrastructure environments must demonstrate
STIG compliance. Current STIG compliance management systems (SCC STIG Viewer, OpenSCAP,
Tenable ACAS) have five critical gaps for edge AI computing deployments:

(1) **Offline testbed gap:** Fielded edge devices (Raspberry Pi, NUC, embedded OT nodes)
    operating in air-gapped environments cannot use cloud-connected STIG scanning tools.
    There is no CRTA-chained receipt proving that a STIG scan was conducted with a
    specific STIG bundle version in a fully disconnected environment.

(2) **White-label customization gap:** Commercial vendors producing DoD-targeted products
    need to publish STIG overlays (organization-specific additions or modifications to
    base STIG controls). Current tools have no mechanism to seal a white-label operator's
    identity and overlay content into a tamper-evident published overlay receipt.

(3) **Production image update gap:** When a fielded edge device running a production OS
    image receives a STIG update, there is no cryptographic receipt sealing the old image
    hash, the new image hash, the STIG diff applied, and the update channel. An unauthorized
    image substitution during a field update is undetectable.

(4) **CVE+STIG synchronization gap:** CVE vulnerability databases and STIG control
    databases are updated on independent schedules. A common failure mode is updating the
    CVE database without updating the corresponding STIG controls that address those CVEs
    (or vice versa) — creating a split-state that gives false assurance of compliance.
    No prior system seals both updates atomically with a joint hash proving synchronization.

(5) **CVE-to-STIG traceability gap:** An auditor assessing whether a known CVE is
    addressed by the deployed STIG baseline must manually cross-reference CVE records
    against STIG controls. No system provides a tamper-evident receipt sealing a specific
    CVE identifier, the set of STIG controls that address it, and both bundle version hashes,
    such that an unmapped CVE (no STIG controls address it) produces a distinct
    UNMAPPED coverage status sealed in a chain receipt.

### Brief Summary of the Invention
A STIG Compliance Chain system is disclosed, comprising ten cryptographic receipt chain
mechanisms:

(1) **STIG Baseline Receipt (STGB):** seals the STIG bundle applied to a system image at
    build time — deviation from baseline is detectable at any subsequent scan.

(2) **STIG Offline Testbed Receipt (STGO):** seals each offline STIG scan session with
    session ID, target scope hash, STIG bundle version hash, scan phase, and control count —
    no internet connection required.

(3) **STIG Finding Chain Receipt (STGF):** seals each individual STIG control finding
    (PASS / FAIL / NOT_APPLICABLE / NOT_REVIEWED) per session — partial remediation
    tracking chain; a control previously FAIL and then resolved to PASS produces a new
    receipt with a different status, both sealed in chain order.

(4) **STIG Attestation Roll-Up Receipt (STGA):** aggregates all findings into a posture
    receipt — COMPLIANT iff all findings PASS; CAT_I failures always produce NON_COMPLIANT.

(5) **STIG Update Receipt (STGU):** seals a STIG bundle push from hub to fielded Pi —
    old bundle hash, new bundle hash, publisher fingerprint, apply status sealed.

(6) **White-Label STIG Publisher Receipt (WLSG):** seals a vendor-published STIG overlay —
    operator identity, base bundle hash, overlay content hash, and controls delta sealed.

(7) **Production Image STIG Update Receipt (PDIU):** seals a field OS image update that
    carries STIG changes — old image hash, new image hash, STIG diff hash, channel, and
    rollback availability sealed.

(8) **CVE+STIG Synchronized Update Receipt (CVSU):** seals a joint CVE+STIG bundle update —
    SPLIT_STATE detected and chained when one bundle is updated without the other.

(9) **CVE-to-STIG Cross-Reference Receipt (CVSG):** seals the mapping from a CVE to
    STIG controls — COVERED / PARTIAL / UNMAPPED coverage status + both bundle hashes.

(10) **STIG Verification Receipt (STGV):** top-level governance head — seals STGA tag +
     CVSU tag + STIG bundle version + scan duration into one verification anchor.

### Brief Description of the Several Views of the Drawing

**FIG. 1** is a system architecture diagram showing the full compliance chain:
STGB (build-time baseline) → STGO (offline scan) → STGF (per-control findings) →
STGA (roll-up) + CVSU (CVE+STIG sync) + CVSG (cross-ref) → STGV (verification head).

**FIG. 2** is the STGU + WLSG + PDIU update chain diagram: white-label operator publishes
WLSG overlay → hub packages update → STGU delivers to Pi → PDIU records image update.

**FIG. 3** is the CVSU split-state detection diagram: CVE bundle updated (newCveHash ≠ oldCveHash)
without STIG update (newStigHash = oldStigHash) → jointUpdateHash captures the asymmetry →
syncStatus = SPLIT_STATE sealed.

**FIG. 4** is the CVSG cross-reference lattice: CVE-ID → {stigControlId₁, stigControlId₂, …} →
coverageStatus = COVERED | PARTIAL | UNMAPPED; UNMAPPED CVEs produce distinct chained receipts
enabling gap analysis.

### Detailed Description of the Invention

#### Section I — Build-Time and Baseline Phase

**STGB tag construction.** At system image build time:

    STGB-n = HMAC(K, imageId ∥ imageHash ∥ stigBundleId ∥ stigBundleVersionHash
                      ∥ stigBundleDate ∥ issuedAt ∥ prevStgbTag)

The `imageHash` seals the image artifact. The `stigBundleVersionHash` seals the STIG
bundle used during build. At a subsequent scan, if the STIG bundle applied differs from
the build-time bundle, the STGB receipt provides a reference for the deviation.

#### Section II — Offline Testbed Scan Phase

**STGO tag construction.** Per scan session (no internet required):

    targetScopeHash = SHA-256(sort(targetScope).join("\x00"))
    STGO-n = HMAC(K, sessionId ∥ targetScopeHash ∥ stigBundleVersionHash
                      ∥ scanPhase ∥ controlsTested ∥ issuedAt ∥ prevStgoTag)

**STGF tag construction.** Per STIG control:

    remediationHash = SHA-256(remediationNote)
    STGF-n = HMAC(K, sessionId ∥ stigControlId ∥ severity ∥ status
                      ∥ remediationHash ∥ issuedAt ∥ prevStgfTag)

**STGF partial remediation tracking.** When a FAIL control is subsequently remediated and
re-tested, a new STGF receipt is produced with `status="PASS"` and the same
`stigControlId`. The chain order proves the sequence: FAIL followed by PASS. Reverting
a PASS to FAIL (re-introducing a vulnerability) without producing a new receipt causes
the chain to diverge.

**STGA tag construction.** Posture roll-up:

    overallPosture = "COMPLIANT"     iff failCount = 0
                   = "NON_COMPLIANT" iff failCount > 0
    STGA-n = HMAC(K, sessionId ∥ stigBundleVersionHash ∥ passCount ∥ failCount
                      ∥ naCount ∥ cat1FailCount ∥ overallPosture ∥ issuedAt ∥ prevStgaTag)

A NON_COMPLIANT posture with `cat1FailCount > 0` represents the highest-severity finding
class (CAT I — findings whose exploitation would directly and immediately result in loss
of confidentiality, availability, or integrity). CAT I fail counts are sealed separately
to support regulatory triage.

#### Section III — Hub Update and White-Label Overlay Phase

**STGU tag construction.** Hub → Pi STIG bundle update:

    STGU-n = HMAC(K, targetNodeId ∥ oldBundleVersionHash ∥ newBundleVersionHash
                      ∥ updateSizeBytes ∥ publisherFingerprint ∥ applyStatus
                      ∥ issuedAt ∥ prevStguTag)

`applyStatus` values: APPLIED (bundle applied and active), VERIFIED_PENDING (downloaded
and verified but not yet activated), REJECTED (hash mismatch or invalid publisher).

**WLSG tag construction.** White-label operator overlay publication:

    WLSG-n = HMAC(K, operatorId ∥ baseBundleVersionHash ∥ overlayId ∥ overlayHash
                      ∥ controlsAdded ∥ controlsModified ∥ controlsExcluded
                      ∥ operatorSignatureFingerprint ∥ issuedAt ∥ prevWlsgTag)

`controlsExcluded` seals the count of base controls excluded by the overlay. An auditor
finding that the white-label deployment excluded a required control can verify this against
the sealed `controlsExcluded` count.

**PDIU tag construction.** Production image STIG update:

    PDIU-n = HMAC(K, nodeId ∥ oldImageHash ∥ newImageHash ∥ stigDiffHash
                      ∥ updateChannel ∥ applyStatus ∥ rollbackAvailable
                      ∥ issuedAt ∥ prevPdiuTag)

`rollbackAvailable = true` sealed in the receipt proves that the update was designed with
a fallback path. A `ROLLED_BACK` status with `rollbackAvailable = false` is a logical
inconsistency that an auditor can flag.

#### Section IV — CVE+STIG Synchronization and Cross-Reference Phase

**CVSU tag construction.** Atomic joint update:

    jointUpdateHash = SHA-256(newCveHash ∥ newStigHash)
    syncStatus = "SYNCHRONIZED" iff cveApplied = stigApplied
               = "SPLIT_STATE"  iff cveApplied ≠ stigApplied
    CVSU-n = HMAC(K, nodeId ∥ oldCveHash ∥ newCveHash ∥ oldStigHash ∥ newStigHash
                      ∥ jointUpdateHash ∥ syncStatus ∥ issuedAt ∥ prevCvsuTag)

A SPLIT_STATE receipt is chained and not silenced. The `jointUpdateHash = SHA-256(newCveHash ∥ newStigHash)` provides a compact commitment to both bundle states.

**CVSG tag construction.** CVE-to-STIG mapping:

    stigControlsHash = SHA-256(sort(stigControlIds).join("\x00"))
    CVSG-n = HMAC(K, cveId ∥ cveBundleVersionHash ∥ stigControlsHash
                      ∥ stigBundleVersionHash ∥ coverageStatus ∥ issuedAt ∥ prevCvsgTag)

`coverageStatus`: COVERED (all CVSS-relevant controls present), PARTIAL (some controls
present), UNMAPPED (no STIG controls address this CVE in the deployed bundle).

**STGV tag construction.** Top-level governance anchor:

    STGV-n = HMAC(K, nodeId ∥ stgaTag ∥ cvsuTag ∥ stigBundleVersionHash
                      ∥ scanDurationMs ∥ verificationVerdict ∥ issuedAt ∥ prevStgvTag)

The `stgaTag` chains the posture roll-up; the `cvsuTag` chains the synchronization state.
A verification verdict of VERIFIED_COMPLIANT requires both: `overallPosture = COMPLIANT`
from the sealed STGA receipt AND `syncStatus = SYNCHRONIZED` from the sealed CVSU receipt.

### Claims

**Claim 1 (STGB — Build-Time Baseline).** A computer-implemented system for sealing a
system image STIG baseline at build time, comprising: a receipt construction module
configured to compute a message authentication code tag over a concatenation comprising an
image identifier, a cryptographic hash of the image artifact, a STIG bundle identifier, a
cryptographic hash of the STIG bundle artifact, a STIG bundle date, a timestamp, and a
preceding chain tag, such that deviation from the build-time STIG bundle at any subsequent
scan is detectable by comparison to the sealed bundle version hash.

**Claim 2 (STGF — Per-Control Finding Chain).** The system of claim 1, further comprising
a finding chain module configured to produce, for each STIG control evaluated in a scan
session, a message authentication code tag sealing the session identifier, STIG control
identifier, severity category, compliance status, a hash of a remediation note, a
timestamp, and a preceding chain tag, such that partial remediation — a control changing
from FAIL to PASS — produces a new receipt with the updated status, both receipts preserved
in chain order.

**Claim 3 (STGA — Posture Roll-Up).** The system of claim 2, further comprising an
attestation roll-up module configured to compute a message authentication code tag over
all STIG control counts (pass, fail, not-applicable, not-reviewed, CAT_I fail), a derived
overall posture, a timestamp, and a preceding chain tag, wherein a NON_COMPLIANT verdict is
chained and not suppressed.

**Claim 4 (WLSG — White-Label Overlay Publisher).** A computer-implemented system for
white-label STIG overlay publication, comprising: an overlay receipt module configured to
compute a message authentication code tag over a concatenation comprising an operator
identifier, a hash of the base STIG bundle, an overlay identifier, a hash of the overlay
content, counts of controls added, modified, and excluded, an operator signature
fingerprint, a timestamp, and a preceding chain tag, such that the identity of the overlay
publisher and the content of the overlay are cryptographically bound.

**Claim 5 (PDIU — Production Image STIG Update).** A computer-implemented system for
attesting to STIG updates applied to production edge device images, comprising: a
production image update receipt module configured to compute a message authentication code
tag over a concatenation comprising a device node identifier, a hash of the pre-update
image, a hash of the post-update image, a hash of the STIG differential applied, an update
channel identifier, an apply status, a rollback availability flag, a timestamp, and a
preceding chain tag, such that unauthorized image substitution during a field update is
detectable by comparison of the sealed image hashes.

**Claim 6 (CVSU — CVE+STIG Synchronized Update).** A computer-implemented system for
detecting split-state CVE and STIG bundle updates, comprising: a synchronization receipt
module configured to compute a message authentication code tag over a concatenation
comprising a device node identifier, old and new CVE bundle hashes, old and new STIG
bundle hashes, a joint update hash derived from both new bundle hashes, a synchronization
status indicating whether both bundles were updated in the same operation, a timestamp, and
a preceding chain tag, wherein a SPLIT_STATE status is chained and not suppressed.

**Claim 7 (CVSG — CVE-to-STIG Cross-Reference).** A computer-implemented system for
sealing CVE-to-STIG control mappings, comprising: a cross-reference receipt module
configured to compute a message authentication code tag over a concatenation comprising
a CVE identifier, a CVE bundle version hash, a hash of the sorted set of STIG control
identifiers that address the CVE, a STIG bundle version hash, a coverage status derived
from whether the addressing controls are present in the deployed bundle, a timestamp, and
a preceding chain tag, wherein an UNMAPPED CVE produces a distinct coverage status sealed
in the chain.

**Claim 8 (STGV — Verification Head).** The system of claims 3, 6, and 7, further
comprising a top-level verification module configured to compute a message authentication
code tag over a concatenation comprising a device node identifier, the STIG attestation
roll-up chain tag, the CVE+STIG synchronization chain tag, a STIG bundle version hash, a
scan duration, a verification verdict derived from both upstream receipts, a timestamp, and
a preceding chain tag, wherein a VERIFIED_COMPLIANT verdict is produced only when both
the attestation posture is COMPLIANT and the synchronization status is SYNCHRONIZED.

**Claim 9.** A method for producing a tamper-evident STIG compliance evidence chain for
an edge device, comprising: sealing a build-time STIG baseline receipt; sealing an offline
scan session receipt; sealing individual STIG control finding receipts; sealing a posture
roll-up receipt; sealing CVE and STIG bundle update receipts jointly; sealing CVE-to-STIG
cross-reference receipts; and sealing a top-level verification receipt linking all
upstream chains.

**Claim 10.** The method of claim 9, wherein the offline scan session receipt, per-control
finding receipts, posture roll-up receipt, and verification receipt are all produced
without internet connectivity, enabling STIG compliance evidence generation and
verification in air-gapped edge deployments.

### Abstract of the Disclosure
A STIG Compliance Chain system is disclosed for edge computing deployments in DoD and
critical infrastructure environments. Ten cryptographic receipt chain mechanisms address
the offline testbed gap (STGO, STGF, STGA), the white-label overlay publishing gap (WLSG),
the production image update gap (PDIU), the CVE+STIG synchronization gap (CVSU), the
CVE-to-STIG traceability gap (CVSG), and the build-time baseline gap (STGB), all anchored
in a top-level verification receipt (STGV). All ten mechanisms operate without internet
connectivity. White-label operators can sign and publish customized STIG overlays with
their identity and overlay content hash sealed. Fielded Pi devices running production
images receive STIG updates via an authenticated hub push chain. Split-state CVE/STIG
updates are detectable from the CVSU joint hash. Unmapped CVEs produce distinct UNMAPPED
receipts enabling compliance gap analysis.

---

## PART B — DRAWINGS
**FIG. 1** (Sheet 1): Full chain architecture — STGB → STGO → STGF → STGA + CVSU + CVSG → STGV.
**FIG. 2** (Sheet 2): Update chain — WLSG operator overlay → STGU hub push → PDIU image update.
**FIG. 3** (Sheet 3): CVSU split-state detection (CVE updated, STIG not → SPLIT_STATE).
**FIG. 4** (Sheet 4): CVSG cross-reference lattice (CVE → controls → COVERED/PARTIAL/UNMAPPED).
Total: 4 sheets. Suggested publication figure: FIG. 1.

---

## PART C — ADS DATA
- **Title:** STIG COMPLIANCE CHAIN SYSTEM WITH CRYPTOGRAPHIC RECEIPT BINDING FOR OFFLINE TESTBED SCANNING, WHITE-LABEL CONTROL OVERLAY PUBLISHING, PRODUCTION IMAGE FIELD UPDATES, AND CVE-TO-STIG CROSS-REFERENCE ATTESTATION IN EDGE DEPLOYMENTS
- **Docket:** GP-NP-93 · **Inventor:** James Michael Collins · **Entity:** Micro entity
- **Domestic benefit:** Not applicable
- **Drawing sheets:** 4 · **Suggested figure:** FIG. 1

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD *(prosecution support — do not file)*
- **§101:** Practical application — produces specific data structures solving the offline STIG
  evidence gap, white-label publishing gap, production update gap, and CVE synchronization gap;
  not abstract.
- **§103:** STIG Viewer and OpenSCAP exist. CRTA chains exist. The specific combination:
  STGF partial remediation chain tracking + CVSU joint hash split-state detection + WLSG
  operator overlay signing + PDIU image-hash-bound update chain + CVSG UNMAPPED coverage
  status all in a unified offline-capable chain is not in prior STIG scanning literature.
- **KSR:** The CVSU `jointUpdateHash = SHA-256(newCveHash ∥ newStigHash)` providing split-state
  detectability + STGV requiring both STGA=COMPLIANT and CVSU=SYNCHRONIZED for VERIFIED_COMPLIANT
  is a non-obvious governance composition not predictable from OpenSCAP + NVD literature.

---

## PART E — IDS REFERENCES
- DISA STIG Process Guide (V4R1, 2020) — NPL
- DoDI 8500.01 (Cybersecurity, 2014) — NPL
- CNSSI No. 1253 (Security Categorization and Control Selection for NSS) — NPL
- NRC Regulatory Guide 5.71 (Cyber Security Programs for Nuclear Facilities) — NPL
- NIST SP 800-53 Rev.5 (SI-2 Flaw Remediation, SI-3 Malicious Code Protection) — NPL
- DISA Field Security Operations (ACAS) Scanning Guidance — NPL
- OpenSCAP / SCC STIG Viewer (open-source, no CRTA chaining) — NPL
- GP prior disclosures: GP-NP-01, GP-NP-45, GP-NP-55, GP-NP-67, GP-NP-87, GP-NP-89, GP-NP-92 — NPL
