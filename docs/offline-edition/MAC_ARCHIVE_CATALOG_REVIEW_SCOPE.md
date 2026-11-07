# Bounded Mac archive catalog review — proposed scope

**Status: SCOPE PREPARED ONLY. No database connection, query execution or
operator launch command is authorized by this document.** Approval to prepare
this scope is not approval to run it. Continue from the archive-review work
instruction linked from Part I, I-04 of the Operations Manual.

## 1. Purpose and target

Prepare a separately approved, single-session metadata observation on the
existing physical Mac Hub. Use the existing qualified PostgreSQL **15.18**
client and server, the previously confirmed live runtime identity, the existing
local endpoint on port 5432, and the existing service owner's authorization.
Do not install, upgrade or relink tools, change the service account, use sudo,
access a remote database or touch a Pi.

Bind the retained archive/listing/schema to their existing exact sizes and
hashes. Bind the live connection independently to the previously approved
cluster/database fingerprints. Keep actual paths, fingerprints and backup
directory values in the private/generated operator binding, not this reusable
scope. A live identity match does not prove that current catalog state equals
the earlier backup.

## 2. Numbered operator SOP for a future approved run

1. Obtain approval of this scope, then prepare and test the maintained helper,
   exact SQL manifest and visible operator handoff. **Do not run a legacy
   catalog workflow unchanged.** Existing helpers have different runtime roots,
   query coverage and version assumptions.
2. Recheck the existing client binary's provenance, architecture, ownership,
   non-writable path and exact 15.18 version. Verify the selected runtime root
   and exactly one previously approved connection-config file. No directory
   search for credentials, sourcing configuration, password prompt, pgpass,
   client startup file or service-file fallback is permitted. Existing connection
   material may be consumed privately by the approved native helper only; never
   upload, print, hash for reporting or transfer it to Replit.
3. Recheck the three retained files with the existing private-access and exact
   byte-binding guards. Never regenerate, modify or execute their contents.
4. Open **at most one** connection to the approved loopback endpoint; do not
   probe a second endpoint, retry with another identity or reconnect on failure.
   Start in read-only mode and verify server version, connection identity and
   both live fingerprints before querying application-object metadata.
5. Use one `REPEATABLE READ, READ ONLY` transaction. Capture the session's
   original effective search-path metadata privately using explicitly qualified
   built-ins; then restrict this diagnostic transaction's search path to
   `pg_catalog`. Do not change the application or role's persistent search path.
6. Run only the reviewed metadata queries below. No archive-provided SQL,
   reconstructed expressions, application routines, dynamic SQL or query
   evaluation as another role. Finish with `ROLLBACK` and disconnect.
7. Validate bounded raw results privately, recheck retained-file bindings,
   and return one compact sanitized JSON report. On a mismatch or failure, stop
   with a fixed reason code, not raw stderr, private names or a partial success.
   No automatic permission repair, broader query or second backup.

## 3. Allowed metadata operations

The implementation must publish its exact SQL manifest before operator
execution. This is the maximum scope, not permission to select every column.

| Area | Allowed facts and selection |
|---|---|
| Identity | Qualified version/current-database/session-user/server-address calls; current database OID and `pg_control_system()` system identifier, used locally for the existing fingerprint algorithm. No data-directory contents or other database inspection. |
| Candidate names | Enumerate matching `pg_proc` rows and argument/return type OIDs for the archive's public spellings: `set_config`, `now`, `gen_random_uuid`, `md5`, `length`, `trim`, `timezone`, `nextval`, `to_tsvector`, `lower`, `substr`, `random`. Record schema-position, language, volatility, definer/config-presence and extension-membership classes. `trim` can be SQL special syntax; no match is not proof of a missing function or safe resolution. |
| Routine and trigger metadata | Locally map the archive's three routine identifiers/signatures and 22 trigger identifiers to unique current objects where possible. Select signature/attribute flags, trigger timing/event/enabled flags and target OIDs only. No routine bodies, arguments containing literals, default expressions or trigger-condition text. |
| Stored-expression dependencies | Direct `pg_depend` edges for locally matched defaults, generated columns, checks, expression/partial indexes and their referenced routines/operators/types. Use catalog OIDs and flags in memory; do not execute or deparse stored expressions. |
| Index machinery | `pg_index`, `pg_class`, `pg_am`, `pg_opclass`, `pg_opfamily`, `pg_amop`, `pg_amproc`, `pg_operator`, `pg_type`, `pg_cast`, `pg_collation` and relevant attributes/dependencies. Scope joins to matched archive objects and referenced machinery; do not enumerate unrelated databases or dump catalogs. |
| Extension ownership | Relevant installed `pg_extension` metadata and membership edges, including the `pg_trgm` dependency. Numeric version and public-spelling summaries only. No extension install/update/load, availability views/functions or filesystem package scans. |
| Owner, privilege and namespace context | Relevant object-owner OIDs, schema-create/object-execute privilege facts and memberships for the current session, matched owners and referenced schemas. Use `pg_roles`/`pg_auth_members` and narrowly selected metadata; never `pg_authid`, `pg_shadow`, password/verifier columns or a cluster-wide role export. |
| Search-path settings | Session path/schema positions, and only `search_path` entries from relevant role/database settings or routine configuration. Other configuration gets presence flags only, not values. Do not read arbitrary GUCs or unrelated settings. |

