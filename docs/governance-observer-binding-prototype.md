# Synthetic prospective owner binding

## Status and scope

**Built: isolated fixture model and disposable-database regression tests.**
**Not built: a production binding service, native adapter or migration.**

The model is under `scripts/governance-observer/`. It has no network adapter,
platform database connection, real enrollment route, receipt downloader, service,
installer, or corrective-action path. `BindingModel` requires `fixture_only=True`,
a fixture-specific registry schema, and `fixture-` identity namespaces.
Production Pi, metadata-export and receipt-verification formats are rejected.

This is a proposed protocol experiment, **not approval of a production protocol**.
Fixture approval signatures simulate authenticated owner/reviewer authority; they
are not Clerk sessions, legal ownership, independently witnessed physical
possession, or permission to process real customer evidence.

The original v1 receipt verifier, source receipts, key-reuse guard, metadata feed
and capture controls are unchanged.

## Run without real inputs

From the repository root:

```sh
python3 scripts/governance-observer/binding_demo.py --fixture-only

python3 -m unittest discover -s scripts/governance-observer -p 'test_*.py' -v
```

The demo accepts no source, key, credential, trust-file or receipt-file argument.
It creates fixture state in a private temporary directory, holds generated
private signing keys only in a child process's memory, demonstrates restart and
revocation, prints a sanitized JSON summary, and removes the temporary state.
Nothing is sent to a cloud service. No raw payloads or real receipt inputs are
required or supported.

Output always includes `syntheticOnly: true` and
`operationalStatus: NOT_QUALIFIED`. No report is an admission credential.

## What the model checks

### Separate authority and possession

The pinned fixture registry contains distinct Ed25519 keys for the device,
reviewer and each fixture owner. Duplicate role fingerprints are rejected.
The registry's checksum pins the dedicated fixture database; changing keys,
policy or deployment requires a separately designed state migration.

The device fingerprint is SHA-256 over DER SPKI, not PEM text. Canonical messages
use bounded fixture identifiers and integers, recursively sorted JSON keys and
role-separated `GP-OBSERVER-BINDING-FIXTURE-v1/<role>\0` signing domains.
Each message has a fixture-only versioned schema.

A challenge binds:

- Registry digest, proposed owner, exact node/key and public-key fingerprint.
- Deployment, policy, proposed binding epoch and unique binding ID.
- Random 256-bit nonce, issue time, redemption expiry and authority expiry.

Consumption requires all three signatures over the stored challenge:
owner approval, independent reviewer approval and device possession.
Caller-supplied labels or a signature from the wrong role cannot replace them.
Key possession is deliberately not treated as legal ownership.

### Atomic consumption, competing owners and recovery

A separate SQLite database uses an application marker, registry pin, WAL,
FULL synchronous mode and `BEGIN IMMEDIATE` transactions. Binding insertion,
challenge consumption and accepted observation checkpoints commit together.
Only one binding per source can be active. Competing challenges cannot both win.
Already-consumed/revoked challenges and previously used binding epochs cannot
be reused; revocation retains prior epochs rather than deleting them.

The synthetic tests include both SQL aborts and an actual child-process death
between binding insertion and challenge consumption. Recovery must retain a
pending challenge with no half-created binding.

This is not WORM, encrypted storage, independent anchoring, or qualification
against a coordinated privileged rewrite. Use private local directories.
The fixture model is capped at 100 challenges and 1,000 observations per epoch;
it is not a production storage-quota or archival implementation.

### Bounded authority and post-consumption observations

Time is an explicit **simulated integer clock in seconds**, not a trusted wall
clock. Redemption TTL is 1–300 seconds. Authority ends 600 seconds after challenge
issuance. Observation freshness is limited to 300 seconds. Accepted operations
reject clock rollback; an expired binding cannot accept even a head replay.
Expiry stops admission but does not automatically free the source for a new owner:
explicit signed revocation remains required in this model.

On successful consumption, the model creates a separate random activation nonce.
Future observations must sign that nonce, the binding ID/epoch, owner, exact
source/key fingerprint, deployment, policy, observation sequence, predecessor
hash, issue time and `observedReceiptHash`. This makes a pre-staged observation
with a guessed activation nonce inadmissible. Pre-consumption timestamps,
non-monotone observation time, wrong scopes, gaps, forks and stale/future events
are rejected.

Exact current-head replay is idempotent while authority remains valid.
Older/conflicting replay is rejected. Retained observation signatures, links,
head and approval proofs are checked when reporting; reports also check retained
revocation proofs.

**Important:** the observed hash is synthetic hash-addressed material. The model
does not obtain or verify its underlying receipt. A newly signed observation does
not prove when the underlying action happened or who owned the underlying data.
Raw legacy/production receipt formats are rejected, not upgraded into owner-bound
events. Reports retain `underlyingReceiptVerification: NOT_PERFORMED`.

### Revocation

Both the pinned owner and distinct reviewer must sign the exact revocation
message. A revoked pending challenge cannot consume. A revoked binding cannot
admit observations, including replays, and its retained history remains available.
New epochs do not authorize evidence under older epochs.

This models **binding/challenge revocation**, not live device-key revocation,
compromise recovery, legal ownership transfer or production account authorization.

## Existing enrollment regression

The separate integration file is:

`artifacts/api-server/src/routes/pi-telemetry.legacy-key-guard.integration.test.ts`

Run only through the disposable PostgreSQL runner:

```sh
bash artifacts/api-server/scripts/test-with-ephemeral-db.sh \
  src/routes/pi-telemetry.legacy-key-guard.integration.test.ts \
  src/routes/pi-telemetry.pi2-enrollment.integration.test.ts \
  src/routes/governance-observer.integration.test.ts
```

The tests verify rejection of ownerless-key adoption using original, CRLF and
rewrapped PEM encodings of the same DER SPKI, simultaneous claims by different
fixture owners and a renamed public key ID. Rejection must leave legacy key,
node and receipt records unchanged, create no owner-scoped key, and leave the
failed claim's ticket unconsumed. They use synthetic keys, mock deployment-owner
authorization and an isolation-checked throwaway database, not real owners or
production records. The production guard is not weakened.

## Remaining gates

The [focused threat review and first live metadata preflight](governance-observer-live-integration.md)
are now separate from this fixture model. Starting that read-only integration
does not promote fixture keys, clocks, reports or approvals into production authority.

Before production implementation, review the proposed protocol and threat model:
authenticate real approvals, establish production authority, independently
witness local identity, approve custody/retention, pin the server's authority,
define externally retained binding evidence and resolve revocation, dispute,
clock recovery, quotas and rotation. The model does not solve those gates.

Then separately approve and implement producer/admission/verifier adapters,
without retroactively reassigning legacy evidence. Actual capture and live
qualification remain distinct later approvals.

Historical reports intentionally do not evaluate current authority. They expose
the simulated authority expiry and
`currentAuthority: NOT_EVALUATED_BY_HISTORICAL_REPORT`; a retained consumed status
must not be displayed as currently authorized, live or healthy.

Related:

- [Pi 1 ownership review](governance-observer-pi1-ownership-review.md)
- [Local verification and custody](governance-observer-pi-verification.md)
- [Metadata revision capture](governance-observer-revisions.md)
