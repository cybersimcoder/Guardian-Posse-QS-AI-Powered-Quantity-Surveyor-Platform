# Guardian Posse LSOA desktop agent

This package is the native application that the public `install.sh` bootstrap
prepares for. It is separate from the Kojie Field Toolkit.

## Local Spreadsheet Workspace

### Attach files directly to Jacob chat

The chat composer's **Attach file** button opens the native OS picker. Select
TXT, MD, CSV, TSV, JSON or LOG saved as UTF-8, or an XLSX workbook. Each selected
file is read once into a session-memory snapshot. The composer shows its filename,
source byte count and abbreviated SHA-256, with a **Remove** button. Ask a question
and send; the selected snapshots are included in the same governed local-chat
input, with the existing loopback-model and exact-model checks. Files stay selected
for follow-up questions until removed, the window reloads or Jacob closes.
Reattach a file to read changes made since selection.

Limits: four files, 8 MiB per source, 48 KiB total extracted text, 8 KiB question,
and 64 KiB encoded model input. Nothing is silently truncated. XLSX uses the same
bounded worker described below, including populated cells, addresses, formulas
and their stored values; formulas are **not** recalculated and stored values may
be stale. Chat answers are interpretations, not verified calculations. PDF,
Word, images, legacy XLS and macro-enabled workbooks are not supported by this
attachment reader; export an approved excerpt to UTF-8 text or CSV instead.

Selection does not send a prompt or activate watching/training. On Send, the
existing native chat approval binds the exact composed input. Hash-only consent
does not retain raw file contents in the ledger; choosing encrypted retention
also retains that composed input under the existing time-limited replay policy.
Original files are never copied into app storage or modified. Cloud receipt
relay remains metadata-only. This change requires a new reviewed native build;
it does not update an installed Windows app or approve a customer release.

For a fresh, isolated unsigned Windows attachment QA candidate and the required
native evidence matrix, see
[`LSOA_WINDOWS_ATTACHMENT_QA.md`](../../docs/offline-edition/LSOA_WINDOWS_ATTACHMENT_QA.md).
`pnpm run prepare:windows:attachment-qa` uses the maintained Windows build without
overwriting release media. Independent review and actual Windows execution remain
required; generated evidence starts **NOT_RUN**, never accepted from source tests.

After approval of the exact candidate, the separate
[`Windows evidence collector`](../../docs/offline-edition/LSOA_WINDOWS_ATTACHMENT_COLLECTOR.md)
checks its ZIP, full extracted file inventory and fixtures without launching,
installing or rebuilding it. It can retain prior same-package observations and
optionally read loopback model metadata; neither capability promotes native
acceptance results automatically.

### Dedicated spreadsheet tools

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
and connects to Ollama at `127.0.0.1:11434` by default. `LSOA_MODEL` is an
initial catalog hint, not permission to use whichever bytes a tag points to.

### Bring Your Own Model and Local Machine Governor

1. Start a trusted **local** Ollama runtime with cloud features disabled
   (`OLLAMA_NO_CLOUD=1` for versions that support it). Install a local model
   using Ollama; Jacob does not pull models. In Jacob, refresh, choose an installed
   tag, and compare the shown SHA-256 with the expected Ollama manifest digest.
   The mnemonic sentence is only a recognition cue. Jacob checks the catalog
   and local manifest; this is not an independent measurement of model bytes
   or attestation of the process serving the loopback port.
2. Choose **Review and approve model**. The native dialog binds one decision to
   the exact HTTP loopback origin, tag and digest. After consent, Jacob checks
   the identity again. A separately configured signed-model approval takes
   precedence and cannot be overridden using the picker.
3. Send a question and separately approve `local.chat`. Inference uses only
   the verified loopback scope, without redirects or cloud fallback. Jacob
   checks identity again before sending and before showing the answer; a
   mismatch discards the answer, but cannot undo a request already sent to
   Ollama. A missing model must be installed or replaced by an explicitly
   approved local selection. An unavailable runtime must be started or
   repaired. A changed origin/digest requires review and a fresh approval.
