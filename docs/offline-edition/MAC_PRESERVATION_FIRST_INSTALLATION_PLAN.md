# Existing-Mac preservation-first installation and rollback plan

**Issued:** 2026-11-06. **Disposition:** PLAN_PREPARED — INSTALLATION_NOT_AUTHORIZED.

This is a site-specific supplement to the
[Guardian Posse Operations Manual](GUARDIAN_POSSE_OPERATIONS_MANUAL.md), not a
replacement installer or a competing operator procedure. It is included in the
assembled manual's existing-Mac appendix. The current permission is preparation
of this plan only. No Mac installation, launch, stop, restart, configuration read,
database access, backup, restore, permission change, cutover or cleanup follows
from this document. There are deliberately no executable commands here.

## GPJacob existing-Mac upgrade preparation

The current selected target is the existing Mac Hub. GPJacob Hub + Desktop is
the intended main installed product, using the existing full-Hub installation
engine and the unified Jacob/Jill frontend. This preparation profile is shared
with the online installation guide; it does not grant native execution authority.

{{GPJACOB_EXISTING_MAC_PROFILE}}

The historical observations and receipt pins below remain unchanged. They
describe their original source and target, not acceptance of a new GPJacob build.

## 1. Objective and protected baseline

The proposed work is an **existing-Hub migration**, not a fresh installation.
An empty proposed destination on a working Mac does not make it a fresh Mac.
Move from the verified compilation candidate toward a separately accepted native
installation without overwriting the working checkout or disturbing unrelated
products. All eleven web modules retain their capability acceptance scope;
the GPJacob delivery profile builds one unified frontend, not eleven customer apps.
The historical twelve-frontend/fifteen-target receipt below is preserved, not
rewritten after the BFS Guide's deletion. Compilation is not application acceptance.

Preserve the working checkout, every occupied listener and supervisor,
PostgreSQL and application records, local models, Nucleus identities/codebooks,
Keychain material, retained build receipts and stages, previous reviews, and
Sovereign Pi 1 / pentesting Pi 2 identities. No new standalone Pi service,
device enrollment, global toolchain relink or customer-data transfer is proposed.

Treat 8080 as occupied by the existing nginx gateway. Do not start a new API
there, stop nginx to clear it, or silently change its upstream. No listener was
observed on 18080 during the earlier observation; that is not a port reservation,
an approved port selection or proof of present availability.

## 2. Evidence already available — retain, do not repeat broadly

These are operator-returned observations from the same Mac, not direct Agent
access to the Mac and not a fresh certification of current state.

| Evidence | Recorded result and limitation |
|---|---|
| Candidate source | `ccbab141b6e1101fefea2924ebe296e42d53d053`; not a claim about today's live branch tip |
| Completed stage | `$HOME/GuardianPosseHub-isolated-build.v8Lsk5`; preserve in place, never install into it or rebuild/resume it |
| Native compilation | 32 passing steps, fifteen targets including twelve frontends, 1,161 inventoried output files |
| Source/output completeness | 10,211 regular inventoried source files plus one approved alias; fifteen output roots and 1,219 entries; no unlisted compiled files reported within those roots |
| Completeness exclusions | Dependencies, extra source files, original checkout, release signatures, process termination and native application acceptance are outside that verification |
| Conventional working checkout | Reported commit `66c163fe0898bf34fc20f5e7a13d394c2d1ff248`; DIFFERENT_PRESERVE, not loaded-runtime identity |
| Working-folder metadata | Hub, artifact parent and API folder passed the metadata policy; ten product folders were owner-matching real directories with group/other write bits; conventional Grid folder was missing |
| Port 8080 | Two operator-owned listener records, each with one allowlisted nginx text-mapping filename; listener PID/owner set unchanged at recheck |
| Listener limitations | Supporting filename classification only; no binary attestation, supervisor identity, upstream identity or loaded-source identity |
| Prior host observations | Node 26.10.0, approximately 1,625 GiB available and FileVault on; not qualification of every installed runtime's Node/pnpm pair |

