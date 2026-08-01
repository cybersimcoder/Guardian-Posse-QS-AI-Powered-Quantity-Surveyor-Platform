---
name: GP Slack Agent Bridge + AOSS Offline Sync
description: GP-#1754 SABR-CR + GP-#1755 AOSS-CR — Slack channel registry, per-message HMAC receipts, offline task sync; next free GP-#1756.
---

# GP Slack Agent Bridge (SABR-CR + AOSS-CR)

**GP Numbers:** GP-#1754–#1755  
**Filed:** 2026-08-01  
**Next free:** GP-#1756

## Inventions

| GP# | Code | Title |
|-----|------|--------|
| GP-#1754 | SABR-CR | Slack Agent Bridge Receipt — per-message HMAC-SHA256 receipt keyed to channel+payload+ts |
| GP-#1755 | AOSS-CR | Agent Offline Sync Summary Receipt — batch offline task dump to Slack on reconnect |

## Architecture

**Backend:** `artifacts/api-server/src/routes/slack-bridge.ts`  
Mounted at root (no prefix) via `router.use(slackBridgeRouter)` in routes/index.ts.

### Endpoints
| Endpoint | Purpose |
|---|---|
| `GET /api/slack/channels` | List all 6 standard GP channels with configured/unconfigured status |
| `POST /api/slack/channels` | Register a Slack incoming webhook URL for a named channel |
| `DELETE /api/slack/channels/:name` | Remove webhook (sets to NULL, marks inactive) |
| `POST /api/slack/send` | Ad-hoc post to any named channel |
| `POST /api/slack/agent-event` | Structured agent event — auto-routes to correct channel by event_type |
| `GET /api/slack/feed` | Recent message log (all channels or filtered) |
| `POST /api/slack/sync-offline` | AOSS-CR — reads offline_ops_tasks since last sync, posts to #gp-agents + mirrors |
| `GET /api/slack/sync-log` | History of AOSS-CR sync runs |
| `POST /api/slack/test/:channelName` | Ping test a configured channel webhook |

### DB Tables
- `slack_channel_configs` — one row per channel (webhook_url nullable = unconfigured)
- `slack_message_log` — every GP→Slack message (delivered or undelivered, with SABR-CR receipt)
- `slack_sync_log` — AOSS-CR audit trail per sync run

### Standard GP channels (seeded on first boot)
- `gp-agents` — general activity + offline sync
- `gp-compliance` — SpiderClaw drift + CMMC findings
- `gp-pentest` — PTFN-CR findings + pentest jobs
- `gp-patches` — WLPM-CR fleet patch receipts
- `gp-governance` — governance chain + Zapier trigger receipts
- `gp-crm` — CRM deal/contact updates

**Frontend:** `artifacts/guardian-crm/src/pages/AgentCommsSlack.tsx`  
Route: `/agent-comms` | Nav: "Agent Comms" (MessageSquare icon, between Secure Comms and Communications)

## Graceful degradation
- No webhook URL → message stored in `slack_message_log` with status `undelivered` for replay
- Offline → same queue pattern as Zapier triggers in `sc-offline-ops.ts`

## Zapier → Slack routing (ZCOA-CR GP-#1752 integration)
Six Zapier triggers from ProjectDetail Governance tab auto-route:
- pentest-critical → `#gp-pentest`
- patch-deployed → `#gp-patches`
- compliance-report → `#gp-compliance`
- governance-drift → `#gp-governance`
- high-finding → `#gp-pentest`
- ato-expiry-60d → `#gp-governance`

**Why:** Slack is the human-readable visibility layer. Agents work offline and queue everything; AOSS-CR ensures no activity is invisible once connectivity restores. SABR-CR gives auditors a tamper-evident delivery record without needing Slack admin access.

**How to apply:** Wire a Slack Incoming Webhook URL (https://hooks.slack.com/…) per channel. POST /api/slack/agent-event for any new agent event type; add to channelMap in slack-bridge.ts if a new domain channel is needed. Next GP# = GP-#1756.
