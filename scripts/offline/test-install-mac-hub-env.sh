#!/usr/bin/env bash
# Test suite: install-mac-hub.sh correctly writes and preserves hub-specific
# env keys (HOST, NODE_ROLE, PI_HUB_MODE, NUCLEUS_HUB) in .env.offline.
#
# Exercises the env-file update block in complete isolation — no macOS, Postgres,
# Ollama, Homebrew, or Homebrew-brew dependencies needed.
#
# Verifies:
#   T1:  Fresh file (no hub keys) — all 4 hub keys are written.
#   T2:  Existing file already correct — values unchanged after re-run.
#   T3:  Existing file missing hub keys — all 4 appended.
#   T4:  User-added keys (SESSION_SECRET, MY_CUSTOM_KEY) survive a hub-env update.
#   T5:  No duplicate key lines after re-run.
#   T6:  Wrong HOST value (e.g. 127.0.0.1) — corrected to 0.0.0.0.
#   T7:  Wrong NODE_ROLE value (e.g. node) — corrected to hub.
#   T8:  Read-only .env.offline → non-zero exit with a clear error message.
#
# Usage:
#   bash scripts/offline/test-install-mac-hub-env.sh
#   Exit code: 0 = all pass, non-zero = one or more failures.

set -euo pipefail

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
PASS=0
FAIL=0
_TMPDIR="$(mktemp -d)"
trap 'rm -rf "$_TMPDIR"' EXIT

pass() { printf '  OK  %s\n' "$1"; PASS=$((PASS+1)); }
fail() { printf ' FAIL %s\n' "$1"; FAIL=$((FAIL+1)); }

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
# apply_hub_env_update ENV_FILE [REPO_ROOT_OVERRIDE]
#
# Replicates EXACTLY the set_env_var function and the hub-keys update block
# from install-mac-hub.sh so tests exercise the real logic in isolation.
#
# !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
# SYNC NOTICE — TWO regions below MUST stay identical to install-mac-hub.sh:
#   1. set_env_var body  →  SYNC-MARKER-BEGIN: hub-env-set-fn
#   2. hub keys block    →  SYNC-MARKER-BEGIN: hub-keys-update
#
# A post-merge CI check (scripts/post-merge.sh) will fail the build if either
# region diverges.  Edit BOTH files together.
# !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
# ---------------------------------------------------------------------------
apply_hub_env_update() {
  local ENV_FILE="$1"
  local REPO_ROOT="${2:-$_TMPDIR}"
  local MIGRATION_APPLIED="${3:-0}"
  local MODEL_OVERRIDE="${4:-}"
  local MODEL_ENV_BACKFILL="${5:-0}"
  local OLLAMA_MODEL="${6:-fixture-model}"
  local NUCLEUS_ENCODER_PORT="${7:-7340}"
  local NUCLEUS_DECODER_PORT="${8:-7341}"
  local LOCAL_HUB_DIR="${REPO_ROOT}/.guardian-posse/hub-documents"
  local LOCAL_HUB_ID="test-hub"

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

  # SYNC-MARKER-BEGIN: hub-keys-update (source: install-mac-hub.sh — keep identical)
  set_env_var "HOST"                "0.0.0.0"
  set_env_var "NODE_ROLE"           "hub"
  set_env_var "PI_HUB_MODE"        "1"
  set_env_var "NUCLEUS_HUB"        "1"
  if ! grep -q '^AI_PROVIDER_DEFAULT=' "$ENV_FILE" 2>/dev/null; then
    set_env_var "AI_PROVIDER_DEFAULT" "local"
  fi
  if [ -n "$MODEL_OVERRIDE" ] || [ "$MODEL_ENV_BACKFILL" = 1 ]; then
    set_env_var "AI_LOCAL_MODEL" "$OLLAMA_MODEL"
  fi
  if ! grep -q '^NUCLEUS_ENCODER_URL=.' "$ENV_FILE"; then
    set_env_var "NUCLEUS_ENCODER_URL" "http://localhost:${NUCLEUS_ENCODER_PORT:-7340}"
  fi
  if ! grep -q '^NUCLEUS_DECODER_URL=.' "$ENV_FILE"; then
    set_env_var "NUCLEUS_DECODER_URL" "http://localhost:${NUCLEUS_DECODER_PORT:-7341}"
  fi
  set_env_var "NPM_CONFIG_IGNORE_PNPMFILE" "true"
  set_env_var "npm_config_ignore_pnpmfile" "true"
  set_env_var "COREPACK_ENABLE_NETWORK" "0"
  if [ "$MIGRATION_APPLIED" != 1 ] || ! grep -q '^NUCLEUS_CODEBOOK_PATH=' "$ENV_FILE" 2>/dev/null; then
    set_env_var "NUCLEUS_CODEBOOK_PATH" "${REPO_ROOT}/.nucleus/codebook.json"
  fi
  if [ "$MIGRATION_APPLIED" != 1 ] || ! grep -q '^SPIDERCLAW_STATE_DIR=' "$ENV_FILE" 2>/dev/null; then
    set_env_var "SPIDERCLAW_STATE_DIR" "${REPO_ROOT}/.nucleus/state"
  fi
  if ! grep -q '^SPIDERCLAW_KEYS_DIR=' "$ENV_FILE" 2>/dev/null; then
    set_env_var "SPIDERCLAW_KEYS_DIR" "${REPO_ROOT}/.nucleus/spiderclaw-keys"
  fi
  set_env_var "GP_LOCAL_HUB_DIR" "\"${LOCAL_HUB_DIR}\""
  set_env_var "GP_LOCAL_HUB_ID"  "${LOCAL_HUB_ID}"
  # SYNC-MARKER-END: hub-keys-update
}

