#!/usr/bin/env bash
# build-macos-app.sh — Build, sign, notarize, and staple the Guardian Posse
#                      Offline Edition as a distributable macOS .dmg.
#
# ─────────────────────────────────────────────────────────────────────────────
# Prerequisites (must be done ONCE before running this script)
# ─────────────────────────────────────────────────────────────────────────────
#  1. macOS 12+ build host (Apple Silicon or Intel)
#  2. Xcode Command Line Tools: xcode-select --install
#  3. Apple Developer account enrolled for "Developer ID" (not just free tier)
#  4. "Developer ID Application: <Your Name> (<TEAM_ID>)" certificate installed
#     in Keychain Access.  Export the Team ID:
#       security find-identity -v -p codesigning | grep "Developer ID"
#  5. App-specific password created at appleid.apple.com → Sign-In and
#     Security → App-Specific Passwords.  Store it in the system keychain:
#       xcrun notarytool store-credentials "GP_NOTARY" \
#         --apple-id "you@example.com" \
#         --team-id "XXXXXXXXXX" \
#         --password "xxxx-xxxx-xxxx-xxxx"
#  6. Node.js 20+ on the build host.
#  7. Run this script from the repo root or pass --repo-root <path>.
#  8. For auto-update publishing: a GitHub Personal Access Token with
#     "repo" scope stored as GH_TOKEN in the environment:
#       export GH_TOKEN=ghp_...
#     electron-builder reads this token to upload the .dmg and the
#     latest-mac.yml update manifest to the GitHub Release.
#     Without GH_TOKEN the .dmg is built locally but not published.
# ─────────────────────────────────────────────────────────────────────────────
# Environment variables (override on the command line or export before running)
# ─────────────────────────────────────────────────────────────────────────────
#   APPLE_TEAM_ID        Your 10-character Apple Developer Team ID (required)
#   NOTARY_KEYCHAIN_PROFILE  Keychain profile name set via notarytool store-credentials
#                        (default: GP_NOTARY)
#   SKIP_NOTARIZE        Set to 1 to build and sign but skip notarization
#                        (useful for local smoke-tests)
#   GH_TOKEN             GitHub Personal Access Token (repo scope) used by
#                        electron-builder to publish the .dmg + latest-mac.yml
#                        to GitHub Releases.  Omit to skip publishing.
#   REPO_ROOT            Path to repo root (default: auto-detected)
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

# ── Colors ───────────────────────────────────────────────────────────────────
bold()  { printf '\033[1m%s\033[0m\n' "$1"; }
info()  { printf '  \033[34m->\033[0m %s\n' "$1"; }
ok()    { printf '  \033[32m✓\033[0m  %s\n' "$1"; }
warn()  { printf '  \033[33m!!\033[0m %s\n' "$1"; }
die()   { printf '\033[31mERROR:\033[0m %s\n' "$1" >&2; exit 1; }

# ── Locate repo root ─────────────────────────────────────────────────────────
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="${REPO_ROOT:-$(cd "$SCRIPT_DIR/../.." && pwd)}"
MACOS_APP_DIR="$SCRIPT_DIR/macos-app"
DIST_DIR="$REPO_ROOT/dist/macos-app"

# ── Required env ──────────────────────────────────────────────────────────────
: "${APPLE_TEAM_ID:?Required: export APPLE_TEAM_ID=XXXXXXXXXX}"
NOTARY_KEYCHAIN_PROFILE="${NOTARY_KEYCHAIN_PROFILE:-GP_NOTARY}"
SKIP_NOTARIZE="${SKIP_NOTARIZE:-0}"

# ── Sanity checks ─────────────────────────────────────────────────────────────
bold "Guardian Posse — macOS App Build"
echo "Repo:    $REPO_ROOT"
echo "Dist:    $DIST_DIR"
echo "Team ID: $APPLE_TEAM_ID"
echo

[ "$(uname -s)" = "Darwin" ] || die "This script must be run on macOS."

command -v node   >/dev/null 2>&1 || die "Node.js not found. Install Node.js 20+."
command -v pnpm   >/dev/null 2>&1 || die "pnpm not found. Run: corepack enable && corepack prepare pnpm@latest --activate"
command -v xcrun  >/dev/null 2>&1 || die "Xcode Command Line Tools not found. Run: xcode-select --install"

# Verify the signing certificate is in the keychain
CERT_IDENTITY="Developer ID Application"
if ! security find-identity -v -p codesigning 2>/dev/null | grep -q "$CERT_IDENTITY"; then
  die "No '$CERT_IDENTITY' certificate found in Keychain Access.\nSee the Prerequisites section at the top of this script."
fi
ok "Signing certificate found"

# ── Step 0: Validate the committed iconset ───────────────────────────────────
bold "0. Validating committed Apple iconset"
bash "$SCRIPT_DIR/macos-app/validate-iconset.sh" "$SCRIPT_DIR/macos-app/assets/icon.iconset" \
  || die "Iconset validation failed — fix the errors above before building."
echo

# ── Step 1: Install Electron dependencies ────────────────────────────────────
bold "1. Installing Electron dependencies"
cd "$MACOS_APP_DIR"
npm install --legacy-peer-deps
ok "Dependencies installed"
echo

# ── Step 2: Generate the app icon (.icns) ────────────────────────────────────
bold "2. Generating app icon"
ICON_SRC="$MACOS_APP_DIR/assets/icon.png"
ICON_ICNS="$MACOS_APP_DIR/assets/icon.icns"

