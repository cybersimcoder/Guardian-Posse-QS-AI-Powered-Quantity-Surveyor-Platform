# Guardian Posse — Installation, Operations & Work Instructions

**Document:** GP-OPS-001 · **Revision:** 2.2 · **Issued:** 2026-11-29
**Owner:** System administrator · **Status:** Controlled procedure; target acceptance not performed

## Where to find the complete manual

This Markdown is the controlled assembly source, not the complete offline export.
With the reviewed toolchain and matching approved dependencies already available,
the maintainer generates the complete HTML from the full repository root:

```sh
pnpm --filter @guardian-posse/nucleus-sdk run build
python3 scripts/offline/build-operator-manual.py
```

The SDK must be compiled first because the manual embeds hashes of compiled
helpers. Do not copy `dist` from another checkout or use stale output. Missing
dependencies are a stop, not permission for unreviewed package installation.
Compilation does not start Nucleus, initialize keys or operate services.

Open or save
`generated-artifacts/guardian-posse-operator-manual/Guardian-Posse-Operator-Manual.html`.
It includes the installation engineering reference, daily SOPs, work instructions
and linked contents. The builder displays instructions; it does not execute them.
Retain the complete HTML with the approved source/release for disconnected use.
This documentation-only change does not add the separate workspace's public
manual-download integration or new installation-page buttons.

## Start here — one manual, three levels

This is the single operator starting point for the delivered Mac Hub and its
assigned Pi capabilities. Follow **Part I once for installation and commissioning**,
**Part II every operating day**, and **Part III only for the authorized targeted
action you need**. Do not work through a directory of old exports.

For **standalone Windows or Linux LSOA**, use the
[Windows and Linux desktop work instruction](LSOA_WINDOWS_LINUX_INSTALL.md).
It has its own media, prerequisites, user-level installers, and acceptance
checklist. Do not use the Mac Hub commands for those targets.

This manual replaces earlier standalone installation handoffs as the operator
reading order. Those files remain historical evidence or engineering references;
they are not additional installation steps. Do not delete receipts, retained
source or a working installation while consolidating documentation.

| Level | Purpose | Who uses it | When |
|---|---|---|---|
| Part I — Installation & commissioning | Establish all delivered capabilities in dependency order | Authorized administrator | New installation or separately approved migration |
| Part II — Daily SOPs | Start, inspect, operate, hand over and shut down | Assigned operator | After commissioning; never rerun installation |
| Part III — Work instructions | Perform one bounded action with exact code and evidence | Specifically authorized operator | Only when that action is required |

**Scope:** MacBook Pro decoder Hub, or the same installation family on Mac mini /
Mac Studio; all eleven active Hub frontends; local models; Nucleus;
integrated SpiderClaw; hosted GP_RTOS harness; desktop-agent workflow; existing
Sovereign Pi 1 and pentesting/HaK5 Pi 2. An additional C2 Edge host, standalone
SpiderClaw Pi, replacement OS or other catalogue product needs its own approved
site scope. It is not silently installed.

**Critical readiness distinction:** GP_RTOS hosted-POSIX evaluation is included
below. A signed, continuously running native Mac RTOS service and its accepted
Hub action adapter are separate gates. The reviewed native handoff exposes
verification/staging, not an accepted production-install command. If the site
requires that service, the overall installation remains **BLOCKED** until it is
delivered and qualified. A passing harness must not be substituted for it.

**Commands in this manual are displayed instructions, not remote execution.**
Run Mac commands on the assigned Mac and Pi commands on the assigned Pi.
No installation, scan, enrollment, key creation or service change was performed
by producing this document.

**Existing working Mac under the preservation-first review:** read the
[site-specific plan](MAC_PRESERVATION_FIRST_INSTALLATION_PLAN.md) before any
Part I commands. The portable manual includes it in
[the existing-Mac appendix](#appendix-existing-mac-preservation-first-plan).
Only plan preparation is currently authorized; the command examples elsewhere
in this manual do not grant installation, database, stop/start or cutover authority.

# Part I — Installation & commissioning

## I-00. Pick the installation test and verify the input

**Documentation comparison baseline — 2026-11-29:**
canonical `master` at
[`60a768db45ab794bd3255773e6b65c9b1ef7c76b`](https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform/commit/60a768db45ab794bd3255773e6b65c9b1ef7c76b)
includes the merged Jacob changes from PRs 155 and 156. That hash identifies
the source reviewed for this documentation reconciliation; it is **not an
approved installation pin** or evidence that a Mac contains those changes.
Recheck live source and its exact applicable check results at I-02.

Canonical retained-state installer refusal, opt-in role-specific telemetry
configuration, and the existing native-runtime/audit/CM work instructions are
preserved. A separate workspace has additional QuickStart, platform-controller
and public-download changes; those implementations are not imported by this PR.
Do not assume either source tree's instructions prove feature parity with the
other tree or with the installed Mac.

**Historical readiness snapshot — 2026-11-19:** the
[canonical `master` commit reviewed for this handoff](https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform/commit/c65b42c8301ca8180a6ede61eb4d5e9f44d72b49)
had passing GitHub checks and Vercel status. Recheck the live commit at I-02.
This is source evidence, not an approved installer or a target result.

| Test | Input and instructions | Stop condition |
|---|---|---|
| Read-only source rehearsal | Use the canonical commit review at I-02 and source staging at I-03. Identify the target and any existing Hub state at I-04. Use an unoccupied staging directory and stop before prerequisite provisioning or installation. | Source pin mismatch, unknown service ownership, or any occupied destination. |
| Source-based commissioning rehearsal | Only on a separately approved clean Apple Silicon test Mac, follow I-01 through I-05, then I-07 through I-13. Skip I-06 on a fresh target. For strict offline, use I-05's same-target preparation and reverify the source pin before I-07. | No approved exact commit or target, missing offline prerequisites, or existing Hub state. Do not use the fresh path to migrate a working Mac. |
| Signed package installation test | **BLOCKED — no verified installer download for this handoff.** Obtain the exact package link from the approved release custodian, the independently trusted checksum and signer reference, and the test target approval. Verify the package, notarization staple, and Gatekeeper decision using [the exact final-package validation instructions](https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform/blob/c65b42c8301ca8180a6ede61eb4d5e9f44d72b49/scripts/offline/core-release/PACKAGING.md#exact-final-package-validation) before opening it. | Missing package, trust input, or a failed verification. Do not substitute a preview, an unsigned build, or unrelated release assets. |

Historical packaging review references begin with
[PR119](https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform/pull/119).
Review [native packaging inputs (PR124)](https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform/pull/124),
[first-launch preflight (PR125)](https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform/pull/125),
and [layout checks (PR126)](https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform/pull/126)
as source changes only. These links do not establish their current review state
or supply an approved installer. Do not use these branches as the production install source.
The current AppKit package design places a launcher in `/Applications`; it does
not provision or enroll a fresh Hub. A successful package install and a clean-Hub
commissioning pass are separate results.

On a test failure, save the target OS/architecture, exact source or package
identity, first failing step, and redacted evidence in the private site record.
Leave the test **BLOCKED** or **FAILED**; do not repeat setup, reset identities,
or stop unrelated services to make a check pass. No download or execution
authorization is granted by this section.

## I-01. Establish the site card and change authority

Start **NOT_STARTED**. Use **IN_PROGRESS / PASS / BLOCKED / FAILED** per item.
Only observed, retained results may be marked PASS. Record:

| Site-card field | Required value |
|---|---|
| Change approval, administrator, acceptance reviewer | Named roles and maintenance window |
| Hub asset, architecture, OS and installation mode | Fresh / approved migration / inspection only |
| Approved source | Canonical repository, master, exact reviewed full commit |
| Existing and new runtime roots | Actual absolute paths; not the Terminal directory |
| Database and recovery | Locally identified target, consistent backup and witnessed isolated restore |
| Service and gateway ownership | Existing launchd jobs, nginx ownership and selected ports |
| Local URLs | Actual API origin, Guardian URL, all app URLs, encoder and decoder origins |
| Models and offline mode | Exact model identities, local runtime, permitted external dependencies |
| Identities | Existing encoder, decoder, Pi 1 and Pi 2 public identity references |
| RTOS delivery | Hosted evaluation and native service requirements recorded separately |
| Evidence and support | Private evidence location, rollback owner, operator permissions |

Do not record tokens, private keys, database connection strings or raw environment
files in the card. Fill the detailed daily site card in Part II before handover.

## I-02. Confirm source and approve its exact revision

Canonical source:
`https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform.git`
on **master**. Do not substitute the separate production repository's main.

On the Mac, as the normal installation operator, complete approved Git tooling
and private-repository access. Where GitHub CLI is available:

```sh
gh auth login --hostname github.com --git-protocol https --web
gh auth setup-git
gh api repos/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform/branches/master --jq '{name, protected, sha: .commit.sha}'
```

Review the actual branch protection, exact commit and every page of check runs.
The following review value is public source identity, not a credential:

```sh
printf 'Exact master commit to review: '
IFS= read -r GP_REVIEW_COMMIT
if printf '%s\n' "$GP_REVIEW_COMMIT" | grep -Eq '^[0-9a-f]{40}$'; then
  gh api --paginate "repos/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform/commits/$GP_REVIEW_COMMIT/check-runs" \
    --jq '.check_runs[] | [.name, .status, .conclusion] | @tsv'
else
  printf '%s\n' 'STOP: a full reviewed commit is required.'
fi
```

Do not proceed until the required checks, change scope and exact source are
independently approved. A previous successful commit does not approve today's tip.
Credentials stay in the Mac's approved credential integration, never clone URLs.

## I-03. Stage the reviewed source without activation

Keep this Terminal open. Use a new, unoccupied destination. This code is drawn
directly from the maintained source-staging procedure; it does not run an installer.

{{SOURCE_STAGING_BLOCK}}

Require `SOURCE_PIN_VERIFIED` with the approved commit. Failure is a stop;
a retained directory is not success. Record the verified root and source identity.

### I-03a. Set the coordinates in Mac Terminal

These are non-secret shell variables, not files or directories. No `etc`
directory, `sudo`, Replit environment setting or edit to `.env.offline` is needed.
Use **Terminal on the Mac**, as the normal installation operator, and keep that
same Terminal session open. The source-staging child process does not set these
variables in its parent shell.

| Variable | Value to supply |
|---|---|
| `GP_SOURCE_ROOT` | Actual absolute path to the separately staged and verified **new** full Git checkout. |
| `GP_APPROVED_COMMIT` | Independently reviewed and approved full 40-character source commit. Reading HEAD or copying the comparison hash in I-00 does not approve it. |
| `GP_OLD_ROOT` | Actual absolute path to the existing runtime, confirmed from its service/listener observations. Required only for migration; different from the new source root. |

Run each applicable line separately, answer its prompt, and press Return before
running the next line. Supply actual values, not the prompt text:

```sh
printf 'Verified NEW checkout absolute path: '; IFS= read -r GP_SOURCE_ROOT; export GP_SOURCE_ROOT
printf 'Independently APPROVED full commit: '; IFS= read -r GP_APPROVED_COMMIT; export GP_APPROVED_COMMIT
printf 'Confirmed EXISTING runtime absolute path, migration only: '; IFS= read -r GP_OLD_ROOT; export GP_OLD_ROOT
```

`export NAME="value"` is the equivalent assignment syntax; do not put spaces
around `=`. Use an absolute path or `"$HOME/..."`; a quoted `"~/..."` does not
expand to the home directory. These exports are temporary session settings;
opening another Terminal does not automatically restore them. Do not persist
migration coordinates in `.zshrc`, commit them, or use this procedure for secrets.

Display only these non-secret coordinates and inspect the selected Git checkout:

```sh
printf 'New source: %s\nApproved commit: %s\nExisting runtime: %s\n' "${GP_SOURCE_ROOT:-NOT SET}" "${GP_APPROVED_COMMIT:-NOT SET}" "${GP_OLD_ROOT:-NOT SET}"
git -C "${GP_SOURCE_ROOT:?Verified new checkout required}" rev-parse --show-toplevel HEAD
```

The Git output must identify the intended new checkout and approved commit.
It is metadata, not source cleanliness, inventory verification or installation
approval. If a ZIP download reports “not a git repository,” stop; do not run
`git init` to manufacture provenance. Use the complete reviewed Git staging
procedure. `${NAME:?message}` in later commands stops an unset/empty variable;
it does not validate the value, grant approval or verify recovery.
Clear a superseded pin with `unset GP_APPROVED_COMMIT`, then independently review
the replacement. Do not silently adopt a newly advanced master.

Before target promotion, the reviewed change also passes the Linux source gate
in **WI-QUAL-01** through the normal protected pull request. That gate does not
replace the Mac and Pi qualification steps below.

## I-04. Prepare recovery and distinguish fresh from migration

**Fresh** means no working Hub services or state to adopt, not merely a new
directory. An operational Mac must follow the migration branch.

On macOS, plain `install.sh` stops when the selected checkout contains a retained
`.env.offline`, `hub-info.env`, `.guardian-posse`, `.nucleus`, or `.spiderclaw`
marker, including a directory or dangling link, rather than falling through to
generic installation. This guard does not search the whole computer; a clean
checkout does not establish that the Mac is fresh. Explicit repair remains a
separate maintenance path, not migration approval.
A new clone or a successful source build does not prove that the browser's
URL reaches that clone: confirm the active service root, gateway destination and
delivered UI identity before accepting a visual update. Do not clear caches,
restart services or replace a gateway on the assumption that it is the cause.

For an existing Hub, inventory its actual listeners, launchd jobs, gateway,
database, external custody, models, Nucleus credentials, receipts and Pi bindings.
Retain an approved consistent database backup and witness an isolated restore.
File migration does not back up PostgreSQL.

### I-04a. Fresh database backup on an existing Mac

1. Obtain backup-only approval separately from restore or installation approval.
   Bind the current API working directory, observed cluster/database fingerprints
   and exact server version. A client version does not establish the server
   version. Do not upgrade a working database to satisfy an old procedure.
2. Use the reviewed pinned-backup handoff for the observed server profile.
   Retain same-major dump/restore tools with matching actual versions and the
   existing selected Node, services and database. Missing tools, safe ACLs,
   protected storage or free space are stops, not repair permission.
3. Confirm exclusion of the private recovery folder from cloud sync and external
   export before consenting to local backup. This is operator attestation,
   not independent enforcement evidence. Keep archives, schema-review material
   and private receipt contents out of chat, Git and releases.
4. Retain the new private directory and sanitized unsigned receipt. Never
   overwrite an older backup; preserve partial files on failure.
5. Readability and matching hashes do not establish recoverability. Review the
   executable archive schema, obtain separate isolated-restore approval and
   witness restoration into an approved isolated target before recovery
   acceptance. Cluster roles, application files, models and signing keys remain
   separate recovery scopes.
6. `--backup-restore-confirmed` is an operator attestation, not a backup or
   restore operation. A receipt that says archive review pending or restore
   not tested cannot satisfy it. Backup completion does not authorize schema
   changes, migration, startup, downtime or production acceptance.

For a retained archive whose executable schema still requires private review,
use the targeted [Mac archive consolidated read-only review](MAC_ARCHIVE_CONSOLIDATED_REVIEW.md)
work instruction. Its lexical inventory never grants restore or recovery approval.

Preview from the newly verified source:

```sh
printf 'Confirmed existing Hub absolute runtime root: '
IFS= read -r GP_OLD_ROOT
perl "${GP_SOURCE_ROOT:?Verified source root required}/scripts/offline/migrate-mac-hub-state.pl" \
  --source "${GP_OLD_ROOT:?Confirmed existing root required}" \
  --destination "$GP_SOURCE_ROOT" \
  --expected-source-commit "${GP_APPROVED_COMMIT:?Approved commit required}"
```

Occupied old services may be preview blockers. Do not cut over yet, delete
readiness markers or rotate identities. Record database compatibility and the
tested old-service/file/database recovery plan.

## I-05. Provision prerequisites and choose connected or strict-offline installation

The normal online installer provisions supported missing prerequisites using
native approval dialogs and scoped qualified tools. Reuse compatible tools;
do not globally relink Node or replace an unknown database service.

For disconnected installation, first run connected preparation on the **same
target Mac**, using the selected model identity consistently:

```sh
(cd "${GP_SOURCE_ROOT:?Verified source root required}" &&
  /bin/bash scripts/offline/prepare-mac-hub-offline.sh)
```

This prepares toolchain, package and model caches and may provision/start
prerequisites. It is not source-only staging, transferable signed media,
database enrollment or Hub commissioning. Repeat source verification afterward:

```sh
bash "${GP_SOURCE_ROOT:?Verified source root required}/scripts/offline/verify-mac-hub-source-pin.sh" \
  "$GP_SOURCE_ROOT" "${GP_APPROVED_COMMIT:?Approved commit required}"
```

A cold disconnected target with missing prerequisites stays BLOCKED. Runtime
offline operation does not mean model provisioning and source delivery occurred
without a separately approved preparation path.

## I-06. Stop only the confirmed old Hub during approved migration

Fresh targets skip this step. On an existing Hub, first quiesce work and review
the lifecycle preview:

```sh
/bin/bash "${GP_SOURCE_ROOT:?Verified source root required}/scripts/offline/stop.sh" \
  --root "${GP_OLD_ROOT:?Confirmed existing root required}"
```

Only after approved recovery preparation and confirmation of no active work:

```sh
/bin/bash "${GP_SOURCE_ROOT:?Verified source root required}/scripts/offline/stop.sh" \
  --root "${GP_OLD_ROOT:?Confirmed existing root required}" \
  --apply --confirm-no-active-work
```

Require a recognized, scoped stop and unloaded old Hub/tray jobs. An unknown
legacy service is a hold. Do not kill nginx, clear unrelated listeners, uninstall
shared PostgreSQL/Ollama or erase the old source.

## I-07. Install the complete Hub once

These commands mutate the Mac, can change database schema, and can register and
start services. Run as the regular installation operator with explicit approval.
Choose exactly one path:

**Fresh online target:**

```sh
(cd "${GP_SOURCE_ROOT:?Verified source root required}" &&
  /bin/bash scripts/offline/install.sh --production-baseline --with-isabelle \
    --expected-source-commit "${GP_APPROVED_COMMIT:?Approved commit required}")
```

**Approved existing-Hub migration:**

```sh
(cd "${GP_SOURCE_ROOT:?Verified source root required}" &&
  /bin/bash scripts/offline/install.sh --full-hub --production-baseline --with-isabelle \
    --expected-source-commit "${GP_APPROVED_COMMIT:?Approved commit required}" \
    --migrate-from "${GP_OLD_ROOT:?Confirmed existing root required}" \
    --backup-restore-confirmed)
```

For a prepared disconnected target add `--strict-offline` to the applicable
command. There is no implicit online fallback. The backup flag is an operator
attestation, not a backup/restore operation.

The critical-stack commands above explicitly require the proof gate. Before
installation, run `node scripts/offline/audit-first-install-coverage.mjs`
from the reviewed source and follow
[the critical-stack commissioning checklist](FIRST_INSTALL_CRITICAL_STACK.md).
Source coverage does not establish live sessions, signed release media,
receipt acceptance or native RTOS service operation.

The critical `--production-baseline` profile enforces the Isabelle gate even
without an explicit proof flag. Complete **WI-FORMAL-01** preparation before
installation. The `--with-isabelle` in the commands also documents the
requirement for pre-staged Isabelle2024
and successful four-session kernel plus SMT checks; it never downloads the
toolchain. For disconnected use, those assets must already be present.

For non-production evaluation without that option, the lightweight check explicitly audits all ten selected
theory sources and runs SMT; it does not invoke Isabelle even if installed.
That source-only result is not kernel verification or physical acceptance.

The production-baseline profile requires the complete selected-source Hub frontend inventory rather than
silently accepting an inherited core-only setting. The following inventory is
generated from the maintained transport checker, not a separate hand-typed list.
Ports are checker defaults: record actual commissioned configuration and
explicitly reconcile custom application listeners.

{{HUB_APPLICATION_INVENTORY}}

Installed web destinations do not establish customer workflow acceptance.
Calculator applications supply tools; Guardian Posse is not being described as
providing professional project controls services.

## I-08. Confirm core startup, models, identity and application state

The Mac installer attempts native service startup. **Never start a second
supervisor**. For the automatic profile, use its reviewed registered service.
Re-registration after unloading requires the maintained lifecycle procedure;
`kickstart` cannot register an absent job.

Only for an explicitly commissioned manual profile, with the automatic service
not loaded:

```sh
(cd "${GP_SOURCE_ROOT:?Installed verified root required}" &&
  /bin/bash scripts/offline/start.sh)
```

Record actual API/UI ports, Node/pnpm executables and local database. Do not
assume nginx on 8080 is the API. Verify approved local model availability,
offline inference, local account scope, role denial, and representative
save/reload against retained customer records. Do not auto-create demo records.

The LSOA public product page is not the native desktop executable. Require the
approved native package, local IPC/model behavior and protected-workflow
acceptance; a source development launch is not a signed-release substitute.

## I-09. Commission Nucleus and integrated SpiderClaw

Use **WI-NUC-01** to inspect existing public credential bindings. Use
**WI-NUC-02** only for approved missing fresh identities, not as a repair shortcut.
Review encoder and decoder enrollment separately under the correct owner.
Do not join local and cloud ownership merely because account emails match.

Use **WI-NUC-03** for field health and the explicitly approved roundtrip.
Require both preserved role identities, fresh owner-bound signed observations,
exact-byte restoration, receiver acknowledgement and retained receipt verification.

Integrated SpiderClaw is required and supervised under the Hub profile.
Start with **WI-SC-01** below. It separates the integrated Mac path from a
dedicated Linux collector and the Windows native service path.

Do not load a codebook just because its digest can be computed. Follow
**WI-NUC-04** for independent approval and exact-artifact checks.

### WI-SC-01 — Check, install through the approved path, then verify

**Purpose:** Commission SpiderClaw for approved evidence collection. Do not
start scans, remediation, or network changes as a setup test.

1. **Pick the host and run the read-only check.**
   - **Existing Apple Silicon Mac Hub:** keep the integrated service. From
     the existing Hub checkout run the loopback preflight below using the
     confirmed port of the Hub's local HTTP API (not a guessed or hosted
     port). Do not run the standalone installer on this Mac.
   - **Dedicated Linux x86_64 or ARM64 collector:** download the approved
     kit and verify its outer digest against the separately supplied
     release record. Extract the whole kit and run
     `bash install-spiderclaw.sh --verify-media` without sudo. No install
     or service start occurs. Never reuse Sovereign Pi 1 or pentesting
     Pi 2 as the new collector.
   - **Windows x86_64:** use Windows PowerShell and the
     [native Sovereign Package procedure](../offline-deployment/SOVEREIGN-PACKAGE.md#linux-and-windows-support-boundaries).
     Select `spiderclaw` and begin with `-PlanOnly`. Windows needs the
     separately approved native runtime and service controller; the Linux
     kit and Windows LSOA desktop ZIP are not substitutes. Stop if either
     runtime or proof of its provenance is missing.

   ```sh
   node scripts/offline/collect-mac-hub-live-preflight.mjs --port "${GP_CONFIRMED_HUB_HTTP_PORT:?Set the confirmed local HTTP Hub port}"
   ```

2. **Use the existing installer, not a second startup stack.**
   - On a new Mac use the maintained Hub installation in Part I. On an
     existing Mac, the [integrated Hub procedure](../../scripts/offline/mac-hub-spiderclaw-activation.md)
     checks the running installation without replacing it.
   - On a new dedicated Linux host, or on Windows with approved native
     media, follow the [Sovereign Package procedure](../offline-deployment/SOVEREIGN-PACKAGE.md)
     in offline mode with `spiderclaw` selected. Review the plan, intended
     service identity, local dependencies, assigned listener and owner
     before the privileged maintenance step. An occupied listener, service
     unit, or prior role state is a stop condition, not permission to
     overwrite it. Staging or skipping start is **NOT_READY**.
3. **Record the checks separately.** Record target OS/architecture, source and
   archive digest, release-signing evidence as applicable, service identity and
   boot enablement, local API and configured model status, and the installed
   governance adapter and mapping revision. Use one approved synthetic
   observation to verify the owner-bound local receipt and its terminal
   outcome. A queued transfer is not receiver acceptance. Record restart
   and reboot behavior only in an approved maintenance window. Without
   those observations, keep the affected acceptance rows open. Neither
   a healthy service nor a mapped receipt establishes a CMMC finding.

## I-10. Qualify the RTOS harness, then assess the native-service gate

Run **WI-RTOS-01** on the Mac after toolchain and API setup. It inspects the
Mac SDK context and performs the hosted evaluation in temporary storage.
Retain the exact source, target, compiler/SDK and observed result.

If only source is available, first use **WI-RTOS-00** to build and prepare a
Mac release candidate. A Linux release archive cannot be substituted for it.

The harness source is `native/gp-rtos-harness`; the separately attributed
FreeRTOS kernel is its scheduler dependency. The Linux/Pi Makefile supports
`make run`, but the Mac path must use the Mac-specific checker with SDK selection.
Do not introduce Linux package-install commands on the Mac.

For an independently approved signed Mac candidate use **WI-RTOS-02** to verify
and stage, not activate. If required native signatures, service integration,
Hub adapter or physical acceptance are absent, record BLOCKED here. Do not
claim five hosted roundtrips prove hard-real-time timing, launchd operation,
hardware isolation or accepted production governance.

## I-11. Verify assigned Pi capabilities without replacing their identities

**Pi 1:** retain the Sovereign role and existing Ed25519 identity. Use
**WI-PI1-01** to verify its installed agent and local observation, then require
fresh owner-bound Hub receipts and sequence continuity. Preserve queued offline
receipts and distinguish historical replay from current presence.

**Pi 2:** retain the pentesting/HaK5 role and independent credentials. Use
**WI-PI2-01** to check scan readiness, **WI-PI2-02** to register/read bounded
engagement authority, and **WI-PI2-03** for authorized task execution and stop.
Ready at boot means **start when the consultation is approved**, not scan on boot.

For a separately approved fresh ARM64 Pi 2, the source installer is
`scripts/spiderclaw-pi/install-pentest-pi.sh`. It changes packages, units and
local configuration; do not run it on a working Pi just to clear a dashboard.
Pi 1 enrollment, Pi 2 authority and a third SpiderClaw role are never interchangeable.

## I-12. Accept every required capability or retain a visible hold

Run the transport check from **WI-HUB-01**, then independently witness:

| Capability group | Required evidence |
|---|---|
| API, database and eleven active frontends | Actual listeners, correct applicable local identity, protected-action denial, representative save/reload |
| Local AI | Approved model identity, offline inference, unavailable-model behavior and no unapproved cloud fallback |
| Nucleus | Distinct retained keys, approved enrollment, roundtrip, accepted signed receipts and continuity |
| SpiderClaw / governance | Actual installed supervision, supported action adapters, bounded approval and terminal outcomes |
| Hosted GP_RTOS | On-Mac SDK/build context and retained hosted test result |
| Native RTOS service, if required | Trusted signed release, installed service/adapter and target-specific acceptance; otherwise BLOCKED |
| Native desktop agent | Package trust, local execution, protected workflows and approved native startup |
| Pi 1 | Existing owner/key, local observations, fresh signed Hub evidence and offline/reboot recovery |
| Pi 2 | Ready toolset, scoped live authorization, actual approved execution and returned terminal evidence |
| Recovery | Cold start, sign-out/sign-in or reboot, outage/replay, backup/restore and controlled rollback witness |

Record PASS / BLOCKED / FAILED per required capability with reviewer and retained
evidence. No installer exit, page, heartbeat or CI result is an all-capabilities
acceptance verdict. Keep unaffected visibility available while isolating failed
actions unless the incident plan requires broader isolation.

On failure preserve logs and source identity. Stop only the recognized new runtime.
Recover the old service registration, compatible database and retained custody.
Switching code directories back is not database rollback. Never run two writers.

## I-13. Issue the operator handover

Approve the daily site card, startup method, commissioned bookmarks, delegated
recovery permissions and work-instruction permissions. Record outstanding gaps
with owners and restrictions. Part II begins only after the applicable acceptance
and operating authority exist.

# Part II — Daily operations SOPs

This part is reused directly from the maintained daily operating procedure.
Its site card and restrictions remain binding. It does not authorize installation,
model downloads, key changes or active Pi 2 scans.

{{DAILY_OPERATIONS}}

# Part III — Tool-specific work instructions

## Audit signing qualification — targeted CMMC work instruction

Follow this only under the existing approved site/change authority. Preparation
does not authorize key generation, service activation, Pi enrollment or downtime.
WI-HUB-04 below covers the existing audit-evidence review; WI-SIGN-01 and its
follow-ons cover the separately scoped release-signing observations.
A complete audit-signing qualification procedure is not included in this source
candidate. Its reviewed procedure and actual target evidence remain required;
neither source tests nor this manual grant audit-signing execution authority.

## How to use a work instruction

Read its **host, authority, prerequisites, commands, expected evidence and stop
conditions** before running anything. A missing site-card value is a stop, not
permission to use a remembered port or invent a credential. Use the installed
qualified Node toolchain. Commands below do not set interactive zsh `path` or
change global shell error options.

Reuse `GP_SOURCE_ROOT` only for the verified installed root. Set plain coordinates
from the approved site card; these are not secrets:

```sh
printf 'Installed verified absolute root: '
IFS= read -r GP_SOURCE_ROOT
printf 'Commissioned API port: '
IFS= read -r GP_API_PORT
printf 'Commissioned Guardian UI port: '
IFS= read -r GP_GUARDIAN_PORT
printf 'Commissioned API origin, scheme and port only: '
IFS= read -r GP_API_ORIGIN
```

Where authenticated curl is needed, the administrator supplies an existing
private, owner-only curl configuration through the site's secure process.
It must target the approved service with the correct credential type. Never
type a token into a command argument, export it into this manual, print the
configuration, use verbose curl, or reuse another role's credentials.

## WI-HUB-01 — Check application transport

**Host:** Mac Hub. **Authority:** delegated read-only checks.
**Prerequisites:** commissioned root and actual API/Guardian ports.

```sh
node "${GP_SOURCE_ROOT:?Installed root required}/scripts/offline/check-full-hub-links.mjs" \
  --api-port "${GP_API_PORT:?Commissioned API port required}" \
  --guardian-port "${GP_GUARDIAN_PORT:?Commissioned UI port required}"
```

**Expected:** individual results for API and eleven active frontends. AUTH_REQUIRED
means a protected destination, not accepted user access. HTTP_AVAILABLE is
transport only. The checker uses its listed defaults for other apps; custom
listeners require separately reconciled checks.
**Stop:** wrong identity, failed required app, redirect or unexpected listener.
Do not reinstall or free ports.

## WI-HUB-02 — Rehearse offline source builds before signing

**Host:** Linux review sandbox, never the working Mac. **Authority:** isolated
source builds and disposable test databases only; no installation or activation.

1. Run `node --test scripts/offline/test-rehearse-full-hub-offline-build.mjs`.
2. Run `node scripts/offline/rehearse-full-hub-offline-build.mjs`. This copies
   build inputs into a new private ignored staging directory, reuses the existing
   qualified pnpm 10.26.1 and cached dependency store, requires a frozen offline
   install with hooks disabled, and builds the SDK plus all active frontends in
   local/loopback mode. It does not replace the sandbox's frontend outputs.
3. Preserve the report and per-app byte inventories. A missing cached package,
   source input, required frontend or changed workspace input is a failure.
   Do not rerun with downloads enabled merely to obtain a passing offline result.
4. Separately run `pnpm test:catalog-baseline` with the prepared Linux 15.18
   fixture. Full API regression tests also create their own disposable cluster
   and private Unix socket; select the exact fixture binaries on the review
   runner when qualifying against 15.18. Neither test uses the Mac database.
5. Compare source inventories, declared native build settings, packaged runtime
   files, schema/bootstrap behavior and representative create/save/reload,
   account/role denial, model-unavailable and restart/recovery workflows.
   Source/build or transport success alone does not complete this step.
6. Freeze the reviewed unsigned candidate only after its software checks pass.
   Signing/notarization follow when the release authority's Apple account is
   ready. Re-inventory and reverify the resulting signed deliverables; signatures
   do not make an untested workflow pass.

**Expected:** eleven independent frontend build results and explicit remaining
gates. This is cache-assisted Linux compilation, not a cold disconnected Mac
installation, physical WAN-disconnection test, customer-source export or native
runtime acceptance. Standard Node network calls are blocked during the build;
this is not OS-level zero-egress enforcement or a hostile-code sandbox.
Keep browser cloud dependencies and unsupported local adapters visible.

**Stop:** any failed step, wrong source/tool identity, missing cached dependency
or changed source. Preserve the failed stage. Do not alter existing Mac state,
customer databases, Nucleus keys or Pi roles to make a sandbox test pass.

## WI-HUB-03 — Qualify saved air-monitoring readback and review interrupted uploads

**Host:** the existing native Mac Hub, with its qualified Node/pnpm toolchain and
the same installed source, `.env.offline`, local PostgreSQL and persistent
air-monitoring directory as the running service. No source update, database move,
global installation, restart or deletion is authorized by this instruction alone.
If a different approved environment file is used by the service, use that exact
file instead. Existing exported variables override Node's `--env-file`; stop if
the terminal's configuration differs. Do not print credentials or copy them into
commands. Do not force local mode against a hosted database to make a check pass.

**Authority:** readback requires the site's authorized installation operator.
Service restart/reboot needs the separately approved maintenance window.
`--apply` cleanup needs explicit approval to delete only the expired, unretained
staging/pending bytes described below. These privileged shell commands are not a
browser API or a grant of access to another customer's installation.

### A. Preserve a before-restart baseline

Keep the same authenticated project session throughout the original-workbook
save. A missing session stops reservation. If the session token changes while a
step is pending, the browser stops before the next step and reports the save as
unconfirmed, including when completion may already have committed. Sign back in
and inspect saved history before retrying; this guard does not undo a dispatched
write, reconcile an unknown completion, or synchronize local and hosted storage.

1. In the existing project workspace, save a disposable or site-approved workbook
   and its unapproved calculation draft. Confirm its saved history entry.
2. Obtain its actual project number and upload UUID from that entry's API/history
   record. Use a private persistent directory for the baseline, outside temporary
   folders and source-build output. No customer workbook is made public.
3. From the verified installed root, enter the actual values when prompted:

```sh
printf 'Actual air-monitoring project number: '
IFS= read -r GP_AIR_PROJECT
printf 'Actual retained upload UUID: '
IFS= read -r GP_AIR_UPLOAD
printf 'New private persistent baseline filename: '
IFS= read -r GP_AIR_BASELINE
cd "$GP_SOURCE_ROOT" &&
pnpm --filter @workspace/api-server exec node --env-file="$GP_SOURCE_ROOT/.env.offline" --import tsx ./scripts/check-air-monitoring-restart.ts --capture --project-id="$GP_AIR_PROJECT" --upload-id="$GP_AIR_UPLOAD" --checkpoint="$GP_AIR_BASELINE"
```

Expected evidence is `baseline-retained` and an exclusively created `0600`
checkpoint containing identifiers, complete source/calculation hashes,
storage-root scope, time and platform—not raw workbook bytes or credentials.
An existing baseline is never overwritten. A failed check is a stop, not
permission to replace saved files or change their hashes.

### B. Witness the separately approved restart, then compare

1. Record the approved Hub asset, source pin, operator/reviewer, maintenance
   window, actual service restart command and its observed terminal outcome in
   the site change record. Use only the existing accepted supervisor procedure;
   this readback tool never stops or starts a service.
2. Once the Hub is back, reopen project history and download/reopen the same
   saved original and calculation. Then run a fresh process against the baseline:

```sh
cd "$GP_SOURCE_ROOT" &&
pnpm --filter @workspace/api-server exec node --env-file="$GP_SOURCE_ROOT/.env.offline" --import tsx ./scripts/check-air-monitoring-restart.ts --verify --checkpoint="$GP_AIR_BASELINE"
```

3. Retain its output in the site's private change-evidence store. A passing
   `readback-verified` result requires matching complete original bytes,
   canonical calculation contents, configured storage-root scope, OS and
   architecture. Changed or missing files fail; no fallback copy is substituted.
   The draft remains **unapproved**.
4. Mark service-restart acceptance only when the separately witnessed restart,
   fresh-process readback and browser reopen all passed on this Mac. A reboot
   requires its own approved/witnessed reboot and another readback. The JSON
   deliberately reports `managedHubRestartWitnessed=false` and
   `operatingSystemRebootWitnessed=false`: it cannot independently witness either.
   A Linux/cloud test, matching checksum or a new process ID is not physical-Mac
   restart/reboot acceptance, a signature or a backup/restore qualification.

### C. Review interrupted uploads without touching saved reports

Use the same installation configuration. First inspect a single project's
bounded dry-run:

```sh
cd "$GP_SOURCE_ROOT" &&
pnpm --filter @workspace/api-server exec node --env-file="$GP_SOURCE_ROOT/.env.offline" --import tsx ./scripts/cleanup-air-monitoring.ts --project-id="$GP_AIR_PROJECT"
```

The default minimum age is **24 hours**, well beyond the one-hour reservation
window. `--older-than-hours=N` may increase that age but cannot lower it below
24. Batches default to 50, with an absolute cap of 100. Inspect `truncated`,
candidate UUIDs, mode and scope; a dry-run performs metadata eligibility checks,
not a guarantee that storage identity/shared-reference checks will pass.

Only after explicit site approval for those expired unretained bytes, add
`--apply` to that same command. It commits cleanup intent, pins the source
identity/generation and rechecks under locks before deleting. It preserves:

- Every retained original, saved calculation and report.
- Active reservations, other projects and other storage modes.
- Every final hosted object, including an unindexed final copy left by an
  interrupted completion.
- Database history: success leaves an `expired-cleaned` tombstone; failures leave
  bounded error codes and retryable state.

`skipped` means a concurrent operation held a lock or the state changed; it is
not a successful deletion. `failed`/`protected`, changed files/generations,
symlinks, shared staging references, unavailable storage or an uncertain outcome
require review. Repeat dry-run before retrying. Never manually delete a final
object or a saved report to clear a maintenance warning. There is no automatic
purge, unindexed-object sweep, retention expiry or local/cloud synchronization.

**Configuration-management checklist:** retain the source pin and toolchain,
actual installation/environment/storage scope, before/after checkpoints, all
failed checks, restart/reboot authority and witnessed result, browser reopen
result, cleanup dry-run/approval/apply results and unresolved gaps. Lifecycle
tombstones and SHA-256 checks are not signed authority or certification.

## WI-HUB-04 — Review root audit evidence and the existing time reference

### Approved native operational log evidence

**Scope:** Built collector; cloud/source checks are not physical-Mac qualification.
This subsection authorizes no restart, configuration move or Pi access on its own.

1. On the installed Hub, use the existing device-bound installation-owner session.
   Open **Audit & Evidence → Approved native Hub logs**. Confirm the installation
   ID and log directory match this installation's approved configuration record.
   A cloud login, matching email or ordinary local login does not supply this
   approval authority. If the existing owner pin is unavailable, preserve that
   gap and use the established owner recovery process; do not create a new key.
2. Review each fixed source and approve only the needed operational sources.
   Collection omits raw messages, credentials, request/model content and free
   text; retain only operational projections, file identity and byte positions.
   Missing sources are allowed to remain missing. Do not substitute arbitrary
   paths, symlinks, rotated backups or remote Pi files.
3. Select **Collect approved logs once**. Review received batches, stored checksum
   readback, offsets, remaining bytes and the latest retained coverage manifest.
   A missing/unsafe source, quota stop, incomplete line or rotation-loss gap is
   not a successful empty source. A matching checksum is not a source signature.
4. Create a new evidence archive, verify its stored-file readback, and preserve
   its gaps. Only the latest 20 batches/attempt manifests are included. Hard
   bounds are 100 retained batches and 100 attempts per account; at quota, stop
   for authorized retention review. Do not delete evidence or reset cursors to
   hide a backlog. Revocation stops future collection but retains prior evidence.
5. **Separate target acceptance, initially NOT QUALIFIED:** under an independently
   approved maintenance window, record installation/source pin, owner scope,
   source file identity, cursor and retained batch digest before an authorized
   Hub restart. After the actual native runtime restarts, reopen this page,
   confirm prior batch digest/readback and approval persistence, then collect
   again. Confirm unchanged files resume without duplicate offsets; replaced
   files report an explicit gap. Preserve a new archive/readback and the actual
   before/after target evidence. Do not restart a working Hub merely to satisfy
   a cloud test. Fresh-module PostgreSQL tests are not this restart witness.
6. Keep separate dispositions for UI access, consent/revocation, retention,
   cursor continuity, archive readback and physical restart. Pi file collection,
   remote transport admission, power-loss survival and complete-history claims
   remain outside this adapter. Existing Pi-forwarder success does not qualify
   them here.

Detailed storage and failure semantics: `docs/audit-evidence-storage.md`.

### Existing authoritative time reference

**Host and authority:** the actual installation API host; read-only review by the
authorized operator. A cloud/API observation does not establish the Mac/Pi state.
No time-service change, server selection, privileged command, reboot, key creation
or clock correction is authorized by this instruction alone.

1. Open **Audit & Evidence** from the main navigation or Settings. Review account
   logs, AUR receipts and audit streams. Verify eligible account-exclusive audit
   streams; preserve unsigned/missing-key, scope-denied, failed and capped results.
   A keyed AUR label is not a complete AUR-chain verification.
2. Review clock **scope**, configured reference, synchronization report, measured
   offset if available and observation time. Local display time is useful, but
   does not replace an authoritative reference. See official CMMC
   **AU.L2-3.3.7**, not a presumed cloud-provider NTP pass.
3. Retain the current clock observation, including an honest unknown or failure.
   Confirm it reopens and that its completion audit event was recorded; otherwise
   retain the event gap. Include the record in a new saved evidence archive.
   Prior receipts are not retroactively authenticated by this later observation.
4. On the Mac, have the site administrator review the **existing** Date & Time
   settings and time-server configuration through the approved administrative
   procedure. Enabled automatic time does not by itself prove a current offset
   or successful synchronization. Obtain actual daemon/synchronization evidence
   and source acceptance under the site's approved procedure.
5. When no authoritative source has been approved, record **unspecified** and
   obtain the site decision. Do not choose a public server, force local mode,
   replace a working reference, change the clock or elevate the API process to
   turn an unknown status green.
6. Keep clock source/approval, synchronization evidence, offset/freshness policy,
   audit-stream verification, external head anchors and CMMC assessment review as
   separate checklist items. Formal review belongs to AI Governance Evidence;
   a checksum, timestamp, daemon report or valid HMAC chain is not certification.

**Configuration-management evidence:** retain the actual host/platform/scope,
approved source and approval record if one exists, current and retained clock
observations, collection/permission gaps, chain verdict and bounds, archive hash,
and independent review. Physical target acceptance remains pending until
witnessed on that target.

## WI-SIGN-01 — Observe the existing MacBook signing prerequisites

**Release-engineering supplement:** the [two core packaging paths](../../scripts/offline/core-release/PACKAGING.md)
assemble pinned, reviewed inputs into the exact Mac PKG and Pi fleet-kit
candidates. They do not replace this manual, activate the Hub/Pis, create
signing identities, notarize, publish, or establish release acceptance.

**Host:** the MacBook Pro holding the existing Apple signing identity.
**Authority:** read-only local observation only. No signing, key export, trust
repair, credential lookup, notarization submission, provisioning or installation.

1. Keep the working Hub, certificates, keys and Keychain trust unchanged. Use
   an approved, separately staged copy of this utility and an existing Node.js
   20+ executable. This new utility is not assumed to exist in an older installed
   Hub. Transferring reviewed source is separate from executing it.
2. From that reviewed source directory, run:

   ```sh
   node scripts/offline/core-release/mac-signing-preflight.mjs
   ```

3. Retain the JSON report. It deliberately omits identity names, certificate
   hashes, filesystem paths and credentials. Do not append raw Keychain output.
4. Interpret exit 0 as local prerequisites observed, **not signing capability or
   release readiness**. Exit 1 means prerequisites are incomplete/unknown;
   exit 2 means unsupported host/Node or unsupported arguments. Zero identities
   does not establish that a certificate is absent or authorize replacement.
5. Review the holds before separately authorizing an actual signing test,
   secure timestamp, notarization, stapling and exact-artifact verification.
   The Installer identity is enumerated under basic Keychain policy only;
   actual Installer-purpose signing remains untested. A selected tool path is
   not evidence of Apple account access. ARM64 describes the Node process,
   not independent hardware identity or timing qualification.

**Configuration-management evidence checklist:** record the reviewed source
revision and this utility's SHA-256; operator-reviewed host and time; returned
status and unresolved prerequisites; `releaseReady: false`; existing identity
preservation; and signing, submission, key export, trust changes and installation
all `NOT_PERFORMED`. The tool itself intentionally writes no report file.
Its discovery commands have bounded time/output; it does not test credentials
or make a network probe. Apple tools may still perform their ordinary internal
OS bookkeeping; this is not a sandbox or a zero-egress attestation.

**Stop:** unsupported Node/host, failed probes or any unexpected credential
prompt. No automated certificate import, key recreation, “Always Trust” change,
Hub restart or source update is a corrective action authorized by this check.

## WI-SIGN-02 — Verify a disposable signature and secure timestamp

**Host:** separately approved Apple Silicon MacBook signing machine.
**Authority:** explicit permission to compile and sign one disposable probe and
contact the timestamp service. This is not covered by the read-only preflight.
The utility is prepared source, not evidence that this operation ran on the Mac.

1. Review WI-SIGN-01 and preserve the installed Hub, existing keys and default
   trust. Stage the reviewed follow-on module and CLI together, separately from
   the working installation. Use existing Node.js 20+ and the approved system
   Xcode selection; do not change either to bypass a failed check.
2. Obtain the approved **40-hex certificate identity SHA-1** and **10-character
   Apple Team ID** from the existing release-authority records. These are public
   identity selectors, not private keys. The words below are placeholders:
   replace them with the actual approved values, never `yes` or a password.
3. Only after explicit local signing and timestamp-network approval, run:

   ```sh
   node scripts/offline/core-release/mac-signing-follow-on-cli.mjs timestamp --identity-sha1 APPROVED_CERTIFICATE_SHA1 --team-id APPROVED_APPLE_TEAM_ID --approve-disposable-signing-and-timestamp-network
   ```

4. The utility uniquely matches the existing valid Application identity and
   Team ID, creates a new private OS-user temporary directory, compiles its own
   minimal ARM64 probe, signs it with hardened runtime and `--timestamp`, and
   verifies the signature, Team ID, Developer ID authority and timestamp display.
   It never accepts a customer binary or executes its generated probe.
   Replacement signing (`--force`) is limited to this newly generated private
   probe because the ARM64 linker may have added an ad-hoc signature already.
5. Retain the redacted JSON plus private probe directory and `probe-report.json`.
   The report binds source, unsigned binary and signed binary SHA-256 values.
   Failed operations retain an explicit stage and an attempted/unknown outcome
   where necessary. Command timeouts do not prove every descendant exited.
6. Treat `DISPOSABLE_TIMESTAMPED_SIGNATURE_OBSERVED` as a local tool-reported
   probe result only. It does not qualify the Hub, installer, RTOS worker, timing,
   notarization or hardware. `releaseReady` remains false. No private keys,
   certificate imports, trust repair, installation or automatic cleanup occur.

**Stop:** wrong identity/team, tool or trust failure, missing timestamp, unexpected
prompt or any failed step. Do not replace certificates, select “Always Trust,”
rerun against a working product binary or convert the probe into a release.
The JSON is unsigned local evidence, not independently authenticated approval.

## WI-SIGN-03 — Check existing notarization access without submission

**Host:** the same approved MacBook; existing credentials remain in Keychain.
**Authority:** separate approval for a read-only Apple service request and use of
an existing named notarization profile. No software submission is authorized.

1. Confirm the existing profile name locally. Do not paste Apple passwords,
   private keys, API credentials or raw Keychain output into chat or the manual.
   A missing profile is a hold, not permission to create or reset credentials.
2. Replace `EXISTING_KEYCHAIN_PROFILE` with its actual local name and run only
   after approving this network/credential use:

   ```sh
   node scripts/offline/core-release/mac-signing-follow-on-cli.mjs notarization-access --profile EXISTING_KEYCHAIN_PROFILE --approve-read-only-apple-history
   ```

3. The utility calls only `notarytool history` using that existing profile,
   requests bounded JSON output, and checks for a valid history response. It
   never invokes `submit`, `store-credentials`, stapling or credential export.
4. Retain the redacted result; submission names, IDs, profile names, credential
   values and raw service diagnostics are omitted. A valid empty history may
   establish history-read access, not a prior notarized product.
5. Treat `READ_ONLY_HISTORY_ACCESS_OBSERVED` as access to that read operation at
   that time, not permission to notarize any future artifact. Failures stay
   explicit; there is no credential reset or silent fallback. No report file is
   written by the history check; the operator may retain its redacted stdout.

**Basis:** Apple [TN3147](https://developer.apple.com/documentation/technotes/tn3147-migrating-to-the-latest-notarization-tool)
recommends history retrieval to test notarization credentials; Apple's
[notarization workflow](https://developer.apple.com/documentation/security/customizing-the-notarization-workflow)
documents named Keychain profiles. Discovery, credential access, submission,
notarization acceptance, stapling and release installation remain separate gates.

## Customer-workspace acceptance before release packaging

Use the customer console's **Create and launch** path for real workspaces, not a
browser-local preview profile. Creation requires a verified account and creates
server-owned membership; it does not install products, grant licenses or approve
a native release.

1. In a designated acceptance workspace, create the customer, then reload and
   reopen it from the authorized workspace list. Verify saved branding.
2. Follow **Set up [workspace]**. Confirm that the guide, package, receipts and
   setup URL refer to that same authorized workspace. Switching workspaces must
   not carry another workspace's progress or configuration into the new one.
3. Verify that an unauthorized workspace URL reveals no package or installation
   commands. Test denial without changing real customer memberships.
4. If creation succeeds but the details refresh fails, preserve the saved
   workspace and retry its read; do not create it again. A launch approval is a
   separate explicit action and is invalidated by saved configuration changes.
5. Record cloud/customer acceptance separately from the installed Mac's lifecycle.
   Source tests and checksums do not update a retained build. Include repairs in
   a new reviewed source candidate before rebuilding or packaging.

The current source fixes have automated rendered coverage, not live signed-in or
native acceptance. The dependency content review, customer resource projection,
native signing and installed-system checks remain release gates; do not bypass
them to make a setup checklist display READY. Preserve retained builds and
consumed attempts.

**Mac operator hold (14 November 2026):** No signing or installation command
is issued yet. The current source checkout changed after the retained native
build. Its corrected-version public registry review covers only eight targeted
packages; marker-bearing files remain denied, and the native selected graph,
customer resource map and import/ABI closure are not qualified. Do not run
`--app-only`, `productsign`, `notarytool submit`, stapling or installation against
the previous dependency candidate. Do not substitute a source checksum for an
Apple signature or infer notarization from a timestamped disposable probe.

After a new exact source and resource policy are independently reviewed, the
operator should use **fresh private staging** and the separately approved
maintained WI-SIGN-04/app-only and core PKG paths. Retain evidence of: exact
source/build/toolchain/dependency inventories; app Developer ID Application
identity, Team ID, hardened runtime, ARM64 architecture and secure timestamp;
PKG Developer ID Installer identity and checksum; notarization submission
identity, acceptance and staple verification; then installed service startup,
reboot recovery and workspace create/reload/switch/denial on the actual target.
Failures stop the handoff without overwriting historical builds or the working
installation. A source SBOM can support source review, but only a built-image
SBOM can satisfy an image-SBOM release claim.

## WI-SIGN-04 — Prepare an isolated signed app candidate

**Host:** the approved non-root Apple Silicon MacBook signing operator.
**Authority:** this work instruction requires separate approval to assemble/sign
a new app and contact Apple's timestamp service. Preparing the source path is
not evidence that native signing has occurred.

1. Preserve the working Hub, installed LSOA app, Keychain identities, retained
   build folders and receipts. Do not rerun completed preparation or replace an
   installed app to satisfy a packaging prerequisite.
2. Follow the [app-only release-engineering supplement](../../scripts/offline/core-release/APP_ONLY.md)
   to prepare new reviewed shell/runtime/build-record inputs and a separate,
   independently pinned native toolchain. Verify retained completion records and
   current bytes, including matching resumed-build records if applicable.
3. Use the maintained `build-macos-app.sh --app-only` entrypoint only with the
   documented exact arguments and operation-specific approval flag. This mode
   is separate from the unchanged legacy no-argument DMG workflow. It installs
   no dependencies, performs no runtime rebuild and has no unsigned fallback.
4. Retain the signed `.app`, its inventory and receipt. Success remains
   `SIGNED_APP_CANDIDATE_NOT_RELEASE_ACCEPTED`; no app execution, installation,
   enrollment, service change, notarization or publication was performed.
5. Stop on wrong identity/team, unavailable tools, changed retained bytes,
   signing failures or unexpected prompts. Preserve failed private staging; do
   not change trust, recreate keys or retry over existing outputs.
6. After independent app review, use the existing core PKG builder with a fresh
   two-directory packaging input and fresh inventory. Its PKG is unsigned until
   a separate Developer ID **Installer** signing step. App signing does not
   establish that authority, notarization, hardware acceptance or release readiness.

**Configuration-management evidence checklist:** retain reviewed source revision,
external app/tool inventory pins and review basis, exact tool versions, retained
build/byte correspondence, operator authority, native host/scope, final app
inventory and receipt, signature/timestamp/architecture result, failure stage if
any, and the explicit package-signing/notarization/installation/publication gaps.
The local inventories/receipts are unsigned consistency records, not independent
approval or hardware attestation. All successful source-test Apple outputs are
synthetic, not evidence that a signed native app exists.

## WI-SIGN-05 — Stage retained Mac app inputs without signing

**Host:** the same non-root Apple Silicon MacBook holding the retained build.
**Authority:** permission to read the selected inventoried source/build bytes and
copy them into a new private review stage only. This is not a read-only step and
does not authorize native building, signing, Keychain access or installation.

1. Use the exact retained folder and recorded source commit already established
   by the operator-returned build receipt. Do not rerun baseline/key probes or
   overwrite a retained build merely to create another source label.
2. Generate the one-phase HTML handoff with
   `scripts/offline/core-release/render_mac_app_staging.py`, supplying
   `--retained-folder`, `--source-commit`, and a new `--output` HTML path under
   `generated-artifacts/`. The handoff embeds only the current preparation
   helpers and supplements, not credentials or a full repository. It makes no
   live-repository or source-promotion claim.
3. On the Mac, use a fresh Terminal tab and existing Python 3.9+. Copy and run
   the handoff's single staging command once without sudo. It checks retained
   completion/inventory digests and bytes, then copies only inventoried files.
   Unlisted state, dependencies and credentials are never adopted.
4. Return only the short JSON between `GP_APP_STAGING_ONLY_BEGIN` and
   `GP_APP_STAGING_ONLY_END`. Success remains
   `STAGED_FOR_REVIEW_NOT_APPROVED`. Preserve the new private stage, original
   build and installed apps. On refusal, preserve any failed stage and report
   the sanitized result rather than rerunning or relaxing byte checks.
5. Review the staged-input proposal and eligible public-source path/digest
   declarations independently. The proposal is deliberately not accepted by
   the builder as an input inventory. Runtime dependency closure and the
   native signing toolchain remain unstaged/unreviewed. Return to WI-SIGN-04
   only after those separate preparation/approval gates are satisfied.

**Configuration-management evidence:** retain the exact handoff command/payload
hashes and procedure-file inventory; retained source commit, completion receipt
and final inventory hashes; staging receipt and unapproved proposal; native
operator scope and missing dependency/tool/public-source review. These checksums
are not release signatures, independent build attestations or signing consent.

## WI-SIGN-06 — Review an existing Mac app stage without signing

**Host:** the same non-root Apple Silicon MacBook that returned successful staging.
**Authority:** read the existing stage only. No restaging, dependency provisioning,
Keychain access, app execution, building, signing or approval is authorized.

1. Preserve the returned staging JSON and exact existing stage. Do not repeat
   WI-SIGN-05 or the completed baseline/key probes.
2. Generate one HTML handoff using
   `scripts/offline/core-release/render_mac_app_review.py --staging-report`
   with the operator-returned JSON file and a new `--output` HTML path under
   `generated-artifacts/`. It embeds review code in memory, not a Mac checkout update.
3. Open the handoff on the MacBook, use a fresh Terminal tab and existing
   Python 3.9+, and run its single review command once without sudo.
4. Return only JSON between `GP_APP_STAGE_REVIEW_ONLY_BEGIN` and
   `GP_APP_STAGE_REVIEW_ONLY_END`. The result includes public-source paths/hashes
   and bounded dependency counts, never file contents or environment values.
5. Success is `STAGED_BYTES_MATCH_REVIEW_STILL_REQUIRED`, not input approval.
   Review eligible public-file contents locally and establish full runtime
   closure separately. Manifest counts and adjacent dependency-directory presence
   are not Node resolution, bundled-import analysis or native-module qualification.
   Native tools remain uninspected/unstaged. No approval inventory is generated.
6. On refusal, preserve the stage and both retained builds, return the sanitized
   result, and diagnose narrowly. Do not edit historical receipts or restage to pass.

**Configuration-management evidence:** retain the original staging result,
review command/payload hashes, returned byte-consistency report, outstanding
local public-content review and dependency/tool gaps. Hashes are not release
signatures, independent attestations or signing consent. The command writes no
application files; ordinary Python/macOS bookkeeping is not a zero-write OS claim.

## WI-SIGN-07 — Inspect dependency layout and review public files locally

**Host:** the same non-root Apple Silicon MacBook and unchanged stage.
**Authority:** read-only inventory and manifest metadata inspection plus a local
review checklist. No dependency execution, package installation, staging, file
edits, approval, signing, Keychain access or network request is authorized.

1. Continue from the successful WI-SIGN-06 result. Preserve its returned JSON
   alongside the original successful staging JSON. Do not rerun staging.
2. Use the same `render_mac_app_review.py` renderer with `--staging-report`,
   `--dependency-review-report` (the successful WI-SIGN-06 JSON), and a new
   `--output` HTML path under `generated-artifacts/`. The renderer refuses
   mismatched stage/source/proposal metadata.
3. Open the downloaded handoff on the MacBook, use a fresh Terminal tab and
   existing Python 3.9+, and run its single read-only command once without sudo.
4. Return only JSON between `GP_APP_DEPENDENCY_REVIEW_ONLY_BEGIN` and
   `GP_APP_DEPENDENCY_REVIEW_ONLY_END`. Success is
   `LAYOUT_INSPECTED_CONTENT_REVIEW_AND_CLOSURE_REQUIRED`. Dependency-directory
   contents and direct manifest paths are inventory observations, not Node
   resolution, bundled-import analysis or transitive/native-module acceptance.
5. Use the handoff's per-path/hash checklist to review public-file contents
   locally in a read-only text viewer. Never source templates or execute config.
   Check `.npmrc` and templates for actual credentials, private endpoints and
   machine/customer data. Compare public keys with independent trust references;
   matching public-key copies or source hashes alone do not establish trust.
6. Checklist boxes are visual only, not saved/submitted approval. Keep all file
   contents local. Report doubts by path and issue category only. Preserve
   suspect files unchanged; do not delete or replace them to force a pass.
7. On refusal, preserve both retained builds and the existing stage and return
   the sanitized result. Dependency preparation, content/input approval, native
   tools and all signing/release gates remain separate.

**Configuration-management evidence:** retain both previous results, the new
handoff command/payload hashes, exact public paths/digests, local review basis
and inventory-only dependency findings. No builder-compatible inventory or
approval pin is generated. Ordinary OS bookkeeping is not a zero-write guarantee.

## WI-SIGN-08 — Inspect dependencies available in the retained Mac build

**Host:** the same non-root Apple Silicon MacBook holding the selected retained build.
**Authority:** bounded read-only availability inspection inside that retained
build only. No global-cache scan, dependency execution/copy/install, stage
changes, Keychain access, signing, network request or service changes.

1. Preserve both retained builds and the existing app stage. Use the original
   successful staging JSON to bind retained receipt/inventory hashes and counts.
   Do not repeat staging, baseline/key probes or compilation.
2. Generate a new HTML handoff with
   `scripts/offline/core-release/render_retained_mac_dependencies.py`,
   supplying `--staging-report`, the exact `--retained-folder`, and a new
   `--output` path under `generated-artifacts/`.
3. Keep the retained build idle. On the MacBook, open the downloaded handoff,
   use a fresh Terminal tab and existing Python 3.9+, and run its single
   read-only command once without sudo.
4. Return only JSON between `GP_RETAINED_DEPENDENCY_READ_ONLY_BEGIN` and
   `GP_RETAINED_DEPENDENCY_READ_ONLY_END`. Success is
   `RETAINED_AVAILABILITY_INSPECTED_NOT_APPROVED`.
5. Interpret root/API/SDK dependency-directory counts, internal `.pnpm`
   presence and candidate package metadata as bounded availability observations,
   not full Node resolution, lockfile/transitive closure or native qualification.
   The retained `pnpm-store` is checked for presence only, never enumerated.
6. Internal relative aliases may be inspected within the selected build;
   absolute/outside/private/unsafe targets and hardlinked metadata are reported
   without reading them. No package scripts or code are executed. Keep raw
   metadata, config, cache contents and credentials private.
7. Preserve any refusal and return its sanitized JSON; do not repair links,
   restage, install or copy dependencies to force a pass. Local public-file
   content review, dependency preparation/input approval, native-tool preparation
   and signing remain separate gates.

**Configuration-management evidence:** retain the original staging result,
exact retained folder/source pin, handoff command/payload hashes, returned
availability report and explicit skipped/unknown metadata. Dependency metadata
outside the retained inventories is not approved release input. These checks
assume an idle trusted host, not hostile-filesystem attestation; checksums are
not signatures or independent approval.

## WI-SIGN-09 — Scan retained API import candidates without execution

**Host:** the same non-root Apple Silicon MacBook holding the unchanged retained build.
**Authority:** read retained evidence and inventoried API code bytes only.
No JavaScript/package execution, Node/pnpm invocation, dependency preparation,
copying/installing, stage mutation, Keychain access, signing or network request.

1. Continue from the retained-availability result. Use the original successful
   staging JSON to bind the same retained receipt, inventory hashes and counts.
2. Generate a new handoff with `render_retained_mac_dependencies.py`, supplying
   `--external-imports`, `--staging-report`, `--retained-folder` and a new
   `--output` HTML path under `generated-artifacts/`.
3. Keep the retained build idle. Open the handoff on the MacBook and run its
   single command once in a fresh Terminal tab with existing Python 3.9+, no sudo.
4. Return only JSON between `GP_RETAINED_API_IMPORTS_READ_ONLY_BEGIN` and
   `GP_RETAINED_API_IMPORTS_READ_ONLY_END`. Success is
   `STATIC_IMPORT_CANDIDATES_REVIEW_REQUIRED`, never a complete import graph.
5. Review candidates across every inventoried API code output, including both
   required entrypoints and lazy chunks. Literal static/dynamic import,
   export-from and require candidates are advisory. The lexical helper is not
   a JavaScript parser and can have false positives/omissions. It reports opaque
   templates, nonliteral loader calls and slash-grammar heuristic sites.
6. A zero counter does not remove limitations for aliased/computed loaders,
   conditional exports, non-code assets, transitive/native modules or other
   applications. No single candidate proves a mandatory package; no absent
   candidate authorizes leaving out a package. Runtime closure remains unestablished.
7. Preserve failures and return sanitized results. Do not rebuild, restage or
   change receipts to force a pass. The local public-content checklist and all
   dependency/tool/input approval and signing gates remain separate.

**Configuration-management evidence:** retain source/record pins, command/payload
hashes, per-file hashes, candidate classes and explicit analysis gaps. Bounds are
4,096 inventoried code files, 32 MiB per file and 256 MiB total; out-of-bound scans
stop rather than silently skipping files. Checksums remain consistency evidence,
not signatures, independent attestation or release approval.

## WI-SIGN-10 — Parse retained API syntax without executing the API

**Host:** the same non-root Apple Silicon MacBook and unchanged retained build.
**Authority:** execute the embedded pinned Acorn parser/driver with an existing
native Node, reading retained API outputs as data only. This is not authority
to execute the API/dependency code, install tools, copy dependencies, build, sign,
access Keychain, contact a service or alter the app stage.

1. Preserve the original successful staging JSON and both retained builds.
   Do not treat the earlier lexical scanner's `unterminatedLiterals` results
   as evidence that compiled JavaScript needs rebuilding or editing.
2. Generate a new handoff with `render_retained_mac_dependencies.py`, supplying
   `--staging-report`, `--retained-folder`, a new `--output`, and
   `--syntax-aware-parser` pointing to the exact local Acorn 8.16.0 distribution
   used by the renderer. This option is separate from `--external-imports`.
   Exact ESM-source/license hashes are checked; the MIT notice ships with the
   download. No parser download or package installation is performed.
3. Open the handoff on the MacBook. Read its parser-execution disclosure, keep
   the retained build idle, and use existing Python 3.9+ in a fresh Terminal tab.
   Pasting its single command authorizes only this bounded parser operation.
4. The helper selects only an existing thin ARM64 Node at
   `/opt/homebrew/bin/node` or `/usr/local/bin/node`, validates ownership/modes,
   native header and runtime Node 22+, and records its hash. If unavailable or
   unsupported, stop. No PATH/cache/nvm search, installation or global relink.
   Stop on unexpected credential/trust prompts; do not alter trust/quarantine.
5. The parser runs from memory with a restricted environment, no inherited
   application credentials/Node overrides, no addons, a 1 GiB JS heap ceiling
   and a 240-second subprocess deadline. API text is stdin data, never imported,
   evaluated or executed. No temporary parser or source files are written.
6. Return only JSON between `GP_RETAINED_API_AST_REVIEW_BEGIN` and
   `GP_RETAINED_API_AST_REVIEW_END`. Full parse success is
   `AST_PARSED_STATIC_IMPORTS_RUNTIME_CLOSURE_REQUIRED`.
   `AST_REVIEW_COMPLETED_WITH_PARSE_FAILURES` preserves incomplete analysis;
   no lexical fallback or rebuild is attempted. Parse errors report positions,
   not snippets or tokens. On `STOPPED_SYNTAX_REVIEW_NOT_APPROVED`, preserve
   everything and return the short JSON; the parser may already have run.
7. Review static ESM/export/dynamic facts and syntactic require calls separately
   from computed paths, aliased loaders, optionality/binding, conditional exports,
   transitive/native assets and other applications. Even all files parsed does
   not establish runtime closure, input approval or signing readiness.

**Configuration-management evidence:** retain exact parser/driver/handoff pins,
MIT notice, native Node version/architecture/executable hash, retained code
hashes, per-file parse status and unresolved expressions. The pinned installed
parser is regression-tested, not independently security-audited. Native Node
and OS libraries remain trusted inputs; no OS-sandbox or zero-egress claim is
made. Hashes are not signatures. The public-content checklist remains open.

## WI-SIGN-11 — Observe Node prerequisites without executing Node

**Host:** the same non-root Apple Silicon MacBook, using existing Python 3.9+.
**Authority:** metadata and at most eight executable-header bytes per standard
Node location only. This is a new observation, not a retry or repair.

1. Preserve the failed WI-SIGN-10 JSON, both retained builds, Z5LE81's existing
   app stage, the installed LSOA app and all completed build/staging evidence.
   The generic refusal does not identify the original failing phase or establish
   whether Node/the parser ran. Do not infer broken compiled JavaScript.
2. Generate the one-phase HTML using
   `scripts/offline/core-release/render_mac_node_prerequisites.py --output <new.html>`.
   It embeds the maintained Python helper with payload/command SHA-256 pins.
3. Open the HTML on the MacBook, use a fresh Terminal tab and its single Copy
   button. No sudo, installation, relink, trust/quarantine or permission change.
4. The helper observes `/opt/homebrew/bin/node` and `/usr/local/bin/node`,
   link paths, resolved-target/ancestor owner classes and modes, and at most
   eight header bytes per safe regular executable. It classifies headers
   without returning raw bytes. Resolution is bounded to 160 component steps
   and 16 symlinks per location, within the Homebrew/local prefixes and ancestors;
   outside/nonstandard targets are withheld and not followed.
5. Return only JSON between `GP_MAC_NODE_PREREQUISITES_READ_ONLY_BEGIN` and
   `GP_MAC_NODE_PREREQUISITES_READ_ONLY_END`. Completed observations use
   `NODE_PREREQUISITES_OBSERVED_NOT_EXECUTED`; individual locations can still
   fail or be unknown. Preserve per-location phases and reason codes.
6. Do not rerun the old syntax command or repair Node to force a pass. Metadata
   can establish a current selection incompatibility, not retrospectively prove
   the old failure phase. The prior selector stops on its first existing target
   even if another target would pass; unknown earlier observations stay unknown.
   The later single-link hashing prerequisite remains separately reported.

**Configuration-management evidence:** retain the diagnostic pins and JSON,
per-location link/owner/mode observations, bounded header classifications and
the earlier failed result. No Node, parser, API or package manager is executed;
no retained source/inventory, executable hash, directory listing, PATH/cache/nvm,
Keychain, credential or service inspection occurs. Node version/startup/libraries,
parser behavior, signature validity, runtime closure and release readiness remain
unverified. Ordinary Python/macOS bookkeeping is not a zero-write OS guarantee.
No native gates, public-content approvals or historical receipts are replaced.

## WI-SIGN-12 — Locate existing alternative Node candidates without execution

**Host:** the same non-root Apple Silicon MacBook using existing Python 3.9+.
**Authority:** names, link and permission metadata only. No header/body reads,
runtime selection/execution/copying, installations, relinks or permission changes.

1. Preserve the completed staging/build evidence and both failed/diagnostic JSON
   results. A group-writable Homebrew ancestor is not authority to chmod it,
   relink/upgrade global Node, weaken the parser gate or rebuild retained output.
2. Generate one phase-specific handoff with
   `scripts/offline/core-release/render_mac_node_alternatives.py --output <new.html>`.
   Read its exact search scope before using the single Copy button in a fresh
   MacBook Terminal tab. Do not use sudo or install anything.
3. Eight fixed aliases cover `opt/node/bin/node`, `opt/node@22/bin/node`,
   `opt/node@24/bin/node` and `opt/node@26/bin/node` under `/opt/homebrew`
   and `/usr/local`. These are candidates, not an approved runtime list.
4. Up to 24 numeric version names/root are sampled from
   `~/.nvm/versions/node`, `~/.local/share/fnm/node-versions`,
   `~/Library/Application Support/fnm/node-versions` and
   `~/.volta/tools/image/node`. One additional entry detects truncation:
   at most 25 examined entries/root and 104 candidate locations overall.
   Only those roots are listed, never recursively. Non-version names are
   counted without returning their text. Unsafe/shared or redirected manager
   roots are not listed; outside link targets are withheld and not inspected.
5. Return only JSON between `GP_MAC_NODE_ALTERNATIVES_METADATA_ONLY_BEGIN`
   and `GP_MAC_NODE_ALTERNATIVES_METADATA_ONLY_END`.
   `ALTERNATIVE_NODE_METADATA_OBSERVED_NOT_QUALIFIED` means observations were
   returned, not that an acceptable runtime exists. Missing locations, refused
   roots and truncated samples do not establish an exhaustive absence.
6. Preserve all existing tools, permissions and builds. Do not execute or copy
   a found candidate, rerun the old syntax review or change its gates.
   Qualification and any separate private-tool staging need explicit decisions.

**Configuration-management evidence:** retain exact handoff pins, root
phases/reasons and truncation flags, candidate path labels (home redacted to `~`),
link/permission observations and the earlier receipts. Path version labels do
not establish binary version or association with a retained build. No candidate
is ranked/selected, hashed, architecture-checked or started; no PATH, project,
whole-disk, credential or package-cache search occurs. The original failure
phase, runtime dependency closure, public-content approval and native signing
gates remain open. Metadata assumes a trusted idle host, not hostile-filesystem
or zero-write OS attestation; checksums are not signatures.

## WI-SIGN-13 — Inspect the exact alternative Node bytes without execution

**Host:** the same non-root Apple Silicon MacBook, existing Python 3.9+.
**Authority:** read the exact discovered executable and local installation receipt;
no execution, copying, installation, permission repair or runtime approval.

1. Preserve Z5LE81, the existing app stage, installed LSOA app, working Hub and all
   earlier reports. Do not repeat staging, builds or the failed syntax review.
2. Generate the focused handoff using
   `scripts/offline/core-release/render_mac_node_candidate.py --output <new.html>`.
   Use its single Copy button in a fresh Mac Terminal tab at the normal shell
   prompt. No sudo. Keep the host idle; exit any log viewer with q first.
3. Inspect only `/opt/homebrew/Cellar/node@22/22.23.1/bin/node` (maximum 256 MiB)
   and `/opt/homebrew/Cellar/node@22/22.23.1/INSTALL_RECEIPT.json` (maximum 1 MiB).
   Both reads share a 30-second cooperative deadline, not forced cancellation
   of blocked filesystem calls. No directory listing or symlink following occurs.
4. The exact known group-writable Cellar ancestor is observed for this diagnostic
   read only, never repaired or accepted by the original parser selector.
   Other group-writable paths, unexpected owners, world-writable paths, linked
   inputs, hardlinked leaves and changed inputs stop their read.
5. Return only JSON between `GP_MAC_NODE_CANDIDATE_BYTES_BEGIN` and
   `GP_MAC_NODE_CANDIDATE_BYTES_END`. Preserve refusals; no automatic retry.
   `CANDIDATE_BYTES_OBSERVED_NOT_QUALIFIED` grants no execution or copying authority.

**Configuration-management evidence:** retain command/payload pins, status,
phase/reason, binary SHA-256/size and ancestry, thin ARM64 header findings,
bounded Mach-O declarations (4 MiB / 4,096 commands) and receipt observation.
Declared library/rpath references are sanitized and their targets are not read.
Receipt output includes only its hash/metadata and boolean bottle facts, not raw
contents. Missing or refused receipt evidence is a provenance gap.
Hashes and local receipts are not publisher signatures; a signature load command
is not signature verification. Actual Node version, startup, library resolution,
retained-build association and runtime closure remain unknown. Copying bytes out
of a writable ancestor cannot establish trusted origin. Trusted idle host assumed,
not hostile-filesystem, zero-write, sandbox or zero-egress attestation.
No native executable or system inspection tool, Keychain, service or application
is invoked. Public-content, private-runtime staging, selector integration and
native signing gates remain separate.

## WI-SIGN-14 — Acquire the pinned Node archive without extracting it

**Host:** same non-root Apple Silicon MacBook, existing Python 3.9+ with HTTPS.
**Authority when the operator runs it:** HTTPS acquisition and writes in one new
private directory only. No extraction, installer, runtime or parser execution.

1. Preserve Homebrew, PATH, the working Hub, installed LSOA app, all retained builds,
   the existing app stage and identities. Do not repeat completed work.
2. Generate the one-phase HTML with
   `scripts/offline/core-release/render_mac_node_acquisition.py --output <new.html>`.
   Read its network/write scope. In a fresh Mac Terminal tab at the normal shell
   prompt, use its single Copy button once only if that scope is approved.
   No sudo, missing-tool installation or trust repair.
3. The command acquires only the exact official
   `https://nodejs.org/dist/v22.23.5/node-v22.23.5-darwin-arm64.tar.gz`.
   Redirects and inherited proxies are disabled; existing Python certificate
   trust is used. TLS failure stops without weakening verification.
4. A fresh `~/GuardianPosse-Node-archive-review.<random>` directory is created
   with mode 0700; archive and receipt files are created with mode 0600.
   Existing files/directories are never adopted or overwritten. The archive
   remains `.partial` until streamed and saved-byte hashes match the exact pin.
   Download size is capped at 128 MiB with required bounded Content-Length.
   Download/recheck use a 180-second cooperative deadline and a 20-second socket
   timeout, not a hard cancellation guarantee for blocked operating-system calls.
5. The pin is
   `e7131995759b61a0170b646010d2ad35a5d37b4cb0d471f3e8317eac6f742f3d`.
   It came from the preceding workspace review's signature-verified manifest,
   signed by fingerprint `5BE8A3F6C8A5C01D106C0AD820B1A390B168D356`.
   **The Mac repeats SHA-256 verification, not PGP signature verification.**
   No GPG installation or key import is required or attempted. Trust depends on
   the prior review and delivery of the exact pinned handoff; hashes are not signatures.
6. Return only JSON between `GP_MAC_NODE_ARCHIVE_ACQUISITION_BEGIN` and
   `GP_MAC_NODE_ARCHIVE_ACQUISITION_END`. Keep the new directory and its unsigned
   `acquisition-receipt.json`. Failures retain partial files; do not retry,
   resume, clean up, extract or launch the archive contents.

**Configuration-management evidence:** retain command/payload pins, exact source,
expected/observed archive hashes, byte count, new directory label, saved-byte
recheck and local receipt. `ARCHIVE_SHA256_VERIFIED_NOT_EXTRACTED` establishes
only acquisition matching the previously authenticated digest. No archive-content
inspection, fresh Mac PGP/revocation check, native architecture/version check,
library closure, Apple signature, notarization, runtime startup, private-runtime
selector integration, signing or release approval is established.
No application files, credentials, Keychain or services are read or modified.
Trusted idle host and existing Python trust are assumed.

## WI-SIGN-15 — Inspect the saved Node archive without writing extracted files

**Historical phase:** preserve its returned report. A native result reported
populated entries but a zero header-guard count; advertised pre-processing guard
bounds were therefore not established. Use the corrected **WI-SIGN-16** for a new
separately approved read-only attempt, not this phase's old HTML.

**Host:** same non-root Apple Silicon MacBook, existing Python 3.9+.
**Authority:** read the exact acquired archive and ancestor metadata; decompress
bounded data in memory only. No network, file extraction, runtime or parser execution.

1. Preserve the archive in
   `~/GuardianPosse-Node-archive-review.tz37oji3/node-v22.23.5-darwin-arm64.tar.gz`,
   its acquisition receipt, retained builds, app stage, installed LSOA app and working Hub.
2. Generate the focused HTML using
   `scripts/offline/core-release/render_mac_node_archive_inspection.py --output <new.html>`.
   In a fresh Mac Terminal tab at the normal shell prompt, use its single Copy
   button once. No sudo, repeated downloads, builds or parser retries.
3. The helper requires exactly 50,004,868 compressed bytes and SHA-256
   `e7131995759b61a0170b646010d2ad35a5d37b4cb0d471f3e8317eac6f742f3d`.
   It hashes before and after inspection and revalidates file/ancestor metadata.
   No acquisition-receipt content or other local runtime is read.
4. Streaming gzip/tar inspection is bounded to 512 MiB decompressed data,
   30,000 tar headers, 256 MiB per ordinary member, 64 KiB per extended-metadata
   header and 512-character paths. A 180-second cooperative deadline does not
   forcibly cancel blocked operating-system reads.
   Unsafe paths, duplicates/case collisions, privileged modes, unsupported
   device/sparse entries, escaping links and parent type conflicts stop review.
5. Only the exact regular `node-v22.23.5-darwin-arm64/bin/node` member is
   individually hashed and interpreted for bounded Mach-O header/library findings.
   Its bytes are read in memory, never written to disk or loaded as executable code.
   Other member bodies are skipped as stream data. Return samples are limited
   to 24 paths and 16 links; full link-graph resolution is not performed.
6. Return only JSON between `GP_MAC_NODE_ARCHIVE_INSPECTION_BEGIN` and
   `GP_MAC_NODE_ARCHIVE_INSPECTION_END`. Stop on success or failure; do not retry,
   extract, install, launch Node or run the syntax review.

**Configuration-management evidence:** retain handoff pins, archive hash,
status/phase/reason, entry/header/type counts, bounded samples and Node
member hash/size/mode plus native-header/library declarations.
`ARCHIVE_INSPECTED_IN_MEMORY_NOT_EXECUTION_QUALIFIED` grants neither extraction
nor execution authority. Signature-command presence is not Apple signature
verification. Library targets, transitive closure, actual runtime version,
startup and parser behavior remain unknown. Nonstandard references may be withheld.
The prior workspace-authenticated checksum is reused; Mac PGP verification is
not repeated. No application, Keychain, identity, service or Homebrew change occurs.
Trusted idle host assumed, not hostile-filesystem or zero-write OS attestation.

## WI-SIGN-16 — Reinspect the saved archive with explicit header guards

**Host:** same non-root Apple Silicon MacBook, existing Python 3.9+.
**Authority:** corrected read-only attempt on the same saved archive; no download,
disk extraction, runtime copying, installation, Node/parser or system-tool execution.

1. Preserve the earlier zero-counter result, archive and acquisition receipt.
   Nothing is deleted, overwritten, repaired or relabeled.
2. Generate a new focused HTML using
   `scripts/offline/core-release/render_mac_node_archive_inspection.py --output <new.html>`.
   Confirm **WI-SIGN-16** and the corrected marker below. In a fresh Mac Terminal
   tab at the normal shell prompt, use its single Copy button once; no sudo.
3. The corrected helper runs an in-memory fixture self-test before opening the
   existing archive. It returns Python version/implementation, never interpreter
   paths. A failed self-test stops before reading the saved archive.
4. It reads and counts each physical 512-byte tar header explicitly, bounding
   type/size before extended-metadata bodies are read. No stdlib TarFile iteration
   or subclass callback supplies this guard. GNU long names/links and a bounded
   allowlist of PAX fields are supported; unsupported metadata stops for review.
5. Success requires `ordinaryHeaderCount = entryCount` and
   `headerCount = entryCount + metadataHeaderCount`, with positive counters
   within the header limit. A zero or inconsistent counter returns an explicit
   refusal. Two zero end blocks and zero-only remaining padding are required.
6. The exact archive path, 50,004,868-byte compressed size, authenticated checksum,
   before/after hash and file/ancestor identity checks remain those of WI-SIGN-15.
   Bounds remain 512 MiB expanded, 30,000 headers, 256 MiB per ordinary member,
   64 KiB per metadata header, 512-character paths and a 180-second cooperative
   deadline. Other member data is skipped in bounded reads, never executed.
7. Return only JSON between `GP_MAC_NODE_ARCHIVE_INSPECTION_CORRECTED_BEGIN` and
   `GP_MAC_NODE_ARCHIVE_INSPECTION_CORRECTED_END`.
   Stop after success or failure; do not retry or extract/run anything.

**Configuration-management evidence:** retain the earlier report separately,
new command/payload pins, v2 schema, runtime version, self-test result, header
implementation label, ordinary/metadata/header/entry counts and invariant result.
Retain the unchanged archive and Node-member hash/header/library findings.
The old counter anomaly's root cause is not established by changing implementation.
Successful read-only inspection is still not extraction approval, full link-graph
resolution, library closure, Apple signature verification, runtime startup,
retained-build requalification or release acceptance.
No working Hub, LSOA, retained build, app stage, Homebrew, PATH, identity,
Keychain or service is modified.

## WI-SIGN-17 — Stage only Node as data and inspect its existing Apple signature

**Preparation status:** implementation and HTML preparation only.
**Separate Mac-side execution approval is required before pasting the command.**
This phase is not read-only: the proposed write scope is one new private review
directory, one non-executable Node file and one unsigned evidence receipt.

**Host:** same non-root Apple Silicon MacBook, normal operator, existing Python 3.9+.
**Prerequisite:** retain the corrected WI-SIGN-16 result and original anomaly report.
Do not repeat archive acquisition, app staging, builds, key probes or syntax review.

1. Prepare a new focused handoff using
   `scripts/offline/core-release/render_mac_node_signature.py --output <new.html>`.
   Confirm **WI-SIGN-17**, the preparation-only warning and separate execution
   approval. Only after that approval, open a fresh Terminal tab and use its
   single Copy button once. No sudo, packages or global tool changes.
2. The helper revalidates the exact saved archive, authenticated checksum and
   50,004,868-byte size from WI-SIGN-16. It runs the guard self-test, scans the
   entire archive with explicit counters, checks the pinned Node member, and
   rehashes the archive before creating a stage.
3. It creates a fresh `~/GuardianPosse-Node-signature-review.<random>` directory,
   mode `0700`, never an existing app stage or runtime directory. A second guarded
   scan streams only `node-v22.23.5-darwin-arm64/bin/node` to a new `node` file,
   mode `0600`; it does not create executable bits, archive links or package tools.
   Require exactly 113,024,160 bytes and SHA-256
   `ff9365ccf73e95b7ac69867418124973addde63043650c0db96bd6a722c53cd8`.
   The write is bounded to this pinned size. No bulk extraction is performed.
4. Both archive scans must return identical observations. The compressed archive
   and staged binary are rehashed before signature inspection. File and ancestor
   identities/modes are rechecked. Creating the new review directory legitimately
   changes the home directory's size/timestamps/link count; only those fields
   may change at that creation boundary, never its identity, owner or mode.
5. After checking the system tool's root-owned non-writable path, it invokes only
   `/usr/bin/codesign --display --verbose=4 <staged-node>` and
   `/usr/bin/codesign --verify --strict --verbose=2 <staged-node>`.
   Each call has a 20-second deadline, 64 KiB combined output cap, closed stdin,
   restricted environment and process-group termination on failure.
   Only bounded sanitized signature fields and exit statuses are reported.
   Missing/invalid signatures, tool failures, timeout or excess output stop review.
6. Rehash the staged file after signature inspection. Preserve the new directory
   and `inspection-receipt.json` (mode `0600`), including on failure; receipt-write
   failure is explicit. No automatic retry, permission repair, activation or
   deletion occurs. Return only JSON between
   `GP_MAC_NODE_ONLY_SIGNATURE_INSPECTION_BEGIN` and
   `GP_MAC_NODE_ONLY_SIGNATURE_INSPECTION_END`. Stop.

**Bounds:** 512 MiB expanded per scan, 30,000 headers, 256 MiB per ordinary member,
64 KiB per metadata header, 512-character paths, and a 180-second cooperative data
deadline. OS reads are not forcibly cancelled. The complete link graph remains
unqualified; links are neither created nor followed during this narrow staging.

**Configuration-management evidence:** retain the HTML's command/payload hashes,
marked JSON, archive/guard/member observations, stage location, Node hash/size/mode,
signature kind/authority/identifier fields and verification exit status. Retain the
private receipt and its SHA-256 from Terminal JSON; it is an unsigned observation,
not an independently authenticated attestation.

`NODE_STAGED_AS_DATA_SIGNATURE_CHECKED_NOT_EXECUTION_QUALIFIED` means pinned-byte
checks and strict signature verification passed. An ad-hoc signature remains
labeled ad-hoc; identity-bearing signatures are not publisher-approved without an
independent expected-identity pin. This phase does not establish actual Node
version/startup, parser behavior, resolved/transitive dependencies, Gatekeeper or
notarization acceptance, app/PKG qualification or release readiness.

No Node/parser execution, executable-bit activation, PATH/selector integration,
package installation, existing permission/trust/quarantine change, credential
probe, signing, certificate export, service change or network submission is
authorized. System trust services/caches may be used by codesign: do not claim
OS-wide zero network or zero writes. No `security`, `spctl`, `stapler` or repair
fallback is run. The working Hub, installed LSOA, retained builds, existing app
stage, Homebrew and identities remain untouched. Trusted idle host assumed.

## WI-SIGN-18 — Review the existing Node stage without execution or writes

**Preparation status:** implementation and HTML preparation only.
**Separate Mac-side execution approval is required before pasting the command.**
Read-only scope: existing Node/receipt, public OS-version metadata and their
ancestor metadata. No new stage, receipt write, archive read or native tool call.

**Host:** same non-root Apple Silicon MacBook, normal operator, existing Python 3.9+.
**Starting evidence:** completed WI-SIGN-17 report, not a repeated staging attempt.

1. Prepare a fresh focused handoff using
   `scripts/offline/core-release/render_mac_node_qualification.py --output <new.html>`.
   Confirm **WI-SIGN-18**, its preparation-only warning and separate execution
   approval. Only after that approval, open a fresh Terminal tab at the normal
   prompt and use its single Copy button once. No sudo, downloads or tool installs.
2. Preserve `~/GuardianPosse-Node-signature-review.hsg6gr4z` and all earlier
   evidence. The helper reads only its exact `node` and `inspection-receipt.json`,
   plus `/System/Library/CoreServices/SystemVersion.plist` and ancestor metadata.
   It never enumerates directories, discovers another runtime, reads the archive
   or falls back to installed software.
3. Require Node size 113,024,160 bytes and SHA-256
   `ff9365ccf73e95b7ac69867418124973addde63043650c0db96bd6a722c53cd8`.
   Require receipt SHA-256
   `5f9d0978b2fb68aa6d314c37a13a73a9a7806eb7be8defbcc312c80ebde33abf`.
   Both are operator-owned single-link regular files in mode `0600`; the stage
   is operator-owned mode `0700`. Unsafe, linked or changed inputs stop review.
   No chmod, permission repair, restaging or deletion is performed.
4. Hash the receipt before JSON parsing, refuse duplicate keys, and validate
   its prior handoff/stage/archive/Node bindings and historical non-execution
   flags. Its strict-signature result is a pinned **historical** observation,
   not a fresh signature check or independently authenticated attestation.
5. The embedded workspace source review
   (`scripts/offline/core-release/NODE_PUBLISHER_SOURCE_REVIEW.json`) leaves
   independent publisher approval **UNRESOLVED**. The official
   [Node signing script](https://github.com/nodejs/node/blob/897307554a6391035566731b9755458dda04e32f/tools/osx-codesign.sh)
   uses configurable `SIGN`; it does not independently pin the observed Team ID.
   [Node's version-specific build documentation](https://github.com/nodejs/node/blob/v22.23.5/BUILDING.md)
   provides platform/build guidance, not an expected signer identity.
   [Apple TN2206](https://developer.apple.com/library/archive/technotes/tn2206/_index.html)
   distinguishes signature validity from policy-specific identity acceptance.
   No adequate independent expected Team ID was established in these reviewed
   sources; this does not prove no such reference exists. Do not promote
   `HX7739G8FX`, another copy of the same archive, third-party documentation or
   user-submitted issue reports into their own identity authority. No additional
   signature predicate or repeated codesign call is justified by this review.
6. Parse bounded thin ARM64 `MH_EXECUTE` metadata: minimum-macOS build/version
   commands, SDK version and declared libraries/rpaths. Refuse malformed,
   conflicting or non-macOS platform commands. If no minimum-OS command exists,
   report UNRESOLVED rather than substituting documentation's build target.
   Compare a declared minimum with the host OS version and report MET, NOT_MET
   or UNRESOLVED. This version predicate never qualifies startup or execution.
7. Keep library declarations separate from resolved targets and transitive
   closure. Apple system libraries may reside in the dyld shared cache.
   Do not infer a missing dependency from an absent standalone dylib path.
   No library lookup, shared-cache scan, dynamic loader or Node execution occurs;
   dependency resolution remains UNVERIFIED.
8. Rehash both Node and receipt and recheck file/ancestor identity plus OS metadata.
   Print only JSON between `GP_MAC_NODE_READ_ONLY_QUALIFICATION_BEGIN` and
   `GP_MAC_NODE_READ_ONLY_QUALIFICATION_END`. No new local receipt is written.
   Stop after completion, unresolved findings or failure; do not retry or repair.

**Bounds:** 64 KiB per read, Node hashing limited to its pinned size, Node prefix
capture limited to 4 MiB + 32 bytes, receipt/OS plist each at most 64 KiB,
4,096 load commands and 4 MiB command data, at most 32 build-tool records.
The 120-second cooperative deadline does not forcibly cancel blocked OS reads.

**Configuration-management evidence:** retain the handoff's command/payload
hashes, source-review basis/hash and marked JSON. Retain Node/receipt checksums,
historical-versus-fresh signature distinction, minimum-OS command/source,
SDK/host-version observations, version-gate status and final input rechecks.
Preserve explicit unresolved publisher and dependency-closure gates.

`READ_ONLY_REVIEW_FINISHED_WITH_UNRESOLVED_GATES` means the bounded review
finished, not that all gates passed. A NOT_MET minimum-OS finding is adverse even
when the review finished. No publisher approval, executable-bit activation,
runtime/parser execution, installation, signing, trust/quarantine or PATH/selector
change, network request, subprocess, credential probe or service change occurs.
The working Hub, installed LSOA, retained builds and app stage remain outside
scope. Gatekeeper, notarization, app/PKG qualification and release acceptance
remain separate. Trusted idle host assumed; ordinary OS/Python bookkeeping is
not an OS-wide zero-write attestation.

## WI-SIGN-19 — Validate the offline build's approved Apple signatures

**Scope:** the Guardian Posse owner app and final Mac PKG, not another Node review.
Use the existing signing process and preserve the retained build, working Hub,
installed LSOA, staged Node and existing app stage. Source-side repairs do not
establish that a signed app or signed/notarized PKG already exists on the Mac.

1. Identify the exact existing **signed candidate**, never the installed LSOA or
   working Hub as a substitute. Obtain the independently approved public
   Application certificate SHA-1, Installer certificate SHA-256, Guardian Posse
   Team ID and expected app bundle ID. No password or private key is required.
2. Follow the approved-policy schema and exact commands in
   `scripts/offline/core-release/PACKAGING.md`. Keep the reviewed policy outside
   the artifact/input tree and supply its independently approved SHA-256.
   A valid but unrelated Developer ID signature is not accepted. Never infer
   trusted policy from the same artifact or use Node's vendor identity as GP's.
3. The package builder now requires `--apple-policy` and
   `--expected-apple-policy`. It verifies the signed app's exact leaf/team/bundle,
   hardened runtime, timestamp and ARM64-only `CFBundleExecutable` before and
   after copying. Its output remains an **unsigned PKG candidate**, not signed
   distribution media. Actual signing remains a separate authorized operation.
4. After authorized Installer signing, notarization and stapling, run the
   maintained `mac_release_signatures.py` against the final package, its pinned
   SHA-256 and the external signing policy. This requires a non-root Apple
   Silicon Mac and Python 3.9+. It validates the Installer **leaf** fingerprint
   and Team ID, trusted timestamp, stapled ticket and Gatekeeper install policy.
5. It expands only into a fresh private temporary directory, never installs
   the package or runs its scripts. It requires exactly one owner app, verifies
   its approved signature/runtime/timestamp, reads the declared executable from
   Info.plist (never the first file in MacOS), checks ARM64-only architecture and
   Gatekeeper execute policy, then rehashes the package. Failed extraction stays
   retained without retry, repair, trust/permission change or activation.
6. Native tool operations are allowlisted; environment/stdin, output and runtime
   are bounded. Both stdout and stderr are checked. OS trust services may access
   Apple; there is no OS-wide zero-network assertion. This phase does not invoke
   signing, notarization submission, private-key export or application execution.
7. Use the same external Apple policy with `verify-release.mjs` when validating
   signed release media on macOS. The external Ed25519 release-key fingerprint
   remains separately required. Integrity-only verification on Linux is not
   native Apple qualification.

**Configuration-management evidence:** retain independently approved policy
bytes/hash, exact final artifact hash, signature-check results and any refusal.
`APPLE_SIGNATURE_CHECKS_PASSED_NOT_RELEASE_ACCEPTED` is not production acceptance.
Final signed bytes, native/offline lifecycle/recovery and physical-Pi acceptance
must actually pass; `releaseReady` stays false rather than masking missing gates.
No final artifact paths or GP signer identifiers are fabricated by this procedure.

## WI-SIGN-20 — Identify existing public Apple signer certificates

**State:** PREPARED ONLY. **Separate Mac-side execution approval required.**
This is the next narrow prerequisite when only the existing app input stage is
available, not a signed GP app or PKG. It does not repeat completed signing probes,
Node inspection or the reboot baseline.

The historical `gp.mac.telemetry.reboot-baseline.v1` observation is not Apple
release-signature evidence. Its encoder/decoder public fingerprints identify
telemetry keys, not Application/Installer certificates. Its metadata checksums,
listener health and process counts neither approve a GP signer nor authorize
restart, reboot, signing, key repair or release acceptance.

1. Prepare the maintained single-copy, self-contained HTML handoff:

   ```sh
   python3 -B scripts/offline/core-release/render_mac_public_signers.py \
     --output "$NEW_PRIVATE_REVIEW_DIRECTORY/Mac-Public-Signer-Identifiers.html"
   ```

   Preparation reads repository source and creates that new HTML only. It does
   not access any Mac, Keychain or staged build. Existing output is never replaced.
2. On the existing Apple Silicon MacBook, **after separate execution approval**,
   use its existing Python 3.9+ as the normal non-root operator. Open one fresh
   Terminal tab, use the handoff's single Copy button and paste once. No sudo,
   new tools, Node execution or source checkout is required.
3. The bounded procedure reads only existing system Keychain **public metadata**:
   Application `find-identity -v -p codesigning`, Installer `find-identity -v -p basic`,
   and the corresponding `find-certificate -a -c ... -p` public X.509 lookups.
   System OpenSSL decodes only subject and not-after fields from public PEM on
   stdin. SHA-1 selectors and SHA-256 fingerprints are computed from DER bytes.
4. The report returns only roles, public Team IDs/certificate fingerprints,
   not-after displays and valid-identity-list correspondence. Subject names,
   Keychain paths, raw certificates and raw errors are withheld. Installer
   basic-policy pairing is not Installer-purpose verification or actual signing.
   A same-Team pair is a candidate only, never automatically approved GP ownership.
5. Return the JSON between `GP_MAC_PUBLIC_SIGNER_IDENTIFIERS_BEGIN` and
   `GP_MAC_PUBLIC_SIGNER_IDENTIFIERS_END`. Retain its command/payload hashes.
   On unexpected credential/unlock prompts, missing identities or failure,
   stop without retry, renewal, import, key replacement, unlock or trust changes.
6. Preserve the working Hub, installed LSOA, retained build, existing stages,
   keys and historical telemetry baseline. No staged Node/parser is executed;
   no stage/build data, private credential files or telemetry journal is read.
   No signing, submission, service changes, restart or reboot is performed.
   Each native tool is allowlisted, deadline/output bounded and process-group
   terminated; stdin is closed except for bounded public PEM. System tool paths
   must be non-linked, root-owned and not group/world-writable.

**Configuration-management evidence:** retain the exact proposed HTML and
command/payload hashes, marked JSON, status/phase/reason, and public candidate
identifiers. Check them against independently approved GP signing ownership
before creating the external WI-SIGN-19 policy. Identical duplicate public
certificates collapse; conflicting metadata stops inspection. Keychain metadata
is deliberately read: do not claim zero Keychain access. OS trust services may
use their caches or services; there is no OS-wide zero-write/zero-network
attestation. No local receipt, approval or policy file is created on the Mac.

`PUBLIC_SIGNER_METADATA_OBSERVED_NOT_APPROVED` means only that public-metadata
inspection finished. Zero or multiple candidates do not authorize replacing
keys. `signerApproved` and `releaseReady` remain false. This is not a new signing
capability probe, artifact-signature validation, notarization or production acceptance.

## WI-SIGN-21 — Create the separate Developer ID Installer identity

**Authority:** explicit operator approval for a new, separate Installer key/CSR
on the MacBook and Developer ID Installer issuance under the existing approved
GP Apple team. Approval is not evidence that any step has been executed.
**Stop point:** public certificate downloaded, before Keychain import.

Apple distinguishes [Developer ID Application and Installer certificates](https://developer.apple.com/help/account/certificates/create-developer-id-certificates).
Follow its [Keychain Access CSR procedure](https://developer.apple.com/help/account/certificates/create-a-certificate-signing-request),
not the Apple Pay or App License Delivery examples.

1. On the MacBook that will hold the Installer key, open **Keychain Access**
   using Spotlight. Use the existing normal user's login Keychain; no sudo,
   new Keychain, command-line private-key files or key export.
   Deselect existing certificates/keys, especially the approved Application
   identity. Do not request a CSR using an existing Application key.
2. Choose **Keychain Access → Certificate Assistant → Request a Certificate
   From a Certificate Authority**. Enter your own email locally. Use
   **Guardian Posse Installer Signing** as the new key's Common Name/label.
   Leave **CA Email Address** empty and select **Saved to disk**.
   Do not overwrite an existing key or CSR if a naming conflict appears.
3. Save a new **GP-Developer-ID-Installer.certSigningRequest** file in a private
   local folder. This is an intentional persistent change: the separate private
   key stays in the Mac Keychain and the CSR is saved locally. Never export or
   upload the private key. The CSR is for Apple, not for this chat.
4. In the Apple Developer account, use the previously approved GP team.
   The **Account Holder** performs Developer ID issuance. Open **Certificates,
   Identifiers & Profiles → Certificates**, click **+**, and select
   **Developer ID Installer** under the Developer ID options. Do not select
   Developer ID Application or Mac Installer Distribution.
   If the Installer option is unavailable, stop; do not choose a substitute.
5. Continue through Apple's issuance form, choose the new `.certSigningRequest`,
   submit it to Apple, and download the resulting public `.cer` certificate.
   Do not create multiple certificates or repeat issuance to force a result.
6. **Do not open/double-click the `.cer` or complete a Keychain import prompt.**
   If the browser opens an import prompt automatically, cancel it.
   Supply only the public `.cer` for inspection of role, Team ID, validity dates
   and SHA-256 fingerprint. Never supply `.p12`, `.pfx`, private keys or
   Keychain exports. Keep the CSR and private key on the Mac.

**Configuration-management evidence:** retain the scoped approval, local CSR
filename, public certificate and its subsequently verified identifiers. Record
the actual completion/failure of each step, not merely these instructions.
Public certificate issuance does not prove matching-key availability, default
trust, signing operability, notarization or a signed app/package.

**Not authorized:** Application-key replacement, certificate revocation,
Keychain import/unlock, trust changes, private-key export, app/package signing,
build execution, notarization, installation, service changes, restart or reboot.
Normal approval for a protected key-creation operation is not permission to
unlock or repair a locked Keychain: stop if that additional action is required.
Preserve the working Hub, installed LSOA, retained builds, stages and baseline.
Import/pairing and exact Installer-authority approval are separate later steps.

## WI-SIGN-22 — Import the approved public Installer certificate

**Authority:** explicit operator approval of this exact GP Installer certificate,
its public import into the CSR-creating MacBook's existing login Keychain, and a
read-only identity check afterward. This is not private-key import or signing
authority. It does not apply to customer machines or authorize replacing keys.

Approved Team ID: **4QUDTVQXHN**. Approved public Installer certificate SHA-256:

```text
27dc817940d33c719c09ad70238e6f7c0fe2502814222b661dcb9d8673a8a0e9
```

The reviewed `.cer` is DER encoded, so its file SHA-256 equals that certificate
fingerprint. Its public key matched the supplied CSR. That comparison did not
prove current Mac key availability or validate Apple's trust chain.

The current maintained handoff replaces the older manual hash/drag/import steps,
file-picker version and separate read-only command. It embeds only the exact
approved public certificate: no local Downloads/Documents file needs selecting
or changing permissions. A metadata refusal does not establish its cause or
justify weakening ownership/trust rules. Hashing a `.certSigningRequest` proves
nothing about the issued `.cer`; an empty identity report is not proof of key loss.

1. Prepare the current one-phase handoff in the reviewed source workspace:

   ```sh
   python3 -B scripts/offline/core-release/render_mac_installer_import.py \
     --certificate "$APPROVED_PUBLIC_INSTALLER_CER" \
     --output "$NEW_PRIVATE_REVIEW_DIRECTORY/Mac-Exact-Certificate-Import.html"
   ```

   Preparation writes only the new HTML, never accesses a Mac/Keychain and refuses
   existing output. It refuses any certificate bytes other than the approved
   1,481-byte DER, and embeds that public certificate plus both maintained helpers
   in the verified payload. No CSR or private key is included.
2. On the same MacBook and normal user that created the CSR, open a fresh Terminal
   tab at the normal shell prompt. Use **Mac-Exact-Certificate-Import.html**, not
   the older file-picker or public-inspection-only handoff. Click its single Copy button and paste
   once. Existing approval covers this exact public import and read-only check.
3. The command first checks its non-root Apple Silicon host, protected native
   tools, existing owned **login** Keychain metadata and current public identities.
   If this exact certificate is already observed, it **does not import again**.
   A missing valid identity is a stop, not permission for repair or replacement.
4. **No file chooser, local file path, drag-and-drop or manual hashing is needed.**
   Do not choose or upload the CSR, Application certificate, private key, `.p12`
   or `.pfx`. The current command never opens an original certificate download.
5. The helper rechecks the embedded public DER's exact **1,481 bytes** and
   approved SHA-256 **before import** or any public Keychain lookup. Substituted
   CSR, Application or other bytes are refused. Source-file metadata is not
   relaxed; the dependency on the selected local file is removed entirely.
6. Only approved public bytes are copied into a fresh private temporary directory
   (0700; public copy 0600), then added once using **security add-certificates -k**
   into the existing user's **login** Keychain, **not System or System Roots**.
   The temporary public copy is removed afterward. No private-key import occurs.
7. The helper automatically performs the bounded public identity inspection
   afterward; do not run a second command. Return only JSON between
   **GP_MAC_APPROVED_INSTALLER_PUBLIC_IMPORT_BEGIN** and
   **GP_MAC_APPROVED_INSTALLER_PUBLIC_IMPORT_END**.
8. Keep **default trust**. Cancel unexpected credential/unlock prompts and stop.
   Do not choose Always Trust, unlock/repair a Keychain, import intermediates,
   replace keys, remove duplicates or retry import to force a result.

**Configuration-management evidence:** retain the approval, expected/matched
public hash, command/payload hashes and marked report. Check `importAttempted`,
`importToolSucceeded`, `importOutcome`, phase/reason and nested public identity
report. The generic observer retains `signerApproved:false`; external operator
approval is recorded separately. Existing-certificate observations cover the
configured search list, not an attested per-Keychain location. Local timestamps
are OS-clock reports, not attested freshness.

The embedded-certificate command does not use **osascript** or any file picker.
The only mutating native command is the exact public add into the existing login
Keychain. Native calls use closed stdin, sanitized environment, bounded output
and process-group termination. Add has 20 seconds/64 KiB; each public metadata
tool has 15 seconds/256 KiB. The private staged public copy's safety and exact
bytes are rechecked immediately before the add. No local original file is opened.
A timeout/failure after an add attempt or action interruption means an **unknown
outcome**, never automatic rollback or proof that nothing changed. No automatic
retry occurs. Public certificate visibility/basic-policy pairing is not actual
Installer signing, timestamp access, notarization or private-key operability.

No app/package signing, build execution, notarization, installation, private-key
export, Application-key changes, trust override, service changes, restart or
reboot is authorized. `releaseReady` remains false. Do not represent these
instructions or software tests as proof that Mac import/pairing has occurred.

## WI-SIGN-23 — Test the approved Installer key once on a disposable package

**Authority:** separate, explicit operator approval for one disposable Installer
signing attempt and its Apple secure-timestamp operation on the CSR-creating
MacBook. WI-SIGN-22 public import approval alone is insufficient. This procedure
does not grant customer-release signing, Application signing, notarization or
installation authority.

Approved Installer selector SHA-1: **7b1a181172098cf6bdb821ce1015d9a35a77d657**.
Approved Team: **4QUDTVQXHN**. Verification pins certificate SHA-256:

```text
27dc817940d33c719c09ad70238e6f7c0fe2502814222b661dcb9d8673a8a0e9
```

Public/basic-policy identity listing is not an actual signing test.

1. Prepare the current one-phase handoff from reviewed source:

   ```sh
   python3 -B scripts/offline/core-release/render_mac_installer_signing_probe.py \
     --output "$NEW_PRIVATE_REVIEW_DIRECTORY/Mac-One-Installer-Signing-Test.html"
   ```

   Preparation writes only a new HTML and refuses an existing output. It does
   not access a Mac/Keychain or perform signing. It packages the maintained probe
   and shared exact-Installer verifier in a hash-checked self-contained command.
2. On the same non-root Apple Silicon MacBook/operator, use a fresh Terminal tab
   at the normal shell prompt. Open **Mac-One-Installer-Signing-Test.html**, click
   its single Copy button and paste **once**. Do not run an older import command.
3. The command validates protected system packaging tools and the owned home,
   then atomically claims the fresh private directory
   **~/GuardianPosse-Installer-signing-probe** (0700). Any preexisting file,
   directory or symlink at that name causes a stop, without reading, modifying,
   renaming or deleting it. **Do not delete/rename the folder or retry**.
4. The only package payload is the owned, private, non-executable
   **NEVER-INSTALL.txt**. No scripts or application code are included. Fixed
   **pkgbuild --root** creates a disposable component and **productbuild --package**
   assembles its product archive. The hypothetical install destination is an
   isolated explicitly marked probe path; installation is never invoked.
5. Exactly one **productsign --sign** invocation is attempted with the approved
   Installer SHA-1 selector and explicit **--timestamp**. A claim record binds the
   unsigned package hash, certificate hash and handoff payload before that attempt.
   No selector fallback, second signing attempt or automatic retry is allowed.
6. macOS may ask permission to use the existing Installer key for this operation
   once. Do not choose **Always Allow**, change key permissions or unlock/repair
   a Keychain. Cancel password/unlock/trust-repair prompts and stop. Never share
   passwords, private keys, `.p12` or `.pfx`. The Application key is not used.
7. The command runs **pkgutil --check-signature**, requires Apple's trusted
   Developer ID Installer distribution status, the exact leaf/team and one
   non-placeholder trusted timestamp. Component/input/output bytes are hashed
   and checked for changes; payload safety is rechecked. Packages are never
   opened, installed or executed.
8. Return only JSON between **GP_MAC_DISPOSABLE_INSTALLER_SIGNING_BEGIN** and
   **GP_MAC_DISPOSABLE_INSTALLER_SIGNING_END**. Retain the complete private folder,
   both product PKGs, component, claim and **probe-report.json**, even on failure.
   Never open or install either test PKG.

**Configuration-management evidence:** retain the separate approval, handoff and
payload hash, exact identity pins, status/phase/reason, `signingAttempted`,
`productsignInvocationAttempts`, `privateKeyMayHaveBeenUsed`,
`timestampServiceMayHaveBeenContacted`, `signingToolSucceeded`,
`signatureAndTimestampVerified`, `receiptWritten`, and unsigned/signed package
hashes. A receipt-write failure stays explicit and never authorizes another run.
After a signing attempt or an interrupted/unknown report, key use and timestamp
traffic may already have occurred. Do not claim rollback or infer no side effects.
Completed native calls retain bounded, private `tool-1.log` through `tool-4.log`
as applicable. A nonzero exit adds the tool/exit code and a redacted message
category to JSON, not a guessed root cause. Share only marked JSON, not raw logs.

Native operations have closed stdin, stripped environment, no shell construction,
256 KiB combined output bounds and process-group termination. Signing allows
180 seconds; other operations allow 60 seconds. The timestamp operation may
contact Apple, and OS trust services may use network/caches. This is not an
OS-wide zero-network or zero-write attestation.

Only **DISPOSABLE_INSTALLER_SIGNING_TIMESTAMP_VERIFIED_NOT_RELEASE_ACCEPTED**
reports a successful complete probe. It qualifies that disposable package's
observed signing/timestamp path only. The report is unsigned and local-clock
time is not attested. `releaseReady` remains false.
No Node/parser execution, stage or retained-build read, Application re-signing,
new keys, private-key export, Keychain unlock, trust override, notarization,
installation, service change, repeated baseline, restart or reboot is authorized.

## WI-SIGN-24 — Qualify the approved private Node build runtime

**Host:** the same non-root Apple Silicon MacBook/operator, Python 3.9+.
**Authority:** operator-approved exact official Node v22.23.5 Darwin ARM64 release
provenance for isolated build preparation. This uses the independently recorded
Node release PGP key and authenticated archive checksum as the vendor authority,
with Apple strict signature validity as an additional check. The independently
expected Node Apple Team reference remains **unresolved**, not inferred from
the executable. GP Application/Installer certificate pins are unchanged.
Historical WI-SIGN-18 observations remain historical; do not rewrite their
unresolved result or repeat WI-SIGN-23's consumed signing approval.

1. Prepare a new self-contained handoff from reviewed source and the existing
   exact Acorn 8.16.0 package; preparation never executes Mac tools:

   ```sh
   python3 -B scripts/offline/core-release/render_mac_build_node.py \
     --parser-root "$REVIEWED_ACORN_8_16_0_PACKAGE_ROOT" \
     --output "$NEW_PRIVATE_REVIEW_DIRECTORY/Mac-Private-Build-Node-Qualification.html"
   ```

   The renderer refuses existing output and changed parser/license/policy bytes.
   It embeds the maintained sources, signed-release policy, parser and license in
   a payload-hash-checked command. This checksum is not a release signature.
2. On the MacBook, preserve Z5LE81, `bwcaebkh`, the working Hub/LSOA, original Node
   signature-inspection stage, archive, receipts and certificate-probe folders.
   Open the handoff, use its single Copy button and paste once in a fresh
   Terminal tab at the normal prompt. No sudo or global tools/trust repair.
3. The command revalidates exact historical Node/receipt hashes, ownership/modes,
   ARM64 metadata and host minimum OS. It creates a **new private sibling**
   `~/GuardianPosse-Node-build-runtime.*`, copies only the exact Node, verifies its
   Apple strict signature and activates only the new copy (0700). The historical
   source stays 0600 and unmodified. Official manifest signature verification was
   performed in the review workspace; the command does not claim to repeat it.
4. With a stripped environment, bounded I/O/deadlines and process-group cleanup,
   it runs exact-version startup, the pinned synthetic parser fixture and only
   then Z5LE81's API AST review. Synthetic source deliberately contains a throw
   which must be parsed, never evaluated. No API/dependency code, package manager
   or Hub backend is executed. The existing global/Homebrew selector is unchanged.
5. Return only marked JSON. Preserve the new private qualification receipt and
   folder after success or failure. Stop; no automatic retry, deletion or repair.
   An uncertain process outcome is recorded as an attempted/possibly executed
   operation, never asserted to be a non-execution.

**PRIVATE_NODE_AND_STATIC_API_REVIEW_COMPLETED_CLOSURE_REQUIRED** means the exact
private runtime and static API review completed, not that runtime dependency
closure was established. Parse failures remain explicit. These are local unsigned
observations, not independent Mac attestation or an OS/network sandbox. Apple/OS
verification may access its own caches/network. No working installation,
services, keys, trust or global tools change; no signing, notarization, app
startup, installation or publication occurs. Complete materialized dependencies,
current-source native app construction, GP Developer ID signing, notarization,
Gatekeeper and actual Mac/Pi acceptance remain separate requirements.

## WI-SIGN-25 — Produce a private production dependency candidate

**Host:** approved non-root Apple Silicon Mac, using the already qualified
private Node from WI-SIGN-24. **Scope:** implementation is available; source tests
do not authorize a Mac run or registry downloads. Do not repeat certificate or
Node probes, change global tools, or alter the working Hub/LSOA/retained stages.

1. Select the clean canonical source commit and an actual completed Mac build
   of **that same commit**. Retain its receipt and source/artifact inventories.
   Historical Z5LE81 does not become a newer-source build merely because its
   private Node and 133 API parses passed.
2. Separately review the complete existing pnpm 10.26.1 tool package, not just
   a global shim/entry hash. The producer's `--inspect-pnpm` command is read-only
   and emits a proposal, never approval. Preserve external tool and successful
   Node/build receipt hashes.
3. Follow `scripts/offline/core-release/PRODUCTION_DEPENDENCIES.md` for the exact
   input contract and read-only `--plan`. Supply actual reviewed paths/pins;
   stop on missing inputs instead of creating approvals or changing old receipts.
4. After exact-operation approval, `--materialize` uses a fresh private output,
   reviewed tool copy and inventoried source/build copy. Its pinned pnpm hoisted
   deployment includes production workspace/transitive packages and data without
   flattening old store links. Hooks and project pnpmfiles are disabled before
   manager startup. Original inputs and lockfile are rechecked.
5. Offline is explicit and has no network fallback; its new store is empty.
   Connected preparation additionally requires **`--fetch`**, which authorizes
   locked registry downloads only into the private working area. No historical
   package store or cache is written or implicitly reused.
6. Retain `dependency-bundle-receipt.json`, the unapproved proposal and all new
   private working files/logs, including on failure. Return only redacted receipt
   JSON. Stop rather than automatically retrying, deleting, enabling hooks,
   rewriting links or repairing the working installation.

**PRODUCTION_DEPENDENCIES_STAGED_NOT_QUALIFIED** means only that a regular-file
dependency candidate was copied and inventoried. It does not establish full
import/export/peer/data/native closure, secret-content approval, offline startup
or a signed release. Complete Hub resource assembly and Node licensing are
separate; `dependencies/node_modules` is not an app or an approved resource tree.
No app/dependency code, installer, service, signing, Keychain or notarization step
is invoked. Actual target qualification, independent resource approval and later
Developer ID/notarization/package acceptance remain mandatory.

## WI-SIGN-26 — Stage reviewed pnpm and build the matching Mac source

**Host:** non-root Apple Silicon Mac with the already approved private Node.
**Preserve:** working Hub/LSOA, original Node and successful qualification receipt,
historical builds, keys and consumed certificate probes. No global tool changes.

1. Admit the reviewed changes to canonical master only after its checks pass.
   Verify and pin the actual retrievable commit before issuing a Mac command.
   Use a new private checkout, not an update/reset of the working installation.
2. Follow `scripts/offline/core-release/PRIVATE_MAC_BUILD_INPUTS.md`.
   The independent pnpm 10.26.1 review binds all **1,068 vendor files** to the
   previously pinned archive; it is not a renamed target-generated proposal,
   publisher-signature verification, security audit or native acceptance.
3. Run the tool-input read-only plan. Separately approved staging copies exact
   matching cache bytes into a new private tool tree. Only the non-executed
   top-level Corepack marker is excluded without reading its contents.
   Missing/changed inputs stop; do not install or repair a manager to bypass this.
4. Plan the maintained isolated build against that same source commit, then run
   its explicit connected build using the private tool entry. Frozen downloads
   and repository compiler scripts are allowed; install hooks remain disabled.
   Discover and compile every supported frontend plus shared libraries, SDK and API.
5. Keep the new receipt, source/artifact inventories and private logs. Report only
   sanitized results and retained receipt hashes. Never substitute the historical
   successful build's identity for the new source.
6. Complete the configuration-management checklist in the reference. Dependency
   closure, actual services/connections, governance adapters, existing Pi roles,
   supervised SpiderClaw and signed/notarized exact-byte media remain distinct
   target acceptance checks. Compilation alone never marks them working/ready.

**Stop boundary:** no app launch, installer, service change, database/state migration,
key access, device action, signing, notarization or publication occurs in this step.

## WI-SIGN-27 — Inspect retained compiled bytes before dependency compatibility review

**Host:** the same non-root Apple Silicon Mac and account holding the completed
build. **Scope:** read-only inspection, not a rebuild or a relaxed release gate.

Use `scripts/offline/core-release/inspect_retained_build.py` with explicit
`--stage-name`, `--receipt-sha256` and `--source-commit` inputs. The corresponding
`render_retained_build_readonly.py` renders a self-contained HTML command handoff
for the exact selected receipt. No repository update on the Mac is required.

The inspector verifies receipt-bound inventory bytes, every listed compiled
artifact's bytes/size and selected source metadata. It reports differing build
and qualified preparation Node versions, and root-manifest policy gaps, without
executing either runtime. It reads no keys or application dependency contents.
It does not verify all source files, unlisted files, runtime/native/dependency
closure, publisher signatures or notarization. Operator-pinned hashes and local
metadata are not independent attestation.

Preserve historical and newer builds. A successful compilation under a different
Node version is not automatically invalid and is not automatically compatible.
Do not rewrite manifests, relabel source commits, bypass producer policy or
repeat consumed signing probes. Plan the exact-source compatibility work from
the returned result; any materialization, downloads, application execution,
signing or notarization remains separately authorized.

Source checks:

```sh
python3 -B -m unittest discover -s scripts/offline/core-release/tests -p 'test_retained_build_readonly.py'
```

## WI-SIGN-28 — Review an exact retained-source dependency policy

**Host for review:** source-review workspace; no target changes.
**Purpose:** preserve a completed historical build while explicitly resolving
missing root toolchain declarations. Do not rewrite or relabel retained source.

1. Retain the WI-SIGN-27 report and its limits. Matching compiled bytes do not
   establish runtime compatibility, publisher authenticity or signing authority.
2. Review `RETAINED_BUILD_DEPENDENCY_POLICY_PROPOSAL.json` under
   `scripts/offline/core-release/`. Its proposal binds one exact source, receipt,
   source inventory, actual compiler Node, preparation Node and pnpm identity,
   plus independently reviewed hashes of the root/API manifests, compiler,
   lockfile and workspace configuration. It is not a new build receipt.
3. Obtain explicit operator approval for **that exact source-policy alternative**
   before creating an approved policy. The committed proposal remains NOT_GRANTED.
   Do not request the already-approved GP signer identities again.
   The recorded approved alternative is now
   `RETAINED_BUILD_DEPENDENCY_POLICY_APPROVED.json`, SHA-256
   `ddc31e02b03b6d6c559518884695a2ed715d6464f0ebd2b0c1d59ef9c86bcf4b`.
   This records **policy-only** consent, not authorization to execute preparation.
4. The maintained producer's optional `--compatibility-policy` and
   `--compatibility-policy-sha256` arguments may use the proposal for `--plan`.
   Unknown paths, wrong source/tool bytes and missing approvals stop. The original
   clean-source, complete staged-source/artifact and full-tool checks still apply.
5. After policy approval, deliver one exact, verified Mac planning command with
   known private paths. Do not invent source/tool paths or update a working Hub.
6. Downloads/copying and package-manager execution require separate approval of
   the actual preparation command. Even an approved compatibility policy is not
   permission to launch applications, install, alter services, sign, notarize or
   publish. Keep runtime/native acceptance and exact-byte release gates separate.

Reference and source checks: `PRODUCTION_DEPENDENCIES.md` and its focused test
command. No change to installed Node or a repeat of certificate probes is needed
to review this alternative.

## WI-SIGN-29 — Discover Mac preparation inputs without executing tools

**Host:** same non-root Apple Silicon Mac and user account as the retained build.
**Scope:** bounded file reads only; no Node, Git, pnpm, app or signing execution.

1. Use the handoff rendered by
   `scripts/offline/core-release/render_production_inputs.py`. It embeds the
   reviewed inspector, approved source policy, Node qualification policy and
   independently pinned complete pnpm vendor review. No source checkout update
   or file installation on the Mac is required to run the inspector.
2. Run the copied command with existing system Python in isolated/no-bytecode
   mode, without sudo. Keep the Mac idle; do not modify the retained inputs.
3. The check reads the receipt-bound original source inventory. It looks in
   HOME children and one extra level under GP/source/review folders for matching
   Git HEAD metadata, then verifies every inventoried source file of a matching
   candidate. Known working Hub and retained-build roots are excluded from source
   discovery. Git cleanliness, hidden flags and linked worktrees remain unchecked.
4. It locates successful private Node records, checks their recorded policy and
   hashes the runtime without starting it. It verifies all reviewed pnpm vendor
   files in the known cache and any safely parsed retained-wrapper location;
   the exact top-level Corepack marker is inspected but never read or copied.
5. Return only the JSON between `GP_PRODUCTION_INPUT_DISCOVERY_BEGIN` and
   `GP_PRODUCTION_INPUT_DISCOVERY_END`. Missing/refused/ambiguous inputs remain
   explicit blockers; do not repair, download or rebuild to bypass them.
6. Results inform the later maintained producer plan; they are not that full
   plan, proof of dependency/native compatibility or new execution authority.
   Preparation, copying/downloads and signing still require separate exact-command
   consent. No previous signer approval or consumed probe needs repeating.

Source checks:

```sh
python3 -B -m unittest discover -s scripts/offline/core-release/tests -p 'test_production_input_discovery.py'
```

## WI-SIGN-30 — Approve a private tool copy and the maintained read-only plan

**Host:** same MacBook Pro/account. **Selected source:** the dedicated
`GuardianPosseHub-twelve-ccbab141b6e1-review` checkout, explicitly selected by the
operator instead of the separate installation-source checkout.

The WI-SIGN-29 return identified matching original source bytes, the private Node
qualification-receipt hash and all reviewed pnpm cache files. Because that cache
contains the Corepack marker, it cannot be passed directly as the producer's
regular-file tool input. Do not alter the cache or strip metadata in place.

1. Review the locked handoff produced by
   `scripts/offline/core-release/render_stage_plan.py`. Without `--approved`, its
   runtime refuses before native reads/writes. The review is not execution consent.
2. Obtain separate explicit approval for one fixed attempt: create
   `~/GuardianPosse-release-input-plan.ccbab141b6e1`, write the nine hash-bound
   preparation files, copy the reviewed pnpm vendor files using the maintained
   stager, then run the maintained dependency producer with `--plan` only.
3. After approval, render the enabled handoff. It uses the same procedure files
   and inputs; only the authority marker changes. The private Node and receipts
   are rechecked before writes. No Node signature/version or certificate probe
   is repeated. Only the existing private Node runs; pnpm/app entry points do not.
4. Source inspection reads Git pin/index/untracked metadata and hashes tracked
   bytes rather than invoking Git status or clean filters. Optional Git locks
   are disabled. The producer rechecks the complete retained source and compiled
   artifact inventory. A passing plan is not dependency or runtime qualification.
5. Preserve the new private folder, logs, copied tools and receipt on success or
   failure. An occupied attempt folder is a stop, never an automatic new attempt.
   Return JSON between `GP_TOOL_STAGE_AND_PLAN_BEGIN` and
   `GP_TOOL_STAGE_AND_PLAN_END`; do not share private logs.
6. Downloads, dependency materialization, rebuilds, application execution,
   installation, services/state/device changes, signing, notarization and
   publication remain outside this operation and require their own authority.

**Recorded decision:** the operator explicitly approved **staging and plan only**
for this fixed attempt. The enabled handoff may now be delivered. This records
permission, not evidence that the Mac operation ran or succeeded. Keep the
original locked review unchanged and do not broaden this consent to pnpm
execution, dependency preparation or signing.

**Pre-claim size refusal:** the wrapper's Node/build receipt limits must match
the maintained producer's 32 MiB JSON limit, not a smaller summary-sized cap.
Exact external receipt hashes, Node and source-metadata limits remain unchanged.
Refusals report the input role and observed/allowed bytes, not private contents.
If `attemptClaimed` and `privateNodeStarted` are both false, preserve all inputs
and the fixed attempt name; a corrected wrapper must not reset or replace a
claimed attempt. Do not infer which file exceeded a limit from an older report
that lacked the input label.

Source checks:

```sh
node --test scripts/offline/test-build-isolated-mac-hub.cjs scripts/offline/core-release/tests/production-dependencies.test.mjs scripts/offline/core-release/tests/stage-pnpm-build-tool.test.mjs
python3 -B -m unittest discover -s scripts/offline/core-release/tests -p 'test_stage_plan_handoff.py'
```

## WI-SIGN-31 — Review connected production-dependency preparation

**Prerequisite observation:** the operator returned
`PRIVATE_TOOL_STAGED_AND_READ_ONLY_PLAN_COMPLETED_NOT_QUALIFIED` from WI-SIGN-30.
The prior attempt is claimed and consumed. Preserve it as a tool/receipt input;
do not rerun the tool-staging command or rename/delete its folder.

1. Use the locked review generated by
   `scripts/offline/core-release/render_dependency_preparation.py`. Actual
   preparation is a new authority decision: running pnpm and allowing locked
   downloads was **not** approved by policy selection, staging or planning.
2. The proposed operation verifies the preceding on-disk result against the
   operator-returned observation's semantic digest, not a purported independently
   witnessed raw receipt hash. It verifies all nine staged procedure files and
   the exact private Node binary/qualification receipt.
3. With separate exact-command approval, invoke the existing maintained producer
   once with `--materialize --fetch`, selected original source/retained build,
   the already staged private pnpm, and the approved compatibility policy.
   No new tool installation or working-Hub update is involved.
4. Fixed new output:
   `~/GuardianPosse-production-dependencies.ccbab141b6e1`.
   Require at least 10 GiB free space; this is not a disk quota. An existing
   output is a stop. The producer exclusively creates its output before manager
   execution, uses a fresh source/tool/store/cache copy, disables hooks before
   manager startup, and preserves failed output without retries.
5. Review the returned dependency receipt, proposal and assembly input map.
   Successful preparation remains `PRODUCTION_DEPENDENCIES_STAGED_NOT_QUALIFIED`,
   not a signed app or complete native/import/data/resource qualification.
   Offline package metadata, generated assets with disabled hooks, native ABI
   and actual Node 22 runtime behavior remain separate acceptance checks.
6. No application start, rebuild, installer, state migration, services/devices,
   key access, signing, notarization or publication is authorized by this phase.
   Return JSON between `GP_DEPENDENCY_PREPARATION_BEGIN` and
   `GP_DEPENDENCY_PREPARATION_END`; never share private logs.

The review is execution-locked by default. Enable only after explicit consent.
The operator has now approved **connected preparation only** for the exact
reviewed command and fixed output above. Deliver the enabled handoff without
changing its source/tool/receipt bindings. This records consent, not evidence
that downloads, manager execution or candidate creation occurred. Prior staging
remains consumed and must not be rerun; real signing and application/runtime
acceptance remain outside this grant.

Source check:

```sh
python3 -B -m unittest discover -s scripts/offline/core-release/tests -p 'test_dependency_preparation_handoff.py'
```

## WI-SIGN-32 — Inspect stopped dependency preparation without retrying

The operator returned `DEPENDENCY_BUNDLE_STOPPED_PRESERVE_OUTPUT` during
`PRODUCTION_DEPLOYMENT`, with `pnpmExecutionAttempted: true` and
`reason: STAGED_SOURCE_DRIFT`. The connected-preparation grant is consumed.
Preserve `~/GuardianPosse-production-dependencies.ccbab141b6e1`, all private
logs/store/cache, the earlier tool staging, original source and retained build.
Do not retry or rename/delete output to reuse consent.

1. Run the self-contained read-only comparison produced by
   `scripts/offline/core-release/render_dependency_drift.py`. It starts only
   system Python; no Node, pnpm, network, application, repair, output creation,
   installation, services or signing.
2. The comparison checks the stopped receipt against the operator-returned
   semantic observation and the original build receipt/inventory hashes.
   It compares all inventoried retained and working files and prints at most
   40 relative paths with sizes, hashes, types and executable-mode differences.
   It never prints file contents, manifests or private logs.
3. Source modes are bound by the source inventory. Compiled-file modes are
   compared to the **current retained file**: their historical inventory did
   not record modes. This cannot independently establish historical modes.
4. Return JSON between `GP_DEPENDENCY_DRIFT_BEGIN` and `GP_DEPENDENCY_DRIFT_END`.
   Even zero differences now cannot erase the earlier stop, qualify the
   candidate, authorize changes, or restart the consumed preparation attempt.

A disposable Linux real-pnpm test did **not** reproduce the stop merely by
providing a non-executable workspace bin. Do not infer the Mac's changed file
or cause from that hypothesis. No producer integrity check has been relaxed.

**Returned Mac comparison:** all 11,373 inventoried retained/working paths were
compared, with zero retained-input differences and one private working-copy
difference: `lib/nucleus-sdk/dist/bin/nucleus-field.js` became executable.
Its 15,164 bytes and SHA-256
`2cb531d6dea5544cf23d7166aa4745a985d2aa6ca57819a3ad542dda8adec562`
are identical. This is mode-only drift relative to the current retained file,
not newly established historical mode attestation. The observed stopped receipt
SHA-256 is
`995a285eaf7f00bf6407c6387110674022ba146ae3d8e551206c321c65e25355`.

The source-pinned SDK manifest declares `nucleus-field` at this exact target.
`DEPENDENCY_EXECUTABLE_MODE_POLICY_PROPOSAL.json` proposes normalizing only
that hash-bound regular file to `0755` in a **future fresh private copy**, with
a separately recorded transformation and all other integrity checks retained.
The policy is `NOT_GRANTED` and `PROPOSED_NOT_IMPLEMENTED`; it is not a command,
new attempt authorization or a change to either consumed directory. Policy
approval, implementation/review and exact-command execution consent remain
distinct. Do not issue another preparation command on this observation alone.

```sh
python3 -B -m unittest discover -s scripts/offline/core-release/tests -p 'test_dependency_drift.py'
node --test scripts/offline/core-release/tests/production-dependencies.test.mjs
```

## WI-SIGN-33 — Approved compiled-CLI permission policy, no execution grant

The operator selected **Approve permission policy only**. The original proposal
remains `NOT_GRANTED`; the separate
`DEPENDENCY_EXECUTABLE_MODE_POLICY_APPROVED.json` records the exact-file policy
approval with `executionAuthorized: false`. Approved document SHA-256:
`114ea642b994627d1f2ac1cb20cb973b3fa6018dbdf7485a65c161396d6a763f`.

**Implemented, source-tested, not Mac-qualified:** the new
`compiled-cli-copy-preparation.mjs` verifies the declared bin manifest, source,
build/stopped receipts and the one compiled CLI's path, size and hash. In a
future separately authorized operation it will create a new private input copy,
set only this copied CLI to `0755`, record its input inventory/transformation
and pass that normalized copy to the **unchanged** strict dependency producer.
It never chmods the original build, selected source or either consumed attempt.

All other byte/mode/runtime/tool/policy checks remain active. The original
nine-file procedure and delivered commands are unchanged; do not rerun them.
The compiled mode basis remains current-retained-file comparison, not
historical mode attestation. Keep the outer transformation receipt alongside
the future dependency evidence; a normalized copy is not the historical build.

Source verification covers a compiled (not merely tracked-source) CLI, policy
and metadata mismatches, unrelated drift, preserved failures, original-input
reverification, and actual offline pnpm deployment with code/hook sentinels.
Linux fixtures with injected runtime checks do not qualify a Mac execution.

**No enabled Mac command has been issued for this new producer.** A future
handoff must receive its own exact-command approval and stage the new module
and approved policy in a fresh location, without overwriting old procedure
bytes. Native dependency/import/data/ABI acceptance, resource assembly,
application execution, installation, keys/signing/notarization and publication
remain separate and unauthorized by this grant.

```sh
node --test scripts/offline/core-release/tests/production-dependencies.test.mjs
```

## WI-SIGN-34 — Locked review of the corrected connected attempt

The operator authorized **preparing a locked command review only**. That is
not approval to stage files or run Node/pnpm on the Mac. Generate the review
with `render_mode_copy_review.py --output <review-file>`; that review-only CLI
has no enabling option. The embedded command uses `authority: NOT_GRANTED`,
refuses before Mac input reads/writes/processes, and has a disabled copy button.
Do not issue an enabled version without separate exact-command consent.

**Separate execution consent now recorded:** the operator selected **Approve
new preparation only** for the unchanged reviewed command. The enabled handoff
may differ only in its authority marker and presentation state. This grants
one new corrected connected-preparation attempt at the fixed claim below,
not installation or signing. No native execution result has yet been returned
for this grant. The original review stays locked and both older attempts remain
consumed; never reuse their approvals or output directories.

The complete review proposes a single exclusively claimed new directory:
`~/GuardianPosse-production-dependencies-modecopy.ccbab141b6e1`.
Require **20 GiB free**, not a disk quota. Keep both prior consumed directories
and the working Hub/LSOA, selected source, retained build, private Node, original
caches and tools unchanged. An occupied new claim stops; never auto-rename,
clean or resume it.

1. Before the claim, verify the exact original plan/stopped/build receipts,
   Node/receipt, and nine historical procedure files. Reuse the already staged
   pnpm tool input; do not repeat tool staging or signing probes.
2. After a future approval only, copy the unchanged nine files and the new
   mode-aware producer, tracked runner, reviewed entry and approved mode-policy
   document into the fresh claim's `procedure/`. No prior procedure is overwritten.
3. The entry invokes the mode-aware producer with explicit `--materialize --fetch`,
   original source/build/policy bindings, exact stopped receipt and output
   `candidate/`. It normalizes the approved CLI only in
   `candidate/normalized-build-source/`; the unchanged strict producer runs
   within `candidate/dependency-candidate/`, using fresh store/cache and
   hook-disabled, frozen production-only hoisted deployment.
4. pnpm phases retain the original ten-minute/1 MiB limits and stripped
   environment. The entry tracks its live package-manager groups and aborts
   those groups on SIGTERM/SIGINT; the handoff has a 25-minute/2 MiB bound,
   requests cooperative cleanup first, and labels forced termination as
   descendant-unverified. Preserve uncertain output and do not retry.
5. Retain the outer handoff and normalization receipts, input inventory,
   transformation and downstream evidence. Return only JSON between
   `GP_MODE_COPY_PREPARATION_BEGIN` and `GP_MODE_COPY_PREPARATION_END`.
   Private directories, process limits and environment stripping are not an
   OS filesystem/network sandbox or independent host attestation.

Success still means an unqualified dependency candidate. No application or
dependency entry point, rebuild, installation, state/services/devices, key
access, new certificate probe, signing, notarization or publication is included.
The policy's `executionAuthorized` remains false; execution consent must be for
this new exact command, never inferred from policy-only or review-only approval.

Source checks:

```sh
python3 -B -m unittest discover -s scripts/offline/core-release/tests -p 'test_mode_copy_handoff.py'
node --test scripts/offline/core-release/tests/tracked-preparation-runner.test.mjs
```

## WI-SIGN-35 — Retain final-PR findings and inspect content metadata only

**Standing instruction:** retain all repairs, gaps, source changes and verification
evidence for the final PR in
`scripts/offline/core-release/FINAL_PR_REPAIR_REGISTER.md`. Do not rely solely
on chat, temporary outputs or automatically archived task suggestions. Keep
open gaps visible; do not create/push a PR or promote source without a separate
instruction. Keep secrets, private logs, raw maps and customer state out of it.

**New field observation:** the corrected attempt was claimed and executed the
approved one-file copy transformation. Original retained-input reverification
was `PASS`. It then stopped at `PRIVATE_KEY_CONTENT_REFUSED` while inventorying
the deployed dependencies. All 13 reported procedure hashes matched the reviewed
source. The grant is consumed; preserve the entire mode-copy attempt and both
older attempts. No accepted dependency candidate, app launch, installation,
signing or release readiness was reported.

1. Use the read-only handoff from `render_dependency_material.py`. Only system
   Python reads the existing stopped receipt graph/transformation and deployed
   dependency files; it never starts Node/pnpm, fetches, writes, repairs or retries.
2. The scanner returns bounded relative names, hashes, sizes, marker line,
   sanitized package identity and a coarse text-shape category. **Never return
   key bytes, file snippets, PEM blocks or private logs.**
3. A private-header match might be a source string, a fixture or credential
   material. The report alone establishes none of these dispositions.
   Text-shape categories are not credential validation, an exception policy or
   approval to remove files. Keep the strict producer unchanged.
4. Return JSON between `GP_DEPENDENCY_MATERIAL_BEGIN` and
   `GP_DEPENDENCY_MATERIAL_END`. Limits/mismatches stop or bound the inspection;
   unfollowed links and truncation remain explicit.
5. Retain observations and any subsequent repair/test evidence in the final-PR
   register. The receipt graph does not historically seal the dependency tree;
   returned file hashes are current local observations. Resolve the actual offending paths before proposing another
   preparation policy or attempt. Historical modes, native ABI/import closure,
   full assembly, runtime acceptance and signing remain separately unqualified.

```sh
python3 -B -m unittest discover -s scripts/offline/core-release/tests -p 'test_dependency_material.py'
```

**Follow-on finding:** the returned inspection completed 38,399 files /
340,269,266 bytes, with 15 flagged files, no skipped links and no truncation.
Public registry/archive comparison matched all 15 file hashes/sizes and all
eight package manifests. Thirteen files carry documentation, parser or native
library delimiter matches; **Clerk fixture declarations and the ImapFlow TLS
fixture also contain escaped PEM-shaped private-key strings**. The raw-file
text-shape category does not exclude those decoded fixture strings.

See `scripts/offline/core-release/PUBLIC_DEPENDENCY_MARKER_REVIEW.md` and its
metadata-only provenance record. Public package identity is not production
admission, independent publisher authentication, original-lockfile verification
or a claim that the deployment is secret-free. Keep the two fixtures blocked
pending separate use/exclusion review; never broadly exempt vendor directories
or declarations. No removal, new Mac attempt, installation or signing was
authorized by this investigation. Carry its evidence and open repair scope
into the final PR.

## WI-SIGN-36 — Review the source-only dependency-content repair

**Authority recorded:** the operator approved **Prepare repair and tests** only.
The policy proposal remains `NOT_GRANTED` / `executionAuthorized: false`.
No fixture removal on the Mac, another preparation attempt, installation,
signing, notarization, publication or source/PR promotion was approved.

1. Review `scripts/offline/core-release/DEPENDENCY_CONTENT_SOURCE_REPAIR.md`
   and `DEPENDENCY_CONTENT_POLICY_PROPOSAL.json`. The fixed adapter proposes
   retaining 13 exact public delimiter files and omitting only the exact Clerk
   fixture declaration and ImapFlow TLS fixture from a fresh candidate copy.
2. No broad vendor, extension or test-folder exception is allowed. Source
   inputs, working Hub, retained builds and all consumed attempts stay unchanged.
   The source engine verifies exact bytes/package/manifest/marker scope before
   copying, then rechecks source/policy/output and records omission evidence.
3. Public export and bounded static-reference review supports a proposal only.
   It is not complete compiled/dynamic-use proof, ABI compatibility or release
   acceptance. The copy stage explicitly does not verify source/build binding.
4. A new cross-check found four observed versions absent from the original Git
   source lock. The retained postbuild lock may require separate reconciliation;
   do not infer tampering. The fixed production adapter refuses with
   `DEPLOYMENT_LOCK_BINDING_REVIEW_REQUIRED`, even with a policy marked approved.
5. Preserve the block until the actual retained and stopped deployment locks
   are compared read-only against their inventory/receipt hashes. Do not
   update a lock, rerun pnpm, prune a fixture or reuse any consumed grant.
6. No native CLI or preparation handoff is enabled by this source candidate.
   Future producer integration and any actual native action need separate
   review, source/tool/runtime integrity preservation and explicit authority.
7. Retain the implementation, regression results and unresolved lock gap in
   the final-PR repair register.

Source verification (disposable synthetic fixtures; no real fixture key bytes):

```sh
node --test scripts/offline/core-release/tests/dependency-content-copy.test.mjs \
  scripts/offline/core-release/tests/production-dependencies.test.mjs
```

## WI-SIGN-37 — Compare retained and deployed lock metadata read-only

**Authority:** prepare the read-only comparison only. The operator runs the
delivered command on the same Mac/account; no remote execution is implied.
All consumed attempts, retained build and working installation remain untouched.

1. Use the handoff from `render_dependency_locks.py`. Existing system Python
   performs bounded reads only. No Node, pnpm, Git, external YAML parser, network,
   copying, repair, application, service, installation or signing runs.
2. Bind the stopped handoff to its exact hash returned by the previous metadata
   observation, then compare the handoff/producer/downstream receipt graph and
   transformation. Verify the retained build receipt and its postbuild inventory;
   verify the transformation-bound copy-input inventory.
3. Require a unique unchanged root-lock row shared by both inventories. Compare
   the retained build, normalized copy and working-source root locks against
   that byte/size binding. This is not a fresh verification of all source files.
4. Inspect the stopped deployment root lock and `node_modules/.pnpm/lock.yaml`
   if present. Their hashes are current observations, not historical seals.
   Missing optional locks are explicit; missing required locks or unsafe,
   changed, linked, unbound metadata stops the comparison.
5. Report only the eight known packages' sanitized version membership and
   public-integrity-match booleans, known role-relative paths, hashes and sizes.
   Check current deployed manifest hashes against their previous public
   observations. Never export lock contents, URLs, auth fields, arbitrary
   package fields, key material or private logs.
6. The PNPM 9 packages-map reader is deliberately limited and never evaluates
   YAML tags, merges, aliases, plugins or constructors. Unsupported formats,
   duplicate/unparsed target entries and unknown integrity shapes are explicit.
   A version in a packages map does not prove graph selection. No result
   automatically clears `DEPLOYMENT_LOCK_BINDING_REVIEW_REQUIRED`.
7. Return JSON only between `GP_DEPENDENCY_LOCKS_BEGIN` and
   `GP_DEPENDENCY_LOCKS_END`. Preserve all output if it refuses; do not update
   locks, prune fixtures, retry preparation or reuse any consumed grant.
8. Retain the comparison source, regressions and eventual sanitized observations
   in the final-PR repair register. Source checks are not a native lock read.

Bounds: 32 MiB per receipt/inventory/lock, 2 MiB per deployed manifest, 256 MiB
and 64 completed reads total; 500,000 lines and 65,536 characters per line;
eight targeted packages and 25 entries per package. Metadata identity is
rechecked during and after reads, but this is not an atomic filesystem snapshot
or independent host attestation.

**Returned field finding:** all three required root locks matched the original
Git hash and their receipt/inventory binding. The deployment modules lock had
four different targeted versions; all eight deployed pins/manifests matched the
prior public-package observations. See the final-PR register and
`evidence/dependency-lock-operator-observation.json` for the exact sanitized
comparison. This narrows the unresolved gap to deployment version selection,
not changed root-lock bytes. It does not explain the mechanism, verify the full
graph or remove the preparation blocker. Do not repeat this inspection merely
because a historical instruction says actual lock evidence was still pending.

```sh
python3 -B -m unittest discover -s scripts/offline/core-release/tests -p 'test_dependency_locks.py'
```

## WI-SIGN-38 — Review the source-only lock-preserving replacement

**Authority:** source regression and repair preparation, not native execution.
There is no new Mac command. Preserve all historical procedures and consumed
attempts; keep the working Hub, retained source, content proposal and production
block unchanged.

The pnpm 10.26.1 legacy deployment handler resets frozen enforcement and, with
hoisted linking, disables lockfile use. A real disposable synthetic-registry
fixture reproduced newer dependency selection while source lock bytes stayed
unchanged. Normal frozen production installation retained the pin and refused
manifest mismatch, missing lock and an empty offline store without fallback.

Review `LOCKED_WORKSPACE_SOURCE_REPAIR.md`,
`evidence/locked-workspace-source-reproduction.json` and
`locked-workspace-plan.mjs` in the release source. The exact plan rejects legacy
deployment and keeps hook/manager controls, but produces a workspace layout,
not the old portable deployment. Full resource mapping, link/bin and native
runtime closure remain separate gates. The old 15-file content proposal is
bound to different re-resolved versions and cannot automatically cover the
correctly locked output.

Source verification only, on the approved disposable test runner:

```sh
node --test scripts/offline/core-release/tests/locked-workspace-plan.test.mjs
```

Expected: **6 passed, zero skipped** using existing pnpm 10.26.1. This does not
verify the actual Mac's full graph, authorize a source promotion or consume/create
a native grant. Carry the implementation, regression and unresolved assembly/
content-review gaps into the final PR; do not run the candidate as an installer.

## WI-SIGN-39 — Review the source-only workspace assembly adapter

**Authority:** source adapter preparation only. There is no new Mac command,
native integration, policy activation or signing grant.

Review `FROZEN_WORKSPACE_ASSEMBLY_SOURCE_REPAIR.md` and
`frozen-workspace-assembly.mjs`. The generic engine copies an externally pinned,
already installed workspace into a fresh private output, preserving both locks,
assets, normalized executable modes and bounded internal workspace package links.
It excludes only the two recorded pnpm installer-cache names, not lockfiles,
and applies private-content and supported credential refusals before exclusion.
It rechecks input/review/output bytes, records exact transformations, refuses
unsafe links and occupied output, and retains failures without automatic retry.

The fixed native entry always refuses. Inventory hashes/copy consent do not
prove frozen installation, source/build/tool authority or native approval.
Customer resource projection, correct-version content review and physical
runtime/import/ABI acceptance remain blocked. Preserve the old procedures,
inactive content policy and consumed attempts; never use the old node_modules
copier against the new workspace layout.

Source-runner verification only:

```sh
node --test scripts/offline/core-release/tests/frozen-workspace-assembly.test.mjs \
  scripts/offline/core-release/tests/locked-workspace-plan.test.mjs
```

Expected: **23 passed, zero skipped**, including real pnpm workspace installation
and assembly in disposable synthetic fixtures. Carry the adapter, tests,
installer-cache finding and all remaining gates into the final PR.

## WI-SIGN-40 — Advance the frozen Mac preparation path

**Host:** source review workspace first; no Mac command is issued by this section.

1. The maintained dependency producer now composes the tested normal frozen
   workspace install instead of legacy deploy. It preserves the existing
   source/build/tool/Node checks, exact-copy mode policy, stripped environment,
   hook disabling, private outputs, timeouts and original-input reverification.
   It does not reuse an old attempt, change a source lock or enable scripts.
2. Successful preparation now means
   `FROZEN_WORKSPACE_INSTALLED_REVIEW_REQUIRED`. The complete installed workspace
   stays under its new private `work/source`; the recorded root and installed
   lock hashes are metadata observations, not full selected-graph verification.
   There is no portable dependency payload or file map for the old copier.
3. A real normal install can chmod a source-declared CLI. That is still a
   source-drift failure unless covered by a separately approved exact-copy
   policy. The compiled-CLI rule is not permission to normalize every CLI.
   No public-marker exception, fixture omission or resource approval was added.
4. Before a new Mac run, admit and independently pin the repaired source through
   the canonical protected review process. The current producer also imports
   `locked-workspace-plan.mjs`; an old 13-file procedure delivery is incomplete
   for it and must not be edited or replayed. A future reviewed handoff needs
   its full updated module closure and a separate fresh-attempt decision.
5. After that source and handoff review, perform one new private preparation
   only under its exact approved scope. Review the resulting graph, corrected
   content, links and customer resource projection before app construction.
   Application signing, Installer signing, notarization and installed/reboot/
   customer-workspace acceptance follow separately on the Mac.

Source verification uses the production-dependency, locked-workspace-plan and
frozen-workspace-assembly suites. The legacy drift reproduction is an immutable
test-local negative control, not a call through the repaired producer.
The source-only `map-frozen-runtime.mjs` successor now binds explicit reviewed
file selections to unchanged `hub/` and `runtime/` paths and preserves admitted
package-link geometry. Its distinct proposal format is not accepted by the
existing native packager and cannot grant approval. It requires complete
inventoried API/SDK/frontend/dependency trees and refuses missing entries,
unreviewed bytes and unsafe links. All readiness and activation flags stay false.
Review its input schemas, synthetic test evidence and unresolved consumer/alias
constraints in `FROZEN_WORKSPACE_ASSEMBLY_SOURCE_REPAIR.md`; this is source-runner
engineering evidence, not a new Mac procedure or permission to copy a full repo.
The separately approved source-only `project-source-alias.mjs` helper can now
produce a fresh private projection after binding the exact known public alias,
complete pinned source assets and retained build/artifact records. It omits only
that source alias plus the documented installer caches, keeps built assets and
package links, and requires the ordinary strict output review before emitting
mapper-compatible review bytes. Its special input review is not a normal
workspace approval; direct CLI/native execution remains refused. Missing/extra
assets, changed targets, drift and occupied outputs stop rather than relax gates.
This was exercised with synthetic fixtures only, not an actual retained Mac
build or installed customer payload. Follow the existing engineering reference
for the exact data/consent contract; no new Mac command is issued here.
The separately approved source-only `stage-mapped-bundle.mjs` successor can
stage that verified map into a new private review candidate, preserving selected
files, modes and package links. It recomputes the map from independently pinned
input reviews and rechecks original inputs plus exact delivered bytes/link
targets before issuing a source-only staging receipt. Its distinct candidate
inventory is not a native resource approval; default native inspection and the
fixed workspace entry still refuse. The separately reviewed linked-resource and
core-package schemas in NATIVE_APP.md/PACKAGING.md now preserve the exact internal
Hub package links through source-tested app/package construction. They require
distinct externally pinned reviews, including the exact mapped candidate hash
for resource review; a proposal cannot approve itself. Escapes, arbitrary aliases,
store/file links, linked ancestors and changed targets still refuse. The shared
reviewed-package-links.mjs helper must travel with both builders in any future
reviewed source/tool closure. No historical procedure is edited or replayed.
Synthetic composition and refusal tests do not
qualify dependency closure, runtime trust, Mac execution or signing. Review the
engineering reference for the library-only consent contract; no actual retained
Mac input was staged and no new Mac command or production permission is issued.
Preserve the working installation, three consumed attempts, historical procedure
bytes and inactive policies. Nothing in this section grants a push, merge,
download, Mac execution, signing, installation or cloud publish.

### Source-only prebuilt startup isolation — not an installer handoff

The opt-in `start.sh` flag `--prebuilt-only` is an engineering profile, not a
cutover instruction for the installed Hub. Default startup and
`start-hub-full.sh` are unchanged. Before loading local configuration, this
profile requires compiled API/worker/SDK entries, all eleven configured web
outputs and a bounded inspection of module trees. Named build tools including
picomatch, Vite, Vitest, tsx and TypeScript cause refusal; linked packages are
inspected, escapes/state links/file links refuse, and no files are pruned.
The inspector does not execute candidate application code and explicitly leaves
runtime closure, build binding, native qualification and release readiness false.
It assumes a trusted idle host, not protection against a malicious local writer.

When admitted, this profile selects `NODE_ENV=production`, compiled Node API/SDK entries and the
builtin-only `hub-built-web.mjs` loopback server instead of package-manager
development commands or Vite. Missing/stale frontend build/authentication
markers refuse rather than build or restamp. Those existing markers are not
portable build attestations; this does not qualify relocating a source workspace
or consume a new native resource review. Matching build provenance, dependency
content and customer projection still require separate review. No new marker,
credential, signing identity or approval is generated. Existing readiness,
audit-storage and model gates remain; pnpm is no longer a runtime prerequisite
only in this explicit profile.

The web server serves built assets and HTML routes, forwards same-origin API
requests to the selected loopback API without inventing authentication, preserves
bearer/cookie/status/body semantics, and never retries an uncertain request.
Forwarding headers are refused, not erased into local-operator authority.
External Host names, filesystem escapes and hidden files refuse. WebSocket
upgrades return 501; the API idle timeout is 120 seconds. External reverse-proxy,
WebSocket and end-to-end installed-product compatibility are not qualified.

The QS lint-config reference is now a development dependency, with only its
lock importer classification changed. This alone does **not** exclude tooling:
fresh Linux offline/frozen/hook-disabled production-only installs using either
all 37 manifests or only the eleven declared API/SDK runtime-workspace manifests
still physically installed picomatch 4.0.5 under the existing hoisted layout.
Neither metadata fixture contained source/build outputs and neither is a
customer payload. Do not copy either tree or delete files to satisfy the guard.
The maintained mapper still requires every inventoried dependency file.
An independently reviewed production dependency layout/content closure is
unresolved. GitHub withdrew picomatch advisory GHSA-fc5q-39xc-vjpf on
2026-11-18 at 15:38:56Z; the earlier audit failure is historical, not a current
unpatched-advisory finding. Protected qualification must still pass on the
exact source head at the unchanged audit threshold. The later recorded audit
passed without changing that threshold. Withdrawal is not a patch
or approval of untrusted patterns. No override, waiver or experimental
mitigation was activated.

Native planning now checks the repository's exact `>=22.23.4 <23` Node policy
with pnpm 10.26.1 rather than the obsolete literal `22.x`. This does not change
an externally approved executable hash or authorize a historical Mac attempt.
The source HTTP/filesystem/CLI tests, frozen installation and build checks are
engineering evidence only: no installed-Hub activation, Mac execution, signing,
notarization, installation or release acceptance is granted here.

### Source-only isolated runtime layout review — no customer install

The separate `isolatedWorkspacePlan` is **not** the default producer command.
It keeps the frozen lock, offline selection, disabled hooks, private copy store
and explicit Node/pnpm policy, but proposes `node-linker=isolated`,
`hoist=false` and `--filter-prod=@workspace/api-server...`. An actual pnpm
10.26.1 Linux fixture reproduces an unrelated synthetic picomatch package in
the hoisted control and excludes it from the isolated candidate, while
preserving workspace data and links. A full-metadata Linux observation of the
current source excluded the named build tools and resolved 1,007 literal
compiled API/SDK imports without executing application code. One computed
import and dependency-internal conditional imports remain unqualified.

`inspectIsolatedWorkspace` inventories all bytes and modes, canonical
workspace and virtual-store package links, package identity and pinned root
lock. It reports, rather than suppresses, private-key markers and build-tool
manifests. Strict review and the **separate, explicit** source-only copy
refuse any such finding; the copy rechecks both inputs and output and
preserves failed output and receipt. Neither inspection nor source-only copy
calls pnpm, loads application code, removes arbitrary files or grants native
approval. The old hoisted scanner, link consumer and native adapter retain
their refusals. Copy review of a different lock or package version cannot
reuse an older fixture exception.

The retained Linux observation found 13 vendor private-key-header matches across
six packages, including a fixture declaration with a complete key-shaped block.
All 13 compared files matched public npm archive bytes whose integrity matched
the retained lock. Public provenance is **not evidence of credential safety**,
does not establish a live private key, and does not authorize content omission.
The strict source copy still refuses this candidate. Its 1,078 observed links
include 1,064 virtual-store links and 14 workspace links; existing native
consumers reject virtual-store links even when supplied review rows.
These are historical candidate observations, not a new built-candidate attestation.
Separately authorized exact-content disposition, complete dependency/asset/ABI
verification and a reviewed native virtual-store consumer remain required.
GitHub's withdrawal of the picomatch advisory, described above, removes that
specific historical advisory finding, not these content/native blockers or the
requirement for fresh protected audit checks. Excluding build tooling from a
runtime does not itself clear a source audit. Preserve the existing working Hub
and historical source, tool, build and Mac evidence.
No Mac install, signing, Keychain, service or operational database action is
authorized by this source-only review.

### Exact-content and native-layout prototype — source review only

`isolated-content-policy.mjs` proposes dispositions for exactly thirteen
hash/size/marker-count-bound files in six exact-version package manifests,
bound to the retained root lock and provenance report. It does not reuse the
historical content policy for different package versions. Twelve delimiter or
documentation files are retained byte-for-byte. Only the exact Clerk backend
3.23.1 fixture declaration is omitted from a **new source-only prototype**.
The public archive matched that file, but public provenance alone is not
credential safety. Its reviewed package exports do not expose the fixture;
the prototype also refuses any literal `fixtures` reference in sibling
JavaScript, declaration or JSON files. This bounded static check does not
establish dynamic import, standalone consumer or runtime compatibility.
Original packages and licenses are not edited.

`isolated-native-prototype.mjs` requires external hash-pinned policy and full
input review plus separate single-copy consent. It copies into a fresh owned
private directory under `hub/`, preserves canonical workspace and virtual-store
links, and omits only that fixture and the two existing installer metadata
classes. Every link target manifest must remain in the payload inventory.
It rechecks original input, policy, review, all copied bytes/modes, directories
and link texts; a failed copy preserves its stopped receipt and output. No
occupied output is overwritten, no dependency manager or application is run,
and no CLI enables native execution.

The prototype has a distinct `gp.source-only.isolated-native-prototype.v1`
schema. It is **not** an app bundle or customer resource approval; it contains
no newly qualified native runtime and is not accepted by the existing native
resource/package consumers. Their guards, fixed native entry and global
private-key scanner remain unchanged. All production, native-compatibility
and release-readiness flags remain false, and policy approval is NOT_GRANTED.
The Linux experiment preserved 1,078 links and 37,477 payload files, retained
the twelve exact delimiter files, and omitted one fixture plus two installer
metadata files without executing payloads. This is exact-copy engineering
evidence, not frozen-install/build attestation, complete import/export/peer/data
closure, ABI compatibility, signing, notarization or physical Mac/Pi acceptance.
Native producer integration and customer promotion still need separate review.

### Mac ARM64 dependency plan — library only, not a preparation command

`mac-arm64-dependency-plan.mjs` exports `macArm64DependencyPlan` and its strict
recomputation verifier. It emits a separate
`gp.source-only.mac-arm64-dependency-preparation-plan.v1` data schema, not an
executor, CLI, receipt approval or new installation procedure. The plan accepts
only Darwin ARM64, an explicit offline/no-fallback or proposed registry-acquisition
mode, a canonical absolute work location and closed declared evidence references.
Source/build commit pins must match. The root lock and limited Node policy must
match their reviewed exact hashes; source/configuration/build inventories,
compatibility policy, Node receipt and pnpm review/entry hashes are mandatory.
These are **declared references**, not inspected files or independent attestation.

The proposed pnpm 10.26.1 arguments retain frozen, hook-disabled, production-only
isolated selection and add Darwin/ARM64 package-selection flags. Those flags
do not verify the running host. The two expected Mac packages are already
locked: Sharp 0.35.5 and libvips 1.3.4. No version upgrade is proposed. The
private child-environment template deliberately omits PATH: a future executor
must bind the approved absolute Node/pnpm pair without borrowing the working
HOME, service configuration or application secrets. The existing Node 22.23.5
policy's parser/version scope is not permission for build or payload execution.

No source, lock, tools, archives, directory ownership/freshness, binary formats
or network availability are inspected by this library. It does not create a
workspace, install packages, run hooks or payloads, or supply native resources.
Even registry-acquisition mode leaves network/execution approval false.
The old materializer remains hoisted, the isolated helper remains offline-only,
and native consumers still refuse unapproved virtual-store resources.
Any future executor needs separately reviewed code, an approved matching Mac
build/source, actual fresh private-path checks, controlled acquisition/offline
replay, archive/graph/asset/ABI review and target-host qualification. Historical
evidence is immutable; neither matching lock bytes nor this data schema permits
substituting the older content scope's source pin for the chosen release source.

### Read-only Mac evidence preflight — no executor or approval

`mac-arm64-evidence-preflight.mjs` exports `reviewMacArm64Evidence` as a library
only. Supply an external plan file and its independently selected SHA-256, the
matching plan options, separate source/build/records/pnpm roots and explicit
paths for the original source inventory, package-manifest inventory, Node policy,
Node receipt, pnpm review and compatibility policy. There is no CLI, output
writer, automatic inventory generator, install command or native resource
admission. The future work path is not created or checked for freshness.

The library verifies exact plan bytes and recomputation, then reuses the
maintained read-only dependency input checks. These run bounded Git
`rev-parse`, `ls-files` and `ls-tree` probes with optional locks, lazy fetching
and transports disabled, and
read recorded file bytes; they do not run the package manager, private Node,
compiler, application or payload. The clean local Git pin, original source
inventory, completed Mac-build receipt, postbuild inventory, recorded compiled
artifacts, reviewed pnpm tree/entry and Node policy/receipt must agree.
Root manifest, workspace configuration and lock bytes must match both source
and build. A declared generated-source change cannot waive those metadata pins.

The separately pinned manifest inventory is a path-sorted JSON array containing
exactly `{ "path": ..., "sha256": ... }` for the root and **all committed**
`package.json` files, including dependency-free packages absent from lock
importers. This is a conservative source manifest set, not workspace-pattern
resolution or dependency-graph qualification. Ignored/unrecorded source files,
unrecorded build files and installed dependency closure are not reviewed.

Retained source without root manager/engine metadata continues to use the
existing retained-build policy without changing its historical approval.
Source declaring that metadata instead requires the distinct
`gp.source-only.mac-arm64-input-binding-policy.v1` document: matching source
commit, source-inventory hash, build-receipt hash, recorded build Node,
preparation Node 22.23.5, pnpm 10.26.1 and pnpm-entry hash, with
`approval=NOT_GRANTED`, `executionAuthorized=false` and `releaseReady=false`.
That document states checksum bindings only; it is not an execution grant.

A second complete readback and rechecks of the pinned evidence detect observed
drift. Success emits a separate `gp.source-only.mac-arm64-evidence-readback.v1`
result bound to the original plan SHA-256 and never edits the plan. Only
`declaredInputReadbackVerified` becomes true: independent attestation, source
approval, actual Node executable/host verification, execution/network authority,
native compatibility and release readiness remain false. Receipt labels are
not independent witnesses. Rechecks assume a trusted idle host, not protection
against a malicious same-user process, an atomic filesystem snapshot or proven
crash durability. The source-host Git behavior is fixture-tested; actual target
Git/tool compatibility remains a separate host gate. Missing, inconsistent, unsafe or drifted inputs stop with
sanitized errors; no new state, approval or recovery action is inferred.

### Controlled Mac dependency executor — source review only, no operator CLI

`mac-arm64-dependency-executor.mjs` adds a separate library
`prepareMacArm64Dependencies`, not a default producer, installation command,
native resource consumer or release-signing step. Direct invocation refuses.
Do not run it on a Mac from this source-review handoff. A later operator
procedure, exact source review and separate target execution approval are
required. The existing plan, read-only preflight, limited Node policy and
historical build/Node receipts are unchanged and grant no new execution scope.

The closed library options are `preflightOptions`, `readbackFile`,
`readbackSha256`, `approvalFile`, `approvalSha256` and `executionConsent`.
The readback JSON must exactly equal a fresh `reviewMacArm64Evidence` result
and match its externally selected hash. Consent must equal
`EXPLICIT_SINGLE_FRESH_MAC_ARM64_DEPENDENCY_PREPARATION`. Neither input is a
native resource approval.

The separate, externally hashed approval JSON must contain exactly:

- `schema=gp.mac-arm64-dependency-preparation-approval.v1` and
  `scope=SINGLE_FRESH_ISOLATED_DEPENDENCY_INSTALL`;
- the exact plan `sourceCommit`, `planSha256`, `readbackSha256`, fresh absolute
  work root as `workingDirectory`, and matching `networkMode`;
- `nodeExecutionScope=PINNED_PNPM_VERSION_AND_FROZEN_ISOLATED_INSTALL_ONLY`,
  `executionAuthorized=true`, `nativeAdmissionAuthorized=false` and
  `releaseReady=false`.

This is an explicit operator instruction, not a cryptographically authenticated
approval, publisher signature or independent attestation. Do not manufacture
one merely because source tests passed. It authorizes neither compilation nor
application execution and does not rewrite the earlier parser-only Node policy.
The default runtime gate independently requires the exact qualified private
Node path/member hash, Node 22.23.5, non-root Darwin ARM64 host and matching
retained evidence. Fixture-only adapters do not establish any of those target
facts; this library is not an untrusted-caller security boundary.

Before creating anything, the executor recomputes the plan and complete input
readback, checks the separate instruction, and requires a canonical operator-owned
private parent. Work creation is exclusive: occupied directories, links and
earlier attempts are never reused, removed or repaired. Only inventoried retained
build rows and reviewed pnpm files are copied into the fresh private workspace;
original source/build/tool records remain separate. The selected current Node
runs the copied manager with fixed flags, a private allowlisted environment,
disabled hooks/scripts and frozen isolated production selection. Inherited
secrets, NODE_OPTIONS and NODE_PATH are not passed to that manager.

Version checking is bounded to 30 seconds, installation to 600 seconds, with
one MiB of combined output per invocation and bounded termination observation.
These are per-invocation bounds, not a whole-operation deadline, disk quota,
OS sandbox or proof against descendants escaping a process group. Offline
mode never falls back to downloads. Its fresh private store is **unseeded by
default**; the separate source-only import lane below can copy an explicitly
reviewed snapshot. Cache misses still fail. Registry acquisition requires the matching explicit
plan and separate instruction. No network availability or OS-level no-egress
property is inferred from pnpm flags.

Original input bindings, runtime, staged source and manager inventories are
rechecked across dispatch. A zero child exit is not acceptance: isolated-layout
metadata and final input checks must also pass. The private, inode-guarded
`mac-preparation-receipt.json` records the current phase and sanitized failure;
private bounded manager logs remain in that stage. Timeout, cancellation,
output overflow, wrong version, drift and I/O failures stop without retry,
fallback, deleting outputs or guessing completion. A receipt write/flush failure
is itself a refusal: preserve the whole stage even if its JSON is incomplete.
Power loss or parent-process death can prevent receipt completion and child
cleanup; no crash durability or proven descendant termination is claimed.

`MAC_DEPENDENCIES_PREPARED_REVIEW_REQUIRED` means only that the bounded install
and declared checks completed. `inputApproval=NOT_GRANTED`, payload execution,
dependency closure, content policy, native compatibility, customer payload,
installation, signing and release readiness remain ungranted/false. The two
installed metadata hashes are not a complete output inventory, workspace graph,
archive verification, native ABI proof or protection against malicious same-user
replacement. Existing native consumer refusals and final release gates remain.

### Optional pinned offline-store import — source review only

**Later native-consumer review is separate.** The source AppKit builder accepts
`gp.native-hub-isolated-resource-review.v1` and the core preparer accepts the
distinct `gp.core-package-isolated-input-review.v1`. Each is a new, externally
hash-pinned full review, not a renamed preparation/prototype receipt. The
resource review binds `rootLockSha256` to both clean source and delivered Hub
lock bytes; the package review independently binds the delivered lock and full
package paths. Both inventory exact files and package links, including their
target-manifest hashes and `WORKSPACE_PACKAGE`/`VIRTUAL_STORE_PACKAGE` kinds.

Only canonical, owned, in-Hub `.pnpm/<name@version[_peer-suffix]>/node_modules/`
package targets with matching name/version are added. Store-internal workspace
back-links, escapes, aliases, cycles, linked ancestors and hardlinks refuse.
Default/old linked review schemas, private filename checks, fixed source-only
entry and Python paths remain unchanged. No automatic fixture omission,
content exception, dependency flattening, cache completion or native admission
is granted by this consumer review. Empty/private trees may still refuse.

After a separate review, the existing plan/build and plan/stage/package modes
preserve that geometry and recheck input/output bytes and links. The package
still needs app metadata and signature verification before pkgbuild. Commands
in the engineering references remain separately approved future operations.
Consumer tests use synthetic binaries and mocked Apple commands; no target Mac,
candidate application/dependency installation, Keychain or installer operation
was performed. Follow
`NATIVE_APP.md` and `PACKAGING.md` for exact field sets, boundaries and maintained
interfaces, not an alternate installation SOP. First-install bootstrap, native
runtime closure and signed clean-target acceptance remain separate gates.

The executor may additionally receive one `storeImport` object. Its exact keys
are `source`, `manifestFile`, `manifestSha256`, `approvalFile`,
`approvalSha256` and `consent`. Consent must be
`EXPLICIT_PINNED_OFFLINE_STORE_COPY_ONLY`. Omission preserves the original empty
store behavior; a present but malformed object refuses. There is no exporter,
archive extractor, download, operator CLI or actual Mac execution in this handoff.
Separate target approval and an operator-qualified snapshot preparation procedure
are still required. Do not manufacture approvals from passing source fixtures.

`source` is an explicit canonical, safely owned, non-writable-by-other directory
outside the fresh workspace, containing only a quiescent, independently reviewed
pnpm v10 `v10/files` and `v10/index` snapshot. The trees' contents are opaque to
this copier. No internal pnpm index, SRI association, package completeness or
publisher authenticity is inferred. Do not pass a working global store,
credentials, private configuration or a live cache into this source interface.
Root input and workspace may not contain one another. Evidence files must be
external to both. All links, hardlinks, special files, unsafe names, private-key
content and case/Unicode-colliding paths refuse. Input bounds are 20,000 total
entries, 32 MiB per file, 256 MiB aggregate file bytes and an 8 MiB manifest.
These are byte/entry limits, not a filesystem-operation deadline or disk quota.

The externally SHA-256-pinned manifest must have exactly
`schema=gp.offline-dependency-store-snapshot.v1`, `packageManager=pnpm@10.26.1`,
`target={platform:"darwin",architecture:"arm64"}`, the plan's `sourceCommit`
and `rootLockSha256`, and exact `directories`, `files`, `bytes`. Directories
and files use the maintained sorted depth-first traversal; each file row is
`{path,size,sha256,mode}` with normalized 0644/0755 modes. Empty directories
count too. Complete set equality is required: the copier does not silently
select a subset of an occupied cache or ignore extra metadata.

The independently pinned approval must have exactly
`schema=gp.offline-dependency-store-import-approval.v1`,
`scope=COPY_PINNED_STORE_INTO_SINGLE_FRESH_PREPARATION`, the canonical input
`source`, executor work root as `workingDirectory`, `planSha256`,
`readbackSha256`, `preparationApprovalSha256`, `manifestSha256`,
`networkMode=OFFLINE_NO_FALLBACK`, `copyAuthorized=true`,
`nativeAdmissionAuthorized=false`, `releaseReady=false`. This binds the copy
instruction to the exact existing preparation approval; it is not a signature
or independent custody attestation. Registry-mode plans cannot use this lane.

Only the freshly created, empty, private executor `store` directory is filled.
Directories are created privately and files exclusively copied to independent
inodes, short writes refused, modes set and each file flushed. The full output
inventory and original snapshot/instruction are rechecked before manager
version dispatch and again before installation. Manager writes during the
installation are not misreported as an unchanged installed-output inventory.
The receipt's `offlineStoreImport` binds the manifest/approval and copied file
count, byte count and inventory hash. Its status
`PINNED_STORE_COPIED_NOT_CACHE_COMPLETENESS` leaves authentication, cache
completeness, native admission and release readiness false.

Failure records the stopped phase and preserves partial copies without cleanup,
retry, merging, stale-lock stealing or fallback. A cache miss is still an
installation failure, never permission to acquire packages. File flushes do not
establish directory/power-loss durability. Private copied files are not an OS
sandbox, malicious-same-user TOCTOU defense, native ABI/resource closure or
customer payload. All earlier Node/runtime and native-consumer gates remain.

## WI-QUAL-01 — Run the RTOS and Pi 2 source qualification gate

**Host:** approved Linux review/CI runner, not the target Mac or Pi.
**Authority:** software verification of an isolated reviewed checkout.
**Prerequisites:** the qualified repository toolchain, Python 3, C compiler,
GNU make/timeout and the ephemeral PostgreSQL test prerequisites.

```sh
(cd "${GP_SOURCE_ROOT:?Reviewed source root required}" &&
  bash scripts/offline/test-native-capability-source.sh)
```

**Effect:** runs the manual command/assembly checks, Mac packaging and disposable
publisher-signing fixtures, Linux hosted worker
non-admission test, Mac checker/bridge fixtures, command-approval/effect fixtures,
and campaign/retest tests in an automatically created disposable database.
No retained customer database is selected. No real scanner is launched, no
publisher key is used, and no target service is installed or activated.

**Expected:** all constituent commands exit successfully and the final
SOURCE QUALIFICATION PASSED message. The protected GitHub PR must still pass
its complete current required-check set on the approved head.
**Stop:** any failed or skipped required gate, wrong source revision or database
isolation error. A green source gate leaves native Mac signing/service acceptance
and physical Pi 2 execution/cancellation **NOT VERIFIED**.

## WI-MAC-HW-01 — Observe the existing Mac without changing it

Use the current reviewed source candidate on the actual Mac Hub. Do not replace
the working installation merely to obtain a clean checkout or run this check.
From that source root, with the already selected compatible Node:

```bash
node scripts/offline/collect-mac-hub-security.mjs --include-hardware-observations true
```

For a private, new report file, add `--output` followed by an operator-selected
unused filename. The collector writes with mode 0600 and refuses to overwrite.
Do not add `sudo` when a status query is unavailable; retain UNKNOWN instead.
Exit 20 means the configuration/power baseline was not fully observed as
passing; it is not permission to repair the Mac. Exit zero is also not hardware
or production acceptance.

Hardware observations are opt-in. Only conventional model identifiers and
reported Apple-silicon/T2 family labels are retained; raw profiler output,
serial numbers, UUIDs and private keys are not retained. Each native query is
bounded. The collector never installs, restarts, reboots, reads Keychain private
material, scans the LAN or changes security/network settings.

These are unattested observations. SIP, FileVault, Gatekeeper and a reported
chip family do not prove secure boot, an owner-bound identity or protected
signing-key custody. Those fields remain UNVERIFIED and hardware acceptance
remains NOT_READY until independently reviewed target evidence exists. Keep
the separately signed release, exact executable bytes and authorized negative
tests in the later acceptance record. Pi 2 is outside this Mac-only step.

If the maintained collector has not yet been transferred and source-verified
on the Mac, gather only these built-in observations first:

```bash
/usr/bin/sw_vers -productVersion
/usr/bin/uname -m
/usr/sbin/sysctl -n hw.model
/usr/sbin/sysctl -n hw.optional.arm64
/usr/bin/csrutil status
/usr/bin/fdesetup status
/usr/sbin/spctl --status
```

Do not treat these pasted status lines as a signed hardware attestation. No
Recovery-mode, boot-policy, credential or firewall changes belong in this step.

## WI-FORMAL-01 — Run the required Isabelle kernel gate

Use a separately verified, platform-appropriate **Isabelle2024** installation.
Prepare the official archived distribution on a connected preparation machine:

```bash
node scripts/offline/prepare-isabelle-toolchain.mjs --target darwin-arm64
node scripts/offline/prepare-isabelle-toolchain.mjs --target darwin-arm64 --download
node scripts/offline/prepare-isabelle-toolchain.mjs --target linux-arm64 --download
```

The first command is a read-only plan. The download commands explicitly stage
the distinct Mac and ARM Linux archives under `.local/toolchains/downloads/`.
Use `darwin-x64` only for an intended Intel Mac. Before a disconnected transfer,
retain the source/release pin and archive preparation output; on the receiving
machine, use `--verify` instead of `--download` to recheck the copied bytes
without network fallback. `--directory` selects an absolute staging directory.
No archive is automatically extracted or installed. Publisher-HTTPS checksums
are pinned; detached publisher/release signatures and physical-target execution
remain separate, unverified gates. Follow the publisher's extraction guidance
only after the approved release and exact archive have been accepted.

Set `ISABELLE_BIN` to its actual executable path, then run from the source root:

```bash
"${ISABELLE_BIN:?Set ISABELLE_BIN to the verified Isabelle2024 executable}" version
pnpm --filter @workspace/scripts run proofs:kernel
pnpm --filter @workspace/scripts run proofs:smt
```

The kernel gate audits ten theories and builds the LegalVerify, VeriGate trust,
GP_RTOS and PCM composition sessions. It creates an isolated build layout with
unchanged theory bytes, preserves an unsigned input-hash record under
`.local/isabelle-evaluations/`, and rejects changed inputs. The research sessions
with intentional unfinished proofs are outside this gate.

The installer’s `--with-isabelle` option requires this pre-staged runtime and
successful kernel and SMT checks. Missing tools, the wrong Isabelle version or
failed proofs stop installation acceptance. It does not invoke the legacy
toolchain downloader or substitute a source-only result. Strict-offline use
requires all toolchain components and package dependencies already available.

Keep these large toolchains and evaluation outputs out of published application
images and checkpoints. A Linux workspace run does not qualify macOS or ARM Pi
delivery. A matching archive digest is not publisher-signature verification;
kernel success proves only the modeled statements, not secure boot, hardware
key custody, Pi 2 containment, or production acceptance. Retain any failed gate
as **NOT_READY** pending repair and a fresh successful check.

For physical Mac/Pi acceptance, the signed printed authority checklist must
identify the exact target, action and approved release. Inventory the hardware
root actually available; do not presume a TPM, fused key or secure-boot state.
Require operator-witnessed boot-chain verification, protected signing-key
custody, native execution of the exact release, reboot/recovery behavior and
negative enforcement checks within that approved scope. Retain device-bound,
fresh evidence and independently trusted public-key bindings. A catalog entry,
archive checksum, process heartbeat or unsigned evaluation record satisfies
none of those hardware gates. Do not re-enroll Pi 2, change its firewall or
start an active assessment merely to complete proof preparation.

## WI-RTOS-00 — Build and package a source-only Mac candidate

**Host:** authorized Apple Silicon Mac, as the regular release operator.
**Authority:** approved source build and, separately, the existing Apple signing
and publisher release authorities. This instruction does not create a signing
identity or authorize service activation.
**Prerequisites:** exact clean reviewed source pin; usable Apple SDK/compiler;
existing private, operator-owned GP_RTOS `builds` and `packages` parent directories
under `$HOME/Library/Application Support/GuardianPosse/GP_RTOS`. The administrator
must create/validate those parents without replacing retained state.

### Preparation-only hold before the build

Preparing this instruction does **not** approve running it. Keep the working Hub,
retained checkouts and the verified seven-file timing-source stage unchanged.
That timing-source stage is not a complete native build checkout: the builder
requires the reviewed Git source, harness and vendored FreeRTOS kernel.
A Linux proof install kit is not a Mac worker release.

Record these prerequisites before authorizing the command below:

| Required coordinate or approval | Acceptance rule |
|---|---|
| `GP_SOURCE_ROOT` | Actual absolute path to the separately reviewed full Git checkout, not the live Hub or the timing-source stage |
| `GP_APPROVED_COMMIT` | Independently approved full 40-character commit; reading HEAD does not approve it |
| Build inputs | Reviewed builder, `native/gp-rtos-harness` and `native/vendor/freertos-kernel`; source pin matches and runtime inputs are clean |
| Apple tools | Existing usable Apple Silicon compiler and macOS SDK; no tool installation is authorized by preparation |
| Dedicated parents | Existing private, operator-owned `builds` and `packages` directories; missing parents remain a hold, not permission to create/chmod them |
| `GP_RTOS_BUILD_ROOT` | New, unoccupied absolute direct child of the dedicated `builds` parent |
| Build and self-test authority | Explicit approval for compilation **and execution of the newly built unsigned worker once** |

**Execution warning:** `build-gp-rtos-mac-candidate.sh` compiles in temporary
archived source and then runs an unsigned `gp_rtos_service --once` self-test
before publishing the candidate (through the canonically admitted supervisor
described below). It is **not compile-only** and has no
no-execution mode. Do not run it
under source-staging or preparation-only authority. It does not install a service,
but that distinction does not remove the self-test execution requirement.

The later Apple signer, approved Apple Team ID, notarization process, detached
publisher signature and independently approved publisher pin are separate
release gates. Do not create keys, infer approved pins from local files, or run
signing/staging commands merely because compilation succeeds. Preserve the
original build manifest; the packager creates a separate post-signing manifest.

### Prepared pinned source-only transfer — not permission to stage

Authenticated canonical GitHub readback identified candidate master commit
`7d52d99d9a44adf00c8589905401a1e99e875d34`. All six required checks reported
success for that exact commit. A complete, non-truncated `native` subtree read
confirmed fourteen core build source/header files, and separate reads confirmed
the Mac builder and read-only source verifier. This is scoped presence and CI
evidence, not complete engineering review, source reproducibility or Mac acceptance.
The readback and separate false approval fields are retained in
`GP_RTOS_MAC_SOURCE_TRANSFER_REVIEW.json`.

**Preparation only:** the following command is for review until source-only
staging is explicitly approved. It would download a complete private Git checkout
into a new Home-directory child, which may be large and requires the Mac's
existing configured GitHub access. It does not change Git authentication,
install tools, copy over an old checkout, build, sign, enroll or start a service.
Clone/checkout hooks and filesystem-monitor hooks are disabled for these Git calls.
Do not paste credentials into chat or into the repository URL.

```sh
/bin/bash <<'GP_RTOS_SOURCE_ONLY'
set -euo pipefail
umask 077
export LC_ALL=C
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_OBJECT_DIRECTORY GIT_ALTERNATE_OBJECT_DIRECTORIES
export GIT_NO_REPLACE_OBJECTS=1
repository="https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform.git"
pin="7d52d99d9a44adf00c8589905401a1e99e875d34"
destination="$HOME/GP-RTOS-Native-Source-Review-7d52d99d9a44"
source_git() {
  /usr/bin/git -c core.hooksPath=/dev/null -c core.fsmonitor=false "$@"
}
[[ "$destination" = /* && ! -e "$destination" && ! -L "$destination" ]] ||
  { printf '%s\n' 'STOP: destination is occupied or invalid; preserve it.' >&2; exit 1; }
tip="$(source_git ls-remote --exit-code "$repository" refs/heads/master |
  /usr/bin/awk '$2 == "refs/heads/master" {print $1}')"
[[ "$tip" = "$pin" ]] ||
  { printf '%s\n' 'STOP: master changed; review a new handoff, do not substitute its tip.' >&2; exit 1; }
source_git clone --no-checkout --single-branch --branch master "$repository" "$destination"
[[ "$(source_git -C "$destination" rev-parse refs/remotes/origin/master)" = "$pin" ]] ||
  { printf '%s\n' 'STOP: master changed during transfer; preserve the incomplete stage.' >&2; exit 1; }
source_git -C "$destination" checkout --detach "$pin"
# The reviewed verifier reads source provenance only; disable hooks in its Git subprocesses too.
GIT_CONFIG_COUNT=2 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null \
  GIT_CONFIG_KEY_1=core.fsmonitor GIT_CONFIG_VALUE_1=false \
  /bin/bash "$destination/scripts/offline/verify-mac-hub-source-pin.sh" "$destination" "$pin"
for item in scripts/offline/build-gp-rtos-mac-candidate.sh \
  native/gp-rtos-harness/service/gp_rtos_service.c \
  native/gp-rtos-harness/Makefile native/vendor/freertos-kernel/tasks.c
do
  [[ -f "$destination/$item" ]] ||
    { printf '%s\n' 'STOP: required build source is missing.' >&2; exit 1; }
  source_git -C "$destination" cat-file -e "$pin:$item"
done
printf 'SOURCE_ONLY_STAGED_VERIFIED\nSOURCE_ROOT: %s\nCOMMIT: %s\n' "$destination" "$pin"
printf '%s\n' 'Build, worker execution, signing, enrollment and installation: NOT_PERFORMED'
GP_RTOS_SOURCE_ONLY
```

Require both `SOURCE_PIN_VERIFIED` and `SOURCE_ONLY_STAGED_VERIFIED` with the exact
pin before recording a transfer pass. Any failure is a stop; preserve a partial
directory and do not delete, reuse, repair or automatically retry it. A verified
transfer still does not approve building or the unsigned worker self-test.
Keep the earlier seven-file timing-source stage unchanged. This handoff pins the
canonical source, not the newer workspace worker bytes; do not overlay workspace
files or attribute their tests to the pinned canonical revision.

### One-command Mac approval-information export

Run this information collector on the Mac to print a JSON approval packet in
Terminal. No newly added script needs to be installed in the pinned checkout.
It reads only the named source and directory metadata plus native tool-location
queries. It never imports application code, compiles, executes the worker,
creates directories, changes permissions, reads credential files, uploads, signs
or grants approval. It prints no raw Git changes, native errors, remote URLs,
environment files, serial numbers or private-key paths.

The packet includes the source pin/tree, build-input status and index visibility,
SDK/compiler locations, numeric operator UID, directory ownership/modes,
available disk bytes, proposed new build output, bounded proposed actions and
explicitly null release/commissioning references. Missing or failed observations
remain MISSING/UNKNOWN; they are not repaired. A compiler location is not a
compiler execution test. Local observations are unattested, and null references
mean not provided to this collector, not proven absent from the machine.
Human approval, approved signer pins and project authority cannot be inferred
from filesystem inspection. The command does not test release signatures,
node custody, a live approval issuer or receiver admission.

{{RTOS_APPROVAL_EXPORT_BLOCK}}

Paste the JSON output for review; do not treat printed command text as a result.
No report file is created. Any future signing/configuration/private-key evidence
stays with its authorized custodian. This packet is information for approval,
not a production qualification or an execution ticket.

### Refreshed native Mac build preparation — preparation only

**Disposition: PREPARED / HOLD FOR SOURCE REVIEW AND SEPARATE EXECUTION APPROVAL.**
The earlier withdrawn source pin remains withdrawn; this section does not
authorize retrying it, patching a retained checkout, or changing the working Hub.

Authenticated, read-only canonical GitHub inspection observed master commit
`cc2ccfaf92dbdac5bbeab8ca03c6c30cec03c873`. The bounded self-test safeguards were
merged through the canonical review, and the builder, supervisor and their two
focused test files match the reviewed workspace bytes. This corrects the older
workspace-only preparation status; it does not authorize a physical retry.
The builder selects
`BUILD="$TMP/mac-source-build"` and consumes only that fresh output, so the
archived `native/gp-rtos-harness/build/gp_rtos_service` is not its build target.
The four focused fresh-output regression tests passed in the workspace,
including stale-foreign-output negative control and compiler-failure refusal.
These are software fixtures, not a native Mac build or approval of this commit.

**Source distinction:** the canonical worker C source differs from the current
workspace worker. Do not overlay workspace files, borrow its runtime-test results,
or describe builder-byte equality as complete source qualification. The old
approval-information collector and source-transfer command above bind the old
pin; they must not be represented as validating this newer candidate.

#### Numbered preparation and eventual execution order

1. **Review source before transfer.** Independently approve the complete native
   build inputs at the exact candidate commit: builder, harness, Makefile and
   vendored FreeRTOS kernel. Confirm the candidate supplies the intended hosted
   POSIX evaluation interface. Reading canonical master establishes availability,
   not approval, signing authority or native acceptance.
2. **Prepare a new source-only stage.** After separate source-staging approval,
   transfer the exact approved commit into a new private Git checkout, outside
   the live Hub and all retained review folders. Verify the commit, input
   cleanliness, index visibility and reviewed builder bytes with Git hooks and
   filesystem-monitor hooks disabled. Do not reset or update an existing checkout.
3. **Check the Mac and destination without repairing them.** Require native
   Darwin/arm64, the existing usable Apple SDK/compiler, and safe operator-owned
   private `builds` and `packages` parents. Select a new, unoccupied direct child
   of `builds`; do not reuse the failed candidate destination. Missing parents
   require explicit directory-creation approval, not an automatic mkdir/chmod fix.
4. **Obtain explicit build and self-test approval.** Approval must name the exact
   reviewed source commit, new output and the builder's single unsigned
   `gp_rtos_service --once` invocation. Source staging and successful disposable
   Apple signing do not authorize that execution. The existing builder has no
   compile-only mode; do not invent a flag or bypass its architecture check.
5. **Build once, only after those gates.** Use the parameterized future build
   command below with the approved coordinates. Preserve the short temporary
   path (`TMPDIR=/tmp/`) and isolated Git/tool environment from the reviewed
   invocation; never copy the withdrawn pin-specific command and substitute a
   commit without review. Require fresh compilation and ARM64-only architecture
   before the self-test. On failure, stop without retrying, cleaning historical
   build files, or falling back to an archived executable. The builder removes
   its own temporary workspace on exit; retain Terminal output and any published
   candidate files for review.
6. **Identify the result before separate signing.** Confirm the retained
   `gp_rtos_service` is Mach-O arm64, its SHA-256 matches its original
   `candidate-manifest.txt`, the source commit matches the approval, and the
   self-test retained NOT_READY. Preserve the original build manifest. Then stop:
   secure-timestamped Developer ID signing, notarization/Gatekeeper acceptance,
   post-signing hash approval, packaging, detached publisher signing, bridge
   commissioning and governed timing execution remain distinct later gates.

#### Refreshed source-only transfer — requires separate staging approval

The scoped review at the exact candidate commit confirmed the complete,
non-truncated `native` tree is unchanged from the historical candidate. The
corrected builder, service compile graph, worker entry points, NC2 source/header,
host-only FreeRTOS configuration, POSIX platform branches and source verifier
were inspected. All nine reported review check runs concluded success; the
separate, non-required Vercel preview failed.
This is not an exhaustive third-party audit, independent human approval or Mac
qualification. Current observations are retained under `currentCanonicalCandidate` in
`GP_RTOS_MAC_SOURCE_TRANSFER_REVIEW.json`; historical observations remain intact.

The canonical worker accepts `--once`, `--service` and `--roundtrip`; it does not
itself authorize jobs. The existing Hub bridge must separately qualify its
execution authority. At this pin the builder uses the bounded supervisor and
retains original self-test evidence outside its temporary workspace. The older
unbounded and non-retained behavior described by the historical
`refreshedCandidate` is superseded for this pin, not rewritten as a passing
historical execution. Native Mac supervision and recovery are still unwitnessed.

**Do not run the following command until source-only staging is explicitly
approved.** It would download a new complete source checkout with depth-one
history using existing GitHub access; source files may still be large. HTTP/1.1
is selected for these Git commands only, not saved in Git configuration.
It does not update an old folder, install tools,
build, run a worker, sign, enroll, install services or read bridge credentials.
It runs only the hash-checked source-provenance helper. Hooks and filesystem
monitor hooks are disabled; LFS smudge/process filters are disabled so managed
non-build assets remain pointer files rather than triggering LFS downloads.

```sh
/bin/bash <<'GP_RTOS_REFRESHED_SOURCE_ONLY'
set -euo pipefail
umask 077
export LC_ALL=C
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_OBJECT_DIRECTORY GIT_ALTERNATE_OBJECT_DIRECTORIES
export GIT_NO_REPLACE_OBJECTS=1 GIT_OPTIONAL_LOCKS=0
repository="https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform.git"
pin="cc2ccfaf92dbdac5bbeab8ca03c6c30cec03c873"
native_tree="aa9734f371ea1cdd4b05ddb5f13bde5d35ca2e59"
destination="$HOME/GP-RTOS-Native-Source-Review-cc2ccfaf92db"
stop() { printf 'STOP: %s; preserve all existing and partial folders.\n' "$1" >&2; exit 1; }
source_git() {
  /usr/bin/git -c core.hooksPath=/dev/null -c core.fsmonitor=false \
    -c http.version=HTTP/1.1 \
    -c filter.lfs.process= -c filter.lfs.smudge= -c filter.lfs.required=false "$@"
}
[[ "$destination" = /* && ! -e "$destination" && ! -L "$destination" ]] ||
  stop "destination is occupied or invalid"
tip="$(source_git ls-remote --exit-code "$repository" refs/heads/master |
  /usr/bin/awk '$2 == "refs/heads/master" {print $1}')"
[[ "$tip" = "$pin" ]] || stop "master changed; do not substitute its tip"
source_git clone --depth 1 --no-checkout --single-branch --branch master "$repository" "$destination" ||
  stop "source download failed; no automatic retry"
[[ "$(source_git -C "$destination" rev-parse refs/remotes/origin/master)" = "$pin" ]] ||
  stop "master changed during transfer"
source_git -C "$destination" checkout --detach "$pin"
[[ "$(source_git -C "$destination" rev-parse --verify HEAD)" = "$pin" ]] ||
  stop "checkout commit mismatch"
[[ "$(source_git -C "$destination" rev-parse HEAD:native)" = "$native_tree" ]] ||
  stop "native source tree mismatch"
check_blob() {
  local item="$1" expected="$2"
  [[ -f "$destination/$item" && ! -L "$destination/$item" ]] ||
    stop "required reviewed file missing or redirected"
  [[ "$(source_git -C "$destination" hash-object --no-filters "$destination/$item")" = "$expected" ]] ||
    stop "reviewed file bytes mismatch"
}
check_blob scripts/offline/build-gp-rtos-mac-candidate.sh 280ddbd983fe22bd64a4ba3f1dd99f60480f3a55
check_blob scripts/offline/gp-rtos-build-self-test.py ca51fb6d815bc802cb510de50e71f34f87f18ccd
check_blob scripts/offline/verify-mac-hub-source-pin.sh 042fd18b6c7b658ae4c01c218a0034c35aceba2d
check_blob native/gp-rtos-harness/service/gp_rtos_service.c 3890aa5d45c29e31dda3bc8156d7c14864108d0a
GIT_CONFIG_COUNT=5 \
  GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null \
  GIT_CONFIG_KEY_1=core.fsmonitor GIT_CONFIG_VALUE_1=false \
  GIT_CONFIG_KEY_2=filter.lfs.process GIT_CONFIG_VALUE_2= \
  GIT_CONFIG_KEY_3=filter.lfs.smudge GIT_CONFIG_VALUE_3= \
  GIT_CONFIG_KEY_4=filter.lfs.required GIT_CONFIG_VALUE_4=false \
  /bin/bash "$destination/scripts/offline/verify-mac-hub-source-pin.sh" "$destination" "$pin"
printf 'REFRESHED_SOURCE_ONLY_STAGED_VERIFIED\nSOURCE_ROOT: %s\nCOMMIT: %s\n' "$destination" "$pin"
printf '%s\n' 'Build, worker execution, signing, enrollment and installation: NOT_PERFORMED'
GP_RTOS_REFRESHED_SOURCE_ONLY
```

Require both `SOURCE_PIN_VERIFIED` and `REFRESHED_SOURCE_ONLY_STAGED_VERIFIED`
with the exact candidate pin before recording a source-stage pass. These are
local source checks, not publisher signatures or native acceptance. If master
has changed, stop for review rather than replacing the pin. Any error preserves
the failed stage; do not delete, reset, clean, reuse or automatically retry it.
Successful transfer does not authorize the builder or its unsigned self-test.

The operator reported a connection reset and early EOF during the original
full-history clone, before either success marker. A subsequent read-only check
reported `DESTINATION_ABSENT`; this is operator-reported state, not independent
Mac attestation. The operator separately approved one source-only retry using
the depth-one, command-local HTTP/1.1 procedure above. No further retry is
authorized by that consent. Recheck destination absence and live master on
execution; never remove or reuse a destination that appears in the meantime.

The operator subsequently returned both required success markers and
`COMMIT: cc2ccfaf92dbdac5bbeab8ca03c6c30cec03c873` for that one retry,
with source root under `$HOME/GP-RTOS-Native-Source-Review-cc2ccfaf92db`.
Record source-only staging as operator-reported verified, not independently
attested. The returned output explicitly reports build, worker execution,
signing, enrollment and installation as `NOT_PERFORMED`. The retry consent is
consumed: do not run the transfer again against the now-staged destination.
Preserve this checkout unchanged; compilation and the unsigned worker self-test
require separate execution approval. This source-stage result is not native
acceptance or production readiness.

#### Read-only native-build prerequisite inventory — no execution approval

After source staging, run this inventory in the MacBook Terminal. It reads
system and checkout metadata only. It does not run repository code, Python,
the compiler, make, xcrun or the worker; it does not create build directories,
refresh SDK caches, provision tools or alter the checkout. Missing observations
stay missing/unknown. File presence is not tool usability, a resolved SDK,
successful compilation, timing qualification or permission to build.

```sh
/bin/bash <<'GP_RTOS_PREREQUISITE_CHECK'
set -euo pipefail
export LC_ALL=C
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_OBJECT_DIRECTORY GIT_ALTERNATE_OBJECT_DIRECTORIES
export GIT_NO_REPLACE_OBJECTS=1 GIT_OPTIONAL_LOCKS=0
root="$HOME/GP-RTOS-Native-Source-Review-cc2ccfaf92db"
pin="cc2ccfaf92dbdac5bbeab8ca03c6c30cec03c873"
stop() { printf 'STOP: %s; no changes made by this check.\n' "$1" >&2; exit 1; }
source_git() {
  /usr/bin/git -c core.hooksPath=/dev/null -c core.fsmonitor=false \
    -c filter.lfs.process= -c filter.lfs.smudge= -c filter.lfs.required=false "$@"
}
[[ "$(/usr/bin/uname -s)" = Darwin && "$(/usr/bin/uname -m)" = arm64 ]] ||
  stop "intended ARM64 macOS host not observed"
printf 'HOST: Darwin arm64\nMACOS_VERSION: '
/usr/bin/sw_vers -productVersion
[[ -d "$root" && ! -L "$root" ]] || stop "staged source absent or redirected"
[[ "$(source_git -C "$root" rev-parse --show-toplevel)" = "$root" ]] ||
  stop "staged source is not the checkout root"
[[ "$(source_git -C "$root" rev-parse --verify HEAD)" = "$pin" ]] ||
  stop "staged source commit mismatch"
flags="$(source_git -C "$root" ls-files -v)"
while IFS= read -r row; do
  case "$row" in [a-zS]" "*) stop "index flags can hide changes" ;; esac
done <<< "$flags"
[[ -z "$(source_git -C "$root" status --porcelain --untracked-files=all --ignore-submodules=none)" ]] ||
  stop "source modified or contains untracked files; preserve it"
printf 'SOURCE_STATE: CLEAN_AT_APPROVED_PIN\nCOMMIT: %s\n' "$pin"
for tool in /usr/bin/git /usr/bin/xcrun /usr/bin/clang /usr/bin/make /usr/bin/python3 /usr/bin/lipo /usr/bin/shasum /usr/bin/tar /usr/bin/mktemp; do
  if [[ -f "$tool" && -x "$tool" ]]; then
    printf 'TOOL_PRESENT_NOT_EXECUTION_TESTED: %s\n' "$tool"
  else
    printf 'TOOL_MISSING_OR_NOT_EXECUTABLE: %s\n' "$tool"
  fi
done
if developer="$(/usr/bin/xcode-select -p)" && [[ -d "$developer" ]]; then
  printf 'SELECTED_DEVELOPER_DIRECTORY: %s\n' "$developer"
  sdk_seen=0
  for sdk in "$developer/SDKs/MacOSX.sdk" "$developer/Platforms/MacOSX.platform/Developer/SDKs/MacOSX.sdk"; do
    if [[ -r "$sdk/usr/include/string.h" ]]; then
      printf 'SDK_HEADER_CANDIDATE_NOT_RESOLVED_BY_XCRUN: %s\n' "$sdk"
      sdk_seen=1
    fi
  done
  [[ "$sdk_seen" = 1 ]] || printf '%s\n' 'SDK_HEADER_CANDIDATE: NOT_OBSERVED'
else
  printf '%s\n' 'SELECTED_DEVELOPER_DIRECTORY: UNAVAILABLE_OR_MISSING'
fi
builds="$HOME/Library/Application Support/GuardianPosse/GP_RTOS/builds"
if [[ -L "$builds" ]]; then
  printf '%s\n' 'BUILD_PARENT: SYMLINK_STOP_BEFORE_BUILD'
elif [[ -d "$builds" ]]; then
  printf '%s\n' 'BUILD_PARENT: PRESENT_NOT_AUTHORIZED_FOR_USE'
elif [[ -e "$builds" ]]; then
  printf '%s\n' 'BUILD_PARENT: NOT_DIRECTORY_STOP_BEFORE_BUILD'
else
  printf '%s\n' 'BUILD_PARENT: ABSENT_DO_NOT_CREATE'
fi
/bin/df -Pk "$HOME" | /usr/bin/awk 'NR == 2 {printf "HOME_AVAILABLE_KIB: %s\n", $4}'
printf '%s\n' 'TOOL_EXECUTION_SDK_RESOLUTION_AND_COMPILATION: NOT_TESTED'
printf '%s\n' 'PREREQUISITE_INVENTORY_COMPLETE_NOT_BUILD_APPROVAL'
GP_RTOS_PREREQUISITE_CHECK
```

Return the complete inventory or the first failure, without credentials.
The builder's actual tool selection, SDK resolution and Python execution
remain untested by this intentionally read-only inventory. Review missing
tools, directory state and available storage together before proposing a
separately approved native build and bounded self-test. Do not create an output,
choose a candidate name, or execute the builder on the strength of this marker.

The operator returned the inventory-complete marker on Darwin ARM64, reporting
macOS 27.2, a clean checkout at the approved pin, all nine tool files present,
the Command Line Tools developer directory and its `MacOSX.sdk` header
candidate. The build parent was present but not authorized for use. These
operator-reported observations are retained in `reportedPrerequisiteInventory`
in the source-transfer review record. Tool execution, actual SDK resolution and
compilation were explicitly `NOT_TESTED`; no build or worker authority follows.

#### Existing tool usability and build-parent metadata — no compilation

Run this only after approving the tool-usability check. It executes the existing
isolated system Python, standard-library imports, SDK lookup and compiler/make
version queries, not repository code or a build. Apple tool lookup may refresh
its discovery cache. If macOS asks to install tools or accept a license, stop
without accepting; provisioning remains unapproved. Queries run from `/` with
a minimal environment, no inherited compiler or make overrides, and 10-second
deadlines. No directory, permission, service, credential or source changes are
made. The directory check observes POSIX metadata and effective access only;
it does not evaluate ACLs or establish runtime authority.

```sh
/usr/bin/python3 -I -S -B <<'GP_RTOS_TOOL_USABILITY'
import argparse, hashlib, json, os, selectors, signal, stat, subprocess, sys, time
from pathlib import Path
import platform

if platform.system() != "Darwin" or platform.machine() != "arm64":
    raise SystemExit("STOP: intended ARM64 macOS host not observed")
home = Path.home()
env = {"HOME": str(home), "PATH": "/usr/bin:/bin:/usr/sbin:/sbin", "LC_ALL": "C"}
failures = []
print("PYTHON_VERSION:", sys.version.split()[0], flush=True)
print("SUPERVISOR_STDLIB_IMPORTS: OBSERVED_NOT_WORKER_EXECUTION", flush=True)

def query(label, argv):
    try:
        result = subprocess.run(argv, cwd="/", env=env, stdin=subprocess.DEVNULL,
                                capture_output=True, text=True, timeout=10, check=False)
    except (OSError, subprocess.TimeoutExpired) as error:
        print(label + ": UNAVAILABLE", type(error).__name__, flush=True)
        failures.append(label)
        return None
    text = (result.stdout + result.stderr).strip()
    if result.returncode != 0 or len(text) > 8192 or not text:
        print(label + ": FAILED_OR_EMPTY_OR_OVERSIZED", flush=True)
        print(text[:2048], flush=True)
        failures.append(label)
        return None
    print(label + ":", text, flush=True)
    return result.stdout.strip()

sdk_text = query("XCRUN_MACOSX_SDK", ["/usr/bin/xcrun", "--sdk", "macosx", "--show-sdk-path"])
if sdk_text is not None:
    sdk = Path(sdk_text)
    if not sdk.is_absolute() or not (sdk / "usr/include/string.h").is_file():
        print("SDK_STRING_HEADER: NOT_OBSERVED", flush=True)
        failures.append("SDK_STRING_HEADER")
    else:
        print("SDK_STRING_HEADER: OBSERVED_NOT_COMPILE_TESTED", flush=True)
query("APPLE_CLANG_VERSION", ["/usr/bin/xcrun", "--sdk", "macosx", "clang", "--version"])
query("SYSTEM_MAKE_VERSION", ["/usr/bin/make", "--version"])

builds = home / "Library/Application Support/GuardianPosse/GP_RTOS/builds"
review = []
for directory in list(reversed(builds.parents)) + [builds]:
    label = "$HOME" + str(directory)[len(str(home)):] if directory == home or home in directory.parents else str(directory)
    try:
        info = directory.lstat()
    except OSError as error:
        print("DIRECTORY_METADATA_UNAVAILABLE:", label, type(error).__name__, flush=True)
        review.append(label)
        break
    print("DIRECTORY_METADATA:", label, "mode=" + format(stat.S_IMODE(info.st_mode), "04o"),
          "uid=" + str(info.st_uid), "gid=" + str(info.st_gid), flush=True)
    if not stat.S_ISDIR(info.st_mode):
        print("DIRECTORY_REVIEW: SYMLINK_OR_NON_DIRECTORY_STOP", flush=True)
        review.append(label)
        break
    if info.st_mode & 0o022 or info.st_uid not in (0, os.getuid()):
        print("DIRECTORY_REVIEW: WRITE_BITS_OR_OWNER_REQUIRE_REVIEW", flush=True)
        review.append(label)
else:
    print("BUILD_PARENT_EFFECTIVE_WRITE_SEARCH_ACCESS:", os.access(builds, os.W_OK | os.X_OK), flush=True)
    if not os.access(builds, os.W_OK | os.X_OK):
        review.append("$HOME/Library/Application Support/GuardianPosse/GP_RTOS/builds")
print("DIRECTORY_REVIEW_ITEMS:", len(review), flush=True)
print("ACL_AUTHORIZATION_AND_NATIVE_BUILD: NOT_TESTED", flush=True)
print("COMPILATION_WORKER_SIGNING_ENROLLMENT_INSTALLATION: NOT_PERFORMED", flush=True)
if failures or review:
    raise SystemExit("TOOL_USABILITY_CHECK_INCOMPLETE_PRESERVE_WITHOUT_REPAIR")
print("TOOL_USABILITY_OBSERVED_NOT_BUILD_APPROVAL", flush=True)
GP_RTOS_TOOL_USABILITY
```

Return the full output or first startup error. A successful marker records only
these queries and metadata observations; it never authorizes compilation,
the bounded worker self-test, signing or installation. Keep all missing tools,
permission concerns and native-execution approval requirements explicit.

The operator returned `TOOL_USABILITY_OBSERVED_NOT_BUILD_APPROVAL`, reporting
Python 3.9.6 with the supervisor's standard-library imports available, resolved
Command Line Tools `MacOSX.sdk` with `string.h`, Apple clang 21.0.0 targeting
`arm64-apple-darwin27.2.0`, and GNU Make 3.81. Make's own
`i386-apple-darwin11.3.0` build label is not the architecture of any generated
worker. The directory chain reported zero POSIX review items and effective
write/search access to the existing build parent. ACL authorization and native
build remain untested. These operator-reported observations are retained under
`reportedToolUsability`; no compilation, worker execution, signing, enrollment
or installation was performed by this check.

#### Approved one-attempt native build and supervised self-test

The operator separately approved exactly one local build and one unsigned
`--once` self-test for the staged canonical pin, using the two exact destinations
below. This is explicit operator consent, not a signed runtime ticket or
production acceptance. Destination absence is not yet observed: check it at
execution and stop if either destination exists. No reuse, cleanup, substituted
destination, permission repair, provisioning or retry is authorized.

**Historical approved handoff — do not run again.** The operator reported the
single attempt below failed with `process_termination_unknown` and
`terminationVerified: false`; its execution approval is consumed. Preserve its
evidence. The following block is retained to identify what was authorized,
not to authorize a retry. It checks source, pinned file
bytes and source/output ancestor POSIX metadata before invoking the hash-checked
canonical builder. Child processes receive a minimal environment, with Git
hooks, filesystem monitoring and LFS filters disabled. No network fetch occurs.
The builder compiles in its own temporary workspace and removes only that
workspace. It retains the separate self-test evidence on failure; compiler
failure can occur before that evidence exists. A 10-second worker deadline
does not bound compilation or establish sandbox containment. No additional
worker run, signing, packaging, service startup, installation, enrollment or
working Hub/Pi change is approved.

```sh
/usr/bin/python3 -I -S -B <<'GP_RTOS_APPROVED_BUILD_ONCE'
import os, platform, stat, subprocess, sys
from pathlib import Path

def stop(message):
    raise SystemExit("STOP: " + message + "; preserve all existing outputs; do not retry.")

if platform.system() != "Darwin" or platform.machine() != "arm64":
    stop("intended ARM64 macOS host not observed")
home = Path.home()
root = home / "GP-RTOS-Native-Source-Review-cc2ccfaf92db"
pin = "cc2ccfaf92dbdac5bbeab8ca03c6c30cec03c873"
output = home / "Library/Application Support/GuardianPosse/GP_RTOS/builds/cc2ccfaf92db-supervised-01"
evidence = Path(str(output) + ".self-test")
env = {"HOME": str(home), "PATH": "/usr/bin:/bin:/usr/sbin:/sbin",
       "LC_ALL": "C", "TMPDIR": "/tmp/", "GIT_NO_REPLACE_OBJECTS": "1",
       "GIT_OPTIONAL_LOCKS": "0", "GIT_CONFIG_COUNT": "5"}
for index, (key, value) in enumerate([
    ("core.hooksPath", "/dev/null"), ("core.fsmonitor", "false"),
    ("filter.lfs.process", ""), ("filter.lfs.smudge", ""), ("filter.lfs.required", "false")
]):
    env["GIT_CONFIG_KEY_" + str(index)] = key
    env["GIT_CONFIG_VALUE_" + str(index)] = value
if os.path.lexists(output) or os.path.lexists(evidence):
    stop("approved candidate or evidence destination is occupied")
for target in (root, output.parent):
    for directory in list(reversed(target.parents)) + [target]:
        try:
            info = directory.lstat()
        except OSError:
            stop("source or build-parent metadata unavailable")
        if not stat.S_ISDIR(info.st_mode) or info.st_mode & 0o022 or info.st_uid not in (0, os.getuid()):
            stop("source or build-parent ancestor is redirected, writable by others, or has an unexpected owner")
if not os.access(output.parent, os.W_OK | os.X_OK):
    stop("build-parent write/search access unavailable")

def git(*args):
    try:
        result = subprocess.run(["/usr/bin/git", "-C", str(root), *args],
                                cwd="/", env=env, stdin=subprocess.DEVNULL,
                                capture_output=True, text=True, timeout=10, check=True)
    except (OSError, subprocess.SubprocessError):
        stop("source inspection failed")
    return result.stdout.strip()

if git("rev-parse", "--show-toplevel") != str(root) or git("rev-parse", "--verify", "HEAD") != pin:
    stop("checkout root or source commit mismatch")
if git("rev-parse", "HEAD:native") != "aa9734f371ea1cdd4b05ddb5f13bde5d35ca2e59":
    stop("native source tree mismatch")
if any(row.startswith("S ") or (len(row) > 1 and row[0].islower() and row[1] == " ")
       for row in git("ls-files", "-v").splitlines()):
    stop("index flags can hide source changes")
if git("status", "--porcelain", "--untracked-files=all", "--ignore-submodules=none"):
    stop("source modified or contains untracked files")
for item, expected in [
    ("scripts/offline/build-gp-rtos-mac-candidate.sh", "280ddbd983fe22bd64a4ba3f1dd99f60480f3a55"),
    ("scripts/offline/gp-rtos-build-self-test.py", "ca51fb6d815bc802cb510de50e71f34f87f18ccd"),
    ("scripts/offline/verify-mac-hub-source-pin.sh", "042fd18b6c7b658ae4c01c218a0034c35aceba2d"),
    ("native/gp-rtos-harness/service/gp_rtos_service.c", "3890aa5d45c29e31dda3bc8156d7c14864108d0a")
]:
    file = root / item
    if file.is_symlink() or not file.is_file() or git("hash-object", "--no-filters", str(file)) != expected:
        stop("required reviewed file missing, redirected or changed")
print("APPROVED_BUILD_PREFLIGHT_OBSERVED:", pin, flush=True)
print("SELF_TEST_EVIDENCE:", str(evidence), flush=True)
try:
    result = subprocess.run(["/bin/bash", str(root / "scripts/offline/build-gp-rtos-mac-candidate.sh"),
                             "--expected-commit", pin, "--output", str(output)],
                            cwd="/", env=env, stdin=subprocess.DEVNULL, check=False)
except OSError:
    stop("could not start the approved builder")
if result.returncode != 0:
    stop("approved build or bounded self-test failed")
print("CANDIDATE_MANIFEST:", flush=True)
print((output / "candidate-manifest.txt").read_text(), flush=True)
print("SELF_TEST_RESULT:", flush=True)
print((evidence / "result.json").read_text(), flush=True)
print("APPROVED_NATIVE_BUILD_ONCE_COMPLETED_NOT_READY", flush=True)
print("SIGNING_PACKAGING_SERVICES_ENROLLMENT_INSTALLATION: NOT_PERFORMED", flush=True)
GP_RTOS_APPROVED_BUILD_ONCE
```

Return the printed candidate manifest and self-test result, or the first failure.
The wrapper's completion marker is not publisher signing, native timing
acceptance, independently attested execution or production readiness. Do not
start the candidate as a service, rerun the command or remove retained evidence.

#### Failed native attempt — read retained evidence only

The returned output shows a fresh compiler invocation and advancement to the
supervisor, past the reviewed builder's ARM64 gate. The supervisor returned
`passed: false`, `reason: process_termination_unknown`,
`terminationVerified: false`, `readiness: NOT_READY`. The reviewed builder
stopped before candidate publication. The final failure reason does not prove
a live worker remains, nor does it prove termination. Do not infer either.
The retained report is needed to distinguish spawn, process observation,
cleanup and pipe-drain states. Do not patch the staged source, rerun the worker,
kill guessed processes or rewrite the historical report.

This inspection reads only the exact attempt's `intent.json`, `result.json`,
`stdout.bin` and `stderr.bin`. It does not execute repository code, inspect
credentials, enumerate unrelated processes or signal anything. JSON files are
limited to 64 KiB each and stream files to 16 KiB each. Stream previews are
limited to 2,048 characters; original files remain unchanged. Hash matches below
are local consistency checks, not signatures or independent target attestation.

```sh
/usr/bin/python3 -I -S -B <<'GP_RTOS_FAILED_ATTEMPT_READ'
import hashlib, json, os, stat
from pathlib import Path

home = Path.home()
base = home / "Library/Application Support/GuardianPosse/GP_RTOS/builds"
evidence = base / "cc2ccfaf92db-supervised-01.self-test"
for directory in list(reversed(evidence.parents)) + [evidence]:
    info = directory.lstat()
    if not stat.S_ISDIR(info.st_mode):
        raise SystemExit("STOP: evidence ancestor is redirected or not a directory; preserve it.")

def read_retained(name, limit):
    fd = os.open(str(evidence / name), os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as stream:
        info = os.fstat(stream.fileno())
        if not stat.S_ISREG(info.st_mode) or info.st_size > limit:
            raise SystemExit("STOP: unexpected retained file type or size; preserve it.")
        raw = stream.read(limit + 1)
    if len(raw) > limit:
        raise SystemExit("STOP: retained file exceeds inspection limit; preserve it.")
    return raw

intent = json.loads(read_retained("intent.json", 65536))
result = json.loads(read_retained("result.json", 65536))
if type(intent) is not dict or type(result) is not dict:
    raise SystemExit("STOP: retained JSON is not an object; preserve it.")
print("RETAINED_INTENT:", json.dumps(intent, sort_keys=True), flush=True)
print("RETAINED_RESULT:", json.dumps(result, sort_keys=True), flush=True)
print("RETAINED_BINDING:", json.dumps({
    "bothSourcePinsMatch": intent.get("sourceCommit") == result.get("sourceCommit") == "cc2ccfaf92dbdac5bbeab8ca03c6c30cec03c873",
    "intentResultBinaryHashesMatch": isinstance(intent.get("unsignedBinarySha256"), str) and
        intent.get("unsignedBinarySha256") == result.get("unsignedBinarySha256")
}, sort_keys=True), flush=True)
for name in ("stdout", "stderr"):
    raw = read_retained(name + ".bin", 16384)
    digest = hashlib.sha256(raw).hexdigest()
    print("RETAINED_STREAM:", json.dumps({
        "name": name, "bytes": len(raw), "sha256": digest,
        "matchesRecordedBytes": result.get(name + "Bytes") == len(raw),
        "matchesRecordedSha256": result.get(name + "Sha256") == digest,
        "preview": raw.decode("utf-8", errors="replace")[:2048],
        "previewTruncated": len(raw.decode("utf-8", errors="replace")) > 2048
    }, sort_keys=True), flush=True)
print("CANDIDATE_DESTINATION_PRESENT:", os.path.lexists(base / "cc2ccfaf92db-supervised-01"), flush=True)
print("LIVE_PROCESS_PRESENCE: NOT_CHECKED", flush=True)
print("FAILED_ATTEMPT_EVIDENCE_READ_ONLY_COMPLETE", flush=True)
GP_RTOS_FAILED_ATTEMPT_READ
```

Return this output or the first read error. A missing, redirected or oversized
file is an inspection gap, not permission to repair or reconstruct evidence.
The inspection-complete marker never changes the failed self-test verdict.

The operator returned this inspection's complete output. The retained result
reports `workerStarted: true`, `binaryUnchanged: true`, `resultValidated: true`,
`outputTruncated: false`, `exitCode: null`, `groupState: cleanup_failed`,
`terminationVerified: false` and `passed: false`. Reported stdout was exactly
196 bytes containing the expected NOT_READY idle-host result with
`codecSelfTest: passed`, `hubAdapter: not_connected`, no governed actions and
no target RTOS readiness. Stderr was empty. Both stream byte counts and hashes
matched the reported retained result, and intent/result source and binary
bindings matched. The candidate destination was reported absent. These are
operator-returned observations, not transferred original evidence or independent
attestation; the reported 131.821 ms duration is not timing qualification.

The failure is in cleanup/termination verification, not a rejected worker
output schema. The exact exception was not retained by this source pin:
the broad cleanup exception handler records only `cleanup_failed`, and the
final reason overwrites the earlier outcome with `process_termination_unknown`.
Do not invent the missing OS error or treat validated stdout as a successful
self-test. Any correction must preserve fail-closed acceptance, add bounded
failure-stage/OS-error diagnostics and regressions, undergo separate canonical
source admission, then obtain fresh staging/execution consent. No in-place Mac
patch, evidence rewrite, guessed process stop or repeated build is authorized.

#### Workspace-only supervisor diagnostics revision — not a Mac repair

The operator approved preparation of a workspace-only diagnostic revision.
It adds a versioned `diagnostics` object to new self-test reports and to the
CLI verdict summary. Captured metadata includes:

- Historical child PID and expected owned PGID, explicitly not current process
  identity or authority to signal a process later.
- The supervision outcome before cleanup and the reason before final acceptance
  checks, so a termination-unknown verdict does not erase those observations.
- Failure stage, exception class, numeric OS error, subprocess exit code and
  numeric timeout budget for caught spawn, process observation, cleanup signal,
  pipe-drain and wait failures. Messages, subprocess commands/output,
  environments and tracebacks are not copied into these diagnostic fields.
- Separate primary cleanup and fallback errors. Repeated cleanup-observation
  errors retain a count plus first/last metadata, not an unbounded event list.

The worker deadline, termination budgets, 16 KiB stream caps, strict output
schema, immutable exact-byte evidence and acceptance predicate are unchanged.
Successful stdout cannot override failed or unknown termination. Evidence-write
failure, abrupt supervisor/host loss and deliberately escaped sessions retain
their existing limitations; this is not a sandbox or a durable live identity
observer.

Disposable Python workers and injected OS, selector, observation and wait errors
exercise this revision in the workspace. This does not establish the original
Mac error or native macOS correctness. The reviewed canonical source pin and
historical reports remain unchanged; its supervisor blob binding still names
the earlier admitted bytes. Do not overlay the Mac checkout with this revision.
No source promotion, new Mac staging, build, worker retry, signing, packaging,
installation or process-stop authority follows from preparing it.

#### Canonically admitted self-test safeguards — not installed on the Mac

The canonical builder now calls the standard-library-only
`scripts/offline/gp-rtos-build-self-test.py`. Both files were admitted together at
the current canonical pin. The `workspaceBuildSafeguards` object preserves the
historical preparation status; `currentCanonicalCandidate` supplies the current
source-admission evidence. Neither establishes approval for a new Mac transfer
or build. They are **not** part of the earlier
`f45c9c4670c52fbfd408f77aac781c896a2a931b` checkout. Do not overlay that checkout
with workspace files or reuse its existing source-staging approval for a new pin.

The new behavior, measured only with disposable Python worker/tool fixtures here:

- A new private sibling `<approved-output>.self-test` retains `intent.json`,
  `worker.snapshot`, bounded original `stdout.bin` and `stderr.bin`, and a
  terminal `result.json`. An occupied or symlinked evidence destination is refused.
- The supervisor copies the exact unsigned executable before spawning it with
  `--once`, a scrubbed environment, no input and an isolated process group. It
  does not poll/reap the group leader before cleanup, keeping the owned group
  identity reserved until termination checks complete.
- The default worker deadline is 10 seconds, followed by a 0.5-second TERM grace
  and up to 2 seconds for KILL cleanup. OS observation, pipe drain and evidence
  writes add overhead; this is not a hard real-time deadline. Original output is
  limited to 16 KiB per stream; an overflow fails rather than silently passing
  with truncated evidence.
- Success requires zero exit, exact original NOT_READY self-test JSON with
  correctly typed fields and no duplicate/extra fields, unchanged executable
  bytes, closed output pipes and no live members in the owned process group.
  Zombie-only observations are labeled separately, not described as an absent
  group. A surviving descendant causes rejection even if cleanup later succeeds.
- Interruptions, invalid JSON, nonzero exit, timeout, output overflow or
  unverified termination never publish a successful candidate. Failure evidence
  remains outside the builder's deleted temporary workspace. A missing terminal
  report after abrupt supervisor/host loss remains an incomplete attempt; never
  reconstruct a pass from the intent or raw output.
- Group checks do not establish containment of deliberately escaped sessions.
  Retained open pipes after group cleanup cause termination to remain UNKNOWN.
  SIGKILL/host-loss recovery and native macOS lifecycle behavior still require
  separate target qualification; fixture success is not a physical observation.
- Only a successful helper result permits copying the tested snapshot into the
  new candidate directory. The original four-field build manifest binds those
  unsigned bytes. Keep the sibling evidence and original manifest unchanged;
  later Apple signing changes the candidate bytes, not its historical evidence.
  The release archive remains exactly the executable plus its separate
  post-signing manifest; self-test evidence stays private and is not implicitly
  an archive member or a publisher-signed statement.

No keys, bridge configuration, credentials, service units, listeners or installed
Hub state are accessed by this self-test path. Its Python 3 prerequisite must
already exist; no tool installation or execution is authorized by these notes.
The new supervisor and builder integration tests are included in the existing
native source regression gate. Canonical source admission is observed;
physical source staging was separately authorized and operator-reported
verified. One build and one bounded self-test were separately operator-approved.
The operator reported that attempt failed with process termination unknown;
execution approval is consumed and no retry is authorized.

#### Production acceptance — Mac Hub and existing Pis

The selected first-release topology is the Apple Silicon Mac Hub with the
existing Sovereign Pi 1 and pentesting Pi 2. Preserve their installations,
independent identities and credentials. GP_RTOS in this release is hosted POSIX;
it is not a bare-metal Pi RTOS, WCET-qualified system or hard-real-time guarantee.

| Gate | Current disposition | Evidence required before acceptance |
|---|---|---|
| RTOS build safeguards | Canonically admitted source only | Exact approved commit and transferred file bindings |
| Mac source stage | Operator-authorized and operator-reported verified, not independently attested | Retain exact-pin source markers and reviewed tree/file bindings; do not infer native execution |
| Tool usability and build parent | Operator-reported queries and POSIX metadata observed | Retain tool/SDK versions and directory observations; ACL authorization and compilation remain untested |
| Native worker build | Compiler invocation reported; self-test failed with termination unknown, no accepted candidate | Retain original failed evidence; inspect cause before any separately approved revised attempt |
| Release identity and media | Blocked pending actual artifacts | Existing approved Apple identity, independently pinned publisher authority and exact signed worker/Hub/Pi payloads |
| Apple distribution acceptance | Not witnessed | Timestamp, signature, notarization/staple and applicable Gatekeeper checks for the actual release, not a disposable probe |
| Governed commissioning | Requirements only | Approved owner/workspace/project/node, independent keys, policy, isolated config and one bounded execution ticket |
| Fresh governed receipt path | Not witnessed | Original accepted/terminal receipt pair, signature/binding verification and separately approved receiver admission/readback |
| Target operation and recovery | Not witnessed | Approved startup/reboot/recovery, negative tests and declared load/timing observations on the actual equipment |
| Existing Pi roles | No new acceptance evidence | Exact signed ARM64 release and fresh owner-bound receipts for each retained role; no re-enrollment or active scans inferred |

No preparation step checks an acceptance gate automatically. The commissioning
record `GP_RTOS_MAC_COMMISSIONING_REQUEST.json` remains requirements-only.
Missing evidence keeps production acceptance blocked; source CI or a successful
disposable Apple signature cannot substitute for any target gate.

#### Configuration-management evidence checklist

- [ ] Exact newer native source reviewed and independently approved.
- [x] New source stage separately approved and exact commit operator-reported verified on Mac.
- [x] SDK/compiler queries and private destination parents operator-reported observed.
- [ ] New output path unoccupied; existing Hub and failed reviews preserved.
- [x] One compilation and single unsigned self-test explicitly operator-approved at exact destinations.
- [ ] Fresh Mach-O ARM64 worker, original manifest and actual self-test observed.
- [ ] Signing/release evidence reviewed separately; NOT_READY remains explicit.

Checked items above reflect the explicitly reported operator observations,
not preparation alone; unchecked approvals remain outstanding. No worker was
built, executed, signed, installed or enrolled by preparing this instruction.
An unsigned candidate is not signed timing evidence, WCET qualification or
production readiness.

### Future build command — only after the recorded approvals

Set `GP_RTOS_BUILD_ROOT` to a new direct child of the dedicated builds parent.
It must not already exist. Build from the reviewed source:

```sh
(cd "${GP_SOURCE_ROOT:?Reviewed source root required}" &&
  bash scripts/offline/build-gp-rtos-mac-candidate.sh \
    --expected-commit "${GP_APPROVED_COMMIT:?Approved full commit required}" \
    --output "${GP_RTOS_BUILD_ROOT:?New absolute dedicated build directory required}")
```

**Expected:** ARM64 unsigned worker and candidate-manifest.txt, both NOT_READY.
The builder uses the selected Mac SDK and isolated archived source, not the
working Hub tree. Keep its original manifest as build evidence. A successful
build has not produced a trusted release.

#### Single invocation after explicit directory/build/self-test approval

**WITHDRAWN FOR RETRY at pin `7d52d99d9a44adf00c8589905401a1e99e875d34`:**
the reported Mac attempt passed source verification and created the approved
directories, but make reused a tracked non-Mach-O artifact and the architecture
gate stopped the build before the worker self-test. Do not rerun the command
below, delete tracked build products or patch the retained checkout.
The corrected builder must first be admitted as a separately reviewed canonical
source revision; a workspace correction is not installed on the Mac and the
consumed build/self-test approval does not authorize another attempt.

This pin-specific command is only for the separately authorized evaluation
described above. Run once, in one Mac Terminal. It creates only the three approved
directories if missing, refuses symlinks/unsafe existing directories, never
chmods an existing path, and stops if the candidate output is occupied.
The existing `GuardianPosse` parent must already be safe; missing ancestors
outside the three approved directories are not implicitly created.
The builder compiles and runs its unsigned synthetic `--once` self-test.
It is not a production job, signing step or installation.

```sh
/usr/bin/env -i HOME="$HOME" PATH=/usr/bin:/bin:/usr/sbin:/sbin /bin/bash <<'GP_RTOS_APPROVED_BUILD'
set -euo pipefail
umask 077
export LC_ALL=C
[[ "$(/usr/bin/uname -s)" = Darwin && "$(/usr/bin/uname -m)" = arm64 ]] ||
  { printf '%s\n' 'STOP: native ARM64 macOS required.' >&2; exit 1; }
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_OBJECT_DIRECTORY GIT_ALTERNATE_OBJECT_DIRECTORIES
export GIT_NO_REPLACE_OBJECTS=1 GIT_OPTIONAL_LOCKS=0
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null
export GIT_CONFIG_COUNT=2 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null
export GIT_CONFIG_KEY_1=core.fsmonitor GIT_CONFIG_VALUE_1=false
pin="7d52d99d9a44adf00c8589905401a1e99e875d34"
root="$HOME/GP-RTOS-Native-Source-Review-7d52d99d9a44"
output="$HOME/Library/Application Support/GuardianPosse/GP_RTOS/builds/candidate-7d52d99d9a44"
/bin/bash "$root/scripts/offline/verify-mac-hub-source-pin.sh" "$root" "$pin"
/usr/bin/python3 -I -S -B <<'GP_RTOS_APPROVED_DIRECTORIES'
import os, stat
from pathlib import Path
home = Path.home()
base = home / "Library/Application Support/GuardianPosse/GP_RTOS"
directories = (base, base / "builds", base / "packages")
output = base / "builds/candidate-7d52d99d9a44"
def stop():
    raise SystemExit("STOP: directory safety or new-output check failed; no permission repair authorized.")
for ancestor in reversed((base.parent, *base.parent.parents)):
    try:
        info = ancestor.lstat()
    except OSError:
        stop()
    if not stat.S_ISDIR(info.st_mode) or info.st_uid not in (0, os.getuid()) or info.st_mode & 0o022:
        stop()
if os.path.lexists(output):
    stop()
missing = []
for directory in directories:
    if os.path.lexists(directory):
        info = directory.lstat()
        if not stat.S_ISDIR(info.st_mode) or info.st_uid != os.getuid() or stat.S_IMODE(info.st_mode) != 0o700:
            stop()
        if not os.access(directory, os.W_OK | os.X_OK):
            stop()
    else:
        missing.append(directory)
for directory in missing:
    directory.mkdir(mode=0o700)
    print("CREATED_PRIVATE_DIRECTORY:", directory)
print("APPROVED_DIRECTORY_PREREQUISITES_VERIFIED")
GP_RTOS_APPROVED_DIRECTORIES
TMPDIR=/tmp/ /bin/bash "$root/scripts/offline/build-gp-rtos-mac-candidate.sh" \
  --expected-commit "$pin" --output "$output"
printf '\n%s\n' 'UNSIGNED_CANDIDATE_BUILD_RETURNED_SUCCESS — NOT_READY; no installation or enrollment.'
/bin/cat "$output/candidate-manifest.txt"
GP_RTOS_APPROVED_BUILD
```

On error, leave created directories and any candidate intact and report the
Terminal output. Do not rerun, delete, repair permissions or start the candidate.
Even on success, ignore the builder's legacy suggestion to edit the build
manifest: preserve that original evidence; the packager writes a separate
post-signing manifest.

**Fresh compilation requirement:** the corrected builder uses a new
`mac-source-build` directory outside the archived native tree, so tracked Linux
outputs and matching Git-archive timestamps cannot make the target up-to-date.
The source gate includes a stale-foreign-binary regression with a negative
control. These are software fixtures, not a new physical Mac build or acceptance.

Only the authorized release signer may sign this executable using the existing
approved Developer ID identity:

```sh
/usr/bin/codesign --options runtime --timestamp \
  --sign "${GP_MAC_SIGNING_IDENTITY:?Existing approved Developer ID identity required}" \
  "${GP_RTOS_BUILD_ROOT:?Approved build directory required}/gp_rtos_service"
```

This uses the Mac's existing signing authority; never paste private keys or
signing credentials into chat, this manual or the source tree. Complete the
approved Apple notarization/Gatekeeper release process. Signing/notarization can
require connected release preparation; that is distinct from offline runtime.
If no authorized signer, configured notarization process or accepted Gatekeeper
result exists, stop at unsigned/signed candidate status.

After signing, an independent reviewer records the exact signed binary SHA-256
as `GP_RTOS_APPROVED_SIGNED_SHA256`, the Apple Team ID as `GP_APPLE_TEAM_ID`,
and a new archive destination under the private packages parent as
`GP_RTOS_ARCHIVE`. Do not use the unsigned pre-signing hash: signing changes bytes.
Package the exact reviewed signed binary:

```sh
(cd "${GP_SOURCE_ROOT:?Reviewed source root required}" &&
  /usr/bin/python3 scripts/offline/package-gp-rtos-mac-candidate.py \
    --candidate "${GP_RTOS_BUILD_ROOT:?Approved build directory required}" \
    --output "${GP_RTOS_ARCHIVE:?New absolute private .tar.gz destination required}" \
    --expected-commit "${GP_APPROVED_COMMIT:?Approved full source commit required}" \
    --expected-signed-sha256 "${GP_RTOS_APPROVED_SIGNED_SHA256:?Independent signed-binary hash required}" \
    --expected-team-id "${GP_APPLE_TEAM_ID:?Independently approved Apple Team ID required}")
```

**Expected:** exactly two regular archive members: gp_rtos_service and
candidate-manifest.txt. The packaged manifest has the post-signing binary hash;
the original build manifest is not edited. The tool verifies ARM64, code
signature, exact Team ID and Gatekeeper against a private byte snapshot. It
refuses existing output and reports NOT_READY, NOT_PERFORMED activation and
NOT_CREATED archive publisher signature. These checks do not prove a reproducible
source build or native action-adapter acceptance.

Next the existing external GP_RTOS release authority must sign the exact archive.
The existing `scripts/sign-gp-rtos-release.sh` is Linux-media-specific: do not call
it on a Mac archive or relabel Linux media.

An existing native build/signing process was operator-reported, but its Mac
artifact coverage and trust pins have not been inspected. Preserve that process.
The helper below is an optional reference implementation, not an approved
replacement. The existing release authority must explicitly review and approve
its integration before use. If the established process already produces the
required archive and detached signature, use that process and verify its outputs
under WI-RTOS-02 instead.

**Publisher host, not the customer installation:** transfer only the approved
archive and its independently reviewed SHA-256 to the existing release authority.
Keep the dedicated release private key there; never move it into Replit or the
customer Hub just to perform signing. The issuer needs qualified Python 3 and
an explicitly approved canonical OpenSSL executable with Ed25519 raw-sign support.
Use existing private, operator-owned files and a new detached-signature path.
The pinned public-key copy must also be owner-only in this signing workspace.

The authorized publisher may run:

```sh
python3 "${GP_SOURCE_ROOT:?Reviewed source root on the release-authority host required}/scripts/offline/sign-gp-rtos-mac-candidate.py" \
  --archive "${GP_RTOS_ARCHIVE:?Exact approved archive path on publisher host required}" \
  --signature "${GP_RTOS_SIGNATURE:?New private detached-signature destination required}" \
  --private-key "${GP_RTOS_SIGNING_PRIVATE_KEY_FILE:?Existing dedicated external release key path required}" \
  --trust-key "${GP_RTOS_TRUST_KEY:?Independently pinned public-key file required}" \
  --expected-key-id "${GP_RTOS_KEY_ID:?Independently approved release key ID required}" \
  --expected-archive-sha256 "${GP_RTOS_APPROVED_ARCHIVE_SHA256:?Independently reviewed package SHA-256 required}" \
  --openssl "${GP_RTOS_OPENSSL:?Approved canonical absolute OpenSSL path required}"
```

**Expected:** detached signature created and independently verified against the
pinned Ed25519 public key, with matching exact archive bytes. The helper generates
no keys and overwrites no files. Its report leaves native service acceptance
NOT_VERIFIED, readiness NOT_READY and activation NOT_PERFORMED. Archive signing
does not replace Apple signing, source review or target acceptance.
Return the archive and detached signature through the approved release channel.
Obtain the public key/key ID independently, then proceed to **WI-RTOS-02**.

**Stop:** dirty/mismatched source, occupied output, missing SDK, changed signed
hash, wrong architecture/Team, Gatekeeper rejection, missing publisher signature
or absent accepted Hub adapter. Never bootstrap a review-only LaunchAgent.

## WI-RTOS-01 — Inspect and exercise the Mac hosted harness

**Host:** Mac Hub, never the cloud workspace as a substitute.
**Authority:** read-only inspection; separately approved local smoke execution.
**Prerequisites:** verified source, selected Node, Apple Command Line Tools and
usable macOS SDK; real commissioned API port.

Inspect first:

```sh
(cd "${GP_SOURCE_ROOT:?Installed root required}" &&
  node scripts/offline/check-gp-rtos-mac-native.mjs --inspect \
    --hub-port "${GP_API_PORT:?Commissioned API port required}")
```

After approving the temporary build and local execution:

```sh
(cd "${GP_SOURCE_ROOT:?Installed root required}" &&
  node scripts/offline/check-gp-rtos-mac-native.mjs --smoke \
    --hub-port "${GP_API_PORT:?Commissioned API port required}")
```

**Expected:** stage-specific report and, where supported, five observed NC2/CRTA
roundtrips. The checker selects the macOS SDK; temporary files are removed.
Retain the report privately. Its readiness and installation fields may correctly
remain NOT_READY / not_performed.
**Stop:** missing SDK, header failure, mismatch, missing report or incorrect Hub
origin. Do not change global compilers or label hosted evidence native acceptance.

## WI-RTOS-02 — Verify a signed Mac RTOS service candidate

**Host:** Mac Hub. **Authority:** approved candidate verification; not activation.
**Prerequisites:** actual delivered Mac archive and detached signature,
independently pinned publisher public key/key ID and approved Apple Team ID.
The administrator supplies the following non-secret path/identity variables.

```sh
(cd "${GP_SOURCE_ROOT:?Verified root required}" &&
  bash scripts/offline/install-gp-rtos-mac-service.sh --dry-run \
    --archive "${GP_RTOS_ARCHIVE:?Approved absolute Mac archive path required}" \
    --signature "${GP_RTOS_SIGNATURE:?Detached signature path required}" \
    --trust-key "${GP_RTOS_TRUST_KEY:?Pinned public key path required}" \
    --expected-key-id "${GP_RTOS_KEY_ID:?Independently approved publisher key ID required}" \
    --expected-team-id "${GP_APPLE_TEAM_ID:?Approved Apple Team ID required}")
```

**Expected:** verification or explicit failure, no service activation.
Approved staging uses the same arguments with `--stage --root` in place of
`--dry-run`. The new root must be an unoccupied direct child of the existing
private `$HOME/Library/Application Support/GuardianPosse/GP_RTOS/candidates`
directory. Stage only after reviewing the delivered candidate and installer.
Do not bootstrap a proposed LaunchAgent.
**Stop:** missing release, signature/trust mismatch, occupied root or unqualified
Hub adapter. No production-install command is established by this instruction.

## WI-RTOS-03 — Prepare the Mac Hub for public timing qualification

**Host:** the installed Apple Silicon Mac Hub, selected as the first timing
target. **Authority:** preparation only; neither this selection nor publication
approval authorizes execution, installation, key creation or service changes.
**Current disposition:** timing producer implemented and software-tested;
physical timing acceptance remains BLOCKED until the requirements below have
been witnessed on the Mac. No real timing submission is supplied in this manual.

1. Preserve the working Hub, its commissioned API port, existing credentials and
   service configuration. Use WI-RTOS-01 inspection on the Mac with the verified
   installed source. If catalog access is required, first run
   `bash scripts/qualification/scoped-catalog-preflight.sh` on the review host.
   That isolated regression gate does not inspect or authorize the Mac.
2. Record the intended measurement boundary and declared deadline before the
   run. For the existing hosted POSIX harness use `hosted_posix`, not
   `target_native`. Identify the exact binary SHA-256, approved policy SHA-256,
   owner/workspace/project and destination environment. A local smoke build is
   not a signed release; WI-RTOS-01 removes its temporary executable and does
   not enroll a timing source.
3. Obtain an independently signed, unexpired publication approval binding those
   exact fields and the node's existing authorized Ed25519 public key.
   Independently verify the authority's public-key fingerprint. Node and
   authority keys must differ. Retain private signing material on its authorized
   host; never paste it into chat or transfer it to the publication API.
   The database operator installs the public approval using the procedure in
   `scripts/qualification/public-telemetry-followups.md`.
4. Before execution, require a reviewed on-Mac timing producer connected to the
   existing scoped execution authorization path. It must measure the declared
   boundary using a monotonic process clock, retain actual completed/failed/
   timeout outcomes, bind the measured executable and policy, and sign the
   strict `RtosTimingSubmission` contract. Use
   `scripts/offline/gp-rtos-mac-timing-producer.mjs`, described below.
   The existing smoke checker and old Hub bridge receipts cannot retrospectively
   supply a measurement. Do not infer elapsed duration from
   two wall-clock receipt timestamps or invent a duration from five successful
   roundtrips. Missing producer or missing execution authority means stop.
5. Only after those gates, perform the separately authorized on-Mac run. Retain
   the original signed measurement locally and submit it within five minutes to
   the verified destination's `/api/public/landing-telemetry/rtos-timing` route.
   Confirm the published build actually exposes that contract before sending;
   never substitute a development URL or assume an HTML response is success.
   Do not regenerate a run ID to bypass replay rejection. A lost response
   requires receiver-side reconciliation, not a second invented run.
6. Witness receiver acceptance and the sanitized public RTOS event. Retain the
   admitted receipt with its source approval and authority verification
   material. Report the actual result, including a declared-budget miss,
   failure, timeout, rejected submission or unavailable receiver. Never change
   the deadline after seeing the result to turn a miss into a pass.

### Producer preflight and separately authorized run

If the installed checkout lacks the producer, use the separately prepared
**Mac Timing Source Staging Handoff** only after approving source staging.
It carries five reviewed JavaScript modules, this assembled manual and the
timing-admission notes. Its pinned archive is extracted only into a new private
`~/GP-RTOS-Timing-Review.*` folder; it never updates the installed checkout.
The staging check verifies source hashes and dependency closure without importing
application modules, accessing bridge credentials or launching a worker.
Checksums identify the delivered workspace snapshot; they are not publisher
signatures, a verified upstream commit or permission to activate it.
Keep failed stages for review. Recovery is to leave the new folder unused;
do not delete, reset, relink or restart anything in the working installation.
Source staging does not supply the missing signed executable, bridge
configuration, node enrollment, execution ticket or publication approval.

The administrator supplies existing absolute paths and independently verified
pins; the producer does not generate keys, issue tickets, enroll sources, install
services or upload anything. Its `loadBridge` gate requires an ARM64 Mac,
the approved Apple-signed/Gatekeeper-assessed executable, pinned private bridge
configuration, existing distinct authority/node/release identities and private
state directory. An unsigned WI-RTOS-01 smoke binary cannot pass this gate.
Do not install or replace the working Hub to bypass a failed check.

The measured policy boundary must be approved as
**governed-job-lifecycle-including-validation-spawn-roundtrip-and-durable-journaling**:
from entering the existing ticket executor until it returns its retained
terminal/outbox pair. The duration includes execution-ticket checks, lock/state
checks, worker spawn, NC2 roundtrip, bounded cleanup and journaling overhead.
Publication preflight, intent creation, timing-report signing and upload are
outside the interval. This is not isolated kernel latency or a periodic-task
scheduling measurement. The source ID must equal the bridge node ID.

Inspect without executing a worker or changing state:

**Credential boundary:** this is not a credential-free inventory command.
`loadBridge` reads the existing local node signing key to check its public-key
binding and invokes native executable/signature checks. It needs separate
approval for that local inspection. Do not run it merely because a preparation
handoff exists; it creates no replacement key and never sends that key to the API.

```sh
(cd "${GP_SOURCE_ROOT:?Verified source root required}" &&
  node scripts/offline/gp-rtos-mac-timing-producer.mjs inspect \
    --config "${GP_RTOS_BRIDGE_CONFIG:?Existing private absolute config path required}" \
    --config-sha256 "${GP_RTOS_BRIDGE_CONFIG_SHA256:?Independent config pin required}" \
    --publication-approval "${GP_TIMING_APPROVAL:?Signed public approval path required}" \
    --publication-authority-key "${GP_TIMING_AUTHORITY_PUBLIC_KEY:?Pinned public PEM path required}" \
    --publication-authority-sha256 "${GP_TIMING_AUTHORITY_SHA256:?Independent SPKI pin required}")
```

After explicit approval of this particular execution, run once with its existing
signed execution ticket and exact private input file:

```sh
(cd "${GP_SOURCE_ROOT:?Verified source root required}" &&
  node scripts/offline/gp-rtos-mac-timing-producer.mjs run \
    --config "${GP_RTOS_BRIDGE_CONFIG:?Existing private absolute config path required}" \
    --config-sha256 "${GP_RTOS_BRIDGE_CONFIG_SHA256:?Independent config pin required}" \
    --publication-approval "${GP_TIMING_APPROVAL:?Signed public approval path required}" \
    --publication-authority-key "${GP_TIMING_AUTHORITY_PUBLIC_KEY:?Pinned public PEM path required}" \
    --publication-authority-sha256 "${GP_TIMING_AUTHORITY_SHA256:?Independent SPKI pin required}" \
    --ticket "${GP_RTOS_EXECUTION_TICKET:?Existing exact-job signed ticket path required}" \
    --input "${GP_RTOS_EXECUTION_INPUT:?Approved private exact-input path required}")
```

The producer retains no-clobber private files under the existing bridge state
root's `timing/<run UUID>/`: intent, local verification evidence and the exact
API-ready `submission.json`. Keep the original bridge job receipts as well.
Intent and terminal evidence are retained on failure; no automatic rerun,
stale-lock removal, PID adoption or recovery measurement is attempted. An intent
without a submission is a gap requiring review, not a result to synthesize.
Changed identity, unverifiable process termination or approval expiry during
the run prevents report creation. Receiver-side revocation and replay checks
remain authoritative; a local file cannot establish the receiver's latest
approval sequence.

Exit status `0` means a local completed measurement within its declared budget;
`2` means a retained failure, timeout or budget miss; `1` means blocked or report
creation failed. None means receiver admission or physical production acceptance.
The summary identifies the exact submission/evidence files. Only the
`submission.json` body goes to the timing endpoint, not the evidence wrapper or
raw input. Do not share private evidence or keys in chat.

**Configuration-management evidence checklist**

- [ ] Physical Mac identity/architecture and commissioned API origin observed.
- [ ] Exact retained executable, measured boundary, deadline and policy recorded.
- [ ] Owner/workspace/project/environment bindings independently reviewed.
- [ ] Publication authority fingerprint and distinct node public key verified.
- [ ] Current signed approval installed; revocation/expiry checked before run.
- [ ] Timing producer reviewed and separate execution authorization retained.
- [ ] Real monotonic measurement and original signature retained on the Mac.
- [ ] Receiver admission and matching sanitized public event witnessed.

**Acceptance limit:** these steps can establish approved-source reported timing
for the stated boundary. They do not attest a hardware clock, establish WCET,
qualify bare-metal scheduling, prove continuous launchd operation or certify
production readiness. A verified signature is not proof of those properties.

## WI-RTOS-04 — Prepare commissioning of an isolated Mac bridge

**Host:** existing Apple Silicon Mac Hub. **Scope:** commissioning preparation
only, following WI-RTOS-03 source staging. **Disposition:** PREPARED / BLOCKED
FOR EXECUTION. This instruction does not authorize key creation, enrollment,
candidate execution, installation, launchd registration, network changes or
replacement of the working Hub. There is no commissioning command to run yet.

The operator reported successful isolated seven-file source staging, with
`applicationImported`, `workerExecuted` and `credentialsRead` all false.
The expected bridge state parent was not found, configuration location and
approved pin remain unknown, and a bounded search found no matching RTOS launch
files. These observations do not prove that a manually managed bridge is absent.
Preserve the existing Hub, its credentials and every retained review stage.

### Historical evidence disposition

The operator's local signing-format inspection matched the previously observed
receipt bytes and all **12 HMAC-SHA-256 tags** against the public all-zero demo
key. This is operator-returned evidence, not an independently witnessed hardware
attestation. No asymmetric signature was present in the recognized schema;
detached signatures were not searched for. Whole-document authentication and
hardware timing qualification remain unestablished.

Retain that historical receipt unchanged. It remains a reported hosted functional
result, not the fresh signed timing submission required here. Re-signing its bytes
now would create a new statement, not authenticate the original execution.
The preparation record below records this limitation without storing receipt
contents, machine identifiers or keys.

### 1. Collect the release package before proposing installation

Require the actual ARM64 Mac worker archive and its detached publisher
signature, independently pinned Ed25519 publisher public key/SPKI fingerprint,
approved Apple Developer ID Application Team ID and the exact signed-binary
SHA-256. Record the source commit represented by the candidate manifest and
its independently reviewed provenance. The source-only archive already staged
is **not** this worker archive and contains no native executable.

Use WI-RTOS-00 when a candidate still needs to be built/signed/packaged.
Do not rebuild merely to guess which existing binary was approved. Retain the
working toolchain and SDK selection; never transfer an Apple signing identity
or release signing private key into this workspace.

WI-RTOS-02 describes verification without activating the bridge. Its
`--dry-run` uses temporary verification files and native signature/Gatekeeper
checks; it is not a zero-filesystem-write command. Its separate `--stage` mode
executes the signed candidate's self-test, so staging that binary requires
explicit execution approval. Source staging does not authorize either step.

### 2. Assign authority roles without fabricating credentials

| Role | Required evidence and custody |
|---|---|
| Release publisher | Independently pinned Ed25519 archive signer; private key stays with the approved publisher |
| Apple signing authority | Approved Developer ID Application Team ID and accepted exact ARM64 executable; not a runtime job approval |
| Native-action issuer | Qualified owner/workspace/project issuer mapping and pinned Ed25519 public key for exact short-lived `nc2.roundtrip` tickets |
| Receipt-signing node | Separately approved node identity, enrolled public-key pin and locally controlled matching signing key |
| Timing-publication authority | Independently pinned issuer and signed source approval; must be distinct from the reporting node |
| Receiver operator | Verifies environment and installs the independently approved public timing source on the intended receiver |

The bridge enforces distinct Ed25519 publisher, action-authority and node key
IDs. Publication approval is a separate role, not execution authority.
Do not infer qualification from a Hub login, enrollment token, API key, running
Node process, product registration or existing web approval button. The live
native-action issuer/key mapping still requires qualification; the source
ticket contract alone does not provide it.

If any credential or issuer is missing, record **NOT PROVIDED**. Creating a new
identity, generating keys or connecting an issuer needs separately scoped
approval and an approved custody procedure. Never silently borrow an existing
Nucleus, Pi, cloud or release credential for another role.

### 3. Bind the first evaluation and configuration

Before a configuration can be approved, identify the actual owner, workspace,
project and proposed node, the approved policy digest, signed worker digest,
synthetic evaluation input and declared deadline. Use the existing hosted POSIX
scope and the full governed-job-lifecycle boundary in WI-RTOS-03.
Do not choose a deadline after observing results.

The runtime configuration contract is the exact field table in
`GP_RTOS_MAC_HUB_BRIDGE_PROTOCOL.md`. It requires owner-only private configuration,
an independently approved exact-file SHA-256 and the canonical state root:

`$HOME/Library/Application Support/GuardianPosse/GP_RTOS/bridge/<nodeId>`

The node ID must be supplied by the identity approval, not invented to fill this
path. Do not create this directory during preparation. Its later commissioning
must refuse occupied paths, redirected paths, conflicting identities and
unreconciled jobs; it must not adopt the existing Hub merely because it runs
under the same user. Keep the candidate binary and source outside the live tree.
The bridge opens no listener, so preparation introduces no new network port.

Review exact configuration bytes with the responsible authority before pinning
them. Computing a file's hash is not independent approval. Existing unknown
pins cannot be replaced by a newly computed hash to make inspection pass.

### 4. Prepare separate publication and run approvals

Choose the receiver environment explicitly; do not default an evaluation to the
live platform. Obtain its signed timing-source approval, authority public key
and independently obtained SPKI pin. Bind node/source, ownership, worker, policy,
hosted scope and declared deadline exactly. The receiver operator must install
the approval and verify current revocation/sequence state before a live run.
The source ID must match the bridge node ID.

An independently signed publication approval may last at most seven days.
A native-action ticket is different: it names one exact input and job and
expires no more than 30 seconds after issuance. Do not pre-issue execution
tickets while commissioning is still blocked. No timing measurement, run UUID,
receipt, completion or receiver acknowledgement is manufactured by preparation.

### 5. Record the acceptance gates in order

- [ ] Signed worker archive, signature, publisher pin and Apple Team ID supplied.
- [ ] Exact candidate verification separately authorized and witnessed on Mac.
- [ ] Owner/project action issuer and distinct node custody independently approved.
- [ ] Configuration bytes, policy, input bounds and measured boundary reviewed.
- [ ] New isolated state/candidate placement separately authorized; no existing state adopted.
- [ ] Exact configuration pin approved independently; read-only bridge inspection passes.
- [ ] Receiver environment and current signed publication approval verified.
- [ ] One exact job explicitly authorized, measured and terminated with local evidence.
- [ ] Original signed report admitted and sanitized event read back from the receiver.

These gates are sequential; do not check later boxes by inferring success from
source staging or a running service. Continuous service registration, restart/
reboot behavior and ongoing supervision require additional target acceptance;
the first one-shot result does not establish them. Any future launchd use must
review the existing candidate label and refuse occupied service identities,
not introduce a competing startup stack.

The machine-readable preparation record is
`docs/offline-edition/GP_RTOS_MAC_COMMISSIONING_REQUEST.json`. It deliberately
has a **different schema** from executable bridge configuration and leaves
unknowns null. It is a requirements record, not a runtime input or approval.
No private-key bytes or live credentials belong in this shared record.

**Recovery:** retain preparation documents and isolated source stage. Until a
separately authorized installation occurs, leave the working Hub unchanged.
Do not release locks, kill historical PIDs, reset keys, delete failed evidence
or run an installer as a recovery shortcut. No readiness or certification is
asserted by this preparation.

### First fresh signed timing report — commissioning handoff register

This is the evidence register for WI-RTOS-03/04, not another installation SOP.
The preparation record authorizes **zero attempts**. No key, approval, input,
deadline, runtime configuration, run UUID or measurement is created by this
handoff. All unknown identity/path/pin values remain null.

| Order | Gate and responsible role | Required evidence before proceeding | Current disposition |
|---|---|---|---|
| 1 | Release publisher and Apple signing authority | Exact signed ARM64 worker archive, detached publisher signature, independent publisher SPKI pin, Apple Team ID, signed worker hash and source provenance | BLOCKED — not supplied |
| 2 | Mac operator and release reviewer | Separately approved WI-RTOS-02 verification against those exact bytes; retain native signature/Gatekeeper results | NOT WITNESSED |
| 3 | Native-action issuer and node custodian | Qualified owner/workspace/project issuer mapping, distinct publisher/action/node pins and approved local node-key custody | BLOCKED — not supplied |
| 4 | Configuration/policy reviewer | Isolated candidate/state placement approved, exact configuration-byte pin, binary/policy bindings and recovery owner | BLOCKED — not supplied |
| 5 | Evaluation owner | Exact approved synthetic input hash and byte length, worker timeout and timing deadline fixed before any run | BLOCKED — not supplied |
| 6 | Mac operator | Separately approved WI-RTOS-03 inspection, including local signing-key access; no worker execution | NOT AUTHORIZED by preparation |
| 7 | Publication authority and receiver operator | Explicit receiver environment, independently signed publication approval, installed current sequence/revocation state and source/node match | BLOCKED — not supplied |
| 8 | Execution authority and Mac operator | Fresh exact-job ticket only when ready, followed by one explicitly approved run through the existing timing producer | NOT AUTHORIZED by preparation |
| 9 | Evidence reviewer | Original signed acceptance/terminal pair, timing intent, local evidence and exact submission; verify with independently pinned public keys | NOT WITNESSED |
| 10 | Receiver operator and evidence reviewer | Original submission admitted within five minutes, retained approval/verification material and matching sanitized event readback | NOT WITNESSED |

For each gate retain the responsible role, reviewer, UTC observation time,
controlled evidence reference and actual disposition. Keep personal identity
references and private storage paths outside shared copies. A role name in this
register does not appoint a signer or grant authority.

For gate 9 verify both execution receipts and the timing signature. Check their
owner/workspace/project/node, exact binary/policy/configuration and approval
bindings, accepted-to-terminal relationship, terminal outcome and verified
process termination. The timing signature covers the strict measurement
contract, not every surrounding local evidence field. Cross-check the retained
local evidence and its accepted/terminal hashes; do not claim the entire evidence
wrapper is signed. Report signature validity separately from budget compliance.

The permitted signing preimages are those in
`scripts/offline/gp-rtos-bridge-contract.mjs` and
`scripts/offline/gp-rtos-timing-contract.mjs`. In particular, timing measurements
use the `gp.rtos.timing.measurement.v1` domain followed by a newline and sorted-key
canonical JSON. Do not reserialize using a different signature format or use a
release key to substitute for the node's receipt signature. Preserve original
signed bytes and public verification material in controlled local custody.

Record completed, failed, timeout and declared-budget-miss outcomes honestly.
If execution does not produce a verified terminal result, retain the intent and
failure/unpublished evidence as a gap; do not synthesize a submission. If an
upload response is lost, reconcile receiver custody before any later action.
Expiry, rejection or a missed deadline does not permit a retry, a new run ID,
an altered deadline or weaker checks. Additional execution requires fresh scope.

**First unresolved prerequisite:** identify whether an already signed ARM64 Mac
worker package and its detached publisher signature exist in approved custody.
If they do not, use WI-RTOS-00 only after separate build/sign/package approval.
Do not invoke its build or self-test during this preparation step.

**Success label, only after witnessed gates:** independently verified,
approved-source **hosted-POSIX governed-job timing** for the exact recorded
boundary and configuration. Do not label this native RTOS scheduling, WCET,
hardware-clock attestation, continuous-service acceptance or certification.

## WI-RTOS-05 — Observe existing telemetry without activating it

**Status: READ-ONLY CHECK PREPARED / TARGET RESULTS PENDING / NOT_VERIFIED.**
This is a staged acceptance check, not a claim that all RTOS telemetry is
installed or accepted. Preserve the failed RTOS self-test evidence and its
consumed execution approval. The idle RTOS worker is not a telemetry publisher.
No part of this instruction retries that worker, opens SSH, enrolls a device,
reads credentials, changes tailnet policy or activates a publisher.

### Stage A — Existing Mac publisher public metadata

**Host:** existing Apple Silicon MacBook, as the installation user, without sudo.
Use an already installed Node 22 or newer. If unavailable, stop without
installation, upgrade, relinking or service changes.

The maintained check below reads only selected launchd metadata and the existing
encoder/decoder's public enrollment request and public key. It makes at most
four bounded unauthenticated loopback GETs: `/health` and `/status` for the two
roles. Servers may log those GETs. It reads no Keychain entries, private keys,
credential state, `.env` contents, journals or queue keys. It writes no files,
opens no new listener and makes no hosted requests. Inherited Node preload,
module-path and proxy settings are suppressed for this process only.

Runtime discovery uses the existing owned Hub LaunchAgent's WorkingDirectory,
not the new RTOS source review or an unsigned build. Port settings come from
the owned LaunchAgent's literal role fields. Otherwise, 7340/7341 are explicitly
unverified SDK default hints, not a scan or proof of actual configuration.
Unresolved paths and absent public files stay unknown; do not clone, reinstall,
rotate keys, search private files or guess a replacement runtime to obtain a pass.

{{MAC_PUBLISHER_READONLY_BLOCK}}

Return only the final JSON line. A 401/403 means authorization is required,
not that a publisher is down; do not retrieve a token or bypass the guard.
Public-file consistency and a matching reported node ID do not establish the
running signer's identity or hosted owner binding. `accepted` mirror counters
are reported acknowledgements, not independent retained-receipt verification.
`productionReady` remains false for every result.

### Stages B–F — Acceptance matrix and remaining boundaries

| Gate | Read-only observation to establish | What this check does not authorize |
|---|---|---|
| B. Tailscale transport | Current Mac device identity/presence, exact receipt-reader TCP 22 grant, broader member grants and provider policy tests, inspected separately through the existing integration | Enrollment, policy edits, key creation, new collector, SSH session or a claim of live packet enforcement |
| C. SSH access scope | Independently confirmed public host-key fingerprint and current receipt-only forced-command, exact file identity, source and expiry bindings; review sanitized metadata under separate scope | Using expired historical grants, installing keys, reading authorized-key contents wholesale, opening a session or using Tailscale SSH rules as proof of native OpenSSH restrictions |
| D. Pi 1 and Pi 2 | Existing role, public signing identity, current source heartbeat/sequence and owner-bound receiver record for each Pi, using actual installed metadata locations and separately scoped reads | Guessing paths, tailnet enrollment, role changes, re-enrollment, active scans, remote commands or reading private agent configuration |
| E. Receiver and freshness | Separately authenticated local/hosted readback, approved public-key/owner mapping, source event time, receiver time, at least two advancing signed events, sequence/ack correspondence and retained signature verification | Token collection, email-based identity joins, key rotation, replaying receipts, clearing queues or inferring freshness from an HTTP response alone |
| F. Recovery and native qualification | Existing retained, independently reviewed evidence of rejection, duplicate/lost acknowledgement, disconnect/replay, queue limits, process restart and reboot behavior | Generating new events, disconnecting a host, stopping services, filling queues or rebooting equipment under read-only approval |

Tailnet membership is not required for a Pi that legitimately publishes over
the management LAN. A missing Pi in the tailnet device list is not proof it is
offline. Public demo-key HMAC receipts cannot establish production signer
authenticity. Local signing identity, hosted enrollment, receipt admission and
RTOS native qualification remain separate gates.

The overall verdict stays `NOT_VERIFIED` while any applicable gate is unknown.
Recovery tests are not read-only and require separate approval. This document
does not collect a hosted session token, inspect private configuration, open an
SSH connection or grant another native RTOS execution attempt.

## WI-RTOS-06 — Prepare hosted mirroring and private telemetry storage

**Host:** working MacBook Hub. **Status:** PREPARATION AND EXPLICIT ENROLLMENT;
NOT A PUBLISHER CUTOVER OR RTOS WORKER AUTHORIZATION.

Use this after WI-RTOS-05 public observations and explicit operator approval to
create configuration/storage. The operator approved hosted mirror configuration
and telemetry folders; preserve the working local delivery and native identities.
The command below is pinned to the two public fingerprints returned by this Mac
and the published destination verified during preparation. If either identity
changes, stop for review rather than editing the pin to bypass the check.

{{MAC_TELEMETRY_SETUP_BLOCK}}

{{MAC_CONTROLLED_RESTART_EXECUTION_BLOCK}}

## WI-NUC-01 — Verify retained public credential bindings without creating keys

**Host:** Mac Hub. **Authority:** local read-only credential inspection.
**Prerequisites:** administrator-confirmed absolute existing credentials directory,
stored in `GP_NUCLEUS_CREDENTIALS_DIR`. Do not guess it from the current folder.

```sh
node --input-type=module - "${GP_NUCLEUS_CREDENTIALS_DIR:?Confirmed existing credential root required}" <<'GP_PUBLIC_KEYS'
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
const root = process.argv[2];
if (!path.isAbsolute(root)) throw Error("Absolute existing root required");
function privateEntry(p, directory) {
  const s = fs.lstatSync(p);
  if (s.isSymbolicLink() || (directory ? !s.isDirectory() : !s.isFile()) ||
      (s.mode & 0o077) || (process.getuid && s.uid !== process.getuid()))
    throw Error("Unsafe ownership or permissions");
}
privateEntry(root, true);
for (const role of ["encoder", "decoder"]) {
  const dir = path.join(root, role);
  privateEntry(dir, true);
  for (const name of ["credential-state.json", "enrollment-request.json", "public-key.pem"])
    privateEntry(path.join(dir, name), false);
  const state = JSON.parse(fs.readFileSync(path.join(dir, "credential-state.json")));
  const request = JSON.parse(fs.readFileSync(path.join(dir, "enrollment-request.json")));
  const pem = fs.readFileSync(path.join(dir, "public-key.pem"), "utf8");
  const fingerprint = crypto.createHash("sha256")
    .update(crypto.createPublicKey(pem).export({type:"spki", format:"der"})).digest("hex");
  if (!state.credentialId || state.credentialId !== request.credentialId ||
      state.nodeId !== request.nodeId || request.mode !== role ||
      request.publicKeyPem !== pem || request.fingerprint !== fingerprint)
    throw Error("Public credential binding mismatch");
  console.log(JSON.stringify({role, fingerprint, localPublicBinding:"MATCH",
    privateKeyPossession:"NOT_CHECKED", receiverEnrollment:"NOT_CHECKED"}));
}
GP_PUBLIC_KEYS
```

**Expected:** separate role fingerprints and matching retained public bindings.
No private key is read or printed, and no file is created. This does not prove
Keychain possession, complete queue recovery or Hub enrollment.
**Stop:** absent/partial bundle, ownership failure or mismatch. Preserve it;
do not delete or regenerate to recover.

## WI-NUC-02 — Provision approved fresh identities, without automatic enrollment

**Host:** Mac Hub as the actual installation operator, never root/another user.
**Authority:** explicit identity-provisioning approval.
**Prerequisites:** SDK/toolchain available; approved credential root and recovery
plan. Existing partial bundles or an unconfirmed root are holds.

```sh
(cd "${GP_SOURCE_ROOT:?Verified root required}" &&
  NUCLEUS_CREDENTIALS_DIR="${GP_NUCLEUS_CREDENTIALS_DIR:?Approved credential root required}" \
    node scripts/offline/provision-nucleus-credentials.mjs)
```

**Effect:** can create missing encoder/decoder identities, private state and queue
keys. On Mac, private signing keys use this user's login Keychain. Existing
complete bundles are validated; this command is not a read-only `--check` and
has no documented key-rotation flag.
**Expected:** separate public fingerprints, retained private state and explicit
not-automatically-enrolled status. An authorized owner reviews/enrolls each
public request through the commissioned enrollment workflow; verify receiver
readback and fresh signed observations separately.
**Stop:** Keychain lookup mismatch, partial bundle, unreadable state or missing
owner-bound enrollment path. Do not export private PEMs, copy keys between roles,
clear sequences or turn an enrollment failure into key rotation.

## WI-NUC-03 — Check field roles and perform an approved roundtrip

**Host:** Mac Hub. **Authority:** read-only health/status; separate approval for
the evidence-producing canary. **Prerequisites:** actual encoder/decoder origins
and role-specific approved local auth configuration, if required.

Public health checks use configured origins, not assumed default ports:

```sh
curl --fail --silent --show-error --max-time 5 \
  "${GP_ENCODER_ORIGIN:?Commissioned encoder origin required}/health"
curl --fail --silent --show-error --max-time 5 \
  "${GP_DECODER_ORIGIN:?Commissioned decoder origin required}/health"
```

For protected status and the encoder observation use the existing private curl
configuration whose location is `GP_NUCLEUS_ENCODER_CURL_CONFIG`:

```sh
curl --config "${GP_NUCLEUS_ENCODER_CURL_CONFIG:?Approved private local auth configuration required}" \
  --fail --silent --show-error --max-time 5 \
  "${GP_ENCODER_ORIGIN:?Commissioned encoder origin required}/status"
```

After approving native OS telemetry observation and confirming the compatible
Apple Silicon SDK and decoder forwarding configuration:

```sh
curl --config "${GP_NUCLEUS_ENCODER_CURL_CONFIG:?Approved private local auth configuration required}" \
  --fail --silent --show-error --max-time 30 \
  --header 'Content-Type: application/json' \
  --data '{"source":"native-host-telemetry","verifyRoundtrip":true}' \
  "${GP_ENCODER_ORIGIN:?Commissioned encoder origin required}/encode"
```

**Expected:** ok=true, correct source, roundtrip.verified=true, exact restored
bytes/hashes, matching session/head, and retained encoder and decoder receipts.
Then require two advancing fresh owner-bound signed observations from both roles
and independent receiver acknowledgement/re-verification. Keep raw data local.
**Stop:** data-field-required response, unsupported runtime, mismatch, missing
receiver evidence or wrong identity. HTTP 200 is not roundtrip acceptance.

## WI-NUC-04 — Verify an independently approved codebook

**Host:** Mac Hub. **Authority:** read-only approved-artifact comparison.
**Prerequisites:** a separately approved publication/training-use scope and
digest, recorded as `NUCLEUS_CODEBOOK_APPROVED_DIGEST`.

```sh
(cd "${GP_SOURCE_ROOT:?Verified root required}" &&
  NUCLEUS_CODEBOOK_APPROVED_DIGEST="${NUCLEUS_CODEBOOK_APPROVED_DIGEST:?Independent approved digest required}" \
  node -e 'const c=require("./.nucleus/codebook.json"); if(!/^[a-f0-9]{64}$/i.test(process.env.NUCLEUS_CODEBOOK_APPROVED_DIGEST||"") || c.artifactDigest !== process.env.NUCLEUS_CODEBOOK_APPROVED_DIGEST) process.exit(1); console.log("APPROVED_DIGEST_MATCH_ONLY")')
```

**Expected:** exact declared digest match only. Computing the book's own digest
does not approve it, and matching metadata does not prove complete artifact
verification or active codec use. Production NC2 and evaluation-only Codebook
Full remain distinct.
**Stop:** missing independent approval, mismatch, unknown provenance or missing
runtime activation procedure. Service interruption/loading requires a separately
approved controlled update; do not start another Hub supervisor.

## WI-PI1-01 — Check the installed Sovereign Pi 1

**Host:** physical Pi 1, using its approved console/SSH path.
**Authority:** delegated local status checks, with sudo only where authorized.
**Prerequisites:** installed maintained fleet agent and preserved node identity.

```sh
sudo systemctl is-enabled pi-fleet-agent.service
sudo systemctl is-active pi-fleet-agent.service
sudo /usr/local/sbin/pi-fleet-agent identity-status
sudo /usr/local/sbin/pi-fleet-agent network-status
```

**Expected:** intended role/key, current local signature verification and separately
fresh owner-bound Hub evidence. Local observation is not Hub admission.
**Stop:** missing key, stale replay, wrong owner/role or full evidence storage.
Do not reinstall, reenroll, delete spool or change network settings.

## WI-PI2-01 — Check assessment readiness without starting a scan

**Host:** physical Pi 2. **Authority:** delegated readiness checks.
**Prerequisites:** assigned pentesting/HaK5 role, reviewed installed image and
service map. Run only the units commissioned for this Pi; a missing required
unit is a hold, not permission to create one.

```sh
command -v nmap
command -v tcpdump
nmap --version
sudo systemctl is-active spiderclaw.service
sudo systemctl is-active gp-pcap-watcher.service
sudo systemctl is-active gp-loot-sync.service
```

**Expected:** installed tool versions and required service status. The PCAP watcher
does not start packet capture. Keep credential and raw capture directories private.
**Stop:** unknown OS/tool ownership, missing required tools, absent result-return
path or unapproved interface. Readiness never starts a consultation automatically.

## WI-PI2-02 — Register and read a specifically authorized campaign

**Host:** approved administrator workstation reaching the commissioned Hub API.
**Authority:** engagement owner approval plus the required pentest API permission.
**Prerequisites:** actual API origin; existing private pentest curl configuration
at `GP_PENTEST_CURL_CONFIG`; reviewed JSON at `GP_APPROVED_CAMPAIGN_JSON`.

The reviewed JSON must contain campaignId, campaignName, allowedHostnames,
mode, authorizationConfirmed=true and authorizationActor. An active engagement
also needs its bounded windowStart/windowEnd, approvedTechniques, stopConditions
and exclusions from the actual written authorization. These are real engagement
values, not demonstration targets or permission inferred from network reachability.

Written approval being available is not itself an execution scope. Before any
scan, extract the actual authorized target addresses/names, technique and port
bounds, Pi/interface, start/end window, exclusions and stop conditions. Keep
credentials and customer-confidential document contents outside this manual.
Do not infer those bounds from a checkbox or from ownership of the platform.

Creation is an authority mutation, not a daily probe:

```sh
curl --config "${GP_PENTEST_CURL_CONFIG:?Approved private pentest auth configuration required}" \
  --fail --silent --show-error --max-time 15 \
  --header 'Content-Type: application/json' \
  --data-binary "@${GP_APPROVED_CAMPAIGN_JSON:?Approved real campaign JSON path required}" \
  "${GP_API_ORIGIN:?Commissioned API origin required}/api/pentest-pi/campaigns"
```

**Expected:** HTTP 201 with ok=true and the retained campaign. A duplicate ID
is a hold for readback/review, not a reason to overwrite authorization.

Read the exact campaign using its URL-encoded approved ID in
`GP_CAMPAIGN_PATH_ID`:

```sh
curl --config "${GP_PENTEST_CURL_CONFIG:?Approved private pentest auth configuration required}" \
  --fail --silent --show-error --max-time 10 \
  "${GP_API_ORIGIN:?Commissioned API origin required}/api/pentest-pi/campaigns/${GP_CAMPAIGN_PATH_ID:?URL-encoded approved campaign ID required}"
```

**Expected:** matching mode, allowed targets, exclusions, techniques, active
time window and stop conditions. A retained campaign is not a device-execution
lease or proof a scan ran.
**Stop:** passive/stopped/expired campaign for an active request, storage failure,
scope mismatch or no approved authority. Never bypass the guard with raw nmap.

## WI-PI2-03 — Execute only through the accepted tool adapter; stop a campaign

**Host:** assigned Pi 2 and its commissioned controlling Hub.
**Authority:** fresh active engagement authority for the exact target, technique,
interface, window and action. Boot readiness does not renew that authority.

Before execution, verify the installed tool adapter claims a bounded device
task, checks current campaign authority, records acceptance before effect, and
returns completed / denied / failed / expired / interrupted evidence. Execute
only the approved action through that accepted adapter. Do not equate the
`/l2scan` or `/l4scan` receipt-intake surface with a verified local scanner launch,
or substitute external hosted job submission for offline Pi execution.

**Execution hold:** this manual does not invent a universal scan-launch CLI.
Where the installed device adapter and exact approved execution command have not
been commissioned and witnessed, mark active execution BLOCKED. The site
administrator must issue the adapter-specific command under this WI's revision
control after testing the real Pi result path; telemetry is not completion.

To stop the exact approved campaign (authority mutation), prepare the reviewed
JSON at `GP_APPROVED_CAMPAIGN_STOP_JSON`. It must contain a nonempty `reason`
describing the actual stop decision; an empty object is rejected by the API.

```sh
curl --config "${GP_PENTEST_CURL_CONFIG:?Approved private pentest auth configuration required}" \
  --fail --silent --show-error --max-time 10 \
  --request POST --header 'Content-Type: application/json' \
  --data-binary "@${GP_APPROVED_CAMPAIGN_STOP_JSON:?Approved stop JSON with nonempty reason required}" \
  "${GP_API_ORIGIN:?Commissioned API origin required}/api/pentest-pi/campaigns/${GP_CAMPAIGN_PATH_ID:?URL-encoded approved campaign ID required}/stop"
```

**Expected:** server-confirmed stopped authority and separately verified terminal
device state. A campaign stop is not by itself proof that an already running
process terminated. Follow the commissioned adapter's cancellation procedure
and retain the outcome.
**Stop/escalate:** unexplained execution, missing result, stop failure or scope
breach. Preserve evidence; do not retry with broader privileges or a new campaign.

## WI-REC-01 — Preserve evidence and hand over an unresolved failure

**Host:** affected device; evidence retained under the site's custody policy.
**Authority:** delegated incident/handover actions only.

Record manual/WI revision, approved source/release identity, actual host and role,
requested action, public authority reference, start/end time, exact exit/status,
sanitized error, terminal outcome and reviewer. Retain original evidence privately.
Use Part II's fault procedure and the approved recovery plan; no generic wipe,
key reset, unrestricted shell or reinstall command is authorized here.

## WI-AUD-HEALTH — Read collector observations without activating recovery

**Host and authority:** the installed Hub computer, through its verified local
operator session. This work instruction authorizes observation only, not a
database migration, journal enablement, replay, service restart or release signing.

1. Open **Hub Logs** and retain the source/release identity, process start time and
   observation time under the approved evidence-custody procedure.
2. Read HTTP capture-stage counts separately from audit delivery counts.
   Completed/interrupted responses are transport observations, not business
   action outcomes. Capacity/admission/terminal-storage warnings can occur before
   a delivery is attempted. Multiple stage warnings are not unique failed actions.
3. Delivery commits mean the current process received transaction acknowledgement.
   Failed/unconfirmed deliveries include uncertain commit acknowledgement, not
   proven rollback. Skipped deliveries wrote no event in that attempt; an earlier
   attempt or another worker may have committed it. Do not retry a governed action
   on the basis of these counters.
4. Journal readback is **disabled**, **observed**, or **unavailable**, never inferred
   from service uptime. Disabled/unavailable counts are unknown, not zero.
   Readback uses a bounded read-only snapshot of at most 100 oldest undelivered
   records. If limited, counts are lower bounds. An empty observed sample does
   not prove complete event capture. Admission-only entries retain unknown outcomes.
5. Review the latest Governor recovery observation and sticky failed-pass/retained-
   unknown totals. A later successful pass does not establish that earlier unknown
   executions were resolved. Follow the separately approved reconciliation procedure;
   this page performs no recovery and invokes no action adapter.
6. Treat unkeyed event/receipt labels as lack of demonstrated authentication, not
   chain verification. Preserve warnings and escalate missing or unavailable
   observations through the site's incident process.

These process-local counters reset on restart and do not cover all writers,
other processes, pre-admission losses or every application action. Journal metadata
is host-wide and remains restricted to the verified local operator. Independent
alert delivery, external chain-head custody,
backup/restore, native-runtime closure and signed-media acceptance remain separate
qualification gates. No installed capability is established by source tests alone.

## WI-AUD-EXPORT — Retain a consistent Governor evidence export

Use the existing authenticated Governor evidence download for the selected owned
project, or the existing explicitly authorized administrator path. The API rechecks
project ownership inside the same read-only repeatable-read transaction used for
agents, tools, policies, proposals, approvals and primary receipts. The v1 format,
receipt order, approval receipt references and chain-head calculation are unchanged.

1. Retain the complete downloaded bytes and verify them with the source-matched
   offline Governor verifier. A successful HTTP response is not proof that the
   operator's browser saved a usable file.
2. Concurrent committed changes after the database snapshot begins appear only
   in a later export. Preserve each export unchanged; do not combine arrays from
   different downloads or treat an earlier export as the latest live authority.
3. A project unavailable to the actor returns 404. A snapshot/query failure or
   lock wait beyond one second returns 503 without a partial evidence document.
   Statements are limited to five seconds each; this is not a whole-request
   deadline or a pagination limit. Retry the read after investigating availability,
   never retry an action merely because its export failed.
4. A consistent database view is not a signature, an independent chain-head
   anchor, a trusted-clock observation, complete action capture, a cross-store
   snapshot or evidence of WORM/backup acceptance. Installed behavior still
   requires deployment and target-host qualification.

# Appendix — Existing-Mac preservation-first plan

{{MAC_PRESERVATION_PLAN}}

# Document control and supporting references

The manual is assembled from this controlled source, the maintained source-stage
block, the actual application inventory and the daily SOP. Its generator records
source-file hashes for drift detection; these are checksums, not release signatures.
Update the manual and its relevant WI together when a real process changes.

Supporting source references are for the maintainer, not extra operator guides:

- `docs/offline-edition/FULL_HUB_INSTALL.md` — detailed installation engineering reference.
- `docs/offline-edition/DAILY_OPERATOR_SOP.md` — maintained Part II source.
- `scripts/offline/HUB-STOP-UNINSTALL.md` — exact lifecycle and re-registration contract.
- `docs/offline-edition/GP_RTOS_MACBOOK_PRO_NATIVE_HANDOFF.md` — RTOS native readiness boundaries.
- `scripts/offline/MAC-HUB-CODEBOOK-PUBLICATION.md` — controlled codebook publication.
- `scripts/offline/provision-nucleus-credentials.mjs` — non-rotating provisioning implementation.
- `artifacts/api-server/src/routes/pentest-pi.ts` — campaign/receipt API contract.

## WI-AUD-WARN — Retain collector warning observations locally

**Scope: built source, separately enabled and qualified per installation.** This
optional spool is independent of PostgreSQL so a failed audit database write
does not need that same database to retain its warning. Existing stderr warnings
and current-process health counters remain; the spool does not replace them.
Merging source neither provisions storage nor enables this option.

1. Obtain separate site approval for the storage location, capacity monitoring,
   access, retention/backup and recovery procedure. The operator must provide an
   existing, same-UID, private directory: no group/other permissions, no symlinked
   path components, and a canonical absolute path. Ancestors must belong to
   root/the service UID and must not be group/other writable without the sticky
   bit (a conventional root-owned sticky temporary parent is accepted).
   Nothing creates or repairs this directory automatically. Do not choose application source, a customer
   archive, a network share, or an occupied unrelated directory. Do not change
   working service configuration as part of source qualification.
2. Only after that approval, the optional runtime setting is
   `GP_AUDIT_WARNING_CUSTODY_DIR`. An absent/empty setting leaves this sink
   disabled. This is distinct from `GP_API_AUDIT_JOURNAL_ENABLED`; no journal
   table, database flag, DDL, remote endpoint or replay is added here.
3. When enabled, capture gaps, unconfirmed deliveries, unsigned-event/receipt
   observations and Governor recovery failures/unknowns enqueue small records.
   Only schema, random observation/process-session IDs, observation time,
   enumerated warning kind and a valid UUID correlation ID (otherwise null)
   are retained. No actor, email, IP, route, request body, headers, exception,
   signing key or arbitrary caller string is stored. Process-session IDs are
   grouping labels, not authenticated node identity.
4. The sink permits at most 32 pending observations and 1,024 record files,
   each at most 1,024 bytes. It serializes its queue and uses an exclusive
   `.writer.lock` across processes. Before staging any bytes, an existing lock
   permits at most four acquisition attempts with 15/30/45 ms waits (90 ms
   scheduled waiting total, not an I/O deadline). This reduces transient
   contention loss; it never steals or removes another writer's lock.
   A persistently busy/stale lock, full queue/directory,
   unsafe entry or I/O failure reports
   `GP_AUDIT_WARNING_CUSTODY_UNCONFIRMED` to stderr. It does not delete, rotate,
   overwrite, retry uncertain writes, replay or acknowledge old records to
   make room. Only pre-write lock `EEXIST` is retried; permission, write,
   publication and synchronization failures are not. Operators must monitor
   stderr as well as storage capacity.
5. A record is exclusively staged as `.pending-ID`, file-synchronized, published
   without replacement, and directory-synchronized. A successful writer result
   follows publication and lock-removal directory synchronization. Partial or
   unconfirmed bytes may remain after failure; a directory-sync failure may
   leave a readable final record despite an unconfirmed writer result.
   Never relabel this as proven rollback. Preserve candidates and locks for
   separately approved inspection; do not automatically erase a stale lock or
   reuse an uncertain spool after a crash.
6. In the reviewed source workspace, using the qualified Node/pnpm pair, the
   read-only source CLI is:

   ```sh
   pnpm --config.ignore-pnpmfile=true --filter @workspace/api-server exec tsx scripts/read-audit-warning-custody.ts ABSOLUTE_PRIVATE_DIRECTORY 100
   ```

   Supply the actual approved canonical directory, not the argument label.
   The reader validates ownership, permissions, file identity/link count,
   record shape and bounded sizes before returning any JSON. Unexpected,
   partial or locked storage fails without a partial successful report.
   Output remains private operational metadata; retaining it elsewhere needs
   its own approved custody procedure. The CLI makes no database connection,
   sends nothing remotely and does not delete/acknowledge/replay warnings.
   The default limit is 100; an explicit limit up to 1,024 can inspect every
   listed record in a full spool. Selection is UUID filename order, not a
   verified timeline. A limited result is not the complete observation set.
   When full/unavailable, preserve the whole directory and stderr for review;
   switching to a fresh private directory requires separate configuration
   approval. Never delete old records merely to resume admission.
7. If full readback is blocked, the same CLI accepts `--status` instead of the
   numeric limit. This read-only diagnostic makes no database connection and
   reads no record/lock contents. It returns bounded metadata counts for
   record-shaped files, pending candidates, unsafe entries and lock presence.
   At most 1,026 entries receive per-entry metadata checks; an overflow
   filename marks a larger scan incomplete without inspecting its contents.
   A record-shaped filename is **not** a validated record. Lock presence does
   not establish whether its owner is alive or stale. Queue occupancy in
   another process is explicitly not observable, never reported as zero.
   An empty safe directory reports `metadata-only`, not healthy/complete.
   Diagnostic success never overrides failed strict readback or authorizes
   deleting a file, clearing a lock, replaying an action or enabling the sink.

**Interpretation:** readback has `authenticated: false`. SHA-256 values describe
the bytes read, not signatures, original writer acknowledgements, trusted
timestamps or power-loss qualification. The listing is not an atomic directory
snapshot; concurrent new files may be absent. Separate warnings can refer to
the same action. Missing warnings, an empty directory or fresh health counters
do not establish complete capture, action success or absence of failures.

The action does not wait for warning custody. Process death before file
synchronization, queue overflow, a blocked filesystem or full/unavailable
storage can still lose observations. Filesystem I/O has no new wall-clock
deadline. Tests cover actual process exit/readback and synthetic write/sync/
publication failures, not physical power loss, native Mac filesystems, network
storage or reboot acceptance. The same OS account can alter these unsigned
files; this is not a malicious-same-user sandbox or tamper-proof archive.
Independent alert delivery, external anchoring, WORM retention, restore/reboot
qualification and complete action-boundary coverage remain separate release
gates. Current Hub health counters still reset on process restart and do not
automatically import this spool.

## WI-AUD-COVERAGE — Source review of governance action coverage

**Review baseline:** `2da34fbc77632e7ea67172d83b492153eeb22832`.
This is a bounded source audit, not installed-system qualification or permission
to change action authority. Warning-spool hardening does not fix the business
mutation gaps below. No operational database, native agent or external action
was exercised for this review.

An AST inventory found **29 direct mutation route definitions in six selected
router files**, not 29 proven governed workflows or a complete platform count.
The primary trace covered Governor (10 definitions), CM (11), agent execution
(1) and the shared-feed approval route (1). Local Governor project creation (1)
and project-file governance (5) were inventoried as separate evidence lanes;
their producer/receiver completeness is not qualified by this review. Other
routers, background jobs, installed binaries and bypass paths remain outside
this denominator. Route availability and deployment configuration were not
independently witnessed.

| Boundary | Source observation | Remaining coverage gate |
|---|---|---|
| Governor register/revoke, policy create/activate, proposals, decisions and deterministic execution | Successful mutations and primary receipt appends share database transactions and project locks in `routes/guardian-governor.ts`. Execution rejects stale leases, payload changes and replay before its bounded adapter. | Primary receipt coverage is not every attempted request. Registry conflicts, missing revocation targets, missing policy versions, invalid input, ownership denials and the pre-handler selected-super-admin denial can return without a primary denial receipt. Decide a privacy-preserving known-actor denial contract; do not broaden anonymous logging or reveal other tenants. |
| Governor execution and recovery | Current adapter claim/result/receipt are transaction-bound. Legacy stale execution recovery preserves `unknown`; it does not retry external effects. | The v1 deterministic transaction is not a network/host-effect lifecycle. Native actions still need durable pre-effect admission, exact scope, terminal/unknown recovery and independent target evidence. A database outage before admission cannot produce a committed database receipt. |
| CM configuration-item and repository deletion | `routes/cm.ts` deletes the row, then calls `audit()`. That helper catches and discards audit insertion failures. These two handlers do not call the shared governance request/completion helpers. | **High-priority coverage gap:** deletion can succeed without a retained primary governance terminal record. Add action-bound, transaction-coupled evidence and failure-injection tests before claiming complete CM coverage. A generic HTTP audit is not that terminal record. |
| CM repository creation at the reviewed baseline | Follow-up tracing found a third best-effort-only path: repository and default-branch inserts had no shared primary governance request/completion calls. The earlier review incorrectly grouped this with the governed paths. | Correct the coverage denominator: three best-effort-only mutations, eight separately appended mutations, eleven CM mutation definitions total. Repository and initial branch also need one transaction with primary evidence. |
| Other eight CM mutation definitions | Shared request/authorization calls precede the mutation; completion/evidence calls follow it. `appendGovernanceAction()` returns `rowId: null` for some append failures, and CM does not check that result. The appender opens its own transaction rather than joining the CM mutation. | **High-priority coverage gap:** missing admission can go unnoticed; a committed mutation can lack terminal evidence or be followed by an error response. Introduce an explicit same-transaction CM protocol/outbox and acknowledged-result handling, preserving existing committed facts. Do not simply add a post-commit exception or global outage gate. |
| CM action identity | `requestCmGovernance()` derives its action/request IDs from the actor, project, action and a redacted/bucketed input. Config-item create excludes the item number/title; update hashes field names/count rather than their new values. | **High-priority coverage gap:** distinct mutations can share an action identity and replay earlier receipts. For example, two distinct item creates with the same type/classification/field-count bucket derive the same input identity. Use an explicit stable per-operation ID plus exact private-input digest; do not rewrite old receipts or export raw configuration. |
| Agent shell execution | `routes/agents.ts` requires a committed execution claim before `runShell()`, refuses a replayed claim, and reports uncommitted terminal receipts rather than successful receipt completion. | Host effects and terminal append are separate. Death or storage failure after dispatch can leave an allowed claim without a terminal outcome. Governor's stale-proposal recovery is not recovery of this separate shell stream. Qualify supervised reconciliation and actual process-group stop/outcome evidence; never automatically repeat a possibly executed command. Terminal timestamps currently use completion time for several lifecycle fields and do not independently witness the real start time. |
| Shared governance approval | `routes/governance-actions.ts` checks pending scope and requires a non-null committed approval row; optional local-authority bindings are checked. | An approval receipt is not an execution receipt. Its presence does not prove that downstream producers check null returns, exact payload identity or native effects. Qualify each consuming action separately. |
| Generic HTTP collection | `middleware/security.ts` records request transport completion/interruption asynchronously, with a 128-request in-flight bound and a separately enabled journal. | HTTP status/transport interruption is not business action success/cancellation. Pre-admission failure, in-flight capacity loss, unverified identities and process death remain explicit omissions. Warning files retain warning observations, not missing business facts or all endpoints. |
| Shared chain/export and operator health | A serialized append chain, a consistent Governor export, signed labels, process counters and unsigned local warning files each serve different purposes. | None establishes an externally anchored head, independent archive/restore, full writer inventory, complete action coverage, target hardware acceptance or readiness to sign. Source checks and inventory hashes remain unsigned qualification evidence. |

**Evidence locations:** `artifacts/api-server/src/routes/guardian-governor.ts`
(guards and registration conflicts at 47–67/124–150; revoke/activation
misses at 158–176/213–231/249–265; decisions at 323–398; execution at 399–489);
`routes/cm.ts` under the same source directory (helpers 62–113, best-effort
audit 198–216, item create/update/delete 285–357, repository delete 774–787);
`routes/agents.ts` (claim 349–390, shell/result 396–484);
`routes/governance-actions.ts` (approval 96–160);
`lib/governance-action.ts` (append/replay/null result 329–363);
`lib/audit-chain.ts` (separate append transaction 81–136).
Line references apply to the pinned baseline and the unchanged audited files,
not to an arbitrary future release.

**Promotion plan:** first qualify CM unique operation identity and transactional
admission/terminal evidence with real database rollback, concurrency and lost-
acknowledgement tests. Separately define known-actor denial coverage and native
effect reconciliation. Extend the route/worker inventory only with explicit
actor, resource, policy, start/terminal, storage-failure and export-verification
evidence for each lane. Keep old evidence immutable. These audit findings are
open; this warning-storage PR does not remediate or silently approve them.

## WI-CM-TX — Transaction-bound CM operations and retry interpretation

**Source implementation; not an installed acceptance receipt.** The follow-up
CM repair uses `cm-transaction/v2` context on the existing `governance-action/v1`
envelope. It addresses the eleven successful CM mutation definitions identified
above, not every API, denied attempt, SQL writer or native effect.

1. Existing authentication and project ownership/admin scope remain required.
   The mutation transaction locks and rechecks the project owner. Resource
   predicates remain project-bound; revision/commit change-request authority is
   rechecked under a shared row lock. No new approver or automatic authority is
   introduced.
2. For requests that must be recognizable after an uncertain reply, the caller
   generates and retains a UUID **before the first attempt**, sends it as
   `Idempotency-Key`, and reuses it only for that same CM operation. The response
   exposes `X-CM-Operation-Id`. The key is an operation label, not a credential.
   Calls without a key receive a fresh server UUID; repeating a headerless
   request is a **new operation** and is not safe lost-reply recovery.
3. The action identity binds actor, project and operation UUID. The v2 input
   digest separately binds the action, route parameters and full canonical
   parsed JSON body, not redacted field names or size buckets. Object-key order
   is canonicalized; this is not an exact raw HTTP-byte digest. Private input
   values are hashed before entering the ledger. The output digest binds the
   returned business value, artifact ID, status and exact item count; JSON date
   serialization precedes canonical hashing. Hashes are not encryption.
4. Successful business writes and all four primary phases—request,
   authorization, execution and evidence—commit in the **same transaction**.
   Repository creation includes its initial branch; commits include branch/repo
   heads; revisions include superseding/current pointers; approvals include
   baseline superseding. Deletions have primary evidence too. A missing insert
   acknowledgement throws rather than silently accepting a null receipt.
   These are database-only operations: no uncommitted external/host effect is
   permitted through this helper.
5. The mutation stays invisible outside its transaction until primary receipt
   insertion succeeds. The shared chain advisory lock is acquired after
   resource reads/writes and held through predecessor read, all primary receipt
   inserts and commit. Request/authorization timestamps describe the decision
   before mutation; the four rows become durable together, not as a separately
   committed pre-effect journal. Existing best-effort append callers keep their
   prior error contract. Old receipt bytes, keys and v1 identities are not
   rewritten or retroactively qualified.
6. A retained operation key with the same actor/project/action/input returns
   `409 cm_operation_already_committed` with its primary receipt reference,
   **without rerunning the mutation**. This is a reconciliation response, not
   another business success body. Key reuse for different input/action returns
   `409 cm_operation_id_conflict`. Incomplete retained operation evidence
   requires review; it never authorizes automatic repetition.
   Recognition depends on retaining the primary v2 request/execution rows.
   Deleting or pruning those rows removes that protection; this is not an
   independent immutable idempotency store. Do not automatically repeat an
   uncertain operation when evidence custody cannot be established.
7. A transaction/commit acknowledgement error returns
   `503 cm_operation_unconfirmed`, operation ID and action ID. It is **not**
   proof of rollback. Retain the original key and reconcile; do not invent a
   new key to force a repeat. Current authorization/validation can still deny a
   retry. Known database constraints retain their existing bounded 4xx handling.
   The primary transaction uses 1 s lock and 5 s per-statement timeouts; these
   are not a complete request deadline or a guarantee for external key services.
8. Existing ordinary CM audit rows and training signals are secondary,
   post-commit observations. A failed training signal is reported separately
   and does not turn a committed primary outcome into a failed action.
   Their delivery is not transaction-coupled or automatically recovered.
9. Qualify source using the disposable PostgreSQL runner. CM tests shadow only
   their own private audit table; they do not delete or tamper with a shared
   signed stream. Test each primary-phase failure, a null insert result,
   multi-row rollback, concurrent keyed requests, dropped HTTP reply,
   commit-acknowledgement ambiguity, exact-input conflicts, scope denial and
   secondary delivery failure. Preserve configured audit-key authority;
   disposable fixture keys are not deployment signing keys.

**Remaining gates:** validation/denial and rolled-back attempts do not gain a
separately retained primary denial/failure receipt from this repair; primary
rows in an aborted transaction roll back too. HTTP observations remain a
different evidence lane. This protocol does not fix arbitrary SQL deletion,
independent retention/anchors/restore, every referenced CM snapshot/tag resource,
shell/native execution recovery, full-platform action coverage or signed
customer-media acceptance. No schema migration, live flag, installed service,
customer package or historical archive is changed by preparing this source PR.
WI-CM-ATTEMPTS below adds a separate attempt lane; it does not turn the v2
committed-operation phases into denial or rollback receipts.

## WI-CM-CLIENT — Per-tab operation-key custody

The maintained QS CM Vault now uses retained operation keys for its **nine**
mutation definitions: CI creation/deletion, revision creation, baseline
creation/approval, repository creation, commits, branches and tags. CI updates
and repository deletion have server endpoints but no current Vault UI mutation
caller; do not describe this as eleven browser flows or platform-wide adoption.
Deploy this client with the source-matched CM v2 API from WI-CM-TX.

1. Use a secure browser context with Web Crypto (HTTPS or supported loopback)
   and writable/readable `sessionStorage`. Missing crypto, denied/quota-full
   storage, a corrupt record or failed write readback blocks the affected
   mutation before its HTTP request. No keyless fallback is permitted.
2. Before dispatch, retain a cryptographic UUID plus canonical parsed-input
   and current server-actor fingerprints under an account-, API-target- and
   method-bound slot. Do not retain form values, response bodies or tokens in
   this operation store. Fingerprints are not encryption or independent custody.
   The verified account namespace is not a local/cloud ownership join.
3. A lost reply, 5xx, malformed/missing acknowledgement or review/conflict
   response keeps that key. Explicitly re-enter the same inputs if the form
   was reloaded, then submit to reconcile. Object key order does not change the
   fingerprint. Form values themselves are **not** restored across reloads.
   There is no automatic mutation retry, expiry, eviction or reset button
   silently discarding an uncertain operation.
   CM mutations do not pause into React Query's offline queue: the guarded
   submission runs immediately, and reconnection does not resume it later.
   Authentication, storage and transport failures remain explicit.
4. A changed input on an unresolved target is blocked before dispatch.
   Duplicate in-flight submits in one loaded document are blocked. This is
   per-tab custody, not cross-tab/process exclusion. Account/session changes
   during dispatch keep the old record without applying its response to the
   new account; a changed server-actor binding for the same account is refused.
   Routine token refresh for the same actor does not rotate the operation key.
5. A matching `X-CM-Operation-Id` plus successful JSON acknowledgement retires
   the key. A matching `409 cm_operation_already_committed`, operation UUID
   and positive receipt reference resolves as **previously committed**, refreshes
   the affected query and resets the form without inventing the missing business
   result or rerunning the mutation. New explicitly submitted operations after
   acknowledged completion get fresh UUIDs, even for equal inputs.
6. A first-attempt structured 400/401/403/404/422 rejection retires its fresh
   key so corrected requests can proceed against the matched API. Such a denial
   during reconciliation never disproves the earlier outcome and keeps the
   retained key. A key-cleanup failure after acknowledgement warns separately;
   it never relabels a known committed action as an uncertain server outcome.
   That warning is the final success notification, not overwritten by a normal
   creation toast. A failed cleanup after a fresh rejection is also reported
   explicitly while the rejected record remains retained for review.

**Limits and remaining gates:** closing/clearing the tab, browser profile loss,
unavailable retained input values, evidence pruning on the server, old/keyless
clients, unqualified older APIs and direct callers remain outside this custody
guarantee. Manually review the operation and primary receipts when reconciliation
cannot establish the outcome; do not clear storage or generate a new key to
force a repeat. These client fingerprints are not receipt authentication,
immutable retention, independently anchored/WORM storage, physical crash
qualification, full action/denial coverage or signed-media acceptance.
No live API/DB/service/custody setting or installed package is changed by this
source-only procedure.

## WI-CM-RECORDS — Five-tab configuration records workflow

**Purpose and boundary:** Qualify the existing Config Items, Baselines,
Software Repos, Records Plan and Audit Trail workflow. These tabs are not an
adopted organizational records-management program. Before release acceptance,
the accountable records authority must separately approve the record classes,
retention periods, custodian, legal-hold controls, disposition authorization,
independent archive and restore procedure. This source change invents none of
those rules and authorizes no destruction or live deployment.

1. Read records with the current verified account token, without cookie-based
   API authority or cached-token fallback. CM reads and mutations allow
   same-origin transport cookies for a protected gateway; cookies do not
   replace the API's required verified bearer and are not sent cross-origin.
   A missing token, changed account/session,
   HTTP error or invalid response shape is an unavailable read, not an empty
   register. Read caches are account/session scoped. A successful mutation
   invalidates all active CM views for that project, including report and audit
   readback; it does not automatically retry an uncertain mutation.
2. Create a uniquely numbered CI, add a released revision, add a later draft,
   and inspect history after reload. The current released pointer remains
   eligible for a baseline while the successor is in review. A later release
   supersedes that pointed-to revision rather than merely the most recent draft.
   Open Recorded revision content to read the stored inline value after reload.
   A displayed content digest is not independent reconstruction or signature
   verification of the revision.
3. Freeze a baseline and approve it using the existing authority controls.
   Submitted CI/revision references must belong to the project, refer to a
   released or formerly released revision, and match its stored digest.
   Item labels come from the database, not caller-supplied snapshot metadata.
   Automatic snapshots reject inconsistent current pointers. Compare CI changes
   separately from EVM bridge metadata. Existing historical snapshots are not
   silently rewritten or retroactively qualified by this source change.
4. Create a repository and commit metadata using its actual default branch.
   An explicitly supplied parent must exist in that same repository; a named
   source branch must exist. Tags require a commit in that repository and, if
   linked, a baseline in that project. A baseline link or protected-branch flag
   is not independent release approval. This is repository metadata management,
   not a replacement for a Git server or a complete content repository.
   Read stored commit trees in repository history. External file references are
   not fetched or independently reconstructed by these read-only views.
5. The API refuses deletion of CIs with revisions or baseline references and
   repositories with commits or tags. Empty-row deletion retains the existing
   transaction-coupled receipt protocol. These are application guards under
   project/parent locks, not a retention schedule or new database constraints:
   direct SQL, project deletion cascades, privileged changes and historic loss
   require separate controls. Do not claim immutable custody.
6. Open Records Plan and download the Markdown report. Both preview and
   download use authenticated requests. The server rechecks ownership inside
   one read-only repeatable-read transaction and scopes child reads in SQL.
   The report includes revisions, baselines, repository branches/tags, all
   selected project commits and retained CM audit records; it no longer
   silently selects only the last 50 commits. It contains metadata, not all
   original record payloads or a restorable content backup.
   Database failures return an unavailable response, never a partial report.
   Timeouts are 1 s for a lock and 5 s per statement, not a total request deadline.
7. Audit Trail displays at most the latest 200 records. Distinguish primary
   transaction receipts, separate attempt receipts and secondary best-effort events; four primary phases
   and a secondary event are multiple records for one operation, not multiple
   operations. The view/report do not verify signatures, independently anchor
   a head or prove completeness. Use the matching offline verification lane
   and independently retained artifacts where required.
8. Preserve the WI-CM-CLIENT operation key on an uncertain result. Unversioned
   deletion, baseline approval and all other maintained mutations continue
   through the same CM v2 transaction and acknowledgment checks. No new startup
   task, schema migration, signing authority, warning-spool activation or
   operational database configuration is introduced here.

**Coverage audit result:** Committed CM mutations retain their existing
transaction-bound primary phases. WI-CM-ATTEMPTS now separately captures
authenticated attempts at these eleven mutation definitions, including known
denials and acknowledged rollback. Attempt records are not successful v2 phases,
transport completion, a warning spool or proof of capture outside this boundary.
Selected Governor denials, shell terminal recovery, cross-store consistency,
independent anchors/WORM/restore, full-platform coverage and actual native
closure/signing acceptance remain separate gates.

**Qualification:** Use the guarded disposable PostgreSQL suite for real HTTP
mutation, retained history, reference rejection, transaction failure, tenant
isolation and concurrent export/writer tests. Browser qualification may use
the actual component/router and disposable database with an explicitly
synthetic identity/training signal; that is not a real Clerk-account test,
live-records acceptance, power-loss test or customer-installation proof.

## WI-CM-ATTEMPTS — Denied and rolled-back CM attempts

This source protocol covers the eleven maintained CM mutation definitions in
`artifacts/api-server/src/routes/cm.ts`. Deployment is separate approval.
There is no new table, startup task, replay loop, service, flag or automatic
schema change. Reads and unrelated routers do not acquire this admission gate.

1. After the existing authentication middleware identifies an actor, the
   matched mutation must first commit a `cm-attempt/v1` **started** record in
   the separate `cm-attempts` hash-chain stream in `qs_audit_logs`. The server
   generates a fresh attempt UUID per HTTP attempt, independently of the
   client's retained business-operation UUID. This admission record is not
   authorization to mutate.
2. Capture stores only a hashed verified actor, canonical action identifier,
   hash of the exact route/input, hash of the requested project reference,
   timestamps and bounded outcome metadata. It stores no request body, raw
   path/query, credentials, IP, user agent, email, messages or record payload.
   Hashes are not encryption or protection from low-entropy guessing.
   Admission records do not claim project ownership. Scope failures stay
   unverified and are excluded from the project owner's CM report/timeline.
3. Admission error or missing returned row blocks this business dispatch with
   503 `cm_attempt_capture_unavailable`, `businessDispatched:false` and the
   attempt UUID. The admission write itself may have committed before a lost
   acknowledgement; never retry that write or invent a terminal outcome.
   No existing successful operation is undone by failure of a later attempt.
4. The existing v2 business transaction, locks, exact-input idempotency and
   four atomic success phases remain authoritative. A separate terminal
   attempt record is written **after** the business transaction resolves:
   `denied` means a known pre-dispatch 4xx; `not_dispatched` means a pre-dispatch
   non-denial error; `rolled_back` requires the transaction callback error to
   return unchanged after the pinned Drizzle implementation acknowledges
   ROLLBACK. It is not inferred from a 4xx/5xx response. A COMMIT error or
   different/unacknowledged rollback error stays `unconfirmed`.
5. `committed` requires the business transaction acknowledgement.
   `prior_commit_observed` identifies exact-input reconciliation against
   previously retained v2 rows, not a newly executed operation or independent
   signature verification. The terminal record links the primary action ID
   when available. No attempt record reopens, retries, compensates or dispatches
   a business action. A later denied request cannot disprove an earlier commit.
   Terminal `httpStatus` is the planned response code, not proof the client
   received it; a start has null `httpStatus`. The common audit-row status
   default is not an observed transport result or business-outcome classifier.
6. Terminal capture failure preserves the original business response and any
   committed primary facts. `X-CM-Attempt-Capture: terminal_unconfirmed` and
   JSON `cmAttemptCapture` disclose the gap; acknowledged terminals include
   their returned receipt ID. This JSON field does not rely on CORS exposing
   custom headers. The CM client does not yet display a dedicated terminal-gap
   toast: inspect the response and retained attempt trail rather than infer
   complete capture from its ordinary successful-operation notification.
7. Both attempt writes use the shared cross-process advisory-lock appender,
   in independent transactions with 1 s lock and 2 s **per-statement** limits.
   These are not total deadlines for pool acquisition, signing or HTTP
   delivery. No automatic retry follows a write error. Configured audit-key
   authority remains unchanged; without a key the persisted integrity envelope
   explicitly says unsigned. This is not independent WORM custody or a new
   signing identity.
8. Authorized terminal records appear as **attempt receipts** in CM Audit
   Trail and Records Plan, separately from primary success receipts and
   secondary best-effort events. The display does not verify signatures.
   Unscoped starts/denials require a separately authorized operator read of
   the underlying stream; a project owner never receives them by guessing
   another actor's attempt UUID.
   The source-only offline **structural inspector** below checks supplied
   attempt projections without server keys. It does not authenticate their
   HMAC/PQC envelopes, primary business receipts or complete stream history.
   The existing v2 business-receipt and Governor evidence formats are unchanged;
   do not interpret those exports as including this separate stream.

For an independently authorized database operator, the following is a bounded
readback template, not permission to connect to or change an operational DB.
Substitute the known UUID returned by that attempt; do not use this as a
tenant-facing API. A timeout is unavailable evidence, not an empty result.

```sql
BEGIN READ ONLY;
SET LOCAL statement_timeout = '2s';
SELECT id, metadata->'cmAttempt' AS attempt,
       metadata->'integrity'->>'keyed' AS keyed
FROM qs_audit_logs
WHERE metadata->'chain'->>'stream' = 'cm-attempts'
  AND metadata->'cmAttempt'->>'attemptId' = '<known-attempt-uuid>'
ORDER BY id LIMIT 10;
ROLLBACK;
```

**Unknown is retained:** process death, an interrupted handler, the second
authentication check, or unavailable terminal storage can leave only a start.
It is not automatically relabeled rollback, failure or cancellation. A start
alone cannot reconstruct the business operation; reconciliation requires
current authority, the retained operation key, exact inputs and primary/record
readback. No recovery worker guesses the missing outcome.
Unauthenticated traffic, JSON parsing/size rejection before this router,
unknown routes, other products, arbitrary SQL and malicious writers remain
outside this lane. There is no deletion/retention-policy, completeness, physical
power-loss, native installation, real-account or signing acceptance claim.

**Qualification:** Run the guarded disposable PostgreSQL suite. Cases exercise
all eleven denials, four business receipt failures, null acknowledgements,
scope/privacy isolation, commit/admission/terminal/rollback acknowledgement
ambiguity, independent attempt-chain verification, and report readback.
Mocked transaction-API acknowledgement loss is not a physical network fault.

### Offline attempt structure inspection (source-only)

This is an operator tool, not a tenant-facing export endpoint. Separately
authorize any database read and custody transfer. Never export audit HMAC
keys, key rings, application credentials or unreviewed records to customers.
No database connection, network request, signing, business replay or input-file
write is performed by `scripts/offline/verify-cm-attempts.mjs`.

An independently authorized operator may create a UTF-8 JSON file from a
**read-only consistent snapshot**, with this shape:

```json
{"schema":"gp.cm-attempt-export.v1","rows":[]}
```

Each row must retain exactly the database's `id`, `eventType` (SQL
`event_type`), `method`, `statusCode` (SQL `status_code`), and full `metadata`.
Select only `metadata->'chain'->>'stream' = 'cm-attempts'`, order by ascending
`id`, and retain both start and terminal rows for the approved attempt scope.
IDs may have gaps because other streams share the table. Do not fabricate,
renumber, normalize timestamps, discard unmatched starts or repair outcomes.
Unverified project references require operator authority; never expose the
unscoped stream as a project-owner download. Use restrictive local file
permissions and the organization's approved retention/access controls.

For example, within an independently approved operator read transaction, a
single known attempt can be projected without loading business payloads:

```sql
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '2s';
SET LOCAL lock_timeout = '1s';
SELECT jsonb_build_object('schema', 'gp.cm-attempt-export.v1',
  'rows', COALESCE(jsonb_agg(to_jsonb(r) ORDER BY r.id), '[]'::jsonb))
FROM (
  SELECT id, event_type AS "eventType", method,
         status_code AS "statusCode", metadata
  FROM qs_audit_logs
  WHERE metadata->'chain'->>'stream' = 'cm-attempts'
    AND metadata->'cmAttempt'->>'attemptId' = '<known-attempt-uuid>'
  ORDER BY id LIMIT 10001
) r;
ROLLBACK;
```

Retain the scalar JSON output (not a SQL console's table headings) as the
approved input file. If the safety cap/timeout is reached, stop and review the
scope; never label that capture complete. Capture SQL is a template, not an
automated exporter or approval to connect to an operational database.

Have the approved custody process retain SHA-256 of the **exact file bytes**
separately before transfer. Computing a fresh hash from an untrusted file does
not establish its provenance or completeness. Invoke the reviewed source tool
with the separately retained checksum (shell variables below are operator
inputs, not supplied credentials):

```sh
node scripts/offline/verify-cm-attempts.mjs "$APPROVED_ATTEMPT_FILE" \
  --expected-sha256 "$RETAINED_FILE_SHA256"
```

The inspector accepts at most 16 MiB and 10,000 rows, refuses final-component
symlinks/non-regular files, and emits only receipt IDs, attempt UUIDs, observed
outcome labels and gaps—not raw metadata or signing keys. It rejects reordered
or duplicate IDs/stages, mismatched paired identity/input/action/project-reference
hashes, malformed stages/timestamps/scope, and inconsistent planned status codes.
It does not recompute hashes without their intentionally omitted private
preimages. Signed/unsigned envelope labels are not cryptographic verification.

- Exit **0**, `STRUCTURALLY_CONSISTENT_UNAUTHENTICATED`: supplied projections
  have consistent paired structure only. This is not a business-success verdict.
- Exit **2**, `INCOMPLETE_OR_UNKNOWN`: no records, missing start/terminal, or
  an `unconfirmed` business outcome. A standalone terminal does not prove its
  omitted admission; a standalone start stays unknown.
- Exit **1**, `INVALID_OR_UNAVAILABLE`: invalid arguments, unreadable/oversized
  input, byte-checksum mismatch or inconsistent structure. Private input and
  filesystem error details are withheld.

All reports explicitly keep `authenticated`, `chainVerified`,
`primaryBusinessReceiptsVerified`, `streamCompletenessVerified`, and
`releaseReady` **false**. A checksum can bind reviewed bytes, not prove truth.
Deleting a whole pair/tail, rewriting both projections, forged integrity labels
or a malicious operator cannot be ruled out by this tool. `committed`,
`rolled_back`, `denied` and `prior_commit_observed` are retained server
observations, not independently witnessed effects, transport delivery or
reconciliation authority. Never use exit 0 to automatically retry/compensate,
approve retention/disposition, close a capture gap, or sign a release.

**Qualification:** `node --test scripts/offline/test-cm-attempts.mjs` exercises
synthetic adversarial structure/file/CLI cases; the guarded CM PostgreSQL suite
also feeds real HTTP-produced committed/rolled-back/denied projections to a
fresh process with an empty environment. Neither test is an independent
production custody or signed-release acceptance result.

## WI-AUD-VERIFY — Required hybrid policy and historical receipt bytes

The server audit verifier checks algorithm/tag agreement before authentication.
Local SHA-256 retains its bare 64-hex tag, SHA-384 its `1:` prefix and SHA-512
its `2:` prefix. Existing KMS SHA-384 receipts retain their bare 96-hex tag,
admitted only for an `aws-kms:` identity and `HMAC-SHA384` label. The KMS
authority accepts exactly 48 returned MAC bytes. This is format compatibility,
not proof that a live HSM call or validated deployment has been qualified.

When `AUDIT_REQUIRE_PQC=1` is already selected, `verifyAuditRecord().valid`
requires both classical authentication and the ML-DSA-65 overlay. Its explicit
`policy` result records `pqcRequired`, `classicalValid` and `satisfied`.
Missing, malformed, invalid or wrong-key overlays cannot pass required policy,
even with a valid HMAC; a valid PQC signature cannot rescue a failed HMAC.
Chain verification propagates that failure; empty evidence cannot satisfy
required policy. Without this required setting, the existing classical verdict
and independently reported optional PQC result retain their prior meanings.

This source change does not enable the setting, provision or rotate keys,
re-sign records or rewrite historical envelopes. Before an independently
approved required-policy cutover, retain an inventory of unsigned/legacy
evidence and the intended historical verification policy. A legacy receipt
without PQC remains unchanged but fails required hybrid policy; never add a
new signature to pretend it had that signature when originally captured.
Old clients that only display the classical verdict must not call that
required hybrid acceptance.

**Qualification:** the synthetic key tests exercise removed/corrupt/wrong-key/
wrong-algorithm overlays, classical failure and chain propagation. A mocked SDK
tests actual KMS receipt serialization, byte preservation, content tampering,
tag relabeling and malformed responses without a network call. No live KMS,
production key, customer record or native/signing acceptance is implied.
Historical KMS key routing, adoption/custody of the verification policy below,
independently trusted export keys, approved export custody, external anchors
and archive/restore acceptance remain separate gaps. The structural CM
inspector above remains unauthenticated.

## WI-AUD-KEYS — Verification-only historical key registry

**Source capability, not a production activation instruction.** The optional
`AUDIT_VERIFY_KEY_REGISTRY` and `AUDIT_VERIFY_KEY_REGISTRY_SHA256` settings
select an externally approved verification policy. Neither is set by this
source change. Acquire real receipt preimages and trust configuration only on
the separately approved local verification host; do not upload them here.
Keep keys, producer services, installed state and historical envelopes unchanged.

The registry is compact `JSON.stringify` output with schema
`gp.audit-verify-key-registry.v1` and a `keys` array. Its separately retained
SHA-256 pins the exact UTF-8 bytes, not a reconstructed object. Maximum size:
65,536 bytes and 128 entries. Both settings must be present together.
Duplicate JSON fields, duplicate key IDs, unknown fields, malformed bounds or
fingerprints, bad checksum and unsupported authorities reject the registry.
A checksum does not prove approval: someone able to replace both policy and
its expected checksum can replace trust. Policy distribution, custody and
anti-rollback acceptance need their own authority; no runtime approval service
or automatic policy refresh is introduced.

Each entry requires `keyId`, `authority`, `algorithms`, `status`, `validFrom`
and `validUntil`. Status is exactly `active`, `retired` or `revoked`; bounds
are exact UTC ISO timestamps with milliseconds, inclusive and ordered.
Operators must supply adopted bounds, not invent dates to make old evidence pass.
Supported authorities in this first registry version are:

- `local`: allowed HMAC algorithms explicitly selected from SHA-256/384/512.
  Secret material stays in existing current/retired protected configuration;
  the registry rejects a `key` field. HMAC verification still requires a
  symmetric secret capable of forging MACs, so this is not an independently
  distributable public verifier or non-repudiation proof.
- `pqc`: ML-DSA-65 only, with the complete public key and full SHA-256
  `fingerprint`. The stored legacy `mldsa65:` ID must equal the first 24 hex
  characters of that fingerprint. Duplicate or colliding shortened IDs
  reject; no prefix search or guess is permitted. Historical verification
  needs no retired PQC private key.

Signing continues to use only the current signing configuration, never the
registry or retired ring. Historical `active`/`retired` entries may verify
within their preserved claimed issuance window even after ordinary expiry.
Revoked entries are never trusted, including when a historical receipt claims
an earlier date. A bound `signedAt` is not an independently witnessed timestamp or proof
of when compromise began. No original signature, date or identity is rewritten.

When selected, record verification exposes `trust.classicalValid` separately
from `trust.classical`, optional `trust.pqc`, `trust.satisfied` and the policy
checksum. `trust.satisfied` describes key-policy predicates, not valid MACs.
The existing required-PQC `policy.satisfied` describes the hybrid cryptographic
predicate, not complete key-trust acceptance.
Final `valid` requires classical authentication and classical trust, plus
both PQC authentication and PQC trust when required hybrid policy is selected.
Optional PQC may remain untrusted without overturning valid classical evidence;
its separate negative result must not be presented as PQC acceptance.
The existing stricter hosted-evidence checker rejects an untrusted present
overlay even when optional, just as it already rejects a present invalid
signature. Its scripted-SQL regressions are not PostgreSQL durability evidence.
Missing/invalid configured registries fail closed, as does an empty chain.
Missing registry entries never fall back to today's PQC public key.

The legacy HMAC ring now rejects malformed entries and duplicate IDs rather
than silently choosing the last value. A conflicting current/retired ID makes
verification unavailable; staging the identical outgoing pair remains allowed.
Malformed selected rings also make normal local verification unavailable,
without changing signing configuration. Review those conditions before any
deployment; sanitized diagnostics do not echo key material.

This registry deliberately does **not** route KMS identities. With it selected,
KMS receipts fail unavailable before any SDK verification call. With it absent,
the existing KMS behavior remains unchanged. Immutable historical KMS routing
is a separate source change and must never guess a key from a shortened ID.

**Qualification:** synthetic old/new keys exercise rotation, verification
without retired PQC secrets, unchanged receipt bytes, revocation, issuance
bounds, unknown/colliding identities, malformed policy and separate
cryptographic/trust verdicts. Mocked SDK tests confirm no KMS call for this
registry. These tests do not qualify live keys, trust adoption, custody,
tenant/source ownership, chain completeness, external anchors, archive/restore,
physical runtime or signed-release acceptance.

## Appendix — Critical-stack first-install checklist

{{FIRST_INSTALL_CRITICAL_STACK}}

## Appendix — Governance customer-alpha gates

{{GOVERNANCE_CUSTOMER_ALPHA}}

No physical acceptance, release signing, source promotion or hosted publication is
implied by issuing this manual. Installation and service configurations may or may
not require updates / revision as operational data arrives.