All four candidate metadata hashes matched the earlier bound preflight:

| Bound metadata | SHA-256 |
|---|---|
| Build receipt | `a58a7ae59100f8903fd6ca1247e044149bd5a66f636b93acfd234701fed35075` |
| Original source inventory | `d1f59154d4fe7a6d3e2d6fb151aab0a6fd4d4e98cb598ad6acdbd494080352bd` |
| Postbuild source inventory | `1c8f9410138f9e1e0c5e6eb9a8f52f4e40d072fd9ae542b9ea41583076112c41` |
| Compiled-artifact inventory | `b4b8ad32905b4b1916302edb7212a09c6719da8ed724cd2375184666b5c15945` |

These hashes bind metadata; they are not publisher signatures or retroactive
proof of build-time custody. A later diagnostic limitation does not invalidate
the retained successful checks. Revisit only evidence affected by a real change,
a scoped inconsistency or the eventual delivery-byte verification contract.

## 3. Numbered operator SOP — future steps, each separately gated

### Step 1 — Approve a site card and bounded evidence collection

**Current status: BLOCKED pending separate authorization and exact scope.**
Name the operator, independent acceptance reviewer, Mac asset, maintenance
window, rollback owner and protected evidence location. Record actual old runtime
roots, service registrations and selected ports locally; do not infer them from
the conventional checkout or Terminal directory.

Authorize only the missing identity observations needed to bind nginx to its
actual upstream and that upstream to its current runtime and supervisor.
Process arguments, environments and configuration may contain credentials;
do not upload them or use broad dumps. Any necessary local configuration-body
read needs its own narrowly scoped approval and sanitized result contract.
Do not repeat the completed build audit to resolve a gateway identity gap.

**Exit evidence:** locally retained service/port/runtime associations, their
verification basis and remaining uncertainties. An unresolved association blocks
any stop, proxy retargeting or runtime adoption.

### Step 2 — Accept recovery before any installation-side mutation

**Current status: BLOCKED; no current recovery acceptance is established here.**
Identify the exact active database and all file-state stores, including external
document/model/codebook custody and supported migration exclusions. A missing
conventional recovery folder is not proof that backups are absent.

Under separate backup/restore authority, select protected non-synced local
storage, review the complete executable schema and recovery tooling, and obtain
a consistent recoverable database/file-state checkpoint. Witness restoration to
an explicitly approved disposable recovery target, never over the live store.
Schema/archive inspection alone is not an accepted restore.

Keep credentials, archives, account data and private keys Mac-local. Preserve
existing Keychain identity rather than exporting or rotating it for convenience.
Plan the final quiesced checkpoint and reconciliation of writes made after an
earlier rehearsal. Do not claim a rehearsal covers later production changes.

**Exit evidence:** exact target binding, checkpoint identity, restore witness,
compatible file/database state, reviewed schema, retained recovery procedure,
rollback operator and an agreed maximum outage/recovery window.

### Step 3 — Approve delivery method, exact bytes and installation target

**Current status: BLOCKED; a verified build is not an admitted installer.**
Record a new, unoccupied runtime/release destination locally without inventing
its path here. Preserve the completed stage unchanged. Do not point the normal
installer at it or assume that a compiled tree satisfies the installer's clean
source/production-baseline contract.

Review the maintained existing-Hub migration path in the Operations Manual and
FULL_HUB_INSTALL engineering reference against this exact candidate. Determine
whether it can deliver the retained outputs without rebuilding or mutating the
stage; any missing packaging/install support needs separate implementation and
review, not an improvised copy/start sequence. Changed source, installer or
package bytes form a different candidate and need their own qualification.

Record applicable independent release/payload signatures, Apple Silicon
architecture and Mac signing/notarization evidence or explicit gaps. Missing
evidence cannot become production acceptance. Any unsigned evaluation would
need separately stated authority and cannot silently waive a production gate.
Carry the applicable current legal/privacy disclosures with eventual media;
do not retrofit newer disclosures or helpers into immutable old receipts.

