---
name: NeurPac innovations #29–#33
description: Five new PCM C2 innovations implemented in neurpac-c2.ts (server) and NeurPacC2Demo.tsx (browser). Portfolio count bumped 28→33.
---

## Inventions added (all stage:"preparing")

| # | Name | Impl | Key facts |
|---|------|------|-----------|
| #29 | PCM-XIV Biometric-Bound PUF Evolution | server+browser | Browser captures IKI; consistency≥0.5 + ≥10 keystrokes → bound; deriveBiometricPUFKey(deviceId, biometricHash) = HMAC(biomHash, basePUFKey) |
| #30 | PCM-XIII Adversarial NORM Drift Detection | server | normWindow[] rolling 20; linear slope; alert when slope > 0.5 NORM/frame |
| #31 | Cross-Node CRTA Consensus (Swarm C2) | server endpoint | POST /neurpac/c2/consensus; Merkle root over crtaTags[]; quorum M-of-N |
| #32 | Rules-of-Engagement Auto-Compliance | server | 3 rules: ROE-1 threat>0.80, ROE-2 alt<500m, ROE-3 linkHz<6; BLOCK overrides verdict to REJECTED |
| #33 | Leap A Online Codebook Seeding | server | SEED_THRESHOLD=20; missionSeedStatus() returns topK=10 patterns; ready flag after 20 frames |

## Integration points

- `biometricHash` sent in POST body by browser (from `bioHashRef.current`)
- All 5 fields returned in every encode response: `normDriftScore`, `normDriftAlert`, `roeCompliance`, `missionSeed`, `biometricBound`
- Demo §7 = biometric typing challenge UI; §8 = drift sparkline + meter; §9 = consensus + RoE + seed side-by-side

## Patent count lockstep surfaces
- `Home.tsx` stat row: `'33'` inventions
- `Home.tsx` disclaimer: `#01–#33`
- `VerigateSolution.tsx`: `33 applications · July 2026`
- `NeurPacC2Demo.tsx §7` explainer: "Patent claim basis: Innovation #29"

**Why:** Adding any more innovations must update ALL 4 surfaces in lockstep to avoid drift.

## Consistency note
Back-to-back curl encode calls (dt≈0ms) produce REJECTED from KWW gate — this is correct, not a bug. The gate only admits frames with realistic inter-frame gaps.
