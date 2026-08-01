---
name: DICB + CMII-CR CRM Bridge
description: GP invention receipts for Doc Intelligence CRM Bridge (DICB-CR GP-#1746) and CMII Software CM Standards (CMII-CR GP-#1747).
---

# DICB-CR + CMII-CR Family

**GP Numbers:** GP-#1746–#1747  
**Filed:** 2026-08-01  
**Next free:** GP-#1748

## Inventions

| GP# | Code | Title |
|-----|------|--------|
| GP-#1746 | DICB-CR | Doc Intelligence CRM Bridge — 5 DocDetective engines (INV-DI-001–005) surfaced in CRM; live analysis calls POST /api/contractor-forensics/detect |
| GP-#1747 | CMII-CR | CMII Software CM Standards — GP-CM-PLAN-001; CMII/ICM-aligned; CI taxonomy, 4 baselines, ECO process, CSA, records retention, release gates, FCA/PCA |

## Implementation
- `artifacts/guardian-crm/src/pages/DocIntelligenceBridge.tsx` — `/doc-intelligence`
- `artifacts/guardian-crm/src/pages/CMStandards.tsx` — `/cm-standards`
- Both added to nav (Layout.tsx) and router (App.tsx)
- CMProcess.tsx cross-links to both new pages

## Key Documents Defined
- GP-CM-PLAN-001 v1.0 — CMII Software CM Plan (CMStandards page)
- GP-CM-SOP-001 v1.0 — WO/CO Process Guide (CMProcess page)
- GP-CM-SOP-003 — Release Gate SOP (referenced in CMStandards)

## Records Retention Schedule (summary)
- CM Plans/SOPs: 10 yrs · Work Orders/COs: 7 yrs · CRTA chain: 7 yrs
- Compliance artifacts (OSCAL/ATO): life of program + 7 yrs

**Why:** CRM is the admin CM records repository. CMII provides the process backbone; the DocDetective bridge routes incoming documents to the correct CRM register automatically.

**How to apply:** Next GP invention = GP-#1748. The 4 baselines (FBL/ABL/PBL/OBL) and the CI taxonomy (CI-SW/CI-CA/CI-INF/CI-DOC) are the canonical identifiers for GP CM records going forward.
