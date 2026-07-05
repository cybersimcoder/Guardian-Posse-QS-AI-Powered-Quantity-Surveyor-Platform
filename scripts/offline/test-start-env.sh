#!/usr/bin/env bash
# Test suite: .env.offline validation in start.sh.
#
# Exercises the two guard blocks in start.sh:
#   1. File-absent guard  — exits with "not found" + install.sh hint
#   2. DATABASE_URL-empty guard — exits with "DATABASE_URL is not set" hint
#
# Tests run in complete isolation — no Postgres, Ollama, or system changes
# needed.  OFFLINE_ENV_FILE is set to a temp path so start.sh never reads
# (or requires) the real .env.offline in the workspace root.  Commands that
# follow validation (pg_isready, pnpm, curl, open, xdg-open) are stubbed.
#
# Usage:
#   bash scripts/offline/test-start-env.sh
#   Exit code: 0 = all pass, non-zero = one or more failures.

set -euo pipefail

PASS=0
FAIL=0
_TMPDIR="$(mktemp -d)"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
START_SH="$SCRIPT_DIR/start.sh"

trap 'rm -rf "$_TMPDIR"' EXIT

pass() { printf '  OK  %s\n' "$1"; PASS=$((PASS+1)); }
fail() { printf ' FAIL %s\n' "$1"; FAIL=$((FAIL+1)); }

# ---------------------------------------------------------------------------
# run_start ENV_FILE_PATH  →  (stdout+stderr captured, exit code in $?)
#
# Runs start.sh with:
#   OFFLINE_ENV_FILE   — overrides which .env.offline file is read
#   OFFLINE_NO_BROWSER — skip browser-open so we don't open a real tab
#
# Stubs out commands that run AFTER validation so the script exits quickly
# instead of trying to contact Postgres/Ollama or spawn pnpm.
# ---------------------------------------------------------------------------
run_start() {
  local env_file="$1"
  bash -c "
    # Stub post-validation commands so the script exits 0 cleanly once
    # validation passes, without needing any real services.
    pg_isready()  { return 0; }
    curl()        { return 0; }
    pnpm()        { exit 0;   }
    open()        { return 0; }
    xdg-open()    { return 0; }
    export -f pg_isready curl pnpm open 2>/dev/null || true

    OFFLINE_ENV_FILE='$env_file' OFFLINE_NO_BROWSER=1 bash '$START_SH' --no-open
  " 2>&1
}

# ---------------------------------------------------------------------------
# T1: .env.offline absent → clear error, exit non-zero
# ---------------------------------------------------------------------------
ABSENT="$_TMPDIR/does_not_exist.env"

output=$(run_start "$ABSENT" || true)
exit_code=0; run_start "$ABSENT" >/dev/null 2>&1 || exit_code=$?

if [ "$exit_code" -ne 0 ]; then
  pass "T1: exits non-zero when .env.offline is absent"
else
  fail "T1: exits non-zero when .env.offline is absent"
fi

if echo "$output" | grep -q "not found"; then
  pass "T1: prints 'not found' in error message"
else
  fail "T1: prints 'not found' in error message"
  printf '       actual output: %s\n' "$output" >&2
fi

if echo "$output" | grep -qi "install\.sh"; then
  pass "T1: mentions install.sh in error message"
else
  fail "T1: mentions install.sh in error message"
  printf '       actual output: %s\n' "$output" >&2
fi

# ---------------------------------------------------------------------------
# T2: .env.offline exists but DATABASE_URL key is absent → clear error, exit non-zero
# ---------------------------------------------------------------------------
ENV2="$_TMPDIR/env2"
cat > "$ENV2" <<'EOF'
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

output2=$(run_start "$ENV2" || true)
exit_code2=0; run_start "$ENV2" >/dev/null 2>&1 || exit_code2=$?

if [ "$exit_code2" -ne 0 ]; then
  pass "T2: exits non-zero when DATABASE_URL key is absent"
else
  fail "T2: exits non-zero when DATABASE_URL key is absent"
fi

if echo "$output2" | grep -q "DATABASE_URL"; then
  pass "T2: error message mentions DATABASE_URL"
else
  fail "T2: error message mentions DATABASE_URL"
  printf '       actual output: %s\n' "$output2" >&2
fi

if echo "$output2" | grep -qi "install\.sh"; then
  pass "T2: mentions install.sh in error message"
else
  fail "T2: mentions install.sh in error message"
  printf '       actual output: %s\n' "$output2" >&2
fi

# ---------------------------------------------------------------------------
# T3: .env.offline exists but DATABASE_URL is explicitly empty → exit non-zero
# ---------------------------------------------------------------------------
ENV3="$_TMPDIR/env3"
cat > "$ENV3" <<'EOF'
DATABASE_URL=
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

output3=$(run_start "$ENV3" || true)
exit_code3=0; run_start "$ENV3" >/dev/null 2>&1 || exit_code3=$?

if [ "$exit_code3" -ne 0 ]; then
  pass "T3: exits non-zero when DATABASE_URL is explicitly empty"