# ---------------------------------------------------------------------------
# T1: Fresh file (no hub keys) — all managed Hub keys are appended
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env1"
cat > "$ENV" <<EOF
DATABASE_URL="postgresql://localhost:5432/guardian_posse_local"
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

apply_hub_env_update "$ENV"

assert_contains "$ENV" "HOST=0.0.0.0"   "T1: HOST=0.0.0.0 written to fresh file"
assert_contains "$ENV" "NODE_ROLE=hub"  "T1: NODE_ROLE=hub written to fresh file"
assert_contains "$ENV" "PI_HUB_MODE=1" "T1: PI_HUB_MODE=1 written to fresh file"
assert_contains "$ENV" "NUCLEUS_HUB=1" "T1: NUCLEUS_HUB=1 written to fresh file"
assert_contains "$ENV" "GP_LOCAL_HUB_DIR=\"$_TMPDIR/.guardian-posse/hub-documents\"" \
  "T1: GP_LOCAL_HUB_DIR written to fresh file"
assert_contains "$ENV" "GP_LOCAL_HUB_ID=test-hub" \
  "T1: stable GP_LOCAL_HUB_ID written to fresh file"

# ---------------------------------------------------------------------------
# T1-migration: a completed migration retains existing custom custody paths
# instead of redirecting or initializing state at the default root.
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env1-migration"
cat > "$ENV" <<EOF
NUCLEUS_CODEBOOK_PATH=/private/custody/codebook.json
SPIDERCLAW_STATE_DIR=/private/custody/spiderclaw-state
SPIDERCLAW_KEYS_DIR=/private/custody/spiderclaw-keys
NUCLEUS_CREDENTIALS_DIR=/private/custody/nucleus-identities
EOF
apply_hub_env_update "$ENV" "$_TMPDIR/new-root" 1
assert_contains "$ENV" "NUCLEUS_CODEBOOK_PATH=/private/custody/codebook.json" \
  "T1-migration: external custom codebook custody path survives installer config update"
assert_contains "$ENV" "SPIDERCLAW_STATE_DIR=/private/custody/spiderclaw-state" \
  "T1-migration: external custom state custody path survives installer config update"
assert_contains "$ENV" "SPIDERCLAW_KEYS_DIR=/private/custody/spiderclaw-keys" \
  "T1-migration: existing SpiderClaw keys path survives installer config update"
assert_contains "$ENV" "NUCLEUS_CREDENTIALS_DIR=/private/custody/nucleus-identities" \
  "T1-migration: external Nucleus identities are not redirected to a new root"

# ---------------------------------------------------------------------------
# T2: Existing file already has correct hub keys — values unchanged after re-run
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env2"
cat > "$ENV" <<EOF
DATABASE_URL="postgresql://localhost:5432/guardian_posse_local"
AI_PROVIDER_DEFAULT=local
PORT=8080
HOST=0.0.0.0
NODE_ROLE=hub
PI_HUB_MODE=1
NUCLEUS_HUB=1
EOF

