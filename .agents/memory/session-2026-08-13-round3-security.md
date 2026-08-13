---
name: Round 3 Hub+Pi security hardening
description: Post-install source protection, Pi tamper guard, plug-and-play wizard, network sovereignty API, WUP download-token fix, Pi bundle rate limiter.
---

## Inventions added (GP-#1886–#1890)

- **GP-#1886 HUBS-CR** — `harden-hub.sh`: strips TS source, removes .git, chmod 640/750, SHA-256 manifest → `.gp-integrity-manifest.sha256` + `.gp-sealed`
- **GP-#1887 HUBV-CR** — `verify-hub-integrity.sh`: verifies files vs sealed manifest; `--json` flag; exit 1 on tamper
- **GP-#1888 PITG-CR** — `pi-tamper-guard.sh`: Pi self-hash check every 15min; POST `/api/hub/report-tamper` on detect; `--fail-closed` halts Pi if hub unreachable
- **GP-#1889 PILW-CR** — `pi-local-wizard.html` (self-contained offline HTML, SpiderClaw guided, port 5180) + `start-pi-local-wizard.sh` (python3 or node server)
- **GP-#1890** — WUP `/wup/download-token` now requires nodeId registered in `wup_node_states` (fail-closed on DB error); Pi bundle rate limiter 5/IP/hour with >3-IP clone alert in console

## New API routes

- `hub-integrity.ts`: POST `/api/hub/seal`, GET `/api/hub/integrity`, POST `/api/hub/report-tamper` (unauthenticated from Pi), GET `/api/hub/tamper-log`, POST `/api/hub/tamper-log/:id/ack`
- `pi-network.ts`: GET `/api/pi/network/info`, GET `/api/pi/network/scan` (ARP/ip-neighbor), GET `/api/pi/network/firewall/rules`, POST `…/allow`, POST `…/deny`, DELETE `…/rules/:id`

## Key design decisions

**Why:** Hub TypeScript source was being served on disk after install (rsync includes `src/`). GPT-capable attackers could read route logic, extract secrets patterns, or craft targeted exploits. Stripping TS post-install + sealing a manifest closes this gap without changing the runtime (already compiled to dist/index.mjs).

**Why fail-closed in pi-tamper-guard:** If the Pi can't reach the hub AND a tamper is detected, allowing operation creates a window for an attacker who has already modified scripts to also cut the network. Fail-closed forces operator action.

**Why `/wup/download-token` registration check:** Any IP could previously call `?nodeId=attacker&releaseId=X` to get a valid HMAC token and download the Pi bundle without being a registered node. Fix = SELECT from `wup_node_states` first; DB error → 503, not token.

## DB tables created (runtime bootstrap)

- `hub_seal_records` — one row per harden-hub run
- `hub_tamper_events` — Pi tamper reports with ack workflow
- `pi_network_devices` — discovered devices per node (upsert on scan)
- `pi_firewall_rules` — allow/deny rules per node-IP pair (UNIQUE constraint)

## Smoke test pattern reminder

This project does NOT have supertest. Smoke tests use:
1. Module-integrity pattern: `import mod; expect(typeof mod.default).toBe("function")`
2. Logic-isolation pattern: replicate pure functions inline and unit-test them
3. Mock `@workspace/db` as `{ db: { execute: vi.fn().mockResolvedValue({ rows: [] }) }, sql: ... }`
4. Mock `util` `promisify` to return a resolved Promise (not a callback-style function)

## Regulatory coverage (NIST SP 800-53 Rev 5)

SI-7, CM-6, SA-10, AC-6 (hub hardening)
IR-6, AU-2, AU-9, CA-7 (tamper monitoring)
SC-7, AC-3, AC-17, SI-4 (network sovereignty / firewall)
