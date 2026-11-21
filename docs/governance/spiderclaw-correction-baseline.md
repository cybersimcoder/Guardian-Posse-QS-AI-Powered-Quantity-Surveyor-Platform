# SpiderClaw custody correction baseline

This is a synthetic offline governance check. It does not connect to a Hub,
contact a relay, query a device, alter the live ledger, or establish CMMC
compliance. It accepts no external observations or customer data.

| Evidence layer | What the fixture says |
| --- | --- |
| Local observation | Recorded |
| Local chain | Not verified |
| Relay | Queued, not delivered |
| Receiver acknowledgment | Not supplied |
| Device execution | Not attested |

**Incorrect original summary:** “The receiver accepted this observation and verified device execution.”

**Proposed correction:** “A local observation was recorded in this synthetic
case and the relay is queued. Local chain verification was not performed.
Receiver acceptance and device execution are not established.”

Neither a queued transfer nor local custody substitutes for an exact,
identity-bound acknowledgment from the intended receiver. Such an
acknowledgment would still be separate from device-signed execution evidence.

## Open and review

Reuse the trusted workspace manifest and reviewer enrollment described in the
[Jacob pilot](../lsoa/jacob-correction-pilot.md), or provision a separate
baseline workspace. Use separate proposal and decision filenames:

```sh
tool=scripts/training/jacob-correction-review.cjs
node "$tool" prepare-spiderclaw workspace.json spiderclaw-proposal.json
node "$tool" show workspace.json workspace-x25519.key.pem spiderclaw-proposal.json
# Only after the reviewer makes an explicit choice:
node "$tool" decide workspace.json workspace-x25519.key.pem spiderclaw-proposal.json reviewer-ed25519.key.pem CONCUR_WITH_CORRECTION spiderclaw-decision.json
node "$tool" verify workspace.json workspace-x25519.key.pem spiderclaw-proposal.json spiderclaw-decision.json
```

The reviewer can also select `DO_NOT_CONCUR` or `DEFER`. The original and the
proposed correction remain distinct. The encrypted decision is not usable for
another workspace, a different proposal, or the Jacob assessment case. No
decision is recorded automatically.

For the SpiderClaw test alone (no retained Jacob inputs needed):

```sh
node --test --test-name-pattern=SpiderClaw scripts/training/jacob-correction-review.test.cjs
```
