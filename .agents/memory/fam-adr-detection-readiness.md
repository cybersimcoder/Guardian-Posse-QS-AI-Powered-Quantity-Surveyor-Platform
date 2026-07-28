---
name: FAM-ADR Authentia Detection Readiness
description: GP-#1388–#1397; corpus-driven calibration, Youden threshold optimizer, ensemble weight optimizer, readiness gate, adaptive threshold wiring into live eval.
---

# FAM-ADR — Authentia Detection Readiness

## Patents (GP-#1388–#1397)
- GP-#1388 CALI-CR — Calibration Receipt Gate
- GP-#1389 THRX-CR — Threshold Optimizer Gate (Youden's J: scans 1–99, maximises sensitivity+specificity)
- GP-#1390 ENSB-CR — Ensemble Weight Optimizer (grid search 5-step over weights summing to 100, max 60 per engine)
- GP-#1391 CORP-CR — Corpus Integrity Gate (SHA-256 chain of all 80 sample hashes)
- GP-#1392 RDNS-CR — Readiness Score Gate (≥90 = production ready; composite formula in calibration.ts)
- GP-#1393 ADPT-CR — Adaptive Threshold Gate (cached from last calibration; used in live eval Stage 2c)
- GP-#1394 BNCM-CR — Benchmark Comparison Gate (vs naive transition-word-count baseline)
- GP-#1395 CNFD-CR — Confidence Banding Gate (high ≥20 dist, medium ≥10, low <10 from threshold)
- GP-#1396 PREC-CR — Precision-Recall Audit Gate (floor 80%; blocks use if below)
- GP-#1397 RDSD-CR — Readiness System Descriptor
- **Next free: GP-#1398**

## Key files
- `artifacts/api-server/src/data/authentiaad-corpus.ts` — 80 labeled samples (40 AI / 40 human)
- `artifacts/api-server/src/lib/authentiaad-calibration.ts` — pure calibration library (no I/O); exports `runCalibration`, `getCachedAdaptiveThresholds`, `getCachedEnsembleWeights`
- `GET /api/authentiaad/readiness` — runs calibration; caches adaptive thresholds as side-effect

## Readiness score formula
```
readinessScore = grandF1Pct * 0.50 + min(20, ensImprovement*2) + min(10, corpusLen/80*10) + allEnginesMeetTarget ? 20 : 0
```
Result capped at 100. `readyForProduction = score >= 90`.

## Adaptive threshold wiring (ADPT-CR)
- `getCachedAdaptiveThresholds()` returns `null` until `/readiness` has been called at least once
- In `authentiaad-speed.ts` Stage 2c: `adaptiveThresh = _adaptive?.grand ?? 50`
- `adjConfidence` uses `esl.adjustedNucleusScore - adaptiveThresh` (not hardcoded 50)
- BYPASS verdict: `hiCut = adaptiveThresh + 15`, `loCut = adaptiveThresh - 15`

## Corpus design
- AI samples: topic-sentence-first, mechanical transitions (Furthermore/Moreover/Additionally), conclusion formulas, vague attributions (Research suggests / Studies show), phantom statistics
- Human samples: personal voice, concrete named specifics, natural connectors, irregular paragraph structure, real citations
- Corpus hash changes → triggers re-calibration warning

**Why:** Deterministic engines with hardcoded threshold=50 have unknown real-world F1. The readiness system finds the threshold that maximises Youden's J (sensitivity + specificity - 1) and wires it into live scoring, replacing an arbitrary cutoff with a corpus-validated one.

**How to apply:** After any change to the 4 engine functions (DTOP/SSKL/CIAG/Nucleus), re-run `/api/authentiaad/readiness` to re-calibrate and refresh the cached adaptive thresholds. Never deploy with a changed scoring function and a stale cache.
