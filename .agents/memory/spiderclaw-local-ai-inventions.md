---
name: SpiderClaw Local AI Inventions #6–#10
description: Five fully-wired local AI features built on Ollama — RAG, Shootout, Scheduled Jobs, Relay Chat, Context Meter — with backend routes, DB tables, and guardian-qs UI pages.
---

# SpiderClaw Local AI Inventions #6–#10

## Summary
All five built in one session. Future GP patent chains (#1085+) will mint around these features.

## Invention #10 — SpiderClaw RAG
- Route: `artifacts/api-server/src/routes/sc-rag.ts` → `/api/spiderclaw/rag/*`
- DB tables: `sc_rag_docs`, `sc_rag_chunks` (lazy-created on first request)
- Embedding: Ollama `/v1/embeddings` (OpenAI-compat); cosine similarity in JS (no pgvector needed)
- Page: `SpiderclawRag.tsx` → `/spiderclaw-rag`

**Why:** Cosine similarity over JSONB float arrays works fine for small local corpora; avoids pgvector extension requirement on Pi.

## Invention #9 — Model Shootout + Prompt Vault
- Route: `sc-shootout.ts` → `/api/spiderclaw/shootout/*` and `/api/spiderclaw/prompt-vault`
- DB table: `sc_prompt_vault` (win_count tracks preferred prompts)
- GET `/shootout/models` calls Ollama `/api/tags` (native, not /v1) to list installed models
- Page: `SpiderclawShootout.tsx` → `/spiderclaw-shootout`

## Invention #8 — Scheduled AI Jobs
- Route: `sc-jobs.ts` → `/api/spiderclaw/jobs*`
- DB tables: `sc_ai_jobs`, `sc_ai_job_runs` (output_hash = sha256 of output, first 16 chars)
- Scheduler: `setInterval(60_000)` in-process; starts lazily on first GET; no node-cron dep
- Schedule types: `interval_minutes`, `daily`, `weekly`
- Page: `SpiderclawJobs.tsx` → `/spiderclaw-jobs`

## Invention #7 — Relay Chat
- Route: `sc-relay-chat.ts` → `/api/spiderclaw/relay-chat/*`
- SSE broadcast: module-level `Set<Response>` — any connected client gets all messages
- DB table: `sc_relay_messages`; AI reply is sent async after HTTP 200 to user
- Page: `SpiderclawRelayChat.tsx` → `/spiderclaw-relay`; random call-sign labels

## Invention #6 — Context Window Meter
- Route: `sc-context-meter.ts` → `/api/spiderclaw/context-meter/*`
- Hardcoded context window table for 20+ common Ollama models; falls back to 4096
- Token estimation: `Math.ceil(total_chars / 3.8)` (approximation, no tokenizer dep)
- Auto-summarize button appears at 70%+ fill; uses relay-chat backend for the summary call
- Page: `SpiderclawContextMeter.tsx` → `/spiderclaw-context-meter`

## Registration
- All 5 routes added to `routes/index.ts` under `/spiderclaw` prefix
- All 5 pages imported and routed in `App.tsx`
- Sidebar: `"SpiderClaw Local AI"` emerald group added to `Sidebar.tsx` (between "Platform" and "AI Intelligence")

## Key caveats
- RAG embedding requires an embedding-capable model pulled in Ollama (e.g. `nomic-embed-text`); text models may return empty embeddings
- Relay Chat SSE clients reset on server restart (in-memory only)
- Scheduled job `next_run_at` after a run-now always resets to +60min regardless of schedule; intentional to avoid immediate re-trigger
