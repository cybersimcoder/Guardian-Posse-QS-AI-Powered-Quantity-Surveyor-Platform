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
| Native Hub operational logs | Usually `<Hub source>/.nucleus/logs`; `scripts/offline/start.sh` also honors `GP_LOG_DIR` |
| Hosted process stdout/stderr | Deployment runtime logs; not part of this file archive adapter |

This is a source-code destination inventory. It is not a claim that the physical
Mac's log directory, live production tables, backup policy, filesystem permissions
or retention settings were remotely inspected.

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
- Native/hosted operational log files and other product receipt families are
  explicitly **not collected** by these adapters.

Archives over 8 MB are rejected without saving a truncated file. History lists
the latest 100 records and discloses the limit. This increment does not provide
arbitrary file ingestion, source relocation, deletions, retention expiry, automatic
backup/restore qualification, or a native runtime log collector.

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
