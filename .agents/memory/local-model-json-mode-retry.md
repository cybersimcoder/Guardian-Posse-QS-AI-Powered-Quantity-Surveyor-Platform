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

**Test coverage (as of 2026-07):** 7 of the 12 routes with this pattern now
have their own local-model integration test — document-assist (reference,
has a `never-respond`/timeout case), autospec-ai (no-DB, 502-on-AI-failure),
data-normalize (no-DB, silently degrades to `{}`/200), nuclear-ai (no-DB,
502/500/400 posture, its local timeout is hardcoded to 120s and does NOT
read `AI_LOCAL_TIMEOUT_MS` so a fast 504 test isn't feasible), compliance-review
(no-DB, has its own prompt-injection 400 gate + a distinct 500 "AI returned
invalid JSON" for unparsable model text, also hardcodes its local timeout),
watchdog and recommend-calculators (both DB-backed — need a seeded
`qs_projects` row via `@workspace/db`/`projectsTable`, 404 if missing — and
both degrade to a 200 fallback response with `source:"fallback"` on ANY AI
failure, never 502/504; mount routers at `"/api"` in a test app, not
`"/api/projects"` — the route path itself already starts with
`/projects/:id/...`). Remaining untested: triad, supply-chain, reg-assist,
page-intelligence, baselines — same real-HTTP-mock-server pattern applies;
check each route's actual failure posture (fallback-200 vs 502/500) before
writing assertions.
