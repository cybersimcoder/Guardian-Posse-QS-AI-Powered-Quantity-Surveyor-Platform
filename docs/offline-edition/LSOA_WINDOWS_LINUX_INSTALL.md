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

## 5. Local QuickStart and data-preserving removal

Newly built packages carry this release's assembled Operations Manual as
`resources/operator/QuickStart.html`. Open **Help → QuickStart and safe uninstall**.
It is a local file, not a website or a cloud sign-in. Older pinned archives may
not contain it; use the separately approved same-release manual until replacement
media is qualified. Do not edit the release manifest merely to accept new bytes.

**Before removal:** obtain downtime approval, finish/cancel active work, close
Jacob and retain a verified recovery point. Identify the actual app and user-data
paths from the site card. Closing Jacob does not stop its separately installed
model, Hub or SpiderClaw. No standalone ZIP/tar OS uninstaller is implied.

1. Run the installation verification command in section 2. If it fails, stop and
   inspect; do not delete an unknown app, link or profile to clear an error.
2. **Windows:** inspect both `Guardian Posse LSOA.lnk` entries through Properties
   and require the exact verified executable under the approved installation root.
   Remove only those two shortcuts through Explorer. If retiring the executable,
   remove only the verified versioned app directory after backup/retention review,
   never its parent `GuardianPosse` directory or the Jacob user-data directory.
3. **Linux:** inspect the verified `guardian-posse-lsoa` launcher and
   `guardian-posse-lsoa.desktop` entry from section 2. Remove only those exact
   user-owned entries. If retiring the executable, remove only its independently
   verified versioned app directory, not the parent data-home or other products.
4. **Mac:** use the separate Apple Silicon installer verification and approved
   Finder procedure for the exact `Guardian Posse LSOA.app`. Removing the native
   application is not permission to delete Jacob's local state or stop the Mac Hub.
5. Confirm the removed entry no longer launches, retained data is unchanged, and
   shared Ollama/PostgreSQL, other applications and Pi identities remain intact.
   Record anything incomplete; do not call partial removal secure erasure.

The optional Hub operator entrypoint remover does **not** own Jacob's native
shortcuts. Standalone SpiderClaw has its own native service lifecycle. Keep all
state, evidence, models, accounts, keys and enrollment unless a separately
approved retirement plan explicitly authorizes deletion.

## 6. Windows Azure Artifact Signing release preparation

The Windows job in `.github/workflows/release-lsoa-agent.yml` builds both the
NSIS `GuardianPosse-LSOA-0.1.0-win-x64-setup.exe` and the ZIP. The existing
electron-builder Azure signing integration signs during packaging, before
the ZIP and installer embed the application. Signing a setup executable
after packaging alone is not sufficient.

Identity validation, credential configuration and signing approval are
separate prerequisites. Do not create or replace credentials, enable signing,
incur signing charges, or distribute packages without operator approval.
This workflow change does not perform those operations.

After identity validation and approval, configure these GitHub repository settings:

| Kind | Name | Purpose |
| --- | --- | --- |
| Secret | `AZURE_TENANT_ID` | Signing application's tenant |
| Secret | `AZURE_CLIENT_ID` | Signing application's client ID |
| Secret | `AZURE_CLIENT_SECRET` | Signing application's credential |
| Variable | `AZURE_SIGNING_ENDPOINT` | Regional Artifact Signing endpoint |
| Variable | `AZURE_SIGNING_ACCOUNT` | Artifact Signing account name |
| Variable | `AZURE_SIGNING_PROFILE` | Approved Public Trust certificate profile |
| Variable | `AZURE_SIGNING_PUBLISHER` | Exact certificate publisher common name |
| Variable | `AZURE_SIGNING_ENABLED` | Set to `true` only after approval |

The signing application needs the certificate profile signer role scoped to
the approved profile. Supply credentials through repository Secrets, never
chat, committed files or command output. The generated builder override
contains only signing metadata, not the credential.

For private manual qualification, dispatch with `target=all` and
`allow_unsigned=false`. This also builds macOS and Linux; their signing
prerequisites still apply. Missing configuration or a signing/verification
failure stops the Windows job; it never falls back to unsigned media.
Manual `allow_unsigned=true` deliberately disables Windows signing and clears
Azure and certificate credentials from the packaging process. This exception
never permits an unsigned tagged build.

The Windows verification step checks the setup executable and the application
extracted from the final ZIP for valid timestamped Authenticode signatures
and the configured publisher. It writes `WINDOWS-SIGNING.txt` with source
commit and signing mode, and `WINDOWS-SHA256SUMS.txt` for both packages.
These are build evidence, not isolated Windows GUI acceptance or SmartScreen
reputation guarantees. Inspect installed application and uninstaller
signatures during separate isolated native acceptance.

Manual builds remain workflow artifacts, not published releases. Tagged
publication additionally requires both final Windows files to match their
exact paths and hashes in the approved release manifest. The ZIP-based
isolated installation smoke remains a tagged-release gate. No registry
entries or historical hashes are rewritten automatically: missing setup
registration or mismatched signed bytes intentionally block publication.
