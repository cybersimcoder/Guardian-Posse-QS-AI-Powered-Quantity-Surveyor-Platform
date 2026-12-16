#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  SpiderClaw™ — App Bundle Builder
#  Run this from the REPO ROOT on your build machine before prepping SD cards.
#
#  Output: scripts/spiderclaw-pi/dist/spiderclaw-bundle-<version>.tar.gz
#          and its adjacent .sha256 and .manifest.json evidence files.
#          (~80–250 MB depending on web apps included)
#
#  Included artifacts:
#    api-server      → Node.js backend (port 8080, systemd service)
#    guardian-qs     → Guardian Posse QS web app  (served at /)
#    guardianposse-grid   → Guardian Posse PCM^RTOS      (served at /guardianposse-grid/)
#    kojie-tools     → Nuclear Decommissioning     (served at /nuclear/)
#
#  Usage:
#    bash scripts/spiderclaw-pi/bundle-app.sh
#
#  Flags:
#    --api-only      Skip web app builds (faster, API backend only)
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
OUT_DIR="${SPIDERCLAW_BUNDLE_OUT_DIR:-$SCRIPT_DIR/dist}"
SOURCE_REVISION="$(git -C "$REPO_ROOT" rev-parse --verify HEAD 2>/dev/null || echo "unavailable")"
SOURCE_TREE_STATE="clean"
if [ -n "$(git -C "$REPO_ROOT" status --porcelain 2>/dev/null || true)" ]; then
  SOURCE_TREE_STATE="dirty"
fi
BUILD_EPOCH="${SOURCE_DATE_EPOCH:-$(date -u +%s)}"
BUILD_TIME="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
VERSION="${SPIDERCLAW_VERSION:-${SOURCE_REVISION:0:12}-${BUILD_EPOCH}}"
VERSION="${VERSION//[^A-Za-z0-9._-]/_}"
BUNDLE="$OUT_DIR/spiderclaw-bundle-${VERSION}.tar.gz"
MANIFEST="$OUT_DIR/spiderclaw-bundle-${VERSION}.manifest.json"
APP_DIR="$REPO_ROOT/artifacts/api-server"
WEB_STAGE="$OUT_DIR/stage-web"

API_ONLY=false
for arg in "$@"; do
  [ "$arg" = "--api-only" ] && API_ONLY=true
done

GREEN='\033[0;32m'; CYAN='\033[0;36m'; AMBER='\033[0;33m'; BOLD='\033[1m'; RESET='\033[0m'
step() { echo -e "\n${CYAN}${BOLD}▶ $*${RESET}"; }
ok()   { echo -e "${GREEN}  ✓ $*${RESET}"; }
info() { echo -e "${AMBER}  · $*${RESET}"; }

mkdir -p "$OUT_DIR"

# ── 1. API server build ───────────────────────────────────────────────────────
step "Building API server (production)"
cd "$REPO_ROOT"
pnpm --filter @workspace/api-server run build
ok "API server build complete"

step "Staging API server"
STAGE="$OUT_DIR/stage"
rm -rf "$STAGE"
mkdir -p "$STAGE"

# The API server is built by esbuild with splitting:true — the dist/ folder is
# fully self-contained. No node_modules install needed on the Pi.
# Place dist/ at the root of STAGE so it lands at $INSTALL_DIR/dist/index.js,
# matching the path in spiderclaw.service and smoke-test.sh.
cp -r "$APP_DIR/dist" "$STAGE/"
ok "API server dist staged (esbuild bundle — no node_modules needed)"

# Copy Pi env template — placed at root so firstboot finds it at
# $INSTALL_DIR/.env.template and writes $INSTALL_DIR/.env (what the
# service EnvironmentFile and smoke-test.sh both expect).
cd "$REPO_ROOT"
if [ -f "scripts/spiderclaw-pi/.env.pi" ]; then
  cp "scripts/spiderclaw-pi/.env.pi" "$STAGE/.env.template"
else
  cat > "$STAGE/.env.template" <<'EOF'
