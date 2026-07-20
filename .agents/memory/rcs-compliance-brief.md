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
   - 3 endpoints: `GET /api/compliance-targets`, `POST /api/compliance-brief`, `POST /api/rcs`
   - 8 compliance targets: CMMC L2, IEC 62443 SL2, 10 CFR 73.54, DO-178C DAL B, NERC CIP, NQA-1, IEC 61508 SIL 2, MARSSIM FSS

3. **Compliance Brief UI** — `artifacts/kojie-talent-scout/src/pages/app/ComplianceBrief.tsx`
   - Route `/app/compliance-brief` in App.tsx (Protected)
   - 3-step wizard: pick discipline → pick compliance target → see generated brief

## Key type fixes
- `satellite-leo` added to `DisciplineId` in `src/ontology/types.ts`

## SVG animation gotcha
- Never animate `r` directly on `motion.circle` with framer-motion — produces "Expected length, undefined" console errors
- Fix: wrap circles in `<g transform="translate(x,y)">` and use `scale` animation instead
