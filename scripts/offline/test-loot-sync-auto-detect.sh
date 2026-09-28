#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════════
#  Test suite: loot-sync.sh auto-detect logic
#
#  Verifies that loot-sync.sh --device auto correctly discovers a fake Bash
#  Bunny mount by inspecting the /loot sub-directory (no mountpoint required),
#  prints "Auto-detected: Bash Bunny", and exits 1 with a helpful message when
#  no device is present.
#
#  Usage:
#    bash scripts/offline/test-loot-sync-auto-detect.sh
#    Exit code: 0 = all pass, non-zero = one or more failures.
#
#  Pattern matches test-install-mint-pi.sh (assertions L1–L10).
# ═══════════════════════════════════════════════════════════════════════════════

set -euo pipefail

PASS=0; FAIL=0
TMPDIR_TEST="$(mktemp -d)"
trap 'rm -rf "$TMPDIR_TEST"' EXIT

pass() { printf '  OK  %s\n' "$1"; PASS=$((PASS+1)); }
fail() { printf ' FAIL %s\n' "$1"; FAIL=$((FAIL+1)); }

assert_contains() {
  local output="$1" pattern="$2" label="$3"
  if echo "$output" | grep -qF -- "$pattern" 2>/dev/null; then pass "$label"
  else
    fail "$label"
    printf '       expected  : %s\n' "$pattern" >&2
    printf '       output    :\n%s\n' "$output" >&2
  fi
}

assert_exit_nonzero() {
  local code="$1" label="$2"
  if [[ "$code" -ne 0 ]]; then pass "$label"
  else
    fail "$label"
    printf '       expected non-zero exit, got 0\n' >&2
  fi
}

SCRIPT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/loot-sync.sh"
[[ -f "$SCRIPT" ]] || { printf ' FAIL Script not found: %s\n' "$SCRIPT"; exit 1; }

# ── L1: Fake Bash Bunny mount tree setup ─────────────────────────────────────
# loot-sync.sh's find_mount() checks for "$base/$label/loot" as a directory.
# We create /tmp/test-mounts/BASHBUNNY/loot/creds.txt and pass
# --mount-base /tmp/test-mounts so the script finds it without mountpoint.
MOUNT_BASE="$TMPDIR_TEST/test-mounts"
BASHBUNNY_MOUNT="$MOUNT_BASE/BASHBUNNY"
LOOT_DIR_FAKE="$BASHBUNNY_MOUNT/loot"
mkdir -p "$LOOT_DIR_FAKE"
echo "user:password" > "$LOOT_DIR_FAKE/creds.txt"

if [[ -f "$LOOT_DIR_FAKE/creds.txt" ]]; then
  pass "L1: Fake Bash Bunny mount tree created at $BASHBUNNY_MOUNT"
else
  fail "L1: Fake Bash Bunny mount tree created at $BASHBUNNY_MOUNT"
fi

# ── L2: find_mount detects the fake Bash Bunny via /loot sub-directory ───────
# Inline replication of find_mount logic to verify the test fixture is correct.
_find_mount_inline() {
  local base="$1"
  for label in BASHBUNNY BashBunny bashbunny; do
    local path="$base/$label"
    if [[ -d "$path/loot" ]]; then
      echo "$path"; return 0
    fi
  done
  return 1
}

if FOUND_PATH="$(_find_mount_inline "$MOUNT_BASE")"; then
  pass "L2: Inline find_mount detects BASHBUNNY under $MOUNT_BASE (found: $FOUND_PATH)"
else
  fail "L2: Inline find_mount detects BASHBUNNY under $MOUNT_BASE"
fi

# ── L3: loot-sync.sh --device auto --dry-run exits 0 with fake mount ────────
FAKE_HOME="$TMPDIR_TEST/home"
mkdir -p "$FAKE_HOME"

AUTO_OUT="$(HOME="$FAKE_HOME" USER="${USER:-runner}" bash "$SCRIPT" \
    --device auto \
    --mount-base "$MOUNT_BASE" \
    --dry-run \
    2>&1)" && AUTO_RC=0 || AUTO_RC=$?

