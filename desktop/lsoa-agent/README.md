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

## Scope boundary

The first release supports local Ollama chat, local hash-linked evidence, and
an explicit optional Guardian Hub session/sync. It does not execute terminal
commands, access Replit projects, or contain production credentials.