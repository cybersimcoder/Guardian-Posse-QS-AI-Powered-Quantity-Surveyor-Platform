# Guardian Posse — native installation engineering reference

**Operator starting point:** `docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md`
is the single manual for ordered installation, RTOS harness qualification,
daily SOPs and targeted work instructions. This file is supporting engineering
reference, not a second operator installation sequence.

For a commissioned white-label installation's daily cold start, system checks,
bounded recovery and handover, use
`docs/offline-edition/DAILY_OPERATOR_SOP.md`. The distributed toolkit includes
the same procedure as [DAILY-OPERATOR-SOP.md](DAILY-OPERATOR-SOP.md).
Installation, migration and daily operation are separate procedures.

## Production installation order and stop conditions

1. Qualify the reviewed source with
   `bash scripts/offline/production-repository/test-core.sh`. These are software
   checks, including disposable-database and early Pi observation tests; they
   neither install on equipment nor restore missing enrollment.
2. Build the candidate with `pnpm run build:sovereign-release`. Retain the exact
   delivery inventory. A changed Pi agent **or installer** requires an API
   rebuild because enrollment downloads contain staged copies of those files.
3. Independently verify the release signatures and the intended target/architecture.
   Unsigned bytes are not production-authorized merely because hashes match.
4. Follow the numbered native preflight, database backup, installation/schema,
   startup, Pi receipt and outage/reboot acceptance sequence in
   `docs/offline-edition/FULL_HUB_INSTALL.md`. Preserve the working installation,
   keys, records, services and LAN configuration. Missing enrollment needs
   custody recovery, not automatic re-enrollment.
5. Record each failure and recovery outcome. A full local network-evidence store
   requires approved, verified archival before explicit reclamation; see the
   guide. Check local observation and fresh Hub acceptance separately.

Stop at the first failed prerequisite rather than continuing into activation.
Passing these source/build checks does not satisfy signature, restore, native
supervision, actual network-transition or physical-device acceptance gates.

## Stop, restart and data-preserving uninstall

Updated installed roots include `scripts/offline/stop.sh`,
`scripts/offline/uninstall.sh` and matching Mac `.command` launchers. Preview
first; apply requires explicit no-active-work confirmation, and uninstall
requires a second confirmation. See [HUB-STOP-UNINSTALL.md](HUB-STOP-UNINSTALL.md).
The toolkit's self-contained `hub-lifecycle.mjs` requires the explicit actual
`--root` when used outside the installation. Never copy only a shell launcher.
The controller verifies owned runtime identities, unloads owned Mac login jobs,
checks termination and preserves data/shared services/Pis/networking. Uninstall
removes owned startup integration, not the retained program/data folder.
An older native installation needs reviewed delivery; source changes are not
hardware acceptance or an automatic update.

## Browser entry points and navigation checks

### Canonical Mac source and installation order

Use `cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform`,
protected `master`, not the separate production repository's `main`.
Follow `docs/offline-edition/FULL_HUB_INSTALL.md`: review checks and approve the
exact commit → download into a new unoccupied Home folder → choose fresh Mac
or approved existing-Hub migration → install → start → verify all products/Pis.
Existing Hub migration requires tested backup/isolated restore, approved downtime
and a scoped stop; preserve nginx, database custody, Nucleus keys and Pi roles.
Use the normal `install.sh` entry with `--production-baseline` and
`--expected-source-commit`; migration also requires the documented
`--migrate-from` and operator restore attestation. These are mutating steps.
The installer attempts native service startup. Use `start.sh` only for an
approved manual profile with the automatic service not loaded. A source pin,
checksum or successful installation does not prove native acceptance or a
complete rollback; schema/data recovery needs its tested plan.

Kojie Hub's primary installation scope is **MacBook Pro with the retained
Nucleus decoder**, with **Mac mini / Mac Studio-style** customer hardware using
the same maintained Mac path. Windows and Linux remain explicit platform-specific
installation choices, not claims of equivalent Mac full-platform qualification.
Keep Hub choices, existing Pi 1/Pi 2 scripts, product downloads and online/offline
SOPs together; keep operational diagnostics separate from the starting path.

