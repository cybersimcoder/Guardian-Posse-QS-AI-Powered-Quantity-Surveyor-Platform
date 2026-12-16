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
#  8. To publish the signed release artifact: a GitHub Personal Access Token
#     with "repo" scope stored as GH_TOKEN in the environment:
#       export GH_TOKEN=ghp_...
#     electron-builder reads this token to upload the .dmg to the GitHub
#     Release. The app never self-downloads it.
#     Without GH_TOKEN the .dmg is built locally but not published.
# ─────────────────────────────────────────────────────────────────────────────
# Environment variables (override on the command line or export before running)
# ─────────────────────────────────────────────────────────────────────────────
#   APPLE_TEAM_ID        Your 10-character Apple Developer Team ID (required)
#   NOTARY_KEYCHAIN_PROFILE  Keychain profile name set via notarytool store-credentials
#                        (default: GP_NOTARY)
#   SKIP_NOTARIZE        Set to 1 only with ALLOW_UNVERIFIED_LOCAL_BUILD=1 for
#                        explicit local QA; it can never publish a release.
#   GH_TOKEN             GitHub Personal Access Token (repo scope) used by
#                        electron-builder to publish the signed .dmg to GitHub
#                        Releases. Omit to skip publishing.
#   REPO_ROOT            Path to repo root (default: auto-detected)
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

# The app-only mode is deliberately dispatched before ANY legacy DMG setup,
# environment checks, package installation, icon generation or publishing.
if [[ "${1:-}" == "--app-only" ]]; then
  shift
  exec python3 "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/core-release/build_mac_hub_app.py" "$@"
