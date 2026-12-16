# Governed cloud AI assistance

## Connected interfaces

The unified Jacob frontend now offers the configured GPT-5 mini cloud model in:

| Interface | Assistance | Execution route |
| --- | --- | --- |
| AI Console | Jacob platform and engineering questions | `sc-jacob/cloud/jacob` |
| AI Console, CMMC selection | Approved non-CUI evidence and gap-review guidance | `sc-jacob/cloud/cmmc` |
| Shared engineering review panels | Interpretation of operator-reviewed calculator context | `sc-jacob/cloud/calculator-engineering` |
| Shared nuclear interpretation panels | Nuclear calculator interpretation and review guidance | `sc-jacob/cloud/calculator-nuclear` |
| Browser desktop-companion console | Separately approved cloud questions | `sc-jacob/cloud/jacob` |
| Jill networking sandbox | Networking/security questions and evidence guidance | `sc-jill/networking/cloud/<topic>` |

The engineering and nuclear shared panels occur on 65 current calculator pages
across Kojie Tools and AutoSpec. Their deterministic calculation engines remain
unchanged. The root app supplies the authenticated cloud interface through a
presentation-only slot; integrated modules never receive its credentials.

## Operator flow

1. Sign in and establish the account's API session.
2. Enter a question. For calculator reviews, inspect and optionally redact the
   displayed context; only that reviewed text is sent.
3. Approve the current question and context for non-CUI cloud processing.
   Editing the question/context or changing accounts requires fresh approval.
4. Submit. The API retains an account- and exact-input-bound authorization before
   contacting the provider.
5. Read the answer and expand **Inference execution details**. Successful output
   is delivered after both the inference receipt and its governance link have
   been confirmed.
6. Inspect retained execution history or the shared recorded-agent-activity
   panel. **Verify this receipt** checks the stored binding and authenticated
   matching governance records.

## Retained execution details

Each provider attempt has a new run identifier and one completion observation.
The record includes:

- Verified account scope, workflow, calculator identifier when supplied,
  authorization reference, event identifier and receipt digest.
- Requested and returned model, provider response/request identifiers when
  reported, and provider timestamp when reported.
- Exact declared generation and SDK transport settings, including disabled
  provider completion storage, 45-second timeout and zero SDK retries.
- Start/completion timestamps, elapsed time, input/output byte counts and
  SHA-256 fingerprints, plus the approved context fingerprint.
- Input/output/total token counts and reported reasoning/cached-token counts.
  Unreported usage remains `null`, not an invented measurement.
- Finish reason, observed provider HTTP status, failure category and whether
  the provider was actually invoked.

Authorization and completion are separate linked observations, not two model
executions. Manual retries create new runs; the SDK performs no hidden retries.
Parameters, hashes and trace fields are bound into the canonical receipt.
Verification also checks the authorization's exact operation binding.

Raw questions, calculator context and answers are processed for the request,
but are not retained in this channel's governance ledger. Provider processing
is separate from ledger retention; `store:false` is not a blanket claim about
all provider retention. Replit AI Integrations usage is billed to Replit credits.

## Runtime and coverage

Installed Hub/local-model behavior remains local: this change does not silently
reroute local evidence, document stores, native training, device tools or CUI
to a cloud model. Cloud advice does not perform calculations, collect device
evidence, change firewalls, run scans, train models or make compliance decisions.

### Project/document and shared-client adapters

The detailed recorder also covers the following **provider adapters**, using
the internal receipt schema `gp.inference.adapter-execution.v1`. The existing
hosted-guidance response schema remains unchanged.

| Adapter / consumers | Operation and source scope | Provider behavior |
| --- | --- | --- |
| `routes/quick-ask.ts` | Project summary, BOQ/risk counts, submitted question, GP knowledge | Configured OpenAI-compatible endpoint; installed local mode retained |
| `routes/page-intelligence.ts` | Authorized project, selected page, BOQ and risk context | Same endpoint; a local JSON-mode rejection gets its own second attempt |
| `routes/document-assist.ts` | Exact document type/section, submitted draft, project brief, uploader/project-scoped Knowledge Bank rows | Same endpoint; local JSON-mode retry remains local |
| `lib/aiClient.ts` | Exact effective messages, authenticated API actor, request route and logical operation | Existing OpenAI/Grok/Grok-fast/default/model overrides; explicit fallback attempts recorded separately |
| `routes/schedules.ts`, `lib/predictionEngine.ts` | Schedule question / prediction polish, including the resolved project ID | Shared client; deterministic prediction fallback remains separate from model output |
| `services/llmJdParser.ts`, `llmJdWriter.ts`, `llmJdCloneRevise.ts` | Parse, write, clone/revise job descriptions; supplied description/brief/exemplar snapshots | Existing OpenAI primary / Grok fallback via shared client |
| `services/llmAutoQualify.ts`, `llmReplyTriage.ts` | Performance description, qualification suggestions, interview questions, reply triage | Existing OpenAI primary / Grok fallback via shared client |
| `routes/automations.ts`, `routes/chain-engine.ts` | Each email classification/draft, briefing, row/email extraction and individual AI chain step | Shared client; each actual call is a distinct operation |
| `routes/lead-on-pipe-ai.ts`, `routes/nda-isotope-id.ts` | Lead-pipe review / isotope advice from assembled request messages | Existing Grok-fast / OpenAI fallback via shared client |
| `routes/sdk.ts`, `routes/loot.ts`, `routes/pi2-enclave.ts` | SDK assistance, selected loot summary, read-only Enclave snapshot explanation | Existing choices via shared client; no device/command authority is granted |
| `routes/recruiting.ts`, `routes/recruiter-agent.ts`, `routes/recruiting-scout-priorities.ts`, `routes/voice.ts` | Only their `chat` / `chatWithFallback` calls: BDM, recruiter assistance, scout suggestions, transcript analysis | Existing choices via shared client; non-aiClient paths are **not** covered by this adapter |
| `services/scoutDraftPrompt.ts` | Type-only `ChatMessage` import | No provider invocation |

