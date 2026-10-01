#!/usr/bin/env bash
# Install or verify the separately packaged Apple Silicon LSOA application.
# This script never starts the GUI, contacts a service, or claims model readiness.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="${SOVEREIGN_REPO_ROOT:-$(cd "$SCRIPT_DIR/../.." && pwd)}"
DEFAULT_ARCHIVE="$REPO_ROOT/desktop/lsoa-agent/release/GuardianPosse-LSOA-0.1.0-mac-arm64.zip"
ARCHIVE="$DEFAULT_ARCHIVE"
SHA256_FILE=""
ACTION="install"
APP_HOME="${LSOA_MACOS_APP_HOME:-${HOME:?HOME is required}/Applications}"
APP_PATH="$APP_HOME/Guardian Posse LSOA.app"
BIN_HOME="${LSOA_BIN_HOME:-${HOME}/.local/bin}"
LAUNCHER="$BIN_HOME/guardian-posse-lsoa"
ZIP_VALIDATOR="$SCRIPT_DIR/validate-lsoa-macos-zip.py"

fail() { echo "LSOA macOS installer: $*" >&2; exit 1; }
usage() {
  cat <<EOF
Usage:
  $0 install --sha256-file TRUSTED-SHA256SUMS.txt [--archive FILE]
  $0 --verify-install
  $0 --help

The default live-install archive is:
  $DEFAULT_ARCHIVE

Install requires a SHA-256SUMS-format file supplied through a trusted channel
independent of the archive. A checksum file shipped beside the archive is not
an authenticity source. This installer also requires Apple's codesign, Gatekeeper
(spctl), and stapled-notarization checks to pass for the extracted app before
replacing an existing installation. Python 3 is required for ZIP link/path
validation. It is not an offline trust bootstrap: use a
trusted checksum source and an Apple-notarized arm64 release.
EOF
}

