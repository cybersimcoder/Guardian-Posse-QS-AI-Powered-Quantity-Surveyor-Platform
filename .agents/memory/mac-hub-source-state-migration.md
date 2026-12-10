---
name: Mac Hub source and state migration
description: Upgrade source identity separately from preserved local operational custody.
---

Use `$HOME/LATEST` as the single Mac test checkout and the folder for test
commands. This is separate from the working Hub and its fresh-install path.

**Why:** The operator said the many existing test builds cause confusion
about where to run commands and explicitly chose `LATEST`.

**How to apply:** Direct new Mac test commands to `LATEST` once the reviewed
source is available. Verify the exact revision there before running a build.
Do not rename, overwrite, or delete other checkouts or the working Hub.

Mac field command blocks must include fresh-source staging before verification,
and resolve every Node entry script from the verified fresh checkout. A
`--source` argument does not change how Node resolves a relative entry script.

**Why:** Instructions that assumed staging had already occurred were run from
the older working Hub; Node failed before it could parse the fresh-source
argument. Repairing that by copying individual scripts would mix source versions.

**How to apply:** Use exclusive destination creation, an immutable source pin,
and a verified working directory or absolute entry-script paths. Stop on an
occupied destination. Never patch the protected live Hub to satisfy these checks.

Keep field command shell options inside a separate Bash process, with its
nonzero result handled by an outer conditional rather than exiting interactive zsh.

**Why:** A Mac terminal session-save hook reported an unset-variable failure
after an occupied-destination stop. The separately handled Bash block completed
source verification without repeating that shell-session failure.

**How to apply:** Do not set `-e` or `-u` globally in the operator's interactive
shell. Preserve shell configuration and handle expected safety stops explicitly.

Mac Hub updates must preserve “all of our products working like they do now,”
not just demonstrate the core command-center build.

The operator wants a fresh Mac installation from the current reviewed baseline,
not continued repair of an increasingly stale installed Hub.

The intended operator flow is cloning the canonical QS repository's runnable,
reviewed `master` into a new Home
folder, then using the normal install/start entry points, not requiring a second
Mac-specific command.

**Why:** The operator explicitly clarified that they have only used the normal
installer and want the full Mac Hub through that same entry point.

**How to apply:** Make fresh-Mac defaults explicit while retaining existing repair
and configured-install behavior. A staged review branch is not the runnable default
branch or authorization to merge it. Do not infer freshness from missing telemetry.

**Why:** The operator explicitly raised the gap between the working installation
and the accumulated repository improvements and requested a fresh installation.

**How to apply:** Reconcile the live production source before staging into an
unoccupied approved destination. Keep source preparation, native qualification,
state migration and service cutover separate; preserve the existing installation
as the recovery path until target-specific acceptance.

**Why:** The operator explicitly requested the latest local source with
continuity of the existing product set, rather than a replacement that loses
working applications or their data.

**How to apply:** Inventory the actual working products and check their routes,
authentication, records, integrations and entitlement behavior before cutover.
Keep cloud-connected behavior unless an offline conversion is separately
requested. A full repository copy or core build is not all-product acceptance.

Use `$HOME/GuardianPosseHub-fresh` as the approved fresh Mac Hub checkout location,
unless the operator explicitly changes that project destination.

The operator separately approved `$HOME/GuardianPosseHub-codec-buildfix-review`
for corrected codec-review source staging followed by an isolated build retry.
This is not a new live installation destination.

**Why:** The immutable original codec review and failed build stage must remain
intact while qualifying the corrected builder toward Nucleus compression and
PCM governance routing.

**How to apply:** Stage exclusively in the approved new folder, stop on any
occupied path, and build only after source verification and the source-only
plan pass. Keep the existing private toolchain, frozen dependencies and disabled
hooks. Approval does not permit activation, state migration, service restarts
or changes to the original review and working Hub.

For the codec-specific controlled update review, the operator separately
approved `$HOME/GuardianPosseHub-codec-review`. This does not replace the default
fresh Hub checkout or authorize using the review source as a live runtime.

**Why:** A separate review folder was selected to preserve both existing Hub
checkouts while staging the codec and matching API candidate.
The operator reported successful separate-folder staging. Keep this separation
for codec review rather than treating either existing checkout as disposable;
successful source transfer still does not authorize runtime activation.