Retain the prior qualified scoped Node/pnpm evidence. Separately identify the
actual installed-service pair and proposed runtime pair; neither Node 26 being
present nor a passed compiler step establishes launchd toolchain identity.
Do not provision, upgrade or globally relink tools under this planning authority.

**Exit evidence:** approved exact delivery bytes and lifecycle entry points,
destination absence/ownership review, signature disposition, runtime toolchain
contract, dependency delivery policy, schema-change inventory and legal scope.

### Step 4 — Resolve permissions, custody and the complete port map

**Current status: BLOCKED pending a reviewed disposition.**
Do not chmod/chown the ten working product folders merely to pass a diagnostic.
Review effective access, custody expectations and preservation implications
before proposing a narrowly scoped repair, if any. The missing conventional
Grid directory is not permission to copy over the working installation.

Bind API, all eleven active frontends, models, local agent and required SpiderClaw
listeners to an explicit port/service map. Preserve nginx's occupied 8080 and
existing configured ports. A proposed parallel candidate needs separate
authority plus proven separation of writers, jobs, ports and state; an unused
directory or clean environment is not containment. Verify launch and health
probes use the same literal configuration. Do not assume 18080 is selected.

**Exit evidence:** approved permission disposition, owner-bound old/new custody,
complete port map, no duplicate writers, and separately reviewed proposed nginx
upstream change only if the migration actually requires one.

### Step 5 — Approve one concrete change and rollback transaction

**Current status: NOT_AUTHORIZED.**
Before executing anything, present the exact source/release identity, old/new
roots, target database, file-state inventory, scoped supervisor actions, proposed
gateway change, migration/schema operations, expected downtime, acceptance
criteria and rollback triggers. Obtain explicit approval for those actions and
native macOS dialogs; plan preparation is not that approval.

Use the maintained existing-Hub installation/lifecycle path only after confirming
it is applicable. Do not invent a fresh-install command, bypass migration
refusals, erase readiness markers or treat a confirmation flag as a backup.
Any mismatch requires a revised plan, not a broader command.

### Step 6 — Perform the approved maintenance transaction

**Current status: NOT_AUTHORIZED; no executable commands issued here.**
After approval, freeze affected application writes, verify quiescence and retain
the final accepted recovery checkpoint. Stop only the identified old Hub jobs
through their reviewed scoped lifecycle procedure. Do not kill nginx or shared
PostgreSQL/Ollama to clear ports; do not uninstall the old runtime.

Apply only the approved delivery, file-state and database/schema operations.
Activate one intended writer/supervisor set with the exact selected toolchain.
Change a gateway upstream only if it is explicitly in scope and recoverable.
Recheck port ownership at the action boundary; earlier snapshots are not leases.
On partial failure, retain evidence and follow the approved rollback branch
below. Do not assume the installer has automatically reversed prior mutations.

### Step 7 — Witness native acceptance before routine operation

**Current status: NOT_STARTED; requires separate runtime/test authority.**
Verify the actual loaded release, direct and gateway routing, owner/account
continuity, records and document custody. Use isolated synthetic acceptance
records under approved test identities; never reset or overwrite real CRM or
recruiting history to prove save/reload.

Exercise each required frontend's applicable workflow, authentication/denial
paths and retained data. The deleted BFS guide is not delivered or required;
do not restore it from a historical source pin. Confirm models and offline/replay behavior,
native Nucleus encode/decode with exact-byte recovery and retained PCM/governance
evidence, integrated SpiderClaw supervision/degraded behavior, desktop-agent
custody, and the applicable governance adapters and reviewed compliance mappings.
Labels, health responses or menu presence do not establish these workflows.

Qualify the GP_RTOS hosted harness separately from any required native RTOS
service/action adapter; a passing harness cannot close a missing native-service
gate. Keep existing Pi 1 and Pi 2 roles/credentials intact. Any Pi contact,
commands, active pentest or reboot needs separately scoped authorization;
absence of device evidence stays visible rather than fabricated.

