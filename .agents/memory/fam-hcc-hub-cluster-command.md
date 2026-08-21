---
name: FAM-HCC Hub Cluster Command
description: GP-#2945–#2954 — real-time Pi fleet visibility + command dispatch from MacBook Pro Hub. SSE routing rules and auth boundary.
---

# FAM-HCC Hub Cluster Command

## Inventions
HCCA–HCCJ (GP-#2945–#2954, GP-NP-201). 10 inventions:
- HCCA: Fleet Sentinel SSE (5s broadcast to Hub browser)
- HCCB: Fleet Live Dashboard (health-scored grid)
- HCCC: Command Dispatch Queue (Hub→Pi with CRTA seal)
- HCCD: Pi Command Poll (HMAC-SHA256 time-windowed auth)
- HCCE: Command Ack Chain (Pi reports back, CRTA receipt)
- HCCF: Node Detail & Action Panel
- HCCG: Fleet Alert Aggregator (Pi push + Hub reads)
- HCCH: Remote Recertify Trigger
- HCCI: Fleet Health Score Engine (0–100 per node + cluster)
- HCCJ: Cluster Audit Chain (CRTA-sealed command log)

## Files
- `artifacts/api-server/src/routes/hcc.ts` — all HCC routes; exports `hccPublicRouter` + `hccRouter`
- `artifacts/guardian-qs/src/pages/FleetLiveDashboard.tsx` — live fleet UI at `/fleet-live`

## Critical routing rule
`hccPublicRouter` MUST be registered BEFORE `protectedRouter` in `routes/index.ts`.
The protectedRouter has `protectedRouter.use(requireAuth)` at the top — any request that enters it gets auth-checked, even if no route matches. SSE and Pi polling can't carry auth headers, so they must be intercepted before that wall.

Pattern:
```
router.use(hccPublicRouter);  // BEFORE protectedRouter — SSE + Pi HMAC endpoints
// ... later ...
router.use(hccRouter);        // Each handler has its own requireAuth + requireAdmin
```

## DB tables (runtime-bootstrapped)
- `hcc_commands` — Hub-issued commands: id, node_id, command_type, payload, status, issued_at/sent_at/acked_at, result, issued_by, crta_cr
- `hcc_alerts` — Pi-pushed alerts: id, node_id, severity, source, message, detail, ts, acked_at, acked_by
- `wup_node_states.arc_hmac_secret` — column added via ALTER TABLE IF NOT EXISTS (safe if table missing)

## Pi HMAC auth (HCCD)
Pi poll: `GET /hcc/commands?nodeId=<id>&hmac=<sig>`
- `hmac = HMAC-SHA256("hcc:<nodeId>:<floor(now/300000)>", arc_hmac_secret)`
- Hub verifies current and previous 5-min window (2-window tolerance)
- `arc_hmac_secret` sourced from `wup_node_states` — same secret enrolled via ARCS

## Frontend notes
- `getApiBase()` from `@/lib/api` returns server base WITHOUT `/api`; HCC routes appear at `${base}/hcc/*`
- Auth: use `apiHeaders()` from `@/lib/api` (not `useAuth`/`getToken`)
- Clerk package in guardian-qs is `@clerk/react`, NOT `@clerk/clerk-react`
- SSE uses plain `new EventSource(url)` — no auth headers; public router handles it
- `ClusterAdminReport` is a NAMED export (not default) and requires props — don't import as default

## Health scoring (HCCI)
- Online (< 5min): 90–100, ARCS bonus +10 (capped)
- Stale (5–30min): 60–89, linear decay
- Dead (>30min): 0–5, ARCS enrolled gets +5
- Never seen: 0

**Why:** Simple, no external dependency, survives SSE reconnects.
