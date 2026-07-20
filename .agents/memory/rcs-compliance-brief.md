---
name: RCS + Compliance Brief Generator
description: Regulatory Composition Score engine and Compliance Brief Generator for Talent Scout — PCM-style chain scoring applied to human capital.
---

## What was built

Three inventions for Talent Scout:

1. **Regulatory Composition Score (RCS)** — `artifacts/api-server/src/services/regulatoryComposition.ts`
   - Pure deterministic service, no LLM/DB
   - 8 discipline trees: nuclear-dd, reactor-engineering, instrumentation-controls, radiation-protection, ics-cybersecurity, project-controls, embedded-rtos, satellite-leo
   - Each tree has ~10–14 RegulatoryNode entries with `tokens[]`, `parent?`, and `weight`
   - Chain bonus: CHAIN_MULTIPLIER=0.4 extra credit when both parent+child covered
   - Depth tiers: none/surface/practitioner/expert/authority
   - Returns: score(0-100), depth, covered[], bridged[], gaps[], chains[]

2. **Compliance Brief Generator API** — `artifacts/api-server/src/routes/recruitCompliance.ts`
   - Mounted via `router.use(recruitComplianceRouter)` in index.ts (no auth gate — deterministic, no DB writes)
   - 3 endpoints:
     - `GET /api/compliance-targets?disciplineId=` — 8 pre-built templates
     - `POST /api/compliance-brief` — `{ complianceTargetId, disciplineId? }` → full brief object
     - `POST /api/rcs` — `{ tags: string[], disciplineId }` → RegulatoryResult
   - 8 compliance targets: CMMC L2, IEC 62443 SL2, 10 CFR 73.54, DO-178C DAL B, NERC CIP, NQA-1, IEC 61508 SIL 2, MARSSIM FSS

3. **Compliance Brief UI** — `artifacts/kojie-talent-scout/src/pages/app/ComplianceBrief.tsx`
   - Route `/app/compliance-brief` in App.tsx (Protected)
   - Nav link "Compliance Brief" with ShieldCheck icon in AppLayout.tsx
   - 3-step wizard: pick discipline → pick compliance target → see generated brief
   - "Create Scout from this brief" one-click button

## Key type fixes
- `satellite-leo` added to `DisciplineId` in `src/ontology/types.ts`
- `BookOpen` restored to AppLayout lucide imports (was used on line 93)

## API client functions added to api.ts
- `listComplianceTargets(disciplineId?)`
- `generateComplianceBrief(complianceTargetId, disciplineId?)`
- `computeRcs(tags, disciplineId)`
- Types: `RegulatoryResult`, `ComplianceTarget`, `ComplianceBrief`, `RegDepthTierValue`

## Why / design principles
- PCM composition analogy: a candidate bridging IEC 62443-2-1 → 3-3 → NERC CIP is more valuable than one with isolated keywords — the chain IS the value
- `gaps[]` are actionable: they tell the recruiter exactly what standards to look for in the hiring brief
- BEM hints bias the existing BEM cell weights toward regulatory depth (additive, not replacing)

## What to build next
- Wire RCS into the candidate ranking in ScoutDetail — show a "Reg Depth" badge per prospect row
- Add RCS to computeFit return so it's stored alongside BEM breakdown
