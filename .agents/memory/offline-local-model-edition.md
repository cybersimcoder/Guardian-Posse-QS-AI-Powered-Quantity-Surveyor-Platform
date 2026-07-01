---
name: Offline Local-Model Export Edition
description: Self-hosted local-model deployment path — how the AI-provider swap is wired and its honesty boundaries
---

## What it is
A self-hosted deployment target (docs/offline-edition/) letting a user run the whole platform + a local LLM (Ollama/LM Studio/MLX) instead of the hosted `AI_INTEGRATIONS_*` proxy. `AI_PROVIDER_DEFAULT=local` switches every call through `aiClient.ts`'s `chat()`/`chatWithFallback()`. Routes that build their own `fetch()` directly against `AI_INTEGRATIONS_OPENAI_BASE_URL` (there are ~25 of these) instead need `localAiConfig.ts`'s `resolveOpenAICompatEndpoint()` — only `document-assist.ts` was migrated as the reference; the rest still hardcode the hosted OpenAI endpoint and won't honor the local switch until migrated the same way.

**Why:** Two different AI-calling patterns coexist in api-server (shared `aiClient.ts` vs. per-route hardcoded fetch) — a local-model switch has to cover both, and migrating all ~25 hardcoded routes was out of scope for the first pass, so most of them are silently NOT offline-capable yet.

**How to apply:** Before claiming a route works in offline mode, grep it for `AI_INTEGRATIONS_OPENAI_BASE_URL` — if found directly (not via `aiClient.ts`/`localAiConfig.ts`), it ignores `AI_PROVIDER_DEFAULT=local` and still calls the hosted endpoint.

## Fine-tuning data honesty gap
The DB has no table storing AI-drafted section text (document-assist's drafts are shown to the user and audited as metadata only — doc type, section, confidence — never the draft body itself). So there is no ready supervised fine-tuning dataset to export; `export-offline-training-data.ts` only produces (a) real Knowledge Bank text for unsupervised domain adaptation and (b) unlabeled prompt templates. A user must supply their own reviewed prompt→completion pairs before LoRA fine-tuning.

**Why:** avoids fabricating "ground truth" completions that were never actually reviewed by a human — would silently train a model on invented text.