apply_hub_env_update "$ENV"

assert_contains "$ENV" "HOST=0.0.0.0"   "T2: HOST=0.0.0.0 unchanged on re-run"
assert_contains "$ENV" "NODE_ROLE=hub"  "T2: NODE_ROLE=hub unchanged on re-run"
assert_contains "$ENV" "PI_HUB_MODE=1" "T2: PI_HUB_MODE=1 unchanged on re-run"
assert_contains "$ENV" "NUCLEUS_HUB=1" "T2: NUCLEUS_HUB=1 unchanged on re-run"

# ---------------------------------------------------------------------------
# T3: Existing file missing all hub keys — all 4 appended (late-join scenario)
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env3"
cat > "$ENV" <<EOF
DATABASE_URL="postgresql://localhost:5432/guardian_posse_local"
SESSION_SECRET=mysecret
PORT=8080
EOF

apply_hub_env_update "$ENV"

assert_contains "$ENV" "HOST=0.0.0.0"   "T3: HOST=0.0.0.0 appended to file lacking hub keys"
assert_contains "$ENV" "NODE_ROLE=hub"  "T3: NODE_ROLE=hub appended to file lacking hub keys"
assert_contains "$ENV" "PI_HUB_MODE=1" "T3: PI_HUB_MODE=1 appended to file lacking hub keys"
assert_contains "$ENV" "NUCLEUS_HUB=1" "T3: NUCLEUS_HUB=1 appended to file lacking hub keys"

# ---------------------------------------------------------------------------
# T4: User-added keys survive a hub-env update unchanged
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env4"
cat > "$ENV" <<EOF
DATABASE_URL="postgresql://myhost:5433/mydb"
SESSION_SECRET=supersecret123
MY_CUSTOM_KEY=somevalue
GP_RELAY_ID=relay-abc
PORT=9090
EOF

apply_hub_env_update "$ENV"

assert_contains "$ENV" "SESSION_SECRET=supersecret123"         "T4: SESSION_SECRET preserved"
assert_contains "$ENV" "MY_CUSTOM_KEY=somevalue"               "T4: arbitrary user key preserved"
assert_contains "$ENV" "GP_RELAY_ID=relay-abc"                 "T4: GP_RELAY_ID preserved"
assert_contains "$ENV" "DATABASE_URL=\"postgresql://myhost:5433/mydb\"" "T4: custom DATABASE_URL preserved"
assert_contains "$ENV" "PORT=9090"                             "T4: custom PORT preserved"

# Hub keys must also be present
assert_contains "$ENV" "HOST=0.0.0.0"   "T4: HOST=0.0.0.0 still written despite user keys"
assert_contains "$ENV" "NODE_ROLE=hub"  "T4: NODE_ROLE=hub still written despite user keys"
assert_contains "$ENV" "PI_HUB_MODE=1" "T4: PI_HUB_MODE=1 still written despite user keys"
assert_contains "$ENV" "NUCLEUS_HUB=1" "T4: NUCLEUS_HUB=1 still written despite user keys"

# ---------------------------------------------------------------------------
# T5: No duplicate key lines after re-run (idempotency guard)
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env5"
cat > "$ENV" <<EOF
DATABASE_URL="postgresql://localhost:5432/guardian_posse_local"
AI_PROVIDER_DEFAULT=local
PORT=8080
HOST=0.0.0.0
NODE_ROLE=hub
PI_HUB_MODE=1
NUCLEUS_HUB=1
EOF

# Run twice to confirm no duplication
apply_hub_env_update "$ENV"
apply_hub_env_update "$ENV"

assert_unique_key "$ENV" "HOST"          "T5: HOST appears exactly once after two runs"
assert_unique_key "$ENV" "NODE_ROLE"     "T5: NODE_ROLE appears exactly once after two runs"
assert_unique_key "$ENV" "PI_HUB_MODE"  "T5: PI_HUB_MODE appears exactly once after two runs"
assert_unique_key "$ENV" "NUCLEUS_HUB"  "T5: NUCLEUS_HUB appears exactly once after two runs"

# ---------------------------------------------------------------------------
# T6: Wrong HOST value is corrected to 0.0.0.0 (localhost-only bind fixup)
# Pi nodes cannot reach the hub if HOST=127.0.0.1; the script must overwrite.
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env6"
cat > "$ENV" <<EOF
DATABASE_URL="postgresql://localhost:5432/guardian_posse_local"
HOST=127.0.0.1
NODE_ROLE=hub
PI_HUB_MODE=1
NUCLEUS_HUB=1
EOF

