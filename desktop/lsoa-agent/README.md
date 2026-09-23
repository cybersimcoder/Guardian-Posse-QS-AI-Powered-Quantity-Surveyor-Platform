# Guardian Posse LSOA desktop agent

This package is the native application that the public `install.sh` bootstrap
prepares for. It is separate from the Kojie Field Toolkit.

## Local development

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