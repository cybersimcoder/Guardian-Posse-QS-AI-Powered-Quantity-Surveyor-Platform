#!/usr/bin/env bash
# Install or verify the separately packaged Apple Silicon LSOA application.
# This script never starts the GUI, contacts a service, or claims model readiness.
set -euo pipefail

ACTION="${1:-install}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="${SOVEREIGN_REPO_ROOT:-$(cd "$SCRIPT_DIR/../.." && pwd)}"
ARCHIVE="$REPO_ROOT/desktop/lsoa-agent/release/GuardianPosse-LSOA-0.1.0-mac-arm64.zip"
APP_HOME="${LSOA_MACOS_APP_HOME:-${HOME:?HOME is required}/Applications}"
APP_PATH="$APP_HOME/Guardian Posse LSOA.app"
BIN_HOME="${LSOA_BIN_HOME:-${HOME}/.local/bin}"
LAUNCHER="$BIN_HOME/guardian-posse-lsoa"

fail() { echo "LSOA macOS installer: $*" >&2; exit 1; }
[[ "$(uname -s)" == "Darwin" && "$(uname -m)" == "arm64" ]] ||
  fail "only macOS Apple Silicon is supported."

find_app() { find "$1" -type d -name '*.app' -print -quit; }
verify_app() {
  [[ -d "$APP_PATH" ]] || fail "installed application is missing."
  local binary
  binary="$(find "$APP_PATH/Contents/MacOS" -type f -print -quit)"
  [[ -n "$binary" ]] || fail "installed native executable is missing."
  file "$binary" | grep -q 'arm64' || fail "installed executable is not arm64."
  [[ -L "$LAUNCHER" && "$(readlink "$LAUNCHER")" == "$binary" ]] ||
    fail "user launcher does not resolve to the verified application."
  echo "LSOA_DESKTOP_READY: verified macOS arm64 package, application, and user launcher."
}

case "$ACTION" in
  --verify-install|verify) verify_app ;;
  install)
    [[ -f "$ARCHIVE" ]] || fail "verified release archive is missing: $ARCHIVE"
    staging="$(mktemp -d "${TMPDIR:-/tmp}/lsoa-macos-install.XXXXXX")"
    trap 'rm -rf "$staging"' EXIT
    unzip -q "$ARCHIVE" -d "$staging"
    extracted="$(find_app "$staging")"
    [[ -n "$extracted" ]] || fail "archive does not contain an app bundle."
    binary="$(find "$extracted/Contents/MacOS" -type f -print -quit)"
    [[ -n "$binary" ]] || fail "archive native executable is missing."
    file "$binary" | grep -q 'arm64' || fail "archive executable is not arm64."
    mkdir -p "$APP_HOME" "$BIN_HOME"
    rm -rf "$APP_PATH"
    ditto "$extracted" "$APP_PATH"
    binary="$APP_PATH/Contents/MacOS/$(basename "$binary")"
    ln -sfn "$binary" "$LAUNCHER"
    chmod 700 "$APP_PATH" "$BIN_HOME"
    chmod 755 "$binary"
    verify_app
    ;;
  *) fail "usage: $0 [install|--verify-install]" ;;
esac