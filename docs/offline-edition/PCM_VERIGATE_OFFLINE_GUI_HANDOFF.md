# PCM / VeriGate receipts — installed GUI and white-label handoff

## What this update does

The installed GUI exposes the receipt directory, Hub readback, PCM/Nucleus
evidence, VeriGate bridge and admission preparation. White-label governance and
site composition link to those governed views; standalone Composer Setup and
SOC 2 Posture do the same without copying a ledger or weakening its authorization.

The maintained launchers print the configured destinations. `start.sh` uses its
actual `GUARDIAN_PORT` at `/`, while `start-hub-full.sh` uses `GQS_PORT` and
`GQS_BASE_PATH`. The latter supplies the same base to Vite and browser launch;
it no longer assumes the unconfigured `/guardian-qs/` prefix.

Composer's native build binds the Guardian GUI port/base into its URL resolver.
The source fingerprint includes those settings so a changed port cannot retain
an older cached link. Browser hostname selects transport, never identity.
Hosted builds do not become native merely because the hostname looks private.

This is source implementation, not evidence that an older physical installation
has received the update. Do not overwrite an occupied service, dirty checkout,
state directory or customer branding. Preserve the approved native topology and
independent Pi identities.

## Operator checks after approved delivery

1. Verify exact delivered bytes and independent publisher trust; a source hash
   or a locally generated checksum is not a release signature.
2. Use the existing installed start entry point. The double-click `start.command`
   delegates to `start.sh`; no competing startup service is introduced.
3. Open the printed receipt directory, then sign in with the local Hub account.
   Cloud login is not a grant to read native receipts.
4. Confirm white-label receipt links reach the actual GUI, including any custom
   Guardian port. A sibling that was not started is unavailable, not empty.
5. Select an owned project and inspect original event time, read freshness,
   signature/stop facts, bridge state, gaps and truncated results.
6. Confirm a completed signed native result remains a review candidate until
   independently qualified PCM/VeriGate receiver acknowledgement and ledger
   disposition bind the exact retained receipt.
7. Verify the installed UI/API revision and local authorization failures. Do not
   bypass login or fabricate a project, receipt or token to make a page load.
8. Retain target-host GUI evidence and launcher output for acceptance. Source
   tests alone do not prove successful GUI rendering, reboot or fleet operation.

## Models and task qualification

No model weights, adapters or training job are passed by this update.
Cryptographic receipt verification remains deterministic; an AI explanation or
governance proposal cannot sign, approve or admit a receipt.

Existing advisory model configuration is not evidence of effective training.
For any future model delivery:

- Define the exact allowed task and prohibited actions before choosing a model.
- Preserve exact weights/runtime digests and model provenance. Do not claim GP
  trained an unchanged pretrained vendor model.
- If fine-tuning is required, use approved retained corpus bytes, a versioned
  dataset manifest and an executed, independently authenticated training run.
- Evaluate the eventual exact model/adapter on held-out task cases with
  predeclared thresholds, including factual task performance, fabricated
  evidence, wrong-project disclosure, prompt injection, refusal and offline
  behavior. Pre-training metadata does not prove post-training performance.
- Bind retained run evidence and the human-reviewed post-training evaluation
  to the exact imported runtime digest. Require explicit operator approval and
  tested rollback before production activation.

Unknown, absent, failing or unevaluated evidence stays UNQUALIFIED. No synthetic
evaluation or invented accuracy value may satisfy these gates.

## Read-only source checks

From the repository root:

```
node scripts/offline/receipt-gui-links.mjs 5173 / composer-started
node --test scripts/offline/test-receipt-gui-links.mjs
node scripts/offline/generate-governance-chain-catalogue.mjs --check
```

The first command prints configured discovery URLs only; it starts no services,
reads no private receipts and imports no model. Substitute the actual configured
GUI port/base and `composer-unavailable` when that launcher omits the sibling.

See `VERIGATE_CRTA_GOVERNANCE_ADMISSION_CHECKLIST.md` for the separate delivery,
identity, execution, freshness, receiver, ledger and compliance-mapping gates.
