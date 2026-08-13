---
name: FAM-HTA Hub Token Authority Suite
description: Hub (MacBook Pro) as local root of trust for Pi fleet — JWT issuance, revocation, rotation, CRTA audit, health score, evidence bundle.
---

## Inventions: GP-#2110–#2119 · GP-NP-122 (preparing)

| GP#   | ID   | Name                    |
|-------|------|-------------------------|
| #2110 | HTKA | Hub Token Key Authority |
| #2111 | HTPR | Pi Token Provisioning   |
| #2112 | HTRV | Token Revocation        |
| #2113 | HTRT | Token Rotation          |
| #2114 | HTAU | Token Audit Log         |
| #2115 | HTHS | Hub Health Score        |
| #2116 | HTFL | Fleet Liveness Monitor  |
| #2117 | HTAL | Alert Dispatcher        |
| #2118 | HTEB | Evidence Bundle         |
| #2119 | HTCR | CRTA Quantum Seal       |

## API
- Mounted: `/api/hub-ta`
- Route file: `artifacts/api-server/src/routes/hub-token-authority.ts`
- Tables: `hub_pi_registrations`, `hub_token_audit` (runtime-bootstrapped, not in drizzle schema)
- Signing key: `GP_RELAY_JWT_SECRET` (HMAC-SHA-256, FIPS 140-3)
- Export: `htaTablesReady` promise (parallel to `gpHomeTableReady` pattern)

## Routes
- GET  /inventions
- POST /pi-register      — Pi self-register, returns Hub-signed JWT (24h TTL)
- POST /pi-verify        — Pi heartbeat verify, updates last_seen
- POST /pi-revoke        — Admin revoke, immediate
- POST /key-rotate       — Admin rotate all active tokens
- GET  /fleet-liveness   — Admin fleet table (live/silent/registered/revoked)
- GET  /audit-log        — Admin CRTA-tagged event log
- GET  /health-score     — Admin 0-100 composite (liveness+expiry+revocation+audit)
- POST /evidence-bundle  — Admin CRTA-sealed JSON export

## UI
- Panel: `artifacts/guardian-qs/src/pages/HubTokenAuthorityPanel.tsx`
- Route: `/hub-token-authority`
- Nav: Hub-Local group → "Hub Token Authority" (Key icon)
- 4 tabs: Fleet Liveness · Audit Log · Health Score · Register Pi

## Security
- NIST SP 800-53: IA-2, IA-5, IA-9, SC-12, SC-13, AU-2, AU-3, AU-10, AU-12
- CMMC L2: IA.L2-3.5.3, IA.L2-3.5.4, AC.L2-3.1.2
- FIPS 140-3 local key, EO 14028 §4 zero-trust device identity

## Tests
- `src/routes/__tests__/hubTokenAuthority.smoke.test.ts` — 11 tests, all pass
- Pattern: route-inspection (no supertest) — matches gpHomeNetwork pattern

## Totals
- TOTAL_INVENTIONS = 1119
- Next free: GP-#2120