else
  fail "T3: exits non-zero when DATABASE_URL is explicitly empty"
fi

if echo "$output3" | grep -q "DATABASE_URL"; then
  pass "T3: error message mentions DATABASE_URL"
else
  fail "T3: error message mentions DATABASE_URL"
  printf '       actual output: %s\n' "$output3" >&2
fi

# ---------------------------------------------------------------------------
# T4: .env.offline exists with valid DATABASE_URL → validation passes
# ---------------------------------------------------------------------------
ENV4="$_TMPDIR/env4"
cat > "$ENV4" <<'EOF'
DATABASE_URL="postgresql://localhost:5432/guardian_posse_local"
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

output4=$(run_start "$ENV4" || true)
exit_code4=0; run_start "$ENV4" >/dev/null 2>&1 || exit_code4=$?

if [ "$exit_code4" -eq 0 ]; then
  pass "T4: exits 0 when DATABASE_URL is valid"
else
  fail "T4: exits 0 when DATABASE_URL is valid"
  printf '       exit code    : %d\n' "$exit_code4" >&2
  printf '       actual output: %s\n' "$output4" >&2
fi

if ! echo "$output4" | grep -q "DATABASE_URL is not set"; then
  pass "T4: no DATABASE_URL error printed for valid env file"
else
  fail "T4: no DATABASE_URL error printed for valid env file"
  printf '       actual output: %s\n' "$output4" >&2
fi

# ---------------------------------------------------------------------------
# T5: DATABASE_URL with special characters (%, @, ?) → validation passes
# ---------------------------------------------------------------------------
ENV5="$_TMPDIR/env5"
cat > "$ENV5" <<'EOF'
DATABASE_URL="postgresql://admin%40corp:p%40ss@db.internal:5432/mydb?sslmode=require"
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

output5=$(run_start "$ENV5" || true)
exit_code5=0; run_start "$ENV5" >/dev/null 2>&1 || exit_code5=$?

if [ "$exit_code5" -eq 0 ]; then
  pass "T5: exits 0 for DATABASE_URL with special characters"
else
  fail "T5: exits 0 for DATABASE_URL with special characters"
  printf '       exit code    : %d\n' "$exit_code5" >&2
  printf '       actual output: %s\n' "$output5" >&2
fi

# ---------------------------------------------------------------------------
# T6: Socket-style URL without explicit host (postgresql:///dbname) → passes
#     Regression guard: the empty-_db_host branch must not false-positive as
#     an invalid URL — pg_isready (stubbed to 0) is probed without -h.
# ---------------------------------------------------------------------------
ENV6="$_TMPDIR/env6"
cat > "$ENV6" <<'EOF'
DATABASE_URL="postgresql:///guardian_posse_local"
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

output6=$(run_start "$ENV6" || true)
exit_code6=0; run_start "$ENV6" >/dev/null 2>&1 || exit_code6=$?

if [ "$exit_code6" -eq 0 ]; then
  pass "T6: exits 0 for socket-style URL (no explicit host)"
else
  fail "T6: exits 0 for socket-style URL (no explicit host)"
  printf '       exit code    : %d\n' "$exit_code6" >&2
  printf '       actual output: %s\n' "$output6" >&2
fi

if ! echo "$output6" | grep -q "DATABASE_URL is not set"; then
  pass "T6: no DATABASE_URL error printed for socket URL"
else
  fail "T6: no DATABASE_URL error printed for socket URL"
  printf '       actual output: %s\n' "$output6" >&2
fi

if echo "$output6" | grep -qi "unix socket"; then
  pass "T6: 'Unix socket' appears in verification output"
else
  fail "T6: 'Unix socket' appears in verification output"
  printf '       actual output: %s\n' "$output6" >&2
fi

# ---------------------------------------------------------------------------
# T7: Socket-style URL with explicit ?host=/tmp path → passes and probes /tmp
#     Verifies the ?host= query-parameter extraction added to start.sh.
# ---------------------------------------------------------------------------
ENV7="$_TMPDIR/env7"
cat > "$ENV7" <<'EOF'
DATABASE_URL="postgresql:///guardian_posse_local?host=/tmp"
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

output7=$(run_start "$ENV7" || true)
exit_code7=0; run_start "$ENV7" >/dev/null 2>&1 || exit_code7=$?

if [ "$exit_code7" -eq 0 ]; then
  pass "T7: exits 0 for socket-style URL with ?host=/tmp"
else
  fail "T7: exits 0 for socket-style URL with ?host=/tmp"
  printf '       exit code    : %d\n' "$exit_code7" >&2
  printf '       actual output: %s\n' "$output7" >&2
fi

if ! echo "$output7" | grep -q "DATABASE_URL is not set"; then
  pass "T7: no DATABASE_URL error printed for ?host= socket URL"
else
  fail "T7: no DATABASE_URL error printed for ?host= socket URL"
  printf '       actual output: %s\n' "$output7" >&2
fi

if echo "$output7" | grep -q "/tmp"; then
  pass "T7: /tmp socket path appears in verification output"
