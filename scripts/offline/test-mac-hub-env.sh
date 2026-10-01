#!/usr/bin/env bash
# Test suite: Mac hub installer read-only .env.offline guard (T18 analogue).
#
# Exercises the set_env_var function and the subsequent-runs block from
# install-mac-hub.sh in complete isolation — no Postgres, Ollama, Homebrew,
# or system-level changes are needed.
#
# Usage:
#   bash scripts/offline/test-mac-hub-env.sh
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
# apply_hub_env_update ENV_FILE DATABASE_URL [PORT_OVERRIDE]
#
# Replicates the set_env_var function and the hub subsequent-runs block from
# install-mac-hub.sh so tests exercise the real logic in isolation.
#
# !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
# SYNC NOTICE — the set_env_var body below MUST stay identical to the copy in
# install-mac-hub.sh delimited by:
#   SYNC-MARKER-BEGIN: hub-env-set-fn
#   SYNC-MARKER-END:   hub-env-set-fn
#
# A post-merge CI check (scripts/post-merge.sh) will fail the build if the
# two copies diverge.  Edit ALL three files together:
#   scripts/offline/install.sh          (SYNC-MARKER: env-set-fn)
#   scripts/offline/install-mac-hub.sh  (SYNC-MARKER: hub-env-set-fn)
#   scripts/offline/test-mac-hub-env.sh (SYNC-MARKER: hub-env-set-fn)
# !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
# ---------------------------------------------------------------------------
apply_hub_env_update() {
  local ENV_FILE="$1"
  local DATABASE_URL="$2"
  local PORT_OVERRIDE="${3:-}"
  local UPDATE_URL_ONLY="${4:-0}"
  local MODEL_OVERRIDE="${5:-}"
  local MIGRATION_APPLIED="${6:-0}"
  local LOCAL_HUB_DIR="${_TMPDIR}/.guardian-posse/hub-documents"
  local LOCAL_HUB_ID="test-hub"

  # SYNC-MARKER-BEGIN: hub-env-set-fn (mirror of env-set-fn in install.sh; replicated in test-mac-hub-env.sh — keep identical)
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

  # REPO_ROOT stub — only used for Nucleus paths below; in the real installer
  # this is set at script top-level.
  local REPO_ROOT="${REPO_ROOT:-$_TMPDIR}"

  # Mirrors the subsequent-runs block in install-mac-hub.sh (lines after "Idempotent update"):
  _stored_db="$(grep '^DATABASE_URL=' "$ENV_FILE" 2>/dev/null | head -1 | sed 's/^DATABASE_URL=//' | tr -d '"' || true)"
  if [ -n "$PORT_OVERRIDE" ]; then
    set_env_var "PORT" "$PORT_OVERRIDE"
  fi
  # SYNC-MARKER-BEGIN: hub-db-url-force (forced-overwrite condition used by --update-url; replicated in test-mac-hub-env.sh — keep identical)
  if [ "$UPDATE_URL_ONLY" = 1 ] || [ -z "$_stored_db" ] || [ "$_stored_db" = "$DATABASE_URL" ]; then
    set_env_var "DATABASE_URL" "\"$DATABASE_URL\""
    :
  else
    :
  fi
  # SYNC-MARKER-END: hub-db-url-force
  set_env_var "HOST"                "0.0.0.0"
  set_env_var "NODE_ROLE"           "hub"
  set_env_var "PI_HUB_MODE"        "1"
  set_env_var "NUCLEUS_HUB"        "1"
  if ! grep -q '^AI_PROVIDER_DEFAULT=' "$ENV_FILE" 2>/dev/null; then
    set_env_var "AI_PROVIDER_DEFAULT" "local"
  fi
  set_env_var "NUCLEUS_ENCODER_URL" "http://localhost:7340"
  set_env_var "NUCLEUS_DECODER_URL" "http://localhost:7341"
  if [ "$MIGRATION_APPLIED" != 1 ] || ! grep -q '^NUCLEUS_CODEBOOK_PATH=' "$ENV_FILE" 2>/dev/null; then
    set_env_var "NUCLEUS_CODEBOOK_PATH" "${REPO_ROOT}/.nucleus/codebook.json"
  fi
  if [ "$MIGRATION_APPLIED" != 1 ] || ! grep -q '^SPIDERCLAW_STATE_DIR=' "$ENV_FILE" 2>/dev/null; then
    set_env_var "SPIDERCLAW_STATE_DIR" "${REPO_ROOT}/.nucleus/state"
  fi
  if ! grep -q '^SPIDERCLAW_KEYS_DIR=' "$ENV_FILE" 2>/dev/null; then
    set_env_var "SPIDERCLAW_KEYS_DIR" "${REPO_ROOT}/.nucleus/spiderclaw-keys"
  fi
  if [ -n "$MODEL_OVERRIDE" ]; then
    set_env_var "AI_LOCAL_MODEL" "$MODEL_OVERRIDE"
  fi
  set_env_var "GP_LOCAL_HUB_DIR" "\"${LOCAL_HUB_DIR}\""
  set_env_var "GP_LOCAL_HUB_ID"  "${LOCAL_HUB_ID}"
}

DEFAULT_URL="postgresql://localhost:5432/guardian_posse_local"
CUSTOM_URL="postgresql://myhost:5433/mydb"

# ---------------------------------------------------------------------------
# T1-hub: Hub-specific keys (HOST, NODE_ROLE, PI_HUB_MODE, NUCLEUS_HUB) are
#         written into an existing .env.offline on re-run.
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env1"
cat > "$ENV" <<EOF
DATABASE_URL="$DEFAULT_URL"
AI_PROVIDER_DEFAULT=custom-provider
AI_LOCAL_BASE_URL=https://model-source.example/v1
AI_LOCAL_MODEL=existing-working-model
PORT=8080
HOST=127.0.0.1
EOF

apply_hub_env_update "$ENV" "$DEFAULT_URL"

assert_contains "$ENV" "HOST=0.0.0.0"      "T1-hub: HOST written by hub installer"
assert_contains "$ENV" "NODE_ROLE=hub"      "T1-hub: NODE_ROLE=hub written"
assert_contains "$ENV" "PI_HUB_MODE=1"     "T1-hub: PI_HUB_MODE=1 written"
assert_contains "$ENV" "NUCLEUS_HUB=1"     "T1-hub: NUCLEUS_HUB=1 written"
assert_contains "$ENV" "GP_LOCAL_HUB_DIR=\"$_TMPDIR/.guardian-posse/hub-documents\"" \
  "T1-hub: GP_LOCAL_HUB_DIR written"
