#!/usr/bin/env bash
# Test suite: DATABASE_URL/PORT preservation across install.sh re-runs.
#
# Exercises the env-file "subsequent runs" block in complete isolation —
# no Postgres, Ollama, or system-level changes needed.
#
# Usage:
#   bash scripts/offline/test-install-env.sh
#   Exit code: 0 = all pass, non-zero = one or more failures.

set -euo pipefail

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
PASS=0
FAIL=0
_TMPDIR="$(mktemp -d)"
trap 'rm -rf "$_TMPDIR"' EXIT

pass() { printf '  OK  %s\n' "$1";                         PASS=$((PASS+1)); }
fail() { printf ' FAIL %s\n' "$1";                         FAIL=$((FAIL+1)); }

# Use -F (fixed string) so URLs with %, @, ?, etc. are not treated as regex.
assert_contains() {
  local file="$1" pattern="$2" label="$3"
  if grep -qF "$pattern" "$file"; then
    pass "$label"
  else
    fail "$label"
    printf '       expected  : %s\n'  "$pattern" >&2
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

# ---------------------------------------------------------------------------
# apply_env_update ENV_FILE DB_URL_OVERRIDE AUTO_DERIVED_URL [PORT_OVERRIDE [UPDATE_URL_ONLY [SELECTED_API_PORT]]]
#
# Replicates EXACTLY the set_env_var function and the subsequent-runs block
# from install.sh so tests exercise the real logic in isolation (no Postgres,
# Ollama, or system-level changes needed).
#
# !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
# SYNC NOTICE — TWO regions below MUST stay identical to install.sh copies:
#   1. set_env_var body  →  SYNC-MARKER-BEGIN: env-set-fn
#   2. db/port guard     →  SYNC-MARKER-BEGIN: db-port-update
#
# A post-merge CI check (scripts/post-merge.sh) will fail the build if either
# region diverges.  Edit BOTH files together.
# !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
# ---------------------------------------------------------------------------
apply_env_update() {
  local ENV_FILE="$1"
  local DB_URL_OVERRIDE="$2"
  local DATABASE_URL="$3"
  local PORT_OVERRIDE="${4:-}"
  local UPDATE_URL_ONLY="${5:-0}"
  # Installer preflight selects a collision-free port before this update block.
  # Supply that observation directly; never probe or change real host listeners.
  local _INSTALL_API_PORT="${6:-${PORT_OVERRIDE:-18800}}"

  # SYNC-MARKER-BEGIN: env-set-fn (source: install.sh — keep identical)
  set_env_var() {
    local key="$1" val="$2"
    # Fail fast with a clear message when the file is not writable so the caller
    # never sees a silent no-op followed by a misleading "updated" message.
    if [ ! -w "$ENV_FILE" ]; then
      printf 'ERROR: .env.offline is not writable (%s).\n' "$ENV_FILE" >&2
      printf 'Clear the read-only attribute and re-run:\n' >&2
      printf '  chmod u+w "%s"\n' "$ENV_FILE" >&2
      exit 1
    fi
    if grep -q "^${key}=" "$ENV_FILE" 2>/dev/null; then
      local _esc_val
      _esc_val="$(printf '%s\n' "$val" | sed 's/\\/\\\\/g; s/&/\\&/g')"
      sed -i.bak "s|^${key}=.*|${key}=${_esc_val}|" "$ENV_FILE" && rm -f "${ENV_FILE}.bak"
    else
      printf '%s=%s\n' "$key" "$val" >> "$ENV_FILE"
    fi
  }
  # SYNC-MARKER-END: env-set-fn

  # REPO_ROOT stub — only used by the Nucleus codec lines below; in the real
  # installer this is the repository root set at script top-level.
  local REPO_ROOT="${REPO_ROOT:-$_TMPDIR}"

  # SYNC-MARKER-BEGIN: db-port-update (source: install.sh — keep identical)
  _stored_db_url="$(grep '^DATABASE_URL=' "$ENV_FILE" 2>/dev/null | head -1 \
    | sed 's/^DATABASE_URL=//' | tr -d '"' || true)"
  if [ -n "$DB_URL_OVERRIDE" ]; then
    set_env_var "DATABASE_URL" "\"$DB_URL_OVERRIDE\""
  elif [ "$UPDATE_URL_ONLY" = 1 ]; then
    set_env_var "DATABASE_URL" "\"$DATABASE_URL\""
  elif [ -z "$_stored_db_url" ] || [ "$_stored_db_url" = "$DATABASE_URL" ]; then
    set_env_var "DATABASE_URL" "\"$DATABASE_URL\""
  else
    :
  fi

  set_env_var "AI_PROVIDER_DEFAULT" "local"
  _stored_port="$(grep '^PORT=' "$ENV_FILE" 2>/dev/null | head -1 \
    | sed 's/^PORT=//' | tr -d '"' || true)"
  if [ -n "$PORT_OVERRIDE" ]; then
    set_env_var "PORT" "$PORT_OVERRIDE"
  elif [ -z "$_stored_port" ]; then
    set_env_var "PORT" "$_INSTALL_API_PORT"
  else
    :
  fi
  # Nucleus Codec field server configuration (idempotent — safe to re-run)
  set_env_var "SPIDERCLAW_STATE_DIR"  "$REPO_ROOT/.nucleus/state"
  if ! grep -q '^SPIDERCLAW_KEYS_DIR=' "$ENV_FILE" 2>/dev/null; then
    set_env_var "SPIDERCLAW_KEYS_DIR" "$REPO_ROOT/.nucleus/spiderclaw-keys"
  fi
  set_env_var "NUCLEUS_ENCODER_URL"   "http://localhost:7340"
  set_env_var "NUCLEUS_DECODER_URL"   "http://localhost:7341"
  set_env_var "NUCLEUS_CODEBOOK_PATH" "$REPO_ROOT/.nucleus/codebook.json"
  # SYNC-MARKER-END: db-port-update
}

DEFAULT_URL="postgresql://localhost:5432/guardian_posse_local"
CUSTOM_URL="postgresql://myhost:5433/mydb"
OVERRIDE_URL="postgresql://override-host:9999/overridedb"
SOCKET_URL="postgresql:///guardian_posse_local?host=/var/run/postgresql/16-main"
SOCKET_DEFAULT_URL="postgresql:///guardian_posse_local?host=/var/run/postgresql"

# ---------------------------------------------------------------------------
# T1: Custom DATABASE_URL is preserved when stored value ≠ default
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env1"
cat > "$ENV" <<EOF
DATABASE_URL="$CUSTOM_URL"
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

apply_env_update "$ENV" "" "$DEFAULT_URL"

assert_contains     "$ENV" "DATABASE_URL=\"$CUSTOM_URL\""   "T1: custom URL preserved when ≠ default"
assert_not_contains "$ENV" "DATABASE_URL=\"$DEFAULT_URL\""  "T1: default URL not substituted for custom"
assert_contains "$ENV" "SPIDERCLAW_KEYS_DIR=$_TMPDIR/.nucleus/spiderclaw-keys" \
  "T1: SpiderClaw identity path is added as a role-local default"

# ---------------------------------------------------------------------------
# T2: Auto-derived URL is written when stored value matches default
#     (idempotent refresh — db name could change across pg installs)
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env2"
cat > "$ENV" <<EOF
DATABASE_URL="$DEFAULT_URL"
AI_PROVIDER_DEFAULT=local
PORT=8080
SPIDERCLAW_KEYS_DIR=/mnt/existing-spiderclaw-keys
EOF

apply_env_update "$ENV" "" "$DEFAULT_URL"

assert_contains "$ENV" "DATABASE_URL=\"$DEFAULT_URL\""  "T2: default URL is updated when stored matches default"
assert_contains "$ENV" "SPIDERCLAW_KEYS_DIR=/mnt/existing-spiderclaw-keys" \
  "T2: existing SpiderClaw identity path is preserved"

# ---------------------------------------------------------------------------
# T3: --db-url flag overwrites a custom URL regardless
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env3"
cat > "$ENV" <<EOF
DATABASE_URL="$CUSTOM_URL"
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

apply_env_update "$ENV" "$OVERRIDE_URL" "$DEFAULT_URL"

assert_contains     "$ENV" "DATABASE_URL=\"$OVERRIDE_URL\""  "T3: --db-url flag overwrites custom URL"
assert_not_contains "$ENV" "DATABASE_URL=\"$CUSTOM_URL\""    "T3: old custom URL is replaced by --db-url"

# ---------------------------------------------------------------------------
# T4: --db-url flag overwrites even the default URL
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env4"
cat > "$ENV" <<EOF
DATABASE_URL="$DEFAULT_URL"
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

apply_env_update "$ENV" "$OVERRIDE_URL" "$DEFAULT_URL"

assert_contains     "$ENV" "DATABASE_URL=\"$OVERRIDE_URL\""  "T4: --db-url overwrites default URL too"
assert_not_contains "$ENV" "DATABASE_URL=\"$DEFAULT_URL\""   "T4: old default replaced by --db-url"

# ---------------------------------------------------------------------------
# T5: URL with special characters (@, %, :, ?, =) is preserved intact
#     Regression guard: sed uses | as delimiter so these should be safe;
#     grep -q receives only the key prefix, not the value.
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env5"
SPECIAL_URL='postgresql://admin%40corp:p%40ssw0rd@db.internal:5432/mydb?sslmode=require&connect_timeout=5'
cat > "$ENV" <<EOF
DATABASE_URL="$SPECIAL_URL"
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

apply_env_update "$ENV" "" "$DEFAULT_URL"

assert_contains     "$ENV" "DATABASE_URL=\"$SPECIAL_URL\""  "T5: special-char URL preserved intact"
assert_not_contains "$ENV" "DATABASE_URL=\"$DEFAULT_URL\""  "T5: default not substituted for special-char URL"

# ---------------------------------------------------------------------------
# T6: --db-url correctly writes a URL that contains special characters
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env6"
cat > "$ENV" <<EOF
DATABASE_URL="$DEFAULT_URL"
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

apply_env_update "$ENV" "$SPECIAL_URL" "$DEFAULT_URL"

assert_contains     "$ENV" "DATABASE_URL=\"$SPECIAL_URL\""  "T6: --db-url writes special-char URL correctly"
assert_not_contains "$ENV" "DATABASE_URL=\"$DEFAULT_URL\""  "T6: default replaced by special-char --db-url"

# ---------------------------------------------------------------------------
# T7: User-added keys (SESSION_SECRET, custom vars) are never disturbed
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env7"
cat > "$ENV" <<EOF
DATABASE_URL="$CUSTOM_URL"
AI_PROVIDER_DEFAULT=local
SESSION_SECRET=supersecret123
MY_CUSTOM_KEY=somevalue
PORT=8080
EOF

apply_env_update "$ENV" "" "$DEFAULT_URL"

assert_contains "$ENV" "SESSION_SECRET=supersecret123"      "T7: SESSION_SECRET preserved"
assert_contains "$ENV" "MY_CUSTOM_KEY=somevalue"            "T7: arbitrary user key preserved"
assert_contains "$ENV" "DATABASE_URL=\"$CUSTOM_URL\""       "T7: custom URL still preserved alongside user keys"

# ---------------------------------------------------------------------------
# T8: Missing DATABASE_URL in file (empty stored value) treated as default
#     — set_env_var appends it; the [ -z ] branch fires.
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env8"
cat > "$ENV" <<EOF
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

apply_env_update "$ENV" "" "$DEFAULT_URL"

assert_contains "$ENV" "DATABASE_URL=\"$DEFAULT_URL\""  "T8: missing DATABASE_URL filled in with auto-derived"

# ---------------------------------------------------------------------------
# T9: AI_PROVIDER_DEFAULT is always reset; custom PORT is preserved when ≠ 8080
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env9"
cat > "$ENV" <<EOF
DATABASE_URL="$CUSTOM_URL"
AI_PROVIDER_DEFAULT=hosted
PORT=3000
EOF

apply_env_update "$ENV" "" "$DEFAULT_URL"

assert_contains     "$ENV" "AI_PROVIDER_DEFAULT=local"  "T9: AI_PROVIDER_DEFAULT reset to local"
assert_contains     "$ENV" "PORT=3000"                  "T9: custom PORT preserved when no --port flag"
assert_not_contains "$ENV" "PORT=8080"                  "T9: default PORT not substituted for custom"

# ---------------------------------------------------------------------------
# T10: --port flag overwrites a custom PORT
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env10"
cat > "$ENV" <<EOF
DATABASE_URL="$CUSTOM_URL"
AI_PROVIDER_DEFAULT=local
PORT=3000
EOF

apply_env_update "$ENV" "" "$DEFAULT_URL" "9090"

assert_contains     "$ENV" "PORT=9090"   "T10: --port flag overwrites custom PORT"
assert_not_contains "$ENV" "PORT=3000"   "T10: old custom PORT replaced by --port"

# ---------------------------------------------------------------------------
# T11: Existing PORT=8080 is preserved even when preflight selects another port
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env11"
cat > "$ENV" <<EOF
DATABASE_URL="$CUSTOM_URL"
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

apply_env_update "$ENV" "" "$DEFAULT_URL" "" 0 18801

assert_contains "$ENV" "PORT=8080"  "T11: existing PORT=8080 preserved on re-run"

# ---------------------------------------------------------------------------
# T12: Socket URL as auto-derived — stored matches → refreshed on re-run
# (Peer-auth system where install.sh wrote a socket URL; re-run should
# keep writing the same socket URL as long as the user has not customised.)
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env12"
cat > "$ENV" <<EOF
DATABASE_URL="$SOCKET_URL"
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

apply_env_update "$ENV" "" "$SOCKET_URL"

assert_contains     "$ENV" "DATABASE_URL=\"$SOCKET_URL\""   "T12: socket URL refreshed when stored matches socket default"
assert_not_contains "$ENV" "DATABASE_URL=\"$DEFAULT_URL\""  "T12: TCP URL not substituted for socket default"

# ---------------------------------------------------------------------------
# T13: Socket URL as auto-derived — stored is a custom TCP URL → preserved
# (User customised DATABASE_URL after a socket install; re-run must not
# clobber it with the newly-derived socket URL.)
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env13"
cat > "$ENV" <<EOF
DATABASE_URL="$CUSTOM_URL"
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

apply_env_update "$ENV" "" "$SOCKET_URL"

assert_contains     "$ENV" "DATABASE_URL=\"$CUSTOM_URL\""  "T13: custom URL preserved when auto-derived switched to socket"
assert_not_contains "$ENV" "DATABASE_URL=\"$SOCKET_URL\""  "T13: socket auto-derived not substituted for custom URL"

# ---------------------------------------------------------------------------
# T14: Default-dir socket URL as auto-derived — stored matches → refreshed
# (Peer-auth with default /var/run/postgresql socket; no custom dir.)
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env14"
cat > "$ENV" <<EOF
DATABASE_URL="$SOCKET_DEFAULT_URL"
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

apply_env_update "$ENV" "" "$SOCKET_DEFAULT_URL"

assert_contains     "$ENV" "DATABASE_URL=\"$SOCKET_DEFAULT_URL\""  "T14: default-socket URL refreshed when stored matches"
assert_not_contains "$ENV" "DATABASE_URL=\"$DEFAULT_URL\""         "T14: TCP URL not substituted for default-socket URL"

# ---------------------------------------------------------------------------
# T15: --db-url flag overwrites a socket URL
# (Even when the system derived a socket URL, --db-url takes precedence.)
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env15"
cat > "$ENV" <<EOF
DATABASE_URL="$SOCKET_URL"
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

apply_env_update "$ENV" "$OVERRIDE_URL" "$SOCKET_URL"

assert_contains     "$ENV" "DATABASE_URL=\"$OVERRIDE_URL\""  "T15: --db-url overwrites socket URL"
assert_not_contains "$ENV" "DATABASE_URL=\"$SOCKET_URL\""    "T15: socket URL replaced by --db-url"

# ---------------------------------------------------------------------------
# T16: --update-url overwrites a previously customised URL
#      Simulates a PostgreSQL major-version upgrade where the socket directory
#      moved from /var/run/postgresql/16-main to /var/run/postgresql/17-main.
#      The user had customised DATABASE_URL; --update-url MUST overwrite it.
# ---------------------------------------------------------------------------
SOCKET_OLD="postgresql:///guardian_posse_local?host=/var/run/postgresql/16-main"
SOCKET_NEW="postgresql:///guardian_posse_local?host=/var/run/postgresql/17-main"

ENV="$_TMPDIR/env16"
cat > "$ENV" <<EOF
DATABASE_URL="$SOCKET_OLD"
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

apply_env_update "$ENV" "" "$SOCKET_NEW" "" 1

assert_contains     "$ENV" "DATABASE_URL=\"$SOCKET_NEW\""  "T16: --update-url writes newly detected socket URL"
assert_not_contains "$ENV" "DATABASE_URL=\"$SOCKET_OLD\""  "T16: old PG-16 socket URL is replaced"

# ---------------------------------------------------------------------------
# T17: --update-url leaves all non-DATABASE_URL keys untouched
#      SESSION_SECRET, MY_CUSTOM_KEY, and a customised PORT must survive a
#      --update-url run unchanged.  Regression guard against accidentally
#      clobbering user-added env vars when only DATABASE_URL should move.
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env17"
cat > "$ENV" <<EOF
DATABASE_URL="$SOCKET_OLD"
AI_PROVIDER_DEFAULT=local
SESSION_SECRET=supersecret999
MY_CUSTOM_KEY=keepme
PORT=3001
EOF

apply_env_update "$ENV" "" "$SOCKET_NEW" "" 1

assert_contains     "$ENV" "DATABASE_URL=\"$SOCKET_NEW\""   "T17: --update-url writes new socket URL"
assert_not_contains "$ENV" "DATABASE_URL=\"$SOCKET_OLD\""   "T17: old socket URL is gone after --update-url"
assert_contains     "$ENV" "SESSION_SECRET=supersecret999"  "T17: SESSION_SECRET untouched by --update-url"
assert_contains     "$ENV" "MY_CUSTOM_KEY=keepme"           "T17: custom user key untouched by --update-url"
assert_contains     "$ENV" "PORT=3001"                      "T17: customised PORT untouched by --update-url"
assert_not_contains "$ENV" "PORT=8080"                      "T17: default PORT not injected by --update-url"

# ---------------------------------------------------------------------------
# T18: read-only .env.offline → set_env_var exits non-zero with a clear error
#
# Scenario: the file exists but its write bit is cleared (e.g. the user ran
# chmod 444, or the backup software set the read-only attribute).  set_env_var
# must NOT silently leave the file unchanged; it must abort with a non-zero
# exit code and print a helpful message naming the file and the fix.
#
# Coverage note — Nucleus/SpiderClaw keys (NUCLEUS_ENCODER_URL, NUCLEUS_DECODER_URL,
# NUCLEUS_CODEBOOK_PATH, SPIDERCLAW_STATE_DIR, SPIDERCLAW_KEYS_DIR):
#   The set_env_var guard ( [ ! -w "$ENV_FILE" ] → exit 1 ) sits at the very
#   TOP of the function, before any key-specific logic.  Every write in the
#   db-port-update SYNC region — including the Nucleus/SpiderClaw keys — goes
#   through exactly this function.  The very first call (DATABASE_URL) aborts
#   the entire block when the file is read-only, so the Nucleus keys can never
#   be silently left unset either.  T18b below additionally exercises those
#   keys directly to make this guarantee explicit and regression-proof.
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env18"
cat > "$ENV" <<EOF
DATABASE_URL="$DEFAULT_URL"
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF
chmod 444 "$ENV"

# apply_env_update calls set_env_var; run in a subshell so set -e does not
# abort the test runner itself.  Capture stderr for message assertion.
_t18_out=""
_t18_rc=0
_t18_out="$(apply_env_update "$ENV" "" "$DEFAULT_URL" 2>&1)" || _t18_rc=$?

# Restore permissions before any assertions so the temp dir can be cleaned up.
chmod 644 "$ENV"

if [ "$_t18_rc" -ne 0 ]; then
  pass "T18: read-only .env.offline causes non-zero exit from set_env_var"
else
  fail "T18: read-only .env.offline causes non-zero exit from set_env_var"
fi

if printf '%s\n' "$_t18_out" | grep -qi "not writable\|read-only\|chmod"; then
  pass "T18: error output names the problem and the fix"
else
  fail "T18: error output names the problem and the fix"
  printf '       got: %s\n' "$_t18_out" >&2
fi

# The file must be unchanged — the DATABASE_URL must still be the original
# value (no partial write, no truncation).
assert_contains "$ENV" "DATABASE_URL=\"$DEFAULT_URL\""  "T18: file contents unchanged after read-only abort"

# ---------------------------------------------------------------------------
# T18b: read-only .env.offline blocks Nucleus/SpiderClaw key writes specifically
#
# Purpose: directly exercise the Nucleus/SpiderClaw codec key paths
# (NUCLEUS_ENCODER_URL, NUCLEUS_DECODER_URL, NUCLEUS_CODEBOOK_PATH,
# SPIDERCLAW_STATE_DIR, SPIDERCLAW_KEYS_DIR) against a read-only file, rather than relying solely
# on the DATABASE_URL write being the first to trip the guard.
#
# Approach: apply_env_update always writes DATABASE_URL before reaching the
# Nucleus lines.  To isolate the Nucleus paths we use a purpose-built helper
# (_apply_nucleus_only) that replicates set_env_var and calls it only for
# those four keys — exactly as the db-port-update SYNC block does.
# ---------------------------------------------------------------------------

# _apply_nucleus_only ENV_FILE REPO_ROOT
#   Calls set_env_var for the Nucleus/SpiderClaw config keys only. Uses the same
#   set_env_var implementation as apply_env_update (and therefore install.sh).
_apply_nucleus_only() {
  local ENV_FILE="$1"
  local REPO_ROOT="${2:-$_TMPDIR}"

  # Inline set_env_var — identical guard logic to the SYNC-MARKER copy above.
  # This is intentionally NOT a sync-checked copy; it exists only to let
  # T18b reach the Nucleus key writes without going through DATABASE_URL first.
  set_env_var() {
    local key="$1" val="$2"
    if [ ! -w "$ENV_FILE" ]; then
      printf 'ERROR: .env.offline is not writable (%s).\n' "$ENV_FILE" >&2
      printf 'Clear the read-only attribute and re-run:\n' >&2
      printf '  chmod u+w "%s"\n' "$ENV_FILE" >&2
      exit 1
    fi
    if grep -q "^${key}=" "$ENV_FILE" 2>/dev/null; then
      local _esc_val
      _esc_val="$(printf '%s\n' "$val" | sed 's/\\/\\\\/g; s/&/\\&/g')"
      sed -i.bak "s|^${key}=.*|${key}=${_esc_val}|" "$ENV_FILE" && rm -f "${ENV_FILE}.bak"
    else
      printf '%s=%s\n' "$key" "$val" >> "$ENV_FILE"
    fi
  }

  # Nucleus Codec field server configuration — mirrors db-port-update SYNC block.
  set_env_var "SPIDERCLAW_STATE_DIR"  "$REPO_ROOT/.nucleus/state"
  if ! grep -q '^SPIDERCLAW_KEYS_DIR=' "$ENV_FILE" 2>/dev/null; then
    set_env_var "SPIDERCLAW_KEYS_DIR" "$REPO_ROOT/.nucleus/spiderclaw-keys"
  fi
  set_env_var "NUCLEUS_ENCODER_URL"   "http://localhost:7340"
  set_env_var "NUCLEUS_DECODER_URL"   "http://localhost:7341"
  set_env_var "NUCLEUS_CODEBOOK_PATH" "$REPO_ROOT/.nucleus/codebook.json"
}

ENV="$_TMPDIR/env18b"
cat > "$ENV" <<EOF
DATABASE_URL="$DEFAULT_URL"
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF
chmod 444 "$ENV"

_t18b_out=""
_t18b_rc=0
_t18b_out="$(_apply_nucleus_only "$ENV" "$_TMPDIR" 2>&1)" || _t18b_rc=$?

chmod 644 "$ENV"

if [ "$_t18b_rc" -ne 0 ]; then
  pass "T18b: read-only file blocks NUCLEUS_ENCODER_URL write with non-zero exit"
else
  fail "T18b: read-only file blocks NUCLEUS_ENCODER_URL write with non-zero exit"
fi

if printf '%s\n' "$_t18b_out" | grep -qi "not writable\|read-only\|chmod"; then
  pass "T18b: error message names the problem and the fix for Nucleus key write"
else
  fail "T18b: error message names the problem and the fix for Nucleus key write"
  printf '       got: %s\n' "$_t18b_out" >&2
fi

# None of the Nucleus/SpiderClaw keys should have been written.
assert_not_contains "$ENV" "NUCLEUS_ENCODER_URL"   "T18b: NUCLEUS_ENCODER_URL not written to read-only file"
assert_not_contains "$ENV" "NUCLEUS_DECODER_URL"   "T18b: NUCLEUS_DECODER_URL not written to read-only file"
assert_not_contains "$ENV" "NUCLEUS_CODEBOOK_PATH" "T18b: NUCLEUS_CODEBOOK_PATH not written to read-only file"
assert_not_contains "$ENV" "SPIDERCLAW_STATE_DIR"  "T18b: SPIDERCLAW_STATE_DIR not written to read-only file"
assert_not_contains "$ENV" "SPIDERCLAW_KEYS_DIR"  "T18b: SPIDERCLAW_KEYS_DIR not written to read-only file"

# ---------------------------------------------------------------------------
# T19: Missing PORT uses the preflight-selected API port, not gateway 8080.
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env19"
printf 'DATABASE_URL="%s"\n' "$CUSTOM_URL" > "$ENV"
apply_env_update "$ENV" "" "$DEFAULT_URL" "" 0 18801
assert_contains "$ENV" "PORT=18801" "T19: missing PORT uses preflight-selected API port"
assert_not_contains "$ENV" "PORT=8080" "T19: missing PORT does not adopt gateway port"

# T20: Empty PORT uses the fallback supplied by installer preflight.
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env20"
printf 'DATABASE_URL="%s"\nPORT=\n' "$CUSTOM_URL" > "$ENV"
apply_env_update "$ENV" "" "$DEFAULT_URL"
assert_contains "$ENV" "PORT=18800" "T20: empty PORT uses installer fallback"

# T21: Explicit override wins over both stored and preflight-selected values.
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env21"
printf 'DATABASE_URL="%s"\nPORT=3000\n' "$CUSTOM_URL" > "$ENV"
apply_env_update "$ENV" "" "$DEFAULT_URL" 9090 0 18801
assert_contains "$ENV" "PORT=9090" "T21: explicit PORT override takes precedence"
assert_not_contains "$ENV" "PORT=18801" "T21: preflight selection does not replace explicit override"

# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------
echo
printf 'Results: %d passed, %d failed\n' "$PASS" "$FAIL"
if [ "$FAIL" -gt 0 ]; then
  exit 1
fi
