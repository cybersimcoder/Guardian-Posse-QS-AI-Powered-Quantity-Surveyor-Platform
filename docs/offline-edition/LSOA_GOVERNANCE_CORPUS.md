# LSOA governance knowledge and training intake

LSOA's first governance knowledge set is a **reviewed excerpt pack**, not a
fine-tuned model. Its initial platform sources are the Verification Enclave
RMF process, Sovereign Package installation runbook, and local model
fine-tuning guide. Existing nuclear, project-controls, and OT-security
regulatory excerpts remain in the same local pack. LSOA retrieves up to four
relevant excerpts during chat, asks the local Ollama model to cite source IDs,
and records the pack and retrieved-source hashes in its local receipt.
It must say when the excerpt pack cannot answer a question.

## Adding a future governance document

1. Confirm the document owner has approved this exact version for local
   distribution and the intended use (inference reference, training, or both).
   Record classification, license, owner, date, version, and retention terms
   outside the pack. **Do not** add customer records, CUI, credentials,
   unpublished filings, or restricted material to the bundled pack.
2. Review a short, accurate excerpt with a citation and limitations. Add only
   that excerpt to `desktop/lsoa-agent/regulations/regulation-pack.json`; do
   not embed the full document. Add the document path to the explicit approved
   list in `desktop/lsoa-agent/test/regulation-grounding.test.mjs`. Store its
   SHA-256 as `documentSha256`, then recompute the source and pack SHA-256
   over JSON objects without their own hash fields. Increment `packVersion`.
   The test rejects a changed source document, missing excerpt, or an
   unapproved path until it is reviewed again.
3. Review sample questions across governance, nuclear project controls, and
   cybersecurity. Check citations against the actual approved text and test
   that out-of-scope questions are answered with uncertainty. Release the
   updated pack through the signed native application process; a repository
   change does not update already-installed agents.

## If actual weight training is approved later

The excerpt pack is not a LoRA dataset. Build a separate, owner-approved
instruction corpus with **reviewed human-authored answers**, provenance and
license for each example, train/validation separation, redaction review, and
explicit evaluation including unsupported questions. Do not turn chats or
uploaded documents into training examples automatically. Use the governed
model-preparation path with an allowlisted base model, verified staged bytes,
approved corpus/evaluation metadata, authorized Apple Silicon MLX target,
signed training receipt, and tested rollback. `FINE_TUNING.md` describes
the separate local training tooling.

## Approved trained-model handoff (when a real run is available)

The governed MLX job outputs an adapter, not an Ollama model. Its existing
`evaluationMetadataSha256` is checked **before training** and must not be
called an evaluation of the trained adapter. After training, an operator must
separately convert or
merge the adapter with its verified base model, import that output into local
Ollama, and confirm the exact `/api/tags` SHA-256 digest. No automatic
adapter-to-Ollama conversion is provided here; do not pretend that a receipt
alone makes the adapter available to the native agent.

Evaluate the imported Ollama model on held-out governance questions and at
least one unsupported question. A human reviewer must inspect the actual
answers and citations. Record the review as JSON in a separate file using
schema `lsoa-post-training-evaluation-v1`, with exact `preparationId`,
`adapterOutputSha256`, `modelName`, `ollamaDigest`, `passed: true`, `reviewedBy`,
UTC `reviewedAt`, and `cases`: at least one object each with `category:
"supported"` and `category: "unsupported"`; every case needs a distinct `id`
and `passed: true`. Preserve the underlying test cases and output under the
operator's custody. The approval hashes this file and refuses identity drift;
it does not independently grade human answers.

After testing rollback to the previous model, create a rollback report with
`tested: true`, `passed: true`, and the exact `preparationId`. The authorized
operator can sign an approval with the locally provisioned Ed25519 key:

```sh
cd desktop/lsoa-agent
pnpm run build:main
node scripts/approve-trained-model.mjs \
  --receipt /approved/preparation-receipt.json \
  --evaluation /approved/evaluation.json \
  --posttraining-evaluation /approved/post-training-evaluation.json \
  --target-public-key /trusted/target-public.pem \
  --operator-private-key /secure/operator-private.pem \
  --model-name gp-governance:approved \
  --ollama-digest sha256:<exact-64-hex-digest> \
  --reviewed-by "<actual human reviewer>" \
  --rollback-report /approved/rollback.json \
  --expires-at "<future UTC ISO timestamp>" \
  --output /approved/lsoa-model-approval.json
```

The signing command refuses a changed evaluation, invalid target signature,
wrong corpus/adapter/Ollama binding, absent or failed post-training review,
unapproved base model, or untested rollback.
It does not run training or evaluation; the operator must verify the claimed
evaluation and rollback before signing. The operator public key and target
public key are independently provisioned trust roots, **not** keys supplied
by the approval JSON itself.

To explicitly use the approved model, add all six paths to the installed
agent's `~/.lsoa/config.env`:

```text
LSOA_APPROVED_MODEL_MANIFEST=/approved/lsoa-model-approval.json
LSOA_MODEL_TRUST_KEY_FILE=/trusted/operator-public.pem
LSOA_PREPARATION_RECEIPT=/approved/preparation-receipt.json
LSOA_PREPARATION_TARGET_KEY_FILE=/trusted/target-public.pem
LSOA_EVALUATION_METADATA=/approved/evaluation.json
LSOA_POSTTRAIN_EVALUATION=/approved/post-training-evaluation.json
```

Restart the native agent. It refuses chat if the approval expires, a signed
receipt/evaluation changes, or the exact Ollama digest does not match.
Chat receipts bind the approval, preparation, adapter and both evaluation hashes.
To roll back, explicitly remove these six lines and restore the prior
approved Ollama model in `LSOA_MODEL`. The native agent does not install,
train, or switch models merely because files appear on disk.