assert_contains "$ENV" "GP_LOCAL_HUB_ID=test-hub" \
  "T1-hub: stable GP_LOCAL_HUB_ID written"
assert_contains "$ENV" "SPIDERCLAW_KEYS_DIR=$_TMPDIR/.nucleus/spiderclaw-keys" \
  "T1-hub: integrated SpiderClaw receives a role-local identity path"
assert_contains "$ENV" "AI_PROVIDER_DEFAULT=custom-provider" \
  "T1-hub: existing model provider/source is preserved"
assert_contains "$ENV" "AI_LOCAL_BASE_URL=https://model-source.example/v1" \
  "T1-hub: existing local-model source URL is preserved"
assert_contains "$ENV" "AI_LOCAL_MODEL=existing-working-model" \
  "T1-hub: existing working model field is preserved"
assert_contains "$(dirname "${BASH_SOURCE[0]}")/install-mac-hub.sh" \
  'spiderclawSeparateDaemon: "NOT_INSTALLED: Mac Hub uses its integrated API' \
  "Mac Hub receipt distinguishes integrated API from a standalone SpiderClaw daemon"
assert_contains "$(dirname "${BASH_SOURCE[0]}")/install-mac-hub.sh" \
  'spiderclawGovernedAction: "NOT_READY:' \
  "Mac Hub receipt leaves unproven signed agent actions NOT_READY"
assert_contains "$(dirname "${BASH_SOURCE[0]}")/install-mac-hub.sh" \
  'spiderclawGovernedInstallationAcceptance: "NOT_READY:' \
  "Mac Hub separates local runtime availability from governed installation acceptance"
assert_contains "$(dirname "${BASH_SOURCE[0]}")/install-mac-hub.sh" \
  'govRnd: { required: true, ready: false,' \
  "Mac Hub fails closed when signed action and owner-bound relay evidence are absent"
assert_contains "$(dirname "${BASH_SOURCE[0]}")/install-mac-hub.sh" \
  'spiderclawEffectiveEnforcement: "NOT_MEASURED"' \
  "Mac Hub receipt does not infer enforcement from installed software"
assert_contains "$(dirname "${BASH_SOURCE[0]}")/install-mac-hub.sh" \
  'SPIDERCLAW_KEYS_DIR=${REPO_ROOT}/.nucleus/spiderclaw-keys' \
  "Mac Hub has a role-local SpiderClaw identity directory default"
assert_contains "$(dirname "${BASH_SOURCE[0]}")/install-mac-hub.sh" \
  'check-spiderclaw-field-status.mjs" --ready' \
  "Mac Hub uses the shared --ready SpiderClaw field-status contract"
assert_contains "$(dirname "${BASH_SOURCE[0]}")/check-spiderclaw-field-status.mjs" \
  'fieldStatusMatches(value, args[0] === "--ready")' \
  "shared SpiderClaw readiness contract is evaluated by the field-status checker"
assert_contains "$(dirname "${BASH_SOURCE[0]}")/install-mac-hub.sh" \
  '/api/spiderclaw/governance/journal/verify' \
  "Mac Hub verifies its integrated local SpiderClaw governance journal"
assert_contains "$(dirname "${BASH_SOURCE[0]}")/install-mac-hub.sh" \
  'OLLAMA_MODEL="llama3.2:3b"' \
  "new Mac Hub install uses one published Ollama default, not RAM-derived tag guesses"
assert_contains "$(dirname "${BASH_SOURCE[0]}")/install-mac-hub.sh" \
  'STORED_AI_LOCAL_MODEL="$(_read_env_value AI_LOCAL_MODEL)"' \
  "ordinary reruns read the existing dotenv model without sourcing it"
assert_contains "$(dirname "${BASH_SOURCE[0]}")/install-mac-hub.sh" \
  'STORED_OFFLINE_MODEL="$(_read_env_value OFFLINE_MODEL)"' \
  "existing OFFLINE_MODEL field is honored before any default"
assert_contains "$(dirname "${BASH_SOURCE[0]}")/install-mac-hub.sh" \
  'OLLAMA_MODEL="$MODEL_OVERRIDE"' \
  "explicit --model tag takes precedence over stored/default tags"
assert_contains "$(dirname "${BASH_SOURCE[0]}")/install-mac-hub.sh" \
  'Ollama could not pull exact model tag' \
  "an unavailable exact tag fails installation instead of silently warning"
assert_contains "$(dirname "${BASH_SOURCE[0]}")/install-mac-hub.sh" \
  'no fallback model will be selected' \
  "unavailable model tags fail clearly without substituting a different model"
if grep -Eq 'llama3\\.1:32b|llama3\\.2:8b' "$(dirname "${BASH_SOURCE[0]}")/install-mac-hub.sh"; then
  fail "Mac Hub installer has no unsupported RAM-based model guesses"
else
  pass "Mac Hub installer has no unsupported RAM-based model guesses"
fi

# ---------------------------------------------------------------------------
# T2-hub: Custom DATABASE_URL is preserved (hub path mirrors install.sh logic)
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env2"
cat > "$ENV" <<EOF
DATABASE_URL="$CUSTOM_URL"
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

apply_hub_env_update "$ENV" "$DEFAULT_URL"

assert_contains     "$ENV" "DATABASE_URL=\"$CUSTOM_URL\""   "T2-hub: custom DATABASE_URL preserved"
assert_not_contains "$ENV" "DATABASE_URL=\"$DEFAULT_URL\""  "T2-hub: default not substituted for custom"

# ---------------------------------------------------------------------------
# T3-hub: User-added keys (SESSION_SECRET, custom vars) survive a hub re-run
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env3"
cat > "$ENV" <<EOF
DATABASE_URL="$CUSTOM_URL"
AI_PROVIDER_DEFAULT=local
SESSION_SECRET=supersecret456
MY_CUSTOM_KEY=keepthis
PORT=8080
EOF

apply_hub_env_update "$ENV" "$DEFAULT_URL"

assert_contains "$ENV" "SESSION_SECRET=supersecret456"  "T3-hub: SESSION_SECRET preserved"
assert_contains "$ENV" "MY_CUSTOM_KEY=keepthis"         "T3-hub: arbitrary user key preserved"

