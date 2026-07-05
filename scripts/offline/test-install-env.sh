#!/usr/bin/env bash
# Test suite: DATABASE_URL preservation across install.sh re-runs.
#
# Exercises the env-file "subsequent runs" block (install.sh lines 277-300)
# in complete isolation — no Postgres, Ollama, or system-level changes needed.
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
# apply_env_update ENV_FILE DB_URL_OVERRIDE AUTO_DERIVED_URL
#
# Replicates EXACTLY the set_env_var function and the subsequent-runs block
# from install.sh so tests exercise the real logic in isolation (no Postgres,
# Ollama, or system-level changes needed).
#
# !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
# SYNC NOTICE — the set_env_var body below MUST stay identical to the copy in:
#   scripts/offline/install.sh  (look for SYNC-MARKER-BEGIN: env-set-fn)
#
# If you change set_env_var in install.sh you MUST update this copy too.
# A post-merge CI check (scripts/post-merge.sh) will fail the build if the
# two copies diverge.
# !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
# ---------------------------------------------------------------------------
apply_env_update() {
  local ENV_FILE="$1"
  local DB_URL_OVERRIDE="$2"
  local DATABASE_URL="$3"

  # SYNC-MARKER-BEGIN: env-set-fn (source: install.sh — keep identical)
  set_env_var() {
    local key="$1" val="$2"
    if grep -q "^${key}=" "$ENV_FILE" 2>/dev/null; then
      local _esc_val
      _esc_val="$(printf '%s\n' "$val" | sed 's/\\/\\\\/g; s/&/\\&/g')"
      sed -i.bak "s|^${key}=.*|${key}=${_esc_val}|" "$ENV_FILE" && rm -f "${ENV_FILE}.bak"
    else
      printf '%s=%s\n' "$key" "$val" >> "$ENV_FILE"
    fi
  }
  # SYNC-MARKER-END: env-set-fn

  # Replicated verbatim from install.sh (subsequent-runs block).
  _stored_db_url="$(grep '^DATABASE_URL=' "$ENV_FILE" 2>/dev/null | head -1 \
    | sed 's/^DATABASE_URL=//' | tr -d '"' || true)"
  if [ -n "$DB_URL_OVERRIDE" ]; then
    set_env_var "DATABASE_URL" "\"$DB_URL_OVERRIDE\""
  elif [ -z "$_stored_db_url" ] || [ "$_stored_db_url" = "$DATABASE_URL" ]; then
    set_env_var "DATABASE_URL" "\"$DATABASE_URL\""
  fi
  # else: custom value present and != default → leave untouched (no call).

  set_env_var "AI_PROVIDER_DEFAULT" "local"
  set_env_var "PORT" "8080"
}

DEFAULT_URL="postgresql://localhost:5432/guardian_posse_local"
CUSTOM_URL="postgresql://myhost:5433/mydb"
OVERRIDE_URL="postgresql://override-host:9999/overridedb"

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

# ---------------------------------------------------------------------------
# T2: Auto-derived URL is written when stored value matches default
#     (idempotent refresh — db name could change across pg installs)
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env2"
cat > "$ENV" <<EOF
DATABASE_URL="$DEFAULT_URL"
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

apply_env_update "$ENV" "" "$DEFAULT_URL"

assert_contains "$ENV" "DATABASE_URL=\"$DEFAULT_URL\""  "T2: default URL is updated when stored matches default"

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
# T9: Managed keys (AI_PROVIDER_DEFAULT, PORT) are updated on re-run
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env9"
cat > "$ENV" <<EOF
DATABASE_URL="$CUSTOM_URL"
AI_PROVIDER_DEFAULT=hosted
PORT=3000
EOF

apply_env_update "$ENV" "" "$DEFAULT_URL"

assert_contains "$ENV" "AI_PROVIDER_DEFAULT=local"  "T9: AI_PROVIDER_DEFAULT reset to local"
assert_contains "$ENV" "PORT=8080"                  "T9: PORT reset to 8080"

# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------
echo
printf 'Results: %d passed, %d failed\n' "$PASS" "$FAIL"
if [ "$FAIL" -gt 0 ]; then
  exit 1
fi
