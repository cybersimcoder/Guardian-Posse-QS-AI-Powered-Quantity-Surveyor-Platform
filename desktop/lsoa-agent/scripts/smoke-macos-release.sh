#!/usr/bin/env bash
#
# Verify a downloaded LSOA macOS release on a real Apple Silicon Mac.
#
# This is deliberately a release-acceptance check, not a development fallback:
# unsigned or non-notarized bundles fail before launch. It never reads secrets,
# calls the Guardian Hub, or modifies the user's LSOA configuration.
#
# Usage:
#   bash scripts/smoke-macos-release.sh /path/to/GuardianPosse-LSOA-*.zip
#   bash scripts/smoke-macos-release.sh --skip-launch /path/to/app

set -euo pipefail

skip_launch=false
if [[ "${1:-}" == "--skip-launch" ]]; then
  skip_launch=true
  shift
fi

input="${1:-}"
if [[ -z "$input" || ! -e "$input" ]]; then
  echo "Usage: $0 [--skip-launch] <signed-app-or-zip>" >&2
  exit 2
fi

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "FAIL: this release check must run on macOS." >&2
  exit 1
fi

if [[ "$(uname -m)" != "arm64" ]]; then
  echo "FAIL: this release check must run on Apple Silicon (arm64)." >&2
  exit 1
fi

tmp_dir="$(mktemp -d "${TMPDIR:-/tmp}/lsoa-macos-smoke.XXXXXX")"
cleanup() {
  if [[ -n "${mounted_volume:-}" ]]; then
    hdiutil detach "$mounted_volume" -quiet >/dev/null 2>&1 || true
  fi
  rm -rf "$tmp_dir"
}
trap cleanup EXIT

app_path="$input"
if [[ "$input" == *.zip ]]; then
  unzip -q "$input" -d "$tmp_dir/unpacked"
  app_path="$(find "$tmp_dir/unpacked" -type d -name '*.app' -print -quit)"
elif [[ "$input" == *.dmg ]]; then
  mounted_volume="$tmp_dir/volume"
  mkdir -p "$mounted_volume"
  hdiutil attach "$input" -nobrowse -readonly -mountpoint "$mounted_volume" >/dev/null
  app_path="$(find "$mounted_volume" -type d -name '*.app' -print -quit)"
fi

if [[ -z "$app_path" || ! -d "$app_path" ]]; then
  echo "FAIL: no .app bundle found in $input." >&2
  exit 1
fi

info_plist="$app_path/Contents/Info.plist"
if [[ ! -f "$info_plist" ]]; then
  echo "FAIL: missing Contents/Info.plist." >&2
  exit 1
fi

bundle_id="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$info_plist")"
if [[ "$bundle_id" != "com.guardianposse.lsoa" ]]; then
  echo "FAIL: unexpected bundle identifier: $bundle_id" >&2
  exit 1
fi

binary_path=""
for candidate in "$app_path"/Contents/MacOS/*; do
  if [[ -f "$candidate" ]]; then
    binary_path="$candidate"
    break
  fi
done
if [[ -z "$binary_path" ]]; then
  echo "FAIL: no native executable found in the app bundle." >&2
  exit 1
fi
if ! file "$binary_path" | grep -q 'arm64'; then
  echo "FAIL: the native executable is not arm64: $binary_path" >&2
  exit 1
fi

echo "Checking code signature..."
codesign --verify --deep --strict --verbose=2 "$app_path"

echo "Checking Gatekeeper assessment..."
spctl --assess --type execute --verbose=4 "$app_path"

echo "Checking notarization ticket..."
xcrun stapler validate "$app_path"

if [[ "$skip_launch" == false ]]; then
  app_name="$(basename "$app_path" .app)"
  executable_name="$(basename "$binary_path")"
  open "$app_path"
  found_pid=""
  for _ in {1..15}; do
    found_pid="$(pgrep -x "$executable_name" | head -n 1 || true)"
    [[ -n "$found_pid" ]] && break
    sleep 1
  done
  if [[ -z "$found_pid" ]]; then
    echo "FAIL: $app_name did not launch within 15 seconds." >&2
    exit 1
  fi
  osascript -e "tell application \"$app_name\" to quit" >/dev/null 2>&1 || true
fi

echo "PASS: signed, notarized, arm64 LSOA release accepted."