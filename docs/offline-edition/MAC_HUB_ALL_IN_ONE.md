# Mac Hub all-in-one operating profile

## Scope

The Mac Hub is the primary workstation and demo source. Nucleus, local Ollama,
the local PostgreSQL store, governance journals and integrated SpiderClaw remain
on the Hub. Pis and Mac mini peers are optional capacity, not prerequisites for
the local core. A missing optional peer is still a gap for a mission specifically
assigned to that peer.

This is a source implementation, not a signed production release or proof of
physical acceptance. Reviewed GitHub delivery and live Mac acceptance are not
yet completed.

## Install through the existing path

After exact-source review, preservation of the working installation and explicit
cutover approval, use the existing installer on the physical Apple Silicon Mac:

```bash
/bin/bash scripts/offline/install-mac-hub.sh \
  --all-in-one --expected-source-commit "$PIN"
```

`PIN` must be the independently approved full Git commit containing these files.
Do not assume the current GitHub default branch contains untransferred changes.
Follow `MAC_HUB_PRODUCTION_BASELINE_PROCESS.md` for source/migration/recovery.

The profile:

- Enforces the clean source pin before host setup.
- Preserves the selected Node/pnpm toolchain, credentials and separate Pi roles.
- Uses the existing Hub LaunchAgent, bounded log wrapper and NOT_READY
  supervision. It creates no competing Hub or SpiderClaw daemon.
- Wraps the Hub command with native `/usr/bin/caffeinate -is`: prevents idle
  system sleep and requests system-sleep prevention while on AC power.
- Records `GP_HUB_PROFILE=all-in-one` and defaults a missing
  `GP_HUB_INTELLIGENCE_MODE` to `opportunistic`; an existing `offline` selection
  is preserved.
- Runs fixed read-only native security tools and requires their observed
  baseline in the installation receipt. Failed, missing or ambiguous checks
  remain NOT_READY. It never enables security settings automatically.

The profile is retained on subsequent installs. An exact reviewed source pin
is required again. Use the dedicated service-policy tools, not an installer
re-run, to review startup-policy changes.

### Always-on limits and remaining boot acceptance

Keep the Mac on reliable wall power. Caffeinate does not turn off screen locks,
weaken FileVault, enable automatic login or change global power preferences.
It cannot prevent manual/lid sleep, thermal protection, shutdown or power loss.

The existing LaunchAgent starts **after user sign-in**, not before FileVault
unlock. Unattended reboot recovery is therefore not yet proven. Do not promise
that plugging the Mac into the wall always starts the complete governed stack
without operator action. A reviewed boot/Keychain/FileVault recovery design,
actual reboot testing and power-loss testing remain release gates.

## Built-in cybersecurity tools on the Hub

Run a non-mutating observation at any time:

```bash
node scripts/offline/collect-mac-hub-security.mjs
```

Use the Node executable selected by the working Hub. Optional
`--service-uid` selects the installed Hub's service account for LaunchAgent
inspection; it is not impersonation or a cloud authorization grant.
Optional `--output NEW_FILE` creates a private, non-overwriting report.

The collector measures:

| Native tool | Observation |
| --- | --- |
| `fdesetup status` | FileVault on/off/unknown |
| `socketfilterfw --getglobalstate` | Application firewall enabled/disabled/unknown |
| `socketfilterfw --getstealthmode` | Stealth mode enabled/disabled/unknown |
| `csrutil status` | SIP enabled/disabled/unknown |
| `spctl --status` | Gatekeeper enabled/disabled/unknown |
| `pmset -g batt` | AC versus battery power |
| `launchctl print`, `ps`, `pmset -g assertions` | Sleep assertions owned by the running Hub process tree |

The persistent Nucleus operator view also shows the configured all-in-one
profile, optional-Pi policy and intelligence mode when supplied by the Hub API.
It explicitly labels power as requiring native verification rather than
turning a configuration flag into a measured assertion.