Raw catalog names/OIDs needed for local joins stay in process memory. Archive
name matches or equal object counts are not exact live-definition matches.
Missing/ambiguous mappings stay explicitly unbound. Do not relax a filter to
obtain a desired match.

## 4. Limits and stop conditions

- Five-second connection timeout; five-second statement timeout; one-second
  lock timeout; thirty-second overall native query-process deadline, with
  bounded termination and disconnect. No automatic retry.
- Read at most 10,000 matched target objects, 50,000 direct dependency edges,
  256 candidate overloads per public spelling, 64 relevant schemas and 256
  relevant roles. Read one extra sentinel row where needed to detect overflow;
  never silently truncate or widen these limits.
- Bound subprocess output to 1 MiB and the returned sanitized JSON to 32 KiB.
  Unknown result shape, excess output or a limit breach stops the review.
- Version, identity, read-only mode, tool/config/file binding, permission and
  timeout failures stop the observation. No privilege escalation or superuser
  fallback. Insufficient existing permissions are reported as a blocker.
- A metadata query still acquires ordinary catalog read locks and creates
  connection/session activity. Server logs/statistics, caches and filesystem
  access times may update. Read-only transactions are **not** a general sandbox
  against side effects of arbitrary functions; the strict reviewed-query and
  qualified-built-in allowlists remain necessary.

## 5. Explicit exclusions

No application table records or account counts; no connection to a test/new
database; no temporary tables, files or exports; no database creation, restore,
backup, schema migration, DDL/DML, privilege changes, `SET ROLE`, advisory locks,
explicit `LOCK`, `COPY`, client metacommands or `EXPLAIN`/`ANALYZE`.

No `pg_get_expr`, `pg_get_functiondef`, `pg_get_indexdef` or other expression
deparsers; no selected source/default/condition values from `prosrc`, `probin`,
`prosqlbody`, `proargdefaults`, `adbin`, `indexprs`, `indpred`, `conbin` or
`tgqual`. Presence flags are permitted. Deparsing a typed constant can invoke a
user-defined output routine, so read-only mode alone is insufficient.

No invocation of archived routines, extension functions, casts or operators for
testing. Only the implementation's explicitly reviewed `pg_catalog` metadata
helpers and built-in operations on known catalog types are allowed. Do not
read extension library/control/script bytes or treat availability/version
metadata as package provenance.

No files written by the helper on the Mac; no persistent application/schema,
role, service or configuration changes; no restart, source activation, Encode
operation or Pi action. Existing backup scope still excludes cluster role
definitions, application files and keys.

## 6. Returned evidence and configuration-management checklist

- Fixed status, reviewed helper/SQL-manifest checksums, approved target
  fingerprint comparisons, observed version/read-only flags and retained-file
  hash-match booleans. Checksums are not signatures.
- Public hardcoded candidate spellings and numeric public extension versions;
  counts/flags for overloads, namespace exposure, direct dependencies, type/
  operator/index classes and relevant ownership/privileges.
- Archive ordinals/line ranges and opaque per-run group ordinals for private
  mappings. No raw private names, OIDs, role identifiers, paths, definitions,
  literals, credentials, unknown digests or raw errors.
- Visible unmapped/ambiguous objects, missing permissions, absent direct edges,
  omitted samples, limits and unresolved cases. Pinned built-ins and indirect
  or type effects are not completely represented by `pg_depend`.
- Separate live observation from archive evidence. No inference that original
  application execution uses the diagnostic's hardened path, that PL/pgSQL
  runtime lookup is resolved, or that stored/default expressions were tested.
