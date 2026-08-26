#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  SpiderClaw™ — Pi bundle layout + .env provisioning invariants test
#
#  Verifies the three invariants introduced when bundle-app.sh was restructured
#  to stage the API dist at root (not under app/):
#
#    1. .env.template lands at tarball-root → $INSTALL_DIR/.env.template
#       (NOT at $INSTALL_DIR/app/.env.template)
#
#    2. dist/index.js lands at tarball-root → $INSTALL_DIR/dist/index.js
#       (NOT at $INSTALL_DIR/app/dist/index.js)
#
#    3. After the firstboot .env provisioning steps run against the extracted
#       tarball, $INSTALL_DIR/.env contains a non-blank DATABASE_URL= line.
#
#  Approach:
#    - bundle-app.sh is executed with pnpm stubbed out (no real build).
#    - The stub creates a minimal artifacts/api-server/dist/index.js so the
#      staging cp commands in bundle-app.sh succeed.
#    - The produced tarball is extracted into a temp INSTALL_DIR and the
#      .env provisioning block from firstboot-setup.sh is replicated.
#
#  Usage:
#    bash scripts/spiderclaw-pi/test-bundle-env-layout.sh
#    Exit code: 0 = all pass, non-zero = at least one failure.
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

# ── Helpers ───────────────────────────────────────────────────────────────────
PASS=0
FAIL=0
ERRORS=()

pass() { printf '  PASS  %s\n' "$1"; PASS=$((PASS + 1)); }

fail() {
  printf '  FAIL  %s\n' "$1" >&2
  ERRORS+=("$1${2:+ — $2}")
  FAIL=$((FAIL + 1))
}

assert_file_exists() {
  local path="$1" label="$2"
  if [ -f "$path" ]; then
    pass "$label"
  else
    fail "$label" "file not found: $path"
  fi
}

assert_file_absent() {
  local path="$1" label="$2"
  if [ ! -f "$path" ]; then
    pass "$label"
  else
    fail "$label" "file should NOT exist at: $path"
  fi
}

assert_file_contains() {
  local path="$1" pattern="$2" label="$3"
  if grep -qF "$pattern" "$path" 2>/dev/null; then
    pass "$label"
  else
    fail "$label" "pattern '${pattern}' not found in $path"
    printf '       file contents:\n' >&2
    sed 's/^/         /' "$path" >&2
  fi
}

# ── Temp workspace ────────────────────────────────────────────────────────────
WORK="$(mktemp -d)"
STUB_BIN="$WORK/stub-bin"
INSTALL_DIR="$WORK/install"
BUNDLE_OUT_DIR="$WORK/bundle-output"

mkdir -p "$STUB_BIN" "$INSTALL_DIR" "$BUNDLE_OUT_DIR"

# Ensure we clean up on exit (restore real artifacts/api-server/dist and
# remove the stub bin from PATH)
cleanup() {
  # Remove any fake dist/index.js we created
  if [ -f "$REPO_ROOT/artifacts/api-server/dist/index.js.sc-test-stub" ]; then
    mv "$REPO_ROOT/artifacts/api-server/dist/index.js.sc-test-stub" \
       "$REPO_ROOT/artifacts/api-server/dist/index.js" 2>/dev/null || true
  elif [ "${_DIST_CREATED:-0}" = "1" ]; then
    rm -f "$REPO_ROOT/artifacts/api-server/dist/index.js"
    rmdir "$REPO_ROOT/artifacts/api-server/dist" 2>/dev/null || true
  fi
  rm -rf "$WORK"
}
trap cleanup EXIT

echo ""
echo "══════════════════════════════════════════════════════════"
echo "  SpiderClaw™ bundle layout + .env provisioning tests"
echo "══════════════════════════════════════════════════════════"

# ─────────────────────────────────────────────────────────────────────────────
# SETUP: Create a fake pnpm stub so bundle-app.sh --api-only runs without a
# real build.  The stub only needs to succeed; the dist staging cp happens
# AFTER the pnpm call, so we also pre-create the dist artifact.
# ─────────────────────────────────────────────────────────────────────────────
cat > "$STUB_BIN/pnpm" <<'STUB'
#!/usr/bin/env bash
# Stub pnpm — succeed silently for any invocation
exit 0
STUB
chmod +x "$STUB_BIN/pnpm"

# Pre-create a minimal dist/index.js so bundle-app.sh's `cp -r dist/ $STAGE/`
# succeeds.  Back up any real one so we can restore it.
API_DIST="$REPO_ROOT/artifacts/api-server/dist"
mkdir -p "$API_DIST"
if [ -f "$API_DIST/index.js" ]; then
  # Preserve the real file
  cp "$API_DIST/index.js" "$API_DIST/index.js.sc-test-stub"
else
  _DIST_CREATED=1
fi
echo "// stub bundle entry" > "$API_DIST/index.js"

# ─────────────────────────────────────────────────────────────────────────────
# STEP 1 — Run bundle-app.sh --api-only with the pnpm stub on PATH
# ─────────────────────────────────────────────────────────────────────────────
echo ""
echo "── Step 1: Running bundle-app.sh --api-only (pnpm stubbed) ──"

