# Cloud audit delivery investigation — 2026-12-06

## Status and boundaries

Initial investigation was read-only. The operator subsequently approved
workspace diagnostics and targeted recovery tests, without supplying deployed
source evidence. Only that scoped patch was prepared; no production
configuration, pool sizing, timeouts, records, or deployment state changed.
Production queries were SELECTs through the managed production read replica.
Local tests used a disposable PostgreSQL cluster, not the development or
production ledger.

The connection timeout symptom is established. Its underlying cause and the
exact deployed source revision are **not established**. This is not a declaration
of complete recovery, permanent loss, or release readiness.

## Deployment identity

- Metadata: public autoscale deployment at `https://gpjacob.com`, successful build.
- The production investigation identified serving build
  `cffb538a-165e-45b4-8d02-9fbf8ec3e232`, created at 15:28:39 UTC and updated
  at 15:38:01 UTC. No build landed during the warning minute.
- Build metadata did not expose a source commit. The public
  `/api/health/runtime-identity` response was 404 with `unmanaged` and
  `ready:false`; this does not identify the deployed commit.
- Inspected workspace HEAD:
  `9ef9eb38915b134c3f1a0cb4cbcc5500f8bad13b`.
  No match or mismatch with the serving source is asserted.

## Production evidence

The read-only production telemetry investigation searched the December 6 UTC
day with filtered log queries, page size 100. Relevant matched pages were
reported untruncated, without a further cursor. This is evidence from available
logs, not a guarantee that every failed operation emitted a retained message.

| Observation | Result |
| --- | --- |
| `GP_AUDIT_COLLECTION_FAILED` notices | 7, 16:58:19.414–16:59:07.213 UTC |
| Last notice | `failureCount:7`, `commitConfirmed:false` |
| `delivery-pending` warnings | 6, 16:58:19.813–16:59:07.213 UTC |
| Recovery messages | 16:58:47.950 and 16:59:15.361 UTC, each `delivered:3` |
| Separate recovery telemetry | 6 retry notices and 6 incomplete scans with `scanFailed:true` |

Warning attempts, recovery scans, and delivered records are different measures.
They must not be added together or subtracted to calculate lost actions.
The six acknowledged deliveries in recovery messages do not by themselves
reconcile all seven failure notices.

Database connection/termination timeout patterns also appeared before the
incident, including December 5. The investigation found a connection termination
timeout at 16:52:27 UTC on December 6.

For 16:45–17:10 UTC, one-minute host metrics showed one instance with about
1.95% CPU and 6.95% memory; p95 latency reached 9.7 seconds at 17:02.
These observations do not support host compute saturation, but cannot exclude
pool queuing, long-lived transactions, network problems, or database service
availability problems. Endpoint metrics reported no 5xx for the three examined
project/activity routes; that does not imply audit delivery succeeded.

### Read-replica snapshot at approximately 17:32 UTC

| Journal measure | Result |
| --- | ---: |
| Retained rows | 100 |
| Marked delivered | 100 |
| Terminal but undelivered | 0 |
| Unfinished admissions | 0 |
| Delivered rows with missing linked event | 0 |
| Linked events with mismatched request ID | 0 |
| Delivered rows missing an event ID | 0 |
| Deliveries delayed over 30 seconds after terminal observation | 2 |

The two delayed deliveries took 30.011 and 56.2 seconds. Their earliest
terminal time was 16:58:17.676 UTC; latest delivery was 16:59:13.955 UTC.
Latest delivery across the entire journal was 17:19:45.035 UTC.

The December 6 event cohort contained 101 `api_request` rows and 101 distinct
`metadata.audit.requestId` values: **zero excess rows by that request-ID
measure**. One API event had no matching journal row. Its origin is unresolved;
do not delete it, manufacture a journal row, or label it lost/duplicate.

The replica's connection snapshot showed one active and one idle connection.
It cannot describe the API primary's pool occupancy at the incident time.

Counts describe retained rows visible in the replica at query time. They do
not measure requests never admitted to the journal, missing terminal writes,
other writers, replica lag, or cryptographic chain validity. No raw request
payloads, emails, tenant identities, or addresses were exported.

