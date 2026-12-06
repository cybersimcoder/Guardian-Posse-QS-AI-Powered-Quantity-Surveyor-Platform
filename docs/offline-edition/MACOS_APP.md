# Guardian Posse — Offline Edition: macOS App Packaging Guide

This guide covers how to build the **signed, notarized `.app` + `.dmg`** that
the `docs/offline-edition/README.md` notes as a future packaging step.

The packaged Electron app uses `scripts/offline/install.sh` for first-run setup
and `scripts/offline/start.sh` for subsequent launches. The separate
`scripts/offline/install-mac-hub.sh` provisions the Pi-mesh Hub role and its
launch agents; it is not the Electron app's first-run installer.

---

## What is already in the repo

```
scripts/offline/macos-app/
  main.js                        Electron main process
  preload.js                     IPC bridge (contextIsolation: true)
  setup.html                     Native first-run progress window
  package.json                   Electron + electron-builder deps
  electron-builder.json          Build / signing / DMG layout config
  assets/
    entitlements.mac.plist       Hardened-runtime entitlements (DMG build)
    entitlements.mas.plist       Mac App Store client sandbox entitlements (minimal)
    entitlements.mas.inherit.plist
    icon.png                     1024×1024 Guardian Posse logo (Dock / Finder / Launchpad)

scripts/offline/
  build-macos-app.sh             One-shot build + sign + notarize + staple
```

The `main.js` Electron app:

- **First launch** — detects that `.env.offline` does not yet exist, opens a
  native `setup.html` progress window, runs `scripts/offline/install.sh` with
  live streaming output, then auto-starts the servers when setup finishes.
- **Subsequent launches** — starts `start.sh` directly (no progress window),
  polls until Guardian QS responds on `localhost:5173`, then opens that URL
  in the system browser.
- **System tray** — a menu-bar icon with "Open Guardian Posse" and "Quit".
  Quit cleanly stops all child processes.
- **Single-instance lock** — a second launch focuses the tray and opens the
  browser; it does not start a second server pair.

---

## Runtime logs and retention

The Mac Hub LaunchAgents keep their native `StandardOutPath` and
`StandardErrorPath` descriptors pointed at `/dev/null`; they do not point
launchd at a file that might be renamed while the daemon still holds it open.
The installer starts each application through `scripts/offline/log-stream.mjs`,
which forwards the child's stdout and stderr to launchd unchanged while writing
private logs under `~/Library/Logs/Guardian Posse/`. Manual Offline Edition
launches use `.nucleus/logs/` unless `GP_LOG_DIR` is set.

Each managed log is limited to 1 MiB with one rotated backup (2 MiB maximum per
log). Files are mode `0600` in a mode `0700` directory. The writer refuses
symlinks, non-regular files, foreign-owned files, hard-linked files, and
concurrent writers rather than replacing them. A stale lock from an uncatchable
process kill is reclaimed only when its recorded process is no longer running.
The start script, tray process, offline service processes, watchdog, and update
checker use this bounded writer. Homebrew-managed service logs remain owned by
Homebrew/macOS and are not rotated by this application.

---

## Prerequisites (one-time, on the build host)

