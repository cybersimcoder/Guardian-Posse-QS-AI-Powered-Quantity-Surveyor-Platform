---
name: FAM-GPOS GP OS Pi
description: GP OS Pi sovereign operating system for edge nodes — 10 inventions, patent GP-NP-105, GPOS-CR through GPOSOS-CR
---

# FAM-GPOS — GP OS Pi: Sovereign Operating System for Edge Intelligence Nodes

**Patent:** GP-NP-105 (stage: preparing)
**Inventions:** GP-#1964 – GP-#1973 (10 total)
**TOTAL_INVENTIONS after:** 972
**Next free GP-#:** 1974

## Invention Registry

| ref | cdcrId | name |
|-----|--------|------|
| GP-#1964 | GPOS-CR | GP OS Core Runtime |
| GP-#1965 | GPOSI-CR | GP OS Installer Protocol |
| GP-#1966 | GPOSNK-CR | GP OS Nucleus Kernel Layer |
| GP-#1967 | GPOSVG-CR | GP OS VeriGate Evidence Layer |
| GP-#1968 | GPOSSC-CR | GP OS SpiderClaw Agent Layer |
| GP-#1969 | GPOSPQ-CR | GP OS Post-Quantum Layer |
| GP-#1970 | GPOSCM-CR | GP OS Compliance Mesh |
| GP-#1971 | GPOSFP-CR | GP OS Forward Plan Engine Node |
| GP-#1972 | GPOSRT-CR | GP OS RTOS Task Dispatch |
| GP-#1973 | GPOSOS-CR | GP OS Orchestration Shell |

## Key Files

- `artifacts/api-server/src/routes/gp-rtos.ts` — live API: /api/gp-rtos/status, /tasks, /capabilities, /manifest, /dispatch, /dispatch-log
- `scripts/gpos-install.sh` — 16-phase full OS installer; curls /api/gp-rtos/manifest to verify target
- `artifacts/api-server/src/data/patents/gp-np-105-gpos.ts` — patent + invention type definitions
- `artifacts/api-server/src/routes/index.ts` — mounts gpRtosRouter before patentFilingRouter

## GP_RTOS API Endpoints (all under /api/gp-rtos/)

- `GET /status` — uptime, task counts, host arch/mem
- `GET /tasks` — full task registry sorted by priority
- `GET /capabilities` — full capability manifest (PQ, CRTA, PCM, CMMC, etc.)
- `GET /manifest` — installer verification manifest (used by gpos-install.sh Phase 3)
- `POST /dispatch` — body: { taskId, payload } — dispatches a named RTOS task
- `GET /dispatch-log` — last 50 dispatch events (ring buffer, max 200)

## Pi Bundle

gpos-install.sh is now included in the Pi bundle as an optional entry:
- In bundle: `gpos-install.sh` (from `scripts/gpos-install.sh`)
- Legacy: `install-spiderclaw-legacy.sh` (from `scripts/spiderclaw-pi/install.sh`)

## Installer Phases

Phase 0: Pre-flight (arch, RAM, disk, OS)
Phase 1: System deps (Node 20, pnpm, nginx, PostgreSQL, Ollama)
Phase 2: Sovereign DB provisioning (random 256-bit password)
Phase 3: GP bundle download + manifest verification
Phase 4: GP_RTOS core runtime
Phase 5: Nucleus KISS codec (encoder:7340, decoder:7341)
Phase 6: PCM^RTOS (WCET 50ms)
Phase 7: VeriGate + CRTA anchor key (ECDSA P-256)
Phase 8: SpiderClaw AI agent (genesis key + Ollama pull)
Phase 9: Post-quantum layer (ML-KEM-768 + ML-DSA-65 seeds)
Phase 10: Compliance mesh (domain-parameterized: nuclear/legal/financial/generic)
Phase 11: FPE harvest node
Phase 12: Web apps (Guardian QS + AtomBeam Grid + GP OS status page)
Phase 13: SDR daemon config
Phase 14: ARCS self-certification
Phase 15: Systemd units + nginx reverse proxy
Phase 16: Start + health check + CDCR install receipt

## Critical Route Ordering Rule (learned the hard way)

**Problem:** `gpRtosRouter` was mounted AFTER `protectedRouter` in index.ts. `protectedRouter.use(requireAuth)` is a path-prefix-less middleware that runs for EVERY request entering protectedRouter, returning 401 for unauthenticated callers even when the request's actual route is in a different router.

**Fix:** Mount any public/M2M router BEFORE `router.use(protectedRouter)` in routes/index.ts. The app.ts Clerk bypass is also needed, but it's not sufficient alone — the route ORDER in index.ts matters too.

**Rule:** Any new public API (Pi devices, installers, M2M) must be mounted in index.ts ABOVE `router.use(protectedRouter)`.

**Why:** GP_RTOS was frontend-only text before this session. The installer was separate from the Pi bundle. This session makes GP_RTOS a real live API and packages everything into a single downloadable unit.
