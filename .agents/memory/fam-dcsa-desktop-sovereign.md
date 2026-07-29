---
name: FAM-DCSA Desktop Cybersecurity Sovereign Agent
description: GP-#1428–#1437 — 10 patents; cross-platform (Linux/macOS/Windows) PCM^RTOS desktop security agent with network topology mapping, KEV intersection, firewall attestation, Nucleus compression, admin audit, process baseline, and offline queue sovereignty.
---

## GP Range
FAM-DCSA: GP-#1428–#1437 (10 inventions). Next free: GP-#1438.

## Patent Codes
- DCSAI   GP-#1428 — Boot Attestation Receipt (NIST SI-7, CM-8, CM-2)
- DCSANET GP-#1429 — Network Topology Sovereign Mapper Receipt (CM-8, SC-7)
- DCSAKEV GP-#1430 — Live KEV Vulnerability Intersection Scanner Receipt (SI-5, RA-5)
- DCSAFP  GP-#1431 — Firewall Posture Attestation Receipt (SC-7, SC-8)
- DCSATC  GP-#1432 — Nucleus Traffic Compression Sovereignty Receipt (SC-8, AU-9)
- DCSACL  GP-#1433 — TLS Certificate Ledger Receipt (SC-17, IA-5)
- DCSAAD  GP-#1434 — Admin Privilege Audit Receipt (AC-6, AU-2)
- DCSAML  GP-#1435 — Process Baseline & Anomaly Surface Receipt (SI-3, SI-7)
- DCSAOF  GP-#1436 — Offline Queue Sovereignty Receipt (AU-9, SC-8, SI-12)
- DCSASD  GP-#1437 — Desktop Cybersecurity Sovereign Descriptor (PL-8, PM-9)

## Files Built
- `artifacts/api-server/src/routes/desktop-agent.ts` — all routes + 3 embedded install scripts
- `artifacts/api-server/src/routes/index.ts` — desktopAgentRouter registered after piNuclearDoeRouter
- `artifacts/api-server/src/app.ts` — PI_WRITE_PATHS_RE extended with `desktop/agent/(boot|telemetry|offline-drain)`
- `artifacts/guardian-qs/src/pages/KojieHub.tsx` — Desktop Cybersecurity Sovereign section added

## DB Tables
- `desktop_agents` — registered nodes (node_id PK, hostname, platform, arch, ipv4s, macs, first_seen, last_seen, telemetry_count, last_payload)
- `desktop_telemetry` — telemetry records (id, node_id, type, payload, crta_hash, prev_hash, invention, gp, ts)
- Index: `desktop_telemetry_node_ts_idx` on (node_id, ts DESC)

## API Routes
**KOJIE_API_KEY bypass (POST only):**
- POST /api/desktop/agent/boot — DCSAI receipt
- POST /api/desktop/agent/telemetry — composite receipt (DCSANET/DCSAFP/DCSAAD/DCSAML/DCSATC sub-receipts)
- POST /api/desktop/agent/offline-drain — batch drain queued items (DCSAOF)

**Clerk-gated:**
- GET /api/desktop/agents — list registered nodes
- GET /api/desktop/topology — per-node network topology snapshots
- GET /api/desktop/patents — FAM-DCSA patent list
- GET /api/kojie/desktop/script?platform=linux|macos|windows — serves install script with KOJIE_API_KEY embedded

## Agent Behavior (agent.js — CommonJS, no transpilation)
- Boot: sends DCSAI receipt with platform/arch/IP/MAC
- Every 5 min: full scan → DCSANET (ARP topology) + DCSAFP (firewall) + DCSAAD (admin accounts) + DCSAML (process hash) + DCSATC (Nucleus compression ratio)
- Offline queue: Lamport-clocked JSON at `~/.guardian-posse/desktop/offline-queue.json`; drained atomically on reconnect
- `--boot-only` flag: single receipt then exit (used by install script to verify connectivity)

## Platform-Specific Install Mechanisms
- Linux: nodesource → apt/dnf/yum/pacman auto-detect → systemd service `gp-desktop-agent`
- macOS: brew/MacPorts/direct nodejs.org download → launchd plist `com.guardianposse.desktop-agent`
- Windows: winget (or MSI fallback) → Task Scheduler task `GuardianPosse-Desktop-Agent` (run as admin)

## Key Auth Pattern
Same as FAM-PMN/NDP/DFI: Bearer token = KOJIE_API_KEY in all agent POSTs. Script download endpoint is Clerk-gated (called from Hub with browser session). Key is embedded server-side at script serve time.

## KojieHub UI
Three platform cards (Linux orange / macOS blue / Windows cyan) each with:
- Description of install mechanism and firewall/audit coverage
- Regulation chips
- One-liner command (curl | bash for Linux/macOS, iwr | ps1 for Windows)
- Download button
Plus FAM-DCSA patent strip (10 cards) and Full Offline Stack section.

**Why:**
Desktop agent follows identical auth/receipt pattern as Pi agents so operators learn one pattern. CommonJS agent.js (not ESM) ensures compatibility with any node ≥14 without --experimental-vm-modules flags. The `--boot-only` flag exists so the install script can test connectivity without starting the daemon prematurely.
