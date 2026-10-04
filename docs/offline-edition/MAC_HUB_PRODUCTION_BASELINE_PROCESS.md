# KojieHub / Mac Hub production baseline process

## Operating rule

The operator selected the working Mac as the source of truth and will perform
physical changes through guided, per-step Terminal actions. The operator will
handle any GitHub push afterward. This is not permission for an agent-driven
push or service cutover.

The working Mac Hub is the demo source. Preserve its toolchain, PostgreSQL,
Keychain, Nucleus identities, immutable journals, receipt queues and codebooks.
Do not reinstall over a dirty checkout, switch Wi-Fi or static Ethernet,
activate a codebook, change enforcement policy or start a mission as a diagnostic.

This process extends the existing `install-mac-hub.sh` path. It does not introduce
a competing daemon or replace the installed stack.

### Field-fix rollup

Mac Terminal normally uses zsh. Deliver multi-line Bash maintenance commands
inside an explicit quoted heredoc (`/bin/bash <<'GP_HUB_REVIEW'`, ending with
`GP_HUB_REVIEW` alone on a line). Do not rely on a bare `( ... )` to select Bash.
Use `"${pin}:scripts/offline/start.sh"` for Git object specifications, never
`"$pin:scripts/offline/start.sh"`: zsh interprets the latter as a modifier.
Linux Bash syntax checks alone do not verify the user's interactive shell.

### Bounded awake-supervision migration

**Field execution hold:** Do not rerun the earlier maintenance download or apply
command. The source now handles delayed launchd registration removal, including
registered jobs with no PID, and separates restored configuration from
unverified job recovery after an attempted shutdown. Native target status must
be inspected read-only before another maintenance command is issued. Source
fixtures are not proof of native recovery.

`configure-mac-hub-power.cjs` is a maintenance helper, not a replacement installer.
It accepts only the existing user-owned legacy Bash-direct Hub job, with the
original no-open and keep-running-not-ready arguments. It rejects other launch
chains rather than guessing, installing packages, or overwriting local source.
New all-in-one native installs use the existing shared
`lib/mac-hub-power-profile.sh` policy; regression tests bind both paths to the
same `/usr/bin/caffeinate -is` arguments.

Run inspection first with the service's selected Node. Applying requires
`--apply --approve-hub-restart`, an independently reviewed source commit and
startup SHA-256, and the inspection's exact LaunchAgent SHA-256. Do not run
another installer or edit the source/configuration concurrently. A maintenance
lock also blocks the native installer.

The helper retains a private, verified original plist and candidate in
`Library/Application Support/Guardian Posse/hub-power-recovery-*`. It changes
only ProgramArguments, waits for the old launchd process group to exit, and
checks new-job-owned idle/system power assertions on AC. On failure it attempts
byte-exact configuration recovery without overwriting concurrent changes or
starting a competing process group. `MANUAL_RECOVERY_REQUIRED` means stop,
retain the recovery folder, inspect the current target and request an exact
recovery step; never blindly rerun the change or remove a maintenance lock.
`ORIGINAL_CONFIGURATION_RESTORED_JOB_UNVERIFIED` likewise requires a fresh,
explicit GUI-domain status check; restoring the plist cannot cancel a queued
shutdown request.

Keep the Terminal open until final JSON appears. Its unsigned observation does
not verify Hub/API/Nucleus health, customer release signatures, enforcement or
production readiness. Display sleep remains permitted, and FileVault settings
are not changed: automatic pre-login startup after a locked FileVault reboot
is not provided.

For every Mac field change: retain the pre-change source/configuration
identity, approve the exact operation, observe the result and keep recovery
materials. Integrate only proven changes into the shared native installer or
helper, then verify both KojieHub/Mac Hub and applicable white-label package
delivery. A workspace test or a source-only component archive does not prove
that either delivered installer contains the fix or passes physical acceptance.

## 1. Source custody and GitHub review

The authorized GitHub API inspection found the populated product repository:

`https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform`

Its default branch is `master`. The similarly named `Guardian-Posse-QS`
repository was empty when inspected on 2026-10-04. Do not treat a configured
remote, local tracking ref or an unrelated empty repository as synchronization.
The operator readout and new baseline collector were not on the inspected
default-branch tip. These source changes therefore still need reviewed delivery.

Before transfer, inspect the actual live branch through authenticated GitHub.
Compare its commit ancestry with the source intended for delivery. Obtain
approval for the source of truth, exact transfer scope and destination branch;
the operator previously declined private-review-branch staging. Do not force
push, rewrite the default branch or call the release synced while only a subset
was transferred.
Include installer helpers, operator components/hooks/schemas, API contracts,
their tests and lockfile changes required by that exact source.

The new **Mac Hub baseline source gates** workflow runs source regressions on
pull requests. Its green result is not a Mac hardware measurement, signature
or authorization to publish. Review the exact diff and all other required CI
checks before promoting the source. Capture the approved full Git commit from
the live branch after review. A short SHA or moving branch name is not a pin.

## 2. Preserve the installed Mac before cutover

Use the existing state migration process if moving to a fresh checkout.
PostgreSQL backup/recovery and Keychain custody require separate acceptance.
Keep the old installation intact. The existing migration requires explicit
backup/restore confirmation; do not invent it.

On the physical Mac, run these read-only commands from the reviewed checkout,
with `PIN` set to the independently verified full commit:

```bash
/usr/bin/git status --short
/usr/bin/git rev-parse HEAD
/bin/bash scripts/offline/verify-mac-hub-source-pin.sh "$PWD" "$PIN"
node scripts/offline/check-mac-nucleus-identities.mjs
/bin/bash scripts/offline/check-hub-port-collisions.sh
/bin/bash scripts/offline/verify-hub-ports.sh --quiet
```

Use the same selected Node executable as the working launchd service rather
than changing global Homebrew links. Stock diagnostics use `/usr/bin` and
`/bin` because an interactive PATH can differ from the service's PATH.
Run the wired diagnostic only when testing the separately approved wired path:

```bash
/bin/bash scripts/offline/check-mac-hub-wired.sh
```

Successful Keychain correspondence proves the installed key matches its local
public enrollment record. It does not prove current remote enrollment,
live process possession, effective containment or a signed release.

## 3. Install through the production-baseline profile

Only after approving the target and cutover, use the existing installer:

```bash
/bin/bash scripts/offline/install-mac-hub.sh \
  --production-baseline --expected-source-commit "$PIN"
```

The exact clean checkout is checked before migration or host changes. Normal
installs can now use a source pin without pretending to be migrations.
The pin is included in the installation receipt, and the production-baseline
profile collects an additional private, non-overwriting observation report.

For an approved migration, add the existing `--migrate-from` and
`--backup-restore-confirmed` options with the reviewed old root. For qualified
offline delivery, also use the existing `--strict-offline` mode with locally
available prerequisites. Neither flag proves installed hardware acceptance.

The installer still enforces its required governance receipt gate. Its
`govRnd` acceptance is currently explicitly NOT_READY because installation
does not execute an authorized signed action or verify an owner-bound receiver
acknowledgement. This process does not weaken that gate to make the exit green.

## 4. Repeat baseline observation without reinstalling

Use the existing installation-readiness receipt path as `RECEIPT`, and a new
private output filename as `REPORT`:

```bash
node scripts/offline/verify-mac-hub-baseline.mjs \
  --root "$PWD" --expected-source-commit "$PIN" \
  --receipt "$RECEIPT" --output "$REPORT"
```

The collector runs only source verification on a cloud/Linux host. It does not
run target diagnostics after failed source verification. On an exact clean
Apple Silicon checkout it checks Nucleus key correspondence, configured
listener/LAN probes and the installation receipt. The receipt must match the
source pin and be recently issued; rewriting old linked evidence is prohibited.

**Exit 20 is NOT_READY**, even when these observations pass. Exit 1 means
collection failed. The report is unsigned, observation-only, and cannot grant
production or mission authority. Do not suppress these exits in release gates.
Output creation is exclusive and never replaces prior evidence.

## 5. Nucleus and operator telemetry

Keep NC2 as the lossless baseline. Verify approved input against restored bytes
on the actual local runtime and retain input/output hashes, exact byte counts,
codec fingerprint and duration without retaining the source in telemetry.
Measure full delivered bytes, including packaging and transport overhead.

KojieHub, readiness and mission panels expose the persistent Nucleus readout.
`/hub-governance` is the fuller operator view. Its field factors are reported
per receipt, not aggregate net savings. Expansion is negative savings. An old
receipt cannot become fresh merely because a heartbeat is new. Cloud API
platform data is not physical Mac identity, and local LSOA runtime status is not
desktop GUI presence. Do not bypass owner authentication to populate the view.

PCM/GCQ candidates require owner-approved corpus custody, an independently
reviewed artifact digest and identical-input byte-exact acceptance. Count
codebook delivery, residual corrections and framing. A better reported ratio
does not authorize activation or prove a production improvement.

## 6. SpiderClaw, PCM/RTOS and mission acceptance

SpiderClaw is required for the supported governance installation profile.
Reuse the integrated Mac Hub runtime; do not start a colliding standalone
service. Separate passive monitoring from authorized active operations.

To close end-to-end acceptance, retain and independently verify:

1. Signed release and exact delivered bytes, native architecture, and applicable
   Mac package signing/notarization.
2. Same-target cold start, process restart/reboot and tested recovery.
3. Fresh enrolled hardware identity bound to the correct owner/workspace.
4. Explicit actor authority, current policy, approved bounded mission and
   revocable one-time execution lease.
5. Actual authorized tool-step results plus a completed, denied, failed,
   expired or interrupted terminal outcome.
6. Linked PCM/governance receipts, verified RTOS/on-target evidence within its
   actual proof scope, and a receiver-bound acknowledgement of the retained
   owner-scoped event.
7. Effective cybersecurity enforcement measured on the approved target. Health,
   KeepAlive, a policy flag or a valid hash chain cannot substitute for this.

No process report starts a mission. Mission admission belongs to the existing
governed action boundary after these live prerequisites are revalidated.
Unavailable hardware, unapproved actions, missing signer/receiver evidence and
unmeasured enforcement remain explicit blockers, not skipped passes.

## Done means

The reviewed source is present on the verified live GitHub branch; source gates
pass; exact approved bytes are delivered through the existing KojieHub installer;
the physical Mac passes Nucleus, restart/recovery and role-bound telemetry
acceptance; SpiderClaw has an authorized end-to-end action/acknowledgement;
hardware-bound PCM/RTOS policy admits the separately approved mission.

Until that evidence exists, say **source process built / native acceptance
pending**, not **production-ready** or **mission-start-ready**.