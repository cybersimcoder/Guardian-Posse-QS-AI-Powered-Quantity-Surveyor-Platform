---
name: FAM-LAP Local Agent Protocol
description: Formally versioned six-step sovereign agent registration protocol; any local process that completes it receives a CRTA-sealed compliance receipt.
---

# FAM-LAP — Local Agent Protocol

GP-#2310–#2319 · GP-NP-140 (patent pending)

## Protocol version
LAP v1.0.0

## Six-step flow
1. **LAPB** `POST /api/lap/register` — agentId + sessionToken + chainAnchor returned
2. **LAPC** `POST /api/lap/intent` — risk-scored through LAG; auto-approve if score < 30
3. **LAPD** `GET /api/lap/decision/:id` — poll lag_actions by id
4. **LAPE** `POST /api/lap/heartbeat` — update last_heartbeat; session times out after 90s
5. **LAPH** `POST /api/lap/event` — sealed to LCH (channel="lap"), auto-visible in SGG
6. **LAPQ** `DELETE /api/lap/deregister` — closes session, CRTA receipt returned

## Key rules
- Public endpoints (register, intent, decision, heartbeat, event, deregister) mount **before** protectedRouter — auth is the LAP-Agent-Id header
- Protected admin endpoints (agents, sessions, receipts) mount inside protectedRouter
- `LAP-Version: 1.0.0` header required on every call; version mismatch → 409
- Risk threshold: score < 30 auto-approved, ≥ 30 queued in lag_actions for human review
- Events route to lch_messages (channel="lap") so they automatically appear in SGG UNION query

## DB tables
- `lap_agents` — registered agents, capabilities, status, last_seen_at
- `lap_sessions` — one per register call; tracks events_emitted, intents_approved
- `lap_receipts` — one per deregister; contains crta_tag = the certification proof

## Route files
- `artifacts/api-server/src/routes/lap.ts` — exports lapPublicRouter + lapProtectedRouter
- `artifacts/guardian-qs/src/pages/LocalAgentProtocol.tsx` — protocol reference page; path `/local-agent-protocol`

## fpe.ts typecheck fix (done in same session)
`fpe.ts` was missing `Request, Response` in its express import — global Fetch `Response` type was shadowing Express's type, causing TS2349 "not callable" on `res.status().json()`. Fix: add `Request, Response` to the `import { Router } from "express"` line. Also: multer middleware arrays need `(fpeRouter as any).post(...)` cast to avoid TS2769 overload mismatch.

**Why:** TypeScript resolves `Response` to the global Fetch `Response` when it isn't explicitly imported from express, making `res.json({...})` look like it takes 0 args (Fetch's json() returns Promise<any>).
