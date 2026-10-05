# Mac Hub governance: next approval gates

This is an approval checklist, not an installation script or permission to run
the deferred actions. No active mission is authorized.

## Protected installation and current evidence

- Working installation: `$HOME/GuardianPosseHub`.
- Fresh source checkout: `$HOME/GuardianPosseHub-fresh`.
- Built candidate: `$HOME/GuardianPosseHub-governance-stage-pnpm10`.
- Operator-provided native evidence reports successful frozen installation,
  targeted compilation and a one-file staged CLI launcher repair.
- The candidate remains unsigned and not runtime-accepted.
- Native metadata binds the active Hub job to the working installation and shows
  its child listeners. The local-model listener runs outside that selected job
  tree; inactive dedicated registrations do not justify duplicate startup.
- The operator confirmed that the working database is local to this Mac.
  Native read-only metadata observed PostgreSQL 16.14 on loopback `::1:5432`,
  matching the configured database and authentication identity. Configuration
  bytes were unchanged; no application table data was read.
- The selected psql and pg_dump are 15.18. The metadata query succeeded, but
  pg_dump 15 cannot back up a PostgreSQL 16 server. Subsequent native discovery
  observed an existing pg_dump/pg_restore 16.14 pair under
  `/opt/homebrew/Cellar/postgresql@16/16.14_1/bin/`. Use that absolute-path pair
  for a separately approved rehearsal; no installation, global relinking or
  server upgrade is needed or authorized.
- The configured endpoint observation is not an attestation of the running
  Hub's database session or the cluster's independent identity.
- The operator reported `FileVault is On.` for the startup-volume status check.
  This does not establish encryption of every backup destination or PostgreSQL
  data volume; those locations require their own preflight before any export.
- World-writable code directories and wildcard listeners require access-policy
  review. Parent-directory permissions, ACLs and firewall effectiveness have not
  been established.

## Gate 1 — read-only local database preflight (native metadata observed)

Identify the configured Hub database instance and confirm local-only targeting.
Use existing Mac authentication locally, with bounded read-only version and
instance/database identity checks. Connection strings, passwords, configuration
contents and table data must not be printed or transferred to chat.

Stop if the instance cannot be identified uniquely, a remote/shared target is
discovered, credentials need provisioning, or permissions are insufficient.
Do not select the first local cluster or silently assume a default database.

This gate authorizes no backups, restores, database/role creation, schema
changes, configuration writes, permission changes, state copying, signing,
application execution, package installation or service changes.

## Gate 2 — separately approved database recovery rehearsal

Choose a client version compatible with the verified server. Define protected
backup storage, confidentiality controls, retention, the exact database scope
and a new isolated restore destination before exporting any data.

Prefer an existing PostgreSQL 16 pg_dump/pg_restore pair for a version-16 restore
rehearsal. A newer dump tool's ability to read version 16 does not guarantee its
output restores into an older-major server. Do not upgrade or relink the working
server/client installation merely to resolve backup-client selection.

Create and verify a consistent database backup and rehearse restore into a
separate, explicitly approved database. Never overwrite the live database or
restore unrelated cluster-wide roles without separate approval. Record only
sanitized recovery evidence; retain sensitive backup bytes locally under the
approved custody controls.

A database-only snapshot taken while the Hub is active is not proof of a
consistent combined database/filesystem recovery point.

### Conditionally approved rehearsal scope

The operator approved this scope after being informed of actual-data export,
new files/database creation, shared-cluster metadata changes, CPU/disk impact,
logical-only restore separation and mandatory safety stops. Approval does not
waive the preconditions below. The first native invocation is preflight-only.

- Source: only the configured local database verified by the read-only preflight.
- Clients: the observed absolute-path PostgreSQL 16.14 dump/restore pair.
- Backup: a new private timestamped directory under
  `$HOME/GuardianPosseHub-recovery`; retain bytes locally until separately
  approved removal. Reject unsafe or occupied destinations; never overwrite.
- Restore: a newly created, uniquely named `gp_hub_recovery_<timestamp>` database;
  this is logical database separation, not OS/network isolation.
- Before export, verify actual storage protection, destination ownership/access,
  available space and exact source identity. Missing evidence stops execution.
- Review the archive before restore. Unsupported or potentially external-effect
  objects require a stop and further isolation review, not blind execution.
- No existing database-content changes, role changes, application execution,
  state/key copying, service changes or cutover. Creating the recovery database
  does change shared cluster metadata and consumes resources.
