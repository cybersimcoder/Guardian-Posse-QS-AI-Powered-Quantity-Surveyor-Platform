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

Activation of a preparation receipt does not automatically change LSOA's
configured Ollama model. Connecting a trained adapter to the native agent
requires a separately reviewed deployment and evaluation; do not call the
current excerpt-backed agent "trained."