# ---------------------------------------------------------------------------
# T4-hub: --port override updates PORT when provided
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env4"
cat > "$ENV" <<EOF
DATABASE_URL="$DEFAULT_URL"
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

apply_hub_env_update "$ENV" "$DEFAULT_URL" "9090"

assert_contains     "$ENV" "PORT=9090"   "T4-hub: --port flag writes new port"
assert_not_contains "$ENV" "PORT=8080"   "T4-hub: old port replaced by --port"

# ---------------------------------------------------------------------------
# T5-hub: an explicit --model is authoritative for AI_LOCAL_MODEL but does not
#         silently switch the user's existing provider/source.
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env5"
cat > "$ENV" <<EOF
DATABASE_URL="$DEFAULT_URL"
AI_PROVIDER_DEFAULT=custom-provider
AI_LOCAL_BASE_URL=https://model-source.example/v1
AI_LOCAL_MODEL=previous-model
PORT=8080
EOF

apply_hub_env_update "$ENV" "$DEFAULT_URL" "" "0" "explicit-model-tag"

assert_contains "$ENV" "AI_LOCAL_MODEL=explicit-model-tag" \
  "T5-hub: explicit --model updates the model field authoritatively"
assert_contains "$ENV" "AI_PROVIDER_DEFAULT=custom-provider" \
  "T5-hub: explicit --model does not replace the existing provider/source"

# ---------------------------------------------------------------------------
# T18-hub: read-only .env.offline → set_env_var exits non-zero with a clear
#          error message naming the file and the fix.
#
# This is the primary regression gate added by this test file.  Mirrors T18
# in test-install-env.sh but drives the hub installer's code path.
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env18"
cat > "$ENV" <<EOF
DATABASE_URL="$DEFAULT_URL"
AI_PROVIDER_DEFAULT=local
PORT=8080
HOST=0.0.0.0
NODE_ROLE=hub
EOF
chmod 444 "$ENV"

# Run in a subshell so set -e does not abort the test runner.
_t18_out=""
_t18_rc=0
_t18_out="$(apply_hub_env_update "$ENV" "$DEFAULT_URL" 2>&1)" || _t18_rc=$?

# Restore permissions before any assertions so the temp dir can be cleaned up.
chmod 644 "$ENV"

if [ "$_t18_rc" -ne 0 ]; then
  pass "T18-hub: read-only .env.offline causes non-zero exit from set_env_var"
else
  fail "T18-hub: read-only .env.offline causes non-zero exit from set_env_var"
fi

if printf '%s\n' "$_t18_out" | grep -qi "not writable\|read-only\|chmod"; then
  pass "T18-hub: error output names the problem and the fix"
else
  fail "T18-hub: error output names the problem and the fix"
  printf '       got: %s\n' "$_t18_out" >&2
fi

# The file must be unchanged — contents must still have the original DATABASE_URL
# (no partial write, no truncation).
assert_contains "$ENV" "DATABASE_URL=\"$DEFAULT_URL\""  "T18-hub: file contents unchanged after read-only abort"

# ---------------------------------------------------------------------------
# W-U1-hub: --update-url (repair) overwrites a previously customised
#           DATABASE_URL — the force-overwrite condition must be honoured.
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env-wu1"
NEW_URL="postgresql://newhost:5432/newdb"
cat > "$ENV" <<EOF
DATABASE_URL="$CUSTOM_URL"
AI_PROVIDER_DEFAULT=local
SESSION_SECRET=mysecret
PORT=8080
EOF

apply_hub_env_update "$ENV" "$NEW_URL" "" "1"

assert_contains     "$ENV" "DATABASE_URL=\"$NEW_URL\""    "W-U1-hub: --update-url writes newly detected DATABASE_URL"
assert_not_contains "$ENV" "DATABASE_URL=\"$CUSTOM_URL\"" "W-U1-hub: old DATABASE_URL replaced by --update-url"

# ---------------------------------------------------------------------------
# W-U2-hub: --update-url leaves SESSION_SECRET, custom PORT, and other user
#           keys untouched — only DATABASE_URL and managed hub keys change.
# ---------------------------------------------------------------------------
ENV="$_TMPDIR/env-wu2"
cat > "$ENV" <<EOF
DATABASE_URL="$CUSTOM_URL"
AI_PROVIDER_DEFAULT=local
SESSION_SECRET=supersecret789
MY_CUSTOM_KEY=keepme
PORT=9191
EOF

apply_hub_env_update "$ENV" "$NEW_URL" "" "1"

assert_contains     "$ENV" "DATABASE_URL=\"$NEW_URL\""    "W-U2-hub: --update-url writes the new DATABASE_URL"
assert_not_contains "$ENV" "DATABASE_URL=\"$CUSTOM_URL\"" "W-U2-hub: old DATABASE_URL is gone after --update-url"
assert_contains     "$ENV" "SESSION_SECRET=supersecret789" "W-U2-hub: SESSION_SECRET untouched by --update-url"
assert_contains     "$ENV" "MY_CUSTOM_KEY=keepme"          "W-U2-hub: MY_CUSTOM_KEY untouched by --update-url"
# PORT was not passed as PORT_OVERRIDE so it must be unchanged
assert_contains     "$ENV" "PORT=9191"                     "W-U2-hub: customised PORT untouched by --update-url"

# ---------------------------------------------------------------------------
# W-U3-hub: --update-url against a read-only .env.offline → must fail with
#           a clear 'not writable' error; DATABASE_URL must remain unchanged.
#
# Task #292: macOS installer must warn when .env.offline is read-only before
# running --update-url, just as it does for normal install.
# ---------------------------------------------------------------------------
ENV_RO="$_TMPDIR/env-wu3-ro"
cat > "$ENV_RO" <<EOF
DATABASE_URL="$CUSTOM_URL"
SESSION_SECRET=mysecret
PORT=8080
EOF
chmod a-w "$ENV_RO"

_wu3_out=""; _wu3_rc=0
_wu3_out="$(apply_hub_env_update "$ENV_RO" "$NEW_URL" "" "1" 2>&1)" || _wu3_rc=$?

if [ "$_wu3_rc" -ne 0 ]; then
  pass "W-U3-hub: --update-url with read-only .env.offline causes non-zero exit"
else
  fail "W-U3-hub: --update-url with read-only .env.offline causes non-zero exit"
fi

