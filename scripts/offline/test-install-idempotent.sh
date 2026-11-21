#!/usr/bin/env bash
# Test: install.sh is idempotent — running it a second time is safe.
#
# Creates a fully isolated temp environment with mock system commands so
# install.sh can be run twice without touching Postgres, Ollama, Homebrew,
# or the real workspace.
#
# Verifies:
#   1. install.sh exits 0 on both runs.
#   2. .env.offline is created on the first run with managed keys.
#   3. User-added keys survive the second run unchanged.
#   4. Managed keys (AI_PROVIDER_DEFAULT) are refreshed on re-run.
#   5. A customised DATABASE_URL is preserved on re-run.
#   6. A customised PORT is preserved on re-run.
#   7. No "already exists" createdb error causes a non-zero exit.
#   8. .env.offline has no duplicate key lines after re-run.
#
# Usage:
#   bash scripts/offline/test-install-idempotent.sh
#   Exit code: 0 = all pass, non-zero = one or more failures.

set -euo pipefail

PASS=0
FAIL=0

pass() { printf '  OK  %s\n' "$1"; PASS=$((PASS+1)); }
fail() { printf ' FAIL %s\n' "$1"; FAIL=$((FAIL+1)); }

assert_contains() {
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

assert_not_contains() {
  local file="$1" pattern="$2" label="$3"
  if grep -qF "$pattern" "$file"; then
    fail "$label"
    printf '       unexpected: %s\n' "$pattern" >&2
    printf '       file dump :\n' >&2
    sed 's/^/         /' "$file" >&2
  else
    pass "$label"
  fi
}

assert_unique_key() {
  local file="$1" key="$2" label="$3"
  local count
  count="$(grep -c "^${key}=" "$file" 2>/dev/null || true)"
  if [ "$count" -eq 1 ]; then
    pass "$label"
  else
    fail "$label"
    printf '       key %s appears %s time(s) (expected 1)\n' "$key" "$count" >&2
    printf '       file dump :\n' >&2
    sed 's/^/         /' "$file" >&2
  fi
}

# ---------------------------------------------------------------------------
# Build the mock environment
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
# This fixture qualifies repeatable argument/env handling, not key provisioning.
# Keep the private key writer out of the cloud credential environment.
source "$(dirname "${BASH_SOURCE[0]}")/test-credential-provisioning-fixture.sh"
gp_test_install_credential_fixture "$FAKE_ROOT"
cp "$(dirname "${BASH_SOURCE[0]}")/installation-receipt.mjs" \
   "$FAKE_ROOT/scripts/offline/installation-receipt.mjs"
printf 'lockfileVersion: fixture\n' > "$FAKE_ROOT/pnpm-lock.yaml"

ENV_FILE="$FAKE_ROOT/.env.offline"
# The auto-derived URL form depends on the runtime: TCP on macOS / Linux with
# a default socket; socket-style (postgresql:///db?host=...) on Linux systems
# where _pg_socket_host() detects a non-default directory.  We capture the
# actual written value after the first run rather than hardcoding a form.
DEFAULT_DB_URL=""   # filled in after the first run (see Scenario A below)

# Export so mock scripts can find the state directory.
export MOCK_STATE_DIR="$STATE_DIR"

# ---------------------------------------------------------------------------
# Mock: psql
#   --version  → print a parseable version string
#   -lqt       → list DBs; shows the test DB only after createdb has run
# ---------------------------------------------------------------------------
cat > "$MOCK_BIN/psql" <<'EOF'
#!/usr/bin/env bash
for arg in "$@"; do
  case "$arg" in
    --version) echo "psql (PostgreSQL) 15.6"; exit 0 ;;
    -lqt)
      if [ -f "$MOCK_STATE_DIR/db_created" ]; then
        printf ' guardian_posse_local | postgres | UTF8 | C | C | \n'
      fi
      exit 0
      ;;
  esac
done
exit 0
EOF
chmod +x "$MOCK_BIN/psql"

