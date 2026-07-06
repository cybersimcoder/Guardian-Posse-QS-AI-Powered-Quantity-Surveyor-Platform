---
name: NeurPac PCM orchestration library
description: Architecture and design decisions for @workspace/neurpac-pcm — PCM Geometric Math Card orchestration layer wiring 8 PCM innovations onto the NeurPac codec.
---

## Architecture

`lib/neurpac-pcm/` — 7-file TypeScript library, no artifact dependency.

- `src/types.ts` — all shared types; NeurPac compat interfaces (not imported from artifact)
- `src/pcm-card.ts` — `PCMGeometricCard` hardware interface + `PCMSurrogateCard` (runs today without hardware)
- `src/innovations.ts` — 8 innovation modules: `WearOracle`, `PhaseCoherence`, `PUFKeyManager`, `EvolutionEngine`, `NormBinder`, `AnalogCodec`, `GeodesicTileNetwork`
- `src/orchestrator.ts` — `NeurPacPCMOrchestrator` + 3 factories: `createSurrogateOrchestrator`, `createHumanoidOrchestrator`, `createDataCenterOrchestrator`

## Key decisions

**Why:** NeurPac types are re-defined in this lib (not imported from artifact) — artifacts must not be lib dependencies; keep in sync with `artifacts/atombeam-grid/src/data/atombeamAdapter.ts`.

**PCMSurrogateCard.updatePhaseCoherenceState** must NOT override `lastUpdateMs` with `Date.now()` — the caller controls the timestamp. If you add hardware impls, same rule applies.

**Pipeline order (all enabled):** PCM-VIII (tile route) → PCM-II (phase coherence) → NeurPac encode → PCM-VII (analog) → PCM-VI (norm binding + PCM-IV PUF key) → emit. Post-encode async: PCM-I (wear) + PCM-V (evolution observe/commit).

**Test coverage:** 24/24 vitest tests in surrogate mode. Run: `pnpm --filter @workspace/neurpac-pcm run test`.

**Hardware swap-in:** Replace `PCMSurrogateCard` with a real `PCMGeometricCard` impl and pass it as `cardOverride` to `NeurPacPCMOrchestrator`. No other code changes needed.