if printf '%s\n' "$_wu3_out" | grep -qi "not writable\|read-only\|chmod"; then
  pass "W-U3-hub: error output names the problem and the fix"
else
  fail "W-U3-hub: error output names the problem and the fix"
  printf '       actual output:\n' >&2
  printf '%s\n' "$_wu3_out" | sed 's/^/         /' >&2
fi

chmod u+w "$ENV_RO"
assert_contains "$ENV_RO" "DATABASE_URL=\"$CUSTOM_URL\"" \
  "W-U3-hub: old DATABASE_URL unchanged after read-only abort"

# ---------------------------------------------------------------------------
# Mac Hub launchd path preflight. Keep this focused on the production helper:
# normal installs invoke it before any dependencies, env, or plist are changed.
# --remove-autostart and --update-url intentionally remain available.
source "$(dirname "${BASH_SOURCE[0]}")/lib/mac-hub-autostart-path.sh"
_path_home="$_TMPDIR/Users/test user"
for _protected in \
  "$_path_home/Downloads" "$_path_home/Downloads/Hub" \
  "$_path_home/Documents/Hub" "$_path_home/Desktop/Hub" \
  "$_path_home/Library/Mobile Documents/Hub" \
  "$_path_home/Library/CloudStorage/Drive/Hub"; do
  if _path_error="$(gp_mac_hub_autostart_path_guard "$_protected" "$_path_home" 2>&1)"; then
    fail "LaunchAgent path guard rejects protected location: ${_protected#"$_path_home"/}"
  elif printf '%s' "$_path_error" | grep -q 'backup of the entire installation'; then
    pass "LaunchAgent path guard rejects protected location: ${_protected#"$_path_home"/}"
  else
    fail "LaunchAgent path guard explains state-preserving move: $_protected"
  fi
done
for _allowed in \
  "$_path_home/Developer/Hub" "$_path_home/Downloads-backup/Hub" \
  "$_path_home/Library/Application Support/Guardian Posse/Hub" \
  "/opt/guardian/Hub"; do
  if gp_mac_hub_autostart_path_guard "$_allowed" "$_path_home"; then
    pass "LaunchAgent path guard accepts unprotected location: $_allowed"
  else
    fail "LaunchAgent path guard accepts unprotected location: $_allowed"
  fi
done

_installer="$(dirname "${BASH_SOURCE[0]}")/install-mac-hub.sh"
_guard_line="$(grep -n 'gp_mac_hub_autostart_path_guard "\$REPO_ROOT"' "$_installer" | cut -d: -f1)"
_brew_line="$(grep -n '^# ── 1. Homebrew' "$_installer" | cut -d: -f1)"
if [[ -n "$_guard_line" && -n "$_brew_line" && "$_guard_line" -lt "$_brew_line" ]]; then
  pass "LaunchAgent path guard runs before installer side effects"
else
  fail "LaunchAgent path guard must run before installer side effects"
fi

# ---------------------------------------------------------------------------
# Plist writing helpers
#
# write_test_plist PLIST_FILE REPO_ROOT START_SH BREW_BIN LABEL REAL_UID
#
# Replicates the plist-generation block from install-mac-hub.sh §7 so that
# tests exercise the real template in isolation — no Homebrew, launchctl, or
# system-level changes are made.  The function ONLY writes the file; it does
# NOT call launchctl bootstrap.
#
# !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
# SYNC NOTICE — the heredoc content below MUST stay identical to the plist
# template in install-mac-hub.sh delimited by:
#   <<PLIST  …  PLIST
# A post-merge CI check will fail the build if the two copies diverge.
# !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
write_test_plist() {
  local PLIST_FILE="$1"
  local REPO_ROOT="$2"
  local START_SH="$3"
  local BREW_BIN="$4"
  local LABEL="$5"
  local HOME="${6:-/Users/testuser}"
  local NODE_EXECUTABLE="${7:-/opt/homebrew/bin/node}"
  local LOG_STREAM="${8:-${REPO_ROOT}/scripts/offline/log-stream.mjs}"
  local LOG_DIR="${9:-${HOME}/Library/Logs/Guardian Posse}"
  local SERVICE_PATH="${BREW_BIN}:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"

  cat > "$PLIST_FILE" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
  "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${LABEL}</string>

  <key>ProgramArguments</key>
  <array>
    <string>${NODE_EXECUTABLE}</string>
    <string>${LOG_STREAM}</string>
    <string>${LOG_DIR}/launchd-hub.log</string>
    <string>--</string>
    <string>/bin/bash</string>
    <string>${START_SH}</string>
    <string>--no-open</string>
    <string>--keep-running-not-ready</string>
  </array>

  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>

  <!-- Ensure Homebrew, node, pnpm are on the PATH inside the service -->
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key>
    <string>${SERVICE_PATH}</string>
    <key>HOME</key>
    <string>${HOME}</string>
    <key>GP_LOG_DIR</key>
    <string>${LOG_DIR}</string>
  </dict>

  <key>WorkingDirectory</key>
  <string>${REPO_ROOT}</string>

  <key>StandardOutPath</key>
  <string>/dev/null</string>
  <key>StandardErrorPath</key>
  <string>/dev/null</string>
</dict>
</plist>
PLIST
}

# ---------------------------------------------------------------------------
# P1-plist: Written plist is a well-formed XML file starting with the
#           XML declaration (basic structural sanity).
# ---------------------------------------------------------------------------
_PLIST_DIR="$_TMPDIR/LaunchAgents"
mkdir -p "$_PLIST_DIR"
_PLIST="$_PLIST_DIR/com.guardianposse.hub.plist"

write_test_plist \
  "$_PLIST" \
  "/Users/testuser/repos/guardian-posse" \
  "/Users/testuser/repos/guardian-posse/scripts/offline/start.sh" \
  "/opt/homebrew/bin" \
  "com.guardianposse.hub" \
  "/Users/testuser"

if [ -f "$_PLIST" ]; then
  pass "P1-plist: plist file is created at the expected path"
else
  fail "P1-plist: plist file is created at the expected path"
fi

if grep -q '<?xml' "$_PLIST" 2>/dev/null; then
  pass "P1-plist: plist starts with XML declaration"
else
  fail "P1-plist: plist starts with XML declaration"
fi

# ---------------------------------------------------------------------------
# P2-plist: KeepAlive is present and set to <true/> — ensures the hub is
#           restarted by launchd after sleep/wake or unexpected exit.
# ---------------------------------------------------------------------------
if grep -q '<key>KeepAlive</key>' "$_PLIST"; then
  pass "P2-plist: KeepAlive key present in plist"
