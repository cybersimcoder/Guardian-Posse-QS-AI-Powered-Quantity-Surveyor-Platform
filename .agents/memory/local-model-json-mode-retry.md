---
name: Local-model JSON-mode retry coverage
description: Which AI routes need withoutJsonMode()/extractJsonObject() and which don't, for the offline local-model edition.
---

The offline local-model edition (`AI_PROVIDER_DEFAULT=local`) routes every
OpenAI-compat call through `resolveOpenAICompatEndpoint()` +
`adaptChatBodyForEndpoint()`. That covers base-URL/model/max_tokens
adaptation, but NOT JSON-mode compatibility: some local servers (older
llama.cpp builds, some LM Studio versions) reject
`response_format: {type:"json_object"}` outright with a 4xx.

Any route that sets `response_format: json_object` on its own `fetch()`
call needs the retry pattern from `document-assist.ts`:
1. Extract `requestUrl`/`headers`/`timeoutMs`/`body` as named variables so
   the request can be re-sent.
2. On a non-ok response from a **local** endpoint whose error text matches
   `/response_format|json_object|json mode/i`, retry once with
   `withoutJsonMode(body)` (from `localAiConfig.ts`).
3. Parse the final response with `extractJsonObject(content)` instead of a
   bare `JSON.parse()` — it recovers JSON wrapped in a markdown fence or
   preceded by preamble text, which local models often add even when told
   not to.

**Which routes need it:** only routes that build their own `fetch()` with
`response_format: json_object` directly. As of 2026-07, that's
`document-assist.ts` (reference) plus 11 others: watchdog, triad,
supply-chain, reg-assist, recommend-calculators, page-intelligence,
nuclear-ai, data-normalize, baselines (compliance-scan), autospec-ai,
compliance-review.

**Which routes don't:** routes going through `aiClient.ts`'s `chat()`
helper already normalize the local path internally (recruiter-agent,
recruiting, voice, lead-on-pipe-ai, nda-isotope-id, schedules). Vision
routes that don't request JSON mode at all (e.g. `photos.ts`'s
`callCompareVision`, which relies on prompt instructions + manual fence
stripping) don't need it either — check for `response_format` in the
request body before assuming a route is in scope.
