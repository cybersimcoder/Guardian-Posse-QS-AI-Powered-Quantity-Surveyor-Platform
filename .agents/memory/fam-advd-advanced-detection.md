---
name: FAM-ADVD Advanced Detection Chain
description: GP-#1378–#1387; four deterministic AI-detection engines replacing the single Nucleus signal; grand composite score; collusion clustering endpoint; AuthentiaadSpeed frontend fully updated.
---

# FAM-ADVD — Advanced Detection Chain

## Patents
- GP-#1378 DTOP-CR — Discourse Topology Gate (paragraph-structure AI signature)
- GP-#1379 SSKL-CR — Semantic Skeleton Classifier (claim/evidence/reasoning sentence classifier)
- GP-#1380 CIAG-CR — Citation Authenticity Gate (phantom-statistic + vague-attribution detector)
- GP-#1381 GSCR-CR — Grand Composite Score (30% Nucleus + 25% DTOP + 25% SSKL + 20% CIAG; +20 confidence bonus on all-engines-agree)
- GP-#1382 CDCG-CR — Collusion Detection Clustering Gate (8D skeleton vectors, Euclidean threshold 0.30)
- GP-#1383–#1387 — AWCG/NENT/TCAN/SSMP/ADVSD-CR (stubs; receipts-only in header)
- **Next free: GP-#1388**

## Architecture

### Backend (authentiaad-speed.ts)
- Stage 2a now runs 4-engine bundle: `runNucleusPreEncode` → `runDiscourseTopology` → `runSemanticSkeleton` → `runCitationAuthenticity` → `computeGrandScore`
- Each sub-stage timed independently (`s2aNucMs`, `s2aDtopMs`, `s2aSklMs`, `s2aCiagMs`, `s2aMs` for total)
- `runEslQualifier` now seeded with `grand.grandScore` not `nucleus.nucleusAiScore`
- PCM^RTOS routes on `esl.adjustedNucleusScore` (already ESL-adjusted grand score)
- Response adds: `grandScore`, `grandConfidence`, `engineAgreement`, `engineScores`, `dtopScore`, `ssklScore`, `ciagScore`, `adjustedGrandScore`
- `speedBreakdown` adds: `stage2a_nucleus_ms`, `stage2a_dtop_ms`, `stage2a_sskl_ms`, `stage2a_ciag_ms`, `stage2a_bundle_ms`
- `receipts` adds: `dtop`, `sskl`, `ciag`, `grand` alongside existing keys
- Bypass model string: `"nucleus-grand-bypass"` (was `"nucleus-pcmrtos-bypass"`)

### Collusion Endpoint
- `POST /api/authentiaad/collusion`
- Body: `{ submissions: [{ id, text }] }` — 2–150 items
- 8D vector: `[claimRatio, evidenceRatio, reasoningRatio, alternationScore, topicFirstRatio, transitionArcScore, conclusionFormula, vagueAttributionRate]`
- Greedy Euclidean clustering at 0.30 threshold
- Returns clusters with signal `high` (≥5 items, avgDist < 0.15) / `medium` (≥3, < 0.22) / `low`

### Frontend (AuthentiaadSpeed.tsx)
- `TABS` now has 8 entries; "Collusion Detection" tab between Paraphrase and Prompt Binding
- ArchDiagram §2a split into §2a-i through §2a-v (all amber, `built` seal)
- Grand Score panel in results (after ESL panel): shows grandScore, grandConfidence, engine-agreement badge, 4-cell engine grid
- SpeedBreakdown bars: 4 amber sub-rows for Nucleus/DTOP/SSKL/CIAG
- ReceiptCards: dtop / sskl / ciag / grand added before ESL
- `TabCollusion()`: textarea accepts `id: text` lines or JSON array; calls collusion endpoint; shows cluster cards color-coded by signal; CDCG-CR receipt card

**Why:** Single Nucleus signal was detectable via surface rewriting. The 4-engine bundle attacks distinct structural dimensions (paragraph topology, sentence role classification, citation hygiene, grand composite) that survive paraphrasing independently.

**How to apply:** Any future single-engine score change should propagate through `computeGrandScore` weights (30/25/25/20). The ESL qualifier always receives `grand.grandScore`, not any individual engine score.