| Requirement | How to get it |
|---|---|
| macOS 12+ | Required — `codesign` / `notarytool` are macOS-only |
| Xcode CLT | `xcode-select --install` |
| Apple Developer account | [developer.apple.com](https://developer.apple.com) — **paid enrollment** needed for "Developer ID" (not just the free tier) |
| "Developer ID Application" cert | Download from the Apple Developer portal and double-click to install into Keychain Access |
| App-specific password | [appleid.apple.com](https://appleid.apple.com) → Sign-In and Security → App-Specific Passwords |
| Keychain profile (notarytool) | Run once: see below |
| Node.js 20+ | [nodejs.org](https://nodejs.org) |
| pnpm | `corepack enable && corepack prepare pnpm@latest --activate` |

### Store notarization credentials in Keychain (once)

```bash
xcrun notarytool store-credentials "GP_NOTARY" \
  --apple-id "you@example.com" \
  --team-id "XXXXXXXXXX" \
  --password "xxxx-xxxx-xxxx-xxxx"
```

Substitute your Apple ID email, 10-character Team ID (visible on
[developer.apple.com/account](https://developer.apple.com/account)), and the
app-specific password you created above.  The profile name `GP_NOTARY` is what
`build-macos-app.sh` looks for by default; override with
`NOTARY_KEYCHAIN_PROFILE=<other-name>` if needed.

---

## Building

### Quick path (everything in one script)

```bash
# From the repo root:
export APPLE_TEAM_ID="XXXXXXXXXX"   # your 10-char Team ID
bash scripts/offline/build-macos-app.sh
```

To upload the validated DMG to an existing GitHub release, additionally set
`GH_TOKEN` and `GP_RELEASE_TAG` (or run on CI with `GITHUB_REF_NAME`). The
build always creates the artifact locally first, notarizes, staples, validates,
and clean-Mac-checks it; only then can it upload that exact DMG.

The script:
1. Verifies prerequisites (macOS, Xcode CLT, signing cert in Keychain).
2. Installs the pinned Electron + electron-builder dependency graph from the
   workspace lockfile and rejects a package that fails the release contract.
3. Generates `icon.icns` from `assets/icon.png` using `sips` + `iconutil`.
4. Runs `electron-builder --mac dmg --arm64 --publish never` — bundles the full repo into the app's
   `extraResources/app/` directory and produces a `.dmg` in `dist/macos-app/`.
5. Submits the `.dmg` to Apple's notarization service via `notarytool --wait`.
6. Staples the notarization ticket back onto the `.dmg`.
7. Verifies Gatekeeper acceptance with `spctl`.

Output: `dist/macos-app/Guardian Posse-<version>.dmg`

### Skip notarization (local smoke-test only)

```bash
ALLOW_UNVERIFIED_LOCAL_BUILD=1 SKIP_NOTARIZE=1 APPLE_TEAM_ID="XXXXXXXXXX" \
  bash scripts/offline/build-macos-app.sh
```

The `.dmg` and `.app` will be built and signed but not notarized — macOS
Gatekeeper will block launch for users who downloaded it. The release gate
refuses to publish these artifacts. Use this only to check that the app opens
and the setup window appears.

### Updates

The legacy Offline Edition does not silently download or install application
updates. Its menu-bar **Check for signed update…** action opens only the
approved `https://github.com/kojie-works/guardian-posse/releases` source. An
operator must choose a reviewed, signed, notarized Apple Silicon DMG; no
updater credentials are carried by the app or forwarded through redirects.

### Development (without packaging)

```bash
cd scripts/offline/macos-app
npm install
npx electron .
```

Electron launches from the repo root in development mode.  `.env.offline` is
read from the repo root, same as the shell-script launcher.

---

## App icon

`scripts/offline/macos-app/assets/icon.png` is the **1024 × 1024 px**
Guardian Posse logo (cyan eagle, gold circle, black background).  The build
script converts it to `icon.icns` automatically via `sips` + `iconutil` — no
manual step required.  To swap the artwork, replace `icon.png` with a new
1024 × 1024 PNG before running `build-macos-app.sh`.

---

## What users experience

### First time (`.app` drag-install from the DMG)

1. User drags `Guardian Posse.app` into `/Applications`.
2. Double-click launches it — no Terminal, no Gatekeeper warning (because it's
   notarized).
3. A native dark-themed setup window appears:
   - Header: "Guardian Posse — First-Run Setup"
   - Scrolling log of `install.sh` output (PostgreSQL install, Ollama install,
     model pull, schema push)
   - Spinner + status line at the bottom
4. When setup finishes the window auto-closes, the app connects to Guardian QS
   on `http://localhost:5173`, and a menu-bar icon appears.

### Every launch after that

1. Double-click the app (or click the menu-bar icon → "Open Guardian Posse").
2. The servers start in the background; the browser opens within a few seconds.
3. Menu-bar icon: **Open Guardian Posse** (if running) / **Quit** (stops all
   child processes cleanly).

### Login-item / auto-start (optional, not included)

If users want the app to start at login, they can add it in System Settings →
General → Login Items.  The Electron app does not configure this automatically.

---

## Distribution

Share the `.dmg` file directly (via your website, email, or a file transfer).
This DMG is not a Mac App Store product: `install.sh` uses Homebrew, bash and
background services, which the App Store sandbox does not allow. The App Store
version is a **separate, client-only** build (`electron-builder.mas.json`,
`mas-client/`, gated by `mas-gate.mjs`) that connects to a Hub the customer
already runs or to the hosted service. It never installs services. One codebase
serves every white-label customer; each brand is a single file in
`scripts/offline/macos-app/brands/`. Start with `node release-flow.mjs`, which
walks from source checks to TestFlight and App Review. See WI-SIGN-MAS-01 in
`GUARDIAN_POSSE_OPERATIONS_MANUAL.md`.

---

## Smoke-test checklist (before distributing)

Run these manually on a clean macOS machine (one with no prior install) after
building and notarizing:

| # | Scenario | Expected result |
|---|---|---|
| 1 | **First launch** — double-click `.app` from DMG, no `.env.offline` present | Setup window appears; `install.sh` output streams into the log; spinner is visible; no Terminal opens |
| 2 | **First-run completes** | Setup window auto-closes; Guardian QS responds on `http://localhost:5173`; tray icon appears in menu bar |
| 3 | **Cancel during setup** | Clicking Cancel kills `install.sh` (and any `brew`/`psql`/`ollama` children it spawned) and quits the app cleanly; no orphaned processes |
| 4 | **Relaunch (setup already done)** | No setup window; servers start in background; browser opens within ~5–10 s; tray icon appears |
| 5 | **Second instance** | Launching a second copy shows "Already Running" dialog and exits immediately; existing instance is unaffected |
| 6 | **Quit via tray menu** | Choosing Quit from the tray menu stops both servers; no orphaned `node` or `pnpm` processes (`pgrep -f guardian-qs` returns nothing) |
| 7 | **Gatekeeper** | On a clean Mac (no prior trust), double-clicking the `.dmg` and then `.app` succeeds without a "cannot be opened" Gatekeeper warning |
| 8 | **Notarization staple** | `spctl --assess --type open --context context:primary-signature -v GuardianPosse.dmg` exits 0 |
| 9 | **Setup failure** | If `install.sh` exits non-zero (e.g. Homebrew not installed), an error dialog appears with the exit code; the app does not hang |
| 10 | **App icon** | Dock, Launchpad, and Finder show the cyan-eagle GP logo (not a dark-gray square) |
| 11 | **Release architecture** | `file Guardian Posse.app/Contents/MacOS/*` reports arm64; do not distribute a universal or x64 build from this legacy path |
| 12 | **Update source** | Menu-bar **Check for signed update…** opens only the approved Guardian Posse GitHub Releases page; no background download occurs |

---

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| "You can't open this because Apple cannot check it for malicious software" | Skipped notarization | Run the full build with notarization, or tell the user to right-click → Open once |
| Setup window opens, then closes with "Installer exited with code 1" | Homebrew not installed on user's Mac | Ask the user to install Homebrew first: `brew.sh` |
| Browser opens but shows "Unable to connect" | Servers didn't start in time | Wait 30 s then click "Open Guardian Posse" in the menu-bar icon |
| "psql: error: connection to server…" in setup log | PostgreSQL didn't start after install | Relaunch the app — it will skip re-installing and just retry the DB step |
| `CSC_NAME` error during build | Signing cert not in Keychain | Download + install the "Developer ID Application" cert from the Developer portal |
| Notarization rejected: `invalid signature` | App wasn't built with `hardenedRuntime: true` | Already set in `electron-builder.json`; ensure you're using the committed config |

---

## Files reference

| File | Purpose |
|---|---|
| `scripts/offline/macos-app/main.js` | Electron main process — setup wizard, server lifecycle, tray |
| `scripts/offline/macos-app/preload.js` | Safe IPC bridge for the setup window |
| `scripts/offline/macos-app/setup.html` | First-run progress window UI |
| `scripts/offline/macos-app/package.json` | Electron + electron-builder versions |
| `scripts/offline/macos-app/electron-builder.json` | Build config, DMG layout, entitlements |
| `scripts/offline/macos-app/assets/entitlements.mac.plist` | Hardened-runtime entitlements |
| `scripts/offline/build-macos-app.sh` | Full build → sign → notarize → staple script |
| `docs/offline-edition/README.md` | User-facing offline edition guide (references this file) |
