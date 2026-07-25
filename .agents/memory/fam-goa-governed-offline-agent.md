---
name: FAM-GOA Governed Offline Agent Platform
description: 40-patent family for local AI agent pre-equipping, system command governance, daily ops briefing, and inference audit trail.
---

## Patent Chains
- **FAM-AEQ** (GP-#1085–#1094): Agent Equipment — AEQS/AEQT/AEQA/AEQV/AEQP/AEQI/AEQR/AEQM/AEQC-SD
- **FAM-SCA** (GP-#1095–#1104): System Command Agent — SCAP/SCAE/SCAD/SCAF/SCAN/SCAL/SCAI/SCAR/SCAS-SD
- **FAM-DOB** (GP-#1105–#1114): Daily Ops Briefing — DOBS/DOBC/DOBF/DOBP/DOBI/DOBR/DOBM/DOBA/DOBT-SD
- **FAM-MGV** (GP-#1115–#1124): Model Governance — MGVP/MGVT/MGVS/MGVA/MGVU/MGVR/MGVC/MGVL/MGVO-SD

**Next free: GP-#1125**

## Files Built
- `artifacts/api-server/src/lib/inferenceAudit.ts` — shared `logInference()` utility; creates `sc_inference_audit` lazily
- `artifacts/api-server/src/routes/sc-agent-equipment.ts` — GET /agent/internet-probe, GET /agent/checklist
- `artifacts/api-server/src/routes/sc-command-agent.ts` — POST /agent/command/propose + /execute, GET /agent/command/history, GET /agent/db-doctor, GET /agent/firewall, GET /agent/system-health
- `artifacts/api-server/src/routes/sc-daily-briefing.ts` — GET/POST /agent/briefing/latest|generate|history; `sc_daily_briefings` table
- `artifacts/api-server/src/routes/sc-inference-audit.ts` — GET/POST /agent/inference-audit; stats; model filter
- `artifacts/guardian-qs/src/pages/SpiderclawAgentHub.tsx` — 4-tab hub: Status / Command Lab / Daily Briefing / Audit Trail

## Key Design Decisions
**Why explicit cast pattern for pool.query generics:** `@workspace/db` pool doesn't propagate `query<T>` generics to `.rows` under noImplicitAny. Always cast: `(rows as RowType[]).map((r: RowType) => ...)`.

**Command safety gate:** ALLOW_PATTERNS regex array (read-only sys + maintenance cmds) + DENY_PATTERNS (destructive). Unknown cmds blocked by default. All executions stored in `sc_command_history` with SHA-256 hash receipt `SCAE-{id}-{hash}`.

**Daily briefing:** Collects OS (loadavg, mem, uptime, df), DB (size, bloat, connections, job runs), RAG metrics → AI narrative + action items JSON. `sc_daily_briefings` has UNIQUE on `date_key` (ISO date string) so one per day; forced regeneration uses ON CONFLICT DO UPDATE.

**Inference audit:** Every AI call from any GOA route logs to `sc_inference_audit` via `logInference()`. Stores prompt+response SHA-256 hashes (first 16 chars), duration, token count, route label.

**Internet probe:** Hits `dns.google/resolve` with 4–5s AbortSignal.timeout. Returns latencyMs, online bool, currentProvider, recommendation string.