## Maintained-source observations, not proof of serving behavior

- `apiOperationJournal.ts` retains admission and terminal observations, replays
  terminal pending records in bounded batches, and atomically writes the audit
  event and delivery marker in one transaction.
- Row locking with `skipLocked` and the delivered marker prevents concurrent
  journal workers from intentionally delivering the same retained observation
  twice. Replay does not rerun the original action.
- `auditCollectionHealth.ts` counts attempts rather than unique actions.
  A failed acknowledgement is an unconfirmed commit, not proof of rollback.
  Its process-local pending counter is not a durable journal backlog count.
- `middleware/security.ts` reports admission, terminal, capacity, and pending
  delivery separately. Failed admission or terminal storage cannot be treated
  as safely retained terminal work.
- The shared database pool is configured for ten clients with a five-second
  connection timeout. SQL statement/lock timeouts do not bound time spent
  acquiring a connection. Configuration alone does not establish saturation.

## Initial baseline verification

Command:

```sh
bash scripts/qualification/with-validation-budget.sh -- \
  bash artifacts/api-server/scripts/test-with-ephemeral-db.sh \
  src/services/apiOperationJournal.postgres.test.ts \
  src/services/auditCollectionHealth.test.ts \
  src/middleware/security.lifecycle.test.ts
```

Result: **3 files, 34 tests passed; zero unhandled errors**.

Existing cases demonstrate transaction rollback on receipt-storage failure,
retained-terminal replay, concurrent/idempotent delivery, a fresh-process replay,
and HTTP interruption attribution without invented success. They do not inject
the observed connection acquisition timeout or a lost COMMIT acknowledgement.
No claim is made that this run proves those untested failure modes or the
behavior of the currently deployed source.

## Approved workspace scope

The diagnostic patch adds allowlisted failure categories and aggregate
current-process pool total/idle/waiting counts to existing lifecycle/delivery
warnings and recovery failures. It inspects only bounded error/cause fields,
never serializing raw errors or emitting SQL, connection settings, credentials,
or customer identities. An unavailable diagnostic becomes explicitly unknown.
It does not change capture counters, transaction boundaries, retry timing,
idempotency, receipt binding, or warning visibility.

Recovery messages also expose the existing selected/delivered/skipped/failed
batch counts. These remain batch attempts, not unique business actions or
proof of complete capture.

New fault cases cover:

- A simulated driver acquisition rejection before a transaction starts,
  preserving terminal journal bytes, followed by automatic delivery once.
- A real PostgreSQL session terminated after transaction writes but before
  commit, then recovery with unchanged attribution for two separate accounts
  and one event/receipt per retained request.
- A real commit followed by an injected lost acknowledgement at the caller
  boundary: the health counter records unconfirmed failure, database readback
  sees the committed marker, and later attempts skip without another event or
  receipt. This is not a wire-level dropped-packet test.
- Sanitized error classes (including bounded wrapped errors), lifecycle phases,
  preserved original errors and warnings, and current-process diagnostic scope.

No original HTTP/business action is executed by these delivery-only fixtures.
The tests establish counts of audit records, not exactly-once execution of
arbitrary external actions.

### Final local verification

The API TypeScript check passed:

```sh
pnpm --filter @workspace/api-server exec tsc -p tsconfig.json --noEmit
```

The following disposable-database suite passed at 19:15 UTC:
**4 files, 60 tests, zero unhandled errors**.

```sh
bash scripts/qualification/with-validation-budget.sh -- \
  bash artifacts/api-server/scripts/test-with-ephemeral-db.sh \
  src/services/apiOperationJournal.postgres.test.ts \
  src/services/auditFailureDiagnostics.test.ts \
  src/services/auditCollectionHealth.test.ts \
  src/middleware/security.lifecycle.test.ts
```

