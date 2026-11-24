# Full Hub installation command review

Scope: public `/full-hub-install`, its shared command copy and assembled operator
manual. Source inspection only; no installers, installed hosts, credentials,
network settings, service controllers or release gates were changed.

## Findings and disposition

1. **Medium — Windows commands depended on an implicit current directory
   (fixed guidance).**
   `InstallationStart.tsx`, former `WindowsGuide`, offered relative `-File`
   paths without a checked source-root parameter. Invoking them from another
   directory could fail or select unintended local source. Inspection of the
   TypeScript JSX compiler confirms its attribute strings preserve backslashes;
   there was **no demonstrated escape-corruption bug**. Commands now come from
   `config/hub-platform-guidance.json` (JSON-escaped backslashes), use guarded
   `$env:GP_SOURCE_ROOT`, `Join-Path` and `& powershell.exe -NoProfile -File`.
   No shell concatenation, hard-coded user directory, credentials or fabricated
   source pin is used. Copy preserves newlines; spaces remain argument data.
   Source-path tests do not prove native PowerShell argument handling.

2. **High — legacy Windows startup appeared to be the normal full-Hub path
   (presentation fixed; runtime qualification remains separate).**
   `windows-hub-control.mjs:47–49,242` rejects start and every apply operation.
   `start-windows.ps1:37–39` and `start-windows-hub.ps1`'s `-Managed` branch
   delegate to that controller. Legacy direct startup is different and must not
   be advertised as a way around it. The page now offers status only and states
   the exact gate. See `SHARED-SHUTDOWN-QUALIFICATION.md`, “Required before
   removing the Windows gate,” for complete API/stream/Windows topology gaps.
   No gate was relaxed and no managed startup acceptance is claimed.

3. **High — Windows Hub-role promotion was shown as harmless mandatory setup
   (fixed instructions; script intentionally unchanged).**
   `install-windows-hub.ps1:92–111,146–164,248–269` rewrites environment state,
   exposes `HOST=0.0.0.0` and normally writes `hub-info.env`. It requires separate
   network/role authority, not just frontend preparation. Its executable command
   was removed from the routine path. Existing network settings and Pi identities
   are preserved; do not infer enrollment from role configuration.

4. **Medium — prerequisite checks do not establish a current qualified build
   (disclosed, deeper installer changes deferred).**
   `install-windows.ps1:237–272` accepts Node 20+ and may install latest pnpm;
   `:522,536` runs dependency installation and schema push. This is weaker than
   current Node 22+/pnpm 10.26.1 Hub build guidance and is not a frozen, pinned
   dependency build. The page now warns about elevation, machine-wide effects
   and the older check; it does not claim all prerequisites are automated
   consistently across platforms. Linux `install.sh:182–208,411–426,790–818`
   similarly has generic provisioning and schema effects. Do not run either
   installer as routine recovery.

5. **Medium — Windows prebuilt preparation was missing online (fixed).**
   `prepare-windows-frontend.ps1:7–28` builds SDK then frontend, verifies the build
   record, restores caller variables and uses production local auth at `/`
   with login-free access disabled. `start-windows.ps1:294–298,367–370` checks
   and serves that output only for managed sessions. Preparation requires
   matching source/dependencies; it is not installation, signing or activation.
   Regenerate after real source/output drift; never reseal old dist files.

6. **Medium — generic Linux setup/start could be mistaken for Mac migration or
   an update procedure (fixed).**
   `install.sh:45–80` dispatches full-Hub options specifically to the Mac
   installer; generic Linux setup is a different path. `start.sh:24–42` accepts
   startup options, not upgrade flags. The page now separates fresh, strict
   offline and configured-manual startup, requires an explicit source root,
   and offers no invented Windows/Linux update flag. Those platforms require
   a separately approved staged cutover with tested restore and preserved state.

7. **Low — Mac-only operations were not labeled in their heading (fixed).**
   `FullHubOperationsGuide.tsx` includes `/usr/bin/open`, Bash variables and
   Mac native checks. These remain intact, now explicitly scoped to Mac.
   The approved Mac source-pin, migration, backup-attestation, native-supervisor
   and no-second-stack constraints remain unchanged.

## Source/authorization map

| Displayed action | Maintained entrypoint | Boundary |
|---|---|---|
| Read branch | `git ls-remote` canonical QS protected master | Read-only; not source download or approval |
| Mac connected preparation | `prepare-mac-hub-offline.sh` | Writes preparation state on same Mac; not installation |
| Mac fresh/strict-offline install | `install.sh` → `install-mac-hub.sh --full-platforms` | Exact source approval and fresh-host prerequisites |
| Mac migration | same with `--full-hub --migrate-from` | Explicit recovery attestation, downtime, owned-runtime stop |
| Mac link check | `check-full-hub-links.mjs` | Commissioned ports; HTTP checks are not workflow acceptance |
| Windows base setup | `install-windows.ps1` | Approved fresh elevated host mutation |
| Windows frontend prepare | `prepare-windows-frontend.ps1` | Build-only; matching dependencies already present |
| Windows managed status | `windows-hub-control.mjs status` | Inspection only; start/apply blocked |
| Linux setup/offline setup | `install.sh [--strict-offline]` | Fresh approved target; distribution-specific dependencies |
| Linux manual startup | `start.sh` | Configured runtime with no competing supervisor; not update |
| Existing Pi installation links | `sovereignpi-standalone.sh --role pi1`, `install-pentest-pi.sh` | Fresh ARM64 role targets only; independent identities and campaign authority unchanged |

## Synchronization and verification boundary

The online Windows/Linux panels and the manual assembler consume the same
`config/hub-platform-guidance.json`. The existing Hub guidance publisher now
assembles and copies the actual manual to its public field-toolkit download and
includes the download digest in its checksum manifest. Checksums are not signatures.
Generated HTML is not hand-edited or committed as a large source asset.

Command/component/manual contracts exercise exact text, real entrypoint paths,
Linux missing-variable rejection and a space-containing staged-root fixture
with intercepted Bash (no host actions). Public desktop/mobile rendering is
checked separately. Native Windows PowerShell, SID/ACL inspection, administrator
prompts, dependency installation, installed Mac/Linux services, shutdown,
reboot, backup/restore and physical Pi workflows were **NOT RUN** here.
No source result substitutes for signed release or target-host acceptance.

### Verification results

- Guardian QS command, selector, install-flow and operations-guide tests:
  **34 passed**; Guardian QS TypeScript check passed.
- Platform/manual synchronization: **2 passed**; assembled operator-manual
  suite: **37 passed**; service-archive manual packaging: **1 passed**.
- Pinned source/staging and Bash syntax contracts: **10 passed**.
- Grid Header navigation/local-auth contracts: **6 passed**.
- Existing operator-setup/prebuilt-frontend regressions: **24 passed,
  1 skipped** (native PowerShell admission; Windows unavailable).
- Public `/full-hub-install` loaded without a sign-in on 1440px desktop and
  390px mobile. Automated browser checks switched through MacBook, Windows and
  Linux: no horizontal document overflow, guarded source-root commands present,
  Windows execution block retained, and no uncaught page errors.
- The public manual download returned bytes identical to the newly assembled
  manual. Source downloads returned the existing TARGET_ACCEPTANCE_REQUIRED
  contract. No download, checksum, page load or browser result is release approval.
