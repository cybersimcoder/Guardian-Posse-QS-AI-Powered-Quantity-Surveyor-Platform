---
name: FAM-GRD Grid Sovereignty Chain
description: GP-#1523–#1532 — 10-invention chain; NERC CIP, FERC Orders 2222/693/887, IEC 62443, IEEE 1547/2030, ISO 15118; next free GP-#1533
---

## FAM-GRD — Grid Sovereignty Chain (GP-#1523–#1532)

**Why:** User asked for Grid Sovereignty alongside FAM-AIT as the second new chain.

**Inventions:**
- GRDAM-CR GP-#1523 Advanced Metering Integrity Receipt (AMI tamper-proof per 15-min cycle)
- GRDDM-CR GP-#1524 DER Governance Receipt (distributed energy resource dispatch)
- GRDMG-CR GP-#1525 Microgrid Sovereignty Receipt (islanding proof)
- GRDSC-CR GP-#1526 SCADA Command Attestation (replay-protected grid commands)
- GRDV2-CR GP-#1527 V2G Integrity Receipt (ISO 15118-20 vehicle-to-grid)
- GRDES-CR GP-#1528 Energy Storage Dispatch Receipt (BESS SoC attested by BMS)
- GRDFT-CR GP-#1529 Fault Tolerance Proof (protective relay chain)
- GRDCC-CR GP-#1530 Carbon Credit Attestation (REC provenance → meter receipt)
- GRDNA-CR GP-#1531 Network Anomaly Detection Receipt (OT IDS/IPS sovereignty)
- GRDSD-CR GP-#1532 Grid Sovereignty Suite Definition Compliance Receipt

**Pillars:** Infrastructure Integrity (amber #f59e0b), Operational Sovereignty (emerald #34d399), Regulatory (blue #3b82f6)

**Next free GP:** #1533

**Files:**
- Page: `artifacts/guardian-qs/src/pages/GridSovereignty.tsx`
- Route: `/grid-sovereignty` in App.tsx
- Sidebar: "Grid Sovereignty Chain" (BatteryCharging icon) in Kojie Command section
- API routes: `artifacts/api-server/src/routes/grd.ts` → mounted via `router.use(grdRouter)` in index.ts

**Key API endpoints:**
- GET /grd/meter-read — GRDAM-CR
- GET /grd/der-dispatch — GRDDM-CR
- GET /grd/microgrid-island — GRDMG-CR
- GET /grd/scada-command — GRDSC-CR (nonce bound to grid-state hash — replay protected)
- GET /grd/v2g-session — GRDV2-CR
- GET /grd/storage-dispatch — GRDES-CR
- GET /grd/fault-event — GRDFT-CR
- GET /grd/carbon-credit — GRDCC-CR
- GET /grd/anomaly — GRDNA-CR
- GET /grd/chain-declaration — GRDSD-CR

**Live demo:** GridTelemetryFeed component — live grid event feed (AMI/DER/SCADA/BESS/V2G/IDS) every 2s