NODE_ENV=production
PORT=8080
AI_PROVIDER_DEFAULT=local
AI_LOCAL_BASE_URL=http://localhost:11434/v1
AI_LOCAL_MODEL=__MODEL__
AI_LOCAL_API_KEY=ollama
ENCLAVE_OFFLINE=1
SPIDERCLAW_KEYS_DIR=/etc/spiderclaw/keys
SPIDERCLAW_STATE_DIR=/var/lib/spiderclaw
LOG_LEVEL=info
# DATABASE_URL is appended by firstboot-setup.sh after PostgreSQL provisioning
DATABASE_URL=postgresql://spiderclaw_db:__DBPASS__@127.0.0.1:5432/spiderclaw
EOF
fi

# Copy nginx config, service file, and helper into stage
cp "$SCRIPT_DIR/spiderclaw-nginx.conf" "$STAGE/spiderclaw-nginx.conf"
cp "$SCRIPT_DIR/spiderclaw.service"    "$STAGE/spiderclaw.service"
cp "$SCRIPT_DIR/wait-for-ollama.sh"   "$STAGE/wait-for-ollama.sh"
cp "$SCRIPT_DIR/run-api.sh"           "$STAGE/run-api.sh"

# Keep the offline installer self-contained.  These are source helpers, not
# generated credentials; no .env, keys, or build-host configuration is copied.
mkdir -p "$STAGE/installer"
for helper in install.sh smoke-test.sh provision-keys.mjs provision-db.sql \
              spiderclaw-nginx.conf spiderclaw.service wait-for-ollama.sh \
              run-api.sh install-isabelle-harness.sh install-desktop-shortcut.sh; do
  [ -f "$SCRIPT_DIR/$helper" ] || { echo "Missing required installer helper: $helper" >&2; exit 1; }
  cp "$SCRIPT_DIR/$helper" "$STAGE/installer/$helper"
done
cp "$REPO_ROOT/scripts/offline/installation-receipt.mjs" \
   "$STAGE/installer/installation-receipt.mjs"
cp "$REPO_ROOT/scripts/offline/install-pi-desktop-launcher.py" "$STAGE/installer/"
cp "$REPO_ROOT/scripts/offline/guardian-posse-pi-launcher.svg" "$STAGE/installer/"

# ── 2. Web app builds (optional) ──────────────────────────────────────────────
if [ "$API_ONLY" = "true" ]; then
  info "Skipping web app builds (--api-only)"
else
  mkdir -p "$WEB_STAGE"

  step "Building Guardian Posse QS (BASE_PATH=/)"
  cd "$REPO_ROOT"
  BASE_PATH=/ pnpm --filter @workspace/guardian-qs run build
  mkdir -p "$WEB_STAGE/guardian-qs"
  cp -r artifacts/guardian-qs/dist/public/. "$WEB_STAGE/guardian-qs/"
  ok "guardian-qs → $WEB_STAGE/guardian-qs"

  step "Building Guardian Posse PCM^RTOS (BASE_PATH=/guardianposse-grid/)"
  BASE_PATH=/guardianposse-grid/ PORT=8081 pnpm --filter @workspace/guardianposse-grid run build
  mkdir -p "$WEB_STAGE/guardianposse-grid"
  cp -r artifacts/guardianposse-grid/dist/public/. "$WEB_STAGE/guardianposse-grid/"
  ok "guardianposse-grid → $WEB_STAGE/guardianposse-grid"

  step "Building Nuclear Decommissioning Tools (BASE_PATH=/nuclear/)"
  BASE_PATH=/nuclear/ PORT=8082 pnpm --filter @workspace/kojie-tools run build
  mkdir -p "$WEB_STAGE/nuclear"
  cp -r artifacts/kojie-tools/dist/public/. "$WEB_STAGE/nuclear/"
  ok "kojie-tools (nuclear) → $WEB_STAGE/nuclear"

  step "Building Verified Legal AI (BASE_PATH=/verified-legal-ai/)"
  BASE_PATH=/verified-legal-ai/ PORT=8083 pnpm --filter @workspace/verified-legal-ai run build
  mkdir -p "$WEB_STAGE/verified-legal-ai"
  cp -r artifacts/verified-legal-ai/dist/public/. "$WEB_STAGE/verified-legal-ai/"
  ok "verified-legal-ai → $WEB_STAGE/verified-legal-ai"

  # Include web builds directly under web/<surface>. Copying the directory
  # itself would create web/stage-web/<surface>, which does not match the
  # installer paths or nginx document roots.
  mkdir -p "$STAGE/web"
  cp -r "$WEB_STAGE"/. "$STAGE/web"/
  rm -rf "$WEB_STAGE"
