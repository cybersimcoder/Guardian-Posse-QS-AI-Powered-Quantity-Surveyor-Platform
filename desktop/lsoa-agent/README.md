# Guardian Posse LSOA desktop agent

This package is the native application that the public `install.sh` bootstrap
prepares for. It is separate from the Kojie Field Toolkit.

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