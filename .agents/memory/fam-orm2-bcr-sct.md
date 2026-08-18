---
name: FAM-ORM2/BCR/SCT families
description: Operational Risk 2.0, Business Continuity, Supply Chain Risk — route files, pages, nav wiring; typecheck clean pass notes.
---

# FAM-ORM2 / FAM-BCR / FAM-SCT

## GP Range
- ORM2: GP-#2915–#2924, GP-NP-198 — routes/orm2.ts, pages/OperationalRiskManagement2.tsx, /orm2-dashboard
- BCR: GP-#2925–#2934, GP-NP-199 — routes/bcr.ts, pages/BusinessContinuityRecovery.tsx, /bcr-dashboard
- SCT: GP-#2935–#2944, GP-NP-200 — routes/sct.ts, pages/SupplyChainThirdPartyRisk.tsx, /sct-dashboard

## Typecheck clean pass (141 → 0 errors)
**Why it was broken:** Drizzle ORM conditions arrays inferred as `never[]` because TypeScript infers `[]` as `never[]` when `noImplicitAny` covers TS7006 but not TS2345.
**Fix pattern:** `const conditions: ReturnType<typeof eq>[] = []`; for otcomply alerts use object index type; for result arrays use `ReturnType<typeof toProjectResponse>[]`; for worldsocial `posted` use `Awaited<ReturnType<typeof ws.shareTip>> | null`.
**neurpac-pcm/orchestrator.ts:** 4 variables typed as `undefined` via `let x = undefined` → change to `let x: any`. Lives in lib/neurpac-pcm/src/orchestrator.ts.

## Nav wiring
GlobalNav.tsx CYBERSEC_MENU now has 5 groups:
- Evidence & Compliance (9 items)
- Standards Hubs (8 items)
- PQC Secure Comms (7 items)
- Security Operations (9 items: SRM/PAM/DCE/CYB/THR/AIR/NSM/FRN/SAW)
- Risk & Resilience (3 items: ORM2/BCR/SCT)

## Next families
Continue from GP-#2945, GP-NP-201.
