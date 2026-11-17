# API audit journal: separate deployment and recovery approval

This is source-only infrastructure, not evidence that an installation is logging durably.
No installer, startup handler or publishing workflow runs the new SQL or enables the journal.

The reconciled journal also includes nullable `actor jsonb`, retaining the
server-classified account/device provenance through replay. This is not a human
identity attestation. Qualify that column and its service-role access before
enabling the feature. An installation with an older journal schema needs a
separately reviewed additive column migration; do not rerun CREATE TABLE, use a
broad schema push, or turn on the flag against the older schema. No existing
database was changed by this source reconciliation.
The existing AUR schema initializer remains unchanged; it does not create this journal.

## Separate site deployment

Obtain approval for the exact database, schema/search path, backup, least-privileged writer/recovery roles,
and storage capacity/retention policy. The journal stores account and IP data and has an optional
user-agent field, which this HTTP collector leaves null; restrict access accordingly. No request bodies, query strings,
cookies, authorization headers or arbitrary request headers are stored by this collector.

Review `create-api-operation-journal.sql`. Run it on the independently verified target with SQL
error-stop enabled and a fixed trusted search path. It creates only the new table and pending index,
in one transaction, with 5-second lock and 60-second statement timeouts. An existing table causes an
error rather than silently accepting unknown schema drift; inspect and reconcile it separately.
Do not run a broad schema push as a substitute: unrelated pending migrations need their own approval.

Independently read back column types/nullability, the primary key, pending index and the validated
`gp_api_journal_terminal_shape` constraint, and test the intended service role's access.
Only after that qualification and explicit configuration approval set
`GP_API_AUDIT_JOURNAL_ENABLED=1` on the intended API instances and restart them through the site's
normal change process. No configuration was changed while preparing this source repair.

Without that exact opt-in, completed and interrupted responses use the existing direct database
collection path; it has no durable retry queue. With opt-in, a journal failure is reported explicitly;
there is no silent fallback that could create an unjournaled duplicate.

## Capture and honest failure states

The middleware observes only requests that reach its existing mount points. Earlier public routers,
upstream rejection and requests rejected before middleware remain outside its coverage.
Health requests are excluded. The route/method is captured before child routing changes it; identity
is resolved at the terminal observation after authentication. Unverified claims never receive an
account AUR receipt. A completed response records the actual status; `close`/`aborted` before `finish`
records an interrupted observation with null status and a `partial` receipt, not a fabricated 200/499.
Finish/close/abort racing in one request produces only its first observation.

Admission is asynchronous and does not authorize or block the business action. Once admission commits,
the request ID and start envelope survive a process restart. If the process dies before a terminal
observation commits, the outcome remains unknown. A lost terminal write cannot be reconstructed from
the start envelope, and must not be guessed from age, HTTP status defaults or an empty queue.
Database failure before admission, process death before admission commits, or exhaustion of the
128 in-flight capture slots can leave a capture gap. These paths emit explicit warnings, not proof of
retention. Warnings include the server-generated request ID and failure phase, not raw database errors.
The bounded in-flight limit includes long-running responses; qualify streaming traffic
capacity separately. New journal transactions have 2-second statement and 1-second lock timeouts;
the existing pool bounds connection acquisition at 5 seconds. These are per-operation bounds, not
a total request-duration or database-availability guarantee.

After terminal persistence, delivery locks that journal row and commits the operational event,
any required account receipt and delivery marker in the same database transaction. Failed receipt
storage rolls back the event and leaves the terminal row pending. Concurrent workers skip locked
rows; retries after a committed but unacknowledged delivery see the marker and do not append again.
The v3 receipt preimage binds completion kind, original observation times, route, status and latency;
historical v1/v2 preimages remain verifiable. AUR HMAC configuration and its honest unkeyed mode are
unchanged. This is not a new cryptographic signature, independent clock observation or WORM store.

## Explicit bounded replay

After approving the target and recovery operation, run from the source workspace:

```sh
pnpm --filter @workspace/api-server exec tsx scripts/replay-api-operation-audit.ts --limit 25
```

The limit must be 1–100. There is no new timer, automatic startup replay or remote recovery endpoint.
The command emits aggregate selected/delivered/skipped/failed/unfinished counts, not account details
or database errors. Nonzero failure/unfinished counts produce nonzero exit status. A full batch is
not evidence that the backlog is empty; independently inspect remaining terminal rows.
The command never changes unfinished admissions into guessed outcomes, deletes evidence or prunes
delivered journal rows. Investigate unfinished entries against independently retained action evidence;
the API request journal cannot prove business-action execution or recover missing external effects.

Read back pending terminal and unfinished counts separately:

```sql
SELECT
  count(*) FILTER (WHERE terminal_at IS NULL) AS unfinished_unknown,
  count(*) FILTER (WHERE terminal_at IS NOT NULL AND delivered_at IS NULL) AS terminal_pending,
  count(*) FILTER (WHERE delivered_at IS NOT NULL) AS delivered
FROM gp_api_operation_journal;
```

The account archive exports delivered terminal observations with collection kind and observation time,
not the journal/backlog or installation-wide completeness. Health instrumentation, full action
coverage, database backup/restore, independently protected retention, crash/power-loss testing on the
actual target, native runtime closure, signing/notarization and installed-release acceptance remain
separate release gates. This PR does not establish production readiness to sign.