4. In **Local Machine Governor** select **Verify selection receipt**. The
   outcome and SHA-256 chain authenticator are checked locally; verification
   never runs inference or applies the selection again. Quit and reopen Jacob
   to check that the exact fingerprint and receipt still verify.

**Common connector approval and evidence contract.** Native main owns the
adapter, resolves and hashes the exact scope, binds policy version and revision,
identifies the actor as the installation operator, asks for explicit native
consent, and records a keyed admission before effect. The scope must be
unchanged and consent unexpired (two minutes from challenge creation); pause,
revocation or a competing selection must not be bypassed by a delayed dialog.
The fixed, low-risk `model.select-local` adapter commits by appending the
authenticated completed event itself. There is no separate config write or
approval token exposed to the renderer. Denial, expiry, revocation, and
verification/replay do not replace the previous selection. Revoking the
selection skill blocks *changes* to selection; revoke `local.chat` or pause
the governor to stop native chat admission. Record only necessary metadata
and hashes. A completed event binds the exact scope, policy, operator role,
outcome, time and runtime fingerprint. The key is protected by the OS;
unavailable protected storage or invalid ledger integrity blocks the action.
This local keyed chain is not a public signature, device attestation, or
proof of an identified person. After an interrupted write, inspect the
ledger before requesting a new attempt; no action is retried automatically.
Advisory answers, SpiderClaw evidence and web planning receipts never grant
authority. Future connector adapters must implement and independently verify
their own effect/replay boundary; this selection commit does not qualify
Zapier, MCP, Microsoft 365, or any external mutation.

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

**Optional local MCP qualification helper:** Run
`node desktop/lsoa-agent/scripts/mcp-local-test-server.mjs` in a separate terminal.
This dependency-free test server binds only to `http://127.0.0.1:18765/mcp`,
advertises `read_test_status`, and accepts exactly `{"label":"jacob-test"}`.
It returns `SYNTHETIC TEST ONLY: Jacob MCP read succeeded.` without reading
files, executing commands, or making outbound requests. Browser origins and
non-loopback Host headers are rejected. Other local processes can access it;
it is credentialless, contains no real operational data, and is not a
production MCP server. It implements only the JSON subset used by this test.
Its console distinguishes catalog reads from tool calls; neither grants
authority. Control-C stops it. Port conflicts fail without stopping another
process. A local helper run qualifies only this synthetic exchange, not an
independently developed MCP server. In Jacob, configure its exact endpoint,
tool, and arguments, approve discovery, separately approve one read, record
the native receipts, and disconnect. Do not use curl as a substitute for
Jacob's approval and receipt flow.

**Acceptance scope.** The native integration fixture loads compiled main and
preload with the actual renderer, uses a controlled loopback HTTP server and a
temporary keyed ledger, and reloads main and the renderer against the same
ledger. Native dialogs and OS-protected storage are substituted in the fixture.
Run `pnpm --filter @workspace/lsoa-agent run build` then
`pnpm --filter @workspace/lsoa-agent exec node --test test/model-governor.integration.test.mjs test/skill-governance.test.mjs`.
Fixture success is not a release, keychain or real Ollama acceptance result.

**Physical acceptance (Apple Silicon macOS; not run in this Linux workspace).**
Use a disposable test OS account and a separately approved, signed and notarized
app on the target. Record build checksum/version, Mac architecture and OS,
Ollama version and expected digest. In the real GUI, deny, then approve an
installed model and verify both receipts. Let a second dialog expire (at least
120 seconds) and confirm the old selection remains. Revoke `model.select-local`,
attempt to change the selection, and confirm no change; re-enable explicitly.
Approve a local question, inspect the advisory answer and model-bound receipt,
then stop Ollama and confirm inference is blocked. With disposable Ollama
assets, independently test a missing tag and a changed digest under the same
tag. Quit and relaunch, verify the completed and denied receipts again with the
OS keychain, and confirm there was no retry or implicit selection. Capture only
sanitized evidence, not keys, prompts or private paths. Record untested or
failed cases as such. Windows and Linux builds require their own acceptance.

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