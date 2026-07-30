#!/usr/bin/env bash
# Test suite: install-mac-hub.sh env-file idempotency and hub-key correctness.
#
# Exercises the hub env-update block in complete isolation — no Homebrew,
# Postgres, Ollama, or system-level changes needed.  Mirrors the structure of
# test-install-env.sh so the two suites stay easy to compare.
#
# Usage:
#   bash scripts/offline/test-mac-hub-env.sh
#   Exit code: 0 = all pass, non-zero = one or more failures.

set -euo pipefail

# ── Helpers ───────────────────────────────────────────────────────────────────
PASS=0
FAIL=0
_TMPDIR="$(mktemp -d)"
trap 'rm -rf "$_TMPDIR"' EXIT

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

# ── apply_hub_env_update ──────────────────────────────────────────────────────
# Replicates the set_env_var function and the "subsequent runs" update block
# from install-mac-hub.sh so tests exercise the real logic in isolation.
#
# SYNC NOTICE — the set_env_var body below MUST stay identical to the copy in:
#   scripts/offline/install-mac-hub.sh  [marker: hub-env-set-fn]
#   scripts/offline/install.sh          [marker: env-set-fn]
#
# The post-merge drift check (scripts/post-merge.sh) watches all three.
# ─────────────────────────────────────────────────────────────────────────────
apply_hub_env_update() {
  local ENV_FILE="$1"
  local DB_URL_OVERRIDE="${2:-}"
  local DATABASE_URL="${3:-postgresql://localhost:5432/guardian_posse_local}"
  local PORT_OVERRIDE="${4:-}"
  local REPO_ROOT="${5:-$_TMPDIR}"

  # SYNC-MARKER-BEGIN: hub-env-set-fn (source: install-mac-hub.sh — keep identical)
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
  # SYNC-MARKER-END: hub-env-set-fn

  # DATABASE_URL — same guard as install.sh / install-mac-hub.sh
  _stored_db="$(grep '^DATABASE_URL=' "$ENV_FILE" 2>/dev/null | head -1 \
    | sed 's/^DATABASE_URL=//' | tr -d '"' || true)"
  if [ -n "$DB_URL_OVERRIDE" ]; then
    set_env_var "DATABASE_URL" "\"$DB_URL_OVERRIDE\""
  elif [ -z "$_stored_db" ] || [ "$_stored_db" = "$DATABASE_URL" ]; then
    set_env_var "DATABASE_URL" "\"$DATABASE_URL\""
  fi

  # PORT
  _stored_port="$(grep '^PORT=' "$ENV_FILE" 2>/dev/null | head -1 \
    | sed 's/^PORT=//' | tr -d '"' || true)"
  if [ -n "$PORT_OVERRIDE" ]; then
    set_env_var "PORT" "$PORT_OVERRIDE"
  elif [ -z "$_stored_port" ] || [ "$_stored_port" = "8080" ]; then
    set_env_var "PORT" "8080"
  fi

  # Hub-specific keys — ALWAYS written (these define the hub role; a stale or
  # absent value would silently break Pi connectivity on the next start).
  set_env_var "HOST"                  "0.0.0.0"
  set_env_var "NODE_ROLE"             "hub"
  set_env_var "PI_HUB_MODE"          "1"
  set_env_var "NUCLEUS_HUB"          "1"
  set_env_var "AI_PROVIDER_DEFAULT"   "local"
  set_env_var "NUCLEUS_ENCODER_URL"   "http://localhost:7340"
  set_env_var "NUCLEUS_DECODER_URL"   "http://localhost:7341"
  set_env_var "NUCLEUS_CODEBOOK_PATH" "${REPO_ROOT}/.nucleus/codebook.json"
  set_env_var "SPIDERCLAW_STATE_DIR"  "${REPO_ROOT}/.nucleus/state"
}

DEFAULT_URL="postgresql://localhost:5432/guardian_posse_local"
CUSTOM_URL="postgresql://myhost:5433/mydb"
OVERRIDE_URL="postgresql://override-host:9999/overridedb"

# ── T1: Fresh env — all hub keys written ─────────────────────────────────────
# Simulates the first time the "subsequent runs" block fires on an env file
# that has the DB/PORT set but no hub keys yet.
ENV="$_TMPDIR/env1"
cat > "$ENV" <<EOF
DATABASE_URL="$DEFAULT_URL"
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

