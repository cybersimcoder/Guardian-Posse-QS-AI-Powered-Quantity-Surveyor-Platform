---
name: FAM-C2 + FAM-C2X VeriGate C2 Platform Connection Chain
description: GP-#1005–#1014 (original FAM-C2) + GP-#1045–#1054 (FAM-C2X offline/on-prem extension); score raised 84%→91%
---

## FAM-C2 — Original Chain (GP-#1005–#1014)
Receipt types: C2CN/C2OP/C2IA/C2SC/C2PQ/C2BV/C2AE/C2ME/C2OF-CR

Sub-scores:
- CA-3 Online C2: 90%
- SC-8 PQ Chan: 97%
- SC-7 Boundary: 92%
- AU Audit Chain: 97% (raised by C2OA-CR)
- AC-17 Session: 90%

## FAM-C2X — Offline & On-Prem Extension (GP-#1045–#1054, PCM-CXVIII→CXXVII)
Closes four structural gaps that held the score at 84%:

| Receipt | GP# | PCM | Closes |
|---|---|---|---|
| C2OB-CR | #1045 | CXVIII | Pre-computed 24h epoch anchor buffer — "no real-time chain epoch" gap |
| C2KM-CR | #1046 | CXIX | OCSP-stapled offline CRL (RFC 6960) — "no live revocation checking" gap |
| C2OA-CR | #1047 | CXX | HMAC offline audit chain via pre-derived key schedule |
| C2GW-CR | #1048 | CXXI | Air-gap window governance — auto-POAM on window overage |
| C2RC-CR | #1049 | CXXII | Reconnect continuity proof — covers entire offline window |
| C2OD-CR | #1050 | CXXIII | Offline device roster (IA-3 for air-gapped nodes) |
| C2FI-CR | #1051 | CXXIV | Firmware integrity baseline — 30-min check interval |
| C2SP-CR | #1052 | CXXV | Hourly state snapshots during offline (CP-9) |
| C2OV-CR | #1053 | CXXVI | Embedded offline verifier CLI at C2 node |
| C2SD2-CR | #1054 | CXXVII | Closing summary receipt on reconnect |

## Updated Sub-scores After FAM-C2X
- CA-3 On-Prem: 88% → 95%
- IA-3 Device Auth: 88% → 93%
- AU Audit Chain: 95% → 97%
- Evid Delivery: 93% → 96%
- Offline/Air-Gap: 78% → 94%
- On-Prem Mgmt (new): 91%
- Air-Gap Gov (new): 92%
- **Overall: 84% → 91%**

## Honest Ceiling
91% — remaining 9% requires:
- Formal JITC certification (live DoD testing program)
- NSA Type 1/Type 2 cryptographic device approval
- CDS authorization for SIPRNET/JWICS classified networks
These are process/certification boundaries, NOT technical ones.

## Status
- ComplianceHub entry: `id: "verigate-c2"`, `status: "active"`, `score: 91`
- Next free GP: #1055
- Next free PCM: CXXVIII
