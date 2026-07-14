---
name: FAM-ND OT Network Defense
description: GP-#218–#221 (NDR-CR/DMZ-CR/EWT-CR/ZEF-CR), PCM-CIX–CXII; next free patent# 222, next free PCM roman CXIII.
---

## Four innovations — patent.ts ceiling raised to #221

| Code | PCM | GP-# | What it seals | MITRE |
|---|---|---|---|---|
| NDR-CR | PCM-CIX  | #218 | OT protocol function code allowlist — unauthorized FC chained | T0869 |
| DMZ-CR | PCM-CX   | #219 | DMZ host config hash vs baseline — drift + unexpected services chained | T0866 |
| EWT-CR | PCM-CXI  | #220 | East-west flow vs approved pair matrix — lateral movement chained | T0812 |
| ZEF-CR | PCM-CXII | #221 | Outbound volume vs exfiltration fence threshold — exfil suspected chained | T0884 |

## Numbering ceiling (both tracks)
- patent.ts: last = #221 → **next free = #222**
- pcmTestbed.ts roman: last runner = PCM-CVIII (Sprint 17) → **next free = PCM-CXIII (113)**

## Files
- `src/lib/pcmOtNetworkDefense.ts` — all 4 WebCrypto HMAC receipt implementations
- `src/pages/OtNetworkDefense.tsx` — page at /ot-network-defense
- `src/lib/patent.ts` — PATENT_218–221 appended
- `src/App.tsx` — route wired
- `src/components/Header.tsx` — nav entry in chains group after OT Compliance L2
- `src/pages/NeurPacHowItWorks.tsx` — FAM-ND entry in FAMILY_GROUPS after FAM-AC

## Page architecture (same tone as OT Compliance L2)
- Hero: "Proving the attack happened — not just that the zone was configured correctly before it."
- 4-attack-vector problem statement (protocol anomaly, DMZ drift, lateral movement, exfiltration)
- Chain flow diagram: NDR-CR → DMZ-CR → EWT-CR → ZEF-CR → ACM-BR bridge
- Live demo: 4 scenarios (clean, protocol anomaly, lateral move, exfiltration) — all in browser WebCrypto
- MITRE ATT&CK for ICS technique → receipt mapping table (T0869, T0866, T0812, T0884, T0814)
- Expandable innovations table (HMAC math, theorems, standards)
- Footer CTAs to OT Compliance L2, ZeroClaw, SCADA Chain, Authority Continuity, Guardian Posse QS

**Why:** Segmentation posture and configuration anchors don't capture in-flight attack traffic evidence. FAM-ND closes the evidence gap with HMAC receipts that bind at the exact tick of the attack event.