# ---------------------------------------------------------------------------
# Mock: createdb
#   Marks the DB as existing so subsequent psql -lqt calls include it.
#   A second createdb call for the same DB would normally error "already
#   exists" — here we just exit 0 either way (the real install.sh guard
#   means this is called at most once, but the mock must not fail if hit).
# ---------------------------------------------------------------------------
cat > "$MOCK_BIN/createdb" <<'EOF'
#!/usr/bin/env bash
touch "$MOCK_STATE_DIR/db_created"
exit 0
EOF
chmod +x "$MOCK_BIN/createdb"

# ---------------------------------------------------------------------------
# Mock: pg_isready — always reports the server is up
# ---------------------------------------------------------------------------
cat > "$MOCK_BIN/pg_isready" <<'EOF'
#!/usr/bin/env bash
exit 0
EOF
chmod +x "$MOCK_BIN/pg_isready"

# ---------------------------------------------------------------------------
# Mock: ollama
#   list  → pretend the default model is already present
#   pull  → no-op (model already "there")
#   serve → no-op
# ---------------------------------------------------------------------------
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

# ---------------------------------------------------------------------------
# Mock: curl — pretend the Ollama HTTP API is already responding
# ---------------------------------------------------------------------------
cat > "$MOCK_BIN/curl" <<'EOF'
#!/usr/bin/env bash
exit 0
EOF
chmod +x "$MOCK_BIN/curl"

# ---------------------------------------------------------------------------
# Mock: brew — no-op for all sub-commands
# ---------------------------------------------------------------------------
cat > "$MOCK_BIN/brew" <<'EOF'
#!/usr/bin/env bash
exit 0
EOF
chmod +x "$MOCK_BIN/brew"

# ---------------------------------------------------------------------------
# Mock: systemctl — no-op (used on Linux for ollama service management)
# ---------------------------------------------------------------------------
cat > "$MOCK_BIN/systemctl" <<'EOF'
#!/usr/bin/env bash
exit 0
EOF
chmod +x "$MOCK_BIN/systemctl"

# ---------------------------------------------------------------------------
# Mock: sudo — silently no-op so peer-auth fallback paths never prompt
# ---------------------------------------------------------------------------
cat > "$MOCK_BIN/sudo" <<'EOF'
#!/usr/bin/env bash
exit 0
EOF
chmod +x "$MOCK_BIN/sudo"

# ---------------------------------------------------------------------------
# Mock: pnpm
#   -v / --version  → print a version string so the "pnpm x.y.z OK" line works
#   install / --filter → no-op (we don't want a real workspace install)
# ---------------------------------------------------------------------------
cat > "$MOCK_BIN/pnpm" <<'EOF'
#!/usr/bin/env bash
case "${1:-}" in
  -v|--version) echo "9.0.0" ;;
  *) exit 0 ;;
esac
EOF
chmod +x "$MOCK_BIN/pnpm"

# ---------------------------------------------------------------------------
# Mock: corepack — used when pnpm is missing; not needed here but guard it
# ---------------------------------------------------------------------------
cat > "$MOCK_BIN/corepack" <<'EOF'
#!/usr/bin/env bash
exit 0
EOF
chmod +x "$MOCK_BIN/corepack"

# ---------------------------------------------------------------------------
# Mock: pg_lsclusters — always exits non-zero (no clusters) so the socket
#   detection in _pg_socket_host() falls through to the TCP branch.
# ---------------------------------------------------------------------------
cat > "$MOCK_BIN/pg_lsclusters" <<'EOF'
#!/usr/bin/env bash
exit 1
EOF
chmod +x "$MOCK_BIN/pg_lsclusters"

# Prepend the mock bin directory to PATH so all mocks take precedence.
# Real node, bash, sed, grep, awk, etc. remain on the tail.
ORIGINAL_PATH="$PATH"
export PATH="$MOCK_BIN:$ORIGINAL_PATH"

# ---------------------------------------------------------------------------
# Stub scripts that install.sh invokes as 'bash <path>' at runtime.
# Without these the installer would exit non-zero when the files are absent
# inside the fake repo root.
# ---------------------------------------------------------------------------
mkdir -p "$FAKE_ROOT/scripts/spiderclaw-pi"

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

