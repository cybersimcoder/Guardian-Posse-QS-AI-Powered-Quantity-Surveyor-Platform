# Public telemetry and audit evidence collection

## Cybersecurity response-policy mapping

The public cybersecurity feed maps actual HTTP status observations to declared
response-observation policies. These are observer classifications, not
handler-supplied authorization rules or framework-compliance determinations.
No customer-specific policy ID is inferred from a response status.

| HTTP status | Observation policy | Recorded outcome |
| --- | --- | --- |
| 401 | `CYBER-OBS-AUTH-1` | Authentication required |
| 403 | `CYBER-OBS-ACCESS-1` | Access request forbidden |
| 429 | `CYBER-OBS-RATE-1` | Request rate limited |
| Other 4xx | `CYBER-OBS-REQUEST-1` | Request not fulfilled |
| 5xx | `CYBER-OBS-AVAIL-1` | Service error recorded |
| 3xx | `CYBER-OBS-REDIRECT-1` | Redirection/cache response recorded |
| 2xx | `CYBER-OBS-RESPONSE-1` | API response completed |

The decision retains its exact `HTTP nnn` value for response-review and snapshot
compatibility. The receipt field identifies timestamped, unsigned HTTP response
evidence, not a signed execution receipt or incident-mitigation certificate.
Existing observation IDs and retained historical snapshot bytes are unchanged;
new mappings apply at collection, not by rewriting past records. Private response
approval, independent review and mitigation evidence remain separately scoped.

## RTOS governance telemetry

`/rtos-telemetry` executes a fixed, isolated API-host digest workload and returns
three ordered Ed25519-signed receipts: approved execution, outside-scope denial,
and expired-grant denial. The denied cases do not start a worker. Actual worker
failure, timeout and observed-budget exceedance are terminal outcomes, not
successful execution. Normal successful execution produces fourteen log events.

Elapsed duration uses `process.hrtime.bigint` across the policy gate, worker
startup, fixed work and awaited worker termination. Receipt signing and export
are outside the interval. Denied/expired measurements cover authorization only.
This is hosted workload observation, not native RTOS scheduler instrumentation,
WCET, a hardware-attested clock or a guaranteed deadline.

The browser and dependency-free Node verifier share the same verification
implementation. It checks exact signed bytes, canonical hashes, predecessor
links, run/request/policy bindings, ordered monotonic log events, work output,
configured-budget outcomes and the stated source/trust boundaries. Exports
retain all three receipts and their public-key context. The key is ephemeral;
valid signatures under that key do not establish enrolled device identity.

Evidence retention here is the browser session and downloaded signed JSON,
not account-level AUR history. The separately refreshed approved RTOS feed
publishes metadata from the existing admission path. Hosted page executions
never enroll themselves or populate that target-report feed. Context receipts
are not measured timing; approved timing statements are not independent clock
attestation. Mac/Pi target absence remains explicitly visible.

## Nuclear governance telemetry

The existing `/office-governance-demo` entry point now presents nuclear record
governance. It executes fixed radiological-survey record-access checks on the
API host: approved read, outside-scope denial, and expired-access denial.
The records are generated training inputs, not facility observations.

Each of the three Ed25519-signed receipts includes its actual execution log;
the three receipts are hash-linked in order. There are thirteen log events
across the allowed, denied and expired cases. Verification covers signed
payload bytes, resource and policy bindings, event order/timestamps,
provenance and predecessor links. The browser and offline verifier still
accept historical office packets; legacy schema/domain identifiers remain
unchanged to preserve verification compatibility.

The signing key is ephemeral per run, not an enrolled Hub/Pi identity or an
independently trusted issuer. An active run chain does not mean fleet-wide
governance, authoritative clock synchronization or nuclear release authority.
This public workflow retains evidence in the browser session and downloadable
signed JSON, not in the authenticated account's AUR store. The root account
audit collection and native-log retention are separate workflows.

