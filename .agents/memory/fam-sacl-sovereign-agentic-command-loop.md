---
name: FAM-SACL Sovereign Agentic Command Loop
description: GP-#2240–#2249 · GP-NP-134 — closed-loop agentic system connecting Pi1, Zapier, SpiderClaw to FPE via SSE + GPT-4o synthesis
---

# FAM-SACL — Sovereign Agentic Command Loop

**GP-#2240–#2249 · GP-NP-134**

## Invention codes
- SACLA-CR — Agentic Report Ingest (SSE + CRTA-anchored per message)
- SACLB-CR — Secure Agent Channel (ML-KEM-768 + HMAC bootstrap)
- SACLC-CR — Zapier→Agent Normalizer (webhook payloads → agentic schema)
- SACLD-CR — SpiderClaw→Agent Bridge (compliance events → report stream)
- SACLE-CR — Pi Telemetry Aggregator (Pi heartbeats → unified metrics feed)
- SACLF-CR — Metrics Time-Series Store (90-day compressed rolling history)
- SACLG-CR — Intelligence Synthesizer (GPT-4o: past metrics → FP recommendations)
- SACLH-CR — FPE Action Queue Bridge (AI recommendations → action queue injection)
- SACLI-CR — Agent Command Dispatch (hub → Pi/agent via GP Relay + CRTA receipt)
- SACLQ-CR — Sovereign Command Seal (CRTA-chained audit log of all agentic decisions)

## Implementation files

**Backend** — `artifacts/api-server/src/routes/sacl.ts` (default export `saclRouter`)
- Runtime-bootstrapped tables: `agentic_reports`, `agentic_commands`, `agentic_intelligence`
- Mounted in `routes/index.ts` at line ~997 (BEFORE protectedRouter at ~1032)
- Native `fetch` (Node 18 built-in) — do NOT use `node-fetch`
- `db.query()` calls must NOT use generic type arguments (`db.query<T>` → TS2347 error)
- SSE clients stored in module-scope `Set<(data: string) => void>`

**Why:**
`pg.Pool.query` in the version used by api-server is not typed with generics; cast the result with `as any` or use untyped query.

**Frontend** — `artifacts/forward-plan-engine/src/`
- Page: `pages/agentic-intelligence.tsx` (route `/agentic`)
- Nav: `components/fpe/shell.tsx` — "Agentic Intel" with LIVE badge
- Types + hooks: `lib/api.ts` (appended at end: AgenticReport, AgenticIntelligence, etc.)
- Upgrades page: `pages/upgrades.tsx` — reduced from 4 Pi cards to 1 (Pi1 only, with SACL panel)
- Action Queue footer: "SACL" added to source list

## Auth behavior
- SACL routes are mounted BEFORE `protectedRouter` — Clerk sessions NOT required for ingest
- Browser console shows 401 in unauthenticated screenshot contexts — this is normal; logged-in FPE users carry Clerk sessions and all API calls succeed
- `POST /api/agentic/report` is intended public for Pi agents and Zapier

## Next free
GP-#2250
