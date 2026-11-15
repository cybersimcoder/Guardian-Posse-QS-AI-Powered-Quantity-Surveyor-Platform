#!/usr/bin/env bash
# Test suite: install.sh argument-parsing, --help, and unknown-flag rejection.
#
# Exercises the argument-parsing block of install.sh in complete isolation —
# no Postgres, Ollama, Homebrew, pnpm, or any other system service needed.
# Every external command is stubbed with a no-op mock binary.
#
# Tests covered:
#   H1  --help exits 0
#   H2  --help output contains usage text
#   H3  -h is accepted (same as --help)
#   U1  Unknown flag causes exit 1 and prints "ERROR: unknown option"
#   U2  --db-url with no value causes exit 1
#   U3  --port with no value causes exit 1
#   D1  --db-url <url>  (space form) written to .env.offline
#   D2  --db-url=<url>  (equals form) written to .env.offline
#   P1  --port <num>    (space form) written to .env.offline
#   P2  --port=<num>    (equals form) written to .env.offline
#   R1  --update-url exits 0 and updates DATABASE_URL
#   R2  --repair exits 0 (alias for --update-url)
#   R3  --update-url overwrites a previously customised DATABASE_URL
#   R4  --help output mentions --update-url
#
# Usage:
#   bash scripts/offline/test-install-args.sh
#   Exit code: 0 = all pass, non-zero = one or more failures.

set -euo pipefail

PASS=0
FAIL=0

pass() { printf '  OK  %s\n' "$1"; PASS=$((PASS+1)); }
fail() {
  printf ' FAIL %s\n' "$1"; FAIL=$((FAIL+1));
  if [ -f "${WORK_DIR:-}/install-output.log" ]; then tail -25 "$WORK_DIR/install-output.log" >&2; fi
}

assert_contains() {
  local text="$1" pattern="$2" label="$3"
  if printf '%s\n' "$text" | grep -qF -- "$pattern"; then
    pass "$label"
  else
    fail "$label"
    printf '       expected  : %s\n' "$pattern" >&2
    printf '       actual    : %s\n' "$text"     >&2
  fi
}

assert_file_contains() {
  local file="$1" pattern="$2" label="$3"
  if grep -qF "$pattern" "$file"; then
    pass "$label"
  else
    fail "$label"
    printf '       expected  : %s\n' "$pattern" >&2
    printf '       file dump :\n' >&2
    sed 's/^/         /' "$file" >&2
  fi
}

# ---------------------------------------------------------------------------
# Build a mock environment that install.sh can run inside without real deps
# ---------------------------------------------------------------------------
WORK_DIR="$(mktemp -d)"
trap 'rm -rf "$WORK_DIR"' EXIT

MOCK_BIN="$WORK_DIR/mock-bin"
STATE_DIR="$WORK_DIR/state"
FAKE_ROOT="$WORK_DIR/repo"

mkdir -p "$MOCK_BIN" "$STATE_DIR" "$FAKE_ROOT/scripts/offline"

# Copy install.sh into the fake repo so REPO_ROOT resolves to $FAKE_ROOT
cp "$(dirname "${BASH_SOURCE[0]}")/install.sh" "$FAKE_ROOT/scripts/offline/install.sh"
source "$(dirname "${BASH_SOURCE[0]}")/test-port-preflight-fixture.sh"
gp_test_install_port_probe_fixture "$FAKE_ROOT" "$MOCK_BIN"
cp "$(dirname "${BASH_SOURCE[0]}")/installation-receipt.mjs" \
   "$FAKE_ROOT/scripts/offline/installation-receipt.mjs"
printf 'lockfileVersion: fixture\n' > "$FAKE_ROOT/pnpm-lock.yaml"
# Argument parsing is independent of private key provisioning. Never run the
# real key writer under the cloud process's inherited credential environment.
source "$(dirname "${BASH_SOURCE[0]}")/test-credential-provisioning-fixture.sh"
gp_test_install_credential_fixture "$FAKE_ROOT"

