---
name: FAM-ZEB Zapier Evidence Bridge
description: GP-#2200–#2209, GP-NP-131; inbound Zapier webhook → 5-framework AI control mapper → CRTA-sealed zap_evidence → CEA promotion; outbound digest push
---

## What it is
Runtime-bootstrapped backend family that turns any Zapier-connected business event into a sealed, control-mapped compliance evidence record. Every POST to `/api/zapier/evidence` auto-classifies to CMMC L2 / NIST 800-53 / NIST AI RMF / NERC CIP / NRC 10 CFR, CRTA-seals the result, stores it in `zap_evidence`, and optionally pushes a digest outbound to a Zapier catch hook.

## Inventions
- **ZEBA** — Inbound evidence anchor (POST /evidence)
- **ZEBC** — Control auto-classifier (25-pattern keyword + Anthropic AI fallback)
- **ZEBR** — Evidence receipt store (GET /evidence/:id)
- **ZEBS** — CRTA reseal (POST /evidence/:id/reseal)
- **ZEBP** — Promote to CEA vault (POST /evidence/:id/promote → cea_controls)
- **ZEBG** — Bridge status gateway (polls 6 stores)
- **ZEBH** — Evidence hub list (GET /evidence, framework/status/source filters)
- **ZEBQ** — MCP query endpoint + CMMC gap analysis (POST /query)
- **ZEBO** — Outbound digest pusher (ZAPIER_OUTBOUND_WEBHOOK_URL, non-blocking)
- **ZEBX** — Posture export by-framework/by-status (GET /posture)

## Control mapper (`zapierControlMapper.ts`)
- 25 RegExp patterns → control refs across 5 frameworks
- AI path: Anthropic `claude-3-5-haiku-20241022`, 8-second timeout; falls back gracefully when env vars absent
- Merges AI + keyword results; caps at 8 controls; boosts confidence when 2+ patterns hit same control
- Exports: `mapToControls(source, eventType, description): Promise<MappingResult>`

## Key design decisions
- **drizzle db.execute(sql`...`)** — not pool.query(); use `String(req.params["id"])` to avoid TS2345 on Express params typing
- **Dynamic filters** handled with separate if/else branches (not dynamic sql concatenation) to stay type-safe
- **CEA promotion** gracefully skips if `cea_controls` table doesn't exist in the deployment
- **Outbound push** is fire-and-forget (void + AbortSignal.timeout(5000)); never blocks the 201 response
- **`sql.raw()`** used in bridge-status checkTable helper (table name is not a user input — safe)

## Table
- `zap_evidence`: id, source, event_type, description, raw_payload (jsonb), controls_mapped (jsonb), primary_framework, primary_control, mapping_method, crta_tag, promoted, promoted_at, cea_link_id, status, created_at

## Routes
`/api/zapier/` — 9 distinct paths (GET+POST /evidence count as one path in router.stack)

## UI
`/zapier-evidence` → `ZapierEvidenceInbox.tsx`
4 tabs: Inbox (expand → controls + promote) · Posture (bars + status) · Bridge (6-store grid + webhook ref) · Ingest (manual test form)
Orange palette (ZAP=#f97316); per-framework pill colors in FRAMEWORK_COLORS map.

## GP record
- GP-#2200–#2209 · GP-NP-131 (preparing)
- TOTAL_INVENTIONS = 1,209
- Next free GP: #2210

**Why:** This closes the "evidence goes in but nothing maps it" gap — every external business tool event (GitHub push, Linear ticket, Google Sheet row, etc.) now automatically becomes a compliance artifact with control citations, ready for audit, without any manual tagging.
