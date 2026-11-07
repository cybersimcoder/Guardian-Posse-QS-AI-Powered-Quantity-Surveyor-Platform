# Public telemetry follow-up checks

## What is public

Only the existing approved observation fields are persisted in the publication
window. No tenant ledger is queried to populate the landing page. Sandbox and
platform observations have separate namespaces even if a database is shared.
The most recent 128 observations within 15 minutes are eligible; 20 are displayed.
Original event IDs and timestamps survive a restart. Runtime figures and the
process-event count remain local to the serving API process.

The observer uses a bounded retry queue. Publication is not acknowledged as
durable until its database write succeeds; an abrupt termination can lose queued,
not-yet-published observations. This is not a replacement for the private ledger.
Pending or failed persistence/readback returns an explicit unavailable response,
not a fresh, apparently empty shared window. The anonymous GET performs reads
only; schema setup and expiry cleanup run outside it.

## Timing admission

The first selected physical target is the installed Mac Hub. Follow
**WI-RTOS-03** in
`docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md` for the ordered
preparation and evidence checklist. Selection is not execution authorization.
The timing producer is
`scripts/offline/gp-rtos-mac-timing-producer.mjs`; it reuses the existing
Mac bridge's signed execution-ticket path and emits local signed JSON only.
It measures the full governed job lifecycle including journaling, not isolated
kernel latency. The native smoke checker does not emit this report.
Physical acceptance still requires the actual Mac run, independent source
approval and receiver admission. Do not convert old smoke results into timing.

`POST /api/public/landing-telemetry/rtos-timing` accepts a signed measurement from
an already admitted source. It does not enroll keys or authorize execution.
Intake is globally capped at 30 requests per minute, independently of proxy/IP headers.

An independent authority signs an approval document containing:

- The environment, source, owner, workspace and project.
- The node's **public** Ed25519 key, exact binary and policy SHA-256 digests.
- `hosted_posix` or `target_native` scope, a declared deadline in milliseconds.
- Issue/expiry timestamps, increasing approval sequence, enabled state and
  explicit approval of public timing metadata.

The full strict contract is `timingApproval` in the API service. Its signature
covers UTF-8 `gp.rtos.timing.approval.v1\n` followed by sorted-key canonical JSON.
Approval lifetime is at most seven days. The authority's public-key fingerprint
must be obtained independently; a key supplied by the reporting node is not an
independent trust anchor. The node and authority keys must differ.

The local database operator installs that signed approval using:

```sh
pnpm --filter @workspace/api-server exec tsx scripts/install-rtos-timing-approval.ts \
  APPROVAL_JSON AUTHORITY_PUBLIC_KEY_PEM PINNED_AUTHORITY_SPKI_SHA256 \
  --install-independently-approved-source
```

These are public approval/key files, never a signing private key. This does not
execute a device task, create an execution ticket or establish hardware readiness.
Revocation is a separately signed approval with a higher sequence and
`enabled: false`; an old approval cannot overwrite it.

Obtain measurements through the device's already authorized native execution
path. **Do not manufacture measurements or use synthetic fixture values on the
live platform.** The HTTP input is the OpenAPI `RtosTimingSubmission`:

- `measurement` binds every approval scope, the exact signed approval digest,
  unique run UUID, original ISO observation time, monotonic-process elapsed
  milliseconds, declared deadline and completed/failed/timeout outcome.
- `approvalSha256` is SHA-256 of canonical JSON of the full signed approval.
- `signature` is base64 Ed25519 over `gp.rtos.timing.measurement.v1\n` plus the
  canonical measurement JSON. ISO timestamp bytes must not be coerced or changed.

Freshness, independently approved source signature, environment, ownership,
release/policy/scope/budget and replay checks all precede publication. Measurements
must not be future-dated or more than five minutes old. The raw signed receipt,
its authority verification material and the sanitized publication are committed
in one transaction. Duplicate runs are rejected across instances and restarts.

Public results distinguish declared-budget passes, deadline misses, failures
and timeouts. Only numeric timing and fixed descriptions are published, never
owner/source identifiers, keys, signatures or raw receipt digests. Signature
verification authenticates the report; it does not independently attest the
hardware clock, establish WCET, qualify bare-metal scheduling, or certify a system.

## Repeatable checks

Before any contact with an installed Mac:

```sh
bash scripts/qualification/scoped-catalog-preflight.sh
```

This runs the actual catalog SQL against isolated PostgreSQL 15.18 and tests real
owned stand-ins: stalled identity/catalog phases, ignored termination, retained
pipes, descendants and missing/false close notifications. It is included at the
start of API `test:ci`. It never contacts the Mac or an existing database.

For publication/admission regression checks:

```sh
bash artifacts/api-server/scripts/test-with-ephemeral-db.sh \
  src/services/landingTelemetryPersistence.integration.test.ts
```

The disposable database tests cover reconstruction/another instance, environment
isolation, original timestamps, bounded retention, transaction rollback,
concurrent replay and signed revocation. Synthetic keys and measurements stay in
the disposable fixture. Neither suite is on-device acceptance evidence.