The top-level `/audit-evidence` page now offers **Calculate and record** for a
synthetic surface-count example. Default inputs yield 200 net cpm, 800 dpm,
13.333 Bq and 800 dpm/100 cm². These are illustrative calculations, not field
measurements, MDA results, calibration evidence or release authorization.

`gp_radiological_evidence_runs` retains the inputs, output, five timestamped
SHA-256-linked steps and exact audit/AUR references. Calculation steps,
`qs_audit_logs` rows, and `audit_trail_receipts` rows commit in one transaction.
Owner-bound readback recomputes the run digest and step chain, then checks the
actual stored audit rows and AUR action hashes. It is a hash-integrity check,
not a signature or complete global AUR HMAC verification.

API completion collection records route (without query or fragment), method,
response status, duration and request ID. Verified account operations also get
an AUR receipt in the same transaction as their audit row. Authenticated identity
is resolved after the request handler has run. Request bodies and authorization
headers are not collected. Failures are reported to the request logger rather
than silently swallowed. Native Mac/Pi files and raw process stdout remain
outside this scoped collector.

Startup runs additive, idempotent schema initialization for AUR receipts,
radiological runs, canonical snapshot storage and clock observations. Existing
records are neither replaced nor backfilled with invented history. A newly
available source may correctly show zero records until real activity occurs.

Demo sequence: open Audit & Evidence; keep or adjust the six illustrative
inputs; choose **Calculate and record**; inspect the five steps and actual audit
IDs/AUR serials; choose **Recheck stored run**; expand Activity/Receipt logs; save
an archive if a retained export is needed. Reloading preserves the run history.
The actor-filtered receipt list is not a complete verified global AUR chain.

# Root Audit & Evidence workspace

## Operator entry and existing destinations

The authenticated `/audit-evidence` workspace makes storage destinations, source
availability and retained audit archives visible from one root-level page.
Settings and the evidence navigation link to it. “Root” means the application
workspace, not Linux `/`, a machine-wide privilege grant, or a cross-tenant export.

Existing source records remain in their existing stores:

| Material | Actual destination |
|---|---|
| Audit events, including optional chained events | PostgreSQL `qs_audit_logs` |
| Audit-trail receipts (AUR) | PostgreSQL `audit_trail_receipts` |
| Canonical evidence snapshots | PostgreSQL `gp_evidence_package_snapshots` |
| Air-monitoring metadata/calculation index | PostgreSQL `qs_air_monitoring_uploads`; originals remain in its dedicated private file store |
| Native Hub operational logs | Usually `<Hub source>/.nucleus/logs`; `scripts/offline/start.sh` honors `GP_LOG_DIR`; approved redacted projections/coverage are retained in `gp_native_log_batches` / `gp_native_log_collections` |
| Hosted process stdout/stderr | Deployment runtime logs; not part of this file archive adapter |

This is a source-code destination inventory. It is not a claim that the physical
Mac's log directory, live production tables, backup policy, filesystem permissions
or retention settings were remotely inspected.

## Top-level live logs, receipts and chain checks

The same authenticated root workspace now provides:

- Account-attributed audit-event projections, newest first, 100 per page with
  older-page cursors. Query strings, arbitrary metadata, IPs and request content
  are excluded from this view; original rows remain in their existing store.
- Account-attributed AUR receipts, including original hash/tag/previous-tag
  fields and the stored keyed label. These records are **not** presented as an
  independently verified complete AUR chain.
- Audit HMAC stream discovery and explicit verification using the existing
  cryptographic verifier. A repeatable-read snapshot checks exclusive account
  ownership before loading any raw envelopes. Shared/mixed-actor streams require
  separate privileged review and cannot be opened through this account view.
  Empty, unsigned, missing-key, changed, reordered and capped reads never become
  successful chain claims. Verification is capped at 5,000 rows/4 MB metadata.
  Even a valid chain cannot prove the latest tail was not removed without an
  external trusted head anchor, and HMAC is not a public digital signature.

