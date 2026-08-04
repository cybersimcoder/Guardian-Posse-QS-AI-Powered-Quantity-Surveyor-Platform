---
name: FAM-RMF SSP/SAR RMF Bridge
description: GP-#1837–#1846; SSP/SAR/POA&M/ATO/control-inheritance/continuous-monitoring receipt chain; patent GP-NP-94.
---

## Invention identifiers
- **GP-#1837–#1846** (10 systems)
- **Patent:** GP-NP-94 (10-claim bundled patent application)
- **TOTAL_INVENTIONS after:** 845

## Receipt codes
| Code | Name |
|------|------|
| SSPC | SSP Composer |
| SSPV | SSP Version Control |
| SAPC | Security Assessment Plan Composer |
| SARV | Security Assessment Report Verifier |
| SARA | SAR Authorization Relay |
| POAM | POA&M Tracker |
| ATOA | ATO Authorization Gate |
| CMRP | Continuous Monitoring Relay |
| INHR | Control Inheritance Sealer |
| RMFH | RMF Composite Hub Gate |

## Novel patent claims
- **SAPC** pre-seals the assessment method hash *before* findings are recorded — any retroactive tampering of the method is detectable.
- **INHR** seals a sorted inherited-control-ID hash, making unauthorized removal of inherited controls detectable.
- **RMFH** composite gate requires `ATO=AUTHORIZE` AND `openPoamCount ≤ threshold` for AUTHORIZED — partial ATO with open POA&M items is rejected.

## Badge / theme
- Violet (`text-violet-400` / `border-violet-500/30` / `bg-violet-500/10`)

## Files
- `artifacts/api-server/src/services/rmfReceipts.ts` — 10 HMAC chain stores
- `artifacts/api-server/src/routes/rmf.ts` — 20 routes (10 × record + status)
- `artifacts/kojie-tools/src/pages/RmfHub.tsx` — standalone hub page with 7-step RMF lifecycle, 10-receipt inventory, novel claims section
- `patent-filing/applications/94-rmf-ssp-sar-bridge-bundle.md` — 10-claim spec with 4 drawing sheets

## Integration notes
- Same COMPLIANCE_RECEIPT_KEY HMAC pattern as FAM-PTR/FAM-STG/FAM-AGP.
- Route `/rmf-hub` registered in `artifacts/kojie-tools/src/App.tsx`.
- No database dependency — all stores are in-memory HMAC chains (same as prior families).
- `requireAdmin` middleware gates all write endpoints.

## Counters after this family
- Next free GP-#: **GP-#1847**
- Next free GP-NP: **GP-NP-95**
- Next free PATENT_N: **PATENT_1783** (in `patent.ts`)
- TOTAL_INVENTIONS: **845**
