#!/usr/bin/env bash
# Synthetic command-shim tests only; these do not establish native macOS acceptance.
set -euo pipefail

SCRIPT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/install-lsoa-macos.sh"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
MOCK_BIN="$TMP/mock-bin"
mkdir -p "$MOCK_BIN"
CHECKSUM=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa

cat >"$MOCK_BIN/uname" <<'MOCK'
#!/usr/bin/env bash
case "${1:-}" in
  -s) echo Darwin ;;
  -m) echo arm64 ;;
  *) exit 1 ;;
esac
MOCK
cat >"$MOCK_BIN/shasum" <<'MOCK'
#!/usr/bin/env bash
printf '%s  %s\n' "${MOCK_ARCHIVE_HASH:-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa}" "$2"
MOCK
cat >"$MOCK_BIN/codesign" <<'MOCK'
#!/usr/bin/env bash
[[ "${MOCK_CODESIGN_FAIL:-0}" != 1 ]]
MOCK
cat >"$MOCK_BIN/spctl" <<'MOCK'
#!/usr/bin/env bash
[[ "${MOCK_SPCTL_FAIL:-0}" != 1 ]]
MOCK
cat >"$MOCK_BIN/xcrun" <<'MOCK'
#!/usr/bin/env bash
[[ "${MOCK_STAPLER_FAIL:-0}" != 1 ]]
MOCK
cat >"$MOCK_BIN/stat" <<'MOCK'
#!/usr/bin/env bash
[[ "$1" == "-f" && "$2" == "%u" ]] || exit 1
id -u
MOCK
cat >"$MOCK_BIN/ln" <<'MOCK'
#!/usr/bin/env bash
[[ "${MOCK_LN_FAIL:-0}" != 1 ]] || exit 1
command -p ln "$@"
MOCK
cat >"$MOCK_BIN/mv" <<'MOCK'
#!/usr/bin/env bash
if [[ "${MOCK_MV_FAIL_APP:-0}" == 1 &&
      "$1" == */.Guardian\ Posse\ LSOA.candidate.*.app &&
      "$2" == */Guardian\ Posse\ LSOA.app ]]; then
  exit 1
fi
if [[ "${MOCK_MV_FAIL_LAUNCHER:-0}" == 1 &&
      "$1" == */.guardian-posse-lsoa.*.candidate &&
      "$2" == */guardian-posse-lsoa ]]; then
  exit 1