else
  fail "T7: /tmp socket path appears in verification output"
  printf '       actual output: %s\n' "$output7" >&2
fi

# ---------------------------------------------------------------------------
# T8: Socket-style URL with query params but NO host= key → still passes
#     Regression guard: grep '^host=' returns 1 when no host= is present;
#     under set -euo pipefail this killed the script before the fix.
# ---------------------------------------------------------------------------
ENV8="$_TMPDIR/env8"
cat > "$ENV8" <<'EOF'
DATABASE_URL="postgresql:///guardian_posse_local?sslmode=require"
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

output8=$(run_start "$ENV8" || true)
exit_code8=0; run_start "$ENV8" >/dev/null 2>&1 || exit_code8=$?

if [ "$exit_code8" -eq 0 ]; then
  pass "T8: exits 0 for socket URL with query params but no host= key"
else
  fail "T8: exits 0 for socket URL with query params but no host= key"
  printf '       exit code    : %d\n' "$exit_code8" >&2
  printf '       actual output: %s\n' "$output8" >&2
fi

if ! echo "$output8" | grep -q "DATABASE_URL is not set"; then
  pass "T8: no DATABASE_URL error for ?sslmode= socket URL"
else
  fail "T8: no DATABASE_URL error for ?sslmode= socket URL"
  printf '       actual output: %s\n' "$output8" >&2
fi

# ---------------------------------------------------------------------------
# T9: Stale socket path — DATABASE_URL points to a version-specific socket
#     directory that pg_isready rejects, but _pg_socket_host() can now find
#     the live socket at a DIFFERENT path → must emit the specific "stale
#     socket" message and suggest install.sh --update-url.
#
# This scenario only arises on Linux (macOS uses TCP, not sockets, so
# _pg_socket_host() always returns empty there and the stale-socket check
# never triggers).  The test is therefore Linux-only; on other platforms it
# is marked as a skip/pass rather than a failure.
# ---------------------------------------------------------------------------
OLD_SOCK_DIR="/var/run/postgresql/16-main"
NEW_SOCK_DIR="/var/run/postgresql/17-main"

if [ "$(uname -s)" != Linux ]; then
  pass "T9: stale-socket detection (Linux-only — skipped on $(uname -s))"
else

ENV9="$_TMPDIR/env9"
cat > "$ENV9" <<EOF
DATABASE_URL="postgresql:///guardian_posse_local?host=${OLD_SOCK_DIR}"
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

# Run start.sh with:
#   • pg_isready failing when probed with the OLD socket dir
#   • PGHOST set so _pg_socket_host() returns the NEW socket dir
# The stale-socket guard in start.sh must detect the mismatch and print a
# targeted error before falling through to the generic "cannot reach" message.
output9=$(
  bash -c "
    pg_isready() {
      for _a in \"\$@\"; do
        [ \"\$_a\" = '${OLD_SOCK_DIR}' ] && return 1
      done
      return 0
    }
    curl()   { return 0; }
    pnpm()   { exit 0;   }
    export -f pg_isready curl pnpm 2>/dev/null || true
    PGHOST='${NEW_SOCK_DIR}' OFFLINE_ENV_FILE='${ENV9}' OFFLINE_NO_BROWSER=1 \
      bash '${START_SH}' --no-open
  " 2>&1 || true
)
exit_code9=0
bash -c "
  pg_isready() {
    for _a in \"\$@\"; do
      [ \"\$_a\" = '${OLD_SOCK_DIR}' ] && return 1
    done
    return 0
  }
  curl() { return 0; }
  pnpm() { exit 0;   }
  export -f pg_isready curl pnpm 2>/dev/null || true
  PGHOST='${NEW_SOCK_DIR}' OFFLINE_ENV_FILE='${ENV9}' OFFLINE_NO_BROWSER=1 \
    bash '${START_SH}' --no-open
" >/dev/null 2>&1 || exit_code9=$?

if [ "$exit_code9" -ne 0 ]; then
  pass "T9: exits non-zero when socket path is stale"
else
  fail "T9: exits non-zero when socket path is stale"
  printf '       actual output: %s\n' "$output9" >&2
fi

if echo "$output9" | grep -qi "stale"; then
  pass "T9: error message mentions 'stale' socket path"
else
  fail "T9: error message mentions 'stale' socket path"
  printf '       actual output: %s\n' "$output9" >&2
fi

if echo "$output9" | grep -q "${NEW_SOCK_DIR}"; then
  pass "T9: error message shows the current live socket path"
else
  fail "T9: error message shows the current live socket path"
  printf '       actual output: %s\n' "$output9" >&2
fi

if echo "$output9" | grep -q -- "--update-url"; then
  pass "T9: error message mentions --update-url fix"
else
  fail "T9: error message mentions --update-url fix"
  printf '       actual output: %s\n' "$output9" >&2
fi

fi  # end Linux-only block

# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------
echo
printf 'Results: %d passed, %d failed\n' "$PASS" "$FAIL"
if [ "$FAIL" -gt 0 ]; then
  exit 1
fi
