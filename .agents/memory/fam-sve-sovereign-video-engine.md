---
name: FAM-SVE Sovereign Video Engine
description: GP-#1964–#1973; novel codec whose core invention is the Compression Posture Score (CPS, 0–100) per tile driving all bit-allocation decisions.
---

# FAM-SVE — Sovereign Video Engine

**GP range:** GP-#1964–#1973  
**Patent applications:** PATENT_1900–PATENT_1909 (stage: preparing)  
**Patent NP:** GP-NP-144 (preparing)  
**TOTAL_INVENTIONS:** 972 (as of this session)  
**Next free GP#:** GP-#1974

## Core novel idea

Compression Posture Score (CPS, 0–100) per 64-byte tile, derived from four signals:
entropy (unique adjacent byte pairs), repetition (run-length ratio), range spread
(max−min byte value), and zero density. CPS drives ALL bit-allocation decisions — no
uniform DCT. High-CPS tiles skip or quantize; low-CPS tiles route lossless. No prior
codec (H.264, H.265, AV1, VP9) uses posture as the primary bit-allocation input.

## Inventions

| Code | GP#    | Name                              |
|------|--------|-----------------------------------|
| SVEA | #1964  | Sovereign Video Engine Aggregator |
| SVEB | #1965  | Compression Posture Scorer        |
| SVEC | #1966  | Sovereign Bit Allocator           |
| SVED | #1967  | Adaptive GOP Governor             |
| SVEE | #1968  | Lossless Posture Path             |
| SVEF | #1969  | Power Budget Aware Encoder        |
| SVEG | #1970  | Transport-Aware Recovery Chain    |
| SVEH | #1971  | Sovereign Decode Verifier         |
| SVEI | #1972  | Economy-Mode Compressor           |
| SVEQ | #1973  | Convergence Receipt (terminal)    |

## Files

- `artifacts/atombeam-grid/src/lib/sovereignVideoEngine.ts` — full engine implementation
- `artifacts/atombeam-grid/src/pages/SovereignVideoEngine.tsx` — full UI
- `artifacts/atombeam-grid/src/pages/__tests__/SovereignVideoEngine.smoke.test.tsx` — unit + smoke tests
- `artifacts/api-server/src/routes/sve.ts` — API routes (POST /api/sve/encode, GET /api/sve/modes, GET /api/sve/spec)
- `artifacts/atombeam-grid/src/lib/patent.ts` — PATENT_1900–PATENT_1909 JSDoc blocks

## Wiring

- App.tsx route: `/sovereign-video-engine` → `<SovereignVideoEngine />`
- API index.ts: `router.use("/api/sve", sveRouter)`
- Patent.ts: TOTAL_INVENTIONS updated from 962 → 972; next free GP-#1974

## Key API novel claims

- CPS as primary codec input (no prior art)
- Power budget (watts) as first-class encoding parameter (no prior art in H.264/H.265/AV1/VP9)
- Monetary cost ($/GB) as a first-class codec input — Economy Mode
- Per-tile lossless/lossy mixing with cryptographic proof of path taken
- CRTA-sealed decode verifier that rejects content before decode pipeline runs
