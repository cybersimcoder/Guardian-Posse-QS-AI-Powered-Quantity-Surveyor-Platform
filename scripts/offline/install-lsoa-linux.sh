#!/usr/bin/env bash
# Install or verify the separately packaged Guardian Posse LSOA desktop client.
# This path supports only the declared Linux x86_64 and aarch64 targets and does
# not claim that Ollama, a model, or the GUI session is currently running.
set -euo pipefail

ACTION="${1:-install}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="${SOVEREIGN_REPO_ROOT:-$(cd "$SCRIPT_DIR/../.." && pwd)}"
HOST_ARCH="$(uname -m)"
case "$HOST_ARCH" in
  x86_64) ARCH_ID=x86_64; ELECTRON_ARCH=x64; ELF_MACHINE='Advanced Micro Devices X86-64' ;;
  aarch64) ARCH_ID=aarch64; ELECTRON_ARCH=arm64; ELF_MACHINE=AArch64 ;;
  *) echo "LSOA Linux installer: unsupported Linux architecture: $HOST_ARCH" >&2; exit 1 ;;
esac
ARCHIVE="$REPO_ROOT/desktop/lsoa-agent/release/GuardianPosse-LSOA-0.1.0-linux-${ELECTRON_ARCH}.tar.gz"
DATA_HOME="${XDG_DATA_HOME:-${HOME:?HOME is required}/.local/share}"
BIN_HOME="${LSOA_BIN_HOME:-${HOME}/.local/bin}"
APP_ROOT="${LSOA_INSTALL_ROOT:-$DATA_HOME/guardian-posse/lsoa/0.1.0}"
DESKTOP_HOME="${LSOA_DESKTOP_HOME:-$DATA_HOME/applications}"
DESKTOP_FILE="$DESKTOP_HOME/guardian-posse-lsoa.desktop"
LAUNCHER="$BIN_HOME/guardian-posse-lsoa"

fail() { echo "LSOA Linux installer: $*" >&2; exit 1; }
[[ "$(uname -s)" == "Linux" ]] ||
  fail "only Linux is supported by this installer."

find_app_root() {
  local asar
  asar="$(find "$1" -type f -path '*/resources/app.asar' -print -quit)"
  [[ -n "$asar" ]] && dirname "$(dirname "$asar")"
}

exists() { [[ -e "$1" || -L "$1" ]]; }
# Reject paths needing additional Desktop Entry escaping, not ordinary spaces.
case "$LAUNCHER" in
  /*) [[ "$LAUNCHER" != *[\"\\\$\`%$'\t\r\n']* ]] || fail "unsupported characters in launcher path." ;;
  *) fail "launcher path must be absolute." ;;
esac
EXEC_LINE="Exec=\"$LAUNCHER\""

verify_install() {
  command -v readelf >/dev/null || fail "readelf (binutils) is required."
  local entry
  [[ -x "$APP_ROOT/guardian-posse-lsoa" ]] || fail "installed ${ARCH_ID} launcher is missing."
  [[ -f "$APP_ROOT/resources/app.asar" ]] || fail "installed app.asar is missing."
  LC_ALL=C readelf -h "$APP_ROOT/guardian-posse-lsoa" | grep -q "Machine:.*${ELF_MACHINE}" ||
    fail "installed launcher is not a ${ARCH_ID} ELF binary."
  [[ -L "$LAUNCHER" && "$(readlink -f "$LAUNCHER")" == "$(readlink -f "$APP_ROOT/guardian-posse-lsoa")" ]] ||
    fail "user launcher does not resolve to the verified package."
  [[ -f "$DESKTOP_FILE" ]] || fail "desktop startup entry is missing."
  entry="$(grep '^Exec=' "$DESKTOP_FILE")"
  [[ "$entry" == "$EXEC_LINE" || ( "$LAUNCHER" != *" "* && "$entry" == "Exec=$LAUNCHER" ) ]] ||
    fail "desktop entry does not match the launcher."
  echo "LSOA_DESKTOP_READY: verified Linux ${ARCH_ID} package, launcher, and desktop startup entry."
}

case "$ACTION" in
  --verify-install|verify)
    verify_install
    ;;
  install)
    for tool in node readelf tar cmp; do command -v "$tool" >/dev/null || fail "$tool is required."; done
    [[ -f "$ARCHIVE" ]] || fail "release archive is missing: $ARCHIVE"
    (cd "$REPO_ROOT" && node desktop/lsoa-agent/scripts/verify-release-hash.mjs --platform linux \
      --architecture "$ARCH_ID" --file "$ARCHIVE") || fail "archive did not match the trusted release manifest."
    staging="$(mktemp -d "${TMPDIR:-/tmp}/lsoa-linux-install.XXXXXX")"
    trap 'rm -rf "$staging"' EXIT
    tar -xzf "$ARCHIVE" -C "$staging"
    extracted="$(find_app_root "$staging")" || fail "archive is missing resources/app.asar."
    [[ -n "$extracted" && -x "$extracted/guardian-posse-lsoa" ]] ||
    fail "archive does not contain the expected runnable Electron package."
    LC_ALL=C readelf -h "$extracted/guardian-posse-lsoa" | grep -q "Machine:.*${ELF_MACHINE}" ||
      fail "archive launcher is not a ${ARCH_ID} ELF binary."
    parent="$(dirname "$APP_ROOT")"
    mkdir -p "$parent" "$BIN_HOME" "$DESKTOP_HOME"
    lock="$parent/.lsoa-install-lock"
    mkdir "$lock" || fail "another install is running or an interrupted install needs review: $lock"
    app_created=false link_created=false entry_created=false
    cleanup() {
      local status=$?
      if [[ $status != 0 ]]; then
        if $entry_created; then rm -f -- "$DESKTOP_FILE"; fi
        if $link_created; then rm -f -- "$LAUNCHER"; fi
        if $app_created; then rm -rf -- "$APP_ROOT"; fi
      fi
      rm -rf -- "$staging" "$lock"
    }
    trap cleanup EXIT
    if exists "$APP_ROOT" || exists "$LAUNCHER" || exists "$DESKTOP_FILE"; then
      if (verify_install >/dev/null) &&
        cmp -s "$APP_ROOT/guardian-posse-lsoa" "$extracted/guardian-posse-lsoa" &&
        cmp -s "$APP_ROOT/resources/app.asar" "$extracted/resources/app.asar"; then
        verify_install
        exit 0
      fi
      fail "existing app or shortcut does not match; no existing installation was replaced."
    fi
    cp -a "$extracted" "$lock/app"
    mv -T --no-clobber -- "$lock/app" "$APP_ROOT"
    [[ ! -e "$lock/app" ]] || fail "installation path became occupied."
    app_created=true
    ln -s "$APP_ROOT/guardian-posse-lsoa" "$LAUNCHER"
    link_created=true
    cat >"$lock/desktop-entry" <<EOF
[Desktop Entry]
Type=Application
Name=Guardian Posse LSOA
Comment=Local Sovereign Operator Agent
$EXEC_LINE
Terminal=false
Categories=Utility;Security;
StartupNotify=true
EOF
    chmod 700 "$APP_ROOT"
    chmod 755 "$APP_ROOT/guardian-posse-lsoa" "$lock/desktop-entry"
    (set -o noclobber; cat "$lock/desktop-entry" >"$DESKTOP_FILE")
    entry_created=true
    verify_install
    ;;
  *)
    fail "usage: $0 [install|--verify-install]"
    ;;
esac