fi
if (($#)); then
  printf 'STOP: unsupported option; use --app-only or the documented legacy DMG flow\n' >&2
  exit 2
fi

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
BUILD_MARKER="$(mktemp "${TMPDIR:-/tmp}/gp-macos-build-marker.XXXXXX")"
trap 'rm -f "$BUILD_MARKER"' EXIT

# ── Required env ──────────────────────────────────────────────────────────────
: "${APPLE_TEAM_ID:?Required: export APPLE_TEAM_ID=XXXXXXXXXX}"
NOTARY_KEYCHAIN_PROFILE="${NOTARY_KEYCHAIN_PROFILE:-GP_NOTARY}"
SKIP_NOTARIZE="${SKIP_NOTARIZE:-0}"
RELEASE_TAG="${GP_RELEASE_TAG:-${GITHUB_REF_NAME:-}}"
PUBLISH_RELEASE=0

# ── Sanity checks ─────────────────────────────────────────────────────────────
bold "Guardian Posse — macOS App Build"
echo "Repo:    $REPO_ROOT"
echo "Dist:    $DIST_DIR"
echo "Team ID: $APPLE_TEAM_ID"
echo

[ "$(uname -s)" = "Darwin" ] || die "This script must be run on macOS."
[ "$(uname -m)" = "arm64" ] || die "Legacy macOS package release is Apple Silicon-only (arm64)."
if [ "$SKIP_NOTARIZE" = "1" ] && [ "${ALLOW_UNVERIFIED_LOCAL_BUILD:-0}" != "1" ]; then
  die "SKIP_NOTARIZE=1 requires ALLOW_UNVERIFIED_LOCAL_BUILD=1 and is never distributable."
fi

command -v node   >/dev/null 2>&1 || die "Node.js not found. Install Node.js 20+."
command -v pnpm   >/dev/null 2>&1 || die "pnpm not found. Run: corepack enable && corepack prepare pnpm@latest --activate"
command -v xcrun  >/dev/null 2>&1 || die "Xcode Command Line Tools not found. Run: xcode-select --install"

# Verify the signing certificate is in the keychain
CERT_IDENTITY="Developer ID Application"
if ! security find-identity -v -p codesigning 2>/dev/null | grep -q "$CERT_IDENTITY"; then
  die "No '$CERT_IDENTITY' certificate found in Keychain Access.\nSee the Prerequisites section at the top of this script."
fi
ok "Signing certificate found"
# electron-builder selects the certificate type itself and rejects a CSC_NAME that keeps the "Developer ID Application:" prefix.
export CSC_NAME="$(security find-identity -v -p codesigning | grep "$CERT_IDENTITY" | head -1 | awk -F'"' '{print $2}' | sed 's/^'"$CERT_IDENTITY"': //')"
[ -n "$CSC_NAME" ] || die "Could not read the Developer ID Application identity name from the Keychain."
export APPLE_TEAM_ID
ok "CSC_NAME='$CSC_NAME'"

# ── Step 0: Validate the committed iconset ───────────────────────────────────
bold "0. Validating committed Apple iconset"
bash "$SCRIPT_DIR/macos-app/validate-iconset.sh" "$SCRIPT_DIR/macos-app/assets/icon.iconset" \
  || die "Iconset validation failed — fix the errors above before building."
echo

# ── Step 1: Install Electron dependencies ────────────────────────────────────
bold "1. Installing Electron dependencies"
cd "$MACOS_APP_DIR"
touch "$BUILD_MARKER"
pnpm install --frozen-lockfile
pnpm run release-gate
ok "Pinned dependencies and release gate passed"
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

# ── Step 4: Build the signed Apple Silicon .app and .dmg
bold "4. Building .app and .dmg (electron-builder)"
info "This bundles the entire repo into the app's extraResources — may take several minutes."
cd "$MACOS_APP_DIR"

# When GH_TOKEN is present electron-builder uploads the signed, notarized arm64
# release artifacts to GitHub. The desktop app does not self-download updates:
# operators explicitly obtain the reviewed DMG from the pinned release page.
if [ -n "${GH_TOKEN:-}" ]; then
  [ -n "$RELEASE_TAG" ] || die "GH_TOKEN requires GP_RELEASE_TAG (or GITHUB_REF_NAME) so only the validated artifact is uploaded."
  PUBLISH_RELEASE=1
  info "GH_TOKEN found — building locally; upload occurs only after notarization validation."
  [ "$SKIP_NOTARIZE" = "0" ] || die "SKIP_NOTARIZE=1 cannot publish a release."
  npx electron-builder --mac dmg --arm64 --config electron-builder.json --publish never
else
  warn "GH_TOKEN not set — building locally only (no GitHub publish)."
  warn "Set GH_TOKEN=ghp_... and re-run to publish the signed release artifact."
  npx electron-builder --mac dmg --arm64 --config electron-builder.json --publish never
fi
echo
NEW_APP_PATHS=()
while IFS= read -r app_path; do
  NEW_APP_PATHS+=("$app_path")
done < <(find "$DIST_DIR" -type d -name '*.app' -newer "$BUILD_MARKER" -prune -print)
[ "${#NEW_APP_PATHS[@]}" -eq 1 ] \
  || die "Expected exactly one app bundle created by this build; found ${#NEW_APP_PATHS[@]}."
APP_PATH="${NEW_APP_PATHS[0]}"

# The legacy DMG contains a source snapshot, not a Mac Hub release. Refuse a
# stale snapshot of the Hub credential path or any bundled local identities.
PACKAGED_ROOT="$APP_PATH/Contents/Resources/app"
for source in \
  scripts/offline/install-mac-hub.sh \
  scripts/offline/configure-mac-hub-power.cjs \
  scripts/offline/lib/mac-hub-power-profile.sh \
  scripts/offline/lib/hub-platform-sources.sh \
  scripts/offline/start.sh \
  scripts/offline/mac-owner-access.mjs \
  artifacts/api-server/src/lib/macOwnerProtocol.cjs \
  artifacts/api-server/src/lib/macOwnerAccess.ts \
  artifacts/api-server/src/routes/mac-owner-auth.ts \
  artifacts/guardian-qs/scripts/build-production.mjs \
  lib/api-client-react/src/local-operator.ts \
  lib/api-client-react/src/local-operator-gate.ts \
  scripts/offline/collect-hub-pi1-operations.mjs \
  scripts/offline/provision-nucleus-credentials.mjs \
  scripts/offline/check-mac-nucleus-identities.mjs \
  lib/nucleus-sdk/src/privateKeyStorage.ts \
  lib/nucleus-sdk/src/bin/nucleus-field.ts; do
  [ -f "$PACKAGED_ROOT/$source" ] && cmp -s "$REPO_ROOT/$source" "$PACKAGED_ROOT/$source" \
    || die "Packaged Mac source is missing or stale: $source"
done
[ ! -e "$PACKAGED_ROOT/.nucleus" ] ||
  die "Refusing Mac package containing local Nucleus identity or codebook state"
[ ! -e "$PACKAGED_ROOT/.guardian-posse" ] ||
  die "Refusing Mac package containing local installation state"

NEW_DMG_PATHS=()
while IFS= read -r dmg_path; do
  NEW_DMG_PATHS+=("$dmg_path")
done < <(find "$DIST_DIR" -maxdepth 1 -type f -name '*.dmg' -newer "$BUILD_MARKER" -print)
[ "${#NEW_DMG_PATHS[@]}" -eq 1 ] \
  || die "Expected exactly one DMG created by this build; found ${#NEW_DMG_PATHS[@]}."
DMG_PATH="${NEW_DMG_PATHS[0]}"

codesign --verify --deep --strict --verbose=2 "$APP_PATH"
APP_EXECUTABLE="$(find "$APP_PATH/Contents/MacOS" -maxdepth 1 -type f -print -quit)"
[ -n "$APP_EXECUTABLE" ] || die "No macOS executable found in $APP_PATH"
APP_ARCHITECTURES="$(lipo -archs "$APP_EXECUTABLE" | xargs)"
[ "$APP_ARCHITECTURES" = "arm64" ] \
  || die "Refusing non-arm64-only app bundle ($APP_ARCHITECTURES): $APP_EXECUTABLE"
ok "Signed Apple Silicon app verified"
echo

# ── Step 5: Notarize ──────────────────────────────────────────────────────────
if [ "$SKIP_NOTARIZE" = "1" ]; then
  warn "SKIP_NOTARIZE=1 — skipping notarization (not safe for distribution)."
else
  bold "5. Notarizing with Apple (this can take 2–10 minutes)"
  info "Submitting $DMG_PATH …"

  NOTARY_OUTPUT="$(xcrun notarytool submit "$DMG_PATH" \
    --keychain-profile "$NOTARY_KEYCHAIN_PROFILE" \
    --wait \
    --timeout 600 2>&1)" || { printf '%s\n' "$NOTARY_OUTPUT"; die "Notarization submission failed."; }
  printf '%s\n' "$NOTARY_OUTPUT"
  NOTARY_ID="$(printf '%s\n' "$NOTARY_OUTPUT" | awk '/^ *id:/ {print $2; exit}')"
  NOTARY_STATUS="$(printf '%s\n' "$NOTARY_OUTPUT" | awk '/^ *status:/ {print $2}' | tail -1)"
  [ "$NOTARY_STATUS" = "Accepted" ] \
    || die "Notarization status is '${NOTARY_STATUS:-unknown}', not Accepted. Run: xcrun notarytool log ${NOTARY_ID:-<id>} --keychain-profile $NOTARY_KEYCHAIN_PROFILE"

  ok "Notarization approved"
  echo

  bold "6. Stapling notarization ticket"
  xcrun stapler staple "$DMG_PATH"
  ok "Stapled: $DMG_PATH"
  echo

  bold "7. Verifying notarization and Gatekeeper"
  xcrun stapler validate "$DMG_PATH"
  spctl --assess --type open --context context:primary-signature -v "$DMG_PATH" && ok "Gatekeeper: PASS"
  bash "$MACOS_APP_DIR/smoke-macos-release.sh" --skip-launch "$DMG_PATH"
  if [ "$PUBLISH_RELEASE" = "1" ]; then
    command -v gh >/dev/null 2>&1 || die "GitHub CLI (gh) is required to upload the validated release artifact."
    gh release upload "$RELEASE_TAG" "$DMG_PATH" --clobber
    ok "Validated notarized DMG uploaded to GitHub Release $RELEASE_TAG"
  fi
  echo
fi

# ── Done ──────────────────────────────────────────────────────────────────────
bold "Build complete."
echo
echo "  DMG:          $DMG_PATH"
echo "  Release source: https://github.com/kojie-works/guardian-posse/releases"
echo
echo "Distribute the .dmg — users drag Guardian Posse.app into /Applications."
echo "On first launch the app runs install.sh with a native progress window."
echo "On every subsequent launch it starts the servers and opens the app in"
echo "the default browser, with a menu-bar icon for easy access and quit."
echo
echo "Updates: installed copies never self-download or self-install. Use the"
echo "menu-bar \"Check for signed update…\" item to open the pinned release page,"
echo "then verify the signed/notarized Apple Silicon artifact before installing."