if [ ! -f "$ICON_SRC" ]; then
  warn "assets/icon.png not found — using a placeholder."
  warn "Replace scripts/offline/macos-app/assets/icon.png with a 1024×1024"
  warn "PNG of the Guardian Posse logo before distributing."
  # Create a minimal 1024×1024 gray PNG as a stand-in so the build succeeds
  python3 - <<'PYEOF'
import struct, zlib
def make_png(w,h,color):
    def chunk(tag,data):
        c=zlib.crc32(tag+data)&0xffffffff
        return struct.pack('>I',len(data))+tag+data+struct.pack('>I',c)
    sig=b'\x89PNG\r\n\x1a\n'
    ihdr=chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))
    raw=b''.join(b'\x00'+bytes(color)*w for _ in range(h))
    idat=chunk(b'IDAT',zlib.compress(raw))
    iend=chunk(b'IEND',b'')
    return sig+ihdr+idat+iend
import os
os.makedirs('assets',exist_ok=True)
open('assets/icon.png','wb').write(make_png(1024,1024,[30,30,46]))
PYEOF
  ok "Placeholder icon.png created"
fi

ICONSET="$MACOS_APP_DIR/assets/icon.iconset"

if command -v iconutil >/dev/null 2>&1; then
  # The iconset directory is pre-built and committed (all sizes rendered with
  # Lanczos resampling via gen-iconset.sh).  The build only runs iconutil —
  # no resampling happens here, so quality is deterministic regardless of
  # which image tools are installed on the build host.
  #
  # If you replace assets/icon.png with a new master, regenerate the iconset:
  #   bash scripts/offline/macos-app/gen-iconset.sh \
  #        scripts/offline/macos-app/assets/icon.png \
  #        scripts/offline/macos-app/assets/icon.iconset
  # then commit the updated .iconset/ files.
  if [ ! -d "$ICONSET" ]; then
    die "Pre-built iconset missing: $ICONSET\nRun gen-iconset.sh to regenerate it (see comment above)."
  fi
  iconutil -c icns "$ICONSET" -o "$ICON_ICNS"
  ok "icon.icns generated from pre-built iconset"
else
  warn "iconutil not found — skipping .icns generation (build may lack a proper app icon)"
fi
echo

# ── Step 3: Set APPLE_TEAM_ID in electron-builder config ─────────────────────
bold "3. Injecting Team ID into build config"
# electron-builder reads CSC_NAME / APPLE_TEAM_ID from the environment;
# we export them so the builder picks them up without editing the JSON.
export CSC_NAME="$CERT_IDENTITY: $(security find-identity -v -p codesigning | grep "$CERT_IDENTITY" | head -1 | awk -F'"' '{print $2}' | sed 's/'"$CERT_IDENTITY"': //')"
export APPLE_TEAM_ID
ok "CSC_NAME='$CSC_NAME'"
echo

# ── Step 4: Build the .app and .dmg (+ publish latest-mac.yml if GH_TOKEN set)
bold "4. Building .app and .dmg (electron-builder)"
info "This bundles the entire repo into the app's extraResources — may take several minutes."
cd "$MACOS_APP_DIR"

# When GH_TOKEN is present electron-builder uploads both the .dmg and the
# auto-update manifest (latest-mac.yml) to the GitHub Release so installed
# copies can discover the new version via electron-updater.
if [ -n "${GH_TOKEN:-}" ]; then
  info "GH_TOKEN found — building and publishing to GitHub Releases."
  npx electron-builder --mac dmg --config electron-builder.json --publish always
else
  warn "GH_TOKEN not set — building locally only (no GitHub publish)."
  warn "Set GH_TOKEN=ghp_... and re-run to publish the auto-update manifest."
  npx electron-builder --mac dmg --config electron-builder.json --publish never
fi
echo
ok ".dmg and latest-mac.yml built in $DIST_DIR"
echo

# ── Step 5: Notarize ──────────────────────────────────────────────────────────
if [ "$SKIP_NOTARIZE" = "1" ]; then
  warn "SKIP_NOTARIZE=1 — skipping notarization (not safe for distribution)."
else
  bold "5. Notarizing with Apple (this can take 2–10 minutes)"
  DMG_PATH="$(ls "$DIST_DIR"/*.dmg | head -1)"
  [ -f "$DMG_PATH" ] || die "No .dmg found in $DIST_DIR"
  info "Submitting $DMG_PATH …"

  xcrun notarytool submit "$DMG_PATH" \
    --keychain-profile "$NOTARY_KEYCHAIN_PROFILE" \
    --wait \
    --timeout 600

  ok "Notarization approved"
  echo

  bold "6. Stapling notarization ticket"
  xcrun stapler staple "$DMG_PATH"
  ok "Stapled: $DMG_PATH"
  echo

  bold "7. Verifying Gatekeeper"
  spctl --assess --type open --context context:primary-signature -v "$DMG_PATH" && ok "Gatekeeper: PASS"
  echo
fi

# ── Done ──────────────────────────────────────────────────────────────────────
bold "Build complete."
echo
echo "  DMG:          $(ls "$DIST_DIR"/*.dmg 2>/dev/null | head -1 || echo '(none found)')"
echo "  Update feed:  $(ls "$DIST_DIR"/latest-mac.yml 2>/dev/null | head -1 || echo '(not published — set GH_TOKEN to publish)')"
echo
echo "Distribute the .dmg — users drag Guardian Posse.app into /Applications."
echo "On first launch the app runs install.sh with a native progress window."
echo "On every subsequent launch it starts the servers and opens the app in"
echo "the default browser, with a menu-bar icon for easy access and quit."
echo
echo "Auto-update: installed copies check GitHub Releases ~10 s after launch."
echo "When a newer version is available they download it silently and show a"
echo "\"Update available — restart to install\" item in the menu-bar tray menu."
