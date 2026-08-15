---
name: GP Service Intelligence Pi Nodes
description: 5 GP-service-linked Pi nodes (GP-#2320–#2324), their script IDs, receipt types, and where they surface in the UI.
---

# GP Service Intelligence Pi Nodes (GP-#2320–#2324)

## The 5 nodes

| Script ID | Receipt | GP# | Service | Heartbeat endpoint |
|---|---|---|---|---|
| guardian-qs-pi | GQSP-CR | GP-#2320 | Guardian QS | /api/pi-telemetry/heartbeat |
| sacl-intelligence-pi | SACLI-CR | GP-#2321 | SACL Intelligence | /api/agentic/report + /api/pi-telemetry/heartbeat |
| white-label-pi | WLPP-CR | GP-#2322 | White Label Platform | /api/pi-telemetry/heartbeat |
| hipaa-wellness-pi | HWPI-CR | GP-#2323 | HIPAA Wellness | /api/hipaa/event + /api/pi-telemetry/heartbeat |
| verified-legal-pi | VLAP-CR | GP-#2324 | Verified Legal AI | /api/pi-telemetry/heartbeat |

## Where they live

- **KojieHub scripts** — `artifacts/api-server/src/routes/kojie-hub.ts`; added to `allowed[]` list and to the `else if` dispatch chain before `personal-hub-networking-pi`. All 5 follow the exact same agent.js + systemd + ARCS pattern as cmmc-pi.
- **FPE SovereignPi page** — `artifacts/forward-plan-engine/src/pages/upgrades.tsx`; new `ServicePiCard` component (medium-detail card) and `SVC_PI_COMMON` GPIO map constant. The 5 cards are rendered as inline data in the `GP Service Intelligence Pi Nodes` section, before the Regulation Training Packs section.

## Next free GP number
**GP-#2325**

**Why:** These nodes were invented alongside the FPE service subproject structure. The script IDs MUST stay in the KojieHub `allowed[]` list or the download endpoint returns 400.

**How to apply:** When adding new service Pi scripts, add the new ID to the `allowed[]` array AND add an `else if` branch before the `personal-hub-networking-pi` branch. Then add a `ServicePiCard` entry to the FPE `upgrades.tsx` section data array.
