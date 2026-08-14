---
name: SACL route auth pattern
description: Which SACL (agentic command loop) routes are public vs. require Clerk auth — and why.
---

# SACL Route Auth Pattern

## Rule
In `sacl.ts`, two routes are intentionally public (no Clerk session required):
- `POST /api/agentic/report` — Pi agents and Zapier post here using x-api-key / HMAC CRTA signing; no Clerk session available on-device.
- `GET /api/agentic/stream` — SSE stream consumed by the FPE frontend before auth is established.

All other SACL routes **must have `requireAuth` middleware**:
- `GET /api/agentic/reports` — exposes stored telemetry history
- `GET /api/agentic/metrics` — exposes 30-day time-series
- `POST /api/agentic/synthesize` — invokes GPT-4o at project expense
- `GET /api/agentic/intelligence` — exposes AI synthesis results
- `POST /api/agentic/command` — dispatches relay commands signed with GP_RELAY_JWT_SECRET
- `GET /api/agentic/status` — exposes system health and active sources

**Why:** `saclRouter` is mounted before `protectedRouter` in `routes/index.ts` (public routes must be). Without per-route `requireAuth`, the sensitive endpoints are world-accessible.

## How to apply
When adding a new route to `sacl.ts`, decide: is it called by a Pi agent/Zapier with no Clerk session? If yes, public is OK. If it exposes data or triggers AI/relay actions, add `requireAuth as (req: Request, res: Response, next: NextFunction) => void` as the second argument.
