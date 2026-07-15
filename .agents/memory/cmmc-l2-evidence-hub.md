---
name: CMMC L2 Evidence Hub
description: All 110 NIST SP 800-171r2 practices mapped to GP platform status + customer evidence generator; admin OTP gate CORS fix
---

# CMMC L2 Evidence Hub

## Files
- `artifacts/guardian-qs/src/lib/cmmcL2Practices.ts` — all 110 practices with status/evidence/gaps/POA&M/customerGuidance
- `artifacts/guardian-qs/src/pages/CmmcEvidence.tsx` — two-tab evidence hub page at `/cmmc-evidence`
- `artifacts/api-server/src/routes/cmmc.ts` — 3 endpoints: GET /api/cmmc/posture, GET /api/cmmc/sprs, GET /api/cmmc/evidence-pack

## Wiring
- routes/index.ts: `router.use("/cmmc", cmmcRouter)` — mounts AFTER vcgRouter, self-auth-gated
- App.tsx: `<Route path="/cmmc-evidence" component={CmmcEvidence} />` — after /admin route
- Sidebar.tsx: "CMMC L2 Evidence Hub" first item in Cybersecurity tools section
- app.ts CORS: `x-admin-action-token` added to allowedHeaders (was missing, blocked admin OTP gate cross-origin)

## Status counts (as of build)
MET=17, PARTIAL=56, NOT_MET=9, NA=16, INHERITED=12 → SPRS approx=45/110 (uniform weights)

**Why:** Honest disclosure — `NOT_MET` is mostly organizational controls (training, screening, malware scanning) not platform gaps. Platform gaps are PARTIAL (policy docs missing). MET = controls with re-derivable Test artifacts.

## Key schema gotchas
- Audit table is `auditLogsTable` from `@workspace/db` (NOT `auditRecordsTable` from `@workspace/db/schema`)
- Columns: userEmail, path, method, statusCode, latencyMs, createdAt (NOT actor/status)
- Frontend API base: use `getApiBase()` (returns base URL) + `/api/cmmc/...`; no `getApiUrl()` helper exists

## Two-tab design
- Tab 1 "GP Platform Posture": ScoreCard + LivePostureCard + domain bars + 110-practice accordion with gap/POA&M
- Tab 2 "Customer Evidence Generator": Pre-assessment checklist + per-practice customer guidance (how OSCs use the platform as their evidence)
