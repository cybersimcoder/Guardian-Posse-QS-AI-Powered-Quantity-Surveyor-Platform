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
  The installer expects PostgreSQL; actual engine, instance and versions are
  still unverified.
- World-writable code directories and wildcard listeners require access-policy
  review. Parent-directory permissions, ACLs and firewall effectiveness have not
  been established.

## Gate 1 — read-only local database preflight (approved scope; native check pending)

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

Create and verify a consistent database backup and rehearse restore into a
separate, explicitly approved database. Never overwrite the live database or
restore unrelated cluster-wide roles without separate approval. Record only
sanitized recovery evidence; retain sensitive backup bytes locally under the
approved custody controls.

A database-only snapshot taken while the Hub is active is not proof of a
consistent combined database/filesystem recovery point.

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

Only Gate 1 has operator approval. Its native result is still pending.
Gates 2–5 remain unapproved and unexecuted.
The overall installation remains **NOT_READY** / `productionReady: false`.