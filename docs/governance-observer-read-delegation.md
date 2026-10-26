# Observer read delegation and durable Pi metadata export

## Status and scope

This is the API-only second development stage of the continuous-governance pilot.
It does not install a collector, connect Zo, start a daemon, issue production
credentials automatically, enable corrective actions, or repair the Mac.

The existing Pi owner resolver determines identity. Delegation management accepts
only its verified `clerk:` owner namespace, including the existing verified Clerk
API-session exchange. Platform/local identities and email-only legacy sessions
cannot become cloud owners. No owner can be supplied through the request body,
query string or an arbitrary header.

**Why Pi first:** the legacy global VeriGate receipt ledger has no authoritative
owner binding. Device labels, source names, emails and global admin access do not
establish tenant ownership. Its existing views and ingest behavior remain
unchanged and its rows are not copied into this export.

## Management API

Resolve the API base from the registered artifact/deployment. These paths are
relative to that base, not fabricated production URLs.

| Method | Path | Authority / behavior |
| --- | --- | --- |
| POST | `/governance-observer/delegations` | Verified cloud Pi owner; `{sourceNodeId, expiresInSeconds}` only. Source must resolve to exactly one enrolled node in that owner's namespace. |
| GET | `/governance-observer/delegations` | Same owner; at most 100 records with explicit `hasMore`; no token or token hash. |
| DELETE | `/governance-observer/delegations/:id` | Same owner; revokes only that owner's delegation. |
| GET | `/governance-observer/receipts` | Dedicated opaque observer Bearer token only, without browser cookies. |

The issued token is shown once by the management API. Only its SHA-256 hash is
retained. Its sole capability is `pi:receipt-metadata:read`, fixed to one owner
and one node. Expiry is required, from 60 seconds to 24 hours; each owner may
have at most 20 active delegations. Management and feed endpoints have an
additional bounded per-IP request rate limit.

Use authenticated owner application code or an approved operator workflow to
issue/revoke a credential. Do not paste live tokens into chat, command history,
URLs or logs. There is no management UI in this stage. Generated OpenAPI clients
are available, but a machine feed call must explicitly omit cookies; a regular
browser session is not a replacement for the dedicated capability.

Source lookup is an ownership check, not a new device-enrollment or signature
qualification. Reading historical records of a revoked source key does not
reactivate that key or grant commands. Read delegation expiry/revocation is
separate from source signing-key trust.

## Feed protocol

Query parameters:

- `after`: committed **export sequence**, as a decimal string; default `"0"`.
- `through`: optional frozen upper export sequence from a previous response.
- `limit`: integer 1–100; default 50.

Cursors support PostgreSQL's nonnegative signed-BIGINT range and remain strings
on the wire. They are not JavaScript floating-point IDs. Other query fields,
out-of-range cursors, wrong capabilities and mixed cookie identity are denied.

A new capture, requested without `through`, appends up to 100 previously
uncaptured owner/source rows to a durable observer-only journal, then returns a
page. The page's `through` freezes that export cut for subsequent pagination:

1. Retain the exact `canonicalEntry` and its checksum before advancing the
   consumer's durable cursor.
2. While `hasMore` is true, use `after=nextCursor` and the same `through`.
3. After draining that cut, poll without `through` to capture newer source rows.
4. `captureBacklog` is independent of `hasMore`. A completed page snapshot can
   still have uncaptured source rows; do not label that backlog as healthy.

Each capture is serialized under a stream-specific PostgreSQL transaction lock.
The source lookup uses ownership plus absence from the journal, **not** “source
serial ID greater than the last ID.” A lower source ID that commits late can
therefore appear at a later export sequence without being lost. A unique
source-row binding makes repeated capture idempotent.

The snapshot is of retained rows visible during collection, not an authenticated
inventory of all actions ever performed. Deleted source rows or activity never
instrumented cannot be inferred from this feed.

## Evidence and privacy boundary

Each returned record contains the exact sorted-key metadata JSON preimage and
its SHA-256 checksum. The preimage includes stream identity, export sequence,
previous export hash, source row ID and allowed Pi receipt metadata.

**Included:** receipt/previous-receipt hashes, epoch sequence, key identifier,
format version, timestamps, source-recorded verification/acceptance status and
whether a signature was present.

**Excluded:** payload content, source receipt signing preimages, signature bytes,
public-key bytes, private keys, host inventories, original documents and secrets.
The source query does not select payload contents.

The observer export chain is **unsigned structural consistency**, not a new
source signature, receiver acknowledgement, compliance decision or independent
verification of the Pi receipt. Entries explicitly say
`independentVerification: NOT_POSSIBLE_METADATA_ONLY`. The source-recorded
verification status must not be promoted to the observer's own verdict.

Snapshots remain byte-stable after capture. Later mutations are not emitted
through this snapshot protocol. The separate explicitly enabled revision API
is documented in `governance-observer-revisions.md`; it does not certify receiver
acknowledgements or uninterrupted operational coverage. Export tables have no API update/delete operation; they are not
WORM storage and a privileged database rewrite is outside their checksum trust.

## Revocation, failure and compatibility

Every feed request revalidates the token, exact scope, expiry and revocation in
the database; there is no long-lived authorization cache. A shared row lock
serializes an admitted read against revocation. Revocation blocks subsequent
admissions; it does not retract already returned metadata.

Missing tables/source infrastructure fail closed as 503. A broken export
checksum, gap or invalid cursor fails closed rather than returning a false
completed page. Database statements and lock waits are bounded. This is not
an end-to-end service-level guarantee or a qualified 24/7 deployment.

Additive observer tables are represented in the shared Drizzle schema and the
normal startup schema bootstrap. No existing receipt, signing key, account or
Pi enrollment is migrated or rewritten.

## Verification

Run API integration tests **only** through the disposable PostgreSQL runner:

```sh
bash artifacts/api-server/scripts/test-with-ephemeral-db.sh \
  src/routes/governance-observer.integration.test.ts \
  src/routes/verigateOperationalEvidence.auth.test.ts \
  src/routes/pi-telemetry.receipt-proof.test.ts
```

The new suite checks identity/scope denial, secret hashing, owner/node separation,
expiry and revocation, metadata privacy, bursts larger than 25 rows, frozen cuts,
capture backlog, real late-commit ordering, restart persistence, simultaneous
captures, corrupted exports and unchanged source snapshots.

Tests use explicitly synthetic database rows and a test-only identity middleware,
never production credentials or live Pi evidence. They do not qualify Clerk's
hosted service, an installed Mac/Pi, external receipt trust or actual alert delivery.

The isolated CLI continues to accept only its fixture protocol. It intentionally
cannot treat this metadata feed as a signed production receipt stream.

## Next acceptance gates

1. The separate offline Pi verifier is now qualified against synthetic
   production-format vectors; see `governance-observer-pi-verification.md`.
   Approve actual verification material, local custody and independently pinned
   source trust before acquiring real receipts or implementing a live adapter.
2. Explicit transactional metadata revisions are now implemented separately;
   qualify their real-source capture interval and failure behavior before
   enablement. Independent receiver acknowledgements remain unimplemented.
3. Establish an authoritative ownership path for future VeriGate receipts;
   retain legacy global history separately.
4. Select host/operator/retention/alert channel and qualify supervised read-only
   collection, independent observer heartbeat, recovery and a seven-day live soak.
5. Repair and witness the installed Mac under its separate approved procedure.
   None of these APIs authorizes a host change.