**How to apply:** Create the review folder exclusively and stop if any directory,
file or link already occupies it. Keep source staging and its source-only plan
separate from dependency installation, builds, recovery, state copying and
service cutover. Do not overwrite or reset an existing checkout automatically.

The operator identified the original clone as
`$HOME/Downloads/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform/`.
It predates the later `GuardianPosseHub` folder and may hold historical source
not found in either newer checkout.

**Why:** Launchd could not reliably run from Downloads, so the project was moved.
An old clone can inform source reconciliation without becoming a runtime target.

**How to apply:** Treat the Downloads tree as read-only historical material.
Do not start services from it, copy its state into the Hub, or infer that its
files or history are authoritative without exact-source comparison.

A workspace asset link is not evidence that an evaluation bundle was
downloaded onto the physical Mac, even when the asset is present in Replit.

Grid-only availability repairs must preserve the installed API connection and
identity policy, not infer them from default ports or the current cloud build.
An absent native build marker is a reason to inspect retained configuration or
stop, not to reinstall or restart the shared Hub.
Older minified Vite bundles can also omit searchable environment dictionaries.
Missing compiled `VITE_*` fields do not establish missing Clerk keys or missing
runtime configuration, and a repair must not require newer metadata formats.
First establish the listening process's working directory and whether it serves
development sources or built assets. An operator-supplied checkout path alone
does not establish the active runtime or its output layout.

A launchd plist's working directory is supervisor configuration, not evidence
that the API listener executes from that checkout. Terminal working directory
also has no bearing on which process answers a localhost HTTP probe.

Conventional Hub folder names are not an exhaustive runtime inventory. If a
listener does not match those folders, inspect its actual working directory
before choosing an update target. A Git root found there must also belong to
the application: nginx can report the Homebrew repository, not Hub source.

**Why:** Native observations found API, frontend and codec listeners sharing a
separately staged installation candidate while older conventional Hub checkouts
still existed. The nginx listener independently reported Homebrew's Git identity.

**How to apply:** Preserve every retained checkout, bind the update to the
observed application source, and keep gateway ownership separate. An unmatched
folder label is a diagnostic limitation, not evidence of a broken runtime.

**Why:** A Mac reported healthy dashboard/API responses and a configured older
Hub supervisor while the operator reported starting the API from fresh source.
Those observations cannot establish one active source identity without listener
and parent-process inspection.

**How to apply:** Preserve responding services, inspect listener working
directories and bounded parent chains without printing arguments or secrets,
and account for an nginx gateway before selecting a startup or repair target.

**Why:** The operator's working Hub can coexist with an older, blank Grid UI
whose build marker does not record its connection settings. A supplied source
folder can also lack the assumed compiled-output directory; do not create that
directory as a substitute for identifying the listener. Older compiled UI
artifacts also lacked the searched environment dictionaries despite retaining
a separately configured API connection.

**How to apply:** Bind source edits to observed file hashes, keep source/UI
backups, stage a replacement before switching it in, and keep physical-host
acceptance separate from a successful workspace build or checksum check.
Where older metadata is unavailable, combine explicitly selected client identity
mode with observed non-secret configuration and a bounded read-only local API
contract check. Never infer device authority from UI availability or API health.

**Why:** Repeated Mac checks can silently execute an older local source copy
when a newer workspace bundle has not actually reached the host. Assuming a
Downloads path can send the operator through the same failing test again.

**How to apply:** Verify the exact script or revision on the Mac before
interpreting a retest. When transfer is unconfirmed, use read-only diagnostics
against the source already present on the host rather than prescribing a
workspace-only archive path as though it were a Mac path.

**Why:** The operator approved a separate user-owned sibling directory rather
than reusing a state-bearing destination, Downloads, or the protected macOS
filesystem root.

**How to apply:** Keep the older runtime intact. An existing destination is a
collision to investigate, not permission to delete, overwrite, or merge it.
Folder approval alone does not authorize service cutover or attest recovery.
An independently selected source-only review directory is not a replacement
installation destination; keep the approved Hub destination unchanged unless
the operator explicitly authorizes that separate change.

