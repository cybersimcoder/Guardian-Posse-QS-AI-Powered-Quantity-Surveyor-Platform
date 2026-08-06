---
name: FAM-ARTB ARTrails VCG Bridge
description: Bidirectional VCG relay connecting ARtrails.replit.app (DuckHuntingAR.com duck migration) to GP platform — DMAT-CR tamper-evident receipts, FLTR-CR GP_RTOS task, SpiderClaw flight predictions, ML-KEM-768 PQ channel.
---

## Inventions
- GP-#1974 ARTB-CR — ARTrails Bidirectional VCG Bridge (relay entry point, x-api-key gate)
- GP-#1975 DMAT-CR — Duck Migration Attestation Terminal (CRTA receipt per batch)
- GP-#1976 FLTR-CR — Flock Telemetry Router (GP_RTOS task flock-ingest, 16ms real dispatch)
- GP-#1977 HZAR-CR — Habitat Zone AR Overlay (intelligence response: species/habitat/legal data)
- GP-#1978 CLSC-CR — SpiderClaw Scout (6-waypoint AI flight path prediction, CLSC-CDCR)
- GP-#1979 PQRL-CR — Post-Quantum Relay Link (ML-KEM-768 + ML-DSA-65 channel descriptor)

## Patent
- GP-NP-106, stage: preparing
- TOTAL_INVENTIONS = 978, next free GP-#1980

## API Endpoints (all under /api/artrails/ — live-tested 2026-08-06)
- GET  /status         — public, relay health
- GET  /intelligence   — public, full overlay payload (CRTA + SpiderClaw + PQ + RTOS)
- GET  /receipts       — public, DMAT-CR receipt log
- GET  /pq-status      — public, PQ channel status
- POST /telemetry      — auth: x-api-key (KOJIE_API_KEY), returns DMAT-CR + FLTR-CR receipt
- POST /vcg-gate       — auth: x-api-key, explicit VCG receipt issuance
- POST /spiderclaw     — auth: x-api-key, explicit SpiderClaw dispatch

## Route Ordering
- Mounted BEFORE protectedRouter in routes/index.ts (same rule as gp-rtos)
- Clerk bypass in app.ts for both public GET and auth POST paths

## GP_RTOS Tasks Added (gp-rtos.ts)
- flock-ingest (GP-#1976, priority 2, WCET 500ms)
- clsc-scout (GP-#1978, priority 3, WCET 2000ms)
- pqrl-seal (GP-#1979, priority 1, WCET 200ms)

## AtomBeam Grid Page
- Route: /artrails-bridge → ArtailsBridge.tsx (lazy-loaded)
- Nav: ⑤ Sovereign Hardware & Network → ARTrails VCG Bridge
- Polls /status every 5s, /intelligence every 8s
- Send-test-batch widget (5 duck positions, KOJIE_API_KEY required)

## Integration Pattern for ARtrails.replit.app
```
POST /api-server/api/artrails/telemetry  x-api-key: KOJIE_API_KEY
  { sourceId, positions: [{lat,lng,altitude,species,flockSize,heading,speedKph}] }
  → { batchId, receipt{receiptId,crtaTag}, fltrTask{cdcrId} }

GET /api-server/api/artrails/intelligence  (no auth)
  → { spiderClaw.predictions, crta.latestCrtaTag, postQuantum.channelId, ... }
```

**Why:** ARtrails.replit.app (DuckHuntingAR.com) tracks live duck migration.
GP safety intelligence (VCG gate, CRTA attestation, RTOS task governance, SpiderClaw AI
flight path prediction, PQ channel) surfaces as AR overlays on migration data.
