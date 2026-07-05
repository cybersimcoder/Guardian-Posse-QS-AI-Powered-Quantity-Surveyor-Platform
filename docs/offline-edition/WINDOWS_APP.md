# Guardian Posse — Offline Edition: Windows App Packaging Guide

This guide covers how to build the **signed NSIS `.exe` installer** that gives
Windows users the same one-click experience as the macOS `.dmg`.

The PowerShell scripts (`install-windows.ps1` / `start-windows.ps1`) still
work exactly as documented and are the reference for users who prefer to run
without a packaged installer.

---

## What is already in the repo

```
scripts/offline/
  install-windows.ps1          One-time setup (Postgres, Ollama, schema, env)
  start-windows.ps1            Launch the servers (api-server + Guardian QS)
  build-windows-app.ps1        Build → sign → package as NSIS .exe installer
  macos-app/                   Shared Electron app (used for both platforms)
    main.js                    Electron main process (platform-conditional)
    preload.js                 IPC bridge (contextIsolation: true)
    setup.html                 Native first-run progress window
    package.json               Electron + electron-builder deps
    electron-builder.json      Build config (mac + win targets)
    assets/
      icon.png                 ← REPLACE with 1024×1024 GP logo before ship
      icon.ico                 ← REPLACE with multi-res .ico before ship
```

The `main.js` Electron app works on both macOS and Windows:

- **First launch** — detects that `.env.offline` does not yet exist, opens a
  native `setup.html` progress window.  On Windows it runs
  `install-windows.ps1`; on macOS it runs `install.sh`.  Live output streams
  into the progress window.
- **Subsequent launches** — starts `start-windows.ps1` / `start.sh` directly
  with no progress window, polls until Guardian QS responds, then opens the
  browser.
- **System tray** — a tray icon with "Open Guardian Posse" and "Quit". Quit
  cleanly stops all child processes.
- **Single-instance lock** — a second launch focuses the existing instance;
  it does not start a second server pair.

---

## Prerequisites (one-time, on the Windows build host)