**Why:** The operator confirmed that a uniquely allocated source-review folder
allowed pinned source preparation without reusing an occupied fresh-Hub
destination. Successful source staging does not approve that folder for runtime
activation or establish the installed Hub's identity.

The original state-bearing `$HOME/GuardianPosseHub` remains protected; this
path is not a permanent assertion of which installation is currently running.
The operator temporarily moved it under `$HOME/Builds`, where native process
observations found it while the loaded launchd configuration still named the
Home location. The operator then returned it to the Home location; native
directory checks confirmed the Builds location no longer existed.
Revalidate running processes and absolute-path references after any move;
restoring the configured directory alone does not prove API recovery or
authorize a restart or migration. A separate fresh checkout under Builds is
not the verified pinned source candidate.

**Why:** The working installation holds operational continuity that the staged
build does not establish or replace.

**How to apply:** Revalidate the native location for any migration rather than
inferring service binding from the folder name. Do not overwrite it, copy
credentials/state, normalize its permissions, run database operations or change
its services without separate scoped approval.

The operator reports moving multiple Hub-named folders under Builds and prefers
installation-baseline repair with the existing database preserved, followed by
a fresh backup after validation, rather than treating database restoration as
the default response to an API outage.

**Why:** Mixed source/build paths are a plausible startup failure mechanism;
the reported folder moves do not prove two active runtimes or database damage.

**How to apply:** Prioritize a read-only comparison of runtime roots, loaded
service paths, gateway upstreams, build identities and toolchains. Preserve the
pre-repair backup and dirty field fixes. A later fresh backup supplements that
backup; it does not establish restore acceptance. This diagnostic priority
does not authorize installation, schema writes, startup, or account changes.

The operator confirmed that the working Hub's database is local to the Mac,
not the Replit workspace database. Native preflight observed the configured
PostgreSQL endpoint; live Hub-session binding and cluster attestation remain
separate evidence.

**Why:** Querying the cloud project's database cannot establish recovery or
identity for the separate working installation.

**How to apply:** Plan native, explicitly approved database preflight and
recovery against the uniquely identified local Hub instance. Never point a
candidate at the live database or infer that "local" authorizes backup, restore
or schema changes.

Native installation baselining demonstrated separate registered Hub, API,
desktop-agent and Ollama user agents. Do not infer API availability from the
Hub supervisor's presence, or infer two active Hub builds from retained folders.

**Why:** Independent launch-agent definitions can use different Node symlink
paths while the Hub supervisor remains bound to the intended installation.
Different symlink names alone do not establish different Node binaries.
Subsequent native metadata distinguished a Hermes-managed Node from Homebrew
Node by resolved file identity, and showed the standalone API agent referencing
the separate `.guardian-posse` deployment layout rather than the Hub checkout.

**How to apply:** Inspect the failed component's loaded definition, candidate
script arguments and resolved executable identity before proposing cutover.
Distinguish loader modules from application entrypoints. A missing root-level
start.sh says nothing about the actual scripts/offline startup paths.
Do not substitute a launcher because its name says "full Hub": native readback
selected scripts/offline/start.sh. Defects in an alternative launcher do not
establish the loaded service's failure. Revalidate that selection before repair.
Treat legacy deployment references separately; do not copy built artifacts
between layouts or repoint an agent before reviewing service ownership and its
actual failure.

Existing working-Hub accounts are expected. The operator clarified that their
historical sign-in used Clerk/SSO, not the offline/platform email-password flow.
Do not treat an empty `platform_users` table or setup-status response as evidence
that those SSO accounts were lost, or as permission to initialize replacements.

**Why:** The operator first described existing Hub accounts as local, then
identified the actual sign-in flow as Clerk/SSO. Local-platform counts measure
a separate identity system. Creating a platform super-admin could replace the
intended authority rather than restore it.

**How to apply:** Preserve the existing SSO identity model unless an explicit
offline-identity enrollment or migration is authorized. Diagnose native Clerk
configuration and independently review native-action authorization; restoring
SSO is not permission to bypass a local-only execution gate. Do not copy cloud
keys to the Mac or join local/cloud identities by email. Configuration/database
matching does not establish historical SSO custody. Approval to inspect the
API-bound database does not authorize other databases, clusters or credential
inspection for a different purpose.

