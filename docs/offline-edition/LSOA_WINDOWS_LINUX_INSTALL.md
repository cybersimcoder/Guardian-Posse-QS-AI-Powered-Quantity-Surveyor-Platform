# Guardian Posse LSOA — Windows and Linux desktop work instruction

Start at the [Operations Manual](GUARDIAN_POSSE_OPERATIONS_MANUAL.md). This
procedure is for the **standalone Jacob/LSOA desktop client**, not the full
Mac Hub topology. SpiderClaw service activation, shared Linux/Windows
runtime operation, and privileged actions are separate scopes; see the
[Sovereign Package support matrix](../offline-deployment/SOVEREIGN-PACKAGE.md).
The [offline governance review ZIP](../lsoa/offline-correction-review-setup.md)
is a different, source-only tool; do not substitute it for release media.

## 1. Identify the target and verify the media

| Target | Exact v0.1.0 archive under `desktop/lsoa-agent/release/` | Prerequisites |
| --- | --- | --- |
| Windows x86_64 | `GuardianPosse-LSOA-0.1.0-win-x64.zip` | Intended Windows user profile, Windows PowerShell 5.1 or later, WMI processor inventory, and Windows Script Host shortcut support. Windows ARM64 and 32-bit hosts are not supported. |
| Linux x86_64 | `GuardianPosse-LSOA-0.1.0-linux-x64.tar.gz` | Bash, Node.js, GNU coreutils/tar, `readelf` (binutils), Linux desktop runtime dependencies for Electron, and a graphical session for the later launch check. |
| Linux aarch64 | `GuardianPosse-LSOA-0.1.0-linux-arm64.tar.gz` | Same Linux prerequisites on a native aarch64 host. Do not substitute the x86_64 archive. |

Use the exact archive and matching [release manifest](../../artifacts/api-server/src/data/sovereign-package-manifest.json)
from the independently approved release source. A checksum verifies bytes
against that manifest; it is not an independent publisher signature. Treat
missing approval, signing evidence required by site policy, or unavailable
dependencies as stop conditions. Do not disable OS policy or switch to a
network installer to get around a failure. Allow room for both the expanded
media in the temporary directory and the staged app in the user profile.

## 2. Install and verify as the intended user

Run from the reviewed repository root. No launcher, model, or background
service is started by these commands. No elevation is required for the
default per-user paths.

**Windows (PowerShell):**

```powershell
& .\scripts\offline\install-lsoa-windows.ps1
& .\scripts\offline\install-lsoa-windows.ps1 -VerifyInstall
```

The installer checks the ZIP digest, PE architecture and `resources\app.asar`,
then verifies the Start Menu and Desktop shortcuts. The default app directory
is `%LOCALAPPDATA%\GuardianPosse\LSOA\0.1.0`.

**Linux (terminal):**

```sh
uname -m
bash scripts/offline/install-lsoa-linux.sh install
bash scripts/offline/install-lsoa-linux.sh --verify-install
```

The installer checks the archive digest, ELF architecture and
`resources/app.asar`. It verifies the launcher under `~/.local/bin` and
the desktop menu entry under `${XDG_DATA_HOME:-$HOME/.local/share}/applications`.
The default app directory is
`${XDG_DATA_HOME:-$HOME/.local/share}/guardian-posse/lsoa/0.1.0`.
Paths with spaces are supported; launcher paths with control characters,
quotes, backslashes, percent signs, dollar signs or backticks are refused.

## 3. Recover safely on a stop

- **Missing or mismatched archive:** obtain the exact approved release media again.
  Do not edit the manifest to make a mismatched package pass.
- **Occupied app or shortcut:** compare paths and preserve the existing profile.
  An identical installed launcher and app payload can be verified again.
  A mismatch is not overwritten. Use a separate approved version directory
  or migration plan; do not delete the old tree as a troubleshooting step.
- **Interrupted staging or lock:** verify no installer process is running and
  inspect the staging lock and target paths with the custodian. Retain prior
  profile state and receipts; remove only an independently confirmed abandoned
  staging directory after approval. No automatic rollback is claimed after a
  power loss.
- **Missing Linux GUI dependency or Windows shortcut policy block:** record
  the exact error; use the approved platform channels to resolve prerequisites.
  A desktop verification result is not proof that an interactive session runs.

## 4. Record acceptance separately

Record target OS/architecture, approved manifest identity and archive SHA-256,
installer exit and output, app and shortcut locations, and whether a prior
app was preserved. Then, on the intended target, witness GUI startup and
launch after a reboot, loopback model reachability and correct model identity,
an advisory answer with linked receipts, and denied unauthorized use. If the
scope includes SpiderClaw, witness its separately approved service and evidence
path as well. Do not record secrets, customer content, or raw local paths
outside the authorized evidence scope. Package layout checks and installer
verification do not establish those runtime results.
