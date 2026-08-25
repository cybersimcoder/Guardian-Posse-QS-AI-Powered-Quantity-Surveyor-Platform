#!/usr/bin/env bash
# Regression tests for scripts/offline/safe-extract.py. Runs without macOS,
# Homebrew, network access, or privileged writes.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
EXTRACTOR="$ROOT/scripts/offline/safe-extract.py"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
PASS=0; FAIL=0
pass() { printf '  OK   %s\n' "$1"; PASS=$((PASS+1)); }
fail() { printf '  FAIL %s\n' "$1"; FAIL=$((FAIL+1)); }

make_archive() {
  local kind="$1" output="$2"
  python3 - "$kind" "$output" <<'PY'
import io, sys, tarfile
kind, output = sys.argv[1:]
with tarfile.open(output, "w:gz") as tar:
    def add(name, data=b"ok", kind=tarfile.REGTYPE, linkname=""):
        info = tarfile.TarInfo(name); info.size = len(data); info.type = kind; info.linkname = linkname
        tar.addfile(info, io.BytesIO(data) if kind == tarfile.REGTYPE else None)
    if kind == "valid":
        add("bundle/scripts/start.sh", b"#!/bin/sh\necho ok\n")
    elif kind == "traversal":
        add("bundle/../../outside", b"bad")
    elif kind == "symlink":
        add("bundle/link", kind=tarfile.SYMTYPE, linkname="/etc/passwd")
    elif kind == "large":
        add("bundle/large.bin", b"x" * 2048)
PY
}

make_archive valid "$TMP/valid.tgz"
python3 "$EXTRACTOR" "$TMP/valid.tgz" "$TMP/valid-out" --strip-components 1
[[ -f "$TMP/valid-out/scripts/start.sh" ]] && pass "valid signed-style archive extracts" || fail "valid signed-style archive extracts"

# The shared staging helper is what both the Hub and USB update paths invoke.
# It must give the extractor a *new* child path and only copy validated files
# into an existing live destination.
mkdir "$TMP/live-install"
printf 'retain-me\n' > "$TMP/live-install/.env.offline"
bash "$ROOT/scripts/offline/stage-safe-update.sh" "$TMP/valid.tgz" "$TMP/live-install"
[[ -f "$TMP/live-install/scripts/start.sh" ]] && pass "staged update reaches live install after validation" || fail "staged update reaches live install after validation"
[[ "$(cat "$TMP/live-install/.env.offline")" == "retain-me" ]] && pass "staged update preserves local environment" || fail "staged update preserves local environment"

make_archive traversal "$TMP/traversal.tgz"
if python3 "$EXTRACTOR" "$TMP/traversal.tgz" "$TMP/traversal-out" --strip-components 1 >/dev/null 2>&1; then
  fail "path traversal archive is rejected"
else
  pass "path traversal archive is rejected"
fi
[[ ! -e "$TMP/outside" ]] && pass "path traversal does not write outside staging" || fail "path traversal does not write outside staging"
if bash "$ROOT/scripts/offline/stage-safe-update.sh" "$TMP/traversal.tgz" "$TMP/live-install" >/dev/null 2>&1; then
  fail "staged update rejects traversal before the live install changes"
else
  [[ ! -e "$TMP/live-install/outside" ]] && pass "staged update leaves live install untouched on traversal rejection" || fail "staged update leaves live install untouched on traversal rejection"
fi

make_archive symlink "$TMP/symlink.tgz"
if python3 "$EXTRACTOR" "$TMP/symlink.tgz" "$TMP/symlink-out" --strip-components 1 >/dev/null 2>&1; then
  fail "symlink archive is rejected"
else
  pass "symlink archive is rejected"
fi

make_archive large "$TMP/large.tgz"
if GP_MAX_UPDATE_EXPANDED_BYTES=1024 python3 "$EXTRACTOR" "$TMP/large.tgz" "$TMP/large-out" --strip-components 1 >/dev/null 2>&1; then
  fail "expanded-size bomb is rejected"
else
  pass "expanded-size bomb is rejected"
fi

printf '\n%d passed, %d failed\n' "$PASS" "$FAIL"
[[ "$FAIL" -eq 0 ]]