The selected Mac Hub login architecture is a separate local offline operator
alongside preserved historical SSO accounts, not SSO-to-platform migration.

**Why:** The operator explicitly selected the separate offline operator path
after confirming that their historical sign-in used Clerk/SSO.

**How to apply:** Keep the identity authorities separate and credentials
Mac-local. First local operator enrollment is gated by verified runtime and
accepted recovery; source cutover, restarts and telemetry execution require
their own scoped authorization. An unauthenticated interface observation cannot
substitute for loaded-artifact or recovery evidence.

Verify PostgreSQL backup and restore clients separately from a successful psql
metadata query. Prefer a same-major client pair for same-major recovery, selected
by absolute path rather than changing global links or upgrading the live server.

**Why:** The working Mac accepted metadata queries from a psql client older than
its server, while the accompanying pg_dump could not back up that newer server.
Newer dump output is also not guaranteed to restore into an older-major server.

**How to apply:** Check existing installed tool pairs first. Backup-client
discovery is read-only; installation, relinking, backup and restore need their
own scoped approval and independent recovery evidence.

Homebrew package-revision suffixes are not PostgreSQL server/client versions.
Resolve the existing bound SQL client's real installation, then qualify its
sibling dump/restore tools by executable metadata and their actual versions.

**Why:** Knowing the server version does not establish which Cellar packaging
revision is installed. Guessing a revision can stop a safe native check before
it reaches meaningful database or storage validation.

**How to apply:** Preserve strict version, ownership, path and database-binding
checks without inventing an installation path or silently installing, relinking
or substituting another toolchain.

Startup FileVault status is not blanket custody approval for a database export.
Verify the actual backup and PostgreSQL data volumes, private access and
operator-declared exclusions from cloud sync or automatic external backups.
Treat a same-cluster restore database as logical separation, not an OS sandbox.

**Why:** At-rest protection does not prevent an unlocked Mac from uploading
plaintext files, and PostgreSQL restore executes database-supplied objects.
Neither matching client versions nor an empty destination removes those risks.

**How to apply:** Keep initial recovery execution metadata-only until custody
preconditions are observed. Catalog risk screening is not archive review;
unsupported objects or uncertain external effects stop restoration.

State-preserving Hub database archives and their private schema-review material
must retain database ownership and grant metadata. Suppressing ownership or
privileges for an isolated restore is a separate, reviewed execution choice.
Cluster role definitions, application files and signing keys are separate
recovery scopes, not implied by a per-database archive.

**Why:** The operator requires the working identities and local state to survive
the Hub update. A data-only or permission-suppressed test restore cannot establish
that the original authorization configuration is recoverable.

**How to apply:** Preserve this metadata in the retained archive and full local
schema extraction, disclose omitted recovery scopes, and review owner/grant
effects before authorizing any restore. Never change the live roles or grants
to make a qualification test pass.

Split backup creation from executable archive approval and isolated restore.
A readable archive and extracted schema establish review material, not recovery.

**Why:** Archive contents do not exist before the first backup and PostgreSQL
restoration can execute database-supplied objects even in a new database.
Blind restoration would turn a recovery safeguard into an unreviewed execution.

**How to apply:** Retain private immutable backup/review files locally, bind
later review and restoration to their exact bytes, and keep recovery unaccepted
until an actual isolated restore is verified. Preserve partial files on failure.
Do not upload schema contents or treat checksums, listings, filesystem encryption
or operator-declared sync exclusions as signed recovery or enforcement evidence.

Treat schema-review diagnostic counts as analyzer-dependent observations, not
distinct executable dependencies, archive defects or proof of byte drift.

**Why:** A native review returned inflated expression/call-like totals while
all retained-file hashes still matched. Matching helpers and successful source
tests did not establish that the diagnostic's extraction boundaries were correct.

**How to apply:** Require bounded, non-overlapping expression extraction and
separate identity/type-modifier accounting; retain unknown semantics. Compare
independently verified archive bindings, not changing analyzer totals, for drift.