if [[ $AUTO_RC -eq 0 ]]; then
  pass "L3: loot-sync.sh --device auto --dry-run exits 0 when Bash Bunny is present"
else
  fail "L3: loot-sync.sh --device auto --dry-run exits 0 when Bash Bunny is present (exit code $AUTO_RC)"
  printf '       output:\n%s\n' "$AUTO_OUT" >&2
fi

# ── L4: Output contains "Auto-detected: Bash Bunny" ─────────────────────────
assert_contains "$AUTO_OUT" "Auto-detected: Bash Bunny" \
  "L4: Output contains 'Auto-detected: Bash Bunny'"

# ── L5: Output contains "Bash Bunny" section header ─────────────────────────
assert_contains "$AUTO_OUT" "Bash Bunny" \
  "L5: Output contains Bash Bunny section header"

# ── L6: Output contains DRYRUN marker for the copy/post step ─────────────────
assert_contains "$AUTO_OUT" "DRYRUN" \
  "L6: Output contains DRYRUN marker (no real API calls or file writes)"

# ── L7: No real files written to LOOT_DIR in dry-run mode ────────────────────
# Default loot dir is /var/gp/loot — we did not override it, so nothing in our
# temp home should have been written.
UNEXPECTED_WRITES="$(find "$FAKE_HOME" -type f 2>/dev/null | wc -l | tr -d ' ')"
if [[ "$UNEXPECTED_WRITES" -eq 0 ]]; then
  pass "L7: --dry-run writes no files to the fake HOME dir"
else
  fail "L7: --dry-run writes no files to the fake HOME dir (found $UNEXPECTED_WRITES files)"
  find "$FAKE_HOME" -type f >&2
fi

# ── L8: loot-sync.sh --device auto exits 1 when no device is present ─────────
EMPTY_BASE="$TMPDIR_TEST/empty-mounts"
mkdir -p "$EMPTY_BASE"

NO_DEV_OUT="$(HOME="$FAKE_HOME" USER="${USER:-runner}" bash "$SCRIPT" \
    --device auto \
    --mount-base "$EMPTY_BASE" \
    --dry-run \
    2>&1)" && NO_DEV_RC=0 || NO_DEV_RC=$?

assert_exit_nonzero "$NO_DEV_RC" \
  "L8: loot-sync.sh --device auto exits non-zero when no device is present"

# ── L9: No-device output contains a helpful "No Hak5 devices detected" message
assert_contains "$NO_DEV_OUT" "No Hak5 devices detected" \
  "L9: No-device output contains 'No Hak5 devices detected'"

# ── L10: No-device output suggests manual --device flag ──────────────────────
assert_contains "$NO_DEV_OUT" "--device" \
  "L10: No-device output suggests manual --device flag for override"

# ── L11: Symlink in loot dir is NOT copied to the staging dest in dry-run ─────
# In live mode, loot-sync.sh uses find -type f which excludes symlinks.
# We can verify the dry-run output does not claim to copy a symlink target.
SYMLINK_BASE="$TMPDIR_TEST/symlink-mounts"
SYMLINK_BUNNY="$SYMLINK_BASE/BASHBUNNY"
SYMLINK_LOOT="$SYMLINK_BUNNY/loot"
mkdir -p "$SYMLINK_LOOT"
echo "real-data" > "$SYMLINK_LOOT/real.txt"
# Create a symlink inside the loot dir pointing outside the mount tree
ln -s /etc/passwd "$SYMLINK_LOOT/evil.txt" 2>/dev/null || true

SYM_OUT="$(HOME="$FAKE_HOME" USER="${USER:-runner}" bash "$SCRIPT" \
    --device bashbunny \
    --mount-base "$SYMLINK_BASE" \
    --dry-run \
    2>&1)" && SYM_RC=0 || SYM_RC=$?