Failures appear separately from a genuinely empty list. Local time display and
UTC correspondence are both provided; display formatting does not synchronize a
clock or authenticate historical event times.

## Clock synchronization evidence and CMMC

The official [CMMC model, AU.L2-3.3.7](https://dodcio.defense.gov/Portals/0/Documents/CMMC/ModelOverviewv2.pdf)
requires a capability to compare/synchronize audit-generating clocks with an
authoritative source. Local system time supplies timestamps; local/UTC display
alone does not meet this requirement. No organization-approved time server was
specified by the operator for this work.

`GET /api/audit-evidence/clock` performs bounded, fixed-command, read-only
observations of the **API process host**:

- Linux: chrony tracking, otherwise systemd synchronization/source properties.
- macOS: existing network-time configuration. Enabled network time alone remains
  **unknown** synchronization because it does not measure current offset or last
  successful discipline. Permission denial does not trigger elevation.
- Opaque hosted/container environments: **unknown**, never an inferred inherited
  NTP pass. Unsupported platforms are explicit.

The collector never invokes clock-setting, service-start, network-probing or
privileged commands. It does not select a new server. An optional existing
installation setting, `GP_AUDIT_APPROVED_TIME_SOURCE`, records the explicitly
approved reference name/address; exact configured-source matching is not source
authentication. Missing approval remains unspecified. Null offset is unknown,
not zero. `observedAt` uses the host clock being examined, not an independent
trusted timestamp.

`POST /api/audit-evidence/clock/observations` collects a fresh observation on the
server and preserves it as immutable account-bound metadata in
`gp_audit_clock_observations`. Its canonical digest binds observation, ID and
owner scope; a later audit event binds that digest into the existing per-account
audit stream. Submitted caller clock assertions are rejected. If the audit append
fails, retention remains visible with its event gap. The current clock remains
visible when observation history cannot be read; corrupt retained digests are
not presented as verified history.

Subsequent saved archives include at most 50 retained owner clock observations.
They do not rewrite prior archives, retrofit synchronization into older receipts,
establish provider authenticity or mark a CMMC requirement satisfied. Formal
CMMC collection/review stays in AI Governance Evidence.

For an installed Mac, begin at **WI-HUB-04** in the single operations manual.
Actual synchronization/configuration changes require the authorized site
administrator and approved reference; the cloud implementation has not changed
or synchronized a physical Mac/Pi clock.

## Stored archive files

Manual capture generates a canonical JSON file with owner scope, capture time,
source records, collection limits and explicit gaps. Whole-file SHA-256 is
recorded in PostgreSQL `gp_audit_evidence_archives`. The file itself is not stored
as a database blob.

- **Hosted:** dedicated private App Storage namespace
  `/objects/audit-evidence/<account-scope>/<archive-id>.json`. Writes are create-only,
  the stored generation is pinned, and exact bytes are read back before indexing.
- **Native Hub:** `~/.guardian-posse/audit-evidence/<account-scope>/<archive-id>.json`,
  or an explicitly configured persistent `GP_AUDIT_ARCHIVE_DIR`. Directories use
  mode `0700`, new files use mode `0600`, writes are exclusive and flushed, and
  source files are read with `O_NOFOLLOW`.
- Existing `GP_AUTH_MODE=local` selects native storage. Hosted deployments reject
  local filesystem mode; missing cloud storage never enables an ephemeral-disk
  fallback.

Every inventory, capture, history, verification and download operation requires
the existing verified session. Owner identity comes from the server, never a
submitted email, project query parameter, object path or request body. Even an
administrator using this page only receives the current account's archive scope.
There is no automatic copying or identity joining between local and hosted
installations.

Dedicated archive objects cannot be served through either generic private-object
or public-object routes, including encoded and case-variant paths. Download and
verification reread retained bytes and compare full size/SHA-256 before releasing
the file. Verification checks the archive checksum only—not receipt chains,
signatures, external anchors, WORM retention, site compliance or audit acceptance.

## Capture scope and limitations

Each source query runs independently. Missing tables and query failures produce
`unavailable`, not a successful zero count. Counts are records selected for this
bounded capture, not totals across every product or tenant.

- Latest 1,000 account-attributed audit-log **projections**, excluding arbitrary
  metadata, IP addresses, user agents and query strings. Full source audit rows
  remain in PostgreSQL; the projections cannot independently verify source MACs.
- Latest 1,000 stored AUR rows whose actor matches the account. Keyed/unkeyed state
  stays intact. A filtered subset is not a complete or verified chain.
- Latest five owner-bound canonical evidence snapshots. Entire JSON contents are
  retained when each fits the 1 MB per-snapshot bound; larger snapshots are
  referenced with a digest and explicit content omission. Existing snapshot
  digests are checked separately; invalid historical snapshots are preserved
  unchanged and marked, never rewritten or upgraded into verified evidence.
- Latest 1,000 retained air-monitoring file references for projects owned by this
  account. Original XLSX bytes and calculation contents are not duplicated here.
- Latest 50 immutable owner-retained clock observations, with original digest and
  audit-event reference. Daemon reporting and hash integrity are not attestation.
- Native Hub operational logs now have the explicitly approved projection adapter
  below. Raw log messages, remote Pi files, hosted stdout and other product
  receipt families are **not collected**.

Archives over 8 MB are rejected without saving a truncated file. History lists
the latest 100 records and discloses the limit. This increment does not provide
arbitrary file ingestion, source relocation, deletions, retention expiry, automatic
backup/restore qualification, or arbitrary native runtime file ingestion.

## Approved native Hub operational log collector

The existing `scripts/offline/start.sh` launch stack exports `GP_LOG_DIR` and uses
`scripts/offline/log-stream.mjs` to rotate bounded operational logs. The evidence
collector reads only these fixed basenames in that configured directory:
`api-server.log`, `guardian-qs.log`, `nucleus-encoder.log`,
`nucleus-decoder.log`, and `update-checker.log`. A source need not exist: absence
is an explicit failure, never a successful zero count. No directory traversal,
glob, shell, journal sweep, arbitrary path input, symlink file/directory, remote
fetch or Pi filesystem access is accepted. Files must be singly linked regular
files owned by the API process user; files and log directory must not be writable
by group/others. This does not establish resistance to a compromised OS owner.

Open **Audit & Evidence → Approved native Hub logs** on the installed Hub.
Review its installation ID and configured directory, approve each selected
source explicitly, then select **Collect approved logs once**. Approval/revocation
and collection require the existing device-bound Mac installation-owner session,
local administrator authorization, `GP_AUTH_MODE=local`, a valid existing owner
pin, and `GP_HUB_PRODUCT_ROOT`. Hosted sessions cannot approve or collect.
Ordinary local accounts do not acquire this authority. No account is created,
email matched, pin provisioned or cloud identity adopted. The installation ID,
canonical product root and configured log directory bind each approval. A
configuration move requires new approval and starts a new source cursor;
historical batches are never relabeled.

Collection is manual, not an always-on agent. Each source read is bounded to
64 KiB / 100 records. Retained records contain byte offsets, a fixed severity
enum and a numeric structured logger timestamp converted to UTC when present.
All free text, errors, request URLs/IDs, headers, tokens, prompts, bodies, model
output and nested fields are **omitted**, even when the source is plain text.
This deliberately loses message detail; it is not regex-only credential
scrubbing or a retained raw transcript. Source dev/inode/birth identity, byte
positions, approval time, collection time, checkpoint, backlog bytes and
rotation/oversize gaps remain explicit. Logger time is untrusted reported time,
not a synchronized-clock assertion.

Cursor and batch writes commit in one PostgreSQL transaction under an
owner-scoped lock. There is **no retry queue** (zero queued records/bytes), no
timer and no remote forwarding. A failed transaction leaves the source cursor
unchanged, so a later approved manual attempt rereads the same bytes; an accepted
transaction followed by a lost HTTP reply does not duplicate a batch.
Revocation locks against active collection, stops subsequent reads and preserves
already-retained history. It cannot retract bytes an in-flight read has already
retained before revocation commits.

The account has a hard bound of 100 retained batches and 100 collection attempts.
Quota-full sources are not read and cursors do not advance. No evidence is
silently deleted at quota. Retention/archival review is required before further
collection; this increment intentionally provides no deletion/reset button.
An offline backlog may be overwritten by the existing rotating logger before
manual retry. File replacement, shrinkage or changed cursor checkpoint resets
the new-file offset to zero with a potential-loss gap, not a continuity claim.
Rotated backups are not swept. Incomplete trailing lines wait for completion;
an oversized unterminated 64 KiB fragment is omitted with an explicit gap.
Identical-prefix in-place truncation/regrowth cannot always be distinguished from
append-only operation; no complete-history assurance is made.

`gp_native_log_approvals` retains binding, consent and durable cursor.
`gp_native_log_batches` retains immutable, owner-bound redacted evidence JSON and
canonical SHA-256. `gp_native_log_collections` retains bounded collection coverage,
including missing/unsafe sources, unapproved sources and quota stops. These are
structured evidence metadata, not file-byte storage. Readback checks canonical
digests and reports **received** separately from **checksumVerified**.
Neither a received record nor a matching checksum is a signature, trusted
hardware identity, clock attestation, tamper-proof retention, or compliance
decision. Database or schema failures remain unavailable, not empty history.

The workspace and newly created archives include the latest 20 retained batches
and latest 20 attempt manifests, with digests, source/installation identity,
offsets, bounds and gaps. Native coverage is always partial and archives remain
marked with gaps; older archives are not rewritten. The state panel explicitly
discloses the 20-batch read limit. Unapproved sources, remote Pi logs, hosted
stdout, unread rotations and native restart qualification remain genuine gaps.
The existing `scripts/c2edge/pi-push-logs.sh` transport has its own bounded retry
and cursor rules; its shared transport or an Edge receipt is not adopted as this
installation owner's file evidence.

### Qualification boundary

Cloud tests exercise synthetic temp files, real PostgreSQL retention/rollback,
concurrent collection, fresh-module readback and archive projections. This does
not witness a physical Mac/Pi, launchd restart, power loss, native deployment or
remote Pi admission. Physical restart/readback acceptance remains **NOT
QUALIFIED**, separately from passing source/cloud tests. Use the native
acceptance procedure in **WI-HUB-04** of the single operations manual before
claiming installed readiness.

## Audit of archive creation and failure recovery

After exact file readback and durable metadata indexing, capture appends an
`audit_archive_retained` event through the existing shared chained appender. The
appender retains its per-stream PostgreSQL serialization and existing signing-key
authority. No signing key is generated, displayed, changed or copied by this
feature. An unkeyed record is not a signed receipt.

The new archive cannot contain its own later completion event. That event can
appear in a subsequent capture. If the append fails, the archive remains retained
and its index explicitly reports `auditEventRecorded=false`; the UI must not
pretend the file is absent or the lifecycle event succeeded.

A failure between file creation and indexing can leave an orphan private file.
A lost response can also occur after successful retention. Errors therefore mean
**save not confirmed**: refresh history before retrying. No automated orphan
cleanup or retention deletion is enabled. Failed reads preserve prior archive
history but never substitute another file or return tampered bytes.

Development qualification uses a unique disposable synthetic account and its own
synthetic audit record against real PostgreSQL and private App Storage, plus a
temporary native filesystem directory. It deletes only its test-owned records and
objects. It does not establish production database state or physical-Mac acceptance.