The numbered Mac operator SOP and configuration-management record are maintained
in `docs/offline-edition/FULL_HUB_INSTALL.md` and delivered by the Full Hub
installation page's guide download. The online installer now provisions missing
Homebrew, Apple build tools and a scoped Node/pnpm pair; PostgreSQL/Ollama remain
scripted native dependencies. Compatible tools and global links are preserved.
For a same-Mac disconnected install, run
`bash scripts/offline/prepare-mac-hub-offline.sh` while connected, then
`bash scripts/offline/install.sh --full-hub --strict-offline`.
Cold disconnected targets without approved prerequisites remain BLOCKED.
Preparation, installation, read-only verification and production acceptance are
distinct checklist stages; retain actual versions, source pins and review evidence.

In the hosted Grid, **Tools → Install & Setup** links to the root-mounted
Guardian QS pages:

- **Full Hub Install & Verify:** `/full-hub-install` (public installation guidance).
- **Desktop Agent Setup:** `/sovereign-desktop-agent` (existing account/session
  requirements still apply).

The featured Full Hub link uses the same installation page. `/kojie-hub` and
`/lsoa` are not frontend setup routes. Do not confuse the valid `/api/kojie-hub`
backend namespace with a browser page, or prepend the Grid artifact path to
these QS destinations. Cross-app entries must use ordinary navigation anchors.
On a native installation with separate frontend listeners, use the actual QS
frontend origin and port; the agent's Hub API address is a separate setting.

Run the shared navigation regression before source promotion:

```sh
pnpm --filter @workspace/guardianposse-grid exec vitest run src/components/__tests__/Header.navigation.contract.test.ts
```

It checks installation links against the real QS route declarations. A page
loading, an available link, or a passing source check does not establish native
installation, enrollment, release signing, or hardware acceptance.

This is the operator/agent entry point for the Mac Hub, existing Sovereign Pi 1,
existing pentesting Pi 2, and their combined observation profile.
The machine-readable authority for profile names, stages and acceptance gates is
`config/hub-installation-contract.json`. It is configuration, not a signed release.

## Selected operating model — not activation evidence

**Current scope clarification:** qualify an offline data-center setup consisting
of the Mac Hub and Pi 1, with optional Pi 2. **Path C is selected:** bounded Pi 1
intake, owner-scoped approval, **Pi 1 encoding → measured transport → Mac Hub
decoding**, receiver acknowledgement and **VeriGate verification of both ends**
with retained terminal evidence. Preserve the existing Hub codec services.
Start from an
approved known corpus or approved capture; a corpus run needs no switch mirror.
Hub/Pi 1 inline processing refers to this isolated approved stream, not
production forwarding. The production-gateway/bridge interpretation is superseded.
See [Data-center PCM paths](DATA-CENTER-PCM-PATHS.md) for the current wiring,
measurement boundaries and acceptance sequence, including the implemented
opt-in Pi 1 capture/NC2 transport, Hub acknowledgement,
and independent VeriGate retained-metadata check. Software tests do not install
these adapters or satisfy physical data-path acceptance.

Use `--profile data-center-testbed` on the Mac Hub with the approved Pi 1 public
node binding and authorized session handoff. Pi 2 is not required by that profile.
Supplying its public node ID adds its read-only presence check; it never starts
a scan. Missing applicable source/codec/transport evidence remains NOT_RUN.

- **Pi 2:** prepare and verify assessment capability at boot; begin a baseline
  scan only after the consultation's engagement is approved. Do not automatically
  scan on boot or replay a completed scan after restart. Targets, techniques,
  exclusions, time window, rate limits and stop conditions remain campaign-bound.
  The installation checker itself remains read-only.
- **Nucleus:** retain the working encoder/decoder on the existing Hub. Pi 1's
  connection must be qualified against pinned runtime and approved codebook
  identities, endpoint authentication, exact-byte roundtrip and retained results.
  Matching labels, health or cable connectivity do not establish attachment.
  Existing codebook approval authority and credentials remain unchanged.
