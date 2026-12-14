#!/usr/bin/env bash
# Read-only post-install health & Nucleus codebook checklist for Mac / offline Hub.
# Never modifies files, credentials, or enrollment state; never bypasses approval.
set -u

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
# shellcheck source=scripts/offline/lib/ensure-node22-path.sh
[ -f "$REPO_ROOT/scripts/offline/lib/ensure-node22-path.sh" ] && source "$REPO_ROOT/scripts/offline/lib/ensure-node22-path.sh"

ENV_FILE="${1:-$REPO_ROOT/.env.offline}"
API_PORT="${HUB_PORT:-18080}"
if [ -f "$ENV_FILE" ]; then
  _env_port="$(grep -E '^PORT=' "$ENV_FILE" 2>/dev/null | head -n1 | cut -d= -f2- | tr -d '"' || true)"
  [ -n "$_env_port" ] && API_PORT="$_env_port"
fi

echo
echo "── Post-Install Hub Health & Nucleus Checklist (read-only) ──"

# 1. Node toolchain
if command -v node >/dev/null 2>&1; then
  _nv="$(node -v 2>/dev/null || echo unknown)"
  case "$_nv" in
    v22.*) echo "  [OK]   Node toolchain: $_nv ($(command -v node))" ;;
    *)     echo "  [WARN] Node toolchain: $_nv (Node 22+ recommended for pnpm 10/11)" ;;
  esac
else
  echo "  [FAIL] Node not found on PATH"
fi

# 2. PostgreSQL
if command -v pg_isready >/dev/null 2>&1 && pg_isready >/dev/null 2>&1; then
  echo "  [OK]   PostgreSQL: accepting connections"
else
  echo "  [WARN] PostgreSQL: pg_isready did not confirm ready"
fi

# 3. Codebook & approved digest pin
_cb_path="$(grep -E '^NUCLEUS_CODEBOOK_PATH=' "$ENV_FILE" 2>/dev/null | head -n1 | cut -d= -f2- | tr -d '"' || true)"
_cb_pin="$(grep -E '^NUCLEUS_CODEBOOK_APPROVED_DIGEST=' "$ENV_FILE" 2>/dev/null | head -n1 | cut -d= -f2- | tr -d '"' || true)"
if [ -n "$_cb_path" ] && [ -f "$_cb_path" ] && command -v node >/dev/null 2>&1; then
  _cb_check="$(node -e '
    const fs = require("fs");
    const d = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    const n = Array.isArray(d.entries) ? d.entries.length : 0;
    const dig = typeof d.artifactDigest === "string" ? d.artifactDigest : "";
    console.log(n + ":" + dig);
  ' "$_cb_path" 2>/dev/null || echo "0:")"
  _cb_n="${_cb_check%%:*}"
  _cb_dig="${_cb_check#*:}"
  if [ "$_cb_n" = "16" ] && [ -n "$_cb_dig" ] && [ "$_cb_dig" = "$_cb_pin" ]; then
    echo "  [OK]   Nucleus v2 codebook: 16 centroids (4-bit codewords), digest pinned (${_cb_dig:0:12}...)"
  else
    echo "  [WARN] Nucleus v2 codebook mismatch (entries=$_cb_n, pinned=${_cb_pin:0:12}..., file=${_cb_dig:0:12}...)"
    echo "         Fix: bash scripts/offline/build-codebook.sh --pin-env"
  fi
else
  echo "  [WARN] Nucleus v2 codebook not pinned in $ENV_FILE"
  echo "         Fix: bash scripts/offline/build-codebook.sh --pin-env"
fi

# 4. Local API & Nucleus codec listeners
if curl -sf --max-time 3 "http://127.0.0.1:${API_PORT}/api/health" >/dev/null 2>&1; then
  echo "  [OK]   Hub API (127.0.0.1:${API_PORT}/api/health): 200 OK"
else
  echo "  [WARN] Hub API (127.0.0.1:${API_PORT}/api/health): not yet responding"
fi

for _p in 7340 7341; do
  _body="$(curl -sf --max-time 2 "http://127.0.0.1:${_p}/health" 2>/dev/null || true)"
  if [ -n "$_body" ]; then
    _has_dig="$(node -e 'try{const j=JSON.parse(process.argv[1]);console.log(j.codebookArtifactDigest?j.codebookArtifactDigest.slice(0,12):"null")}catch{console.log("err")}' "$_body" 2>/dev/null || echo err)"
    echo "  [OK]   Nucleus :${_p}/health: up (codebookArtifactDigest=${_has_dig})"
  else
    echo "  [WARN] Nucleus :${_p}/health: not yet responding"
  fi
done

echo "  [NOTE] Local hub-encoder/hub-decoder Keychain identities require one-time operator"
echo "         enrollment in the Hub before signed /api/nucleus/field/heartbeat events return 200."
echo "──────────────────────────────────────────────────────────────"
echo
