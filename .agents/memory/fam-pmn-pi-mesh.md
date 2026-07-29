---
name: FAM-PMN Sovereign Pi Mesh Network
description: GP-#1398–#1407 — 10-invention Pi-to-Pi mesh that works without internet relay; PMNSD discovery, PMNKX key exchange, PMNRG gossip, PMNOL offline queue, PMNBR bridge, PMNQS quorum, PMNHB health beacon, PMNPA partition, PMNRM merge, PMNSD-CR sovereignty descriptor
---

## GP Range
GP-#1398–#1407 (10 inventions). Next free: GP-#1408.

## Patent Codes
- PMNSD  GP-#1398 — Sovereign Mesh Node Discovery (UDP broadcast, CRTA identity)
- PMNKX  GP-#1399 — Mesh Key Exchange (ECDH-style, session key = co-derived from both CRTA hashes)
- PMNRG  GP-#1400 — Receipt-Chained Mesh Gossip (every forwarded packet has own receipt)
- PMNOL  GP-#1401 — Offline Receipt Accumulator (Lamport clock, local file queue, causal replay)
- PMNBR  GP-#1402 — Mesh Bridge Relay (Pi with internet bridges offline peer's queue)
- PMNQS  GP-#1403 — Quorum Sync Gate (N-of-M countersign before mesh-wide acceptance)
- PMNHB  GP-#1404 — Mesh Health Beacon (collective reading → single signed receipt)
- PMNPA  GP-#1405 — Partition Awareness Receipt (cryptographic proof of split event)
- PMNRM  GP-#1406 — Receipt Merge Protocol (causal merge on partition rejoin)
- PMNSD-CR GP-#1407 — Sovereignty Descriptor (sealing receipt for family)

## Files Built
- `artifacts/api-server/src/routes/pi-mesh.ts` — full mesh API (all 10 inventions + DB tables)
- `artifacts/api-server/src/routes/index.ts` — piMeshRouter registered after piTelemetryRouter
- `artifacts/api-server/src/app.ts` — PI_WRITE_PATHS_RE bypass: POST to pi-mesh/* and pi-telemetry/ingest bypass Clerk if `Authorization: Bearer ${KOJIE_API_KEY}` is present
- `artifacts/api-server/src/routes/kojie-hub.ts` — install script now writes FAM-PMN mesh agent; agent.js includes UDP discovery (port 4445), TCP P2P server (port 4446), offline queue, bridge relay, gossip
- `artifacts/guardian-qs/src/pages/KojieHub.tsx` — Pi Sovereign Mesh section with live topology + 10-invention patent grid; patent count updated to 1407

## Auth Pattern for Pi Field Nodes
Pi nodes have no Clerk session. They authenticate all POST calls to pi-mesh/* and pi-telemetry/ingest with:
```
Authorization: Bearer ${KOJIE_API_KEY}
```
The bypass in app.ts checks PI_WRITE_PATHS_RE + KOJIE_API_KEY before falling through to clerkMiddleware.

## Agent Ports
- Pi1: mesh TCP port 4446, discovery UDP 4445
- Pi2: mesh TCP port 4447, discovery UDP 4445 (same discovery port, different P2P port)

## DB Tables (pi_mesh.ts)
- pi_mesh_peers — PMNSD announcements
- pi_mesh_links — PMNKX established links
- pi_mesh_offline_queue — PMNOL + PMNBR + PMNRG receipts
- pi_mesh_partitions — PMNPA events
- pi_mesh_quorum — PMNQS decisions

**Why:**
The two Pi nodes previously had no direct channel — both reported up through the cloud relay, so an internet outage severed them completely. This family gives them a sovereign mesh that generates cryptographic proof of what happened during any outage, which is a compliance requirement for nuclear/federal/healthcare customers.
