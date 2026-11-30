# Full native Mac Hub — KojieHub-linked applications and existing Pis

> **Operator starting point:** use
> [Guardian Posse — Installation, Operations & Work Instructions](GUARDIAN_POSSE_OPERATIONS_MANUAL.md).
> That manual orders installation, daily SOPs and targeted work instructions,
> including the RTOS harness. This document is its detailed installation
> engineering reference, not a second guide to run afterward.

**Installing or updating from GitHub?** Start with
[Live `master`: download → installation → startup](#live-master-download--installation--startup).
It covers a fresh Mac and the separate, approved migration of an existing Hub.
Daily use after commissioning follows [DAILY_OPERATOR_SOP.md](DAILY_OPERATOR_SOP.md),
not another installation.

## Live `master`: download → installation → startup

### 1. Source, approval and private GitHub access

The canonical repository is
`https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform.git`,
branch **`master`**. The separate `guardian-posse-hub-nucleus-production`
repository's `main` is not this installation source.

The [GitHub baseline verification record](GITHUB_BASELINE_VERIFICATION.md)
records the observed commit, required checks and known workspace differences.
That is a dated observation, not perpetual approval of future commits or Mac
hardware acceptance. Before each installation, an authorized reviewer must
confirm the branch, exact commit, required check conclusions and change scope.
If `master` advances, review the new commit and update the approved pin; do not
silently install either a moving branch or a remembered older commit.

Run these commands **on the target Mac**, as the regular installation operator,
not in Replit or a root shell. Git and authorized private-repository access must
work before source download. If macOS requests Command Line Tools, approve and
finish that installation before continuing. Where GitHub CLI is available,
use its browser login and Git credential integration:

```sh
gh auth login --hostname github.com --git-protocol https --web
gh auth setup-git
gh api repos/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform/branches/master --jq '{name, protected, sha: .commit.sha}'
```

Use an approved GitHub CLI installation method if it is missing, or your
existing approved Git authentication. Never paste a PAT into a clone URL,
download notes or chat. Mac authentication is separate from Replit credentials.
Review the exact commit's GitHub checks, including all pages of results:

```sh
gh api --paginate repos/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform/commits/0f0c1cd52597b0d27df80d766fea77fe081e540c/check-runs --jq '.check_runs[] | [.name, .status, .conclusion] | @tsv'
```

Replace that commit in the checks command when reviewing a newer baseline.
Enter the reviewed full commit at the prompt below; do not copy the historical
verification pin as an approval of a newer branch. The required contexts observed at verification
are listed in the verification record; re-read current branch protection when
approving a new baseline. A pending combined legacy status with no status entries
is not a failed check-run, and does not independently establish successful CI.

### 2. Download the exact approved live branch — no host activation

Keep this Terminal open for subsequent steps. The variables below are source
coordinates, not credentials. The destination is the previously approved fresh
Home folder. If it exists, stop and obtain approval for a different destination;
do not delete or reuse it. Failed downloads are retained for inspection.

```sh
GP_SOURCE_ROOT="$HOME/GuardianPosseHub-fresh"
printf 'Reviewed and approved full master commit: '
IFS= read -r GP_APPROVED_COMMIT
if /bin/bash -s -- "$GP_SOURCE_ROOT" "$GP_APPROVED_COMMIT" <<'GP_STAGE'
set -euo pipefail
export LC_ALL=C
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_OBJECT_DIRECTORY GIT_ALTERNATE_OBJECT_DIRECTORIES
destination="$1"
approved="$2"
repository="https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform.git"
[[ "$approved" =~ ^[0-9a-f]{40}$ ]] || { echo "STOP: invalid approved commit" >&2; exit 1; }
[[ "$destination" = /* && ! -e "$destination" && ! -L "$destination" ]] ||
  { echo "STOP: destination must be new and absolute" >&2; exit 1; }
tip="$(git ls-remote --exit-code "$repository" refs/heads/master | awk '$2 == "refs/heads/master" {print $1}')"
[[ "$tip" = "$approved" ]] ||
  { echo "STOP: live master differs from the approved pin; review it first" >&2; exit 1; }
git clone --no-checkout --single-branch --branch master "$repository" "$destination"
[[ "$(git -C "$destination" rev-parse refs/remotes/origin/master)" = "$approved" ]] ||
  { echo "STOP: master changed during download; retain this candidate for review" >&2; exit 1; }
git -C "$destination" checkout --detach "$approved"
bash "$destination/scripts/offline/verify-mac-hub-source-pin.sh" "$destination" "$approved"
GP_STAGE
then
  printf '%s\n' "Source staged only. No installation, schema change or startup was performed."
else
  printf '%s\n' "STOP: source staging failed. Do not continue to installation."
fi
```

Require `SOURCE_PIN_VERIFIED` with the approved full commit. Review the actual
exit/output before proceeding; a retained folder alone is not success. The
command uses a separate Bash process and does not set `-e`/`-u` in interactive
zsh. It downloads the complete Git checkout, not a standalone installer.
No services, databases, models, device identities or gateway settings are changed.
GitHub source provenance is not an independently trusted native release signature.

### 3. Choose fresh installation OR existing-Hub migration

**Fresh Mac:** use a machine with no occupied Hub services or operational state
to adopt. After source approval, continue to step 4. This is not the correct
choice merely because the *new folder* is empty on an already operational Mac.

**Existing Hub:** preserve all currently working products and stored data.
Record the actual runtime root, API/UI ports, launchd jobs, nginx ownership,
database, external custody paths, Nucleus identities and Pi 1/Pi 2 bindings.
Do not infer the active root from the Terminal directory. Retain a consistent
approved PostgreSQL backup and witness an isolated restore **before** migration.
File-state migration does not back up, copy or independently verify PostgreSQL.
Approve the final database target and schema-change scope; never replace a
database URL by guesswork or merge restored/live data silently.

Enter the confirmed existing absolute runtime root, then preview migration
using the **new** checkout's helper:

```sh
printf 'Confirmed existing Hub absolute root: '
IFS= read -r GP_OLD_ROOT
perl "$GP_SOURCE_ROOT/scripts/offline/migrate-mac-hub-state.pl" \
  --source "$GP_OLD_ROOT" --destination "$GP_SOURCE_ROOT" \
  --expected-source-commit "$GP_APPROVED_COMMIT"
```

This preview does not copy state or stop services. Loaded jobs/occupied ports
can be reported as apply blockers while the old Hub is still running. Any
source, custody, ownership or recovery mismatch is a hold, not permission to
delete a marker, rotate a key or bypass a guard.

#### Preserve an existing role-specific telemetry mirror

An old launcher's local edits are not migrated. If the old Mac launcher sets
`NUCLEUS_TELEMETRY_MIRROR_CONFIG` separately for the encoder and decoder, record
that binding before cutover. Preserve the existing private configuration files,
mirror journals and Keychain identities; do not regenerate them or copy their
contents into Git or chat.

The shared launcher supports the explicit opt-in setting
`NUCLEUS_TELEMETRY_MIRROR_ROOT`. After separate configuration and cutover
approval, set it in the destination's private `.env.offline` to the reviewed
absolute parent directory containing `encoder/` and `decoder/`. For the
standard per-user location, the shell assignment is:

```sh
NUCLEUS_TELEMETRY_MIRROR_ROOT="$HOME/Library/Application Support/GuardianPosse/Telemetry/mirrors"
```

This is a configuration example, not an instruction to activate telemetry now.
On macOS, each role receives `<root>/<role>/mirror-config.json`, overriding an
inherited shared `NUCLEUS_TELEMETRY_MIRROR_CONFIG` when the root is nonempty.
An unset or empty root does not opt in or discover configurations automatically;
Linux behavior is unchanged. This keeps an existing Mac's role-specific binding
portable without silently enabling mirroring on other installations.

Source download and state migration do not apply this setting or authorize
delivery. The next publisher start with this setting can send telemetry, so
review the destination and role/identity binding before approving startup.
File presence is not proof of enrollment, delivery, acknowledgement or retained
readback. Keep the old runtime recoverable until those checks are witnessed.

During the separately approved maintenance window, quiesce work and use
[HUB-STOP-UNINSTALL.md](../../scripts/offline/HUB-STOP-UNINSTALL.md) to preview and
stop only the confirmed old runtime. The reviewed fresh lifecycle tool supports
an explicit `--root` for an older installation; an unrecognized legacy service
must remain blocked for review. Preview first, without stopping anything:

```sh
/bin/bash "$GP_SOURCE_ROOT/scripts/offline/stop.sh" --root "$GP_OLD_ROOT"
```

Only after reviewing the preview, completing recovery preparation, and
confirming no active work in the approved maintenance window:

```sh
/bin/bash "$GP_SOURCE_ROOT/scripts/offline/stop.sh" --root "$GP_OLD_ROOT" \
  --apply --confirm-no-active-work
```

Require a confirmed scoped stop. If the old Hub is not recognized, retain the
failure and review its actual service ownership; do not improvise a stop.
Do not kill nginx, clear ports, uninstall shared
PostgreSQL/Ollama or start a second stack. Migration requires old Hub/tray jobs
fully unloaded and configured ports clear. Do not uninstall the old program.

### 4. Install once through the normal entry point

First complete **I-03a** in
[the operator manual](GUARDIAN_POSSE_OPERATIONS_MANUAL.md) to set the temporary
Mac Terminal coordinates. They do not belong in an `etc` directory or an
application configuration file. Setting a commit variable is not source approval.
Complete archive review and a witnessed isolated restore before using
`--backup-restore-confirmed`; readable dumps and matching checksums alone do
not satisfy the recovery attestation. Keep the existing runtime unchanged
until the separately approved source, recovery and scoped-stop gates pass.

On macOS, retained Hub markers in the selected checkout make plain `install.sh`
stop instead of silently choosing the generic installer. The checked markers are
`.env.offline`, `hub-info.env`, `.guardian-posse`, `.nucleus`, and `.spiderclaw`;
files, directories, and links (including dangling links) count as retained state.
This check is not computer-wide discovery: absence of these markers does not
prove the Mac has no other working Hub. Use the approved existing-Hub migration
path below; explicit `--repair`/`--update-url` retain their maintenance dispatch
and are not a substitute for migration approval.
A new clone does not change the root served by an existing job or gateway.
If the Hub still looks old, first identify the browser URL, active service root
and delivered UI before deciding whether source, build or routing needs repair.

**The critical production baseline requires full proof verification.** `--production-baseline`
selects the exact-source, all-application installation profile and the Isabelle
kernel gate. It does not imply native appliance acceptance. First follow **WI-FORMAL-01** in
[`GUARDIAN_POSSE_OPERATIONS_MANUAL.md`](GUARDIAN_POSSE_OPERATIONS_MANUAL.md),
then add `--with-isabelle` to the applicable command below. A verified native
Isabelle2024 executable must already be available through `ISABELLE_BIN`.
Required four-session kernel or SMT failure stops acceptance; the installer
never downloads Isabelle, including in `--strict-offline` mode.

For non-production evaluation without `--with-isabelle`, the lightweight evaluator explicitly runs
the ten-theory source audit and SMT without invoking an available Isabelle:
`bash scripts/spiderclaw-pi/install-isabelle-harness.sh --skip-proofs --offline`.
This is not kernel verification, release acceptance or hardware qualification.

These are **mutating installation commands**, not dry runs. Online installation
can provision prerequisites, change schema/configuration and register/start
services. Read the numbered SOP below and approve native macOS prompts.
The `--production-baseline` option enforces an exact clean source pin and all
Hub platforms; it is not a certification or a claim of production acceptance.

For a **fresh online Mac only**, from the verified new root:

```sh
(cd "$GP_SOURCE_ROOT" && /bin/bash scripts/offline/install.sh \
  --production-baseline --expected-source-commit "$GP_APPROVED_COMMIT")
```

For an **existing Hub only**, after approved recovery, quiescence and stop:

```sh
(cd "$GP_SOURCE_ROOT" && /bin/bash scripts/offline/install.sh --full-hub \
  --production-baseline --expected-source-commit "$GP_APPROVED_COMMIT" \
  --migrate-from "$GP_OLD_ROOT" --backup-restore-confirmed)
```

Choose exactly one command. `--backup-restore-confirmed` is an operator
attestation, not a backup operation or independently verified restore.
Migration preserves the supported retained file-state inventory, not every
arbitrary external directory. Review exclusions/external paths beforehand.
A partial installation can have changed schema or services before failing;
do not assume it automatically rolled back, retry against occupied listeners
or erase `.mac-hub-migration` readiness markers.

For a disconnected target, use same-Mac connected preparation from the numbered
SOP, then add `--strict-offline` to the applicable approved install command.
Preparation must not modify the approved tracked source; repeat the source-pin
check before installation. No implicit online fallback is allowed.

### 5. Startup and immediate checks

The Mac installer registers the native Hub service and attempts startup.
Do **not** also run `start.sh` if that service is loaded/running.
Record the selected API port from local configuration/installer output; do not
assume nginx on 8080 is the API. The Hub UI is normally on local port 5173;
use the actual commissioned URLs and ports.

For an explicitly commissioned **manual** profile, with the automatic service
not loaded, startup from the installed root is:

```sh
(cd "$GP_SOURCE_ROOT" && /bin/bash scripts/offline/start.sh)
```

For the **automatic** Mac profile, use its registered service and configured
sign-in startup. If a scoped stop unloaded it, follow the exact re-registration
procedure in `HUB-STOP-UNINSTALL.md`; `kickstart` alone cannot register a job.
Do not start Electron as another supervisor. macOS user LaunchAgents require
the assigned user session; power-on reaching the login screen is not sufficient.

Run the read-only link checker with the commissioned ports. Enter the actual
values recorded from this installation, not remembered examples:

```sh
printf 'Commissioned API port: '
IFS= read -r GP_API_PORT
printf 'Commissioned Guardian UI port: '
IFS= read -r GP_GUARDIAN_PORT
node "$GP_SOURCE_ROOT/scripts/offline/check-full-hub-links.mjs" \
  --api-port "$GP_API_PORT" --guardian-port "$GP_GUARDIAN_PORT"
```

Retain per-platform results, not just the 5173 landing page.
HTTP transport, sign-in and workflow acceptance are distinct. Verify all Apps
destinations, retained records/save/reload, local models, Nucleus encode/decode
and governance evidence, integrated SpiderClaw supervision, unchanged Pi identity,
fresh owner-bound Pi 1 telemetry and separately authorized Pi 2 workflows.
No reinstall or re-enrollment of working Pis is implied.

### 6. Acceptance, cold start and recovery

Use **NOT_STARTED / IN_PROGRESS / PASS / BLOCKED / FAILED** per component.
Witness restart, sign-out/sign-in or reboot, model availability, offline/replay
behavior and required product workflows on the actual Mac/Pis. Follow the
[Daily Operator SOP](DAILY_OPERATOR_SOP.md) after commissioning. CI success and
a completed installer do not establish physical end-to-end acceptance.

On failure, retain logs and source/build identity; stop only the verified new
runtime through the maintained lifecycle procedure. Recovery needs the approved
old service registration, compatible database state and preserved file custody.
If schema or data changed, switching the old code directory back is **not**
sufficient rollback: use the tested database/file recovery plan and reconcile
any writes since backup before resuming. Do not run old and new writers together.

**Configuration-management evidence:** source repository/branch/pin and current
GitHub checks; source/installer/lockfile hashes; old/new roots and toolchain;
approved change and maintenance window; database target and backup/isolated
restore reference; unchanged public identity references (never private keys);
service/gateway/port ownership; every product and Pi result; native signature
qualification or explicit absence; startup/reboot/replay/recovery results;
reviewer, final disposition and any outstanding gaps. Keep sensitive records
local and share only sanitized results.

## Pi 1 telemetry and earliest passive governance — validation SOP

### Scope and authority

Sovereign Pi 1 remains the existing defensive observation/governance node.
Do not substitute Pen Testing Pi 2, generate replacement keys, reset chain/spool
state, or re-enroll merely because a dashboard is empty. An assigned address,
Bonjour advertisement, API health response, or newly created table is **not**
verified fleet presence. Observation starts without waiting for network-online;
this never grants scanning, containment, firewall changes, or command execution.

This procedure requires the reviewed source candidate to have been delivered
and qualified on the target Mac and Pi. Editing Replit source or publishing the
cloud app does **not** update either physical machine. Preserve the working
installation, local credentials and a recoverable database backup before an
approved source cutover. Never copy cloud credentials into the Mac.

### Numbered validation procedure

1. **Identify the active Mac Hub.** Record the API listener's actual working
   directory, selected local database and API port. Do not infer these from the
   Terminal directory or confuse nginx with the API. Confirm the Pi's configured
   destination is that Hub's LAN-reachable address, not `localhost` on the Pi.
   DHCP/address availability is separate from authentication and enrollment.

2. **Check schema without starting the API.** From the reviewed, delivered source
   in the actual Hub directory, using the existing qualified Node/pnpm toolchain:

   ```bash
   bash scripts/offline/pi-telemetry-schema.sh --check
   ```

   The wrapper uses that directory's existing `.env.offline`, never prints it,
   and imports only the database/schema module—not the API or CRM route graph.
   Exit 0 means the checked schema contract exists; exit 2 means it is incomplete;
   exit 1 means an operation failed. This does not prove it matches an already
   running process's connection. Stop on a target/configuration mismatch.

3. **Apply only the telemetry schema if missing and approved.** After confirming
   the target and backup, run:

   ```bash
   bash scripts/offline/pi-telemetry-schema.sh --apply
   bash scripts/offline/pi-telemetry-schema.sh --check
   ```

   Require `schemaReady: true` and every check true. The transaction creates or
   upgrades the telemetry node, packet, key and bootstrap-token tables plus
   existing Edge identity/pairing tables; it serializes initializers and retains
   existing records. It retains the established legacy-receipt normalization and
   replaces the old global receipt-hash index with owner-scoped/unassigned
   indexes. This is **not** a full CRM schema migration, enrollment recovery,
   reassignment of old devices, or permission to bypass signature checks.
   `enrollmentRestored` and `physicalPiVerified` deliberately remain false.

4. **Verify API availability independently.** After the separately approved
   native source activation, require the API to remain running, the signed-in
   telemetry read to return successfully, and a signed-in fleet view to load.
   Anonymous protected reads should be denied (401/403), not opened for
   convenience. A CRM missing-table failure must be explicit without killing
   unrelated telemetry. If the installed older API still crashes, stop and
   deliver/qualify the repaired source; creating telemetry tables alone does not
   repair every other missing application schema.

5. **Verify the existing Pi service, without reinstallation.** On Pi 1:

   ```bash
   sudo systemctl is-enabled pi-fleet-agent.service
   sudo systemctl is-active pi-fleet-agent.service
   sudo systemctl cat pi-fleet-agent.service
   sudo /usr/local/sbin/pi-fleet-agent identity-status
   sudo /usr/local/sbin/pi-fleet-agent network-status
   ```

   Review output locally; do not share private configuration, keys or tickets.
   The reviewed unit starts after local filesystems and no longer waits for
   `network-online.target`. The upgraded process observes immediately on start
   and samples passive kernel link/interface-address state every **2 seconds**. This is a
   scheduling target, not a hard real-time guarantee or an internet-connectivity
   test. An already running older unit is not updated by a cloud publish.

6. **Validate local evidence before Hub acceptance.** Require `network-status`
   to report `local_signed_observation`, `latestLocallyVerified: true`,
   `activeActionsAuthorized: false` and `hubAdmission: not_established`.
   Record the observation timestamp and kind. Interface count and a fingerprint
   are retained, not raw IP addresses, MAC addresses, SSIDs or packet contents.
   Events are individually signed with the existing key and stored privately
   under `/var/lib/pi-fleet/network-governance`; they are **not** a new Hub
   admission chain. The command verifies the latest retained event, not every
   historical event. Missing keys fail observation rather than create an identity.

7. **Validate connection/change timing on an authorized test network.** Use a
   local Pi console or an approved alternate management path before disconnecting
   anything; do not drop the only SSH connection. In a controlled test, remove and
   restore the network connection, then compare actual transition times with
   newly retained `network_link_lost`, `network_link_acquired`,
   `network_address_acquired`, or `network_address_changed` observations.
   On Linux, kernel `operstate` is sampled independently of assigned addresses:
   link-up can be recorded as `link_up_address_pending` before DHCP completes,
   and a down link with a stale address remains `no_active_link`. Where kernel
   link state is unavailable, `linkStateObserved: false` is not a link-up claim.
   Record measured delay; a startup event alone does not prove transition
   detection. Neither link-up nor an address proves Hub reachability, and no
   active scanning is performed.

8. **Validate owner-bound Hub telemetry separately.** In the signed-in Hub
   telemetry view, require `pi1-sovereign`, the expected owner and existing key,
   a fresh cryptographically verified receipt, and increasing sequence/hash
   continuity. Check both issue and receive time (150-second freshness window).
   The signed heartbeat includes the current local network-governance summary.
   A locally signed event alone is not Hub admission or trusted policy approval.
   Missing enrollment records require custody recovery or separately approved
   pairing—not silently adopting the currently logged-in user.

9. **Validate offline retention and recovery.** With an approved test outage,
   local observations must persist while the telemetry sender retains exact
   queued receipt bytes. Healthy sends occur every 30 seconds; network failures
   back off from 30 seconds to at most 5 minutes. Local observation still samples
   independently every 2 seconds. After restoration, allow pending receipts to
   replay and require a newly issued fresh receipt before claiming online.
   Do not label old queued receipts as current presence. Reboot Pi 1 in a
   maintenance window and repeat local signature, identity, sequence and Hub
   freshness checks. Failure is NOT_READY, not a reason to delete the spool.

10. **Verify storage and negative cases.** Local network-event retention is
    bounded to 512 files; capacity, unsafe permissions or signing failures mark
    current local observation unavailable while leaving telemetry independently
    operational. The sender reports that unavailability in newly created signed
    heartbeats. `network-status` reports `capacityReached` for a full valid store;
    an older valid event is historical, not proof monitoring continues.
    Do not delete events automatically. Use the explicit verified archival
    procedure below before resuming a full store. Test invalid signature, wrong owner, revoked key and
    stale receipt denial with dedicated fixtures, never by corrupting production
    keys or records. Restore the approved network topology after testing.

### Recover a full local network-evidence store

This is an explicit retention operation on **Pi 1**, not enrollment, a Hub
database repair or permission to delete the only copy of evidence. Obtain the
site's retention approval. Choose a **new** archive directory under a canonical,
already-existing, agent-operator-owned mode-0700 parent outside `/var/lib/pi-fleet`.
Do not reuse a directory or use a shared/linked parent. For the standard root-run
agent, an administrator can prepare `/var/lib/pi-fleet-archives` privately first.

After reviewing that destination, the following example uses a new archive name;
if it already exists, choose another name rather than overwriting it:

```bash
sudo install -d -m 700 -o root -g root /var/lib/pi-fleet-archives
sudo /usr/local/sbin/pi-fleet-agent archive-network-evidence /var/lib/pi-fleet-archives/reviewed-network-events
```

Archive creation does **not** remove live events. It copies exact protected
bytes, verifies each event with the existing device key, verifies readback, and
seals the inventory with that key. A partial/failed export has no authority to
reclaim space. Existing archives, malformed/unknown files, different identity,
unsafe permissions or invalid signatures stop the operation.

Only after reviewing the completed archive and approving reclamation, run:

```bash
sudo /usr/local/sbin/pi-fleet-agent prune-network-evidence /var/lib/pi-fleet-archives/reviewed-network-events --confirm-archived
sudo /usr/local/sbin/pi-fleet-agent network-status
```

**Pruning deletes the live copies named in the verified archive.** It retains the
archive itself, refuses changed live bytes, and leaves newer/unarchived events
alone. The whole archive is reverified before any deletion; repeating the command
can finish an interrupted reclamation. No device keys or telemetry spool receipts
are changed. With the agent running, the next observer cycle should record
`network_observation_resumed`; verify its timestamp, local signature and a fresh
Hub receipt separately. Archiving a valid historical event is not a statement
that current monitoring is healthy or that the Hub admitted it.

### Acceptance and configuration-management evidence

Retain source/agent/unit hashes and exact versions, active Hub directory and
selected target database, backup/recovery reference, schema check results,
unchanged Pi identity fingerprint, service enable/active state, observed network
event timestamps and measured delay, latest local verification result, Hub
owner/key/receipt sequence and hashes, offline/reboot results, and reviewer
approval. Keep records private; share only sanitized results.

**PASS requires all applicable checks above on physical equipment.** Schema-only,
local-only, missing owner/key records, stale delivery, capacity exhaustion or
unavailable observation remains NOT_READY for end-to-end Pi governance.
No step establishes hardware identity, arbitrary network enforcement, compliance
certification, or authorization for active Pi 2 assessments.

**Already installed and commissioned?** Use
[Daily Operator SOP — Cold Start, Checks and Fault Recovery](DAILY_OPERATOR_SOP.md).
Daily operation does not rerun installation or dependency preparation.

For an installed Hub's scoped stop and data-preserving removal of startup
integration, see `scripts/offline/HUB-STOP-UNINSTALL.md`. New media includes
`stop.sh` / `uninstall.sh` and Mac Finder launchers; preview first. These tools
do not delete databases, keys, evidence, models, program folders or shared services.

## Delivery boundary

### Fresh Mac baseline: separate preparation from cutover

The normal entry point on a **fresh Mac checkout** is
`bash scripts/offline/install.sh`; it selects the full Hub internally. Operators
do not need to invoke a second Mac-specific installer. The existing
`start.command` / `start.sh` remains the startup path. A checkout containing
retained Hub configuration or custody directories is not inferred to be fresh;
legacy repair/database/skip-start options retain their established behavior.

A checkout with a valid source-candidate inventory is verified before Hub
setup (provisioning its verification runtime first if needed) and uses guarded
source compilation, not release-media regeneration:
the exported source intentionally excludes compiled customer installers.
The release build and its integrity gate remain required for actual release
media. Starting the source candidate does not establish signatures, Mac
notarization, native acceptance or recovered Pi owner bindings.

For separate build-only qualification, the isolated Mac builder keeps its source
and outputs in the private stage but allocates a short, owned mode-0700 temporary
sibling inside the approved build parent. It records that path in the build
receipt and retains it; it does not inherit the operator's `TMPDIR`. This avoids
`tsx` IPC socket paths exceeding macOS's 104-byte Unix-socket pathname bound.
An overlong approved parent is an explicit refusal, not permission to use shared
temporary storage, move an occupied stage or change global tools. Preserve failed
receipts and completed outputs. Compiler-phase failures cannot use the
dependency-install-only resume procedure, and a corrected workspace helper does
not update an already pinned Mac source checkout.

Clone the reviewed runnable canonical `master` into a new unoccupied Home folder only **after**
its source promotion is verified. A metadata-only bootstrap `main` is not a
runnable installer; a review branch being staged does
not mean it has been merged. Do not use an uninstall to compensate for a stale
clone. Keep the previous installation stopped but recoverable after approved
cutover, with its database, owner bindings, receipts and Pi enrollment intact.

Use a fresh, complete checkout for a new baseline. Do not reset or install over
`GuardianPosseHub` or any later retained checkout merely because it is behind.
The intended fresh destination is `$HOME/GuardianPosseHub-fresh`; if anything
already occupies it, stop and choose a separately approved destination rather
than overwriting, renaming or deleting it automatically.

1. **Select the source.** Read the canonical private QS repository's live `master`
   branch and reviewed immutable commit. Compare it with the current source
   candidate before transfer. A remembered commit, Git remote, hosted publish
   or successful earlier build does not establish the latest baseline.
2. **Stage without activation.** Fetch that exact reviewed source into the new
   destination. Verify clean Git identity and the applicable source inventory.
   Do not copy cloud credentials or run the installer while staging source.
3. **Qualify the whole Hub.** Run the maintained source gates and native
   qualified-toolchain build. Production-baseline installation requires all
   twelve Hub frontends (including the BFS reference deck) and overrides inherited `CORE_ONLY=1`. Missing
   source is an explicit stop, not permission to omit an Apps destination.
4. **Verify the release and recovery.** Require independently trusted release
   signatures and the target architecture. Inventory the actual working Hub,
   existing services, database, Nucleus custody and both Pi roles. Retain an
   approved consistent backup and witnessed isolated restore before migration.
5. **Authorize a separate cutover.** A new checkout does not authorize taking
   over the old launchd label, ports or nginx gateway. Preserve the old source
   and state; use the maintained migration/stop procedures only after approval.
   Reuse existing owner/node identities rather than re-enrolling the Pis.
6. **Exercise the installed baseline.** Verify every Apps destination on its
   actual port, local access and protected-action denial, actual database
   records, SpiderClaw supervision, Nucleus roundtrip and governance evidence.
   Verify Pi 1 telemetry and separately authorized Pi 2 paths; a heartbeat is
   not all-application governance acceptance.
7. **Accept or recover.** Witness restart, reboot, outage/replay and recovery.
   Keep the candidate NOT_READY until the required checks are complete. A
   failed check must retain the old recovery path, not trigger a reinstall loop.

**Configuration-management checklist:** reviewed repository and commit,
source inventory and delivered-byte hashes, signature trust reference, native
architecture and toolchain, old/new roots, backup and isolated-restore evidence,
service/gateway ownership, configured app ports, each application's result,
unchanged identity references (never private keys), Pi role-specific results,
governance terminal receipts, restart/recovery outcomes and cutover approval.

### Simple Pi-side telemetry GUI

The maintained fleet agent includes a dependency-free, read-only local evidence
GUI at **`http://127.0.0.1:8765/` on each Pi**. It does not require a full
SpiderClaw standalone stack or a working Hub connection. It is served by the
existing `pi-fleet-agent.service`, including while enrollment is pending.
An older installed agent does not acquire this GUI from a cloud publish or a
Mac reinstall; its separately reviewed delivery must preserve identity and spool.

The GUI refreshes every five seconds and offers **Refresh now**. It shows the
Pi role, enrollment configuration, latest reported acceptance and freshness,
signed-chain journal, queued receipt counts, historical retry information,
latest retained passive-network evidence and its no-action-authority boundary.
It never shows keys, tickets, raw queued payloads or local filesystem paths.
Network evidence failures are visible without suppressing delivery status.
If a refresh fails, the retained snapshot is explicitly not current evidence.
If the GUI port is occupied, telemetry and passive observation continue, the
agent reports GUI unavailability, and it retries the same loopback port. It does
not terminate the other listener, silently choose a different port, or make
unavailable GUI evidence current.

Open it in the browser running on that Pi. For Mac-side viewing, use the
installer's SSH-tunnel instructions with the confirmed existing Pi account and
address. `localhost` on the Mac is not the Pi. Use a separate local tunnel for
each Pi; do not expose this unauthenticated local view on `0.0.0.0`, replace
nginx, or re-enroll a device merely to obtain a GUI. Keep the existing
SpiderClaw Pi1 port-80 surface distinct. These observations do not authorize
Pi 2 assessments or prove Hub admission, hardware identity or compliance.

### Apps links: a working 5173 page is not full-platform availability

The native Apps menu uses the browser's Hub hostname and separate fixed
application ports: Forward Plan Engine 5174, Grid 5176, CRM 5177,
Verified Legal AI 5178, AI Governance Evidence 5179, Nuclear Tools 5180,
Talent Scout 5181, Composer 5182 and Desktop Agent 5183.
`localhost` means the computer running the browser, not automatically the Mac Hub.
Mac Bonjour names ending in `.local` are supported navigation addresses; neither
a hostname nor an IP address establishes identity or authorization.

If links fail, preserve the running installation. Record the browser's actual
destination and error, then run the delivered read-only check on the Mac:

```bash
node scripts/offline/check-full-hub-links.mjs --api-port 18080 --guardian-port 5173
```

Those ports are the retained field configuration, not discovery; substitute
the confirmed active API and Guardian ports if different. The check reports each
application separately without logging in or altering services. An available
5173 page does not prove the sibling listeners started. `CORE_ONLY=1` deliberately
omits them and does not redirect links to cloud services.

Native startup keeps listeners on loopback and requires their assigned ports;
an occupied port must fail rather than silently move an application away from
its menu link. LAN browser access requires the existing approved gateway or
separately reviewed exposure configuration. Do not open ports, replace nginx,
kill unknown listeners or rerun installation to make links appear available.
HTTP availability is only transport evidence; protected workflows and physical
Pi acceptance remain separate checks.

Use the maintained `scripts/offline/install-mac-hub.sh` from an independently
reviewed, complete source checkout. A script download is **not** the source
checkout, a signed native release, or permission to overwrite a working Hub.
The older generated `mac-hub` bootstrap and the desktop monitoring-agent script
are not the full-platform installation path.

Before installing, stage the approved exact source separately from the working
runtime. Preserve its database, local accounts, session key, Nucleus credentials,
Pi enrollment keys, receipts, models and existing gateway ownership. Do not
reclone into an occupied directory or stop the working Hub to inspect a candidate.
Database migration/cutover requires the existing reviewed backup/recovery gates.

## Mac preparation and installation

### Hub choices

- **MacBook Pro — primary design:** the established Mac Hub with the retained
  Nucleus decoder and approved Pi 1 encode → Hub decode path.
- **Mac mini / Mac Studio-style desktop — customer alternative:** the same
  maintained native Mac installer and governance boundaries, sized and
  independently qualified for the selected machine. Ultra-class hardware is
  an option to qualify, not evidence of installation or performance.
- **Windows and Linux — expected installation paths:** use their existing
  platform-specific procedures, not the Mac full-platform flag. Windows starts
  with `scripts/offline/install-windows.ps1`, followed by
  `scripts/offline/install-windows-hub.ps1`; Linux uses the generic
  `scripts/offline/install.sh` and its documented distribution prerequisites.
  These paths are not asserted to have Mac full-platform parity or current
  native hardware acceptance. Never copy Mac launchd/Homebrew steps to them.
- **Pi 1 and Pi 2:** installation/enrollment remains role-specific; Pi 2 active
  assessments still require separate bounded campaign authorization.

The primary installation choices, Pi-role scripts, product downloads and these
instructions belong together in Kojie Hub. Operational consoles and diagnostics
remain available separately. A locally installed Hub must provide its retained
guidance without needing cloud login; cloud-only or signed downloads still
require their existing authorization and network access.

#### Existing Pi roles: maintained source, not legacy full-Pi-Hub bootstrap

1. Preserve the current Pi's identity, keys, role and working services. Obtain
   the reviewed complete source and the applicable verified role bundle.
2. Only on an approved **fresh ARM64 Pi 1**, review maintained source
   `scripts/spiderclaw-pi/sovereignpi-standalone.sh`. From the root of the
   independently verified **extracted SovereignPi bundle**, run:
   `sudo bash standalone/scripts/sovereignpi-standalone.sh --role pi1`.
   The bundle must contain `MANIFEST.sha256` and the role inventory; one source
   file is insufficient. Review native prerequisites and operator handoff first.
3. Only on an approved **fresh ARM64 pentest Pi 2**, the maintained source
   entry is: `sudo bash scripts/spiderclaw-pi/install-pentest-pi.sh`.
   Complete its protected credential prompts/file handoff. Installing tools is
   not authorization to scan; active commands remain engagement/campaign-bound.
4. Retain role-local installation/verification evidence, then verify the Hub's
   distinct Pi bindings using the consolidated runbook. Do not run Pi installers
   on the Mac or reinstall the working Pis just to match new source.

The legacy generated `target=pi1` script installs a full Pi-hosted Hub.
It is not the default for the MacBook Pro / Mac desktop Hub plus attached Pis.
A signed download URL is transport authorization, not an independent release
signature. Offline use requires retained approved bytes and native prerequisites;
the online review links do not provide a portable signed offline distribution.

### Numbered operator SOP and configuration-management record

This is the source-install procedure, not a signed native release qualification.
Use **NOT STARTED / IN PROGRESS / PASS / BLOCKED / FAILED** for each checklist
item. Record observed results; do not pre-fill successful outcomes.

1. **Identify the target and authorize the change.** Record the Mac asset ID,
   architecture, OS version, operator, change approval, installation mode
   (fresh / approved migration / verification only), intended API/UI ports,
   model tag and existing Pi identities. A working Hub must use its approved
   migration/cutover procedure, not a second installation.
2. **Retain recovery evidence.** Record the established runtime root, backup
   location, restore review, local identity/key custody and rollback owner.
   Do not copy credentials into the configuration-management record.
3. **Stage complete approved source.** The canonical private source is
   `https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform`.
   Use the pinned live-`master` download procedure at the start of this guide,
   recording its independently approved immutable commit in the change record.
   The default fresh destination is `$HOME/GuardianPosseHub-fresh`; never reuse
   an occupied directory. Do not substitute a moving branch for approval.
   Remain in the verified new root for preparation and installation, or use
   its absolute script paths. A reviewed complete source archive is an
   alternative only with separately verified provenance and a supported
   inventory path; one downloaded shell script is not.
4. **Select connected or disconnected preparation.** For an ordinary online
   installation, go to step 5: it provisions missing prerequisites automatically.
   To install disconnected, run this on the **same target Mac** while connected:

   ```sh
   (cd "$GP_SOURCE_ROOT" && /bin/bash scripts/offline/prepare-mac-hub-offline.sh)
   ```

   It provisions missing Homebrew, Apple build tools, scoped Node/pnpm and
   PostgreSQL/Ollama; caches the exact frozen workspace packages, pnpm
   distribution, desktop tray/Electron and selected model; and checks local
   PostgreSQL availability. Newly installed PostgreSQL is started automatically.
   Existing unknown database services are not replaced or upgraded. Native
   permission dialogs need operator approval. Preparation does not create the
   Hub database, apply schemas, enroll a Pi or start a Hub.
   It prepares this Mac's caches, not transferable signed media for a clean
   second Mac. A cold disconnected target without approved prerequisites is
   **BLOCKED**, not silently switched online.
5. **Execute one approved installation.** Run as the regular installation
   operator, not a root shell. For a fresh online target:

   ```sh
   (cd "$GP_SOURCE_ROOT" && /bin/bash scripts/offline/install.sh \
     --production-baseline --expected-source-commit "$GP_APPROVED_COMMIT")
   ```

   For the prepared, disconnected target:

   ```sh
   (cd "$GP_SOURCE_ROOT" && /bin/bash scripts/offline/install.sh --strict-offline \
     --production-baseline --expected-source-commit "$GP_APPROVED_COMMIT")
   ```

   Use the same exact `--model` tag in preparation and installation when
   overriding the default. Approve macOS administrator/Command Line Tools
   prompts; the script requests installation and waits for build-tool
   availability, rather than bypassing OS approval. Reuse the same command to
   resume after an interrupted prerequisite download. Do not delete retained
   state or rerun an installer against occupied Hub listeners.
6. **Capture the selected configuration.** Record actual Node/pnpm and
   PostgreSQL/Ollama versions, selected executable paths, approved source
   commit, installer checksum, frozen lockfile checksum, model tag, local
   runtime root, API/UI ports and service identity. The launch service must
   use the same selected Node/pnpm pair. Do not record secrets or raw env files.
7. **Verify every delivered platform.** Run
   `node "$GP_SOURCE_ROOT/scripts/offline/check-full-hub-links.mjs"` with the
   recorded API/Guardian ports, then perform role-appropriate
   sign-in/local access, save/reload, governance and model checks for every
   selected tool. Use the current Hub installation contract and checker output
   as the component inventory; a reachable link alone is not workflow acceptance.
   Preserve Sovereign Pi 1 and pentesting Pi 2 identities and independent keys.
8. **Record acceptance or hold.** Retain the read-only reports, actual failure
   messages, component-level outcomes, independent reviewer and disposition.
   Database restoration, signed release/media verification, native execution
   and physical Mac/Pi acceptance remain separate gates. A preparation message
   or installer exit zero must not be recorded as production READY.

| Configuration-management field | Operator-recorded evidence |
|---|---|
| Change approval / target asset / operator / reviewer | Approved record, without credentials |
| Approved source commit / lockfile and installer checksums | Exact observed identifiers; checksums are not signatures |
| Online or prepared-offline / exact model | Selected mode and observed local availability |
| Actual tool versions and executable paths / service identity | Installer output and launch service readback |
| API and each UI port / selected platform inventory | Contract plus read-only link report |
| Backup / recovery / rollback owner | Reviewed locations and acceptance, no raw keys |
| Each application and Pi workflow | PASS / BLOCKED / FAILED with retained evidence |
| Final disposition and outstanding gaps | Reviewed acceptance or hold; never inferred READY |

### Which install script should I use?

The maintained full native Mac Hub installer is
`scripts/offline/install-mac-hub.sh`, inside the complete repository.
It is not a new root-level `install.sh` or a standalone installation package.

| Script / command | Purpose |
|---|---|
| `bash scripts/offline/install-mac-hub.sh --full-platforms` | Maintained full native Mac installer; only for an approved target/source transition. |
| `bash scripts/offline/install.sh --full-hub` | Explicit convenience entry point delegating to the same Mac installer with `--full-platforms`; forwards Mac installer options. |
| `bash scripts/offline/install.sh` | Normal entry point: a fresh macOS checkout automatically selects the full Mac Hub. Existing configured checkouts retain generic behavior; use the explicit full-Hub selector only after reviewing an existing-installation transition. |
| `bash scripts/offline/prepare-mac-hub-offline.sh` | Connected, same-Mac prerequisite/cache preparation before a strict-offline install. |
| `bash scripts/offline/start.sh` | Starts the configured runtime; not a source update or safe command to launch over an existing supervised Hub. |

If the Mac file tree lacks `scripts/offline/install-mac-hub.sh`, that checkout
does not contain the maintained installer. The web download contains installer
source only; saving it does not update the complete checkout, SDK or application
builds. Stage a reviewed complete source separately, preserving the working
source and state. Do not move a downloaded script to the repository root or
execute it from Downloads. The installer rejects an incomplete source checkout.

Read-only checks from the complete repository root:

```sh
test -f scripts/offline/install-mac-hub.sh && echo "Mac Hub installer present"
bash scripts/offline/install-mac-hub.sh --help
bash scripts/offline/install.sh --full-hub --help
```

**Existing working Mac: do not run a second full install now.** Preserve the
existing gateway, source, state and keys. Use the separately approved migration,
recovery and exact-service cutover procedure in
`scripts/offline/mac-nucleus-controlled-update.md`.

The online installer provisions missing Homebrew and Apple build tools, selects
or installs keg-only Node.js 22+, and provisions pnpm 10.26.1 in a user-scoped
directory when necessary. Compatible tools are reused. It does not globally
relink Node, activate Corepack or rewrite shell profiles. PostgreSQL and Ollama
continue through the native Homebrew path, without an automatic database
major-version migration. The Homebrew bootstrap script has an immutable upstream
commit and checked SHA-256; formulas resolve upstream patch versions, so record
the actual versions rather than claiming a fully pinned native release.

For strict offline installation, run the connected preparation above first.
Installed prerequisites, package caches, qualified native dependency binaries
and the selected model must be local. Cache-only pnpm provisioning uses
`npm --offline`; missing prerequisites fail explicitly rather than fetching.
Do not blanket-enable workspace dependency hooks. Repair/update-URL mode does
not provision missing tools or request Apple build-tool installation.

In the approved source root, first compare the installer's SHA-256 with the
download metadata:

```sh
shasum -a 256 scripts/offline/install-mac-hub.sh
```

That comparison checks installer bytes only. It does not verify the whole source
tree, independently anchored signing authority or native architecture acceptance.
Complete the existing exact-source production-baseline review before host changes.

Once source and target changes are approved:

```sh
bash scripts/offline/install-mac-hub.sh --full-platforms
```

Use the installer's existing `--port`, network-interface/subnet/advertise-host and
model options when the approved target configuration differs. Never assume port
8080 is free; an existing nginx gateway may own it. Do not replace that gateway.
Strict offline mode adds `--strict-offline --skip-model` after verifying the model.
Existing-installation migration requires the explicit migration, exact-source and
backup/recovery arguments documented by the maintained installer.

The launcher forces local identity. No Clerk key, Clerk cookie or cloud login is
required for local supported workflows. Cloud authentication remains unchanged.
Local accounts never acquire ownership of cloud records.

## Full-platform link check

After the approved install and launch, run:

```sh
node scripts/offline/check-full-hub-links.mjs
```

If the target uses non-default ports, supply its literal approved values using
`--api-port` and `--guardian-port`. The check reads only loopback HTTP endpoints,
does not send credentials, does not follow redirects and retains no response bodies.
It covers Guardian QS, Forward Plan Engine, PCM, CRM, Verified Legal AI, AI
Governance Evidence, Kojie Tools, Talent Scout, WL Composer, LSOA and AutoSpec.
AUTH_REQUIRED, redirects, missing listeners and wrong content types remain visible.

A transport PASS means pages/API respond, **not** that protected workflows work.
The report remains NOT_READY until independent target acceptance is complete.
Talent Scout cloud-owned recruiting records, external vendor integrations and other
cloud-only workflows remain separately unavailable; use the supported local
recruiting path without joining local and cloud ownership.

## Existing Pis

Preserve Sovereign Pi 1 and pentesting/HAK5 Pi 2 as independent installations.
Do not add a standalone SpiderClaw Pi or rotate device keys to clear a UI warning.
Use each existing role's authenticated, architecture-qualified installer and
pairing path. An x64 archive cannot be accepted as ARM64 Pi release media.

Check the actual LAN address, Hub URL, role, enrollment ticket, credential and fresh
owner-bound signed heartbeat. Treat 401/403 as authentication/authorization evidence
to diagnose, not permission to disable the gate. Fleet presence, command authority,
GP_RTOS native acceptance and complete action-chain evidence are separate facts.

## Required acceptance before “everything working”

- Local login, protected success and anonymous/invalid/viewer denial.
- Each linked application's supported local create/save/reload workflow, including
  ownership checks; page loads alone do not qualify it.
- Nucleus encode/decode equality and preserved governance/receipt continuity.
- Integrated SpiderClaw supervised startup, health and actual scoped evidence;
  monitoring does not authorize scanning, remediation or network changes.
- Fresh separately verified Pi 1 and Pi 2 receipts and truthful offline/stale states.
- Model availability and explicitly identified deterministic/degraded output.
- Existing-state recovery, restart/reboot and source-to-running-byte binding.
- Independently anchored release signatures and native Mac/ARM64 package acceptance.

Missing evidence is a blocker. No physical installation, mission, active scan,
database restore, default-branch update or publication is performed by these notes.

## Open Local SpiderClaw full Hub and governance

On the Mac, these commands only open existing pages. Port 5173 is the default
Guardian UI port; replace it with the actual installed value.

```sh
/usr/bin/open "http://localhost:5173/spiderclaw-agent-hub?tab=status"
/usr/bin/open "http://localhost:5173/hub-governance"
/usr/bin/open "http://localhost:5173/pcm4-stack"
/usr/bin/open "http://localhost:5173/gp-rtos-ai"
```

Check fresh local SpiderClaw status, model availability, actual process ownership
and degraded states. Deterministic local output is not an AI Governor decision.
Opening a page does not start a mission or establish native RTOS acceptance.

## LSOA development command — not installed-release acceptance

From the reviewed complete repository root, only if the intended instance is
not already running:

```sh
pnpm --filter @workspace/lsoa-agent run dev
```

This builds and launches Electron and writes build outputs. Use the qualified
native app for installed operation; do not launch a duplicate, replace an active
runtime, or call a development build a signed release.

## Nucleus: listeners are not data acceptance

Use the actual field ports; defaults are encoder 7340 and decoder 7341:

```sh
curl --fail --silent --show-error --max-time 5 http://127.0.0.1:7340/health
curl --fail --silent --show-error --max-time 5 http://127.0.0.1:7341/health
curl --fail --silent --show-error --max-time 5 http://127.0.0.1:7340/status
curl --fail --silent --show-error --max-time 5 http://127.0.0.1:7341/status
```

Inspect locally: correct modes, distinct preserved node identities, session and
sequence, exact codebook metadata, primary receiver and independent mirror state.
Where field API authentication is configured, status needs the approved Bearer
token through the local secure client; never paste it into chat. The SDK appends
`/api/nucleus/field/*` to the receiver base. The maintained launcher now supplies
the origin without an extra `/api`; verify the actual installed version before
assuming this correction is present. Preserve actual API port 18080 and nginx
ownership on an existing target when applicable.
The maintained launcher now forwards encoder roundtrip requests to
`http://127.0.0.1:${NUCLEUS_DECODER_PORT}/decode` by default. It preserves an
explicitly configured `DECODER_ENDPOINT_URL`. Verify the actual installed
runtime supports this behavior; a source update is not an installed repair.
Full-Mac refreshes preserve nonempty configured encoder/decoder URLs rather
than overwriting them with defaults. Actual startup ports and API proxy
destinations must still agree; preserve approved custom settings.

Require two advancing owner-bound signed observations from both roles in the
Hub Nucleus view, receiver acknowledgement and retained receipt re-verification.
Enrollment, a queue entry, listener, HTTP 200 and loaded JSON do not prove this.

After explicit approval for a local native OS-telemetry observation, and only
with a compatible Apple Silicon SDK and configured decoder forwarding:

```sh
curl --fail --silent --show-error --max-time 30 \
  -H 'Content-Type: application/json' \
  -d '{"source":"native-host-telemetry","verifyRoundtrip":true}' \
  http://127.0.0.1:7340/encode
```

This produces evidence, not merely a read-only probe. Require `ok=true`,
`source=native-host-telemetry`, `roundtrip.verified=true`, exact restored-byte/hash
agreement, verified blocks, matching session/head, and retained encoder/decoder
receipts. Repeat only in the approved observation scope. `data field required`
means the installed runtime does not support this request: stop, do not fabricate
data, reset sessions, rotate keys or rerun retained builds. Never share raw output
payloads, private configuration, queue files or logs.

## GCQ codebooks: prepare, approve, then load

Generate a new candidate in a separate reviewed source stage with an unused
output—not over the working Hub's active codebook:

```sh
bash scripts/offline/build-codebook.sh
```

This writes `.nucleus/codebook.json`. A private corpus needs separately recorded
training/use approval. Review provenance, signed publication, applicable PCM4
approval and representative workload qualification. Computing a candidate's
digest does not independently approve that same candidate.

For a **fresh approved startup only**, bind to the independently approved digest:

```sh
printf 'Independently approved codebook digest: '
IFS= read -r NUCLEUS_CODEBOOK_APPROVED_DIGEST
export NUCLEUS_CODEBOOK_APPROVED_DIGEST
node -e 'const c=require("./.nucleus/codebook.json"); if(!/^[a-f0-9]{64}$/i.test(process.env.NUCLEUS_CODEBOOK_APPROVED_DIGEST||"") || c.artifactDigest !== process.env.NUCLEUS_CODEBOOK_APPROVED_DIGEST) process.exit(1)' &&
bash scripts/offline/start.sh
```

Do not run `start.sh` over the existing supervised Hub. Its recovery and exact
service interruption/cutover need separate approval. Both field services must
report the same exact approved artifact digest and intended mode; null or
default-uniform metadata is not an approved active GCQ book.
Loaded GCQ metadata does not prove production NC2-LZ77 uses that book.
NC2 remains the lossless production path; Codebook Full stays evaluation-only
until its independent gates pass. See
`scripts/offline/MAC-HUB-CODEBOOK-PUBLICATION.md` and
`scripts/offline/mac-nucleus-controlled-update.md` in the reviewed source.

## VeriGate receipts and deterministic PCM/RTOS recall

For each explicitly approved supported workflow, retain the action/correlation
ID, verified actor/node scope, policy and approval references, input/output
digests, actual execution steps/tool results and terminal outcome. Distinguish
completed, denied, failed, expired and interrupted from missing evidence.

In Hub Governance, locate the relevant project receipt and CRTA history.
For VeriGate require the actual verdict/receipt, issuer authority, signature,
source/freshness binding and linked predecessor. Recall the record after reload
and re-verify it. Nucleus codec receipts are not automatically VeriGate verdicts;
a sender's relayed label is not receiver-bound acknowledgement.

Recall the same correlation ID across PCM decision, execution evidence, terminal
receipt and applicable GP_RTOS evidence. Check deterministic ordering,
sequence/predecessor continuity and tamper rejection. Missing or unsupported
adapters remain explicit gaps: menus and a hosted POSIX harness cannot prove
native appliance enforcement or that every action is tracked.
Full coverage requires qualified adapters at every relevant execution boundary.

## Preserve the existing GP relay

Selected approved receiver: `https://ai-comic-art.replit.app`.
Local relay inspection uses GET `/api/relay/status` with a verified app-session
Bearer token; GP read inspection additionally needs administrator permission.
`KOJIE_API_KEY` is not accepted by those relay inspection routes.
Presence of `GP_RELAY_ID`, `GP_RELAY_JWT_SECRET`, `GP_RELAY_READ_SIGNING_KEY` and
`CROSS_PLATFORM_SSO_SECRET` is not proof of receiver match.

No generic same-relay configuration PATCH endpoint is established. Admin
provision and signed activation are mutations, not routine diagnostics; activation
does not itself enforce the selected identity. Do not invoke either to solve
an unknown match, provision a replacement, rotate keys or enable actions.
The deployed control app is Autoscale, so in-process heartbeats are not an
always-running guarantee. See the complete sanitized source contract in
`docs/offline-edition/GUARDIAN_RELAY_API_CONTRACT.md`.

## Automatic application data flow, dashboard and calculator alignment

The required scope is **all Hub application data**: operational inputs/outputs,
service handoffs, stored business payloads and import/export paths. A cable from
the existing switch gives the Hub network access; it neither intercepts other
devices' traffic nor creates the application's Nucleus adapters. Preserve the
existing gateway and Pi identities; do not alter network routing to clear a
telemetry warning.

Open `/hub-governance` on the actual local Guardian UI for the Nucleus
operational dashboard. Under an approved standing policy, supported compression,
receipt emission and telemetry refresh should run without a manual click for
each record. This does not authorize self-approval of a generated codebook,
automatic production promotion, new agent actions or new source capture.

Each participating application needs a qualified adapter, an approved input
scope, exact-byte restoration, retained receipts and fresh dashboard readback.
Codebook preparation, independent approval, activation and revocation stay
separate. A loaded digest alone does not prove the book affects compressed bytes.

Calculator comparisons must use the same application/workload, input-byte
basis, measurement interval, codec/version and exact codebook/mode as the live
data path. Include encoded payload, attributable transport bytes, headers,
framing/corrections and codebook delivery. Keep expansion negative. Do not feed
a codeword-only ratio into a calculator as if it were measured bandwidth savings.
Missing measurements remain unmeasured; estimates stay explicitly labeled.

The PCM Nucleus bandwidth calculator and Hub Governance now consume the same
owner-scoped native-roundtrip byte observation feed, refreshed every 15 seconds.
Use the same authorized owner session for both; installation-local identity
does not adopt a different human account's observations. This read-only feed
does not start captures, change books or authorize actions. Its observations
expire after 60 seconds and are process memory, not the retained evidence ledger.
Live mode uses full serialized application-payload bytes, preserves expansion,
and shows modeled cost only for the measured sample. Annual fleet forecasts stay
in a separate modeled scenario. Missing transport overhead remains unmeasured.

**Current boundary:** the universal application pipeline, measured wire savings
and physical-Mac qualification remain NOT_READY. Installing or starting the Hub
does not prove or enable them. See
`docs/reviews/HUB_APPLICATION_DATA_DEMO_READINESS.md` for coverage and acceptance.