fi
command -p mv "$@"
MOCK
cat >"$MOCK_BIN/readlink" <<'MOCK'
#!/usr/bin/env bash
[[ "${MOCK_FINAL_VERIFY_FAIL:-0}" != 1 ]] || exit 1
command -p readlink "$@"
MOCK
cat >"$MOCK_BIN/lipo" <<'MOCK'
#!/usr/bin/env bash
[[ "${MOCK_ARCH_FAIL:-0}" != 1 ]] || { echo 'x86_64 arm64'; exit 0; }
echo arm64
MOCK
cat >"$MOCK_BIN/file" <<'MOCK'
#!/usr/bin/env bash
case "$1" in
  */Contents/MacOS/*|*/Frameworks/*/Versions/A/*) echo "$1: Mach-O arm64 executable" ;;
  *) echo "$1: data" ;;
esac
MOCK
cat >"$MOCK_BIN/ditto" <<'MOCK'
#!/usr/bin/env bash
if [[ "$1" == "-x" && "$2" == "-k" ]]; then
  python3 - "$3" "$4" <<'PY'
import os, stat, sys, zipfile
archive, destination = sys.argv[1:]
with zipfile.ZipFile(archive) as zipped:
    infos = zipped.infolist()
    for info in infos:
        name = info.filename
        path = os.path.join(destination, *name.rstrip("/").split("/"))
        mode = info.external_attr >> 16
        if info.is_dir():
            os.makedirs(path, exist_ok=True)
        elif stat.S_IFMT(mode) == stat.S_IFLNK:
            os.makedirs(os.path.dirname(path), exist_ok=True)
        else:
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "wb") as output:
                output.write(zipped.read(info))
    for info in infos:
        if stat.S_IFMT(info.external_attr >> 16) == stat.S_IFLNK:
            path = os.path.join(destination, *info.filename.split("/"))
            os.symlink(zipped.read(info).decode(), path)
PY
else
  cp -R "$1" "$2"
  if [[ "${MOCK_DITTO_DROP_LINKS:-0}" == 1 ]]; then
    find "$2" -type l -exec rm {} +
  fi
fi
MOCK
chmod +x "$MOCK_BIN"/*

help_output="$(bash "$SCRIPT" --help)"
[[ "$help_output" == *"TRUSTED-SHA256SUMS.txt"* &&
   "$help_output" == *"independent of the archive"* ]] ||
  { echo "FAIL: installer help omits archive trust requirements" >&2; exit 1; }

make_zip_fixture() {
  python3 - "$1" "$2" <<'PY'
import stat, sys, zipfile
archive, kind = sys.argv[1:]
root = "Guardian Posse LSOA.app"
with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as z:
    def add_file(path, data, mode=stat.S_IFREG | 0o644):
        info = zipfile.ZipInfo(path)
        info.create_system = 3
        info.external_attr = mode << 16
        z.writestr(info, data)
    def add_link(path, target):
        info = zipfile.ZipInfo(path)
        info.create_system = 3
        info.external_attr = (stat.S_IFLNK | 0o777) << 16
        z.writestr(info, target)
    add_file(root + "/Contents/Info.plist", b"synthetic plist")
    add_file(root + "/Contents/MacOS/Guardian Posse LSOA", b"Mach-O fixture", stat.S_IFREG | 0o755)
    framework = root + "/Contents/Frameworks/Fixture.framework"
    add_file(framework + "/Versions/A/Fixture", b"Mach-O framework fixture", stat.S_IFREG | 0o755)
    add_link(framework + "/Versions/Current", "A")
    add_link(framework + "/Fixture", "Versions/Current/Fixture")
    if kind == "traversal":
        add_file("../outside", b"bad")
    elif kind == "escape":
        add_link(root + "/Contents/Frameworks/escape", "../../../outside")
    elif kind == "ancestor-write":
        add_link(root + "/Contents/Frameworks/Alias.framework", "Fixture.framework")
        add_file(root + "/Contents/Frameworks/Alias.framework/injected", b"bad")
    elif kind == "cycle":
        add_link(root + "/Contents/Frameworks/cycle-a", "cycle-b")
        add_link(root + "/Contents/Frameworks/cycle-b", "cycle-a")
PY
}

setup_case() {
  CASE_ROOT="$TMP/$1"
  local launcher_kind="${3:-file}"
  mkdir -p "$CASE_ROOT/release" "$CASE_ROOT/apps/Guardian Posse LSOA.app" "$CASE_ROOT/bin"
  make_zip_fixture "$CASE_ROOT/release/GuardianPosse-LSOA-0.1.0-mac-arm64.zip" "${2:-valid}"
  printf '%s  GuardianPosse-LSOA-0.1.0-mac-arm64.zip\n' "$CHECKSUM" >"$CASE_ROOT/release/MAC-SHA256SUMS.txt"
  printf 'previous installed app\n' >"$CASE_ROOT/apps/Guardian Posse LSOA.app/old-install-marker"
  if [[ "$launcher_kind" == symlink ]]; then
    printf 'previous launcher target\n' >"$CASE_ROOT/previous-launcher"
    ln -s "$CASE_ROOT/previous-launcher" "$CASE_ROOT/bin/guardian-posse-lsoa"
  else
    printf 'previous launcher bytes\n' >"$CASE_ROOT/bin/guardian-posse-lsoa"
    chmod 640 "$CASE_ROOT/bin/guardian-posse-lsoa"
  fi
  APP_HOME="$CASE_ROOT/apps"
  BIN_HOME="$CASE_ROOT/bin"
  ARCHIVE="$CASE_ROOT/release/GuardianPosse-LSOA-0.1.0-mac-arm64.zip"
  SUMS="$CASE_ROOT/release/MAC-SHA256SUMS.txt"
}

expect_preserved_failure() {
  local name="$1"
  local fixture="${2:-valid}"
  local launcher_kind="${3:-file}"
  shift 3
  setup_case "$name" "$fixture" "$launcher_kind"
  if env PATH="$MOCK_BIN:$PATH" HOME="$CASE_ROOT" LSOA_MACOS_APP_HOME="$APP_HOME" \
    LSOA_BIN_HOME="$BIN_HOME" "$@" bash "$SCRIPT" install --archive "$ARCHIVE" --sha256-file "$SUMS" \
    >"$CASE_ROOT/output" 2>&1; then
    echo "FAIL: expected preflight failure: $name" >&2
    exit 1
  fi
  [[ -f "$APP_HOME/Guardian Posse LSOA.app/old-install-marker" ]] ||
    { echo "FAIL: preflight failure replaced existing app: $name" >&2; cat "$CASE_ROOT/output" >&2; exit 1; }
  if [[ "$launcher_kind" == symlink ]]; then
    [[ -L "$BIN_HOME/guardian-posse-lsoa" &&
       "$(readlink "$BIN_HOME/guardian-posse-lsoa")" == "$CASE_ROOT/previous-launcher" ]] ||
      { echo "FAIL: preflight failure changed existing launcher symlink: $name" >&2; cat "$CASE_ROOT/output" >&2; exit 1; }
  else
    [[ -f "$BIN_HOME/guardian-posse-lsoa" &&
       "$(cat "$BIN_HOME/guardian-posse-lsoa")" == "previous launcher bytes" &&
       "$(stat -c '%a' "$BIN_HOME/guardian-posse-lsoa")" == 640 ]] ||
      { echo "FAIL: preflight failure changed existing launcher bytes or mode: $name" >&2; cat "$CASE_ROOT/output" >&2; exit 1; }
  fi
}

expect_preserved_failure traversal traversal file
expect_preserved_failure symlink-escape escape file
expect_preserved_failure symlink-ancestor-write ancestor-write file
expect_preserved_failure symlink-cycle cycle file
expect_preserved_failure bad-signature valid file MOCK_CODESIGN_FAIL=1
expect_preserved_failure gatekeeper-rejection valid file MOCK_SPCTL_FAIL=1
expect_preserved_failure missing-notarization valid file MOCK_STAPLER_FAIL=1
expect_preserved_failure unsupported-architecture valid file MOCK_ARCH_FAIL=1
expect_preserved_failure changed-candidate-links valid file MOCK_DITTO_DROP_LINKS=1
expect_preserved_failure launcher-ln-failure valid file MOCK_LN_FAIL=1
expect_preserved_failure launcher-mv-failure valid file MOCK_MV_FAIL_LAUNCHER=1
expect_preserved_failure app-mv-failure valid file MOCK_MV_FAIL_APP=1
expect_preserved_failure final-verify-symlink-rollback valid symlink MOCK_FINAL_VERIFY_FAIL=1
expect_preserved_failure checksum-mismatch valid file MOCK_ARCHIVE_HASH=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
setup_case missing-trusted-checksum
if env PATH="$MOCK_BIN:$PATH" HOME="$CASE_ROOT" LSOA_MACOS_APP_HOME="$APP_HOME" \
  LSOA_BIN_HOME="$BIN_HOME" bash "$SCRIPT" install --archive "$ARCHIVE" \
  >"$CASE_ROOT/output" 2>&1; then
  echo "FAIL: install accepted an archive without an operator-supplied checksum file" >&2
  exit 1
fi
[[ -f "$APP_HOME/Guardian Posse LSOA.app/old-install-marker" ]] ||
  { echo "FAIL: missing trusted checksum replaced existing app" >&2; exit 1; }
[[ -f "$BIN_HOME/guardian-posse-lsoa" &&
   "$(cat "$BIN_HOME/guardian-posse-lsoa")" == "previous launcher bytes" &&
   "$(stat -c '%a' "$BIN_HOME/guardian-posse-lsoa")" == 640 ]] ||
  { echo "FAIL: missing trusted checksum changed existing launcher" >&2; exit 1; }

setup_case successful-synthetic-flow valid
if ! env PATH="$MOCK_BIN:$PATH" HOME="$CASE_ROOT" LSOA_MACOS_APP_HOME="$APP_HOME" \
  LSOA_BIN_HOME="$BIN_HOME" bash "$SCRIPT" install --archive "$ARCHIVE" --sha256-file "$SUMS" \
  >"$CASE_ROOT/output" 2>&1; then
  echo "FAIL: synthetic successful install exited unexpectedly" >&2
  cat "$CASE_ROOT/output" >&2
  exit 1
fi
[[ ! -e "$APP_HOME/Guardian Posse LSOA.app/old-install-marker" &&
   -f "$APP_HOME/Guardian Posse LSOA.app/Contents/MacOS/Guardian Posse LSOA" &&
   -L "$APP_HOME/Guardian Posse LSOA.app/Contents/Frameworks/Fixture.framework/Versions/Current" &&
   -L "$APP_HOME/Guardian Posse LSOA.app/Contents/Frameworks/Fixture.framework/Fixture" &&
   -L "$BIN_HOME/guardian-posse-lsoa" ]] ||
  { echo "FAIL: synthetic successful install did not activate candidate" >&2; cat "$CASE_ROOT/output" >&2; exit 1; }

echo "PASS: synthetic macOS installer preflight and preservation tests (not native acceptance)."