A diagnostic's `backupCreated: false` describes that invocation, not the absence
of earlier retained backups. Check existing source-bound receipts before
proposing another database export.

**Why:** Earlier successful native backup evidence can survive later source and
runtime requalification. Repeating an export unnecessarily creates additional
sensitive copies without establishing restore acceptance.

**How to apply:** Inventory receipt metadata privately, then verify retained
artifact bytes and freshness separately. A matching receipt alone does not prove
integrity, current sync exclusions or recoverability.
Equal file sizes or shared source fingerprints do not establish backup
equivalence, and random backup directory names do not establish chronological
order. Preserve distinct sets until integrity and suitability are independently
assessed instead of arbitrarily selecting one as the newest.

Private routine comparison must preserve internal SQL bytes, including line
endings, and must not emit unknown native definition text or its digests.

**Why:** PL/pgSQL definitions can contain sensitive literals. Rewriting CRLF
inside a quoted literal can change behavior even when a text-normalization
check reports a match; returning hashes of unknown sensitive text also adds
unnecessary disclosure.

**How to apply:** Compare locally against fixed repository references, trim
only outer whitespace, and return bounded matches or review-required flags.
Check signatures and execution attributes separately. A definition match is
not installed-release attestation, trigger-binding review or restore approval.

Do not treat unqualified SQL calls as known built-ins merely because their names
look familiar.

**Why:** An explicit search path can put a user schema before `pg_catalog`.
A routine body containing an unqualified `now()` therefore does not establish
which function will execute, even when its text resembles a timestamp-only guard.

**How to apply:** Require explicit catalog qualification or independently reviewed
name resolution when classifying archive expressions. Finite syntax classes and
trigger-target links remain bounded observations, never full schema or restore
approval.

An exact-signature lookup such as `to_regprocedure('now()')` is insufficient
by itself for a zero-argument call-resolution review. Conservatively inspect
other candidates with defaults or variadic arguments on the effective path;
never execute a candidate merely to discover its result.

**Why:** Exact signature lookup does not cover all call-resolution candidates.
Forcing `search_path=pg_catalog` before observing the configured session also
hides the path being investigated.

**How to apply:** Capture configured-session lookup metadata first using
explicitly qualified catalog operations, then narrow the diagnostic connection's
path for further catalog reads. Keep that observation separate from actual API
session settings, trigger execution, archive/live identity and admin authority.

Validate native catalog JSON types against real PostgreSQL, not only mocked
JavaScript metadata. PostgreSQL JSON conversion serializes an uncast OID as a
string; project a numeric SQL type when the contract requires a JSON number.

**Why:** A native read-only routine comparison stopped on valid catalog metadata
because synthetic fixtures represented return-type OIDs as numbers and hid the
database serialization mismatch.

**How to apply:** Verify SQL-to-JSON type boundaries using a read-only database
probe, preserve strict metadata validation, and never expose native definitions
or identifiers merely to diagnose a shape mismatch.

A fresh Mac Hub source pin applies to the destination, not to the older
installed runtime. The old runtime may be dirty or extracted without Git.
Record its observed identity honestly; never execute or copy its application
code as part of state migration.

**Why:** Requiring both trees to have the new commit would prevent an actual
upgrade, including moving a previously installed Downloads package.

**How to apply:** Independently verify the clean new source, same-user state
ownership, existing Keychain correspondence, unchanged state inventory, and
unloaded services. Preserve immutable journals, receipts, keys, queues, and
codebooks byte-for-byte. Rebase only reviewed root-relative configuration
paths; historical signed receipt paths are not editable migration metadata.

Database backup/restore confirmation is operator attestation, not proof
produced by a filesystem migration. A successful state copy is not live
readiness or authorization to promote a codebook.

**Why:** PostgreSQL and login-Keychain custody extend beyond the checkout,
and configured paths or copied receipts do not prove a running new runtime.
The operator confirmed private, checksum-verified source preservation without
cleaning the working checkout; that successful preservation route establishes
neither database recovery nor native release acceptance.

**How to apply:** Keep the old tree intact, require separately accepted
recovery evidence, and obtain fresh target observations for startup, identity,
journal continuity, offline operation, and restart acceptance.