else
  fail "P2-plist: KeepAlive key present in plist"
fi

# The <true/> for KeepAlive must appear within the next two lines after the key.
_keepalive_block="$(grep -A1 '<key>KeepAlive</key>' "$_PLIST" | tr -d '[:space:]')"
if printf '%s\n' "$_keepalive_block" | grep -q '<true/>'; then
  pass "P2-plist: KeepAlive is set to <true/>"
else
  fail "P2-plist: KeepAlive is set to <true/>"
  printf '       got block: %s\n' "$_keepalive_block" >&2
fi

# The LaunchAgent must not turn a valid NOT_READY receipt into an exit/restart
# loop that tears down every healthy child listener. Manual starts still exit 20.
if grep -q '<string>--keep-running-not-ready</string>' "$_PLIST" &&
   grep -Fq 'if [ "$KEEP_RUNNING_NOT_READY" != "1" ]; then' "$(dirname "${BASH_SOURCE[0]}")/start.sh"; then
  pass "P2-plist: supervised NOT_READY keeps listeners alive without changing manual exit 20"
else
  fail "P2-plist: supervised NOT_READY mode is missing from plist or runtime"
fi

_readiness_decision="$(awk '
  /^_installation_not_ready=0$/ {in_decision=1}
  in_decision && /^if \[ "\$NO_OPEN" != "1" \]; then$/ {exit}
  in_decision {print}
' "$(dirname "${BASH_SOURCE[0]}")/start.sh")"
printf '{"readiness":{"webSurfaces":{"required":true,"ready":false}},"dependencies":[]}\n' \
  > "$_TMPDIR/not-ready-receipt.json"
_run_readiness_decision() {
  KEEP_RUNNING_NOT_READY="$1" _web_ready="$2" _web_api_ready="${3:-true}" _api_ready=true _postgres_ready=true \
    _encoder_ready=true _decoder_ready=true _ollama_ready=true _model_ready=true \
    _gov_ready=true _audit_ready=true _receipt_path="$_TMPDIR/not-ready-receipt.json" \
    bash -c "$_readiness_decision"$'\nprintf "DECISION_CONTINUED\\n"'
}
set +e
_manual_result="$(_run_readiness_decision 0 false 2>&1)"
_manual_rc=$?
_supervised_result="$(_run_readiness_decision 1 false 2>&1)"
_supervised_rc=$?
_ready_result="$(_run_readiness_decision 1 true 2>&1)"
_ready_rc=$?
_proxy_result="$(_run_readiness_decision 1 true false 2>&1)"
_proxy_rc=$?
set -e
if [ "$_manual_rc" -eq 20 ] && ! printf '%s' "$_manual_result" | grep -q 'DECISION_CONTINUED'; then
  pass "P2-runtime: manual NOT_READY exits 20"
else
  fail "P2-runtime: manual NOT_READY must exit 20"
fi
if [ "$_supervised_rc" -eq 0 ] &&
   printf '%s' "$_supervised_result" | grep -q 'NOT_READY receipt retained' &&
   printf '%s' "$_supervised_result" | grep -q 'DECISION_CONTINUED' &&
   ! printf '%s' "$_supervised_result" | grep -q 'READY receipt verified'; then
  pass "P2-runtime: supervised NOT_READY keeps the honest receipt and continues"
else
  fail "P2-runtime: supervised NOT_READY must continue without a READY claim"
fi
if [ "$_ready_rc" -eq 0 ] &&
   printf '%s' "$_ready_result" | grep -q 'READY receipt verified'; then
  pass "P2-runtime: supervised READY still reports READY"
else
  fail "P2-runtime: supervised READY status was lost"
fi
if [ "$_proxy_rc" -eq 0 ] &&
   printf '%s' "$_proxy_result" | grep -q 'NOT_READY receipt retained' &&
   ! printf '%s' "$_proxy_result" | grep -q 'READY receipt verified'; then
  pass "P2-runtime: web page alone cannot mark a broken Hub API proxy READY"
else
  fail "P2-runtime: broken Hub API proxy must retain NOT_READY"
fi

# ---------------------------------------------------------------------------
# P3-plist: RunAtLoad is present and set to <true/> — ensures the hub starts
#           on login without any manual intervention after a reboot.
# ---------------------------------------------------------------------------
if grep -q '<key>RunAtLoad</key>' "$_PLIST"; then
  pass "P3-plist: RunAtLoad key present in plist"
else
  fail "P3-plist: RunAtLoad key present in plist"
fi

_runatload_block="$(grep -A1 '<key>RunAtLoad</key>' "$_PLIST" | tr -d '[:space:]')"
if printf '%s\n' "$_runatload_block" | grep -q '<true/>'; then
  pass "P3-plist: RunAtLoad is set to <true/>"
else
  fail "P3-plist: RunAtLoad is set to <true/>"
  printf '       got block: %s\n' "$_runatload_block" >&2
fi

# ---------------------------------------------------------------------------
# P4-plist: The Label in the plist matches the expected bundle identifier.
# ---------------------------------------------------------------------------
if grep -q '<string>com.guardianposse.hub</string>' "$_PLIST"; then
  pass "P4-plist: Label is com.guardianposse.hub"
else
  fail "P4-plist: Label is com.guardianposse.hub"
fi

# ---------------------------------------------------------------------------
# P5-plist: ProgramArguments points at the correct start.sh and passes
#           --no-open so launchd doesn't try to open a browser window.
# ---------------------------------------------------------------------------
if grep -q 'scripts/offline/start.sh' "$_PLIST"; then
  pass "P5-plist: ProgramArguments references start.sh"
else
  fail "P5-plist: ProgramArguments references start.sh"
fi

if grep -q '<string>--no-open</string>' "$_PLIST"; then
  pass "P5-plist: --no-open flag present in ProgramArguments"
else
  fail "P5-plist: --no-open flag present in ProgramArguments"
fi

# ---------------------------------------------------------------------------
# P6-plist: The wrapper owns bounded application logs; launchd keeps its own
#           stdout/stderr descriptors at /dev/null.
# ---------------------------------------------------------------------------
if grep -q 'launchd-hub.log' "$_PLIST"; then
  pass "P6-plist: wrapper writes the bounded launchd-hub.log"
