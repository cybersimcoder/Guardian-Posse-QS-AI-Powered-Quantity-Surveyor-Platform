---
name: verifier-signature skip must exit 0
description: Why gen:verifier-signature must not fail post-merge when the signing key is absent
---

The `gen:verifier-signature` CLI (api-server) re-signs the offline-verifier hash
list, but the private key (`VERIFIER_HASHES_SIGNING_KEY`) lives ONLY in the
dev/build env — it is intentionally absent in merge/CI/production (see
committed-private-key-incident.md). So the "key not set → keep committed
signature as-is" branch is the NORMAL, permanent condition in those environments,
not an error.

Rule: that benign skip must exit 0. If it sets a non-zero exit code, `set -e` in
`scripts/post-merge.sh` (which runs `gen:verifier-signature`) makes EVERY task
merge's post-merge setup fail forever.

**Why:** the design is already consistent everywhere else — `build.ts` calls
`generateVerifierSignature()` directly and "never throws on a missing key", and
the `legalVerifyVerifierAssets.drift.test.ts` drift test is the loud backstop
that fails if the committed signature stops covering the current verifier hashes.
Only the CLI path wrongly forced exit 1, so the skip was safe but the merge was
not.

**How to apply:** keep the missing-key skip non-fatal (warn + exit 0). Genuine
crypto/PEM errors throw before returning `{signed:false}`, so they still exit
non-zero. Do NOT "fix" this by adding `|| true` in post-merge.sh — that would
also mask real signing failures. The drift test, not the exit code, is the
correctness guard.