Partial operator-supplied source diffs may support review preparation only when
the complete reconstructed preimage matches the operator-reported Git blob.
Do not infer that unreported file bytes, new-file absence, or native compatibility
have also been verified.

**Why:** A working Mac can carry narrow readiness exceptions alongside startup,
dependency and state changes. Restoring the clean repository baseline would
discard those field fixes even when the desired UI change is additive.

**How to apply:** Preserve the previous review, reconcile only the identified
source preimage in a separate review, and require a fresh read-only target check
before any separately approved publication. Source-review approval is not
installation, schema execution, restart or service-cutover approval.

An unchanged frontend entrypoint hash and a clean checkout are not enough to
reuse an integration review prepared for a different source pin.

**Why:** A fresh child commit retained the same entrypoint but changed the
gateway, routing, schema, identity middleware and dependency manifests needed by
the earlier review. Reusing that review would discard unrelated newer changes.

**How to apply:** Check all integration preimages and new-file destinations
against the exact fresh pin. Rebase in a separate review, preserving the newer
identity and routing boundaries. Treat working-Mac exceptions proposed on fresh
source as unaccepted source additions until native testing confirms them.

For isolated source staging, export the exact reviewed Git objects rather than
copying the whole working checkout. Verify the complete exported inventory and
all resulting candidate bytes before accepting the staging result.

**Why:** A working checkout can contain ignored credentials, dependency trees
and local operational state even when its required source preimages match.
Git archive attributes can also omit or substitute files, so an archive command
alone is not proof of an exact pinned source copy.

**How to apply:** Refuse occupied destinations and unsupported tracked entries,
keep the original source and runtime untouched, and retain the final inventory
hash preimage. Source-staging approval does not authorize package installation,
a native build, database work, signing, service startup or cutover.

Approved native compilation must not inherit application credentials or signing
authority, and must not call the broad recursive workspace build.

**Why:** The pinned root build includes unrelated products, while the API
compiler contains an optional signing path. Neither capability follows from
approval to install dependencies and compile an isolated Hub candidate.

**How to apply:** Use reviewed targeted compiler commands, an allowlisted child
environment without signing/application credentials, frozen-lockfile installs
with hooks disabled, and private stage-local package configuration/storage.
Fail explicitly rather than upgrading tools, changing the lockfile, executing
database tests, or treating an unsigned build as installed/native-accepted.

## Native working-tree file-mode diagnosis

Before treating a large native tracked-change count as content edits, compare
Git's normal observation with a one-command `core.fileMode=false` observation.
Keep permissions, persistent Git configuration, index, source and services unchanged.
Preserve remaining Git-visible differences and untracked entries separately.

**Why:** Physical Mac inspection showed widespread unstaged modifications that
mostly disappeared when executable-bit checking was excluded, while a smaller
set of real Git-visible differences remained. A bulk reset or permission repair
would have crossed the working installation's custody boundary.

**How to apply:** Use bounded, process-working-directory-bound, read-only Git
checks with optional locks and filesystem-monitor hooks disabled. This is a
diagnostic comparison, not proof of byte equivalence, a backup, or permission to
discard mode differences. Ignored runtime state stays outside Git's assurance.

## Older Hub navigation repair

Treat a narrow native navigation repair separately from a backend migration.
An explicitly labeled read-only compatibility view may use existing protected
Mac evidence without installing newer project-governance capabilities.

**Why:** The operator's working Hub retained older frontend source alongside
Mac-local API and startup changes. A whole-checkout update could discard those
operational fixes merely to repair navigation and a missing browser route.

**How to apply:** Preserve native backend/startup exceptions, verify incoming
source preimages and new-path absence, and compile against the exact older source.
Validate activation with the actual compiled assets, preserve old lazy-load
chunks, and verify that the selected listener serves the new index. Keep missing
backend features explicit; an unsigned source hotfix and simulated activation
do not establish signed-in native acceptance or production readiness.

Missing diagnostics in an older working checkout must not trigger an in-place
pull or installation. Diagnostic observations must bind the existing runtime
checkout, not a newer tool checkout used to obtain the collector.
Before issuing a command that requires a newly built witness helper, explicitly
verify that the target checkout contains the helper and its backend prerequisites.
Workspace changes are not automatically present on the installed Mac.

