---
name: FAM-PCT Pi Cubed Live Telemetry Mesh
description: Pi Cubed™ sovereign telemetry system — 2 Raspberry Pis + API Server 3-node CRTA chain mesh, OT/IT environments
---

# FAM-PCT — Pi Cubed Telemetry Chain

## Patents
GP-#1264 PCTFA — Pi Cubed Field Agent
GP-#1265 PCTRG — Pi Cubed Relay Gateway
GP-#1266 PCTHB — Pi Cubed Hub Aggregator
GP-#1267 PCTCA — Pi Cubed CRTA Attestation
GP-#1268 PCTSH — Pi Cubed Sovereignty Hop Protocol
GP-#1269 PCTOT — Pi Cubed OT/IT Bridge
GP-#1270 PCTAG — Pi Cubed Air-Gap Relay
GP-#1271 PCTSD-CR — FAM-PCT Sovereign Dispatch Compact Receipt

Next free: GP-#1272

## Architecture
- Pi #1 (field, :8420) → Pi #2 (relay, :8421) → API Server (hub)
- No implicit trust — each hop re-verifies CRTA hash chain
- CRTA formula: SHA-256(nodeId:epochSeq:payload:prevHash)

## Files
- `artifacts/api-server/src/routes/pi-telemetry.ts` — 5 endpoints: POST /telemetry/ingest, GET /telemetry/stream (SSE), /telemetry/nodes, /telemetry/packets, /telemetry/install-script
- `artifacts/guardian-qs/src/pages/PiTelemetry.tsx` — dashboard at /pi-telemetry (topology, live stream, install, patents tabs)
- `scripts/pi-telemetry/install-field-agent.sh` — Pi #1 production installer (systemd, CRTA signing, UFW)
- `scripts/pi-telemetry/install-relay-agent.sh` — Pi #2 production installer (verify + forward + air-gap cache)

## DB Tables
- `pi_telemetry_nodes` — node_id, role, label, last_seen, status, ip_address
- `pi_telemetry_packets` — node_id, epoch_seq, payload, crta_hash, verified, received_at

## Key Design Decisions
- SSE (`/api/telemetry/stream`) broadcasts in-process — no Redis/pub-sub needed at this scale
- Relay caches to `/var/lib/pi-cubed/relay-cache/*.json` (dependency-free bash, max configurable)
- Install scripts download directly from API: GET /api/telemetry/install-script?role=field|relay
- Sidebar: "Pi Cubed™ Telemetry" in "AI Governance through Alignment" group (emerald, Activity icon)

**Why:** Pi Cubed demonstrates sovereignty at every hop — a governance chain, not just a network. Direct demo-able on desk hardware (~$80), replicable to nuclear facility edge deployments.