export MOCK_STATE_DIR="$STATE_DIR"

# --- psql -------------------------------------------------------------------
cat > "$MOCK_BIN/psql" <<'EOF'
#!/usr/bin/env bash
for arg in "$@"; do
  case "$arg" in
    --version) echo "psql (PostgreSQL) 15.6"; exit 0 ;;
    -lqt)
      printf ' guardian_posse_local | postgres | UTF8 | C | C | \n'
      exit 0 ;;
  esac
done
exit 0
EOF
chmod +x "$MOCK_BIN/psql"

# --- pg_isready -------------------------------------------------------------
cat > "$MOCK_BIN/pg_isready" <<'EOF'
#!/usr/bin/env bash
exit 0
EOF
chmod +x "$MOCK_BIN/pg_isready"

# --- createdb ---------------------------------------------------------------
cat > "$MOCK_BIN/createdb" <<'EOF'
#!/usr/bin/env bash
exit 0
EOF
chmod +x "$MOCK_BIN/createdb"

# --- ollama -----------------------------------------------------------------
cat > "$MOCK_BIN/ollama" <<'EOF'
#!/usr/bin/env bash
case "${1:-}" in
  list)  echo "llama3.1:latest   abc123  4.7 GB  3 days ago" ;;
  pull)  exit 0 ;;
  serve) exit 0 ;;
esac
exit 0
EOF
chmod +x "$MOCK_BIN/ollama"

# --- curl -------------------------------------------------------------------
cat > "$MOCK_BIN/curl" <<'EOF'
#!/usr/bin/env bash
exit 0
EOF
chmod +x "$MOCK_BIN/curl"

# --- brew -------------------------------------------------------------------
cat > "$MOCK_BIN/brew" <<'EOF'
#!/usr/bin/env bash
exit 0
EOF
chmod +x "$MOCK_BIN/brew"

# --- systemctl --------------------------------------------------------------
cat > "$MOCK_BIN/systemctl" <<'EOF'
#!/usr/bin/env bash
exit 0
EOF
chmod +x "$MOCK_BIN/systemctl"

# --- sudo -------------------------------------------------------------------
cat > "$MOCK_BIN/sudo" <<'EOF'
#!/usr/bin/env bash
exit 0
EOF
chmod +x "$MOCK_BIN/sudo"

# --- pnpm -------------------------------------------------------------------
cat > "$MOCK_BIN/pnpm" <<'EOF'
#!/usr/bin/env bash
case "${1:-}" in
  -v|--version) echo "9.0.0" ;;
  *) exit 0 ;;
esac
EOF
chmod +x "$MOCK_BIN/pnpm"

# --- corepack ---------------------------------------------------------------
cat > "$MOCK_BIN/corepack" <<'EOF'
#!/usr/bin/env bash
exit 0
EOF
chmod +x "$MOCK_BIN/corepack"

# Prepend mock bin directory; real bash/sed/grep/awk/etc. remain on the tail.
export PATH="$MOCK_BIN:$PATH"

# ---------------------------------------------------------------------------
# Stub scripts that install.sh invokes at runtime (not via PATH — they are
# called as 'bash <path>').  Without these the installer would exit non-zero
# when the referenced files don't exist inside the fake repo root.
# ---------------------------------------------------------------------------
mkdir -p "$FAKE_ROOT/scripts/offline" \
         "$FAKE_ROOT/scripts/spiderclaw-pi"

for _stub in \
    "$FAKE_ROOT/scripts/offline/start.sh" \
    "$FAKE_ROOT/scripts/offline/provision-governed-nucleus-runtime.sh" \
    "$FAKE_ROOT/scripts/offline/install-usb-watcher.sh" \
    "$FAKE_ROOT/scripts/offline/install-autostart.sh" \
    "$FAKE_ROOT/scripts/offline/first-boot-register.sh" \
    "$FAKE_ROOT/scripts/offline/seed-reg-corpus.sh" \
    "$FAKE_ROOT/scripts/offline/provision-governed-nucleus-runtime.sh" \
    "$FAKE_ROOT/scripts/spiderclaw-pi/install-isabelle-harness.sh"
