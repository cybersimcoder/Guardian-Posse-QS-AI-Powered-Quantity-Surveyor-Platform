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
# Summary
# ---------------------------------------------------------------------------
echo
printf 'Results: %d passed, %d failed\n' "$PASS" "$FAIL"
if [ "$FAIL" -gt 0 ]; then
  exit 1
fi