fi

# ── 3. Pack ───────────────────────────────────────────────────────────────────
step "Packaging bundle"
cd "$OUT_DIR"
tar --sort=name --mtime="@${BUILD_EPOCH}" --owner=0 --group=0 --numeric-owner \
  -cf - -C stage . | gzip -n > "$BUNDLE"

BUNDLE_MB=$(du -m "$BUNDLE" | cut -f1)
ok "Bundle: $BUNDLE ($BUNDLE_MB MB)"

# Generate SHA-256 checksum alongside the tarball so firstboot-setup.sh
# can verify integrity before extraction (step 6 tarball verify).
sha256sum "$BUNDLE" | awk '{print $1}' > "${BUNDLE}.sha256"
ok "Checksum: ${BUNDLE}.sha256 — $(cat "${BUNDLE}.sha256")"

# The manifest is intentionally outside the archive: it is evidence used to
# authenticate the bytes before tar is allowed to parse them.
ARTIFACTS_FILE="$(mktemp)"
(
  cd "$STAGE"
  find . -type f -print0 | sort -z | while IFS= read -r -d '' file; do
    rel="${file#./}"
    printf '%s\t%s\t%s\n' "$rel" "$(sha256sum "$file" | awk '{print $1}')" "$(wc -c < "$file" | tr -d ' ')"
  done
) > "$ARTIFACTS_FILE"
node - "$MANIFEST" "$VERSION" "$BUILD_TIME" "$BUILD_EPOCH" "$SOURCE_REVISION" "$SOURCE_TREE_STATE" \
  "$(sha256sum "$BUNDLE" | awk '{print $1}')" "$API_ONLY" "$ARTIFACTS_FILE" <<'NODE'
const [output, version, createdAt, epoch, revision, sourceTreeState, sha256, apiOnly, artifactFile] = process.argv.slice(2);
const fs = require("fs");
const artifacts = fs.readFileSync(artifactFile, "utf8").trim().split("\n").filter(Boolean).map(line => {
  const [path, sha256, size] = line.split("\t");
  return { path, sha256, size: Number(size) };
});
fs.writeFileSync(output, JSON.stringify({
  schema: "spiderclaw.bundle-manifest.v1",
  version, createdAt, sourceDateEpoch: Number(epoch), sourceRevision: revision, sourceTreeState,
  architectureTarget: "linux/arm64",
  bundle: { file: `spiderclaw-bundle-${version}.tar.gz`, sha256 },
  apiOnly: apiOnly === "true", artifacts,
}, null, 2) + "\n", { mode: 0o644 });
NODE
rm -f "$ARTIFACTS_FILE"
rm -rf "$STAGE"
ok "Manifest: $MANIFEST"

echo ""
echo -e "${BOLD}Includes:${RESET}"
echo "  ✓ SpiderClaw API server (Node.js, port 8080)"
if [ "$API_ONLY" = "false" ]; then
  echo "  ✓ Guardian Posse QS      → http://<pi-ip>/"
  echo "  ✓ Guardian Posse PCM^RTOS → http://<pi-ip>/guardianposse-grid/"
  echo "  ✓ Nuclear Decommissioning → http://<pi-ip>/nuclear/"
  echo "  ✓ Verified Legal AI      → http://<pi-ip>/verified-legal-ai/"
  echo "  ✓ nginx site config      → /etc/nginx/sites-available/spiderclaw"
fi
echo ""
echo -e "${BOLD}Next step:${RESET}"
echo "  bash scripts/spiderclaw-pi/prep-sdcard.sh /Volumes/bootfs"
echo "  (mount path will vary — see prep-sdcard.sh for details)"
