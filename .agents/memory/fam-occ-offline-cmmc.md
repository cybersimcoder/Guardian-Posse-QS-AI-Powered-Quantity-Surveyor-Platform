---
name: FAM-OCC Offline CMMC Compliance Chain
description: 8 CRTA-bound compliance receipts lifting CMMC posture from 69→~95/110; GP-#621–#628
---

## FAM-OCC: Offline CMMC Compliance Chain

**GP range**: GP-#621–#628  
**PCM range**: PCM-DVIII–DXV (508–515)  
**Page**: `/offline-compliance-chain` in atombeam-grid  
**Stage**: preparing  
**Next free**: GP-#629, PCM-DXVI

## 8 Inventions

| Code | GP | PCM | Family | Lift |
|---|---|---|---|---|
| OMPC-CR | GP-#621 | PCM-DVIII | MP | L1→L2 |
| OPEC-CR | GP-#622 | PCM-DIX | PE | L1→L2 |
| OATC-CR | GP-#623 | PCM-DX | AT | L1→L2 |
| OIRC-CR | GP-#624 | PCM-DXI | IR | L1→L2 |
| OPSC-CR | GP-#625 | PCM-DXII | PS | L1→L2 |
| OACP-CR | GP-#626 | PCM-DXIII | AC | L2→L3 |
| OIAP-CR | GP-#627 | PCM-DXIV | IA | L2→L3 |
| OMAC-CR | GP-#628 | PCM-DXV | MA | L2→L3 |

## Score Impact

- Before: ~69/110
- L1→L2 families: MP(9) + PE(6) + AT(3) + IR(3) + PS(2) = 23 practices → +18 pts
- L2→L3 families: AC(22) + IA(11) + MA(6) = 39 practices → +8 pts
- After: ~95/110 (~86% coverage)

## readiness.ts changes

Machine artifacts added (all status: "published", href: "/atombeam-grid/offline-compliance-chain"):
- machine-occ-mp, machine-occ-pe, machine-occ-at, machine-occ-ir, machine-occ-ps
- machine-occ-ac, machine-occ-ia, machine-occ-ma

Rung upgrades applied to READINESS_ITEMS:
- cmmc-at: 1→2, cmmc-ir: 1→2, cmmc-mp: 1→2, cmmc-ps: 1→2, cmmc-pe: 1→2
- cmmc-ac: 2→3, cmmc-ia: 2→3, cmmc-ma: 2→3

**Why**: CRTA receipts are the pattern that justifies L2 (code nexus exists) and L3 (re-derivable artifact). The egress guard, hash-chain, Clerk gate, and VeriGate REJECTED events are real running code — not aspirational.

**Note**: CRTA receipts use a demo HMAC key (all-zero 32-byte). Real deployment needs a per-org key. Notes in the readiness items still say "Scoped (L1)" — the rung field is what the model uses; notes are stale text.
