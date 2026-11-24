# Guardian Posse LSOA desktop agent

## Optional local MCP qualification helper

Run `node desktop/lsoa-agent/scripts/mcp-local-test-server.mjs` in a separate
terminal. The helper binds only to `http://127.0.0.1:18765/mcp`, advertises
`read_test_status`, and accepts exactly `{"label":"jacob-test"}`. The expected
text is `SYNTHETIC TEST ONLY: Jacob MCP read succeeded.`. No credentials are
needed. It does not read files, execute commands, or make outbound requests.
Browser origins and non-loopback Host headers are rejected, but other local
processes can call this credentialless helper. It is not a production server
or a general MCP implementation.

Configure that exact endpoint, tool, and argument object in Jacob. Approve
catalog discovery, then separately approve one read. Save the native receipt
IDs and disconnect. The server console distinguishes catalog requests from
tool execution. Control-C stops it; occupied ports fail without stopping
another process. This qualifies only the synthetic exchange, not another
server under development. Running curl is not a substitute for Jacob's
approval and receipt flow.

This package is the native application that the public `install.sh` bootstrap
prepares for. It is separate from the Kojie Field Toolkit.

## Local Spreadsheet Workspace

The native GUI accepts **.xlsx and .csv** through the OS file picker. Select a
workbook, inspect its addressed preview, and select a sheet. Freeform questions
use only the configured loopback Ollama model and a bounded cell extract; answers
must cite actual supplied cells and remain human-reviewed interpretations.
There is no cloud-model fallback. Sum, missing-value and duplicate checks run
locally without a model: enter a column letter (for example `B`). Row 1 is treated
as the header. Duplicate matching is exact and case-sensitive. Totals reject
non-numeric values and use compensated binary floating-point arithmetic, not
an inferred currency precision.

Workbooks are read-only and held in session memory. No formulas or macros are
executed, and deterministic checks reject formula cells with potentially stale
cached values. Export independently verified values to CSV when necessary.
Bounds are 8 MiB per source file, 10 sheets, 5,000 rows / 100 columns per sheet,
20,000 populated cells, and 1 MiB of extracted text. Unsupported/oversized input
fails explicitly; it is not silently truncated. Excel parsing runs in a bounded
worker with actual ZIP-expansion validation.

**Start watching file** authorizes selected-file hash monitoring every 30 seconds,
not automated remediation or business-rule certification. Missing/changed files
block questions; reselect the file to approve a fresh snapshot. Every question
rechecks source bytes before and after inference even when watch is off. Pause
or skill revocation stops monitoring. Clear removes the visible workspace and
aborts its pending model question.

Workbook actions use the native governed ledger with hashes only; no raw workbook
retention or relay is introduced. Uploads and answers do **not** train a model or
approve a training corpus. The separately approved LoRA workflow is unchanged.
Build with `pnpm --filter @workspace/lsoa-agent run build`. Existing installed
applications need an updated native build; this source change does not update
already-installed Macs or publish a signed/notarized release.

The spreadsheet worker is bundled with its JavaScript dependencies and shipped
outside `app.asar`. Both QA and production payload checks verify the exact worker
bytes against the source build. See
`docs/offline-edition/LSOA_SPREADSHEET_MAC_RELEASE.md` for the on-Mac test and
production acceptance checklist.

## Local development

### Unsigned Mac QA archive integrity

Do not repair an archive checksum by simply recording the digest of an old ZIP.
Rebuild the app first, then verify its packaged `dist` and regulation files
against the current source build. This QA-only repacker preserves framework
symlinks, checks ARM64 app identity, and verifies every ZIP entry before
recording the archive checksum:

```bash
pnpm --filter @workspace/lsoa-agent run build
CSC_IDENTITY_AUTO_DISCOVERY=false pnpm --filter @workspace/lsoa-agent exec \
  electron-builder --mac --dir --arm64 --publish never \
  -c.directories.output=/tmp/lsoa-qa-rebuild
python3 desktop/lsoa-agent/scripts/repack-macos-qa.py \
  --app "/tmp/lsoa-qa-rebuild/mac-arm64/Guardian Posse LSOA.app" --record
python3 desktop/lsoa-agent/test/repack-macos-qa.test.py
```

Run those commands from the workspace root. The Python QA tooling requires
Python 3.11 or newer. Recording a checksum does **not** sign, notarize, qualify,
or publish the app. The tagged native-release acceptance gates remain required.
After the final API, Nucleus SDK and governance-web builds, regenerate and check
the complete shared-runtime inventory with `pnpm sovereign:integrity` and
`node scripts/generate-sovereign-package-integrity.mjs --check`.

```bash
pnpm --filter @workspace/lsoa-agent run build
pnpm --filter @workspace/lsoa-agent run dev
```

The application reads the bootstrap configuration at `~/.lsoa/config.env`,
connects to Ollama at `127.0.0.1:11434` by default, and expects the
`llama3.2` model unless `LSOA_MODEL` is changed.