if PATH="$STUB_BIN:$PATH" SPIDERCLAW_BUNDLE_OUT_DIR="$BUNDLE_OUT_DIR" \
  bash "$SCRIPT_DIR/bundle-app.sh" --api-only > "$WORK/bundle.log" 2>&1; then
  pass "bundle-app.sh exited 0"
else
  EXIT_CODE=$?
  fail "bundle-app.sh exited with code $EXIT_CODE" "see $WORK/bundle.log"
  cat "$WORK/bundle.log" >&2
  # Cannot continue — tarball was not produced
  echo ""
  echo "FATAL: bundle-app.sh failed; cannot verify layout."
  echo "  PASS: $PASS  FAIL: $FAIL"
  exit 1
fi

BUNDLE="$(find "$BUNDLE_OUT_DIR" -maxdepth 1 -type f -name 'spiderclaw-bundle-*.tar.gz' -print | sort | tail -n 1)"

if [ -n "$BUNDLE" ] && [ -f "$BUNDLE" ]; then
  pass "versioned tarball produced: $(basename "$BUNDLE")"
else
  fail "versioned tarball not produced" "$BUNDLE_OUT_DIR"
  exit 1
fi

# ─────────────────────────────────────────────────────────────────────────────
# STEP 2 — Inspect tarball members directly (no extraction needed)
# ─────────────────────────────────────────────────────────────────────────────
echo ""
echo "── Step 2: Tarball member assertions ──"

# Capture member list once
MEMBERS="$(tar -tzf "$BUNDLE" 2>/dev/null)"

# 2a. .env.template at root (./  prefix), NOT under app/
if echo "$MEMBERS" | grep -qE '^\./\.env\.template$|^\.env\.template$'; then
  pass ".env.template present at tarball root (not under app/)"
else
  fail ".env.template NOT found at tarball root" \
       "members containing 'env.template': $(echo "$MEMBERS" | grep 'env.template' || echo '(none)')"
fi

if echo "$MEMBERS" | grep -q 'app/.*\.env\.template'; then
  fail ".env.template wrongly placed under app/" \
       "$(echo "$MEMBERS" | grep 'app/.*\.env\.template')"
else
  pass ".env.template absent from app/ path"
fi

# 2b. dist/index.js at root, NOT under app/
if echo "$MEMBERS" | grep -qE '^\./dist/index\.js$|^dist/index\.js$'; then
  pass "dist/index.js present at tarball root (not under app/)"
else
  fail "dist/index.js NOT found at tarball root" \
       "members containing 'index.js': $(echo "$MEMBERS" | grep 'index.js' || echo '(none)')"
fi

if echo "$MEMBERS" | grep -q 'app/dist/index\.js'; then
  fail "dist/index.js wrongly placed under app/dist/" \
       "$(echo "$MEMBERS" | grep 'app/dist/index\.js')"
else
  pass "dist/index.js absent from app/dist/ path"
fi

# 2c. The first-boot database bootstrap must follow the self-contained
# installer helper layout used by firstboot-setup.sh.
if echo "$MEMBERS" | grep -qE '(^|/)\./?installer/provision-db\.sql$'; then
  pass "installer/provision-db.sql present in generated bundle"
else
  fail "installer/provision-db.sql missing from generated bundle"
fi

# ─────────────────────────────────────────────────────────────────────────────
# STEP 3 — Extract tarball and assert filesystem layout
# ─────────────────────────────────────────────────────────────────────────────
echo ""
echo "── Step 3: Extracted layout assertions ──"

tar -xzf "$BUNDLE" -C "$INSTALL_DIR"

# 3a. Template at $INSTALL_DIR/.env.template
assert_file_exists "$INSTALL_DIR/.env.template" \
  ".env.template at \$INSTALL_DIR/.env.template"

# 3b. Template NOT at $INSTALL_DIR/app/.env.template
assert_file_absent "$INSTALL_DIR/app/.env.template" \
  ".env.template absent from \$INSTALL_DIR/app/.env.template"

# 3c. dist/index.js at $INSTALL_DIR/dist/index.js
assert_file_exists "$INSTALL_DIR/dist/index.js" \
  "dist/index.js at \$INSTALL_DIR/dist/index.js"

# 3d. dist/index.js NOT at $INSTALL_DIR/app/dist/index.js
assert_file_absent "$INSTALL_DIR/app/dist/index.js" \
  "dist/index.js absent from \$INSTALL_DIR/app/dist/index.js"

# 3e. Schema helper at the exact location firstboot uses
assert_file_exists "$INSTALL_DIR/installer/provision-db.sql" \
  "installer/provision-db.sql at \$INSTALL_DIR/installer/provision-db.sql"

# ─────────────────────────────────────────────────────────────────────────────
# STEP 4 — Simulate firstboot .env provisioning
# Replicates the exact block from firstboot-setup.sh lines 195-227 so this
# test exercises the real provisioning logic without running a full install.
# ─────────────────────────────────────────────────────────────────────────────
echo ""
echo "── Step 4: firstboot .env provisioning simulation ──"

