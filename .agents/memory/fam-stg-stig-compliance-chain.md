---
name: FAM-STG STIG Compliance Chain
description: 10-invention family GP-#1827–#1836 for offline STIG testbed, white-label hub publishing, production image field updates, CVE+STIG sync, and CVE-to-STIG cross-reference; GP-NP-93; TOTAL_INVENTIONS=835
---

## Family Summary

GP-#1827–#1836 — STIG Compliance Chain (STG)
Patent filing: GP-NP-93 (bundled 10-claim spec, 4 drawing sheets)
Spec file: `patent-filing/applications/93-stg-stig-compliance-chain-bundle.md`

## Inventions

| GP-# | Code | What It Seals | Key Novel Claim |
|------|------|---------------|-----------------|
| #1827 | STGB-CR | Build-time STIG baseline | imageHash + stigBundleVersionHash sealed at image build; deviation detectable at scan |
| #1828 | STGO-CR | Offline testbed scan session | No internet required; targetScopeHash + bundleVersionHash + phase + controlsTested |
| #1829 | STGF-CR | Per-control finding | FAIL→PASS partial remediation chain: both receipts in order, reversal detectable |
| #1830 | STGA-CR | Posture roll-up | COMPLIANT iff failCount=0; cat1FailCount sealed separately for regulatory triage |
| #1831 | STGU-CR | Hub→Pi STIG bundle push | oldBundleVersionHash + newBundleVersionHash + publisherFingerprint + applyStatus |
| #1832 | WLSG-CR | White-label operator overlay | operatorId + overlayHash + controlsExcluded — excluded controls auditable |
| #1833 | PDIU-CR | Production image in-place update | oldImageHash + newImageHash + stigDiffHash; image substitution detectable |
| #1834 | CVSU-CR | CVE+STIG atomic sync | jointUpdateHash = SHA-256(newCveHash ∥ newStigHash); SPLIT_STATE chained not silenced |
| #1835 | CVSG-CR | CVE-to-STIG mapping | COVERED/PARTIAL/UNMAPPED; UNMAPPED CVEs chained enabling gap analysis |
| #1836 | STGV-CR | Top-level verification head | Requires STGA=COMPLIANT AND CVSU=SYNCHRONIZED for VERIFIED_COMPLIANT |

## Implementation

Service: `artifacts/api-server/src/services/stgReceipts.ts` — 10 in-memory HMAC chain stores
Routes: `artifacts/api-server/src/routes/stg.ts` — POST + GET /chain for each (20 routes)
Mount: `protectedRouter.use("/stg", stgRouter)` in routes/index.ts
PATENT_1763–1772 appended to `artifacts/atombeam-grid/src/lib/patent.ts`
PentestHub: FAM-STG 7th family row (green badge `text-green-400`), 10 entries in INVENTORY

## Key design decisions

- STGF tracks partial remediation: each control has its own chain; FAIL then PASS both preserved
- CVSU `syncStatus = SPLIT_STATE` when cveApplied ≠ stigApplied; SPLIT_STATE is chained not dropped
- STGV requires both STGA=COMPLIANT and CVSU=SYNCHRONIZED for VERIFIED_COMPLIANT verdict
- WLSG seals `controlsExcluded` count — lets auditors flag required-control exclusions
- PDIU seals `rollbackAvailable` flag — ROLLED_BACK + rollbackAvailable=false = logical inconsistency

## Regulatory anchors in patent spec

- DoDI 8500.01 (Cybersecurity), CNSSI No. 1253, NRC Reg Guide 5.71
- NIST SP 800-53 Rev.5 (SI-2 Flaw Remediation, SI-3 Malicious Code Protection)
- DISA STIG Process Guide V4R1

## Counters

- TOTAL_INVENTIONS = 835 (after this family)
- Next free GP-# = GP-#1837
- Next free GP-NP = GP-NP-94
- Next free PATENT_N = PATENT_1773