Local chat uses a bounded, versioned excerpt pack for regulation and approved
platform-governance references. The pack provides cited context at inference
time; it does not train Ollama or import future documents automatically.
For the source approval, drift checks, and separately governed LoRA process,
see `docs/offline-edition/LSOA_GOVERNANCE_CORPUS.md` at the workspace root.

## Optional Guardian Hub connection

On an already installed Mac, open LSOA, enter the correct Hub API URL under
Hub Connection, and choose Connect. After that explicit opt-in, the native
agent re-registers its session at launch and every 60 seconds while running.
It marks a connection unavailable when a refresh fails or is more than
90 seconds old, and retries without cloud-model fallback. Disconnect disables
reconnection. A successful session registration means the Hub endpoint
responded; it does **not** independently attest the Mac's device identity or
prove the GUI is currently open.

To run only the current native LSOA during development from the workspace
root, use `pnpm --filter @workspace/lsoa-agent run dev`. Do not use a recursive
workspace-wide `dev` command to start unrelated SDKs or services. The current
workspace package for GP's own encoder is `lib/nucleus-sdk`; a local checkout
still launching a legacy third-party codec process is not this current source tree.

For a new bootstrap install, the installer can preconfigure this *opt-in*
for the subsequent signed native app:

```sh
GP_HUB=https://your-authorized-hub.example/api GP_HUB_AUTO_CONNECT=1 bash install.sh
```

The Hub URL must be an explicit operator choice. Without the opt-in flag,
the agent stays local-only. The public bootstrap does not include or launch
the native app; installing the native app and seeing a fresh Hub registration
are separate acceptance checks. Existing `~/.lsoa/config.env` is preserved
by the installer, so enable Hub sync inside the agent for an existing install.

## Build the Apple Silicon package

```bash
pnpm --filter @workspace/lsoa-agent run dist:mac
```

The output is written to `release/`:

- `GuardianPosse-LSOA-0.1.0-mac-arm64.dmg`
- `GuardianPosse-LSOA-0.1.0-mac-arm64.zip`

The first build is unsigned/not notarized unless Apple Developer credentials
are configured in CI. Generate the release manifest with:

```bash
shasum -a 256 release/*.{dmg,zip} > release/MAC-SHA256SUMS.txt
```

## Clean Apple Silicon smoke test

On a clean Apple Silicon Mac, download the ZIP, `MAC-SHA256SUMS.txt`, and
`smoke-macos-release.sh` from the draft release. The script intentionally
fails for an unsigned or non-notarized bundle, so a build that produces an
unidentified-developer warning cannot be accepted as a release:

```bash
bash ~/Downloads/smoke-macos-release.sh \
  ~/Downloads/GuardianPosse-LSOA-0.1.0-mac-arm64.zip
```

Run `shasum -a 256 -c MAC-SHA256SUMS.txt` in the same Downloads directory
first. The check then validates that the app is arm64, has the expected bundle
identifier, passes `codesign`, passes Gatekeeper's `spctl` assessment, has a
valid notarization ticket, and launches. It does not request, read, or display
Guardian Hub, Replit, Apple, or admin credentials.

## Scope boundary

The first release supports local Ollama chat, local hash-linked evidence, and
an explicit optional Guardian Hub session/sync. It does not execute terminal
commands, access Replit projects, or contain production credentials.

## Cyber Overwatch native integration

The native panel reads the shared `@workspace/cyber-overwatch` catalog and
offers only its fixed `host.processes`, `host.listeners`, and
`host.security-posture` read-only executors. Unsupported platforms, permission
denials, partial command failures, timeouts, and stale observations remain
unknown or unavailable; firewall/disk signals are not a security conclusion.
Catalog entries for stopping a process or isolating a host are knowledge only:
the shared package provides no defense executor, and LSOA adds no containment
action or privileged adapter.

**Scan local host now** is an explicit local action. The separate 30-second
passive watch is off by default, starts only after an explicit click, runs
bounded non-overlapping samples in the native process, and is stopped on app
shutdown. The opt-in is not persisted, so a restart leaves monitoring off.
Its first successful process/listener sample pins an in-memory baseline for
this local process/platform; later changes are observations, not attack
classifications, approvals, or permissions. Disabling the watch or disconnecting
Guardian Hub clears that baseline. Raw observation summaries are not sent to
Guardian Hub, appended to signed chat receipts, or injected into local chat.
Process/listener inventories with over 160 rows or discarded invalid rows are
marked partial and never establish or contribute to deltas for that check.
Manual renderer results expire after 65 seconds; stale responses from earlier
scans or Hub/watch transitions are discarded.

The native build stages the canonical dependency-free `index.cjs` as
`dist/cyber-overwatch.cjs`, records its SHA-256 metadata, and resolves that
bundled copy at runtime rather than relying on a workspace `node_modules`
symlink.

**Refresh configured Hub catalog** is another explicit action and requires the
existing Guardian Hub opt-in. It requests only
`/spiderclaw/native/overwatch/catalog` below the configured Hub API base, with an
8-second timeout, no redirects, and a 256 KiB response limit. LSOA validates
the bounded catalog schema and compares the shared canonical SHA-256 checksum.
Parity is an integrity comparison, not a signature or proof of peer identity,
freshness, authority, policy, coordination, or host acceptance. No catalog
refresh runs automatically.