**Why:** A working Mac lacked the newer preflight helper. Running that helper
from a staged source tree would otherwise report the tool's commit as though
it were the installed runtime baseline. The operator subsequently reported
successful standalone observation-file creation without updating the checkout;
file creation alone did not establish health or native acceptance.

**How to apply:** Use a bounded standalone observation or an explicitly
targeted collector, retain the actual source mismatch, and label unsigned
HTTP/job observations separately from native acceptance and enforcement.

## Pasted-command terminal confirmations

Heredoc-driven Mac commands must tolerate a bounded number of leading blank
terminal lines and surrounding ASCII spaces/tabs while still requiring the exact
explicit non-secret consent phrase. Never normalize internal words or casing.
Wrong nonempty answers, EOF and excessive blank lines must remain refusals.

**Why:** A native backup attempt showed the consent prompt followed immediately
by refusal and no writes. Paste can leave newlines queued on `/dev/tty`; treating
the first blank line as the operator's answer can stop before they can respond.
The native output alone does not prove which input reached the terminal.
Another native refusal showed a leading space before the intended consent
phrase; edge whitespace must not cause a new full-procedure retry.
The operator subsequently supplied a successful native backup receipt after
using the edge-whitespace-tolerant prompt. Preserve this consent behavior.

**How to apply:** Separate the script's heredoc stdin from controlling-terminal
input, test queued newlines and edge whitespace with a pseudo-terminal, and never turn blank input
into consent or remove the local-storage exclusion gate.

## Terminal command/output separation

Keep runnable Mac commands separate from sample or returned terminal output.
For small diagnostic steps, give one complete command line without a shell prompt
and explicitly ask for only that command's output.

**Why:** Returned service labels and status headings were pasted into zsh as
commands, causing command-not-found errors unrelated to service health. Treating
those errors as runtime failures would invite unnecessary service changes.

**How to apply:** Do not combine expected output and executable commands in one
copyable block. When returned output is accidentally executed, clarify the
distinction and repeat only the intended read-only command; do not reinstall or
restart services to repair a paste error.

## Legacy service shutdown compatibility

Do not rewrite an older installed LaunchAgent merely to satisfy a newer shutdown
controller's required logging-wrapper format. Matching service labels, working
directories and entry paths establish configuration correspondence only.

**Why:** The older Mac service definitions referenced the intended Hub entry
paths without the wrapper required by the new controller, so its preview refused
before shutdown. That compatibility refusal did not establish a broken runtime.

**How to apply:** Keep preview refusal separate from shutdown failure. Any
separately approved native unload must first bind the loaded job's process owner,
working directory and complete command to the retained definition, recheck for
changes, and target only the named Hub/tray jobs. Preserve definitions and state;
job unload alone does not establish that all child listeners have exited.

## Inventory preflight before maintenance downtime

Verify the candidate's complete source inventory as well as its Git pin before
stopping an existing Hub. A clean exact Git checkout does not establish that its
committed delivery manifest agrees with the committed files.

**Why:** An installation handoff passed Git provenance but stopped after Hub
shutdown because the published manifest described older instruction-file bytes.
The guard correctly refused before migration; the ordering caused avoidable
downtime.

**How to apply:** Check both gates on the exact delivered candidate while the
old Hub remains available. Correct stale inventories in a separately reviewed
candidate, retain historical source and build evidence, and never delete the
manifest, relax verification or patch the physical checkout to proceed.

## Resume after state migration

Once state migration has completed and installation has updated the destination
configuration, preserve that destination and resume installation there rather
than blindly repeating migration from the old Hub.

**Why:** A dependency-tool lookup failure occurred after successful state copy
and managed configuration updates. Repeating the original migration could
conflict with the destination's now-intentionally-changed state.

**How to apply:** Check the completed receipt and absence of a migration blocker,
retain the exact source pin and dependency hooks-off policy, and review the
installer's ordinary rerun behavior before omitting migration flags. In
particular, refuse a resume that would reset custom codebook or SpiderClaw
custody paths. Keep tool-lookup adjustments process-scoped; do not change global
links or patch verified source merely to expose an already installed compiler.