---
name: FAM-GR GP-RTOS Core
description: Guardian Posse's own RTOS family — FreeRTOS MIT + PCM^RTOS governance baked in at kernel level, free across all verticals, certified upgrade path.
---

# FAM-GR: GP-RTOS Core

**GP range:** GP-#629–#632  
**PCM range:** PCM-DXVI–DXIX  
**Page:** `/gp-rtos` (GpRtosCore.tsx)  
**Patent exports:** PATENT_629–PATENT_632 (all stage: "preparing")

## Inventions

| ID | GP | PCM | Name |
|---|---|---|---|
| GRTN-CR | GP-#629 | PCM-DXVI | GP-RTOS Task Governance Node |
| GRMS-CR | GP-#630 | PCM-DXVII | GP-RTOS Memory Safety Governance |
| GRCM-CR | GP-#631 | PCM-DXVIII | GP-RTOS Compliance Manifest |
| GRSD-CR | GP-#632 | PCM-DXIX | GP-RTOS Sovereignty Declaration |

## Architecture

- **Free tier:** FreeRTOS MIT (unmodified kernel) + PCM^RTOS governance layer — no licensing fee
- **Certified tier:** Drop-in SafeRTOS (IEC 61508 SIL 3) or VxWorks (DO-178C) kernel — governance layer unchanged, no re-certification needed
- **Receipt format:** Identical on FreeRTOS, SafeRTOS, VxWorks — prior receipt chain remains valid after kernel swap
- **POSIX simulator:** Build-host testing already in existing testbed

## Verticals Covered (Free Tier)

- Nuclear: 10 CFR 73.54
- Drone/ISR: DO-178C DAL C (DAL A needs SafeRTOS)
- Maritime: IEC 61508 SIL 1-2 (SIL 3 needs certified kernel)
- OT/SCADA: IEC 62443-3-3 SR 1.1–SR 7.8
- Defense: MIL-STD-882E safety categories

**Why:** User explicitly requested "our own version of RTOS compliant to most verticals until we get a paid version." FreeRTOS MIT is the right base — already in testbed, zero licensing cost.

**How to apply:** When adding new RTOS-related pages, link to /gp-rtos as the canonical free-tier RTOS entry point. Certified kernel upgrade is always a SafeRTOS/VxWorks drop-in — governance layer never changes.
