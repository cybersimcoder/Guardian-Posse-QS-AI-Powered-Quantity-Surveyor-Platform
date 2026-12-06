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

This detailed recorder covers the connected interfaces above. Existing
project-document assistants and specialist provider adapters retain their
current provider and logging paths; this change does not assert that every
pre-existing AI endpoint has been migrated. Examples for subsequent adapter
review include `quick-ask.ts`, `page-intelligence.ts`, `document-assist.ts` and
the shared `aiClient.ts` provider/fallback implementation.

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
