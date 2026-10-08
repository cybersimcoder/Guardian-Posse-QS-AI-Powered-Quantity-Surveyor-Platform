# LSOA governed skills and local training

## Delivery boundary

This is native source/build functionality, not a qualified or signed Mac release.
No model was fine-tuned as part of the cloud build. Actual MLX training requires
Apple Silicon, the approved local assets, enrolled target key, authenticated
preparation plan, and evaluation metadata. Model activation remains separate.

The native console governs registered execution adapters: three bounded
read-only host observations, local inference, Nucleus staging/execution,
configuration/connections, enrollment, selection/export/navigation and the
existing opted-in metadata heartbeat/receipt relay. UI rendering, status reads
and internal storage bookkeeping are not independently executable skills.
There is no arbitrary shell executor or new containment authority.

## Execution and evidence

- Skill identifier/version/definition hash and exact native runtime fingerprint.
- Native one-invocation consent for interactive effects; fixed read-only
  observations and configured metadata transport retain their bounded standing
  authority. No renderer-provided approval boolean is trusted.
- A private HMAC journal admission is flushed before execution.
- Terminal evidence binds input/result hashes. Failures record error hashes,
  not plaintext errors. Stop/revocation requests do not imply effects were undone.
- Restart verification reports unmatched admissions as interrupted or
  uncommitted; it never silently repeats an effect.
- Source changes since native launch block execution. Enabling a catalog entry
  does not qualify hardware or grant a knowledge-only defense skill an executor.

## Encrypted replay custody

The protected key uses Electron's OS secure storage. Unavailable encryption or
Linux `basic_text` storage blocks governed execution; no plaintext fallback.
AES-256-GCM purposes bind ciphertext to action IDs; encryption and journal MAC
keys are domain-separated. Replay custody is installation/profile-bound.

Explicitly approved replay inputs/results are eligible for 24 hours. Expired
vaults are removed at the next custody/status check. Per-action deletion retains
hash evidence and a revocation tombstone; physical secure erasure is not claimed.
Credentials and selected signing-key/configuration details remain hash-only.
Standing host observations retain hashes, not raw process/listener output.
No raw-input cloud relay is introduced.

New chat receipts omit plaintext prompts/answers and bind the protected action
ledger. Historical receipt preimages are preserved, not silently rewritten.
Verification of older evidence and retention approval for new evidence are
distinct operations.

“Verify replay” checks retained exact input/result bytes and their journal
bindings, without running effects. “Repeat local prompt” is allowed only for a
completed retained local-chat record with the same native artifact and model
selection. It requests a new native authorization and writes a new action;
recorded verification is not repeated execution. AI output is not guaranteed
bit-identical, and host state is not restored. Other effects are not automatically
replayed.

## Training preparation and execution

Select 4–200 distinct successful retained chat records to create an encrypted
`.gpcorpus` draft with provenance, training/held-out JSONL bytes and the same
corpus hash framing used by the training worker. Drafts are **not** approved
corpora, passing evaluations, trained adapters, or activated models.

The LoRA selector accepts a corpus folder or the encrypted draft. Draft
provenance must still verify and its inputs must not be expired/deleted. The
independently approved Hub plan must bind the exact corpus hash. Only then are
private plaintext working files materialized for the authorized local worker.
They are removed on job exit, or at the next native launch after a crash; they
are not an encrypted memory/runtime claim. Recovery removes only dedicated
private working folders, never the operator's original corpus.

Training admission binds the plan/model/corpus/evaluation/key fingerprints.
Completion binds the target receipt bytes. Existing signed-plan, asset hash,
scope, target signing, evaluation, review, import, rollback and activation gates
remain in force. Cancellation settles separately from approval or activation.

## Qualification required on the Mac

1. Confirm Keychain protection and failure with unavailable secure storage.
2. Authorize inference with/without retention; inspect persistence for plaintext.
3. Verify, repeat and delete a retained prompt; confirm fresh consent/new action.
4. Pause/revoke during approval and active execution; inspect terminal evidence.
5. Restart during execution; require an unresolved/interrupt record, not retry.
6. Stage one native-picked UTF-8 file; verify exact encrypted custody and hashes.
7. Build/review an encrypted draft, independently approve its exact scope/hash,
   run actual MLX training and separately verify the target receipt/evaluation.
8. Interrupt encrypted-corpus training; inspect working-copy cleanup on restart.
9. Qualify signed/native release installation separately before READY claims.

Local MACs are not publisher signatures, externally anchored WORM history,
trusted time, or independently verified person identity. The current journal
is bounded to 32 MiB and fails closed when full; authenticated archival/rotation
and owner-directed key recovery require separate lifecycle work.
