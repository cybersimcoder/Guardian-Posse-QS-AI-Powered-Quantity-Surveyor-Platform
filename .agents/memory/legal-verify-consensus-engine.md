---
name: Legal Verify Multi-Model Consensus Engine
description: GPT-5 lead + Claude adversarial + Gemini citation 3-way consensus for Verified Legal AI; engine=consensus param on POST /legal-verify
---

# Legal Verify Consensus Engine

## Service file
`artifacts/api-server/src/services/legalVerifyConsensusEngine.ts`

## How it works
Three agents run in parallel via `Promise.allSettled`:
1. **gpt-lead** (GPT-4o, upgrades to GPT-5 when proxy supports it) — primary drafter
2. **claude-adversarial** (Claude Opus 4.5) — challenges, finds counter-examples, lowers confidence when evidence is thin
3. **gemini-citation** (Gemini 2.5 Flash) — verifies citations are good law, checks jurisdictional exceptions

### Reconciliation
- **verdict**: majority vote (2-of-3); tie → "conflict" (conservative)
- **confidence**: trimmed mean (drop highest outlier when n=3)
- **stable**: true only when all responding agents agree on verdict

## Integration point
`artifacts/api-server/src/routes/legal-verify.ts` — the `POST /legal-verify` handler now reads `req.body.engine`:
- `"gemini"` (default) — existing Gemini-only path, fully backward compatible
- `"consensus"` — calls `runConsensusVerification`, returns enriched response with `agent_votes`, `stable`, `lead_model`

Consensus results are **not** persisted to the run ledger (marked `audit.persisted: false`). If the consensus path fails, falls back to the standard Gemini path.

## Frontend toggle
`artifacts/verified-legal-ai/src/pages/Demo.tsx`:
- Added `engine` state (default "gemini")
- Two-button selector: "Gemini (standard)" | "Multi-Model Consensus" rendered after jurisdiction select
- `runVerification()` now accepts optional `engine` 4th param; passed in POST body

## api.ts change
`artifacts/verified-legal-ai/src/lib/api.ts` `runVerification()` signature:
```ts
runVerification(question, jurisdiction, forceCurated=false, engine="gemini")
```

**Why:** Single-model verification is fast but has no cross-model check. Consensus adds adversarial pressure and citation verification at the cost of ~3× latency and API spend. Kept as opt-in, not default.

## Model ID upgrade path
When GPT-5 is available in the Replit OpenAI proxy, change `LEAD_MODEL = "gpt-4o"` → `"gpt-5"` in `legalVerifyConsensusEngine.ts`. No other changes needed.