# Stubs used by the provisioning block
OLLAMA_MODEL="llama3.2:3b"
DB_USER="spiderclaw_db"
DB_PASSWORD="testpassword1234"
DB_NAME="spiderclaw"
KEYS_DIR="$WORK/keys"
mkdir -p "$KEYS_DIR"

# ── Replicated from firstboot-setup.sh lines 198-227 ──────────────────────
ENV_TEMPLATE=""
for candidate in "$INSTALL_DIR/.env.template" "$INSTALL_DIR/app/.env.template"; do
  [ -f "$candidate" ] && { ENV_TEMPLATE="$candidate"; break; }
done

if [ -n "$ENV_TEMPLATE" ]; then
  sed "s/__MODEL__/$OLLAMA_MODEL/g; s/__DBPASS__/$DB_PASSWORD/g" \
    "$ENV_TEMPLATE" > "$INSTALL_DIR/.env"
  # Ensure DATABASE_URL is present (older templates may omit it)
  grep -q "^DATABASE_URL=" "$INSTALL_DIR/.env" || \
    echo "DATABASE_URL=postgresql://${DB_USER}:${DB_PASSWORD}@127.0.0.1:5432/${DB_NAME}" \
    >> "$INSTALL_DIR/.env"
  chmod 600 "$INSTALL_DIR/.env"
else
  # Fallback (no template found)
  cat > "$INSTALL_DIR/.env" <<EOF
NODE_ENV=production
PORT=8080
AI_PROVIDER_DEFAULT=local
AI_LOCAL_BASE_URL=http://localhost:11434/v1
AI_LOCAL_MODEL=$OLLAMA_MODEL
AI_LOCAL_API_KEY=ollama
ENCLAVE_OFFLINE=1
SPIDERCLAW_KEYS_DIR=$KEYS_DIR
LOG_LEVEL=info
DATABASE_URL=postgresql://${DB_USER}:${DB_PASSWORD}@127.0.0.1:5432/${DB_NAME}
EOF
  chmod 600 "$INSTALL_DIR/.env"
fi
# ── End replicated block ────────────────────────────────────────────────────

# ─────────────────────────────────────────────────────────────────────────────
# STEP 5 — .env assertions (mirrors smoke-test.sh Section 5)
# ─────────────────────────────────────────────────────────────────────────────
echo ""
echo "── Step 5: .env integrity assertions ──"

assert_file_exists "$INSTALL_DIR/.env" "\$INSTALL_DIR/.env exists"

# 5a. DATABASE_URL must be present and non-blank
DB_VAL="$(grep '^DATABASE_URL=' "$INSTALL_DIR/.env" | cut -d= -f2- || echo "")"
if [ -n "$DB_VAL" ]; then
  pass ".env DATABASE_URL present and non-blank"
else
  fail ".env DATABASE_URL missing or blank"
fi

# 5b. DATABASE_URL must not contain the literal placeholder __DBPASS__
if echo "$DB_VAL" | grep -qF '__DBPASS__'; then
  fail ".env DATABASE_URL still contains __DBPASS__ placeholder" "$DB_VAL"
else
  pass ".env DATABASE_URL placeholder __DBPASS__ substituted"
fi

# 5c. AI_LOCAL_MODEL must not contain __MODEL__ placeholder
MODEL_VAL="$(grep '^AI_LOCAL_MODEL=' "$INSTALL_DIR/.env" | cut -d= -f2- || echo "")"
if echo "$MODEL_VAL" | grep -qF '__MODEL__'; then
  fail ".env AI_LOCAL_MODEL still contains __MODEL__ placeholder" "$MODEL_VAL"
else
  pass ".env AI_LOCAL_MODEL placeholder __MODEL__ substituted"
fi

# 5d. Required keys present
for key in NODE_ENV PORT AI_PROVIDER_DEFAULT ENCLAVE_OFFLINE; do
  VAL="$(grep "^${key}=" "$INSTALL_DIR/.env" | cut -d= -f2- || echo "")"
  if [ -n "$VAL" ]; then
    pass ".env ${key} present"
  else
    fail ".env ${key} missing"
  fi
done

# 5e. Permissions
ENV_MODE="$(stat -c '%a' "$INSTALL_DIR/.env" 2>/dev/null || \
            stat -f '%Lp' "$INSTALL_DIR/.env" 2>/dev/null || echo "")"
if [ "$ENV_MODE" = "600" ]; then
  pass ".env permissions 600"
else
  fail ".env permissions not 600" "got: ${ENV_MODE}"
fi

# ─────────────────────────────────────────────────────────────────────────────
# SUMMARY
# ─────────────────────────────────────────────────────────────────────────────
echo ""
echo "══════════════════════════════════════════════════════════"
echo "  Summary"
echo "══════════════════════════════════════════════════════════"
printf '  PASS: %d\n' "$PASS"
printf '  FAIL: %d\n' "$FAIL"

if [ "${#ERRORS[@]}" -gt 0 ]; then
  echo ""
  echo "  Failed checks:"
  for e in "${ERRORS[@]}"; do
    printf '    ✗ %s\n' "$e"
  done
fi

echo ""

if [ "$FAIL" -gt 0 ]; then
  exit 1
fi
exit 0