# ---------------------------------------------------------------------------
# Helper: run install.sh and return its exit code without killing this script
# ---------------------------------------------------------------------------
run_installer() {
  local label="$1"
  shift
  # Run in a sub-shell so set -e in install.sh does not propagate.
  # Unset all PG* env vars so the real Replit environment (PGHOST=helium,
  # etc.) does not leak into _pg_socket_host() and cause a socket-format
  # DATABASE_URL to be written instead of the expected TCP URL.
  if env -u PGHOST -u PGPORT -u PGUSER -u PGDATABASE -u PGPASSWORD \
       bash "$FAKE_ROOT/scripts/offline/install.sh" "$@" \
       >"$WORK_DIR/installer.log" 2>&1; then
    pass "$label — exits 0"
    return 0
  else
    local rc=$?
    fail "$label — exits 0 (got exit $rc)"
    tail -12 "$WORK_DIR/installer.log" >&2
    return 1
  fi
}

# ---------------------------------------------------------------------------
# SCENARIO A: default flags — first run then re-run
# ---------------------------------------------------------------------------
printf '\n--- Scenario A: default flags (no --db-url, no --port) ---\n'

# First run — .env.offline does not yet exist.
run_installer "A: first run"

assert_contains "$ENV_FILE" "AI_PROVIDER_DEFAULT=local"   "A: first run — AI_PROVIDER_DEFAULT written"
assert_contains "$ENV_FILE" "PORT=18800"                  "A: first run — dedicated API PORT written"

# The auto-derived DATABASE_URL form depends on _pg_socket_host(): TCP on
# macOS / default-socket Linux, socket-style on non-default-socket Linux.
# Assert only that a valid postgresql URL was written, not the exact form.
if grep -qE '^DATABASE_URL="postgresql://' "$ENV_FILE"; then
  pass "A: first run — DATABASE_URL written"
else
  fail "A: first run — DATABASE_URL written"
  printf '       expected a line matching: DATABASE_URL="postgresql://...\n' >&2
  sed 's/^/         /' "$ENV_FILE" >&2
fi

# Capture the actual auto-derived URL written on first run so subsequent
# re-run assertions can verify it is NOT clobbered after user customisation.
DEFAULT_DB_URL="$(grep '^DATABASE_URL=' "$ENV_FILE" | head -1 | sed 's/^DATABASE_URL=//' | tr -d '"')"

# Simulate user customisations between runs:
#   - customises SESSION_SECRET (should survive)
#   - adds MY_CUSTOM_KEY (should survive)
#   - changes DATABASE_URL to a custom value (should be preserved)
#   - changes PORT to a custom value (should be preserved)
#   - changes AI_PROVIDER_DEFAULT to "hosted" (should be reset to "local")
CUSTOM_DB_URL="postgresql://myhost:5433/mydb"
cat >> "$ENV_FILE" <<ADDITIONS
MY_CUSTOM_KEY=myvalue
ADDITIONS
# Replace DATABASE_URL and PORT with user-customised values
sed -i.bak 's/^SESSION_SECRET=.*/SESSION_SECRET=supersecret_abc123/' "$ENV_FILE" && rm -f "${ENV_FILE}.bak"
sed -i.bak "s|^DATABASE_URL=.*|DATABASE_URL=\"${CUSTOM_DB_URL}\"|" "$ENV_FILE" && rm -f "${ENV_FILE}.bak"
sed -i.bak "s|^PORT=.*|PORT=9999|" "$ENV_FILE" && rm -f "${ENV_FILE}.bak"
sed -i.bak "s|^AI_PROVIDER_DEFAULT=.*|AI_PROVIDER_DEFAULT=hosted|" "$ENV_FILE" && rm -f "${ENV_FILE}.bak"

# Second run — everything already in place.
run_installer "A: second run (re-run)"