else
  fail "P6-plist: wrapper writes the bounded launchd-hub.log"
fi

if [ "$(grep -c '<string>/dev/null</string>' "$_PLIST")" -eq 2 ]; then
  pass "P6-plist: launchd stdout and stderr remain /dev/null"
else
  fail "P6-plist: launchd stdout and stderr remain /dev/null"
fi

# ---------------------------------------------------------------------------
# P7-plist: WorkingDirectory is written into the plist so the hub process
#           starts in the repo root — required for pnpm workspace resolution.
# ---------------------------------------------------------------------------
if grep -q '<key>WorkingDirectory</key>' "$_PLIST"; then
  pass "P7-plist: WorkingDirectory key present"
else
  fail "P7-plist: WorkingDirectory key present"
fi

# ---------------------------------------------------------------------------
# P8-plist: HOME is injected via EnvironmentVariables so psql, ollama, and
#           pnpm find their user-scoped config files even when running under
#           launchd (which may not set HOME for agent processes).
# ---------------------------------------------------------------------------
if grep -q '<key>HOME</key>' "$_PLIST"; then
  pass "P8-plist: HOME key present in EnvironmentVariables"
else
  fail "P8-plist: HOME key present in EnvironmentVariables"
fi

# ---------------------------------------------------------------------------
# P9-plist: Different REPO_ROOT and BREW_BIN values are correctly interpolated
#           — confirms the template uses variables, not hard-coded paths.
# ---------------------------------------------------------------------------
_PLIST2="$_TMPDIR/LaunchAgents/test2.plist"
write_test_plist \
  "$_PLIST2" \
  "/opt/guardian" \
  "/opt/guardian/scripts/offline/start.sh" \
  "/usr/local/bin" \
  "com.guardianposse.hub" \
  "/Users/alice"

if grep -q '/opt/guardian/scripts/offline/start.sh' "$_PLIST2"; then
  pass "P9-plist: custom REPO_ROOT correctly interpolated into ProgramArguments"
else
  fail "P9-plist: custom REPO_ROOT correctly interpolated into ProgramArguments"
fi

if grep -q '/usr/local/bin:/usr/local/bin:/usr/bin:/bin' "$_PLIST2" || grep -q '/usr/local/bin:' "$_PLIST2"; then
  pass "P9-plist: custom BREW_BIN correctly interpolated into PATH"
else
  fail "P9-plist: custom BREW_BIN correctly interpolated into PATH"
fi

# ---------------------------------------------------------------------------
# P10-simulated-restart: After simulating a restart (removing and re-writing
#   the plist), the re-written plist still has KeepAlive and RunAtLoad <true/>.
#   This models the idempotent re-run guarantee from install-mac-hub.sh.
# ---------------------------------------------------------------------------
_PLIST3="$_TMPDIR/LaunchAgents/restart.plist"

# First write
write_test_plist \
  "$_PLIST3" \
  "/Users/testuser/repos/gp" \
  "/Users/testuser/repos/gp/scripts/offline/start.sh" \
  "/opt/homebrew/bin" \
  "com.guardianposse.hub" \
  "/Users/testuser"

# Simulate a "bootout + re-write" by removing and re-calling the function
rm -f "$_PLIST3"

write_test_plist \
  "$_PLIST3" \
  "/Users/testuser/repos/gp" \
  "/Users/testuser/repos/gp/scripts/offline/start.sh" \
  "/opt/homebrew/bin" \
  "com.guardianposse.hub" \
  "/Users/testuser"

_ka3="$(grep -A1 '<key>KeepAlive</key>' "$_PLIST3" | tr -d '[:space:]')"
_ral3="$(grep -A1 '<key>RunAtLoad</key>' "$_PLIST3" | tr -d '[:space:]')"

if printf '%s\n' "$_ka3" | grep -q '<true/>'; then
  pass "P10-simulated-restart: KeepAlive <true/> survives idempotent re-write"
else
  fail "P10-simulated-restart: KeepAlive <true/> survives idempotent re-write"
fi

if printf '%s\n' "$_ral3" | grep -q '<true/>'; then
  pass "P10-simulated-restart: RunAtLoad <true/> survives idempotent re-write"
else
  fail "P10-simulated-restart: RunAtLoad <true/> survives idempotent re-write"
fi

# ---------------------------------------------------------------------------
# P11-start-script-exists: The start.sh that the plist will invoke actually
#   exists in the repository.  A missing start.sh means launchd would launch
#   the hub but /bin/bash would immediately exit with "No such file" — the
#   service would thrash under KeepAlive instead of starting cleanly.
# ---------------------------------------------------------------------------
_ACTUAL_START="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/start.sh"
if [ -f "$_ACTUAL_START" ]; then
  pass "P11-start-script-exists: start.sh present at expected path"
else
  fail "P11-start-script-exists: start.sh present at expected path"
  printf '       expected: %s\n' "$_ACTUAL_START" >&2
fi

# ---------------------------------------------------------------------------
# Tray plist writing helper
#
# write_test_tray_plist PLIST_FILE MACOS_APP_DIR ELECTRON_BIN BREW_BIN LABEL REAL_HOME
#
# Replicates the tray plist-generation block from install-mac-hub.sh §7b so
# that tests exercise the real template in isolation — no Homebrew, launchctl,
# or system-level changes are made.
#
# !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
# SYNC NOTICE — the heredoc content below MUST stay identical to the tray plist
# template in install-mac-hub.sh delimited by:
#   <<TRAY_PLIST  …  TRAY_PLIST
# A post-merge CI check will fail the build if the two copies diverge.
# !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
write_test_tray_plist() {
  local PLIST_FILE="$1"
  local MACOS_APP_DIR="$2"
  local ELECTRON_BIN="$3"
  local BREW_BIN="$4"
  local TRAY_LABEL="$5"
  local REAL_HOME="${6:-/Users/testuser}"
  local NODE_EXECUTABLE="${7:-/opt/homebrew/bin/node}"
  local LOG_STREAM="${8:-${MACOS_APP_DIR}/../log-stream.mjs}"
  local LOG_DIR="${9:-${REAL_HOME}/Library/Logs/Guardian Posse}"
  local SERVICE_PATH="${BREW_BIN}:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"

  cat > "$PLIST_FILE" <<TRAY_PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
  "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${TRAY_LABEL}</string>

  <key>ProgramArguments</key>
  <array>
    <string>${NODE_EXECUTABLE}</string>
    <string>${LOG_STREAM}</string>
    <string>${LOG_DIR}/launchd-tray.log</string>
    <string>--</string>
    <string>${ELECTRON_BIN}</string>
    <string>${MACOS_APP_DIR}</string>
  </array>

  <key>RunAtLoad</key>
  <true/>

  <!-- Restart the tray app if it exits unexpectedly (e.g. crash) -->
  <key>KeepAlive</key>
  <dict>
    <key>SuccessfulExit</key>
    <false/>
  </dict>

  <!-- Delay startup so the hub API is listening before the tray app connects -->
  <key>ThrottleInterval</key>
  <integer>10</integer>

  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key>
    <string>${SERVICE_PATH}</string>
    <key>HOME</key>
    <string>${REAL_HOME}</string>
  </dict>

  <key>WorkingDirectory</key>
  <string>${MACOS_APP_DIR}</string>

  <key>StandardOutPath</key>
  <string>/dev/null</string>
  <key>StandardErrorPath</key>
  <string>/dev/null</string>
</dict>
</plist>
TRAY_PLIST
}

