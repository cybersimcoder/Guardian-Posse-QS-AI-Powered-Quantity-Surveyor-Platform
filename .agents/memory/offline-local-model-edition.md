---
name: Offline Local-Model Export Edition
description: Self-hosted local-model deployment path — how the AI-provider swap is wired and its honesty boundaries
---

## What it is
A self-hosted deployment target (docs/offline-edition/) letting a user run the whole platform + a local LLM (Ollama/LM Studio/MLX) instead of the hosted `AI_INTEGRATIONS_*` proxy. `AI_PROVIDER_DEFAULT=local` switches every call through `aiClient.ts`'s `chat()`/`chatWithFallback()`. Routes that build their own `fetch()` directly against `AI_INTEGRATIONS_OPENAI_BASE_URL` (there are ~25 of these) instead need `localAiConfig.ts`'s `resolveOpenAICompatEndpoint()` — only `document-assist.ts` was migrated as the reference; the rest still hardcode the hosted OpenAI endpoint and won't honor the local switch until migrated the same way.

**Why:** Two different AI-calling patterns coexist in api-server (shared `aiClient.ts` vs. per-route hardcoded fetch) — a local-model switch has to cover both, and migrating all ~25 hardcoded routes was out of scope for the first pass, so most of them are silently NOT offline-capable yet.

**How to apply:** Before claiming a route works in offline mode, grep it for `AI_INTEGRATIONS_OPENAI_BASE_URL` — if found directly (not via `aiClient.ts`/`localAiConfig.ts`), it ignores `AI_PROVIDER_DEFAULT=local` and still calls the hosted endpoint.

## Verifying against a real local server when the sandbox can't run one
This dev sandbox cannot run a real Ollama/LM Studio/MLX process (no GPU; pulling a model binary hits a hard "Disk quota exceeded" well before `df` shows the mount as full — don't retry the same download, it's a real wall not flaky). Verify the wiring instead with a hand-rolled real HTTP server that speaks the OpenAI-compat `/v1/chat/completions` contract: it proves the response-parsing/retry logic works over real bytes on the wire, not just that the caller builds the right request — but it can't validate a specific real model's output quality.

**Why:** a local-model retry/parse fallback path (triggered only when a real local server misbehaves in a specific way) is easy to leave untested if verification only mocks the HTTP client in-process.

**How to apply:** before trusting a "local model support" claim for an AI route, check whether its incompatibility-handling (JSON-mode retry, fenced-JSON recovery, response-shape validation) has a test that drives it over a real socket — a passing typecheck alone does not mean the fallback path has ever executed.

## Fine-tuning data honesty gap
The DB has no table storing AI-drafted section text (document-assist's drafts are shown to the user and audited as metadata only — doc type, section, confidence — never the draft body itself). So there is no ready supervised fine-tuning dataset to export; `export-offline-training-data.ts` only produces (a) real Knowledge Bank text for unsupervised domain adaptation and (b) unlabeled prompt templates. A user must supply their own reviewed prompt→completion pairs before LoRA fine-tuning.

**Why:** avoids fabricating "ground truth" completions that were never actually reviewed by a human — would silently train a model on invented text.