assert_contains     "$ENV_FILE" "SESSION_SECRET=supersecret_abc123"       "A: re-run — SESSION_SECRET preserved"
assert_contains     "$ENV_FILE" "MY_CUSTOM_KEY=myvalue"                   "A: re-run — user-added key preserved"
assert_contains     "$ENV_FILE" "AI_PROVIDER_DEFAULT=local"               "A: re-run — AI_PROVIDER_DEFAULT reset to local"
assert_not_contains "$ENV_FILE" "AI_PROVIDER_DEFAULT=hosted"              "A: re-run — stale AI_PROVIDER_DEFAULT gone"
assert_contains     "$ENV_FILE" "DATABASE_URL=\"${CUSTOM_DB_URL}\""       "A: re-run — custom DATABASE_URL preserved"
assert_not_contains "$ENV_FILE" "DATABASE_URL=\"${DEFAULT_DB_URL}\""      "A: re-run — default DATABASE_URL not substituted"
assert_contains     "$ENV_FILE" "PORT=9999"                               "A: re-run — custom PORT preserved"
assert_not_contains "$ENV_FILE" "PORT=8080"                               "A: re-run — default PORT not overwritten"

# Ensure no key appears more than once (duplicate-line guard).
assert_unique_key "$ENV_FILE" "AI_PROVIDER_DEFAULT"  "A: re-run — AI_PROVIDER_DEFAULT appears exactly once"
assert_unique_key "$ENV_FILE" "DATABASE_URL"          "A: re-run — DATABASE_URL appears exactly once"
assert_unique_key "$ENV_FILE" "PORT"                  "A: re-run — PORT appears exactly once"

# ---------------------------------------------------------------------------
# SCENARIO B: --db-url flag on re-run overwrites even a custom URL
# ---------------------------------------------------------------------------
printf '\n--- Scenario B: --db-url flag on re-run ---\n'

OVERRIDE_URL="postgresql://override-host:9999/overridedb"
run_installer "B: re-run with --db-url" --db-url "$OVERRIDE_URL"

assert_contains     "$ENV_FILE" "DATABASE_URL=\"${OVERRIDE_URL}\""   "B: --db-url written on re-run"
assert_not_contains "$ENV_FILE" "DATABASE_URL=\"${CUSTOM_DB_URL}\""  "B: old custom URL replaced"
assert_unique_key   "$ENV_FILE" "DATABASE_URL"                        "B: DATABASE_URL appears exactly once after --db-url"

# ---------------------------------------------------------------------------
# SCENARIO C: --port flag on re-run overwrites a custom PORT
# ---------------------------------------------------------------------------
printf '\n--- Scenario C: --port flag on re-run ---\n'

run_installer "C: re-run with --port" --port 7777

assert_contains     "$ENV_FILE" "PORT=7777"    "C: --port written on re-run"
assert_not_contains "$ENV_FILE" "PORT=9999"    "C: old custom port replaced"
assert_unique_key   "$ENV_FILE" "PORT"          "C: PORT appears exactly once after --port"

# ---------------------------------------------------------------------------
# SCENARIO D: createdb is not called when DB already exists on second run
# ---------------------------------------------------------------------------
printf '\n--- Scenario D: createdb skipped when DB already exists ---\n'

# Instrument createdb to record how many times it is called.
CALL_LOG="$STATE_DIR/createdb_calls"
cat > "$MOCK_BIN/createdb" <<EOF
#!/usr/bin/env bash
touch "$MOCK_STATE_DIR/db_created"
echo "called" >> "$CALL_LOG"
exit 0
EOF
chmod +x "$MOCK_BIN/createdb"

# Clear call log, then run install.sh once more (DB state file already exists
# from Scenario A, so psql -lqt will report it as present).
rm -f "$CALL_LOG"
run_installer "D: re-run does not call createdb for existing DB"

CREATEDB_CALLS=0
if [ -f "$CALL_LOG" ]; then
  CREATEDB_CALLS="$(wc -l < "$CALL_LOG")"
  CREATEDB_CALLS="${CREATEDB_CALLS// /}"
fi
if [ "$CREATEDB_CALLS" -eq 0 ]; then
  pass "D: createdb not called when DB already exists"
else
  fail "D: createdb not called when DB already exists (called ${CREATEDB_CALLS} time(s))"
fi

# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------
echo
printf 'Results: %d passed, %d failed\n' "$PASS" "$FAIL"
if [ "$FAIL" -gt 0 ]; then
  exit 1
fi
