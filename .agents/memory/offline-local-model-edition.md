---
name: Offline Local-Model Export Edition
description: Self-hosted local-model deployment path — how the AI-provider swap is wired and its honesty boundaries
---

## What it is
A self-hosted deployment target (docs/offline-edition/) letting a user run the whole platform + a local LLM (Ollama/LM Studio/MLX) instead of the hosted `AI_INTEGRATIONS_*` proxy.

## Two AI-calling patterns coexist

### Pattern A — `aiClient.ts` (`chat()` / `chatWithFallback()`)
`AI_PROVIDER_DEFAULT=local` is fully honored by BOTH functions:
- `chat()` calls `resolveProvider()` which redirects to local when the env is set.
- `chatWithFallback()` resolves the override once at the top and routes BOTH the primary and fallback attempts to `local` — no cloud call is ever made, and no cloud API key is needed. This was fixed after the initial pass (previously `pinProvider: true` bypassed `resolveProvider()`).

Integration test: `src/routes/lead-on-pipe-ai.local-model.integration.test.ts` proves offline mode through a real HTTP mock — including the fallback-also-goes-to-local case and the no-cloud-key environment.

### Pattern B — per-route direct `fetch()` against `AI_INTEGRATIONS_OPENAI_BASE_URL`
Routes that build their own fetch() need `localAiConfig.ts`'s `resolveOpenAICompatEndpoint()` instead. Several routes were migrated (autospec-ai, nuclear-ai, compliance-review, watchdog, recommend-calculators, data-normalize, document-assist). Before claiming a route is offline-capable, grep it for `AI_INTEGRATIONS_OPENAI_BASE_URL` — if found directly, it still ignores `AI_PROVIDER_DEFAULT=local`.

**Why:** Two different AI-calling patterns coexist — a local-model switch must cover both. Pattern A routes (`chatWithFallback`) are now fully covered; Pattern B routes need per-route migration.

## Verifying against a real local server
This dev sandbox cannot run a real Ollama/LM Studio/MLX process (no GPU; model binary download hits disk quota). Verify wiring with a hand-rolled real HTTP server speaking the OpenAI-compat `/v1/chat/completions` contract — proves response-parsing/retry logic over real bytes, not just that the caller builds the right request.

**How to apply:** before trusting a "local model support" claim, check whether incompatibility-handling (JSON-mode retry, fenced-JSON recovery, response-shape validation) has a test that drives it over a real socket.

## Fine-tuning data honesty gap
The DB has no table storing AI-drafted section text (document-assist's drafts are audited as metadata only — never the draft body). So there is no ready supervised fine-tuning dataset; `export-offline-training-data.ts` only produces (a) real Knowledge Bank text for unsupervised domain adaptation and (b) unlabeled prompt templates. A user must supply their own reviewed prompt→completion pairs before LoRA fine-tuning.
