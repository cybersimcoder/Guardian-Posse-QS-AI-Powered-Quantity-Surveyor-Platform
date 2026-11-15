#!/usr/bin/env bash
# Test suite: peer-auth warning on _pg_list_dbs failure.
#
# Exercises the _list_dbs block of install.sh (~lines 324-336) in complete
# isolation — no real PostgreSQL, Ollama, Homebrew, pnpm, or system-level
# changes needed.  Every external command is stubbed with a lightweight mock.
#
# Tests covered:
#   L1  Both psql -lqt attempts fail; no detectable socket
#       → "Could not list databases" warning appears
#       → "(Detected socket directory: …)" line is absent
#   L2  Both psql -lqt attempts fail; PGHOST set to a fake socket path
#       → "Could not list databases" warning appears
#       → "(Detected socket directory: <path>)" line appears
#
# Usage:
#   bash scripts/offline/test-peer-auth-warning.sh
#   Exit code: 0 = all pass, non-zero = one or more failures.

set -euo pipefail

PASS=0
FAIL=0

pass() { printf '  OK  %s\n' "$1"; PASS=$((PASS+1)); }
fail() { printf ' FAIL %s\n' "$1"; FAIL=$((FAIL+1)); }

assert_contains() {
  local text="$1" pattern="$2" label="$3"
  if printf '%s\n' "$text" | grep -qF -- "$pattern"; then
    pass "$label"
  else
    fail "$label"
    printf '       expected  : %s\n' "$pattern" >&2
    printf '       actual output:\n' >&2
    printf '%s\n' "$text" | sed 's/^/         /' >&2
  fi
}

assert_not_contains() {
  local text="$1" pattern="$2" label="$3"
  if printf '%s\n' "$text" | grep -qF -- "$pattern"; then
    fail "$label"
    printf '       unexpected: %s\n' "$pattern" >&2
    printf '       actual output:\n' >&2
    printf '%s\n' "$text" | sed 's/^/         /' >&2
  else
    pass "$label"
  fi
}

# ---------------------------------------------------------------------------
# Build a mock environment that install.sh can run inside without real deps
# ---------------------------------------------------------------------------
WORK_DIR="$(mktemp -d)"
trap 'rm -rf "$WORK_DIR"' EXIT

MOCK_BIN="$WORK_DIR/mock-bin"
FAKE_ROOT="$WORK_DIR/repo"

mkdir -p "$MOCK_BIN" "$FAKE_ROOT/scripts/offline"

# Copy install.sh into the fake repo so REPO_ROOT resolves to $FAKE_ROOT.
cp "$(dirname "${BASH_SOURCE[0]}")/install.sh" "$FAKE_ROOT/scripts/offline/install.sh"
source "$(dirname "${BASH_SOURCE[0]}")/test-port-preflight-fixture.sh"
gp_test_install_port_probe_fixture "$FAKE_ROOT" "$MOCK_BIN"
# Peer-auth diagnostics do not qualify private key provisioning.
source "$(dirname "${BASH_SOURCE[0]}")/test-credential-provisioning-fixture.sh"
gp_test_install_credential_fixture "$FAKE_ROOT"
cp "$(dirname "${BASH_SOURCE[0]}")/installation-receipt.mjs" \
   "$FAKE_ROOT/scripts/offline/installation-receipt.mjs"
printf 'lockfileVersion: fixture\n' > "$FAKE_ROOT/pnpm-lock.yaml"

# --- psql -------------------------------------------------------------------
# Succeeds for --version (PostgreSQL detection), exits 1 for -lqt to
# simulate peer authentication blocking database listing.
cat > "$MOCK_BIN/psql" <<'EOF'
#!/usr/bin/env bash
for arg in "$@"; do
  case "$arg" in
    --version) echo "psql (PostgreSQL) 15.6"; exit 0 ;;
    -lqt)      exit 1 ;;
  esac
done
exit 0
EOF
chmod +x "$MOCK_BIN/psql"

# --- sudo -------------------------------------------------------------------
# Exits 1 whenever the argument list contains -lqt (covers _sudo_pg_run's
# "sudo -u postgres psql -lqt" call).  All other sudo invocations succeed.
cat > "$MOCK_BIN/sudo" <<'EOF'
#!/usr/bin/env bash
for arg in "$@"; do
  case "$arg" in
    -lqt) exit 1 ;;
  esac
done
exit 0
EOF
chmod +x "$MOCK_BIN/sudo"

# --- pg_isready -------------------------------------------------------------
cat > "$MOCK_BIN/pg_isready" <<'EOF'
#!/usr/bin/env bash
exit 0
EOF
chmod +x "$MOCK_BIN/pg_isready"

