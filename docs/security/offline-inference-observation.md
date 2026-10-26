# From model request to measured inference observation

## Implemented process

The existing Document Assist request path now creates a hash-only,
server-observed inference record for each successful draft. It works with the
existing local OpenAI-compatible endpoint as well as the hosted endpoint.
It neither selects a new provider nor changes any installed model.

1. Resolve the existing configured endpoint and adapt its request as before.
2. Hash the exact UTF-8 request body actually sent, after adaptation.
3. If the local server rejects JSON mode, record that attempt and the changed
   second request separately. This existing compatibility retry never changes
   to a cloud provider.
4. Hash the assistant content actually received and the draft actually returned.
5. Record the successful call's configured provider, bounded model labels,
   model-label agreement and explicitly sent generation parameters.
6. Insert this observation into the existing draft audit metadata. Wait at most
   two seconds for that write's acknowledgement; never automatically retry it.
7. Return the server's evidence alongside the draft. Model-generated fields
   cannot replace the reserved `inferenceEvidence` response property.
8. Require the operator to review and explicitly apply the draft.

## Exact scope

`ai-inference-observation-v1` records request hashes, request byte counts,
requested model labels, HTTP status, explicit temperature/seed/token limits,
JSON-mode selection, reported model label, response-content hash and draft hash.
Omitted temperature, seed and token settings remain null: the server's defaults
were not measured. A matching model label is not a measured model identity.

The observation checksum is SHA-256 of recursively sorted-key JSON of the
observation excluding `observationSha256`; arrays preserve attempt order. Request,
assistant-content and draft hashes commit to their actual UTF-8 strings.
Observation fields are JSON-safe; no raw prompts, draft text, endpoint URLs,
authorization headers or API keys are added to this audit metadata.
Hashes do not anonymize predictable text, and they cannot reconstruct its bytes.

The following remain explicit:

- Model identity: **UNMEASURED**.
- Weights, tokenizer and runtime artifact hashes: **null**.
- Network isolation: **NOT_VERIFIED**, even when the configured provider is local.
- Mathematical verification and signature verification: **NOT_PERFORMED**.
- Cross-run reproducibility: **NOT_TESTED**.
- Authority: **ADVISORY_DRAFT_ONLY**.

These observations are not issued through the existing cryptographic inference
receipt service and do not claim a CRTA/VeriGate acceptance, model qualification,
Sovereign participation, release signature or permission to execute an action.
They are not training records or permission to retain raw customer corpus.

## Availability and audit states

- **RECORDED:** the database insert acknowledged completion.
- **UNAVAILABLE:** the attempted write rejected.
- **OUTCOME_UNKNOWN:** acknowledgement exceeded two seconds. The write may still
  commit later; no automatic retry is made.

Audit acknowledgement is outside the observation checksum because it is a later
delivery fact, not an input to model execution. Failed/uncertain audit capture
does not erase a usable advisory draft or block unrelated tools. It also cannot
be treated as permission for verified issuance or autonomous execution.

The shared draft UI labels confidence as **model-reported**, shows that model
identity and mathematical correctness are unverified, exposes audit status and
the observation checksum, and warns about a reported/requested model-label
difference. Older responses without this evidence are shown as unavailable,
never silently credited with verification.

## Verification and remaining gates

Tests exercise the actual HTTP route against a local protocol fixture, not a
real LLM. They check request adaptation and retry hashes, rejection of
model-forged evidence, database readback in a disposable cluster, omitted versus
zero-valued settings, output changes, property-order stability, audit failure,
late rejection, and explicit human application of the draft.

This establishes request/response observation behavior. It does not evaluate
model reasoning quality, prove identical inference across hardware, demonstrate
OS-enforced offline isolation, or verify the complete RTOS → PCM → VeriGate
decision path. Those gates still require pinned native model/runtime artifacts,
approved task-specific evaluation, independently verified authority and actual
target execution. Preserve separate model-preparation and training approvals.
