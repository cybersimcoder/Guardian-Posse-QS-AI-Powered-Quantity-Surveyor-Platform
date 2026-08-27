#!/usr/bin/env bash
# Install or verify the separately packaged Guardian Posse LSOA desktop client.
# This path is Linux x86_64 only and does not claim that Ollama, a model, or the
# GUI session is currently running.
set -euo pipefail

ACTION="${1:-install}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="${SOVEREIGN_REPO_ROOT:-$(cd "$SCRIPT_DIR/../.." && pwd)}"
ARCHIVE="$REPO_ROOT/desktop/lsoa-agent/release/GuardianPosse-LSOA-0.1.0-linux-x64.tar.gz"
DATA_HOME="${XDG_DATA_HOME:-${HOME:?HOME is required}/.local/share}"
BIN_HOME="${LSOA_BIN_HOME:-${HOME}/.local/bin}"
APP_ROOT="${LSOA_INSTALL_ROOT:-$DATA_HOME/guardian-posse/lsoa/0.1.0}"
DESKTOP_HOME="${LSOA_DESKTOP_HOME:-$DATA_HOME/applications}"
DESKTOP_FILE="$DESKTOP_HOME/guardian-posse-lsoa.desktop"
LAUNCHER="$BIN_HOME/guardian-posse-lsoa"

fail() { echo "LSOA Linux installer: $*" >&2; exit 1; }
[[ "$(uname -s)" == "Linux" && "$(uname -m)" == "x86_64" ]] ||
  fail "only Linux x86_64 is supported; Linux arm64 and Windows are not declared."

find_app_root() {
  find "$1" -type f -path '*/resources/app.asar' -print -quit | xargs -r dirname | xargs -r dirname
}

verify_install() {
  [[ -x "$APP_ROOT/guardian-posse-lsoa" ]] || fail "installed x86_64 launcher is missing."
  [[ -f "$APP_ROOT/resources/app.asar" ]] || fail "installed app.asar is missing."
  readelf -h "$APP_ROOT/guardian-posse-lsoa" | grep -q 'Machine:.*Advanced Micro Devices X86-64' ||
    fail "installed launcher is not an x86_64 ELF binary."
  [[ -L "$LAUNCHER" && "$(readlink -f "$LAUNCHER")" == "$(readlink -f "$APP_ROOT/guardian-posse-lsoa")" ]] ||
    fail "user launcher does not resolve to the verified package."
  [[ -f "$DESKTOP_FILE" ]] || fail "desktop startup entry is missing."
  grep -Fq "Exec=$LAUNCHER" "$DESKTOP_FILE" || fail "desktop startup entry points at an unexpected launcher."
  echo "LSOA_DESKTOP_READY: verified Linux x86_64 package, launcher, and desktop startup entry."
}

case "$ACTION" in
  --verify-install|verify)
    verify_install
    ;;
  install)
    [[ -f "$ARCHIVE" ]] || fail "verified release archive is missing: $ARCHIVE"
    staging="$(mktemp -d "${TMPDIR:-/tmp}/lsoa-linux-install.XXXXXX")"
    trap 'rm -rf "$staging"' EXIT
    tar -xzf "$ARCHIVE" -C "$staging"
    extracted="$(find_app_root "$staging")"
    [[ -n "$extracted" && -x "$extracted/guardian-posse-lsoa" ]] ||
      fail "archive does not contain the expected runnable Electron package."
    readelf -h "$extracted/guardian-posse-lsoa" | grep -q 'Machine:.*Advanced Micro Devices X86-64' ||
      fail "archive launcher is not an x86_64 ELF binary."
    parent="$(dirname "$APP_ROOT")"
    candidate="$parent/.0.1.0.candidate.$$"
    mkdir -p "$parent" "$BIN_HOME" "$DESKTOP_HOME"
    rm -rf "$candidate"
    cp -a "$extracted" "$candidate"
    rm -rf "$APP_ROOT"
    mv "$candidate" "$APP_ROOT"
    ln -sfn "$APP_ROOT/guardian-posse-lsoa" "$LAUNCHER"
    cat >"$DESKTOP_FILE" <<EOF
[Desktop Entry]
Type=Application
Name=Guardian Posse LSOA
Comment=Local Sovereign Operator Agent
Exec=$LAUNCHER
Terminal=false
Categories=Utility;Security;
StartupNotify=true
EOF
    chmod 700 "$APP_ROOT" "$BIN_HOME"
    chmod 755 "$APP_ROOT/guardian-posse-lsoa" "$DESKTOP_FILE"
    verify_install
    ;;
  *)
    fail "usage: $0 [install|--verify-install]"
    ;;
esac