# Kojie Field Toolkit — Day-to-Day Commands

Quick reference for building, testing, and shipping the desktop installer.
Every command is run from the **repo root** unless noted otherwise.

---

## Build pipeline (in order)

```bash
# 1. Build the 3 web bundles with VITE_DESKTOP_OFFLINE=true.
#    Stages output under desktop/field-toolkit/resources/web/{guardian,kojie,autospec}/.
#    Takes ~80s on a warm cache. Re-run any time a bundled artifact changes.
pnpm --filter @workspace/field-toolkit run bundle:web

# 2. Compile the Electron main process (main.ts + preload.ts → dist/).
#    Fast (~1s). Re-run any time you edit src-main/*.
pnpm --filter @workspace/field-toolkit run build:main

# 3. Convenience: bundle:web + build:main in one call.
pnpm --filter @workspace/field-toolkit run build
```

---

## Local development

```bash
# Launch the desktop window locally (Linux/macOS/Windows).
# Requires steps 1+2 above to have been run at least once.
# Opens DevTools in a detached pane.
pnpm --filter @workspace/field-toolkit run dev

# Iterate on web bundles WITHOUT rebuilding the whole thing every time:
#   - Run `pnpm dev` for the artifact you're editing (auto-reload in browser)
#   - When ready to test inside the shell, re-run `bundle:web` and `dev`.
```

---

## Producing release binaries

```bash
# Linux AppImage — CI smoke test of the whole pipeline.
# Output: desktop/field-toolkit/release/Kojie Field Toolkit-X.Y.Z-linux-x86_64.AppImage
# Runs on any Linux host. ~30s after the build step.
pnpm --filter @workspace/field-toolkit run dist:linux

# macOS DMGs — must run on macOS (Apple Silicon + Intel artifacts).
# Output: desktop/field-toolkit/release/KojieFieldToolkit-X.Y.Z-mac-arm64.dmg
#         desktop/field-toolkit/release/KojieFieldToolkit-X.Y.Z-mac-x64.dmg
pnpm --filter @workspace/field-toolkit run dist:mac

# Windows installer (NSIS) + portable .exe — MUST run on a Windows host
# OR via the GitHub Actions workflow below. Will fail on Linux.
# Output: desktop/field-toolkit/release/Kojie Field Toolkit-X.Y.Z-win-x64.exe
#         desktop/field-toolkit/release/Kojie Field Toolkit-Portable-X.Y.Z.exe
pnpm --filter @workspace/field-toolkit run dist:win

# Cross-platform target selection. Native CI runners are preferred because
# macOS packaging must be built on macOS and Windows packaging on Windows.
pnpm --filter @workspace/field-toolkit run dist:all
```

---

## Clean rebuild

```bash
# Wipe dist/, release/, and the staged web bundles. Use when chasing a
# weird caching bug or before producing a release build to ensure no
# stale assets sneak in.
pnpm --filter @workspace/field-toolkit run clean
```

---

## Shipping a release via GitHub Actions

```bash
# 1. Bump the version in desktop/field-toolkit/package.json.
# 2. Commit and tag:
git add desktop/field-toolkit/package.json
git commit -m "release: field-toolkit vX.Y.Z"
git tag vX.Y.Z
git push origin main vX.Y.Z

# 3. The .github/workflows/release-installer.yml workflow will:
#    - Build the Windows .exe + portable on a windows-latest runner.
#    - Sign with the EV cert IF both repo secrets are present:
#        WINDOWS_CERT_PFX_BASE64  (base64-encoded .pfx)
#        WINDOWS_CERT_PASSWORD    (the .pfx password)
#    - Build the Linux AppImage smoke-test on ubuntu-latest.
#    - Build Apple Silicon + Intel DMGs on macos-latest.
#    - Upload all artifacts to a draft GitHub Release for smoke-testing.

# 4. After the workflow completes:
#    - Download the Windows, Linux, and macOS artifacts.
#    - Copy their SHA-256 manifests and filenames into
#      artifacts/guardian-qs/src/pages/Downloads.tsx under RELEASE.
#    - Promote the draft only after testing each platform.
```

To trigger an ad-hoc build without tagging:
- Go to **Actions → Release Installer → Run workflow** in GitHub UI.

---

## Talent Scout e2e check

```bash
# Verifies the bidirectional resume/scout matching engine end-to-end.
# Uploads docs/test-resume.md, fetches stored copy, scores against all
# visible scouts, cross-checks against per-scout apply.
# API server must be running on port 8080 (it is, via workflow).
node artifacts/kojie-talent-scout/scripts/e2e-resume-match.mjs

# Sticky session (reuse the same guest workspace across runs):
SESSION_ID=mc-halloran-demo node artifacts/kojie-talent-scout/scripts/e2e-resume-match.mjs

# Run against a different host:
API_BASE=https://kojie.works/api node artifacts/kojie-talent-scout/scripts/e2e-resume-match.mjs
```

---

## Verifying the network-lockdown claim (for IT review)

```bash
# Linux/macOS — strace the AppImage and grep for any non-loopback connect():
strace -f -e trace=connect ./release/Kojie\ Field\ Toolkit-*.AppImage 2>&1 \
  | grep -v '127.0.0.1' | grep -v 'AF_UNIX'

# Windows — install Sysinternals TCPView, launch Kojie Field Toolkit,
# confirm the only listening endpoint is 127.0.0.1:<random> and no
# outbound connections appear.

# Cross-platform — install Wireshark, set a capture filter:
#   not host 127.0.0.1
# Then launch the app and click through every calculator. No packets
# should appear in the capture.
```

---

## File locations cheatsheet

| Path                                          | Purpose                                |
| --------------------------------------------- | -------------------------------------- |
| `desktop/field-toolkit/src-main/main.ts`      | Electron main process (Express + window) |
| `desktop/field-toolkit/src-main/preload.ts`   | Isolated bridge (currently almost empty) |
| `desktop/field-toolkit/scripts/bundle-web.mjs`| Build orchestrator for 3 web artifacts |
| `desktop/field-toolkit/electron-builder.yml`  | Installer/portable target config       |
| `desktop/field-toolkit/build/icon.png`        | App icon (512×512 PNG, square)         |
| `desktop/field-toolkit/LICENSE.txt`           | EULA shipped inside installer          |
| `desktop/field-toolkit/SECURITY.md`           | IT review brief shipped inside installer |
| `desktop/field-toolkit/release/`              | Build output (.exe, .AppImage, .dmg)   |
| `.github/workflows/release-installer.yml`     | CI build + sign + upload               |
| `artifacts/guardian-qs/src/pages/Downloads.tsx` | Public downloads landing page        |