Witness restart, sign-out/sign-in or reboot and recovery on the assigned target
only after permission for the resulting outage. Acceptance on this Mac does not
qualify a Mac mini independently.

**Exit evidence:** per-capability observed outcomes, startup/recovery results,
reviewer disposition, residual gaps and a truthful operational scope. Required
missing capabilities keep their scope BLOCKED; no blanket production-ready claim.

### Step 8 — Hand over without deleting the recovery baseline

**Current status: NOT_STARTED.**
After acceptance, update the Operations Manual site card and daily SOP handover
with actual URLs, versions, public identity references, support ownership,
retention rules and residual restrictions. Keep prior runtime and recovery
evidence for the approved retention period. Cleanup, old-runtime removal or
source promotion requires separate authority and is not an automatic final step.

## 4. Rollback branches and stop conditions

| Failure point | Required disposition |
|---|---|
| Before authorized mutation | STOP_AND_PRESERVE; leave services/state untouched; no restore or restart is needed just because a gate remains unknown |
| Candidate staged, old runtime unchanged | Preserve both; do not delete the stage or activate it to bypass a hold |
| New runtime started, no shared-state mutation | Stop only its verified scoped jobs; restore any approved changed registrations/proxy target; resume the verified old set only when compatibility and exclusive writer ownership are established |
| Schema, database or file-state changed | Code-directory reversal is insufficient; hold writes, preserve failed-state evidence, use the accepted compatible database/file recovery set, and reconcile post-checkpoint writes before old-runtime resumption |
| Source, service, gateway or recovery target ambiguous | Do not guess a target, kill ports, repeat installation, restore over live state or start competing writers; escalate with sanitized evidence |
| Outage/recovery window exceeded or restore fails | Keep the incident and data-preservation hold; invoke the named recovery owner rather than improvise a destructive reset |

Rollback triggers include failed identity/port checks, unexpected schema or
custody changes, lost records/accounts, incompatible state, failed required
workflows, missing terminal governance evidence and failure to recover within
the approved window. Preserve failure receipts and distinguish stopped,
interrupted, restored and independently verified states.

Rollback completion requires the intended old registration and gateway target,
exclusive writers, compatible database/file state, application readback and a
reviewer's acceptance. Merely seeing a process or HTTP health response is not
enough. A backup from one time plus file state from another is not presumed
consistent.

## 5. Configuration-management evidence checklist

| Required record | Current disposition |
|---|---|
| Candidate source, stage and four bound hashes | Operator-returned historical evidence above |
| Source/output checks and their exclusions | Retained; not repeated by this plan |
| Current API runtime, upstream and supervising jobs | NOT_VERIFIED |
| Final signed delivery bytes and supported installation method | NOT_ACCEPTED |
| Effective access and permission-change disposition | NOT_REVIEWED |
| Database/file custody, executable-schema review and witnessed recovery | NOT_ACCEPTED |
| New destination, exact port map and toolchain identities | NOT_APPROVED |
| Installation, migration, schema, stop/start and gateway change authority | NOT_GRANTED |
| Per-application, Nucleus/PCM, SpiderClaw, RTOS, desktop-agent and assigned-Pi results | NOT_ACCEPTED by compilation or listener metadata |
| Offline, restart, recovery, rollback and operator handover | NOT_ACCEPTED |

Retain sensitive evidence locally. Share only sanitized status, public identity
references and approved non-secret hashes; never credentials, environment bodies,
database archives, raw private SQL, private keys or session material.

## 6. Immediate disposition

**PLAN_PREPARED. INSTALLATION_NOT_AUTHORIZED. OVERALL_NOT_READY.**

The next decision is approval of a narrowly specified runtime/upstream/supervisor
evidence step and recovery scope, not permission to run an installer. Neither is
executed by preparing this plan. Existing working services and all retained
evidence remain preserved.
