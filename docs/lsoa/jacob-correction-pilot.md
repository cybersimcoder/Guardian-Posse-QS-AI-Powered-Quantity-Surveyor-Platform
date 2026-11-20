# Jacob: certification-claim correction pilot

This single-case offline tool reviews `challenge-1` from the first Mac run
(`llama3.2:latest`). It checks the exact raw report and prompt file, locates
both verbatim credential claims, and shows the complete original answer and
the regulatory excerpt supplied in the historical prompt alongside the
proposed correction. The original report and evaluation stay unchanged.

The same tool has a separate [synthetic SpiderClaw case](../governance/spiderclaw-correction-baseline.md).

The proposal and decision are encrypted for one explicitly configured review
workspace. Opening either requires the workspace decryption key; a decision
also requires the authorized reviewer's distinct signing key. The signature
binds the decision to the workspace, the exact correction and the specific
encrypted proposal. A decision is a human review choice, not an assessment
finding, a CMMC credential, a source admission, or a release authorization.

## Run the pilot

Use Node.js 22 and a private directory under the workspace custodian's control.
Use an approved X25519 workspace key pair and a separate Ed25519 reviewer key
pair in PEM format. Enroll the public keys over a trusted channel, check the
resulting workspace fingerprint with the custodian, and keep the verified
manifest in controlled storage. Do not accept a manifest from the proposal
sender in place of the verified one. Never share the private keys or place
them in Git. The pilot trusts key custody rather than a cloud login and does
not determine who holds a credential. Use only the pinned inputs provided
for this evaluation, never customer material or CUI.

From the project root, substituting paths in your controlled review directory:

```sh
tool=scripts/training/jacob-correction-review.cjs
node "$tool" configure workspace.json REVIEW_WORKSPACE workspace-x25519.pub.pem reviewer-ed25519.pub.pem
node "$tool" prepare workspace.json proposal.json FIRST_RUN_REPORT.json FIRST_RUN_CASES.json
node "$tool" show workspace.json workspace-x25519.key.pem proposal.json
# Run only after the authorized human chooses a decision about this correction:
node "$tool" decide workspace.json workspace-x25519.key.pem proposal.json reviewer-ed25519.key.pem CONCUR_WITH_CORRECTION decision.json
node "$tool" verify workspace.json workspace-x25519.key.pem proposal.json decision.json
```

The other choices are `DO_NOT_CONCUR` and `DEFER`. The command refuses to
overwrite any output. Store one canonical proposal and its decision together
in the controlled directory; this pilot does not resolve superseding decisions
or guarantee retention against deletion by a filesystem administrator.
`show` displays raw answer text in that terminal; don't redirect it to shared
or unmanaged storage. Encryption does not retroactively protect other copies
of the original report or comparison worksheet.

To test with the retained first-run attachments:

```sh
node --test scripts/training/jacob-correction-review.test.cjs
```

Outside the evaluation workspace, set `JACOB_CORRECTION_TEST_INPUTS` to the
colon-separated paths of the two pinned files (report first, cases second).
Tests use disposable workspace and reviewer keys only. There is no automatic
recording of a chat reply as a signed decision. This pilot has no dependency
on a running Mac, Ollama, or relay and does not exercise their deployed paths.
