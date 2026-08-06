---
name: FAM-GPWB GP Writing Platform Bridge
description: GP-#2005–#2009; GPWB-CR/CGOV-CR/GPWS-CR/CPRV-CR/GPWAI-CR; creative platform relay + 3-agent content governance + CRTA provenance receipts; patent GP-NP-112; next free GP-#2010
---

## FAM-GPWB — GP Writing Platform Bridge

**Invention range:** GP-#2005 – GP-#2009
**Patent:** GP-NP-112 (provisional — preparing)
**TOTAL_INVENTIONS after this family:** 1009
**Next free GP-#:** 2010

### Inventions

| Code     | Name                                    | Description |
|----------|-----------------------------------------|-------------|
| GPWB-CR  | GP Writing Bridge Core Receipt          | Bidirectional relay, platform sync, VCG govern gate |
| CGOV-CR  | Creative Content Governance Receipt     | 3-agent AI review (originality, quality, IP verdict) |
| GPWS-CR  | GP Writing SpiderClaw V2 Node           | Platform registered as SpiderClaw V2 edge node |
| CPRV-CR  | Content Provenance Receipt              | CRTA chain seal for every completed creative work |
| GPWAI-CR | GP Writing AI Governance Overlay        | AI governance team oversight of creative pipeline |

### Platform

**gpwriting.replit.app** — Guardian Posse Creative Platform
Studios: Comic Studio · Book Studio · Writing Studio · Library
Pro subscription tier (Whop-backed)

### Architecture

**Bridge route:** `artifacts/api-server/src/routes/gpwriting-bridge.ts`
- Auth: `x-api-key` header against `KOJIE_API_KEY` (VCG govern gate, same as artrails/codesearcher)
- `GET  /api/gpwriting/status`             — public bridge health
- `POST /api/gpwriting/platform-sync`      — GPWriting heartbeat
- `GET  /api/gpwriting/posture`            — SpiderClaw V2 governance posture
- `POST /api/gpwriting/content-receipt`    — CRTA seal for a creative work (CPRV-CR)
- `POST /api/gpwriting/content-governance` — 3-agent review (CGOV-CR)
- `GET  /api/gpwriting/receipts`           — sealed log
- `GET  /api/gpwriting/sdk`               — public SDK instructions

**Content governance engine:** `artifacts/api-server/src/lib/gpwritingContentGovernance.ts`
- OriginalityAnalyst (GPT-4o): originality, voice consistency, plagiarism signals
- QualityGuardian (Gemini 2.5 Flash): AI-generation tells, prose craft
- GovernanceWitness (Claude Sonnet): IP/copyright cross-examination, binding verdict
- Agents 1+2 parallel; Witness cross-examines and weights 50%
- All three use raw fetch (no SDK imports) matching legalImageForensics.ts pattern

**DB:** `gpwriting_content_receipts` table + `idx_gpwriting_receipts_author` + `idx_gpwriting_receipts_work` (confirmed ready on boot)

**Ecosystem UI:** `artifacts/atombeam-grid/src/components/Ecosystem.tsx` — amber/gold "Connected Platform" card linking to gpwriting.replit.app, bridge status, and SDK docs

### Why raw fetch for agents (not SDK)
All AI agents in this codebase use raw fetch against the Replit AI Integrations proxy URLs, not the `openai` or `@anthropic-ai/sdk` packages. The proxy base URL and key come from `AI_INTEGRATIONS_*` env vars. SDK imports cause ERR_MODULE_NOT_FOUND at boot.

### SDK for GPWriting to implement
The `GET /api/gpwriting/sdk` endpoint returns the full quickstart snippet. GPWriting needs:
1. `KOJIE_API_KEY` set in its environment
2. Heartbeat: `POST /api/gpwriting/platform-sync` every 5 minutes
3. Receipt on work save: `POST /api/gpwriting/content-receipt`
4. Governance review (optional): `POST /api/gpwriting/content-governance`