- Backup and restore can consume CPU/disk and temporarily affect performance.

### Native preflight stop — recovery remains blocked

The operator returned `RESTORE_PREREQUISITES_REQUIRE_REVIEW`:

- Database-creation privilege, unused proposed restore name, database-size
  recognition and control-identifier recognition passed.
- Extension approval and absence of custom functions did not pass.
  The follow-up native catalog inventory identified exactly `pg_trgm` and
  `plpgsql`, with no unrecognized extension identifiers.
  It found three non-extension-member custom routines, all PL/pgSQL.
  Routine definitions, owners, defaults and execution context remain unreviewed.
  This is not evidence of corruption or malicious objects; do not remove
  objects or widen the allowlist merely to produce a pass.
- No event triggers, foreign servers/tables, subscriptions or publications were
  reported by the catalog checks.
- The operator initially could not confirm off-Mac sync/backup exclusion,
  then reported no backup or sync services configured on the Mac.
  Local custody is operator-declared, not machine-wide verified; do not
  silently treat this as detection or enforcement of upload exclusion.
- Execution stopped before storage-volume mapping, directory access/ACL and
  free-space checks. Those conditions remain unobserved, not passed.
- No backup, restore or recovery-file/database creation ran.

The follow-up catalog inventory matched the configured identity, used a
read-only transaction and verified unchanged configuration bytes. It did not
select routine names, bodies, defaults or owners and did not run storage checks.
It binds only the configured endpoint, not the live Hub session.

Repository inspection found multiple possible routine families; the count and
language alone cannot identify the installed routines. Do not substitute current
repository SQL for the older installation's actual definitions.

The operator separately approved a native local-only routine definition
comparison. Definitions can contain sensitive literals; keep them in local
process memory and return only sanitized comparison/metadata results, never
SQL bodies, default expressions, credentials or application table data.
Comparison is not permission to execute the routines or restore an archive.
The comparison has not yet run on the Mac. Current repository reference hashes
do not establish the older installed release identity or trigger bindings.

## Gate 3 — separately approved state/key continuity and access plan

Identify configured external state paths and every relevant writer before
planning a coordinated recovery point. Any required pause affects the running
Hub and its applications and needs explicit approval and a bounded resume plan.
The independently running local-model service is not implicitly part of that
pause.

Preserve existing accounts, independent enrollment keys, Keychain correspondence,
codebooks, queues, journals and immutable receipts. Do not regenerate identities,
rewrite signed historical paths, replay pending work, or equate checksums with
signature verification.

State copying, credential reuse/path rebinding and permission hardening each
require defined scope. Do not apply recursive chmod or repair the working tree
as a side effect of preparing the candidate.

## Gate 4 — separately approved isolated native runtime acceptance

Before candidate execution:

- Independently verify delivery bytes and declare the evaluation/signing scope.
- Use only the approved isolated restored database and approved separate state.
- Establish tested controls preventing real email, billing, relay dispatch,
  Pi commands, queued-work replay and other external effects. A clone or a
  label saying "sandbox" is not proof of isolation.
- Verify unused, isolated ports and service identities. Do not reuse occupied
  Hub listeners, activate legacy duplicate jobs or assume a standard port.
- Define readiness checks, deadlines, terminal outcomes and cleanup ownership.

Check local identity, accounts, receipt continuity, Nucleus, required SpiderClaw,
local models, offline operation and governance adapter coverage separately.
Configured or listening components are not automatically healthy or governed.

No automatic acceptance is possible where isolation, signing requirements or
component evidence remain missing.

## Gate 5 — separately approved installation and cutover

Require accepted recovery evidence, complete applicable runtime checks,
release-signing/verification requirements, explicit service ownership and a
rollback plan before any production cutover.

Keep the old installation and recovery material intact until the operator
accepts the new installation. Validate supervised restart and reboot on the
target, and distinguish application availability from effective enforcement.

## Current decision

Gate 1 and the conditional Gate 2 rehearsal have operator approval.
The read-only database metadata check passed;
an existing matching-major backup/restore pair has been observed.
Confidential storage and the exact isolated restore destination still need
preflight before the approved conditional database export may execute.
Gate 2 is blocked by unreviewed extensions/custom functions and pending
storage checks. Local custody is operator-declared (no configured sync/backup
services reported), not independently enforced or machine-wide verified.
Gate 2 has not executed any export or restore. Gates 3–5 remain unapproved
and unexecuted.
The overall installation remains **NOT_READY** / `productionReady: false`.