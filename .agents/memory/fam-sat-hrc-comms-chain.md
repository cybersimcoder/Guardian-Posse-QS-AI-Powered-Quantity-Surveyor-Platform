---
name: FAM-SAT + FAM-HRC + CommsChainHub
description: Satellite and humanoid robot comms patent families + /comms-chain hub page tying all three comms families together
---

## FAM-SAT — Satellite Communications Chain (GP-#1179–#1186)
8 inventions: SATBC / SATDI / SATTM / SATIL / SATPF / SATQV / SATMT / SATSD-CR
- SATBC: beam control chain (uplink/downlink command receipts)
- SATDI: Doppler integrity chain (ephemeris-bound, SPOOF-CR on >3σ deviation)
- SATTM: telemetry manifest chain (HK frames bound to SATBC epoch)
- SATIL: interlock loop (safe-mode → signed clearance before recovery command)
- SATPF: payload frame governance (CRTA per frame_id + sensor_state + epoch)
- SATQV: ground station QA chain (OPEN-CR blocks mission downlinks)
- SATMT: unified contact-window Merkle root (all 5 sub-chains)
- SATSD-CR: dual ML-DSA-65 co-sig (mission operator + GP)

Standards: CCSDS 350.0-G-3 · ITU-R S.1540 · ITAR Part 121 · 47 CFR Part 25 · NSA CNSA 2.0 · EO 14028

## FAM-HRC — Humanoid Robot Communications Chain (GP-#1187–#1194)
8 inventions: HRBC / HRSI / HRIL / HRCP / HRPF / HRQV / HRMT / HRSD-CR
- HRBC: body control chain (joint commands → actuator feedback receipts)
- HRSI: sensor integrity chain (fused frame bound to vision + proprioception + haptic)
- HRIL: interlock loop (E-stop → signed clearance; unsigned = BLOCK-CR)
- HRCP: command protocol chain (human intent → operator_id_hash + confidence sealed)
- HRPF: perception frame governance (CRTA per frame_id + raw_hash + model_version_hash)
- HRQV: QA verification chain (OPEN-CR suspends autonomy until technician attestation)
- HRMT: unified deployment Merkle root (all 5 sub-chains)
- HRSD-CR: dual ML-DSA-65 co-sig (facility operator + GP)

Standards: ISO 10218-1/2 · IEC 62061 · ISO/TS 15066 · EU AI Act Annex I · NIST AI RMF · ANSI/RIA R15.06

## CommsChainHub page
- Route: /comms-chain in atombeam-grid
- File: artifacts/atombeam-grid/src/pages/CommsChainHub.tsx
- Nav: Header.tsx Platform Specs group alongside Linac and Nuclear Telemetry
- Covers all three families: FAM-LCC (cyan) + FAM-SAT (teal) + FAM-HRC (lime)
- 3-column FamilyPanel layout with invention accordions + chain flow + standards + cross-links
- Next free GP#: GP-#1195

**Why:** Satellite and humanoid robot comms both share the same gap as linac — multiple independent telemetry streams with no unified session receipt. Same CRTA→Merkle→SD-CR pattern applied to each domain.
