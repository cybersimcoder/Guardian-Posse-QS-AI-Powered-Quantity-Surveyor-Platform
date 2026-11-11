# Pi metadata revisions — explicit capture epochs

## Status

API-only development stage. No real subscription, observer credential,
collector, Zo connection, source enrollment or Mac/Pi change is created by
building or starting this code. The original `/governance-observer/receipts`
snapshots remain unchanged.

This stage records source-row metadata changes, including changes that reverse
between polls. It is not an independent receipt verifier, a receiver-acceptance
verifier, a cybersecurity response engine, or 24/7 operational qualification.

## Why explicit enablement

Polling can observe A, miss B, and observe A again. To preserve those transitions,
a PostgreSQL trigger appends an event in the same transaction as a subscribed
source mutation. Rollback removes both the mutation and its journal event.

**Operational tradeoff:** while capture is active, a journal-write failure can
abort that source transaction. Silent best-effort capture is deliberately not
used. Enablement is therefore a separate verified-owner action, not a side effect
of downloading an existing snapshot or presenting a delegated read token.

Boot creates the two additive observer tables, not a subscription. The first
explicit successful enablement installs the repository-owned trigger/functions
transactionally. Without an active subscription, the trigger records no events.
No live enablement was performed as part of implementation/testing.

## API

Paths below are relative to the registered API base. Do not infer a published
host from a preview address.

| Method | Path | Authority |
| --- | --- | --- |
| POST | `/governance-observer/revision-sources` | Verified cloud Pi owner; `{sourceNodeId, expiresInSeconds}`. |
| GET | `/governance-observer/revision-sources` | Same owner; bounded history and explicit `hasMore`. |
| DELETE | `/governance-observer/revision-sources/:id` | Same owner; closes capture without deleting history. |
| GET | `/governance-observer/revisions` | Existing dedicated owner/node metadata-read token, no cookies. |

Source enablement requires exactly one enrolled node within the verified owner's
namespace. Email-only, local platform, deployment and observer-token identities
cannot enable or close capture. Delegated reads cannot extend capture lifetime,
enable other nodes, alter evidence or dispatch actions.

TTL is 60 seconds to 24 hours; at most 20 active captures per owner. A capture
starts with a `CAPTURE_STARTED` marker. Re-enabling an already active source
returns 409; closing/expiry followed by re-enable creates a new ID and stream,
never rewrites the old epoch.

Each epoch permits 10,000 journal entries, including its start marker, plus one
terminal `CAPTURE_CLOSED` marker. Reaching capacity stops capture with
`EVENT_LIMIT`; expiry stops it with `EXPIRED`; owner closure uses
`OWNER_DISABLED`. Subsequent source writes remain permitted but are outside
that capture's coverage. This is an explicit coverage stop, not a healthy result.

Capture lifetime and read-token lifetime are separate controls. Revoking a read
token stops its reads, not an independently authorized capture. Close the
capture to stop recording. Retained history is not automatically purged; broader
storage quotas, archival and retention approval remain operational gates.

## Recorded facts

Events retain before/after metadata for source inserts, metadata-changing
updates and deletes:

- Source row ID, epoch sequence, receipt/previous-receipt hashes and format.
- Source key identifier, issuance/receipt/verification timestamps.
- Source-recorded crypto status, acceptance flag and signature-presence boolean.

Payload-only/no-op updates emit no event. Raw payloads, preimages, signature bytes,
PEMs and private credentials are never journaled. Oversized metadata states are
replaced by the explicit `stateUnavailable: OVERSIZED_METADATA` marker; the
transition is retained without pretending the omitted state was verified.

An owner/node reassignment emits a removal in the old scope and an addition in
the new subscribed scope. It does not disclose the new owner's state to the old
owner or certify the reassignment as authorized enrollment.

There is **no historical backfill**: an existing row is included when it changes,
with its before/after state. Use the separate retained-snapshot feed for initial
inventory. Do not combine their different cursors as if they were one sequence.

## Integrity and cursor contract

Each epoch has its own transaction-locked sequence and SHA-256 predecessor chain.
Concurrent writes serialize on that epoch; sequence allocation and event
insertion commit together. No raw serial-ID high-water mark is used.

Entry schema: `gp-observer-pi-revision-entry-v1`.
Serialization: `POSTGRES_JSONB_TEXT_UTF8_V1`.

The exact PostgreSQL JSONB text is retained in `canonicalEntry`. The checksum is
SHA-256 over its UTF-8 bytes. **Do not parse and reserialize it with JavaScript's
sorted-key canonicalizer**: whitespace/order are a different serialization
contract. Hash the exact retained string. The envelope names the stream, epoch,
sequence, previous hash, source, mutation kind, observation time and capture expiry.

These are unsigned structural checksums, not source signatures, WORM storage,
external anchors or protection against a coordinated privileged database rewrite.
The existing offline receipt verifier still requires separately approved full
signing preimages and independently pinned source keys.

Query parameters:

- `captureId`: required UUID.
- `after`: decimal export sequence string, default `"0"`.
- `through`: optional frozen upper sequence from an earlier page.
- `limit`: integer 1–100, default 50.

Response schema: `gp-observer-pi-revision-feed-v1`.
Preserve returned bytes before advancing a consumer checkpoint. Drain
`hasMore` using the same `through`. `availableThrough` is the current retained
head, and `pendingBeyondCut` identifies records outside a frozen cut. Poll again
without `through` after that cut is drained.

`source.captureStatus` is `ACTIVE`, `EXPIRED`, `CLOSED` or `CAPACITY_LIMIT`.
It describes capture authorization, **not** Pi health, source verification,
observer liveness or complete governance. Missing/disabled infrastructure returns
503; corrupt bytes, gaps or out-of-range cursors fail closed. Expiry closure is
materialized on a subsequent source write, journal read or re-enablement; the
authorized window ends at expiry regardless of when that marker is appended.

## Coverage limits

The journal covers ordinary row mutations whose trigger observes an active epoch,
not all activity whose transaction happens to commit within two wall-clock dates.
Pre-activation mutations, transactions using an older snapshot, key-table changes,
TRUNCATE, privileged trigger bypass, source actions never recorded, physical
effects and independent receiver acknowledgements are outside its claim.
Intermediate updates inside a committed transaction are recorded; they need not
have been separately visible to other readers.

Trigger-presence checks detect current missing/disabled infrastructure, not a past
bypass later concealed by an administrator. Time synchronization, retained-history
audits, backup, external anchoring, operator ownership, alerting and a live soak
remain separate acceptance gates. Closed/expired/capacity-limited streams must not
be treated as complete ongoing coverage.

## Verification

Use the isolated database runner, never the working database:

```sh
bash artifacts/api-server/scripts/test-with-ephemeral-db.sh \
  src/routes/governance-observer.integration.test.ts \
  src/routes/verigateOperationalEvidence.auth.test.ts \
  src/routes/pi-telemetry.receipt-proof.test.ts
```

Tests exercise explicit activation, authorization, before/after changes, A→B→A,
deletion/reassignment isolation, payload exclusion, rollback and failed journal
writes, frozen pagination beyond 25 entries, concurrent writers, late commits,
restart, closure/re-enable, expiry, capacity, oversized states and corruption.
They use synthetic owners/rows, not live trust or real Pi evidence.
