# Native SpiderClaw service package

`servicectl.sh` is the platform-neutral lifecycle entrypoint for **install,
start, stop, restart, status, logs, and uninstall**. It dispatches to systemd
on Linux and launchd on macOS. Windows operators use
`windows/SpiderClawService.ps1` from an elevated PowerShell.

Supported targets are Linux x64/arm64, macOS arm64, and Windows x64. The
existing `scripts/spiderclaw-pi/` ARM64 deployment remains independent and is
not replaced by this package.

State locations are deterministic: Linux uses `/etc/spiderclaw`,
`/var/lib/spiderclaw`, and `/var/log/spiderclaw`; macOS uses
`/Library/Application Support/SpiderClaw` and `/Library/Logs/SpiderClaw`;
Windows uses `%ProgramData%\SpiderClaw`. `SPIDERCLAW_SERVICE_ROOT` provides a
safe alternate root for package validation and tests.

`status` always emits live probe evidence. A READY result requires successful
local API `/health`, Ollama `/api/version`, and configured-model listing probes;
installing or launching a service alone is never reported as ready.

Build reproducible target archives with:

```bash
SOURCE_DATE_EPOCH=0 SPIDERCLAW_RUNTIME_DIR=artifacts/api-server/dist \
  bash scripts/spiderclaw-service/build-package.sh
```

Each archive has an adjacent SHA-256 file and JSON manifest. The builder only
assembles host files; it does not pretend to cross-compile a runtime.