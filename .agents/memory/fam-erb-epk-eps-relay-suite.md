---
name: FAM-ERB + FAM-EPK + FAM-EPS Evidence Relay Suite
description: Three GP families (GP-#1463–#1492) building the outbound relay layer for evidence — bundle push through gpcybersecurity.com, sealed downloadable packs, and real-time posture SSE streaming.
---

## FAM-ERB — Evidence Relay Bridge (GP-#1463–#1472)
Service: `artifacts/api-server/src/services/evidenceRelay.ts`
Key exports: `pushEvidenceBundle`, `buildRelayAttestation`, `revokeBundle`, `buildExportUrl`, `verifyBundle`, `recordDelivery`, `addSubscriber`, `removeSubscriber`, `certifyPosture`, `readPushes`, `readSubscribers`, `readCerts`
Storage: `~/.local/state/otcomply-intelligence/relay-pushes.json`, `posture-subscribers.json`, `posture-certs.json`

Routes (all under `/api/otcomply/intelligence/`):
- POST `/evidence/relay/push` — ERBS-CR (#1463) + ERBP-CR (#1464): seal + push
- POST `/evidence/relay/attest` — ERBA-CR (#1465): relay attestation
- POST `/evidence/relay/revoke` — ERBR-CR (#1466): bundle revocation
- POST `/evidence/relay/export` — ERBX-CR (#1468): pre-signed download URL
- GET  `/evidence/relay/verify/:bundleId` — ERBV-CR (#1469): third-party verify
- GET  `/evidence/relay/inventory` — ERBI-CR (#1470): all bundles
- POST `/evidence/relay/delivery` — ERBD-CR (#1471): delivery webhook
- GET  `/evidence/relay/chain-declaration` — ERBSD-CR (#1472)

Frontend: `artifacts/guardian-qs/src/pages/EvidenceRelayDashboard.tsx` at `/evidence-relay`

## FAM-EPK — Evidence Pack Keeper (GP-#1473–#1482)
Service: `artifacts/api-server/src/services/evidencePack.ts`
Key exports: `generatePack`, `buildDeltaPack`, `addCustodyEvent`, `buildEmbeddedVerifier`, `readPacks`
Storage: `~/.local/state/otcomply-intelligence/evidence-packs.json`
Pack format: JSON evidence dump + OSCAL Assessment Results (v1.0.4) + embedded offline verifier manifest
TTL: 90 days (EPKT-CR). Max 100 packs stored.

Routes:
- POST `/evidence/pack/generate` — EPKG-CR (#1473) + EPKS-CR (#1474) + EPKM-CR (#1481)
- GET  `/evidence/pack/download/:packId` — EPKT-CR (#1476) + EPKV-CR (#1479)
- GET  `/evidence/pack/list` — all packs
- POST `/evidence/pack/relay` — EPKR-CR (#1478): push pack hash through relay
- POST `/evidence/pack/custody/:packId` — EPKC-CR (#1475): add custody event
- GET  `/evidence/pack/audit` — EPKA-CR (#1480)
- GET  `/evidence/pack/chain-declaration` — EPKSD-CR (#1482)

Frontend: `artifacts/ai-governance-evidence/src/pages/RelayPacks.tsx` at `/packs`

## FAM-EPS — Evidence Posture Stream (GP-#1483–#1492)
Routes:
- GET  `/evidence/posture/stream` — EPSF-CR (#1483): SSE stream (15s interval)
- GET  `/evidence/posture/delta` — EPSD-CR (#1484)
- POST `/evidence/posture/subscribe` — EPSS-CR (#1485) + EPSR-CR (#1489)
- GET  `/evidence/posture/subscribers` — list
- DELETE `/evidence/posture/subscribe/:subId` — remove
- GET  `/evidence/posture/alerts` — EPSA-CR (#1486): threshold=80%
- GET  `/evidence/posture/velocity` — EPSV-CR (#1487)
- POST `/evidence/posture/certify` — EPSC-CR (#1488)
- GET  `/evidence/posture/certs` — list certs
- GET  `/evidence/posture/history` — EPSH-CR (#1491): daily bucketing
- GET  `/evidence/posture/compare` — EPSM-CR (#1490): vs relay aggregate (baseline 78%)
- GET  `/evidence/posture/chain-declaration` — EPSSD-CR (#1492)

## Inbound Bridges Wired
- `KevCatalog.tsx`: bridges CVE row-expand as `SI.L2-3.11.1` threat-intel evidence, source=`kev-catalog`
- `SpiderclawCmmcL2.tsx` + `SpiderclawCmmcCoach.tsx`: already wired (FAM-EVC bridge)

## Key Architecture Notes
- `computeHealth()` returns `{ controlsCovered, total, percent, familyHealth }` — use `percent` not `score`
- Relay push attempts `https://gpcybersecurity.com/api/relay/evidence-bundle` via existing KOJIE_API_KEY HMAC; falls back gracefully, still issues local receipt
- Pack download re-derives content from live captures; `meta.hash` is the seal to verify against
- `relayState.evidencePushed/evidenceFailed/lastEvidenceAt` already tracked in relay.ts — service increments them

**Why:** Auditors need to verify evidence provenance via relay co-signature, not directly against the server. Sealed packs with embedded verifier let recipients go fully offline. Posture stream gives real-time visibility to subscribers through relay-mediated trust.

## Next Free GP
**GP-#1493**