# --- createdb ---------------------------------------------------------------
# Succeeds unconditionally so the script can finish after the list-dbs block.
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
# Helper: run install.sh, capture combined stdout+stderr in _LAST_OUTPUT,
# capture exit code in _LAST_RC.  Does NOT propagate the exit code — callers
# read $_LAST_RC directly so they can assert the exact value.
# ---------------------------------------------------------------------------
_LAST_OUTPUT=""
_LAST_RC=0
run_installer_capture() {
  _LAST_OUTPUT="$(bash "$FAKE_ROOT/scripts/offline/install.sh" "$@" 2>&1)" \
    && _LAST_RC=0 || _LAST_RC=$?
}

# ---------------------------------------------------------------------------
# L1  Both psql -lqt attempts fail; no detectable socket
#     → warning appears, socket directory line absent
# ---------------------------------------------------------------------------
printf '\n--- L1: peer-auth warning without a detectable socket ---\n'

# Ensure PGHOST is unset so _pg_socket_host returns empty.
unset PGHOST 2>/dev/null || true

run_installer_capture

assert_contains "$_LAST_OUTPUT" \
  "Could not list databases" \
  "L1: 'Could not list databases' warning emitted"

assert_contains "$_LAST_OUTPUT" \
  "peer authentication" \
  "L1: 'peer authentication' explanation emitted"

assert_contains "$_LAST_OUTPUT" \
  "Continuing" \
  "L1: 'Continuing' advisory emitted"

assert_not_contains "$_LAST_OUTPUT" \
  "Detected socket directory" \
  "L1: no socket-directory line when socket is undetectable"

# ---------------------------------------------------------------------------
# L2  Both psql -lqt attempts fail; PGHOST points to a fake socket directory
#     → warning appears WITH the "(Detected socket directory: …)" line
# ---------------------------------------------------------------------------
printf '\n--- L2: peer-auth warning with a detectable socket path ---\n'

FAKE_SOCK_DIR="/tmp/pg-test-peer-auth-$$"
export PGHOST="$FAKE_SOCK_DIR"

run_installer_capture

assert_contains "$_LAST_OUTPUT" \
  "Could not list databases" \
  "L2: 'Could not list databases' warning emitted"

assert_contains "$_LAST_OUTPUT" \
  "peer authentication" \
  "L2: 'peer authentication' explanation emitted"

assert_contains "$_LAST_OUTPUT" \
  "Detected socket directory: $FAKE_SOCK_DIR" \
  "L2: socket-directory line contains the PGHOST path"

unset PGHOST 2>/dev/null || true

# ---------------------------------------------------------------------------
# L3  psql -lqt fails AND createdb also fails (both attempts)
#     → "Could not list databases" warning appears
#     → "createdb attempts failed" warning appears
#     → Hint to run 'sudo -u postgres createdb ...' is emitted
# ---------------------------------------------------------------------------
printf '\n--- L3: peer-auth warning when createdb also fails ---\n'

# Make createdb always fail (simulates peer auth blocking DB creation too).
cat > "$MOCK_BIN/createdb" <<'EOF'
#!/usr/bin/env bash
exit 1
EOF
chmod +x "$MOCK_BIN/createdb"

# Make sudo exit 1 for -lqt (psql listing) AND for createdb invocations.
cat > "$MOCK_BIN/sudo" <<'EOF'
#!/usr/bin/env bash
for arg in "$@"; do
  case "$arg" in
    -lqt)    exit 1 ;;
    createdb) exit 1 ;;
  esac
done
exit 0
EOF
chmod +x "$MOCK_BIN/sudo"

# Add stub scripts so the installer can reach the createdb section.
mkdir -p "$FAKE_ROOT/scripts/spiderclaw-pi"
for _stub in \
    "$FAKE_ROOT/scripts/offline/start.sh" \
    "$FAKE_ROOT/scripts/offline/provision-governed-nucleus-runtime.sh" \
    "$FAKE_ROOT/scripts/offline/install-usb-watcher.sh" \
    "$FAKE_ROOT/scripts/offline/install-autostart.sh" \
    "$FAKE_ROOT/scripts/offline/first-boot-register.sh" \
    "$FAKE_ROOT/scripts/offline/seed-reg-corpus.sh" \
    "$FAKE_ROOT/scripts/spiderclaw-pi/install-isabelle-harness.sh"
do
  printf '#!/usr/bin/env bash\nexit 0\n' > "$_stub"
  chmod +x "$_stub"
done

unset PGHOST 2>/dev/null || true
run_installer_capture

assert_contains "$_LAST_OUTPUT" \
  "Could not list databases" \
  "L3: 'Could not list databases' warning still emitted when createdb also fails"

assert_contains "$_LAST_OUTPUT" \
  "createdb" \
  "L3: createdb hint surfaced when both createdb attempts fail"

assert_contains "$_LAST_OUTPUT" \
  "postgres" \
  "L3: 'sudo -u postgres' hint emitted in createdb failure message"

# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------
echo
printf 'Results: %d passed, %d failed\n' "$PASS" "$FAIL"
if [ "$FAIL" -gt 0 ]; then
  exit 1
fi
