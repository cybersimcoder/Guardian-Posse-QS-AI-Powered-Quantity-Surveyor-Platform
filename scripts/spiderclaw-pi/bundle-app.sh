#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  SpiderClaw™ — App Bundle Builder
#  Run this from the REPO ROOT on your build machine before prepping SD cards.
#
#  Output: scripts/spiderclaw-pi/dist/spiderclaw-bundle.tar.gz
#          (~80–250 MB depending on web apps included)
#
#  Included artifacts:
#    api-server      → Node.js backend (port 8080, systemd service)
#    guardian-qs     → Guardian Posse QS web app  (served at /)
#    atombeam-grid   → Guardian Posse PCM^RTOS      (served at /guardianposse-grid/)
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
OUT_DIR="$SCRIPT_DIR/dist"
BUNDLE="$OUT_DIR/spiderclaw-bundle.tar.gz"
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
LOG_LEVEL=info
# DATABASE_URL is appended by firstboot-setup.sh after PostgreSQL provisioning
DATABASE_URL=postgresql://spiderclaw_db:__DBPASS__@127.0.0.1:5432/spiderclaw
EOF
fi

# Copy nginx config, service file, and helper into stage
cp "$SCRIPT_DIR/spiderclaw-nginx.conf" "$STAGE/spiderclaw-nginx.conf"
cp "$SCRIPT_DIR/spiderclaw.service"    "$STAGE/spiderclaw.service"
cp "$SCRIPT_DIR/wait-for-ollama.sh"   "$STAGE/wait-for-ollama.sh"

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
  BASE_PATH=/guardianposse-grid/ PORT=8081 pnpm --filter @workspace/atombeam-grid run build
  mkdir -p "$WEB_STAGE/guardianposse-grid"
  cp -r artifacts/atombeam-grid/dist/public/. "$WEB_STAGE/guardianposse-grid/"
  ok "atombeam-grid → $WEB_STAGE/guardianposse-grid"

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

  # Include web builds in the stage
  cp -r "$WEB_STAGE" "$STAGE/web"
  rm -rf "$WEB_STAGE"
fi

# ── 3. Pack ───────────────────────────────────────────────────────────────────
step "Packaging bundle"
cd "$OUT_DIR"
tar -czf spiderclaw-bundle.tar.gz -C stage .
rm -rf "$STAGE"

BUNDLE_MB=$(du -m "$BUNDLE" | cut -f1)
ok "Bundle: $BUNDLE ($BUNDLE_MB MB)"

# Generate SHA-256 checksum alongside the tarball so firstboot-setup.sh
# can verify integrity before extraction (step 6 tarball verify).
sha256sum "$BUNDLE" | awk '{print $1}' > "${BUNDLE}.sha256"
ok "Checksum: ${BUNDLE}.sha256 — $(cat "${BUNDLE}.sha256")"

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