while (($#)); do
  case "$1" in
    install) ACTION=install; shift ;;
    --verify-install|verify) ACTION=verify; shift ;;
    --archive)
      (($# >= 2)) || fail "--archive requires a path."
      ARCHIVE="$2"; shift 2 ;;
    --sha256-file)
      (($# >= 2)) || fail "--sha256-file requires a path."
      SHA256_FILE="$2"; shift 2 ;;
    --help|-h) usage; exit 0 ;;
    *) fail "unknown argument: $1 (use --help for usage)" ;;
  esac
done

[[ "$(uname -s)" == "Darwin" && "$(uname -m)" == "arm64" ]] ||
  fail "only macOS Apple Silicon is supported."

find_executable() {
  local app="$1" binary_list
  [[ -d "$app/Contents/MacOS" ]] || return 1
  binary_list="$(find "$app/Contents/MacOS" -type f -print)" || return 1
  [[ -n "$binary_list" && "$binary_list" != *$'\n'* ]] || return 1
  printf '%s\n' "$binary_list"
}

check_native_app() {
  local app="$1" binary architectures link_count native_file native_count=0 description
  [[ -d "$app" && ! -L "$app" ]] || fail "application bundle is missing or is a symlink."
  link_count="$(python3 "$ZIP_VALIDATOR" --validate-tree "$app")" ||
    fail "application contains an unsafe path or symlink graph."
  binary="$(find_executable "$app")" || fail "application bundle must contain exactly one regular native executable."
  while IFS= read -r native_file; do
    description="$(file "$native_file")" || fail "could not inspect an application file type."
    [[ "$description" == *Mach-O* ]] || continue
    native_count=$((native_count + 1))
    architectures="$(lipo -archs "$native_file")" ||
      fail "could not inspect a Mach-O architecture in the application."
    [[ "$(printf '%s' "$architectures" | xargs)" == "arm64" ]] ||
      fail "application contains a non-arm64 or universal Mach-O: $native_file ($architectures)."
  done < <(find "$app" -type f -print)
  [[ "$native_count" -gt 0 ]] || fail "application contains no Mach-O executable."
  codesign --verify --deep --strict --verbose=2 "$app" ||
    fail "Apple code-signature verification failed."
  spctl --assess --type execute --verbose=4 "$app" ||
    fail "Gatekeeper rejected the application."
  xcrun stapler validate "$app" >/dev/null ||
    fail "application has no valid stapled notarization ticket."
  [[ "$link_count" =~ ^[0-9]+$ ]] || fail "could not verify application symlink count."
  printf '%s\n' "$binary"
}

verify_install() {
  [[ -d "$APP_PATH" ]] || fail "installed application is missing."
  local binary
  binary="$(check_native_app "$APP_PATH")"
  [[ -L "$LAUNCHER" && "$(readlink "$LAUNCHER")" == "$binary" ]] ||
    fail "user launcher does not resolve to the verified application."
  echo "LSOA_DESKTOP_READY: verified macOS arm64 signed and notarized application and user launcher."
}

ensure_user_directory() {
  local directory="$1" absolute component current owner uid
  [[ "$directory" == /* ]] || directory="$(pwd)/$directory"
  absolute="${directory%/}"
  [[ -n "$absolute" ]] || absolute="/"
  local -a components
  IFS='/' read -r -a components <<<"${absolute#/}"
  current=""
  for component in "${components[@]}"; do
    [[ -n "$component" ]] || continue
    [[ "$component" != "." && "$component" != ".." ]] ||
      fail "install directory contains a dot or parent component: $directory"
    current="$current/$component"
    [[ ! -L "$current" ]] || fail "install directory has a symlink component: $current"
  done
  [[ ! -L "$absolute" ]] || fail "install directory is a symlink: $absolute"
  mkdir -p "$absolute" || fail "cannot create install directory: $absolute"
  [[ -d "$absolute" && ! -L "$absolute" ]] ||
    fail "install directory is not a real directory: $absolute"
  owner="$(stat -f '%u' "$absolute")" || fail "cannot inspect install directory ownership: $absolute"
  uid="$(id -u)"
  [[ "$owner" == "$uid" ]] || fail "install directory is not owned by this user: $absolute"
}

if [[ "$ACTION" == verify ]]; then
  verify_install
  exit 0
fi

[[ -n "$SHA256_FILE" && -f "$SHA256_FILE" ]] ||
  fail "install requires --sha256-file from a trusted source independent of the archive."
[[ -f "$ARCHIVE" && ! -L "$ARCHIVE" ]] ||
  fail "release archive is missing or is a symlink: $ARCHIVE"

expected_count="$(awk -v target="$(basename "$ARCHIVE")" \
  '$2 == target || $2 == "*" target { print $1 }' "$SHA256_FILE" | wc -l | tr -d ' ')"
[[ "$expected_count" == "1" ]] ||
  fail "checksum file must contain exactly one SHA-256 entry for $(basename "$ARCHIVE")."
expected="$(awk -v target="$(basename "$ARCHIVE")" \
  '$2 == target || $2 == "*" target { print $1 }' "$SHA256_FILE")"
[[ "$expected" =~ ^[[:xdigit:]]{64}$ ]] ||
  fail "checksum file contains an invalid SHA-256 digest for the archive."
staging="$(mktemp -d "${TMPDIR:-/tmp}/lsoa-macos-install.XXXXXX")"
candidate=""
launcher_candidate=""
app_backup=""
launcher_backup=""
app_activated=0
launcher_activated=0
transaction_committed=0
cleanup() {
  local status=$?
  trap - EXIT
  set +e
  if [[ "$transaction_committed" != 1 ]]; then
    if [[ "$app_activated" == 1 ]]; then rm -rf "$APP_PATH"; fi
    if [[ -n "$app_backup" && ( -e "$app_backup" || -L "$app_backup" ) ]]; then
      if [[ -e "$APP_PATH" || -L "$APP_PATH" ]]; then rm -rf "$APP_PATH"; fi
      mv "$app_backup" "$APP_PATH"
    fi
    if [[ "$launcher_activated" == 1 ]]; then rm -f "$LAUNCHER"; fi
    if [[ -n "$launcher_backup" && ( -e "$launcher_backup" || -L "$launcher_backup" ) ]]; then
      if [[ -e "$LAUNCHER" || -L "$LAUNCHER" ]]; then rm -f "$LAUNCHER"; fi
      mv "$launcher_backup" "$LAUNCHER"
    fi
  else
    [[ -z "$app_backup" ]] || rm -rf "$app_backup"
    [[ -z "$launcher_backup" ]] || rm -f "$launcher_backup"
  fi
  [[ -z "$candidate" ]] || rm -rf "$candidate"
  [[ -z "$launcher_candidate" ]] || rm -f "$launcher_candidate"
  rm -rf "$staging"
  exit "$status"
}
trap cleanup EXIT

verified_archive="$staging/release.zip"
cp "$ARCHIVE" "$verified_archive" || fail "could not stage the release archive."
actual="$(shasum -a 256 "$verified_archive" | awk '{print $1}' | tr '[:upper:]' '[:lower:]')"
expected="$(printf '%s' "$expected" | tr '[:upper:]' '[:lower:]')"
[[ "$actual" == "$expected" ]] ||
  fail "archive SHA-256 does not match the independently supplied checksum."

archive_validation="$(python3 "$ZIP_VALIDATOR" --validate-archive "$verified_archive")" ||
  fail "release ZIP paths, file types, or symlink graph failed validation."
IFS=$'\t' read -r app_root archive_link_count <<<"$archive_validation"
[[ -n "$app_root" && "$archive_link_count" =~ ^[0-9]+$ ]] ||
  fail "release ZIP validation returned an invalid application root."
mkdir -p "$staging/extracted"
ditto -x -k "$verified_archive" "$staging/extracted" ||
  fail "safe macOS ZIP extraction failed."
extracted="$staging/extracted/$app_root"
[[ -d "$extracted" && ! -L "$extracted" ]] ||
  fail "archive does not contain the expected application bundle."
extracted_link_count="$(python3 "$ZIP_VALIDATOR" --validate-tree "$extracted")" ||
  fail "extracted app contains an unsafe path or symlink graph."
[[ "$extracted_link_count" == "$archive_link_count" ]] ||
  fail "extraction changed the application symlink count."
check_native_app "$extracted" >/dev/null

# Prepare and validate both new paths before touching either installed path.
ensure_user_directory "$APP_HOME"
ensure_user_directory "$BIN_HOME"
candidate="$APP_HOME/.Guardian Posse LSOA.candidate.$$.app"
[[ ! -e "$candidate" ]] || fail "installation candidate path already exists."
ditto "$extracted" "$candidate" || fail "could not stage the application for installation."
candidate_link_count="$(python3 "$ZIP_VALIDATOR" --validate-tree "$candidate")" ||
  fail "staged candidate contains an unsafe path or symlink graph."
[[ "$candidate_link_count" == "$extracted_link_count" ]] ||
  fail "staging changed the application symlink count."
check_native_app "$candidate" >/dev/null

binary="$APP_PATH/Contents/MacOS/$(basename "$(find_executable "$candidate")")"
launcher_candidate="$BIN_HOME/.guardian-posse-lsoa.$$.candidate"
[[ ! -e "$launcher_candidate" && ! -L "$launcher_candidate" ]] ||
  fail "launcher candidate path already exists."
ln -s "$binary" "$launcher_candidate" || fail "could not prepare the user launcher."
if [[ -e "$LAUNCHER" || -L "$LAUNCHER" ]]; then
  [[ -f "$LAUNCHER" || -L "$LAUNCHER" ]] ||
    fail "refusing to replace a non-file launcher path."
fi

if [[ -e "$APP_PATH" || -L "$APP_PATH" ]]; then
  app_backup="$APP_HOME/.Guardian Posse LSOA.backup.$$.app"
  [[ ! -e "$app_backup" && ! -L "$app_backup" ]] || fail "installation backup path already exists."
  mv "$APP_PATH" "$app_backup" || fail "could not preserve the existing application."
fi
if [[ -e "$LAUNCHER" || -L "$LAUNCHER" ]]; then
  launcher_backup="$BIN_HOME/.guardian-posse-lsoa.$$.backup"
  [[ ! -e "$launcher_backup" && ! -L "$launcher_backup" ]] || fail "launcher backup path already exists."
  mv "$LAUNCHER" "$launcher_backup" || fail "could not preserve the existing user launcher."
fi
mv "$candidate" "$APP_PATH" || fail "could not activate the validated application."
candidate=""
app_activated=1
mv "$launcher_candidate" "$LAUNCHER" || fail "could not activate the user launcher."
launcher_candidate=""
launcher_activated=1
verify_install
transaction_committed=1