do
  printf '#!/usr/bin/env bash\nexit 0\n' > "$_stub"
  chmod +x "$_stub"
done

ENV_FILE="$FAKE_ROOT/.env.offline"

# ---------------------------------------------------------------------------
# Helper: run install.sh, store combined stdout+stderr in _LAST_OUTPUT,
# store exit code in _LAST_RC.  Does NOT propagate the exit code — callers
# read $_LAST_RC directly, which lets us assert the exact value (e.g. == 1).
# ---------------------------------------------------------------------------
_LAST_OUTPUT=""
_LAST_RC=0
run_installer_capture() {
  _LAST_OUTPUT="$(bash "$FAKE_ROOT/scripts/offline/install.sh" "$@" 2>&1)" \
    && _LAST_RC=0 || _LAST_RC=$?
}

assert_exit_code() {
  local expected="$1" label="$2"
  if [ "$_LAST_RC" -eq "$expected" ]; then
    pass "$label"
  else
    fail "$label"
    printf '       expected exit code : %s\n' "$expected" >&2
    printf '       actual exit code   : %s\n' "$_LAST_RC"  >&2
  fi
}

# ---------------------------------------------------------------------------
# H1  --help exits 0
# ---------------------------------------------------------------------------
printf '\n--- H: --help / -h flag ---\n'

run_installer_capture --help
assert_exit_code 0 "H1: --help exits 0"
assert_contains "$_LAST_OUTPUT" "--db-url"     "H2: --help output contains --db-url"
assert_contains "$_LAST_OUTPUT" "--port"       "H3: --help output contains --port"
assert_contains "$_LAST_OUTPUT" "--update-url" "R4: --help output mentions --update-url"

# H3  -h is accepted (same as --help)
run_installer_capture -h
assert_exit_code 0 "H3: -h exits 0"

# ---------------------------------------------------------------------------
# U: Unknown / malformed flags cause exit 1
# ---------------------------------------------------------------------------
printf '\n--- U: unknown / malformed flags ---\n'

# U1  Unknown flag exits exactly 1 with "ERROR: unknown option"
run_installer_capture --bogus-flag-that-does-not-exist
assert_exit_code 1 "U1: unknown flag exits 1"
assert_contains "$_LAST_OUTPUT" "ERROR: unknown option" "U1: error message mentions 'ERROR: unknown option'"

# U2  --db-url with no following value exits exactly 1
run_installer_capture --db-url
assert_exit_code 1 "U2: --db-url with no value exits 1"
assert_contains "$_LAST_OUTPUT" "ERROR:" "U2: error message contains 'ERROR:'"

# U3  --port with no following value exits exactly 1
run_installer_capture --port
assert_exit_code 1 "U3: --port with no value exits 1"
assert_contains "$_LAST_OUTPUT" "ERROR:" "U3: error message contains 'ERROR:'"

# ---------------------------------------------------------------------------
# D: --db-url flag written into .env.offline (space form and equals form)
# ---------------------------------------------------------------------------
printf '\n--- D: --db-url flag parsing ---\n'

TEST_DB_URL="postgresql://argtest-host:7777/argtest_db"

# D1  space form: --db-url <url>
rm -f "$ENV_FILE"
if bash "$FAKE_ROOT/scripts/offline/install.sh" --db-url "$TEST_DB_URL" \
     >"$WORK_DIR/install-output.log" 2>&1; then
  pass "D1: --db-url <url> (space form) — installer exits 0"
else
  fail "D1: --db-url <url> (space form) — installer exits 0"
fi
assert_file_contains "$ENV_FILE" "$TEST_DB_URL" \
  "D1: --db-url <url> (space form) written to .env.offline"
assert_file_contains "$FAKE_ROOT/.fixture-chain-env-path" "$ENV_FILE" \
  "D1: credential provisioning was isolated and received the fixture env path"