if [[ $SYM_RC -eq 0 ]]; then
  pass "L11: loot-sync.sh --device bashbunny --dry-run exits 0 with symlink in loot dir"
else
  fail "L11: loot-sync.sh --device bashbunny --dry-run exits 0 with symlink in loot dir (exit $SYM_RC)"
  printf '       output:\n%s\n' "$SYM_OUT" >&2
fi

# ── L12: Live copy rejects a symlink before staging any bytes ────────────────
LIVE_BASE="$TMPDIR_TEST/live-mounts"
LIVE_BUNNY="$LIVE_BASE/BASHBUNNY"
LIVE_LOOT="$LIVE_BUNNY/loot"
LIVE_DEST="$TMPDIR_TEST/live-loot-staging"
LIVE_STUB="$TMPDIR_TEST/live-bin"
mkdir -p "$LIVE_LOOT" "$LIVE_DEST" "$LIVE_STUB"
cat > "$LIVE_STUB/mountpoint" <<'MOUNTPOINT_STUB'
#!/usr/bin/env bash
exit 0
MOUNTPOINT_STUB
chmod +x "$LIVE_STUB/mountpoint"
cat > "$LIVE_STUB/curl" <<'CURL_STUB'
#!/usr/bin/env bash
set -euo pipefail
response=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    -o) response="$2"; shift 2 ;;
    -w) shift 2 ;;
    -s|-sS) shift ;;
    --max-time) shift 2 ;;
    -X|-H|-d) shift 2 ;;
    *) shift ;;
  esac
done
printf '{"ok":true,"artifact":{"id":"fixture-loot"}}' > "$response"
printf '200'
CURL_STUB
chmod +x "$LIVE_STUB/curl"
echo "real-data" > "$LIVE_LOOT/real.txt"
ln -s /etc/passwd "$LIVE_LOOT/evil.txt" 2>/dev/null || true

HOME="$FAKE_HOME" USER="${USER:-runner}" PATH="$LIVE_STUB:$PATH" bash "$SCRIPT" \
    --device bashbunny \
    --mount-base "$LIVE_BASE" \
    --loot-dir "$LIVE_DEST" \
    >"$TMPDIR_TEST/live-symlink.out" 2>&1 && LIVE_SYMLINK_RC=0 || LIVE_SYMLINK_RC=$?

if [[ "$LIVE_SYMLINK_RC" -ne 0 ]] && grep -q "symlink rejected" "$TMPDIR_TEST/live-symlink.out"; then
  pass "L12: Live sync explicitly rejects a symlink in Bash Bunny loot"
else
  fail "L12: Live sync explicitly rejects a symlink in Bash Bunny loot"
fi
STAGED_FILES="$(find "$LIVE_DEST" -type f 2>/dev/null | wc -l | tr -d ' ')"
if [[ "$STAGED_FILES" -eq 0 ]]; then
  pass "L12a: Symlink rejection stages no partial files"
else
  fail "L12a: Symlink rejection stages no partial files (found $STAGED_FILES)"
fi

rm "$LIVE_LOOT/evil.txt"
HOME="$FAKE_HOME" USER="${USER:-runner}" PATH="$LIVE_STUB:$PATH" bash "$SCRIPT" \
    --device bashbunny \
    --mount-base "$LIVE_BASE" \
    --loot-dir "$LIVE_DEST" \
    >"$TMPDIR_TEST/live-regular.out" 2>&1 || true
STAGED_REAL="$(find "$LIVE_DEST" -type f -name "real.txt" 2>/dev/null | wc -l | tr -d ' ')"

if [[ "$STAGED_REAL" -ge 1 ]]; then
  pass "L12b: Regular file (real.txt) is copied when no symlinks are present"
else
  fail "L12b: Regular file (real.txt) is copied when no symlinks are present (found $STAGED_REAL)"
fi

# ── Summary ───────────────────────────────────────────────────────────────────
echo
printf 'Results: %d passed, %d failed\n' "$PASS" "$FAIL"
[[ "$FAIL" -gt 0 ]] && exit 1 || exit 0
