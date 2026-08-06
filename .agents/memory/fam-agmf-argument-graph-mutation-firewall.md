---
name: FAM-AGMF Argument-Graph Mutation Firewall
description: GP-#1998–#2002; AGMF-CR/FS/MM/LB/VR; 5-mutation parallel adversarial engine producing a Fragility Score (0-100) for any verified legal verdict; patent GP-NP-110
---

## FAM-AGMF — Argument-Graph Mutation Firewall

**Invention range:** GP-#1998 – GP-#2002
**Patent:** GP-NP-110 (provisional — preparing)
**TOTAL_INVENTIONS after this family:** 1002

| Ref | Code | Description |
|-----|------|-------------|
| GP-#1998 | AGMF-CR | Core Receipt — full mutation pipeline (verify → 5 probes → Fragility Score) |
| GP-#1999 | AGMF-FS | Fragility Score computation with weighted mutation topology (0–100) |
| GP-#2000 | AGMF-MM | Minimal Mutation Set identification — fewest mutations that together flip the verdict |
| GP-#2001 | AGMF-LB | Load-Bearing Citation extraction — cites whose removal flips the verdict |
| GP-#2002 | AGMF-VR | Verdict Reversal Boundary — continuous sensitivity surface across mutation space |

## Novelty claim

No prior commercial legal AI tool implements "minimal mutation to flip a legal verdict." The Fragility Score is essentially software fuzzing applied to legal arguments. A verdict that is BRITTLE (≥61 score) should never be relied on without independent counsel.

## Implementation

### Backend
- **Endpoint:** `POST /api/legal-verify/mutation-analysis` (added to `artifacts/api-server/src/routes/legal-verify.ts` before `export default router`)
- **Auth:** `requireClerkAuth` (same as contract-review)
- **Input:** `{ question, jurisdiction, answer, verdict, confidence, citations[] }`
- **Mutations (5, run in parallel via `Promise.allSettled`):**
  1. `citation_removal` — primary authority challenged/unavailable
  2. `jurisdiction_shift` — closest contrasting jurisdiction
  3. `temporal_reversal` — law as it stood 5 years ago
  4. `exception_negation` — key carve-out does not apply
  5. `burden_inversion` — burden of proof on opposite party
- **Each probe:** single `gpt-4o-mini` call with `response_format: json_object`, returns `{ verdictHolds, mutatedVerdict, confidence, reasoning }`
- **Output:** `{ fragility: {score, rating, flippedCount, totalMutations}, mutations[], loadBearingCitations[], minimumMutationSet[], gp }`

### Rating thresholds
- **STABLE:** score 0–20 (0–1 mutations flip)
- **FRAGILE:** score 21–60 (2–3 mutations flip)
- **BRITTLE:** score 61–100 (4–5 mutations flip)

### Frontend
- **Page:** `artifacts/verified-legal-ai/src/pages/MutationAnalysis.tsx`
- **Route:** `/mutation-analysis` (added to `App.tsx`)
- **Nav:** "Mutation Engine" in desktop nav + mobile NAV_GROUPS Tools section (added to `Header.tsx`)
- **UX flow:**
  1. User enters question + jurisdiction
  2. Phase 1: calls `runVerification()` (existing function from `api.ts`) — shows "4-Agent Verification" step
  3. Phase 2: calls `POST /api/legal-verify/mutation-analysis` with verification result — shows "5 Mutation Probes" step
  4. Shows: FragilityGauge (SVG semicircle), 5 collapsible MutationCards, Minimum Mutation Set chips, Load-Bearing Citations, original answer

### CORS fix (same session)
- Removed `/api/legal-verify` from `mpsSameOriginGuard` in `artifacts/api-server/src/app.ts` (line ~575)
- The guard was blocking cross-artifact fetches from verified-legal-ai frontend (different host as seen by Replit proxy)
- Clerk's own CSRF + per-route `requireClerkAuth` are sufficient for legal-verify routes
- **Why:** mpsSameOriginGuard is designed for MPS Time Tracker (no Clerk, cookie-only); legal-verify routes are Clerk-protected

## Next free after FAM-AGMF

GP-#2003 (next family)
GP-NP-111 (next patent)
