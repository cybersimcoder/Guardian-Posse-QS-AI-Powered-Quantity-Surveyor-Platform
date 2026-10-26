# Full native Mac Hub — KojieHub-linked applications and existing Pis

**Already installed and commissioned?** Use
[Daily Operator SOP — Cold Start, Checks and Fault Recovery](DAILY_OPERATOR_SOP.md).
Daily operation does not rerun installation or dependency preparation.

For an installed Hub's scoped stop and data-preserving removal of startup
integration, see `scripts/offline/HUB-STOP-UNINSTALL.md`. New media includes
`stop.sh` / `uninstall.sh` and Mac Finder launchers; preview first. These tools
do not delete databases, keys, evidence, models, program folders or shared services.

## Delivery boundary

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
   Use an independently approved immutable source commit, recorded in the
   change record. Do not substitute the latest branch name for approval.
   A safe candidate location is `$HOME/GuardianPosse/source-candidates/mac-hub`,
   expanded to an absolute path before use. Never clone into an occupied root:

   ```sh
   GP_SOURCE_ROOT="$HOME/GuardianPosse/source-candidates/mac-hub"
   /bin/mkdir -p "$HOME/GuardianPosse/source-candidates"
   /usr/bin/git clone https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform.git "$GP_SOURCE_ROOT"
   cd "$GP_SOURCE_ROOT"
   /usr/bin/git rev-parse HEAD
   ```

   Compare the reported commit with the independently approved change record
   before proceeding. If Git is absent, macOS may request Apple Command Line
   Tools approval. A complete approved source archive is an alternative; one
   downloaded shell script is not.
4. **Select connected or disconnected preparation.** For an ordinary online
   installation, go to step 5: it provisions missing prerequisites automatically.
   To install disconnected, run this on the **same target Mac** while connected:

   ```sh
   /bin/bash scripts/offline/prepare-mac-hub-offline.sh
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
   /bin/bash scripts/offline/install.sh --full-hub
   ```

   For the prepared, disconnected target:

   ```sh
   /bin/bash scripts/offline/install.sh --full-hub --strict-offline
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
   `node scripts/offline/check-full-hub-links.mjs`, then perform role-appropriate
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
| `bash scripts/offline/install.sh` | Generic setup; on macOS uses the same prerequisite bootstrap, but is not the full-Mac selector. |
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
