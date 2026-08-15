---
name: FAM-LNA LAN Network Analyst
description: Inside-Out Network Attestation — LAN scanning from inside the subnet; GP-#2260–#2269, GP-NP-135
---

## Invention Registry
GP-#2260–#2269 · Patent GP-NP-135 · "Inside-Out Network Attestation"

- LNAA GP-#2260 LAN ARP Discovery Engine
- LNAB GP-#2261 mDNS Service Resolver
- LNAC GP-#2262 LAN Port Fingerprinter
- LNAD GP-#2263 Traffic Anomaly Detector
- LNAE GP-#2264 Rogue Device Flagging
- LNAF GP-#2265 Subnet Topology Mapper
- LNAG GP-#2266 Pi Fleet Health Monitor
- LNAH GP-#2267 LAN Evidence Collector (CRTA-sealed)
- LNAI GP-#2268 Cross-View Reconciler (cloud Hub vs LAN inside)
- LNAQ GP-#2269 LNA Compliance Relay

Next free GP number: #2270

## Patent claim
Cryptographically sealed record of LAN-internal network state generated from a sovereign agent running inside the protected subnet, combined with cloud-perspective observations to produce a discrepancy-scored security posture that is legally defensible as evidence.

## DB tables
- `lna_scan_sessions` — id, agent_id, agent_version, operator_email, status, device_count, rogue_count, pi_count, lan_only_pi_count, crta_tag, started_at, completed_at
- `lna_devices` — id, session_id, mac_address, ip_address, hostname, os_guess, open_ports (JSONB), mdns_services (JSONB), is_pi, is_rogue, vendor, cloud_visible, anomaly_score, crta_tag, discovered_at; UNIQUE(session_id, mac_address)

## API routes (all inside protectedRouter → requireAuth)
- POST /api/lna/scan — trigger simulated scan (real agent pushes via LNAQ in phase 2)
- GET /api/lna/sessions — last 20 scan sessions
- GET /api/lna/devices[?sessionId=N] — devices for session (defaults to latest)
- GET /api/lna/reconcile — LNAI cross-view discrepancy report (score 0–100, posture: CLEAN/ADVISORY/WARNING/CRITICAL)

## UI surfaces
- `/lan-network-analyst` in guardian-qs — full dashboard: scan trigger, device grid (filter: all/pi/rogue/lan-only), Cross-View Reconciler tab (2-col cloud vs LAN + CRTA seal), Scan History tab
- `SovereignHubPage.tsx` — Network Visibility panel "Desktop Agent — Inside View" now fetches /api/lna/reconcile on mount; shows live device counts, discrepancy score bar, and posture badge when scan data exists; "Not connected" state when no data
- GlobalNav.tsx — "LAN Network Analyst" under ⌘ Command → Operations, using Network icon

## Architecture notes
- Simulation mode: POST /api/lna/scan generates realistic 7-device subnet (3 Pis, 1 router, 1 Mac, 1 Sonos, 1 rogue) — cross-view insight: pi-otcomply-01 is LAN-only (cloud-invisible), rogue has unregistered OUI + suspicious ports 4444/8888
- Discrepancy score formula: rogues×25 + LAN-only-Pis×15 + high-anomaly-devices×10, capped at 100
- CRTA seal: SHA-256 of all device crta_tags + timestamp; matches LNAH spec
- Phase 2: real Desktop Agent will POST results to a public LNAQ endpoint (similar to SACL relay pattern)

**Why:** The Cloud Hub can only see what Pi devices expose outward — a Pi behaving abnormally on the LAN can look healthy from the cloud. The Desktop Agent provides the inside-subnet view that closes this gap.