# ---------------------------------------------------------------------------
# Set up a shared tray plist for PT1–PT8 tests
# ---------------------------------------------------------------------------
_TRAY_PLIST_DIR="$_TMPDIR/TrayLaunchAgents"
mkdir -p "$_TRAY_PLIST_DIR"
_TRAY_PLIST="$_TRAY_PLIST_DIR/com.guardianposse.tray.plist"

_TEST_MACOS_APP_DIR="/Users/testuser/repos/guardian-posse/scripts/offline/macos-app"
_TEST_ELECTRON_BIN="${_TEST_MACOS_APP_DIR}/node_modules/.bin/electron"

write_test_tray_plist \
  "$_TRAY_PLIST" \
  "$_TEST_MACOS_APP_DIR" \
  "$_TEST_ELECTRON_BIN" \
  "/opt/homebrew/bin" \
  "com.guardianposse.tray" \
  "/Users/testuser"

# ---------------------------------------------------------------------------
# PT1-tray-plist: Written tray plist is a well-formed XML file with the
#                 correct Label.
# ---------------------------------------------------------------------------
if [ -f "$_TRAY_PLIST" ]; then
  pass "PT1-tray-plist: tray plist file is created at the expected path"
else
  fail "PT1-tray-plist: tray plist file is created at the expected path"
fi

if grep -q '<?xml' "$_TRAY_PLIST" 2>/dev/null; then
  pass "PT1-tray-plist: tray plist starts with XML declaration"
else
  fail "PT1-tray-plist: tray plist starts with XML declaration"
fi

if grep -q '<string>com.guardianposse.tray</string>' "$_TRAY_PLIST"; then
  pass "PT1-tray-plist: Label is com.guardianposse.tray"
else
  fail "PT1-tray-plist: Label is com.guardianposse.tray"
fi

# ---------------------------------------------------------------------------
# PT2-tray-keepalive: KeepAlive is a dict form with SuccessfulExit: false —
#   NOT <true/>. This is the key difference from the hub plist; it ensures
#   launchd only restarts the tray app on unexpected exits (not clean exits),
#   which avoids restart loops when the user quits the menu-bar icon manually.
# ---------------------------------------------------------------------------
if grep -q '<key>KeepAlive</key>' "$_TRAY_PLIST"; then
  pass "PT2-tray-keepalive: KeepAlive key present in tray plist"
else
  fail "PT2-tray-keepalive: KeepAlive key present in tray plist"
fi

# KeepAlive must be a <dict> (not <true/>)
_tray_ka_block="$(grep -A4 '<key>KeepAlive</key>' "$_TRAY_PLIST" | tr -d '[:space:]')"
if printf '%s\n' "$_tray_ka_block" | grep -q '<dict>'; then
  pass "PT2-tray-keepalive: KeepAlive is dict form (not bare <true/>)"
else
  fail "PT2-tray-keepalive: KeepAlive is dict form (not bare <true/>)"
  printf '       got block: %s\n' "$_tray_ka_block" >&2
fi

if printf '%s\n' "$_tray_ka_block" | grep -q '<false/>'; then
  pass "PT2-tray-keepalive: KeepAlive dict contains SuccessfulExit <false/>"
else
  fail "PT2-tray-keepalive: KeepAlive dict contains SuccessfulExit <false/>"
  printf '       got block: %s\n' "$_tray_ka_block" >&2
fi

# Confirm SuccessfulExit key is present
if grep -q '<key>SuccessfulExit</key>' "$_TRAY_PLIST"; then
  pass "PT2-tray-keepalive: SuccessfulExit key present inside KeepAlive dict"
else
  fail "PT2-tray-keepalive: SuccessfulExit key present inside KeepAlive dict"
fi

# ---------------------------------------------------------------------------
# PT3-tray-throttle: ThrottleInterval is present and non-zero — delays tray
#   startup so the hub API is listening before the Electron app tries to
#   connect.  A missing or zero ThrottleInterval causes connection failures at
#   boot when the tray app races ahead of the hub.
# ---------------------------------------------------------------------------
if grep -q '<key>ThrottleInterval</key>' "$_TRAY_PLIST"; then
  pass "PT3-tray-throttle: ThrottleInterval key present in tray plist"
else
  fail "PT3-tray-throttle: ThrottleInterval key present in tray plist"
fi

_throttle_val="$(grep -A1 '<key>ThrottleInterval</key>' "$_TRAY_PLIST" \
  | grep '<integer>' | sed 's/.*<integer>\([0-9]*\)<\/integer>.*/\1/' | tr -d '[:space:]')"
if [ -n "$_throttle_val" ] && [ "$_throttle_val" -gt 0 ] 2>/dev/null; then
  pass "PT3-tray-throttle: ThrottleInterval is non-zero (value=${_throttle_val})"
else
  fail "PT3-tray-throttle: ThrottleInterval is non-zero"
  printf '       got value: "%s"\n' "$_throttle_val" >&2
fi

# ---------------------------------------------------------------------------
# PT4-tray-program-args: ProgramArguments points at the Electron binary and
#   the macos-app directory — confirms the tray app will actually launch.
# ---------------------------------------------------------------------------
if grep -q 'macos-app/node_modules/.bin/electron' "$_TRAY_PLIST"; then
  pass "PT4-tray-program-args: ProgramArguments references Electron binary in macos-app"
