---
name: NeurPac well telemetry mission profile
description: Groundwater-well pressure/flow profile added to the NeurPac testbed; the honest boundary between "architecture fit" and "deployed" for this use case.
---

Added a fifth mission profile ("Groundwater Well Telemetry": wellId/pressurePsi/flowGpm/waterLevelFt/valveState/wellStatus) to `NeurPacTelemetry.tsx` alongside Link16/UAS/C2/Fusion — same real codec + CRTA chain + VeriGate gate, just a new synthetic generator + codebook entries in `NP_CODEBOOK`.

**Why:** the user wants to fuse AtomBeam's NeurPac PCM (compaction) with Guardian Posse's VeriGate (integrity/attestation) for a nuclear-customer well-sensor (pressure/flow) scenario. These are already fused today at the CRTA tag level (PCM-VI norm-binding) — nothing new to build there. The gap is real ingest (HART/Modbus from a wellhead), a codebook actually tuned on real well-signal distributions, and edge-side CRTA binding — none of which exist yet. Grounding fact: groundwater monitoring wells with pressure/flow instrumentation are a real, already-modeled part of the nuclear D&D vertical (see `kojie-tools` `GroundwaterDoseModel.tsx`), so this isn't a stretch narrative.

**How to apply:** when asked to push this further toward "done deployment," the correct honest framing is always "proven architecture pattern, not yet run against a live wellhead" — same two-tier claim structure used elsewhere in this codebase (`verification-claims-honesty.md`). Never let the demo's realism imply a live sensor feed. When adding a new profile: update `NP_CODEBOOK`, `MissionId` union, `PROFILES` array, and the three "N mission profiles" copy sites (header paragraph, What-to-Expect dialog, file docstring) together — they drift independently.