#### Admission and source approval

Project access uses the existing project owner/admin policy, with no owner
rewrites. Quick-ask and page-intelligence check it **before** loading context.
Document-assist does not adopt an ownerless global brief. Its Knowledge Bank
selection requires both the authenticated uploader and explicit
`context.projectId` provenance. Historical rows without those bindings are not
automatically made available to another account or project. A document request
without a project uses only its supplied section and regulatory guidance.

All shared-client provider calls require a verified API-session actor. The API
request context is isolated across concurrent requests, not a mutable global
actor. Standalone/background calls without that context are rejected before
provider I/O; a service cannot invent a `system` actor or treat a contact email
as authentication. Local-owner/operator session network restrictions still
apply. Project IDs resolved by schedule/prediction adapters are explicitly
carried into their receipts; account-only specialist operations retain
`projectId:null` rather than claiming project ownership.

Hosted calls additionally require `approvedNonCui:true` and
`approvedSourcesHash`, the SHA-256 of the **exact** `JSON.stringify(messages)`
snapshot assembled by the adapter. Without this approval, the project routes
return HTTP 409 with `sourceReview: {sourcesHash, messages}` and no provider
call. A caller must show/review that snapshot and explicitly resubmit the
approval. No automatic confirmation or approval is inferred from opening a
page. Source edits invalidate approval. This is an adapter admission contract,
not a claim that all legacy specialist screens already implement a review UI;
legacy callers without approval fail closed (or show their existing
deterministic fallback). Multi-operation workflows must obtain approval for
each distinct message snapshot; one snapshot does not approve future generated
inputs. Local calls need no cloud approval, and even a per-call provider pin
cannot override `AI_PROVIDER_DEFAULT=local`.

#### Attempt records and limits

The adapter records the namespaced account, project when applicable, logical
operation and HTTP request route; source references and message snapshot hash;
requested/reported model; reported provider request/response IDs, timestamp,
finish reason and token usage; exact effective generation parameters and
transport timeout; start/completion time; input/output fingerprints and byte
counts; raw provider-envelope fingerprint; whether the provider was invoked;
HTTP status, failure category and outcome. Unreported model/usage/IDs stay
`null`. Local compatibility responses without a finish reason remain explicitly
unmeasured; a reported non-stop finish is a failure. Invalid JSON, unusable
null/empty output, transport failures and HTTP errors receive failure records.

Provider fallback attempts share a run ID with increasing attempt numbers and
retain separate authorization and completion receipts. Local JSON-mode
compatibility retries do the same. No transparent redirect, SDK retry or
local-to-cloud fallback is performed. Timeouts cover headers and body
consumption. Unavailable authorization prevents provider invocation; unavailable
completion recording prevents delivery and is not an excuse to call another
provider. An existing static/heuristic result is not recorded as a model call.

The new adapters use the existing canonical inference receipt and keyed
governance linkage, with additional authorization checks for source fingerprint,
project, provider and approval. Raw source text, prompts and answers are not
retained in these governance receipts. Their provider settings are preserved,
not retroactively described as the hosted-guidance `store:false` contract.

This inventory is not universal capture. Direct SDK/fetch paths outside these
four adapters, Gemini synthesis/web grounding, embeddings, tools, native local
agents and vendor-internal actions require their own qualification. In
particular, a file importing `aiClient` can also have independent provider
paths; only invocations through the adapter are covered. Recording never
establishes model correctness, CUI admission, compliance or receiver acceptance.

Retention is also separate from activity-feed presentation. The existing
`agentReadableActivity.ts` feed still filters the older workflow namespaces
and original execution schema. New project/specialist adapter receipts are
retained and qualified through keyed readback, but this work does not claim
that their detailed traces appear in that end-user feed. Extending the feed
requires explicit adapter-schema support and account-scoped readback tests.

## Verification

Focused unit/component tests cover consent, redaction, strict request scope,
account changes, token renewal, provider failures, audit failures, exact
execution metadata, hash binding and receipt verification.

`governedHostedInference.postgres.test.ts` runs only through the existing
disposable-PostgreSQL qualification harness, which verifies socket/process/
data-directory custody before application database imports. It exercises
real JSONB persistence and keyed readback and rejects both metadata tampering
and a recomputed unkeyed checksum. Its provider is a deterministic fixture by
default; an explicitly selected synthetic live-provider qualification uses
`GOVERNED_CLOUD_LIVE_QUALIFICATION=1`.

Adapter qualification adds `governedAiTransport.test.ts`,
`aiClient.fallback.test.ts`, and `governedAiTransport.postgres.test.ts`.
The disposable database test uses synthetic projects, authenticated distinct
accounts and a fixture provider. It exercises provider failure and fallback
records, real JSONB readback through `verifyInferenceRecord`, metadata tampering,
and an attacker recomputing an unkeyed checksum without the matching keyed
governance record. The existing document-assist local HTTP integration suite
now authenticates synthetic requests and requires durable governance recording.
Run database checks only through:

```sh
bash artifacts/api-server/scripts/test-with-ephemeral-db.sh \
  src/services/governedAiTransport.postgres.test.ts \
  src/services/governedHostedInference.postgres.test.ts \
  src/routes/document-assist.local-model.integration.test.ts
```
