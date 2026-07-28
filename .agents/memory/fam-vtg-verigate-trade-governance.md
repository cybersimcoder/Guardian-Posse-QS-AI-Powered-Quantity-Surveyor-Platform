---
name: FAM-VTG VeriGate Trade Governance Chain
description: 10-invention chain formalizing the GP × VCG integration — GP-#1368–#1377; PCM^RTOS on hot path; win rate evidence chain
---

# FAM-VTG VeriGate Trade Governance

**GP-#1368–#1377** · Next free: **GP-#1378**

## Inventions
| GP #  | Code      | Title                           |
|-------|-----------|---------------------------------|
| #1368 | VTGPP     | Platform Posture Receipt        |
| #1369 | VTGPL     | Policy Gate Receipt             |
| #1370 | VTGRK     | Risk Gate Receipt               |
| #1371 | VTGPR     | Provenance Receipt              |
| #1372 | VTGSC     | Signal Compression Receipt      |
| #1373 | VTGAI     | AI Consensus Attestation        |
| #1374 | VTGOF     | Offline Trade Cache Receipt     |
| #1375 | VTGPQ     | Post-Quantum Trade Receipt      |
| #1376 | VTGWR     | Win Rate Evidence Chain         |
| #1377 | VTGSD-CR  | VTG Sovereignty Declaration     |

## Files
- `artifacts/guardian-qs/src/pages/VcgTradeGovernance.tsx` — FAM-VTG hub at `/vcg-trade-governance`
- `artifacts/atombeam-grid/src/pages/VcgSupercharge.tsx` — updated Rev 2.0 (2026-07-28) with formal GP numbers in §2/§4/§8

## Chain relationship
- FAM-VTG **nests inside** FAM-SC2: VTGSD-CR session root is one input to SC2SD-CR (GP-#1263) epoch root
- SC2VG-CR (GP-#1259) is the bridge receipt; FAM-VTG governs the internals of every trade decision inside that bridge
- bridgeHash = sha256(VTGPP ∥ VTGPL ∥ VTGRK ∥ VTGPR ∥ VTGSC ∥ VTGAI ∥ VTGOF ∥ VTGPQ ∥ VTGWR ∥ epoch)

## PCM^RTOS connection (justified)
- **VTGPP**: PCM^RTOS posture (4 nodes: encoder, decoder, signal ingest, risk gate) evaluated as a precondition before each trade batch — degraded node escalates trade risk tier before execution
- **VTGSC**: PCM^RTOS codec compresses Finnhub/FRED streams before scoring; receipt proves signal is bit-for-bit identical post-decompress

## Four-angle coverage
- **Partner adoption**: formal API instrumentation spec with 5-step integration sequence; VTGPQ + VTGPR are RFP-citable capabilities
- **Investor story**: VTGWR makes win rate a cryptographic claim re-derivable from chain, not from dashboard
- **Competition/grant**: FAM-GGA dissent receipts (VTGAI) satisfy NIST AI RMF Govern 1.1 + Manage 1.3; CMMC L2 bridge enables federal fund programs
- **Trade performance**: VTGSC lowers bandwidth 40–65%; VTGOF prevents ungoverned fallback trades during connectivity disruption

## Sidebar / routing
- Sidebar entry: "VCG Trade Governance" → `/vcg-trade-governance` (TrendingUp icon), added after "SpiderClaw™ V2" in SpiderClaw section
- Route registered in App.tsx

**Why:** SC2VG-CR was one bridge receipt. FAM-VTG formalizes the 10 inventions that make the internals of that bridge patent-defensible and VCG win-rate claims auditor-grade.
