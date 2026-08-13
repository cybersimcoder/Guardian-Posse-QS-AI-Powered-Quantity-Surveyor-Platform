---
name: FAM-ARG Assessor Report Generation Suite
description: 10-invention report generation layer; GP-#2080–#2089; patent GP-NP-119 (preparing). Turns FAM-CEA evidence into SAR, POAM, exec summary, findings table, ECI, risk posture, CA report, handoff package, JSONL export, PQ-sealed AO submission.
---

## Inventions

| GP#    | ID      | Endpoint                           | Deliverable |
|--------|---------|------------------------------------|-------------|
| #2080  | ARGA-CR | POST /api/arg/report/generate      | Security Assessment Report (SAR) |
| #2081  | ARGB-CR | POST /api/arg/poam/generate        | Plan of Action & Milestones (POAM) |
| #2082  | ARGC-CR | POST /api/arg/summary/executive    | Executive Summary (AO/C-suite) |
| #2083  | ARGD-CR | POST /api/arg/findings/table       | Control Findings Table (S/S-P/NS) |
| #2084  | ARGE-CR | POST /api/arg/evidence/index       | Evidence Citation Index (ECI) |
| #2085  | ARGF-CR | POST /api/arg/risk/posture         | Risk Posture Statement (AO/ISSO-signable) |
| #2086  | ARGG-CR | POST /api/arg/ca/report            | Continuous Authorization Report |
| #2087  | ARGH-CR | POST /api/arg/handoff/package      | Assessor Handoff Package (6-doc manifest) |
| #2088  | ARGI-CR | POST /api/arg/trail/export         | Audit Trail Export (JSONL/NDJSON) |
| #2089  | ARGQ-CR | POST /api/arg/report/quantum-seal  | Report Quantum Seal (AO submission) |
|  (status)|—      | GET  /api/arg/status               | Report store snapshot |

Patent: GP-NP-119 (preparing). TOTAL_INVENTIONS = 1089.
Next free GP-#: 2090. Next free patent: GP-NP-120.

## Regulatory Baseline
- NIST SP 800-53A Rev 5 (SAR / findings table)
- NIST SP 800-37 Rev 2 Steps 4-6 (assessment → authorization)
- NIST SP 800-115 (methodology)
- NIST SP 800-18 (SSP/SAR format)
- NIST SP 800-137 (CA report / ARGG)
- OMB A-130 §3 (POAM / risk posture)
- CMMC L2 Assessment Guide + DoD CMMC Scoping Guide
- OSCAL 1.1.2 (cross-referenced from FAM-CEA CEAG)
- CISA CNSA 2.0 · NIST SP 800-208 (ML-KEM-768 ARGQ seal)

## Key Architecture
- `reportStore` (Map): in-memory report registry — production → DB
- ARGA determination logic: "AUTHORIZED" (all MET) / "AUTHORIZED WITH CONDITIONS" (partial) / "NOT AUTHORIZED" (NOT_MET present)
- ARGB POAM timeline: HIGH=30 days, MEDIUM=90 days, LOW=180 days; 3-milestone schedule per item
- ARGC risk color: GREEN (0 gaps) / AMBER (<3 gaps) / RED (≥3 gaps)
- ARGD finding codes: S=Satisfied / S/P=Partially Satisfied / NS=Not Satisfied (SP 800-53A standard)
- ARGG coverage trend: IMPROVING/STABLE/DECLINING based on prev vs current coveragePct
- ARGH completeness: counts non-PENDING deliverables out of 6 expected
- ARGI JSONL: schema `gp-audit-trail-v1`; compatible with Splunk/Elastic/Archer/XACTA/Drata/Vanta/RegScale
- ARGQ: `submissionReady: true` always (seal is the final step); AO instructions included in response
- ARGQ seals auditReportId in reportStore (quantumSealed=true)

## Files
- `artifacts/api-server/src/routes/assessor-report-gen.ts` — 10 endpoints + status + reportStore
- `artifacts/api-server/src/routes/assessor-report-gen.smoke.test.ts` — 1/1 PASS
- `artifacts/guardian-qs/src/pages/AssessorReportGenPanel.tsx` — React UI; darkest panel (#03030a); deliverable badge per step; inline document preview (exec summary extract, POAM items, findings rows, risk statement quote, JSONL lines, AO instructions)
- Mounted: `/api/arg` in `routes/index.ts`
- Route: `/assessor-report-gen` in `App.tsx`
- Nav: both ECOSYSTEM_MENU (Hub-Local) + SPIDERCLAW_MENU (Pi Deployment) in GlobalNav.tsx

## Key Decisions
**Why:** Auditors need formatted deliverables, not just raw evidence. The chain from CRTA → remark → coverage → gap → POAM → SAR → AO submission is complete in one automated pipeline.
**How to apply:** Run in order — ARGA before ARGQ (ARGQ seals the SAR by ID). ARGB requires gaps from CEA gap analysis. ARGG is meaningful only after a second assessment cycle (it computes trend from previousCoveragePct vs currentCoveragePct). ARGI JSONL is import-ready; keep schema version at `gp-audit-trail-v1` for tool compatibility.
