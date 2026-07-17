---
name: FAM-SP Spectral Proof Composition
description: Eigenspace codec claim decomposition family — GP-#505–#508, PCM-CCCXCII–CCCXCV, /spectral-pcm page, SpectralSeal widget.
---

## Inventions
| Tag    | GP     | PCM        | Title                              |
|--------|--------|------------|------------------------------------|
| SCD-CR | #505   | CCCXCII    | Spectral Codec Claim Decomposition |
| GTM-CR | #506   | CCCXCIII   | Geodesic Tamper Metric             |
| CCC-CR | #507   | CCCXCIV    | Causal Codec Chain                 |
| SCS-CR | #508   | CCCXCV     | Spectral Composition Seal          |

## Pages
- `/spectral-pcm` — main FAM-SP showcase in kojie-tools
- `/geodesic-tamper-metric` — GTM-CR dedicated page
- `/causal-codec-chain` — CCC-CR dedicated page

## Components
- `SpectralSeal.tsx` — telemetry + HMAC receipt widget (mirrors AiGovernanceSeal pattern)

## Key design constraint
Show eigenvalue spectrum as visual bar chart (amplitude heights), characteristic polynomial as 16-char hex fingerprint only. Never show raw formulas or algorithm internals.

**Why:** User explicitly asked for "enough to experience without showing too much math."

## Stage
All four inventions: "Preparing" (not yet filed as of 2026-07-17).

## Next free
GP-#509, PCM-CCCXCVI