- **Network:** use an isolated Hub/Pi 1 path for admitted tests. A switch mirror
  is an optional captured-input source, not a prerequisite for a known corpus.
  Production forwarding stays on its current
  route. The dedicated receive and management/test interfaces have not been
  assigned. No router, DHCP, VLAN, firewall, bridge, Wi-Fi default route or
  existing fleet/enclave link is changed here.

Before routing changes, the reviewed design must identify the upstream router,
gateway hardware and two-sided interface/VLAN arrangement, downstream networks,
management/out-of-band access, configuration backup, physical bypass/restore
procedure, failure behavior and acceptance tests. Do not introduce an automatic
fail-open bypass or an availability-breaking fail-closed policy without approval.

Inline policy enforcement and compression are separate capabilities. Traffic
that does not traverse the gateway is outside its enforcement boundary.
Mirrored copies provide observation only. Ordinary encrypted sessions cannot
be assumed compressible or payload-inspectable; no TLS interception is authorized.
Compression needs a compatible receiver and exact matching decoding context.
Keeping both existing codecs on the Hub does not itself reduce bytes across an
external link: that requires a qualified decoding peer on the far side.
Report participating streams, uncompressed policy-admitted traffic, unsupported
paths and measured wire costs separately; never claim all traffic is compressed.

The declared operating model is carried in reports for agent coordination.
It is not a command, approval record or trusted assertion of live readiness.

### Pi 1 gateway inventory

On the native ARM64 Pi 1, the existing `verify --profile pi1` command now also
collects bounded `ip` JSON observations of links, IPv4 addresses and main-table
routes, plus limited sysfs Ethernet/carrier classification. It emits no MAC
addresses, SSIDs, credentials, neighbor tables or captured traffic.
No sudo, network probes, forwarding, bridges or firewall changes are requested.
Missing tooling, unsupported output and non-native hosts remain explicit.

Two observed wired adapter candidates are not proof of cabling, stable power,
driver reliability, VLAN behavior, bypass or recovery. A normal two-port design
needs two qualified Ethernet interfaces; an intentional single-port VLAN-trunk
design requires a compatible managed switch and separate approval.
Existing fleet, management and enclave links must not be repurposed implicitly.

This is inventory code, not an enabled gateway or installation of scanning
services. Physical Pi 1 observations and the reviewed topology/recovery
procedure are still required before any live network changes.

### Selected Path C and reported hardware

Pi 1 has built-in Ethernet plus another Ethernet adapter according to the
operator. This is not a verified interface assignment. Preserve management,
fleet and enclave connectivity. The rejected transparent production bridge is
not the selected design; do not add bridging, forwarding, NAT or addressing
changes to enable a Path C corpus test.

The source choice, approved byte/time limits, source binding, current policy
authority and supported execution adapters must be established before a job.
An NC2 codec-only test is not a retained owner-bound Path C terminal receipt.
Selection of the workflow cannot manufacture those missing proofs.

## Rules before starting

- Keep one established runtime directory. New downloads are candidates, not
  permission to abandon the existing database, keys or installation.
- Install once or perform an approved update; normal startup uses the existing
  `scripts/offline/start.sh`. Never rerun an installer to diagnose a running Hub.
- Use an absolute selected root and its saved API port. The working directory
  beside a listener is not proof of which code it loaded. Unknown runtime binding
  is a stop condition for repair/cutover.
- Offline identity is explicitly local. Do not copy cloud Clerk keys or rotate
  session/signing keys. Missing or stale local-mode code needs a reviewed native
  update, not a global authentication exemption.
- Run each profile on its native host. Do not execute native installers from the
  cloud workspace. Verify exact release bytes and independent signatures first.
  For Mac artifacts, check applicable signing/notarization and Apple Silicon.

## 1. Preflight and verification: one read-only command

From an established complete checkout, replace `/absolute/checkout` with its
actual path:

```bash
node scripts/offline/hub-workflow.mjs verify --root /absolute/checkout --profile mac-hub --json
```

No API port is guessed. If the installation is unconfigured, supply the
operator-selected API URL with `--api-url`; it must agree with an existing saved
PORT. UI ports and Ollama's loopback model endpoint are not the Hub API.
The checks consume literal configuration without executing `.env` contents.
Duplicate, interpolated or ambiguous reserved settings are refused.