apply_hub_env_update "$ENV"

assert_contains "$ENV" "HOST=0.0.0.0"       "T1: HOST=0.0.0.0 written on first hub run"
assert_contains "$ENV" "NODE_ROLE=hub"       "T1: NODE_ROLE=hub written on first hub run"
assert_contains "$ENV" "PI_HUB_MODE=1"       "T1: PI_HUB_MODE=1 written on first hub run"
assert_contains "$ENV" "NUCLEUS_HUB=1"       "T1: NUCLEUS_HUB=1 written on first hub run"

# ── T2: Re-run idempotency — hub keys not duplicated ─────────────────────────
# Running install-mac-hub.sh twice must not create duplicate key lines.
ENV="$_TMPDIR/env2"
cat > "$ENV" <<EOF
DATABASE_URL="$DEFAULT_URL"
AI_PROVIDER_DEFAULT=local
PORT=8080
HOST=0.0.0.0
NODE_ROLE=hub
PI_HUB_MODE=1
NUCLEUS_HUB=1
EOF

apply_hub_env_update "$ENV"

# Count occurrences — grep -c returns lines matched
_host_count="$(grep -c '^HOST=' "$ENV" || true)"
_role_count="$(grep -c '^NODE_ROLE=' "$ENV" || true)"
_hub_count="$(grep -c '^PI_HUB_MODE=' "$ENV" || true)"
_nuc_count="$(grep -c '^NUCLEUS_HUB=' "$ENV" || true)"

[ "$_host_count"  -eq 1 ] && pass "T2: HOST not duplicated on re-run"       || fail "T2: HOST not duplicated on re-run (count=$_host_count)"
[ "$_role_count"  -eq 1 ] && pass "T2: NODE_ROLE not duplicated on re-run"  || fail "T2: NODE_ROLE not duplicated on re-run (count=$_role_count)"
[ "$_hub_count"   -eq 1 ] && pass "T2: PI_HUB_MODE not duplicated on re-run" || fail "T2: PI_HUB_MODE not duplicated on re-run (count=$_hub_count)"
[ "$_nuc_count"   -eq 1 ] && pass "T2: NUCLEUS_HUB not duplicated on re-run" || fail "T2: NUCLEUS_HUB not duplicated on re-run (count=$_nuc_count)"

# ── T3: Stale HOST value corrected — Pi nodes would be unreachable otherwise ─
# If HOST was somehow set to 127.0.0.1 (localhost-only), re-running the hub
# installer must correct it to 0.0.0.0 so Pi nodes can connect over LAN.
ENV="$_TMPDIR/env3"
cat > "$ENV" <<EOF
DATABASE_URL="$DEFAULT_URL"
AI_PROVIDER_DEFAULT=local
PORT=8080
HOST=127.0.0.1
NODE_ROLE=hub
PI_HUB_MODE=1
NUCLEUS_HUB=1
EOF

apply_hub_env_update "$ENV"

assert_contains     "$ENV" "HOST=0.0.0.0"   "T3: stale HOST=127.0.0.1 corrected to 0.0.0.0"
assert_not_contains "$ENV" "HOST=127.0.0.1" "T3: localhost-only HOST is gone"

# ── T4: NODE_ROLE corrected if wrong ─────────────────────────────────────────
ENV="$_TMPDIR/env4"
cat > "$ENV" <<EOF
DATABASE_URL="$DEFAULT_URL"
PORT=8080
NODE_ROLE=field
PI_HUB_MODE=0
NUCLEUS_HUB=0
EOF

apply_hub_env_update "$ENV"

assert_contains     "$ENV" "NODE_ROLE=hub"  "T4: NODE_ROLE=field corrected to hub"
assert_not_contains "$ENV" "NODE_ROLE=field" "T4: wrong NODE_ROLE is gone"
assert_contains     "$ENV" "PI_HUB_MODE=1"  "T4: PI_HUB_MODE corrected to 1"
assert_contains     "$ENV" "NUCLEUS_HUB=1"  "T4: NUCLEUS_HUB corrected to 1"

# ── T5: User keys (SESSION_SECRET, custom vars) are never disturbed ───────────
ENV="$_TMPDIR/env5"
cat > "$ENV" <<EOF
DATABASE_URL="$CUSTOM_URL"
SESSION_SECRET=supersecret456
MY_CUSTOM_KEY=keepme
PORT=8080
EOF

