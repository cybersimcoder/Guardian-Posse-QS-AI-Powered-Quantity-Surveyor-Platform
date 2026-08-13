---
name: FAM-PIE Pi Installer Enclave
description: GP-#2220–#2229 GP-NP-133 — "The One Pi to Rule Them All" — crossover-cable super-admin installer Pi
---

## Family: FAM-PIE · Pi Installer Enclave

- **GP numbers**: GP-#2220–#2229
- **Patent**: GP-NP-133
- **Next free GP number**: GP-#2230
- **API route**: `artifacts/api-server/src/routes/pi-enclave.ts`
- **Exported as**: `{ piEnclaveRouter }` (named export)
- **Mounted at**: before `protectedRouter` in `routes/index.ts` (public zone — has its own enclave JWT auth)
- **UI page**: `artifacts/kojie-tools/src/pages/PiEnclave.tsx` at route `/pi-enclave`
- **Nav entry**: top of FIELD KIT section in `navCategories.ts`, first entry above Hak5 Hub Connection

## Core Concept

A dedicated Raspberry Pi is physically cabled to the Hub via a **crossover Ethernet cable**.
The point-to-point wire is the trust anchor — no password required. The Hub checks that the
incoming request's source IP is on the enclave subnet (10.11.12.x/30 or 169.254.x.x link-local).
That physical-proximity check grants super-admin authority.

## Network Topology
- Pi (Installer):  `10.11.12.2/30` on `eth0`  →  `sudo ip addr add 10.11.12.2/30 dev eth0`
- Hub (Mac/Pi):    `10.11.12.1/30` on `eth0`  →  `sudo ip addr add 10.11.12.1/30 dev eth0`
- Fallback: link-local APIPA `169.254.x.x/16` (modern NICs auto-configure)
- Loopback `127.x.x.x` allowed in dev/test

## Inventions
| ID | Name |
|---|---|
| PIEA-CR | Crossover-Cable Enclave Trust Anchor |
| PIEB-CR | Enclave Super Admin Bootstrap JWT (30-min, source:"enclave-crossover") |
| PIEC-CR | Enclave Bundle Push with integrity chain |
| PIED-CR | Enclave Link-Drop Guard (heartbeat / session expiry on cable unplug) |
| PIEE-CR | Enclave Audit CRTA Chain (isolated HMAC-chained log) |
| PIEF-CR | Enclave Key Ceremony (one-time HMAC challenge/response over wire) |
| PIEG-CR | Enclave IP-Fenced Role Gate (subnet check before any super-admin grant) |
| PIEH-CR | Enclave Install Wizard (guided steps + SSE progress stream) |
| PIEI-CR | Enclave Rollback Guard (checkpoint before each step; rollback on failure) |
| PIEQ-CR | Pi Enclave Sovereignty Seal (Merkle root over all enclave ops) |

## API Endpoints (all at /api/pi-enclave/*)
- `GET  /ping` — enclave subnet detection (public)
- `POST /key-ceremony` — HMAC challenge (enclave-subnet-gated)
- `POST /announce` — issue super-admin JWT
- `POST /heartbeat` — session keepalive (enclave JWT required)
- `GET  /install/progress/:sessionId` — SSE progress stream
- `POST /install/push-bundle` — stream offline bundle (PIEC-CR)
- `POST /install/run-step` — execute named install step
- `GET  /status` — session status + audit tail
- `POST /install/rollback` — restore checkpoint (PIEI-CR)
- `POST /seal` — Merkle capstone + revoke session (PIEQ-CR)
- `GET  /install-script?hubIp=&hubPort=` — download bash installer
- `GET  /audit` — full audit chain

## DB Tables
- `pi_enclave_sessions` — session registry (sessionId, hardwareId, sourceIp, expiry, revoked)
- `pi_enclave_audit` — HMAC-chained audit log (PIEE-CR)
- `pi_enclave_checkpoints` — pre-step snapshots (PIEI-CR)

## Implementation Notes
- `isEnclaveIp()` strips `::ffff:` IPv6-mapped IPv4 prefix before subnet check
- `verifyEnclaveToken()` checks `decoded.source === "enclave-crossover"` — standard Clerk JWTs are rejected
- `piEnclaveRouter` uses a **named export** (not default), unlike most other route files — import as `{ piEnclaveRouter }`
- `progressBus` is an in-memory SSE Map keyed by sessionId — not persisted across server restarts
- Loopback (127.x.x.x) is in ENCLAVE_SUBNETS for dev/test convenience