apply_hub_env_update "$ENV"

assert_contains     "$ENV" "HOST=0.0.0.0"   "T6: HOST corrected from 127.0.0.1 to 0.0.0.0"
assert_not_contains "$ENV" "HOST=127.0.0.1" "T6: old HOST=127.0.0.1 removed"

# ---------------------------------------------------------------------------
# T7: Wrong NODE_ROLE value is corrected to hub
# If NODE_ROLE=node the API server will refuse Pi telemetry pushes.
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env7"
cat > "$ENV" <<EOF
DATABASE_URL="postgresql://localhost:5432/guardian_posse_local"
HOST=0.0.0.0
NODE_ROLE=node
PI_HUB_MODE=1
NUCLEUS_HUB=1
EOF

apply_hub_env_update "$ENV"

assert_contains     "$ENV" "NODE_ROLE=hub"  "T7: NODE_ROLE corrected from node to hub"
assert_not_contains "$ENV" "NODE_ROLE=node" "T7: old NODE_ROLE=node removed"

# ---------------------------------------------------------------------------
# T8: Read-only .env.offline → set_env_var exits non-zero with a clear error
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env8"
cat > "$ENV" <<EOF
DATABASE_URL="postgresql://localhost:5432/guardian_posse_local"
PORT=8080
EOF
chmod 444 "$ENV"

_t8_out=""
_t8_rc=0
_t8_out="$(apply_hub_env_update "$ENV" 2>&1)" || _t8_rc=$?

# Restore permissions so temp dir cleanup works.
chmod 644 "$ENV"

if [ "$_t8_rc" -ne 0 ]; then
  pass "T8: read-only .env.offline causes non-zero exit"
else
  fail "T8: read-only .env.offline causes non-zero exit"
fi

if printf '%s\n' "$_t8_out" | grep -qi "not writable\|read-only\|chmod"; then
  pass "T8: error output names the problem and the fix"
else
  fail "T8: error output names the problem and the fix"
  printf '       got: %s\n' "$_t8_out" >&2
fi

# File must be unchanged — no hub keys should have been partially written.
assert_not_contains "$ENV" "HOST=0.0.0.0"   "T8: file contents unchanged after read-only abort"
assert_not_contains "$ENV" "NODE_ROLE=hub"  "T8: file not partially modified after read-only abort"

# ---------------------------------------------------------------------------
# T9: Existing codec destinations survive refresh; package-manager policy is explicit.
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env9-endpoints"
printf 'NUCLEUS_ENCODER_URL=http://localhost:17440\nNUCLEUS_DECODER_URL=http://localhost:17441\n' > "$ENV"
apply_hub_env_update "$ENV" "$_TMPDIR" 0 "" 0 fixture-model 18440 18441
assert_contains "$ENV" "NUCLEUS_ENCODER_URL=http://localhost:17440" "T9: custom encoder destination preserved"
assert_contains "$ENV" "NUCLEUS_DECODER_URL=http://localhost:17441" "T9: custom decoder destination preserved"
assert_contains "$ENV" "NPM_CONFIG_IGNORE_PNPMFILE=true" "T9: upper-case pnpmfile guard written"
assert_contains "$ENV" "npm_config_ignore_pnpmfile=true" "T9: lower-case pnpmfile guard written"
assert_contains "$ENV" "COREPACK_ENABLE_NETWORK=0" "T9: Corepack network disabled"

# T10: Empty or absent destinations use the configured role-local ports.
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env10-endpoints"
printf 'NUCLEUS_ENCODER_URL=\n' > "$ENV"
apply_hub_env_update "$ENV" "$_TMPDIR" 0 "" 0 fixture-model 18440 18441
assert_contains "$ENV" "NUCLEUS_ENCODER_URL=http://localhost:18440" "T10: empty encoder uses configured port"
assert_contains "$ENV" "NUCLEUS_DECODER_URL=http://localhost:18441" "T10: missing decoder uses configured port"

# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------
echo
printf 'Results: %d passed, %d failed\n' "$PASS" "$FAIL"
if [ "$FAIL" -gt 0 ]; then
  exit 1
fi
