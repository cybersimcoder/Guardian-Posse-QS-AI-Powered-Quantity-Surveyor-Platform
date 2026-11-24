# Stop and data-preserving uninstall — installed Hub

Run from the **established installed Hub folder**, in the assigned operating
account and the approved terminal/toolchain. Do not run as root or with sudo.
The tools support the maintained Mac login service and Mac/Linux foreground
`start.sh` supervisor. They do not implement a Windows uninstall, an arbitrary
systemd/custom-supervisor uninstall or remote Pi shutdown.

Windows has a **separate opt-in managed foreground core profile** through
`start-windows.ps1 -Managed` and `windows-hub-control.mjs`. Use **QS-03 / QS-05**
in the canonical Operations Manual for its exact preview, stop, data-preserving
deactivation and acceptance boundaries. These Unix shell wrappers do not control
that profile. The Windows controller never adopts a legacy mesh process or
arbitrary service and has no forced-termination fallback. Both profiles keep
physical target acceptance separate from source/fixture results.

These tools are delivered in updated source/media. An older installation does
not acquire them merely because this repository was changed. Use a reviewed,
verified update or the self-contained lifecycle download with an explicit
`--root /absolute/installed/hub`; do not copy only a shell wrapper.

## 1. Before stopping

1. Obtain the applicable administrator/downtime approval and notify users.
2. Stop admitting work; complete or explicitly stop active jobs through their
   approved controls. Reconcile writes with unknown outcomes.
3. Retain the current backup/recovery point and incident evidence.
4. Confirm the selected installed root, local operating account and saved ports.
   Stop/uninstall never sources `.env.offline` or prints its contents.
5. Do not use the scripts during startup, migration, update or another lifecycle
   action. An active operation lock blocks competing operations.

## 2. Stop — keep installation and next-login startup

Preview only; no shutdown or filesystem changes:

```sh
bash scripts/offline/stop.sh
```

Apply after the approval and quiescence steps:

```sh
bash scripts/offline/stop.sh --apply --confirm-no-active-work
```

Mac Finder alternatives are `scripts/offline/stop.command` and
`scripts/offline/uninstall.command`. They preview first and require typing
`STOP` or `UNINSTALL`. Use them only with the commissioned Finder toolchain.
No toolchain provisioning occurs.

The stop controller:

- Serializes against the maintained Hub's startup and other stop/uninstall
  actions for this installed root.
- Validates the root, owner, actual foreground supervisor command and process
  birth identities. A PID file, port or process name alone never authorizes a kill.
- On Mac, verifies the retained Hub/tray LaunchAgent configuration and actual
  running program against this root before unloading either registration.
  This prevents KeepAlive from immediately restarting the stopped Hub.
- Sends graceful TERM only to the verified owned process tree, including
  descendants, and waits up to 12 seconds for termination. It never escalates
  automatically to SIGKILL.
- A private fallback model process launched as a Hub child belongs to that
  tree; independently managed PostgreSQL/Ollama services are not stopped.
- Passively checks the configured listener ports with `lsof`. Unknown listeners
  cause a refusal; they are never killed. Missing/ambiguous port settings or an
  unavailable inspection tool are errors, not an “already stopped” success.
- Returns **STOPPED** only after the scoped tree is gone, owned Mac jobs are
  unloaded and selected listeners are clear.

Stop leaves the Mac login plist files and enabled/disabled policy unchanged.
The normal configured next-login behavior remains. A separately launched
Electron window may remain open; do not assume quitting that window stops the
Hub, and do not kill it by name.

### Restart after stop

**Manual profile:** use the existing `bash scripts/offline/start.sh` once,
then repeat the daily checks.

**Mac automatic-service profile:** stop unloaded the job from the current GUI
session. `kickstart` cannot start an unregistered job. An administrator first
checks the preserved plist's Label, WorkingDirectory, program and saved toolchain
against the approved site card, then re-registers that exact Hub job:

```sh
/bin/launchctl bootstrap "gui/$(/usr/bin/id -u)" "$HOME/Library/LaunchAgents/com.guardianposse.hub.plist"
```

Use this command only for the exact approved label and assigned user. Respect
an intentionally disabled startup policy; do not issue `enable` to override it.
Do not bootstrap the tray service merely to restart the Hub. Wait the site's
startup window and repeat affected daily checks. Next normal sign-in also uses
the preserved commissioned login policy.

## 3. Uninstall — remove startup integration, preserve custody

Administrator approval is required. Preview:

```sh
bash scripts/offline/uninstall.sh
```

Apply:

```sh
bash scripts/offline/uninstall.sh --apply --confirm-no-active-work --confirm-uninstall
```

Uninstall first performs the same scoped stop and its postconditions. On Mac,
it privately copies and verifies the owned login plist files, then removes those
exact files. The completion is **DEACTIVATED_DATA_PRESERVED**.

**This is a data-preserving deactivation/uninstall of startup integration, not
full disk removal or secure erasure.** It deliberately retains:

- The established installation/program folder, dependencies and configuration.
- Database contents, user records, accounts, keys/Keychain credentials and enrollment.
- Audit/evidence chains, receipts, logs, queues, documents and backups.
- Models, codebooks and trained/approved artifacts.
- Shared PostgreSQL, Ollama, Homebrew, Node and pnpm installations/services.
- Existing Pi 1/Pi 2 identities, services and campaign history.
- Network interfaces, DHCP, routes, firewall rules, nginx and gateway ownership.
- Separately installed desktop applications, shortcuts and custom integrations.

Linux foreground installations have no installer-managed Hub login service
covered by this controller; they are stopped and retained. The completion does
not claim removal of an arbitrary system service.

The private startup backups and completion record are under
`.nucleus/hub-control/`. They are local administrative records/checksums, not
signed governance receipts. Restoring a plist is a reviewed reactivation, not
authorization to overwrite a different installation's service.

Because program files remain, an explicitly invoked manual `start.sh` can start
them again. Full retirement needs a separate approved custody plan covering
backup restoration, retention/legal holds, keys, node/relay revocation,
privileged account removal and deletion of independently identified program and
data paths. Do not recursively delete the Hub folder as a substitute.

## 4. Verification and failures

```sh
node scripts/offline/hub-lifecycle.mjs status
```

Status is a **fresh read-only preview**, not a historical shutdown certificate.
Check the reported owned-process count, unknown-listener count and startup
registrations. Check the application's actual reachability separately.

- Exit **0** means a scoped preview or the stated completed action; a preview
  does not mean anything was stopped.
- Exit **1**, `REFUSED_OR_INCOMPLETE`, never means shutdown/uninstall succeeded.
  An earlier unload/stop step may already have completed. Preserve the error
  code and inspect current state before any retry.
- Busy startup/control locks: wait for the original operation or contact the
  administrator. Do not delete lock files.
- A confirmed dead operation can leave a stale lock. After administrator review,
  the same explicitly approved apply command may add `--recover-stale-lock`.
  The old metadata is retained; a still-live or malformed lock is never stolen.
- A stubborn process, wrong root, PID reuse, foreign owner, changed plist,
  unknown listener or missing probe remains blocked. No port-based kill,
  wildcard process kill, automatic force, database reset or networking repair occurs.

These commands stop the **Hub**, not the equipment or remote fleet. Use the
approved Pi/OS shutdown sequence separately. Source and fixture tests do not
establish reboot/stop/uninstall acceptance on the customer's physical Mac.
