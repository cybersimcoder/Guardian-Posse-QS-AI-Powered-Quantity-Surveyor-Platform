---
name: FAM-DAC Drone Autonomous Communications Chain
description: 8-invention drone comms patent family (GP-#1203–#1210) — doubles FAM-DRG with full communications sovereignty layer
---

## FAM-DAC — Drone Autonomous Communications Chain (GP-#1203–#1210)
8 inventions that seal every link in the autonomous drone communications stack.

- DACML (GP-#1203): Mesh Link Sovereignty — bilateral receipt before any data/command exchange; missing → LINK-UNAUTH-CR
- DACHS (GP-#1204): Handshake Chain — epoch-chained session handshake; stale > 1 epoch → HANDSHAKE-STALE-CR, replay-proof
- DACRF (GP-#1205): RF Band Attestation — seals band_id + tx_power_dBm + freq per epoch; band-hop must receipt within 200ms or BAND-UNAUTH-CR
- DACRH (GP-#1206): Relay Handoff Chain — delegating + receiving nodes co-seal; single-side → RELAY-UNAUTH-CR → flags DRSW-CR
- DACJR (GP-#1207): Jamming Response Chain — seals jammer sig + freq-hop seq + SNR within 500ms; machine-verifiable EW evidence
- DACSS (GP-#1208): Spectrum Sovereignty — fleet authority seals allocation vs actual usage; SPECTRUM-BREACH-CR freezes transmit auth
- DACAC (GP-#1209): Air-to-Command Comms — bilateral uplink/downlink per packet epoch; CMD-UNAUTH-CR → action quarantined in DRGR-CR
- DACSD (GP-#1210): Service Declaration — 7 roots → Merkle root · dual ML-DSA-65 co-sig (fleet_authority + GP_platform)

**Why novel:** FAM-DRG covers drone operations (swarm auth, BVLOS, vessel launch). FAM-DAC covers the communications layer — every RF link, handshake, relay, and spectrum usage is now cryptographically receipted. No prior standard specifies per-link drone comms receipts.

Standards: STANAG 4586 · MIL-STD-1553B · FAA Part 107/BVLOS · FCC Parts 15/97/107 · ITU Radio Regs · NSA CNSA 2.0 · EO 14110

## Cross-references
- FAM-DRG (GP-#485–#488): Drone operational governance (DACAC references DRGR-CR)
- FAM-ISR (GP-#497–#500): ISR intelligence chain
- FAM-DAC doubles FAM-DRG with comms layer

Next free GP#: GP-#1219 (after FAM-CTF GP-#1211–#1218)
