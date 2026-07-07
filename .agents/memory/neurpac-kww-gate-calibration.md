---
name: NeurPac KWW gate calibration
description: KWW temporal norm gate constants, cold-start sentinel pattern, and Toben SDK proxy wiring for the C2 demo.
---

## Rule
- `KWW_TAU_MS = 10_000` in BOTH `artifacts/api-server/src/routes/neurpac-c2.ts` AND `artifacts/atombeam-grid/src/pages/NeurPacC2Demo.tsx`
- `thetaMax = 96` in both files
- At 700 ms stream rate: threshold ≈ 84.7 → admits all NORM 55–65 frames. Only drops below 55 after >5 s idle.
- `KWW_BETA = 0.75` — do not change without re-validating admitted NORM range.

## Cold-start sentinel
- `serverPcm.lastEncodeMs` initialized to `0` (not `Date.now()`).
- Inside `pcmEncode()`: `const dtMs = serverPcm.lastEncodeMs === 0 ? 700 : Date.now() - serverPcm.lastEncodeMs`
- This is the ONLY cold-start mechanism — do NOT add route-handler priming on top (creates race).

## Worn formula
- `worn = patterns[idx] >= 5 && patterns[idx] > 2.0 * avgUse`
- `avgUse = totalUses / CODEBOOK_SIZE` where `totalUses = patterns.reduce(sum)`
- Prevents first-use false-worn (normWear=1.0 after only 1 hit in empty codebook).
- Apply identically in both server route and browser surrogate.

## Residual normalization
- `residual = ((hw ^ (seq & 0x1F)) % CODEBOOK_SIZE) / CODEBOOK_SIZE`
- The `% CODEBOOK_SIZE` before divide is required — without it residual exceeds 1.0.

## Toben SDK proxy
- `TOBEN_SDK_URL` env var (shared) → `https://sdk.toben.io/neurpac`
- Wired inline in the encode route handler (no separate adapter import needed from api-server).
- Falls back to surrogate silently on any fetch error.
- When live: response annotated with `tobenLive: true`, `codebookId: "toben-c2-live"`.

**Why:** τ=2000 caused every frame REJECTED (even 800 ms jitter drops threshold below NORM 55). τ=10000 keeps threshold high at any realistic stream rate while still gating on genuine >5 s stale frames.
