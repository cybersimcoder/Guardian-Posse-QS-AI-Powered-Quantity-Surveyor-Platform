---
name: Calc Prompt Guard + Intelligence MCP
description: Second-order injection defense for AI-backed calculator routes, plus the GP Intelligence Layer MCP server and Zapier doc-ingest bridge.
---

# Calc Prompt Guard — `calcPromptGuard.ts`

**Rule:** All AI-backed Kojie Tools calculator routes run request bodies through `calcGuardMiddleware` before the handler sees them. Sanitizes all string fields using two layers: the existing `promptInjectionGuard.ts` patterns + calc-specific patterns (value override, formula injection, output manipulation, radiation-specific manipulation). Wraps platform data in a `DATA_CONTEXT` envelope at prompt-assembly time via `wrapCalcContext()`.

**Why:** Auto-populated platform data (project names, activity descriptions, document text) flows from the DB into LLM prompts — a second-order injection vector that doesn't require the attacker to touch the calculator UI directly.

**How to apply:**
- Import `calcGuardMiddleware` from `services/calcPromptGuard.ts` and apply to any route whose handler reads `req.body` string fields into an LLM prompt.
- Already wired in `app.ts` for: `/api/nuclear-ai`, `/api/document-assist`, `/api/compliance-review`, `/api/recommend-calculators`, `/api/autospec-ai`, `/api/vision-question`, `/api/reg-assist`, `/api/contractor-forensics`, `/api/chat`, `/api/sdk/document/process`.
- `requireCalcAuth` middleware runs in **warn-only mode** by default. Set `CALC_AUTH_ENFORCE=true` env var to flip to hard-block (401) for anonymous AI calls.
- Flagged hits logged to `calc_injection_audit_log` DB table (created at startup).
- `wrapCalcContext(text)` wraps platform data in `<<<DATA_FENCE_START>>>` / `<<<DATA_FENCE_END>>>` — use this in every prompt that interpolates project/document data.

# GP Intelligence Layer MCP Server — `routes/mcp-intelligence.ts`

**Endpoints:**
- `GET  /api/mcp/intelligence`         — tools/list manifest
- `POST /api/mcp/intelligence`         — JSON-RPC 2.0 tool execution
- `GET  /api/mcp/intelligence/health`  — liveness
- `GET  /api/mcp/intelligence/audit`   — calc injection audit log (full key only)

**Tools:** `gp_kb_search`, `gp_kb_ingest`, `gp_kb_summary` (open), `gp_project_list`, `gp_compliance_scan`, `gp_zapier_push`

**Auth:** `KOJIE_API_KEY` / `ADMIN_KEY` → full tier; `MARKETING_API_KEY` → read-only; no auth → `gp_kb_summary` only.

**Why:** Exposes the Knowledge Bank and compliance posture to AI agents (Claude Desktop, Zapier AI steps, etc.) without requiring UI access.

**Registered in:** `routes/index.ts` as `router.use(mcpIntelRouter)` (no path prefix — routes begin `/api/mcp/...`).

**MCP skill doc:** `.local/mcp_skills/intelligence/SKILL.md`

# Zapier Doc-Ingest Bridge — ZEB additions

Two new routes appended to `routes/zapier-evidence-bridge.ts`:

- `POST /api/zapier/doc-ingest` (ZEBDI-CR) — accepts `{filename, content|url, source, tags}`, fetches URL or uses base64, delegates to `parse-universal`, returns CRTA receipt. Auth: KOJIE_API_KEY / MARKETING_API_KEY / ADMIN_KEY Bearer token.
- `POST /api/zapier/outbound-push` (ZEBOP-CR) — pushes a signed digest to any `target_url` with `X-GP-Signature` + `X-GP-Timestamp` headers. Auth: KOJIE_API_KEY / ADMIN_KEY.

**Inbound Zap:** gpcybersecurity.com RSS/new-post trigger → Webhooks POST to `/api/zapier/doc-ingest` with `url` field.
**Outbound Zap:** GP pushes evidence receipt → external portal/Slack.
