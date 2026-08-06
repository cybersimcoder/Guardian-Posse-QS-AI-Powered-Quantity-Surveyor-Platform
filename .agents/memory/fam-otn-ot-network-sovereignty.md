---
name: FAM-OTN OT Network Sovereignty
description: 10-receipt IEC 62443 bridge for nuclear/industrial OT; GP-#1934–#1943; GP-NP-102; TOTAL_INVENTIONS=942
---

# FAM-OTN — OT Network Sovereignty

**GP-#1934–#1943 · PATENT_1870–PATENT_1879 · GP-NP-102 · § 119(e)**

**TOTAL_INVENTIONS after this family: 942**  
**Next free GP-#: 1944**  
**Next free GP-NP: 103**

## 10 Receipts

| Abbrev | GP-# | Title |
|--------|------|-------|
| OTNZ-CR | #1934 | Zone Definition — IEC 62443 zone+conduit topology sealed at commissioning |
| OTNC-CR | #1935 | Conduit Control — SL-C vs SL-T per conduit; SL_GAP sealed if below target |
| OTNA-CR | #1936 | Asset Inventory — PLC/HMI/historian/DCS/RTU/IED with firmware hash |
| OTNP-CR | #1937 | Patch Exemption — CVE waiver + compensating control + expiry |
| OTNV-CR | #1938 | OT Vulnerability Risk — contextual CVE score vs CVSS base; networkReachable flag |
| OTNI-CR | #1939 | Incident Isolation — zone isolation + SL-impact + SDRQ-CR quarantine tag |
| OTNR-CR | #1940 | Remote Access — NERC CIP-005 R4; command log hash per session |
| OTNS-CR | #1941 | Safety System Bridge — SIS segregation from process control; IEC 61511 |
| OTNF-CR | #1942 | Field Device Firmware — PLC/RTU/IED firmware at commissioning; OT FRSH-CR |
| OTNH-CR | #1943 | OT Network Head — IEC 62443 FL-3 audit record; feeds CMOA-CR |

## Architecture Notes

- OTNF-CR is the field-device equivalent of FRSH-CR (FAM-FRS) — for devices that can't run standard agents
- OTNP-CR patch exemptions chain forward from OTNA-CR baseline; expired OTNP-CR = CMOD-CR drift at next CMO check
- OTNV-CR contextual scoring prevents false-alarm patching emergencies from IT-centric scanners on OT networks
- OTNS-CR seals IEC 61511 SIS segregation — life-safety requirement made cryptographically provable
- OTNH-CR feeds into CMOA-CR as the OT contribution to the unified CMOH-CR audit package

## Purdue Model Coverage

- Level 0 (Field): OTNF-CR + OTNA-CR
- Level 1 (Control): OTNZ-CR + OTNC-CR
- Level 2 (Supervisory): OTNR-CR + OTNI-CR
- Level 3 (Operations): OTNV-CR + OTNP-CR
- SIS Layer: OTNS-CR
- Audit: OTNH-CR → CMOA-CR

## UI

- Route: `/ot-network-sovereignty`
- Page: `artifacts/atombeam-grid/src/pages/OTNetworkSovereignty.tsx`
- Features Purdue model level diagram + per-level receipt coverage

**Why:** Nuclear, DOE, and NERC CIP verticals require IEC 62443 evidence. Without FAM-OTN, the sovereign stack covers IT/cloud compliance but stops at the OT boundary. OTNH-CR closes the OT gap and feeds into CMOH-CR for a unified submission.