Response readiness remains `NOT_READY`: missing signed identity, authority,
fresh C2 evidence, and unsupported containment are not promoted by Hub
reachability or catalog parity. Listener comparison has no configured LSOA
service endpoints and does not imply host safety. This panel is a narrow
read-only observation feature, not a combined or comprehensive security
picture; failed and stale checks never show a healthy/secure verdict.

## Local MLX adapter training (Mac arm64 only)

The **Train an adapter on this Mac** section runs the fixed, bundled offline
model-preparation worker. It is not a terminal or a general command runner.
It requires a separately enrolled Ed25519 target signing key, a Guardian Hub
offline LoRA preparation in `READY_TO_EXECUTE` state, an exact verified local
base-model asset, `train.jsonl` and `valid.jsonl`, human-approved corpus
metadata, passing pre-training evaluation metadata, and the exact hashes in
the plan. The draft governance Q&A worksheet is **not** an approved corpus.
Node, Python and MLX-LM must already be installed on the Mac; the app does
not install runtimes or fetch model assets.

In Guardian Hub, create the preparation with the correct model, corpus,
metadata hashes and enrolled target; complete preflight, then click
**Download Mac training plan**. Keep that JSON private because it includes
a signed plan ticket. In the native app, select the plan, base model, corpus
folder, approval/evaluation metadata files, and enrolled private key. Start
training and keep the app open. The job stays on the Mac and can be stopped
from the app; the output is a local **candidate** adapter and receipt under
`~/.lsoa/training/`. The candidate adapter is copied into the selected
corpus folder's `adapters/` directory by the bounded worker.

The app must first connect to your explicitly configured HTTPS Guardian Hub
to authenticate the HMAC plan ticket against the server's live
`READY_TO_EXECUTE` record. This check occurs **before** the offline training
run; an air-gapped Mac cannot currently start the job. The ticket is piped
to the local worker, not put on a process command line. Guardian Hub must
independently verify the signed receipt via **Verify and import receipt**
before it is eligible for any later review. A passing *pre-training*
evaluation is not a post-training evaluation. The local chat model is
unchanged until the separate post-training review, exact Ollama import
digest check, rollback test and operator approval have been completed.
An actual MLX run and signed/notarized app release require an Apple Silicon
Mac and cannot be certified by this Linux workspace.
### Approved test connectors

Jacob’s **Approved test connectors** panel is native-only. It does not inherit
permission from model advice, Hub relay credentials, or web dry-run receipts.
Destinations and request drafts are held in memory for this window session,
not written to config files. The Governor keeps a keyed local receipt with
hashes and limited outcome metadata; it does not retain the webhook URL or
the remote response. Disconnect clears local configuration, invalidates
pending approval, and attempts to abort in-flight requests. It cannot undo
external requests already sent.

- **Zapier:** Use your own isolated [Webhooks by Zapier Catch Hook](https://zapier.com/apps/webhook/integrations)
  test Zap with no production actions. Paste the URL only into Jacob’s masked
  field, then review it in the local approval dialog. **Dry run** generates a
  test-only JSON event with a unique event ID and sends nothing. **Review and
  send** requires a fresh approval and consumes the draft, even on denial or
  failure. HTTP status and bounded response text are displayed. A success
  status confirms only acceptance at the HTTP endpoint. Confirm a downstream
  run separately in Zapier run history using the event ID. On a timeout or
  connection loss, delivery is unknown; check history before making a new draft.
- **MCP:** Configure a server you control or independently trust, one reviewed
  read-only tool, and exact flat, non-sensitive arguments. Jacob supports
  credentialless [Streamable HTTP](https://modelcontextprotocol.io/specification/2025-03-26/basic/transports)
  version `2025-03-26` with JSON responses over HTTPS or numeric loopback HTTP.
  OAuth, SSE, stdio, paginated catalogs and legacy Hub JSON-RPC are not
  supported. The approved catalog check verifies the named tool’s advertised
  read-only hint and records the entry’s fingerprint but does not call it.
  A separately approved read checks the fingerprint again before sending the
  exact call. Hints are not a security guarantee; verify the server and tool
  independently. Responses are displayed as text and never fed to a model or
  used to authorize another action.

**Qualification:** `pnpm --filter @workspace/lsoa-agent run build` followed by
`pnpm --filter @workspace/lsoa-agent exec node --test test/connectors.test.mjs`
checks the Governor and real loopback HTTP exchanges with a Zap fixture and
an MCP fixture. This is not a live Zapier or native release qualification.
For live acceptance, use an approved desktop build, a user-owned isolated Zap
and independently reviewed test MCP server. Record the build, local action
IDs, redacted HTTP result, matching test-only Zap run history and expected MCP
result. Disconnect both and verify that the old requests cannot send. Do not
share hook URLs, credentials, or raw customer output.

The [bounded qualification record](governance/connector-qualification.md)
records the operator-run Catch Hook HTTP acceptance, successful synthetic MCP
catalog/read and disconnect report. It distinguishes supplied receipts from
operator reports and does not promote either to independently verified
downstream completion or native release acceptance.
