#!/usr/bin/env bash
# Clean Apple Silicon acceptance check for the legacy Offline Edition DMG.
# Requires only macOS validation tools; it does not read application, admin,
# Apple ID, or notarization credentials.
set -euo pipefail

SKIP_LAUNCH=0
if [[ "${1:-}" == "--skip-launch" ]]; then
  SKIP_LAUNCH=1
  shift
fi
DMG_PATH="${1:-}"

die() { printf 'RELEASE ACCEPTANCE FAILED: %s\n' "$*" >&2; exit 1; }
[[ "$(uname -s)" == "Darwin" ]] || die "Run on macOS."
[[ "$(uname -m)" == "arm64" ]] || die "Run on an Apple Silicon Mac."
[[ -n "$DMG_PATH" && -f "$DMG_PATH" && "$DMG_PATH" == *.dmg ]] || die "Usage: $0 [--skip-launch] <release.dmg>"

MOUNT="$(mktemp -d /tmp/gp-offline-release.XXXXXX)"
cleanup() {
  hdiutil detach "$MOUNT" -quiet 2>/dev/null || true
  rmdir "$MOUNT" 2>/dev/null || true
}
trap cleanup EXIT

xcrun stapler validate "$DMG_PATH"
spctl --assess --type open --context context:primary-signature -v "$DMG_PATH"
hdiutil attach -nobrowse -readonly -mountpoint "$MOUNT" "$DMG_PATH" >/dev/null
APP_PATH="$(find "$MOUNT" -maxdepth 1 -type d -name '*.app' -print -quit)"
[[ -n "$APP_PATH" ]] || die "DMG contains no application bundle."
codesign --verify --deep --strict --verbose=2 "$APP_PATH"
spctl --assess --type execute --verbose=4 "$APP_PATH"
APP_EXECUTABLE="$(find "$APP_PATH/Contents/MacOS" -maxdepth 1 -type f -print -quit)"
[[ -n "$APP_EXECUTABLE" ]] || die "Application bundle contains no executable."
APP_ARCHITECTURES="$(lipo -archs "$APP_EXECUTABLE" | xargs)"
[[ "$APP_ARCHITECTURES" == "arm64" ]] || die "Application executable is not arm64-only: ${APP_ARCHITECTURES}."

if [[ "$SKIP_LAUNCH" -eq 0 ]]; then
  open -W "$APP_PATH"
fi
printf 'PASS: signed, notarized Guardian Posse Offline Edition arm64 DMG accepted.\n'