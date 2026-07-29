---
name: FAM-NDP Nuclear D&D Pi + FAM-DFI DOE Facility Intelligence
description: GP-#1408–#1427 — 20 inventions across two families; nuclear radiation/contamination monitoring Pi + DOE facility OT/environmental intelligence Pi; each has a domain-specific install script and JSONL training pack.
---

## GP Ranges
- FAM-NDP: GP-#1408–#1417 (10 inventions). Next after: GP-#1418 (consumed by FAM-DFI).
- FAM-DFI: GP-#1418–#1427 (10 inventions). Next free: GP-#1428.

## FAM-NDP Patent Codes (Nuclear D&D Pi Deployment Chain)
- NDPRA  GP-#1408 — Radiation Area Monitor Receipt (10 CFR 835.901)
- NDPCS  GP-#1409 — Contamination Survey Spatial Anchor (MARSSIM / 10 CFR 835.1202)
- NDPWP  GP-#1410 — Waste Package Chain of Custody (10 CFR 61.55)
- NDPFS  GP-#1411 — Free Release PCM^RTOS Gate (10 CFR 835.1002, 0.3 Bq/g threshold)
- NDPCA  GP-#1412 — Criticality Monitoring Attestation (ANSI/ANS-8.1 + 10 CFR 70.24)
- NDPAI  GP-#1413 — SpiderClaw Local AI Dose Projection Receipt (10 CFR 20.1201)
- NDPNC  GP-#1414 — NRC 10 CFR Auto-Citation Mapper
- NDPRS  GP-#1415 — Remediation Milestone Receipt Chain (10 CFR 50.83)
- NDPOF  GP-#1416 — Offline Field Survey Protocol (PMNOL queue, RF-denied areas)
- NDPSD-CR GP-#1417 — Sovereignty Descriptor (FAM-NDP)

## FAM-DFI Patent Codes (DOE Facility Intelligence Chain)
- DFICA  GP-#1418 — Controlled Area Access Receipt (DOE Order 473.3)
- DFIOT  GP-#1419 — OT Network Anomaly Attestation (NERC CIP-007-6 + DOE 205.1C)
- DFIEE  GP-#1420 — Environmental Emission Chain (DOE Order 450.2)
- DFITM  GP-#1421 — Temperature/Humidity Monitoring Receipt (10 CFR 50.65)
- DFIPM  GP-#1422 — Power Grid Load Monitoring Receipt (NERC CIP-002)
- DFIBB  GP-#1423 — Backup Power State Attestation (DOE Order 420.1C Ch.8)
- DFICL  GP-#1424 — CUI Data Localization Receipt (32 CFR 2002)
- DFICM  GP-#1425 — CMMC L2 Continuous Monitoring Receipt
- DFIDR  GP-#1426 — DOE Order 473.3 Physical Security Receipt
- DFISD-CR GP-#1427 — Sovereignty Descriptor (FAM-DFI)

## Files Built
- `artifacts/api-server/src/routes/pi-nuclear-doe.ts` — all FAM-NDP + FAM-DFI API routes
- `artifacts/api-server/src/routes/index.ts` — piNuclearDoeRouter registered
- `artifacts/api-server/src/app.ts` — PI_WRITE_PATHS_RE expanded to include pi-nuclear/* and pi-doe/* POST paths
- `artifacts/api-server/src/routes/kojie-hub.ts` — 4 new Pi install scripts (nuclear-dnd, doe-facility, ot-sensor, sfp-guardian) + training pack endpoint
- `artifacts/api-server/src/data/training-packs/nuclear-dnd.jsonl` — 10 Q&A pairs NRC 10 CFR regulations
- `artifacts/api-server/src/data/training-packs/doe-facility.jsonl` — 10 Q&A pairs DOE Orders + NERC CIP
- `artifacts/api-server/src/data/training-packs/ot-security.jsonl` — 10 Q&A pairs OT/ICS security
- `artifacts/guardian-qs/src/pages/KojieHub.tsx` — Pi Deploy Center section with 6 Pi types, DeployCard component, Training Data Hub

## Pi Deploy Center Structure in KojieHub
1. General Fleet — FAM-PMN (Pi1, Pi2) — amber
2. Nuclear D&D Monitor — FAM-NDP:
   - nuclear-dnd Pi (radiation + contamination) — red
   - sfp-guardian Pi (SFP temp/level/flux, 15s poll) — orange
3. DOE Facility Intelligence — FAM-DFI:
   - doe-facility Pi (OT monitoring + env sensors) — blue
   - ot-sensor Pi (passive tcpdump Modbus/DNP3/IEC61850) — violet
4. Training Data Hub — 3 JSONL packs downloadable

## Auth Pattern
Same as FAM-PMN: all Pi POST endpoints bypass Clerk via `Authorization: Bearer ${KOJIE_API_KEY}`. PI_WRITE_PATHS_RE covers pi-nuclear/* and pi-doe/* write paths.

## Training Pack Endpoint
`GET /api/kojie/training-pack/:domain` — serves JSONL from `src/data/training-packs/`. Requires normal Clerk auth (downloaded from Hub UI only). Headers: X-GP-Training-Domain, X-GP-Training-Lines, X-GP-Patent-Family.

## Key Regulatory Mappings Verified
- NDPRA correctly cites 10 CFR 835.901 for >5 mrem/hr, 835.902 for >100, 835.903 for >500
- NDPCS flags REMEDIATION_REQUIRED when > 5000 dpm/100cm² (10 CFR 835.1202 Table 2)
- NDPFS gate: avgBqG ≤ 0.3 AND doseRate ≤ 0.1 mrem/hr for approval (10 CFR 835.1002)
- DFICA cites DOE Order 473.3 on every access event
- DFIOT cites NERC CIP-007-6 on every OT anomaly

**Why:**
Each Pi deploy type needs real regulatory citations in its receipts to be useful in NRC/DOE audits — the auto-citation mapper is the core invention (NDPNC). Training packs keep the AI model current on the domain; they need to live adjacent to the Pi install scripts so operators have both in one place.