The runner checks the native platform, maintained entry points, selected-root
configuration, local identity, unique owned API listener/cwd on macOS, API and
account availability, LSOA storage, loopback model inventory and codec health.
It never sends a model prompt or compression job, changes authentication,
downloads models, creates accounts, trains, enrolls, scans or repairs.

`check`, `verify`, and `status` perform fresh observations. They do not reuse a
previous green report. HTTP 401/403 means authorization is required; HTTP 500
remains a server/gateway blocker. A missing old-build route is not a passed check.
No raw response bodies, environment, process arguments or log lines are emitted.

## 2. Stage a fresh installation or update

Review release signatures and native qualification requirements before changes.
Do not place unsigned JSON beside the runner to manufacture acceptance.

```bash
node scripts/offline/hub-workflow.mjs plan --action install --root /absolute/fresh-checkout --profile mac-hub --api-url http://127.0.0.1:18080/api --confirm-fresh-host --json
```

18080 is an example, not a default or an instruction to move an occupied port.
Fresh means no existing `.env.offline` or `.nucleus` state in the selected root,
and an operator has confirmed this is not a competing installation.

An update uses a distinct, non-nested, fresh candidate. Never update a live
distribution in place while it may lazy-load old chunks. The existing native
installer's migration procedure requires an independently verified exact source
pin and an externally retained PostgreSQL backup restored successfully in
isolation. `--recovery-approved` records the operator's acceptance; it does not
test or certify the backup.

```bash
node scripts/offline/hub-workflow.mjs plan --action update --root /absolute/fresh-candidate --profile mac-hub --migrate-from /absolute/existing-hub --expected-commit REVIEWED_FULL_SOURCE_PIN --recovery-approved --api-url http://127.0.0.1:18080/api --json
```

The source pin above is a value the operator must obtain from the verified
release; it is not an executable example. Unknown source, dirty/unaccepted
candidate state, missing recovery, occupied listener, wrong host or an existing
destination must stop the procedure. The native installer retains its stronger
source/migration checks. Never kill a listener, alter nginx, or let this runner
invent a new supervisor to get past a blocker.

## 3. Explicit native delegation and startup

A plan displays the fixed maintained script, exact non-secret arguments,
observed-state/source-entry hashes, blockers and an `approvalHash`.
Read it. Eligible does not mean production qualified. If approved, use `run`
with the identical plan options plus `--approve-plan` and that exact hash.
Do not approve a blocked plan or a plan from another checkout.
Plan approval is not a release signature, host identity, backup proof or
permission to bypass the native installer's prompts.

The controller revalidates the plan under an operator-global private lock,
delegates to the existing native script, preserves its exit status, and never
adds implicit sudo. Script output remains in the operator's Terminal and may
contain local paths: do not paste an unreviewed transcript into chat.
A Mac delegation binds the displayed literal ports/profile configuration and
clears caller-only overrides of those reserved keys. Startup requires a saved
API port; an explicit URL cannot silently substitute for missing saved startup
configuration.
A failure after native execution begins is not automatically rolled back.
An existing live API prevents another startup; use `verify` instead.

For normal startup, plan action `start` in the established root. Delegation runs
the existing foreground supervisor; keep its Terminal open. Native startup
already performs component checks. Run verification in another Terminal after
activation. Use the same installation root, not today's newest download.

The maintained `start.sh` also invokes the consolidated read-only verifier once
after startup and retains a private, uniquely named report under
`.nucleus/qualification/`. A blocked or unavailable qualification report leaves
the services running for diagnosis; it is never promoted to production readiness.
This hook applies to updated source/media, not an older installed checkout.

`repair` only produces a blocked diagnostic plan. It does not silently rewrite
authentication, change ports, restart the API or rotate keys. Review the actual
loaded entrypoint and the preserved recovery path first.

## 4. Existing Pi roles: same contract, separate custody