The session-termination fixture explicitly observes the expected independent
client/pool error event as well as the rejected transaction; it does not suppress
runner errors globally. Initial fixture runs exposed this asynchronous error
channel; the final run above resolved it without changing production handling.
The development API was restarted only in the workspace, and its health route
returned HTTP 200. The public development landing page rendered without browser
errors. No signed-in UI was changed or tested.

### Initial completion-validation blocker

Two initial completion attempts exhausted the
validation controller's independent polling deadline before the full
`pnpm --filter @workspace/api-server run test:ci` gate finished.
The second attempt reached 23 of 1102 test files, with 330 passing tests and one
skipped case reported before termination. That partial output is not a suite
pass. The scoped completion review approved the patch, but does not substitute
for the unfinished gate.

The first attempt also found stale generated API declarations and missing
workspace dependency links. Refreshing existing locked dependency links with
`pnpm install --frozen-lockfile --ignore-scripts --offline`, then building the
existing API Zod and OpenAI integration declarations, resolved those errors.
The second completion attempt's API typecheck passed.

No validation deadline was increased, no check was disabled, and no failed or
unfinished gate was relabeled as passed.

### Approved scheduling correction

The operator approved fixing full-check scheduling, not accepting only targeted
tests. The existing managed `test` workflow was adopted outside the short
completion-controller deadline; a duplicate queued shell launch was cancelled.
On 2026-12-07 at 03:17:39 UTC that run completed all 1102 files with exit status 1:
1094 files passed, seven were skipped, and one failed. Test counts were 6267
passed, 29 skipped and one failed, with zero unhandled errors. The failure was
`src/routes/rfgreceipt.smoke.test.ts`: its route import exceeded the unchanged
30-second test timeout. An isolated disposable-database run subsequently passed
in 1.85 seconds. This does not establish why the earlier import stalled and is
not a substitute for a passing full gate.

The full API gate now reserves both validation execution slots. Other validations
keep their existing single-slot behavior; the exclusive waiter releases any
partial reservation before waiting, so it cannot deadlock another waiter or
hoard a free slot. Build-evidence isolation, disposable database setup, all test
files, queue and execution deadlines, cancellation and failure propagation remain
in place. Twenty-one scheduler/build-lock regression tests passed, including
exclusive waiting, concurrent exclusive waiters, failure/cancellation cleanup,
and unchanged queue/execution expiry. Shell syntax validation passed.

The exact current full gate completed successfully on 2026-12-07 at
03:41:10 UTC under corrected scheduling:

```sh
timeout --signal=TERM --kill-after=15s 6600s \
  bash scripts/qualification/with-build-evidence.sh --exclusive --api-release \
  bash scripts/qualification/with-validation-budget.sh --exclusive --run-seconds 3600 -- \
  bash -c 'pnpm --filter @workspace/api-server run test:ci'
```

Final result: **1095 files passed, seven skipped, 1102/1102 accounted for;
6268 tests passed, 29 skipped, zero failed, zero unhandled errors**. The runner
reported `reason: passed`, and the managed workflow finished successfully after
the wrapper's final evidence check. The suite took 1233.17 seconds. The same
29 skipped cases remained skipped; none were converted into passes, and no test
was removed or newly skipped to resolve the timeout.

The complete run includes the 60 scoped audit diagnostic/recovery tests, which
had also passed separately against a disposable PostgreSQL database. This is
local qualification only, not production recovery confirmation. The completion
controller's duplicated replay is not needed as a substitute for this real full
run; its two prior deadline failures remain recorded above.

## Production qualification still required

1. Obtain trustworthy source-to-serving-build evidence before changing runtime
   behavior. An operator-supplied source reference needs a binding to the
   serving build, not merely the current workspace HEAD.
2. If separately approved for release, observe diagnostic evidence on that
   verified build and correlate primary-pool counters with provider-side
   database health. Local tests and historical replica counts do not identify
   the original upstream cause.
3. Only after that evidence identifies a specific defect, propose a bounded
   behavior correction. Do not increase pool size, extend timeouts, restart,
   deploy, change schema, or replay production records speculatively.

Missing evidence: deployed source binding, primary-process pool occupancy during
failures, and provider-side database availability/connection-limit evidence.