| Requirement | How to get it |
|---|---|
| Windows 10 22H2 / Windows 11 | Required build host OS |
| Node.js 20+ | [nodejs.org](https://nodejs.org) or `winget install OpenJS.NodeJS.LTS` |
| pnpm | `corepack enable && corepack prepare pnpm@latest --activate` |
| EV code-signing cert | See **Code-signing** section below |

---

## Building

### Quick path (everything in one script)

```powershell
# From the repo root, on a Windows machine:
powershell -ExecutionPolicy Bypass -File scripts\offline\build-windows-app.ps1
```

The script:
1. Verifies prerequisites (Node.js 20+, pnpm).
2. Checks that signing credentials are present (or warns if unsigned).
3. Verifies / generates `icon.ico` from `assets/icon.png`.
4. Installs Electron + electron-builder into `macos-app/`.
5. Runs `electron-builder --win nsis` — bundles the full repo into the
   installer's extraResources and produces a `.exe` in `dist/windows-app/`.
6. If signing credentials are set, `electron-builder` calls `signtool.exe`
   automatically during the build.

Output: `dist/windows-app/Guardian Posse Setup <version>.exe`

### Skip signing (local smoke-test only)

```powershell
powershell -ExecutionPolicy Bypass -File scripts\offline\build-windows-app.ps1 -SkipSign
```

The installer will work but Windows SmartScreen will show a "Windows protected
your PC" warning on machines that have not previously trusted the app.
Use this only for local development testing.

### Development (without packaging)

```powershell
cd scripts\offline\macos-app
npm install
npx electron .
```

Electron launches from the repo root in development mode.  `.env.offline` is
read from the repo root, same as the PowerShell launcher.

---

## Code-signing

Windows Defender SmartScreen flags unsigned installers.  To avoid the
"Windows protected your PC" warning and show a **Publisher Verified** badge,
you need an **EV (Extended Validation) code-signing certificate**.

### Why EV, not OV?

Standard OV (Organisation Validation) certificates no longer bypass SmartScreen
for new publishers.  Microsoft requires EV certificates, which are issued with
the private key stored on a hardware token (USB HSM), to achieve immediate
SmartScreen trust.

### Getting an EV certificate

| Provider | URL |
|---|---|
| DigiCert | digicert.com/code-signing/ev-code-signing |
| Sectigo | sectigo.com/ssl-certificates-tls/code-signing |
| GlobalSign | globalsign.com/en/code-signing-certificate |
| SSL.com | ssl.com/certificates/ev-code-signing |

The CA will:
1. Verify your organisation (typically 3–5 business days).
2. Ship a USB HSM (SafeNet/eToken/YubiKey) with the private key pre-loaded.

### Signing with a .pfx file

If your CA allows export (rare for EV — most HSM-only workflows skip this):

```powershell
$env:WIN_CSC_LINK = "C:\path\to\kojie-ev.pfx"
$env:WIN_CSC_KEY_PASSWORD = "your-pfx-password"
powershell -ExecutionPolicy Bypass -File scripts\offline\build-windows-app.ps1
```

`electron-builder` picks up `WIN_CSC_LINK` and `WIN_CSC_KEY_PASSWORD` and
calls `signtool.exe` automatically.

### Signing with an HSM token (no .pfx export)

When the private key cannot be exported (the typical EV case), use a custom
`signtool.exe` command:

1. Install the Windows SDK: `winget install Microsoft.WindowsSDK.10.0.22621`
2. Install the HSM driver supplied by the CA.
3. Find your certificate thumbprint:
   ```powershell
   Get-ChildItem Cert:\CurrentUser\My | Where-Object { $_.Subject -match "Kojie" }
   ```
4. Set the custom sign command and build:
   ```powershell
   $env:WIN_SIGN_CMD = 'signtool.exe sign /tr http://timestamp.digicert.com /td sha256 /fd sha256 /sha1 <YOUR_THUMBPRINT> "%FILE%"'
   powershell -ExecutionPolicy Bypass -File scripts\offline\build-windows-app.ps1
   ```

### Timestamping

Always include a timestamp server so the signature stays valid after the
certificate expires.  Common RFC 3161 timestamp servers:

| CA | URL |
|---|---|
| DigiCert | `http://timestamp.digicert.com` |
| Sectigo | `http://timestamp.sectigo.com` |
| GlobalSign | `http://timestamp.globalsign.com/scripts/timstamp.dll` |

Use `/tr <URL> /td sha256` (RFC 3161) rather than the older `/t <URL>` syntax.

---

## App icon

Before distributing, replace **both** icon files:

| File | Format | Size |
|---|---|---|
| `scripts/offline/macos-app/assets/icon.png` | PNG | 1024 × 1024 px |
| `scripts/offline/macos-app/assets/icon.ico` | ICO (multi-res) | 16/32/48/64/128/256 px |

The `build-windows-app.ps1` script warns if the `.ico` is missing.

Generate the `.ico` from the PNG using ImageMagick:
```bash
magick convert icon.png -resize 256x256 \
  \( +clone -resize 128x128 \) \
  \( +clone -resize 64x64 \) \
  \( +clone -resize 48x48 \) \
  \( +clone -resize 32x32 \) \
  \( +clone -resize 16x16 \) \
  icon.ico
```

Or use an online converter such as [icoconverter.com](https://www.icoconverter.com).

---

## What users experience

### First time (double-click the .exe installer)

1. Installer runs — user accepts the destination folder.
2. Shortcuts appear on the Desktop and in the Start Menu.
3. User double-clicks **Guardian Posse** — no PowerShell window opens.
4. A native dark-themed setup window appears:
   - Header: "Guardian Posse — First-Run Setup"
   - Scrolling log of `install-windows.ps1` output (PostgreSQL install,
     Ollama install, model pull, schema push)
   - Spinner + status line at the bottom
5. When setup finishes the window auto-closes, the system browser opens
   `http://localhost:5173`, and a system-tray icon appears.

### Every launch after that

1. Double-click the Desktop / Start Menu shortcut (or click the tray icon →
   "Open Guardian Posse").
2. The servers start in the background; the browser opens within a few seconds.
3. Tray icon: **Open Guardian Posse** (if running) / **Quit** (stops servers).

### Auto-start at login (optional)

Add the app to Windows startup via **Settings → Apps → Startup**, or run:

```powershell
$wsh = New-Object -ComObject WScript.Shell
$link = $wsh.CreateShortcut("$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Startup\Guardian Posse.lnk")
$link.TargetPath = "$env:LOCALAPPDATA\Programs\Guardian Posse\Guardian Posse.exe"
$link.Save()
```

---

## Distribution

Share the `.exe` installer directly (website, email, file transfer).  No
Microsoft Store submission is required or planned — the app shells out to
winget/Chocolatey and PowerShell, which is incompatible with the Store
sandbox.

---

## Smoke-test checklist (before distributing)

Run these manually on a clean Windows machine after building and signing:

| # | Scenario | Expected result |
|---|---|---|
| 1 | **Fresh install** — double-click `.exe`, no `.env.offline` present | Installer runs silently; Desktop + Start Menu shortcuts created; no PowerShell window |
| 2 | **First launch** | Setup window appears; `install-windows.ps1` output streams into the log; spinner visible |
| 3 | **First-run completes** | Setup window auto-closes; browser opens `http://localhost:5173`; tray icon appears |
| 4 | **Cancel during setup** | Cancel button kills the PowerShell process and quits cleanly; no orphaned processes |
| 5 | **Relaunch (setup done)** | No setup window; servers start; browser opens within ~10 s |
| 6 | **Second instance** | Shows "Guardian Posse is already running." dialog; existing instance unaffected |
| 7 | **Quit via tray** | Choosing Quit stops both servers; no orphaned `node` or `pnpm` processes |
| 8 | **SmartScreen** | On a clean machine, double-clicking the signed installer shows Publisher name with no block warning |
| 9 | **icon.ico replaced** | App icon in taskbar, tray, and Explorer shows GP logo, not a placeholder |
| 10 | **Setup failure** | If `install-windows.ps1` exits non-zero, an error dialog appears; app does not hang |

---

## Script audit — clean-machine fixes applied

The following bugs were identified by reviewing the scripts against a clean
Windows 10 22H2 / Windows 11 machine with no prior software installed.
All fixes are committed into the scripts.

### 1 · PowerShell 5.1 parse error (CRITICAL)

**Symptom:** `install-windows.ps1` exits immediately with a parse error; nothing
is installed.

**Root cause:** The script used the `??` null-coalescing operator (e.g.
`$env:OFFLINE_MODEL ?? "llama3.1"`) in the `param()` block.  `??` was
introduced in **PowerShell 7.0**.  The default Windows PowerShell is 5.1, so
the script failed to parse at all — before any step ran.

**Fix:** Replaced `??` with `if/else` expressions compatible with PS 5.1.

---

### 2 · PostgreSQL service name coverage (versions 16 / 17)

**Symptom:** After winget installs PostgreSQL 16 or 17, the scripts cannot find
the Windows service to start it.  `pg_isready` times out; the schema push step
fails.

**Root cause:** The hardcoded service-name list only covered
`postgresql-x64-15` and `postgresql-x64-14`.  winget's unversioned
`PostgreSQL.PostgreSQL` package installs whatever the current release is
(16 as of early 2025, 17 later), creating a service named
`postgresql-x64-16` or `postgresql-x64-17`.

**Fix:** Extended both scripts to probe
`postgresql-x64-17 → 16 → 15 → 14 → postgresql → PostgreSQL`.

---

### 3 · PostgreSQL binary PATH probe (version mismatch)

**Symptom:** `psql`, `createdb`, and `pg_isready` are not found after install
even though PostgreSQL was installed successfully.

**Root cause:** `install-windows.ps1` only appended
`C:\Program Files\PostgreSQL\15\bin` to `$env:PATH`; that directory does not
exist when PostgreSQL 16 or 17 is installed.

**Fix:** The script now iterates over versions 17 → 16 → 15 → 14 and adds
the first path that exists.

---

### 4 · Pinned winget package ID for PostgreSQL

**Root cause:** `PostgreSQL.PostgreSQL.15` is a version-pinned winget ID.
If winget no longer indexes that exact version it returns a non-zero exit code
and PostgreSQL is not installed.

**Fix:** Changed to the unversioned `PostgreSQL.PostgreSQL` ID, which always
resolves to the current release.

---

### 5 · Environment variables not inherited by background jobs (services crash)

**Symptom:** `start-windows.ps1` starts both servers (api-server, Guardian QS)
but they exit immediately or cannot connect to the database.  `DATABASE_URL`
and other `.env.offline` variables are undefined inside the server processes.

**Root cause:** `Start-Job` spawns a **new PowerShell session**.  Variables
set in the parent via
`[System.Environment]::SetEnvironmentVariable(…, "Process")` are
**not inherited** by that child session.  The servers were started without
`DATABASE_URL`, `AI_LOCAL_BASE_URL`, or any other key from `.env.offline`.

**Fix:** Each job scriptblock now accepts `$EnvFile` as a parameter and
re-loads `.env.offline` at the start of the job, exactly the same way the
parent does.

---

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| `install-windows.ps1` exits immediately with a parse error | Running on Windows PowerShell 5.1 with an older copy of the script | Pull the latest scripts; the `??` operator incompatibility has been fixed |
| "Windows protected your PC" on installer launch | Unsigned or new-publisher installer | Use a signed EV cert; or right-click → More info → Run anyway (testing only) |
| Setup window appears then closes with installer error | winget unavailable or PostgreSQL install failed | Ensure Windows 10 22H2+ with App Installer updated; check the log in the progress window |
| Browser opens but shows "Unable to connect" | Servers didn't start in time | Wait 30 s; click "Open Guardian Posse" in the tray icon |
| `createdb` fails with authentication error | PostgreSQL default `postgres` user has a password | Run `createdb -U postgres -W guardian_posse_local` manually, or set `PGPASSWORD` before re-running the installer |
| `WIN_CSC_LINK` error during build | .pfx not found or wrong path | Verify the path exists; use `Test-Path $env:WIN_CSC_LINK` |
| App icon missing in tray / taskbar | `icon.ico` not found | Add a multi-resolution `.ico` to `assets/` (see App icon section above) |
| Ollama port 11434 conflict | Another Ollama instance running | Stop it with `taskkill /IM ollama.exe /F` and restart the app |
| PostgreSQL service not found after install | Newer PostgreSQL version (16/17) installed | Scripts now cover all current versions; ensure you have the latest scripts |

---

## Files reference

| File | Purpose |
|---|---|
| `scripts/offline/install-windows.ps1` | One-time Windows setup (Postgres, Ollama, schema, env file) |
| `scripts/offline/start-windows.ps1` | Windows service launcher (called by Electron on subsequent runs) |
| `scripts/offline/build-windows-app.ps1` | Full build → sign → NSIS package script |
| `scripts/offline/macos-app/main.js` | Electron main process — platform-conditional; shared by macOS and Windows |
| `scripts/offline/macos-app/preload.js` | Safe IPC bridge for the setup window |
| `scripts/offline/macos-app/setup.html` | First-run progress window UI |
| `scripts/offline/macos-app/package.json` | Electron + electron-builder versions |
| `scripts/offline/macos-app/electron-builder.json` | Build config for both mac (dmg/mas) and win (nsis) targets |
| `docs/offline-edition/README.md` | User-facing offline edition guide |
| `docs/offline-edition/MACOS_APP.md` | macOS packaging counterpart |
