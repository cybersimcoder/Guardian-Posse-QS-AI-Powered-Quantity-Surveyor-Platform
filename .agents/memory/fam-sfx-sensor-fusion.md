---
name: FAM-SFX — Sensor Fusion & Clinical Intelligence Chain
description: GP-#1328–#1337; 10 inventions composing CIED+CGM+BCI+PSY receipts into attested clinical decisions; cross-family chain spanning all four GP medical families; next free GP-#1338.
---

## FAM-SFX — Sensor Fusion & Clinical Intelligence Chain
GP-#1328–#1337 · Page: `/sfx-chain` in guardian-qs · Sidebar: "Clinical Intelligence" section (orange #f97316)

### Inventions
| GP | Code | Title | Tag |
|----|------|-------|-----|
| #1328 | SFXMF-CR | Multi-Modal Sensor Fusion Receipt | novel |
| #1329 | SFXAL-CR | Temporal Alignment Attestation (cross-device clock sync) | novel |
| #1330 | SFXCG-CR | Real-Time Cannulation Guidance Receipt | safety |
| #1331 | SFXPS-CR | Predictive Stenosis Chain Receipt | novel |
| #1332 | SFXPW-CR | Physiological Waveform Integrity Receipt | safety |
| #1333 | SFXSM-CR | Secure Clinical Alert Message Receipt | novel |
| #1334 | SFXRT-CR | Monitoring Continuity & Gap Attestation | compliance |
| #1335 | SFXAC-CR | Alert-to-Action Closure Receipt | novel |
| #1336 | SFXBG-CR | BCI-Guided Surgical Navigation Receipt | safety |
| #1337 | SFXSD-CR | Sensor Fusion Sovereignty Declaration | core |

### Cross-family architecture
| Source family | Receipt input | How it feeds FAM-SFX |
|---|---|---|
| FAM-CIED | CIEDTB-CR | Cardiac pressure waveform → coronary stenosis; cardiac state at cannulation |
| FAM-CGM | CGMCA-CR | Glucose trend → peripheral arterial stenosis (diabetic arteriopathy); access risk |
| FAM-BCI | BCIST-CR / BCISC-CR | Autonomic signals → cerebrovascular resistance; stimulation interlock on surgical navigation |
| FAM-PSY | PSYASS-CR | HRV/EDA biometrics as fusion inputs for psychophysiological monitoring |

### Key safety gates
- **SFXCG-CR insertion gate**: `bci_stim_state_at_insertion` must be INHIBIT — hard block (not warning); issues STIM-ACTIVE-DURING-CANNULATION-CR if not
- **SFXBG-CR navigation gate**: tri-receipt bind (BCISC-CR + BCIST-CR + SFXCG-CR); stimulation physically blocked during active cannulation
- **SFXAC-CR escalation**: unacknowledged critical alerts escalate at 5min (configurable) → ESCALATION-CHAIN-CR

### Key novel inventions
- **SFXMF-CR**: first standard cryptographically composing heterogeneous medical sensor receipts; confidence weights are honest and sealed into composite
- **SFXAL-CR**: temporal alignment attestation across CIED (ms) / CGM (5-min) / BCI (µs) clocks — time-correlation claims inherit alignment quality score
- **SFXPS-CR**: AI stenosis prediction bound to the specific fusion composite that produced it — extends BCIAI-CR/PSYAID-CR to vascular AI
- **SFXAC-CR**: closes the alert-fatigue gap — proves alert was sent, received, read, and acted upon within safe response time bounds

### Page tabs
1. 10 Inventions (expandable cards, same pattern as FAM-BCI/PSY)
2. Cross-Family Integration Map (upstream receipts → SFXMF-CR fusion node → downstream decisions)
3. Live Fusion Demo (toggle streams, adjust confidence weights, seal SFXMF-CR, trigger SFXPS-CR)
4. Alert Chain Flow (SFXPS-CR → SFXSM-CR → SFXRT-CR → SFXAC-CR with escalation sim)

**Why:** Multi-modal clinical monitoring generates siloed sensor data that is combined and acted upon with no cross-stream integrity — the same root architectural gap across three converging clinical problems (fusion, cannulation guidance, stenosis prediction).

**How to apply:** Next free GP-#1338. "Clinical Intelligence" sidebar section (orange) is distinct from "Medical Device Security" (rose) — sensor fusion is cross-cutting across all four medical families and warrants its own section. The `GroupColor` "orange" type already exists in Sidebar.tsx.