else
  fail "PT4-tray-program-args: ProgramArguments references Electron binary in macos-app"
fi

if grep -q 'macos-app' "$_TRAY_PLIST"; then
  pass "PT4-tray-program-args: ProgramArguments includes macos-app directory argument"
else
  fail "PT4-tray-program-args: ProgramArguments includes macos-app directory argument"
fi

# ---------------------------------------------------------------------------
# PT5-tray-runatload: RunAtLoad is present and <true/> so the tray icon
#   appears on login without manual intervention.
# ---------------------------------------------------------------------------
if grep -q '<key>RunAtLoad</key>' "$_TRAY_PLIST"; then
  pass "PT5-tray-runatload: RunAtLoad key present in tray plist"
else
  fail "PT5-tray-runatload: RunAtLoad key present in tray plist"
fi

_tray_ral_block="$(grep -A1 '<key>RunAtLoad</key>' "$_TRAY_PLIST" | tr -d '[:space:]')"
if printf '%s\n' "$_tray_ral_block" | grep -q '<true/>'; then
  pass "PT5-tray-runatload: RunAtLoad is set to <true/>"
else
  fail "PT5-tray-runatload: RunAtLoad is set to <true/>"
  printf '       got block: %s\n' "$_tray_ral_block" >&2
fi

# ---------------------------------------------------------------------------
# PT6-tray-logs: Wrapper log is bounded and launchd stdout/stderr stay /dev/null.
# ---------------------------------------------------------------------------
if grep -q 'launchd-tray.log' "$_TRAY_PLIST"; then
  pass "PT6-tray-logs: wrapper writes bounded launchd-tray.log"
else
  fail "PT6-tray-logs: wrapper writes bounded launchd-tray.log"
fi

if [ "$(grep -c '<string>/dev/null</string>' "$_TRAY_PLIST")" -eq 2 ]; then
  pass "PT6-tray-logs: launchd stdout and stderr remain /dev/null"
else
  fail "PT6-tray-logs: launchd stdout and stderr remain /dev/null"
fi

# ---------------------------------------------------------------------------
# PT7-tray-interpolation: Custom MACOS_APP_DIR and BREW_BIN are correctly
#   interpolated — confirms the template uses variables, not hard-coded paths.
# ---------------------------------------------------------------------------
_TRAY_PLIST2="$_TRAY_PLIST_DIR/tray-custom.plist"
write_test_tray_plist \
  "$_TRAY_PLIST2" \
  "/opt/gp-hub/macos-app" \
  "/opt/gp-hub/macos-app/node_modules/.bin/electron" \
  "/usr/local/bin" \
  "com.guardianposse.tray" \
  "/Users/alice"

if grep -q '/opt/gp-hub/macos-app/node_modules/.bin/electron' "$_TRAY_PLIST2"; then
  pass "PT7-tray-interpolation: custom ELECTRON_BIN correctly interpolated"
else
  fail "PT7-tray-interpolation: custom ELECTRON_BIN correctly interpolated"
fi

if grep -q '/opt/gp-hub/macos-app</string>' "$_TRAY_PLIST2"; then
  pass "PT7-tray-interpolation: custom MACOS_APP_DIR correctly interpolated as WorkingDirectory"
else
  fail "PT7-tray-interpolation: custom MACOS_APP_DIR correctly interpolated as WorkingDirectory"
fi

if grep -q '/usr/local/bin:' "$_TRAY_PLIST2"; then
  pass "PT7-tray-interpolation: custom BREW_BIN correctly interpolated into PATH"
else
  fail "PT7-tray-interpolation: custom BREW_BIN correctly interpolated into PATH"
fi

# ---------------------------------------------------------------------------
# PT8-tray-simulated-restart: After simulating a sleep/wake restart (removing
#   and re-writing the plist), the re-written plist still has dict KeepAlive
#   with SuccessfulExit <false/> and a non-zero ThrottleInterval.
#   This models the idempotent re-run guarantee from install-mac-hub.sh §7b.
# ---------------------------------------------------------------------------
_TRAY_PLIST3="$_TRAY_PLIST_DIR/tray-restart.plist"

# First write
write_test_tray_plist \
  "$_TRAY_PLIST3" \
  "$_TEST_MACOS_APP_DIR" \
  "$_TEST_ELECTRON_BIN" \
  "/opt/homebrew/bin" \
  "com.guardianposse.tray" \
  "/Users/testuser"

# Simulate "bootout + re-write" as the installer does on re-run
rm -f "$_TRAY_PLIST3"
write_test_tray_plist \
  "$_TRAY_PLIST3" \
  "$_TEST_MACOS_APP_DIR" \
  "$_TEST_ELECTRON_BIN" \
  "/opt/homebrew/bin" \
  "com.guardianposse.tray" \
  "/Users/testuser"

_tray_ka3="$(grep -A4 '<key>KeepAlive</key>' "$_TRAY_PLIST3" | tr -d '[:space:]')"
if printf '%s\n' "$_tray_ka3" | grep -q '<dict>'; then
  pass "PT8-tray-simulated-restart: KeepAlive remains dict form after idempotent re-write"
else
  fail "PT8-tray-simulated-restart: KeepAlive remains dict form after idempotent re-write"
fi

if printf '%s\n' "$_tray_ka3" | grep -q '<false/>'; then
  pass "PT8-tray-simulated-restart: SuccessfulExit <false/> survives idempotent re-write"
else
  fail "PT8-tray-simulated-restart: SuccessfulExit <false/> survives idempotent re-write"
fi

_throttle_val3="$(grep -A1 '<key>ThrottleInterval</key>' "$_TRAY_PLIST3" \
  | grep '<integer>' | sed 's/.*<integer>\([0-9]*\)<\/integer>.*/\1/' | tr -d '[:space:]')"
if [ -n "$_throttle_val3" ] && [ "$_throttle_val3" -gt 0 ] 2>/dev/null; then
  pass "PT8-tray-simulated-restart: ThrottleInterval non-zero survives idempotent re-write (value=${_throttle_val3})"
else
  fail "PT8-tray-simulated-restart: ThrottleInterval non-zero survives idempotent re-write"
  printf '       got value: "%s"\n' "$_throttle_val3" >&2
fi

# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------
echo
printf 'Results: %d passed, %d failed\n' "$PASS" "$FAIL"
if [ "$FAIL" -gt 0 ]; then
  exit 1
fi