- Always preserve `semanticApproval: NOT_ESTABLISHED`,
  `restoreApproval: NOT_GRANTED` and `acceptedRecovery: NOT_VERIFIED`.

This scope can strengthen metadata evidence; it does not promise complete call
resolution, installed-code provenance, archive/live equivalence or full
executable-schema approval. Those gaps remain explicit before any separately
authorized isolated restore and recovery acceptance.

## 7. Prepared implementation and remaining execution gates

The maintained preparation is split into local archive mapping, the exact public
SQL template, private-result summarization, a one-session native driver and a
bounded subprocess runner. `render-mac-hub-scoped-catalog.cjs` publishes both the
SQL manifest and source-module checksums in a self-contained review page.

Preparation defaults to `PREPARATION_ONLY_NOT_ARMED`. Without separate explicit
execution approval it refuses before reading connection configuration or opening
a database connection. A directory name is not an approved configuration file:
no `.env` filename is guessed or appended. Exact config-file and loopback-address
bindings remain prerequisites for a subsequently approved handoff.

Preparation tests use synthetic catalog rows, mocked filesystem/client access
and in-memory process streams. Separately, the Linux sandbox now executes the
exact SQL on a disposable PostgreSQL 15.18 cluster and tests real owned
subprocess cancellation. Neither is execution on the installed Mac server;
no mock, Linux fixture or workspace process result may be labeled a witnessed
Mac catalog run.

Reproduce the isolated qualification from the workspace, never on the Mac:

1. `pnpm prepare:catalog-fixture` builds the official checksum-verified 15.18
   source under the ignored generated-artifacts directory, without installing
   system tools, replacing PATH entries or starting a database.
2. `pnpm test:catalog-baseline` requires those exact binaries. Its Linux-only
   integration suite creates a temporary owned cluster with TCP disabled and
   a private Unix socket. It never reads an application connection URL or
   contacts an existing cluster. The cluster is stopped and removed afterward.
3. Keep SQL fixture evidence distinct from target qualification: cases cover
   routine/trigger binding, private-output sanitization, missing targets,
   denied catalog permissions, read-only write refusal and actual overload,
   schema and role sentinels. They do not execute retained archive SQL.
4. Real subprocess tests use Node stand-ins, not psql: identity refusal, stalled
   clients, ignored SIGTERM, held descendant pipes, lost/premature close events,
   oversized stdout/stderr and null-result refusal. They verify disappearance
   of each owned test group; they do not independently witness the Mac OS.

The reviewed wire format uses a final built-in JSONB cast for single-line JSON,
numeric casts for returned metadata OIDs and quoted JSON-record field names.
The native driver requires its isolation parent to be absent, rather than using
`/dev/null` as a passfile and accepting libpq warnings. Unknown stderr is still
a failure; no warning blanket-ignore, credential-file fallback or second
connection was introduced.

Preparation uses a side-effect-free literal target parser, not the legacy
preflight entrypoint. Library imports must produce no output, configuration
read or subprocess work; a CLI's fallback stdin entry condition can otherwise
run before the new helper's approval gate. Import-purity checks are part of
the preparation test suite.

## 8. Separately approved filename-only location inspection

When the operator does not know the exact configuration-file path, preparation
of `scripts/offline/mac-hub-filename-inspection.py` is a separate step, not
catalog-session approval. Its delivered command stays disabled. Do not execute
it until a new filename-inspection approval and existing Python 3.8+ interpreter
availability are confirmed. No interpreter installation, developer-tool prompt,
or provisioning is authorized.

1. Use only the previously supplied `$HOME/GuardianPosseHub` location. This is
   not a claim that it is the active runtime or contains a configuration file.
2. Enumerate at most 64 immediate entries using an opened directory descriptor.
   Return only names and file types to the operator's local terminal.
3. Stop for a missing/non-directory/symlink location, denied access, changed
   directory binding or a 65th entry. Never search another location or return
   a partial listing on failure. Child symlinks are labeled, not followed;
   child directories are not entered.
4. Open no regular files, read no settings or environment-file contents,
   connect to no database, and write or change nothing on the Mac. Ordinary
   directory access times may update.
5. Keep the complete filename listing local. Return only the operator-selected
   existing configuration-file path relative to home, or a fixed STOP reason.
   No filename is selected automatically or inferred from a folder name.

The source and delivered disabled stdin command have synthetic workspace
tests, not witnessed Mac execution qualification. This inspection does not arm
the catalog helper or grant restore, activation, service or Pi authority.