Run `--profile pi1` or `--profile pi2` on that ARM64 Linux host for source/tool
preflight. Install plans delegate respectively to the maintained SovereignPi
standalone launcher with role `pi1`, or the pentesting-Pi installer.
No implicit sudo is used; explicit privileged execution and owned reviewed
source are required where the native installer requires them.
The wrapper does not invent service names or start an unbound Pi supervisor.
Retain the role's existing native startup procedure and independent credentials.

From the Mac Hub:

```bash
node scripts/offline/hub-workflow.mjs verify --root /absolute/checkout --profile hub-and-pis --pi1-node-id APPROVED_PI1_PUBLIC_ID --pi2-node-id APPROVED_PI2_PUBLIC_ID --json
```

Use two distinct public IDs approved for the existing roles. An authorized
session can be supplied using `--session-file` pointing to an existing,
owner-private file from an approved local authorization handoff. Never put
tokens in arguments, paste them into chat or substitute a shared server key.
Without authorization, the protected checks remain blocked.

The runner reads only the local Hub's authenticated signed-fleet endpoint.
It requires owner-scoped records, active-key-backed accepted receipts,
fresh signed issue/receive/verify timestamps and distinct bindings.
A cached Pi acknowledgment, shared-bearer heartbeat, LAN address, cloud receipt
or role label is not a substitute. This proves only the scoped observed
presence, not LAN adjacency, physical placement, every action, or readiness.
No SSH, subnet discovery, new enrollment, remote execution, standalone
SpiderClaw-Pi assignment or active penetration testing occurs.

## 5. Activation evidence and the production gate

The initial consolidated runner intentionally cannot promote user-supplied JSON,
health booleans, source tests or a plan approval into production acceptance.
It reports every unsupported/unperformed gate. Required verification includes:

1. Independent release authenticity and applicable native signing/notarization.
2. Approved actor/node identity, current bounded authority and applicable policy.
3. A supported approved action, execution steps, tool result and terminal outcome.
4. Retained receipt/chain verification after reload, including denial/tamper tests.
5. An approved Nucleus exact-byte encode/decode roundtrip and codebook binding.
6. Actual integrated SpiderClaw activation under native supervision.
7. Applicable Pi role-local adapters and versioned compliance-intelligence mapping.
8. Controlled restart, reboot, unhealthy behavior and accepted recovery on equipment.

Use the maintained `collect-mac-hub-qualification.mjs`,
`collect-mac-hub-live-preflight.mjs`, existing installation-readiness receipt
verifier, and role-specific acceptance procedures for their qualified scopes.
These are not replaced by generic JSON import. Until trusted adapters for those
acceptance steps have been qualified and connected to this runner, their gates
remain NOT_RUN and overall production readiness remains NOT_READY.
GP_RTOS hosted/simulator results are never native RTOS enforcement acceptance.
Compliance mapping remains a reviewed mapping, not certification.

## Reports and recovery

- `0`: scoped operational checks passed or an eligible plan was produced;
  **not production acceptance**.
- `2`: required observations/gates blocked, failed or not run.
- `1`: invalid configuration, refused delegation or an unavailable prerequisite.
- `run` preserves the delegated native script's exit status; zero is setup/start
  success only. Run verify and complete physical acceptance separately.

Stdout is structured JSON. `--report /private/directory/new-report.json`
explicitly writes one new mode-0600 report in an existing owner-private directory;
existing reports are never overwritten. Keep reports private and dated.
Default verification makes no filesystem changes.

If a phase fails: preserve the current installation; retain the phase and fixed
error code; inspect the actual serving root/entrypoint; fix only the named issue;
re-run checks. Recreate a plan after any state/source change.
Never call a timeout, missing terminal receipt, restart request, or absent probe
successful. Never fall back from a failed required component to a generic green API.

## Lessons that must stay automated

Tests cover literal/saved-port parity, old configuration conflicts, missing local
identity, denied LSOA/fleet reads, stalled response bodies, symlinked CLI launch,
two distinct Pi bindings, stale/unscoped receipts, plan/source/config drift,
refused wrong-host mutation, occupied listeners, safe reports and exact
standalone-delivery behavior. Add every confirmed field defect to this matrix
before declaring the corresponding release/profile qualified.
