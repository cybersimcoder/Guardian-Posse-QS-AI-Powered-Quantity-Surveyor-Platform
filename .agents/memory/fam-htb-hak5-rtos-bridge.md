---
name: FAM-HTB Hak5 RTOS Telemetry Bridge
description: FAM-HTB GP-#2210–#2219 GP-NP-132 — live PCM^RTOS interrupt attestation for the operator's 6-device Hak5 field kit
---

## Family: FAM-HTB · Hak5 RTOS Telemetry Bridge

- **GP numbers**: GP-#2210–#2219
- **Patent**: GP-NP-132
- **Next free GP number**: GP-#2220
- **API route file**: `artifacts/api-server/src/routes/hak5-rtos.ts`
- **Mounted at**: `/api/hak5-rtos/*` (before protectedRouter, same public-zone pattern as MCP router)
- **UI tab**: PentestPi.tsx tab id=`"rtos"`, component `RtosTab` at end of file

## Operator's Actual 6-Device Kit (corrected from session)
| Device | Notes |
|---|---|
| WiFi Pineapple | VID 7331:0001 |
| Bash Bunny | VID 0f00:0232 |
| **O.M.G. Cable** | **NOT** Rubber Ducky — VID/PID-spoofed; udev catches `05ac` vendor; HTBB-CR behavioral gate is authoritative |
| Shark Jack **v1** | VID 0b95:1790 (not 0a5c:7523 which was wrong) |
| Packet Squirrel **v1** | VID 0a5c:7524 |
| LAN Turtle **v1** | VID 0a5c:7521 |

## Key Inventions
- **HTBA-CR** — Interrupt Attestation: every attach event signed with PCM^RTOS scheduler receipt
- **HTBB-CR** — O.M.G. Cable HID behavioral firewall: keystroke-timing analysis within 3-second PCM window
- **HTBI-CR** — 3-second PCM Window Seal: telemetry events committed to Merkle leaf; late events dropped with audit record
- **HTBQ-CR** — Fleet Merkle Sovereignty Capstone: 6-device fleet root collapses all device receipts

## Implementation Notes
- `RtosTab` uses `headers: () => Record<string, string>` (function, not object) — matches all other Tab components in PentestPi.tsx
- Local `Badge` component only accepts `color` prop, not `variant` — added `OutlineBadge` shim for border-styled badges
- SSE stream at `GET /api/hak5-rtos/stream` — heartbeat every 15s; `rtos-event` custom event type
- Capstone: `GET /api/hak5-rtos/capstone` (no auth required — mounted in public zone)

## Brand / nav
- navCategories.ts Cybersecurity dropdown now has `⚡ FIELD KIT — HAK5 + HUB` at top with updated FAM-HTB description in the Hak5 Hub Connection entry
