---
name: DOE Demo Live Telemetry Bridge
description: Live sensor telemetry endpoints added to the DOE Demo, plus Scripted/Live mode toggle in the frontend.
---

## Summary
Bridges real Pi sensor readings into the DOE Demo page (`/doe-demo`). The demo still runs fully in **Scripted** mode (unchanged); a toggle switches to **Live** mode which subscribes to SSE and shows real Pi nodes.

## New API endpoints (all public, no auth)
- `POST /api/demo-live/telemetry` — Pi pushes sensor readings (powerKw, tempF, waterGpm, co2Ppm, pue?, wue?); mints CRTA receipt + broadcasts `node-telemetry` SSE event
- `GET  /api/demo-live/telemetry-snapshot` — returns all active nodes with current sensor readings
- `GET  /api/demo-live/connect-script` — returns a bash script with Hub URL baked in; uses `x-forwarded-host` so it resolves correctly in production behind the proxy

## In-memory stores added to demo-live.ts
- `nodeSensors: Map<string, NodeSensorData>` — latest sensor reading per nodeId
- `NodeSensorData` interface exported so other files can import it
- `activePiNodes()` now joins sensor data into each returned `PiNode`

## Frontend (DoeDemoPage.tsx)
- `mode` state: `"scripted" | "live"` (default: scripted); toggle UI in the demo header
- Live mode opens `EventSource` to `/api/demo-live/stream`; handles `telemetry`, `init`, `node-telemetry`, `ingest`, `pi-connected` events
- `ConnectPiSnippet` component shows two curl commands + download link to connect script
- PUE proxy in live mode: `1.58 / ratio` (clamped 1.05–1.58); would use `sensors.pue` directly if wired (future enhancement)

## How a Pi connects
```bash
# Announce
curl -X POST "$HUB/api/demo-live/pi-announce" \
  -d '{"nodeId":"PI-DOE-001","nodeLabel":"Cooling Tower Monitor","domain":"doe-datacenter"}'

# Push sensor readings (every 2s)
curl -X POST "$HUB/api/demo-live/telemetry" \
  -d '{"nodeId":"PI-DOE-001","powerKw":2.34,"tempF":72.4,"waterGpm":8.2,"co2Ppm":412}'

# Or use the full script
curl "$HUB/api/demo-live/connect-script" | bash
```

## Known issue: tsx watch staleness
tsx watch mode sometimes does NOT hot-reload the API server after file edits, causing all new routes to return 401 (they fall through to protectedRouter). Fix: `WorkflowsRestart("artifacts/api-server: API Server")` after adding new routes to demo-live.ts.

**Why:** tsx watch uses inotify; in the Replit container, file-write events from the agent's write tool sometimes don't trigger the watcher. A manual restart guarantees fresh code.