# D2  equals form: --db-url=<url>
rm -f "$ENV_FILE"
if bash "$FAKE_ROOT/scripts/offline/install.sh" "--db-url=$TEST_DB_URL" \
     >"$WORK_DIR/install-output.log" 2>&1; then
  pass "D2: --db-url=<url> (equals form) — installer exits 0"
else
  fail "D2: --db-url=<url> (equals form) — installer exits 0"
fi
assert_file_contains "$ENV_FILE" "$TEST_DB_URL" \
  "D2: --db-url=<url> (equals form) written to .env.offline"

# ---------------------------------------------------------------------------
# P: --port flag written into .env.offline (space form and equals form)
# ---------------------------------------------------------------------------
printf '\n--- P: --port flag parsing ---\n'

# P1  space form: --port <num>
rm -f "$ENV_FILE"
if bash "$FAKE_ROOT/scripts/offline/install.sh" --port 9876 \
     >"$WORK_DIR/install-output.log" 2>&1; then
  pass "P1: --port <num> (space form) — installer exits 0"
else
  fail "P1: --port <num> (space form) — installer exits 0"
fi
assert_file_contains "$ENV_FILE" "PORT=9876" \
  "P1: --port <num> (space form) written to .env.offline"

# P2  equals form: --port=<num>
rm -f "$ENV_FILE"
if bash "$FAKE_ROOT/scripts/offline/install.sh" --port=9876 \
     >"$WORK_DIR/install-output.log" 2>&1; then
  pass "P2: --port=<num> (equals form) — installer exits 0"
else
  fail "P2: --port=<num> (equals form) — installer exits 0"
fi
assert_file_contains "$ENV_FILE" "PORT=9876" \
  "P2: --port=<num> (equals form) written to .env.offline"

# ---------------------------------------------------------------------------
# R: --update-url / --repair flag
# ---------------------------------------------------------------------------
printf '\n--- R: --update-url / --repair flag ---\n'

STALE_DB_URL="postgresql:///guardian_posse_local?host=/var/run/postgresql/16-main"

# R1  --update-url exits 0 and writes a DATABASE_URL into a fresh env file.
rm -f "$ENV_FILE"
run_installer_capture --update-url
assert_exit_code 0 "R1: --update-url exits 0"
if [ -f "$ENV_FILE" ] && grep -q 'DATABASE_URL=' "$ENV_FILE"; then
  pass "R1: --update-url writes DATABASE_URL to .env.offline"
else
  fail "R1: --update-url writes DATABASE_URL to .env.offline"
fi

# R2  --repair is accepted as an alias and also exits 0.
rm -f "$ENV_FILE"
run_installer_capture --repair
assert_exit_code 0 "R2: --repair exits 0 (alias for --update-url)"

# R3  --update-url overwrites a previously customised DATABASE_URL
#     (the stale-path scenario: install.sh must NOT preserve the old value).
rm -f "$ENV_FILE"
cat > "$ENV_FILE" <<STALE_EOF
DATABASE_URL="$STALE_DB_URL"
AI_PROVIDER_DEFAULT=local
PORT=8080
STALE_EOF

run_installer_capture --update-url
assert_exit_code 0 "R3: --update-url exits 0 with pre-existing stale URL"
# The stale URL must be gone — replaced by whatever install.sh auto-detects.
if ! grep -qF "$STALE_DB_URL" "$ENV_FILE"; then
  pass "R3: stale DATABASE_URL replaced after --update-url"
else
  fail "R3: stale DATABASE_URL replaced after --update-url"
  printf '       .env.offline still contains: %s\n' "$STALE_DB_URL" >&2
fi
# The output should say DATABASE_URL was updated.
assert_contains "$_LAST_OUTPUT" "DATABASE_URL updated" \
  "R3: output confirms DATABASE_URL was updated"

# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------
echo
printf 'Results: %d passed, %d failed\n' "$PASS" "$FAIL"
if [ "$FAIL" -gt 0 ]; then
  exit 1
fi