apply_hub_env_update "$ENV"

assert_contains "$ENV" "SESSION_SECRET=supersecret456" "T5: SESSION_SECRET preserved"
assert_contains "$ENV" "MY_CUSTOM_KEY=keepme"          "T5: arbitrary user key preserved"
assert_contains "$ENV" "DATABASE_URL=\"$CUSTOM_URL\""  "T5: custom DATABASE_URL preserved"

# ── T6: Custom PORT preserved when ≠ 8080 ────────────────────────────────────
ENV="$_TMPDIR/env6"
cat > "$ENV" <<EOF
DATABASE_URL="$DEFAULT_URL"
PORT=9090
EOF

apply_hub_env_update "$ENV"

assert_contains     "$ENV" "PORT=9090" "T6: custom PORT preserved when no --port flag"
assert_not_contains "$ENV" "PORT=8080" "T6: default PORT not substituted for custom"

# ── T7: --port flag overrides a custom PORT ───────────────────────────────────
ENV="$_TMPDIR/env7"
cat > "$ENV" <<EOF
DATABASE_URL="$DEFAULT_URL"
PORT=9090
EOF

apply_hub_env_update "$ENV" "" "$DEFAULT_URL" "4000"

assert_contains     "$ENV" "PORT=4000" "T7: --port flag overwrites custom PORT"
assert_not_contains "$ENV" "PORT=9090" "T7: old custom PORT replaced by --port"

# ── T8: Nucleus URLs written correctly ────────────────────────────────────────
ENV="$_TMPDIR/env8"
cat > "$ENV" <<EOF
DATABASE_URL="$DEFAULT_URL"
PORT=8080
EOF

apply_hub_env_update "$ENV" "" "$DEFAULT_URL" "" "/fake/repo"

assert_contains "$ENV" "NUCLEUS_ENCODER_URL=http://localhost:7340"  "T8: encoder URL correct"
assert_contains "$ENV" "NUCLEUS_DECODER_URL=http://localhost:7341"  "T8: decoder URL correct"
assert_contains "$ENV" "NUCLEUS_CODEBOOK_PATH=/fake/repo/.nucleus/codebook.json" "T8: codebook path uses REPO_ROOT"
assert_contains "$ENV" "SPIDERCLAW_STATE_DIR=/fake/repo/.nucleus/state"           "T8: state dir uses REPO_ROOT"

# ── T9: Read-only env file → non-zero exit with clear error ──────────────────
ENV="$_TMPDIR/env9"
cat > "$ENV" <<EOF
DATABASE_URL="$DEFAULT_URL"
PORT=8080
EOF
chmod 444 "$ENV"

_t9_out=""
_t9_rc=0
_t9_out="$(apply_hub_env_update "$ENV" 2>&1)" || _t9_rc=$?

chmod 644 "$ENV"

[ "$_t9_rc" -ne 0 ] \
  && pass "T9: read-only .env.offline causes non-zero exit" \
  || fail "T9: read-only .env.offline causes non-zero exit"

printf '%s\n' "$_t9_out" | grep -qi "not writable\|read-only\|chmod" \
  && pass "T9: error message names the problem and the fix" \
  || { fail "T9: error message names the problem and the fix"; printf '       got: %s\n' "$_t9_out" >&2; }

# ── T10: Completely empty env file — all hub keys appended cleanly ────────────
ENV="$_TMPDIR/env10"
: > "$ENV"   # empty file

apply_hub_env_update "$ENV"

assert_contains "$ENV" "HOST=0.0.0.0"   "T10: HOST appended to empty file"
assert_contains "$ENV" "NODE_ROLE=hub"  "T10: NODE_ROLE appended to empty file"
assert_contains "$ENV" "PI_HUB_MODE=1" "T10: PI_HUB_MODE appended to empty file"
assert_contains "$ENV" "NUCLEUS_HUB=1" "T10: NUCLEUS_HUB appended to empty file"

# ── Summary ───────────────────────────────────────────────────────────────────
echo
printf 'Results: %d passed, %d failed\n' "$PASS" "$FAIL"
[ "$FAIL" -gt 0 ] && exit 1 || exit 0
