---
name: FAM-CMO Compliance Mesh Orchestration
description: 10-receipt cross-family audit assembly layer; GP-#1924–#1933; GP-NP-101; one CMOH-CR for CMMC/NRC/DOE auditors
---

# FAM-CMO — Compliance Mesh Orchestration

**GP-#1924–#1933 · PATENT_1860–PATENT_1869 · GP-NP-101 · § 119(e)**

**Next free GP-#: 1934 (consumed by FAM-OTN)**

## 10 Receipts

| Abbrev | GP-# | Title |
|--------|------|-------|
| CMOA-CR | #1924 | Audit Package Assembler — accepts family tags, seals framework ID |
| CMOF-CR | #1925 | Framework Mapper — receipt code → control requirement mapping |
| CMOD-CR | #1926 | Drift Detector — compares current heads to last sealed package |
| CMOC-CR | #1927 | Control Coverage — per-control coverage matrix; GAP sealed if missing |
| CMOR-CR | #1928 | Remediation Record — closed POAM items must reference this receipt |
| CMOS-CR | #1929 | Score Composite — weighted composite across all contributing families |
| CMOV-CR | #1930 | Version Anchor — point-in-time snapshot of all family heads |
| CMOP-CR | #1931 | Package Publisher — publication to specific recipient, prevents re-routing |
| CMOE-CR | #1932 | Evidence Expiry — per-receipt TTL; auto-schedules re-assessment |
| CMOH-CR | #1933 | Orchestration Head — terminal receipt; one artifact for the assessor |

## Design Notes

- CMOA-CR can accept receipts from any FAM family — it is framework-agnostic at intake
- CMOF-CR mapping version hash is separate from the underlying receipt hashes so control mapping updates don't invalidate existing receipts
- CMOD-CR is the drift detection mechanism — feeds CISA ISCM continuous monitoring
- CMOP-CR prevents silent re-routing of audit packages to different assessors/frameworks
- CMOH-CR links all 9 other CMO receipts under one HMAC — the single submission artifact

## Supported Frameworks

- CMMC L1 / L2 (C3PAO submission)
- NIST RMF (AO submission)
- NRC 10 CFR 73.54 (NRC inspection)
- DOE O 205.1C (DOE auditor)
- IEC 62443 FL-3 (safety authority, via OTNH-CR feed-in)

## UI

- Route: `/compliance-mesh-orchestration`
- Page: `artifacts/atombeam-grid/src/pages/ComplianceMeshOrchestration.tsx`
- Shows contributing family strip (which receipt code → which control)

**Why:** Without FAM-CMO, a C3PAO assessor must cross-reference 40+ individual receipts across 10 families manually. CMOH-CR is the single submission that makes the entire sovereign stack assessor-ready.