An unrelated caffeinate process or aggregate power flag cannot satisfy the
Hub-owned assertion check. Unsupported hosts execute no native tools.
Raw inventories, usernames, command output and process lists are not retained
in the report. Exit 20 means failed/unknown checks; it is not success.

These are real local cybersecurity configuration observations, not vulnerability
scanning or proof of effective containment. They operate without Internet and
do not require a Pi. More active tools can be added only through qualified
native adapters with fixed operations, exact target scope, explicit approval,
bounded execution, verified outcomes and recovery. A remote catalogue entry
does not install a tool or grant permission to use it.

## Online V3 intelligence connection

Use the existing **server-side** GP intelligence/relay path over HTTPS to
`gpcybersecurity.com`. Do not expose provider keys to the browser, open inbound
Internet administration or treat a GP bearer token as device authority.

The all-in-one operating modes are:

- **opportunistic**: existing approved relay calls can run when online. Bounded
  timeout/authentication/protocol failures remain explicit; they do not stop
  local governance, local tools or local inference.
- **offline**: GP reads and the existing SpiderClaw GP/OT intelligence pipelines
  refuse remote requests before sending them. The background GP relay also
  suspends registration, heartbeat, provision and evidence upload, retaining
  the existing credentials and reporting evidence as local-only.
  Local Ollama remains allowed.
- Unknown modes fail closed for these intelligence pipelines.

This is not a claim of a system-wide zero-egress firewall: unrelated products
have their own controlled connections. Do not relabel this setting as enclave
network enforcement.

Preserve the deployed legacy HMAC request contract until the receiver qualifies
its replacement. The signed `gp-readonly-v2` security extensions are additive;
they are not an invented V3 wire protocol. Those extensions require the
receiver's exact key/tenant/relay grant and authenticated response binding.
The all-in-one profile rejects signed intelligence older than ten minutes or
more than one minute in the future. Legacy data does not gain signed-response
assurance merely because its request was signed.

V3 workflow enrichment is **advisory only**. It cannot create actor authority,
register an unknown node, approve a mission or dispatch a corrective action.
The all-in-one background relay advertises intelligence reporting only and
declines legacy remote command execution without sending an execution
acknowledgement. An inbound command cannot substitute for local approval.
When offline, no new GP intelligence is available; use local models and retained
local evidence and label any older intelligence by its source/time. This change
does not introduce a cross-tenant cache or pretend an unavailable feed is current.

The live receiver contract/authentication still requires qualification. No
connection has been declared working solely from configured keys, a public
health response or source tests.

## Offline evidence and return online

Keep local immutable journals, queued receipts and execution outcomes intact.
Temporary network loss must not replace signed facts or manufacture success.
Do not call HTTP 2xx sender acceptance a durable GP receipt. End-to-end delivery
requires a receipt-bound acknowledgement reconciled against a retained,
owner-scoped receiver record and an exact retry.

The existing pipeline's reported guarantee now explicitly distinguishes sender
HTTP acceptance from receiver custody. Automatic delivery, effective enforcement,
revocable hardware authority and receiver acknowledgement are still separate
acceptance obligations.

## Before production or mission start

Use `MAC_HUB_EQUIPMENT_FIRST_QUALIFICATION.md` for the repeatable, read-only
own-equipment report and the separate source-reconciliation process.

Require actual native target evidence: signed delivered release, exact bytes,
local Nucleus restoration measurements, fresh role-bound identities, local
governance/auth without WAN, restart/reboot/recovery, power assertions on AC,
an approved cybersecurity action and independently verified effect, and GP
acknowledgement when an online mission requires it. Optional Pis cannot block a
Hub-only mission, but cannot be silently omitted from a Pi-assigned mission.

Existing exact-target human approval remains mandatory for every corrective
change. No scan, remediation, network change or mission is started by this
profile or its observation tools.