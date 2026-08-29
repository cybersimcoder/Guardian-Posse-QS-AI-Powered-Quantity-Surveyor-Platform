#!/usr/bin/env bash
# Static end-to-end contract for the Pi GUI build, install, readiness, and
# post-install smoke paths. Fails when any layer stops naming the same surface.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
BUNDLE="$SCRIPT_DIR/bundle-app.sh"
INSTALLER="$SCRIPT_DIR/install.sh"
FIRSTBOOT="$SCRIPT_DIR/firstboot-setup.sh"
SMOKE="$SCRIPT_DIR/smoke-test.sh"
NGINX="$SCRIPT_DIR/spiderclaw-nginx.conf"

PASS=0
FAIL=0
pass() { printf '  PASS  %s\n' "$1"; PASS=$((PASS + 1)); }
fail() { printf '  FAIL  %s\n' "$1" >&2; FAIL=$((FAIL + 1)); }

assert_fixed() {
  local file="$1" value="$2" label="$3"
  if grep -qF "$value" "$file"; then pass "$label"; else fail "$label"; fi
}

assert_regex() {
  local file="$1" pattern="$2" label="$3"
  if grep -Eq "$pattern" "$file"; then pass "$label"; else fail "$label"; fi
}

echo "Pi GUI endpoint contract"

surfaces=(
  "/|guardian-qs|BASE_PATH=/|/index.html"
  "/guardianposse-grid/|guardianposse-grid|BASE_PATH=/guardianposse-grid/|/guardianposse-grid/index.html"
  "/nuclear/|nuclear|BASE_PATH=/nuclear/|/nuclear/index.html"
  "/verified-legal-ai/|verified-legal-ai|BASE_PATH=/verified-legal-ai/|/verified-legal-ai/index.html"
)

for row in "${surfaces[@]}"; do
  IFS='|' read -r endpoint stage base_path fallback <<<"$row"
  assert_fixed "$BUNDLE" "$base_path" "bundle builds $endpoint with its installed base path"
  assert_fixed "$BUNDLE" "\$WEB_STAGE/$stage" "bundle stages GUI files for $endpoint"
  assert_fixed "$NGINX" "location $endpoint" "nginx exposes $endpoint"
  assert_fixed "$NGINX" "$fallback" "nginx has SPA fallback for $endpoint"
  assert_fixed "$INSTALLER" "http://127.0.0.1\${surface}" "installer probes GUI surfaces before READY"
  assert_fixed "$SMOKE" "http://localhost$endpoint" "post-install smoke checks $endpoint"
done

assert_fixed "$INSTALLER" "for surface in / /guardianposse-grid/ /nuclear/ /verified-legal-ai/" \
  "interactive installer gates on the complete GUI surface set"
assert_fixed "$FIRSTBOOT" "for surface in / /guardianposse-grid/ /nuclear/ /verified-legal-ai/" \
  "first boot gates on the complete GUI surface set"

assert_regex "$INSTALLER" 'webSurfaces.*required.*web_required.*ready.*READINESS_WEB' \
  "interactive receipt records GUI required and observed states separately"
assert_regex "$FIRSTBOOT" 'webSurfaces.*required.*WEB_REQUIRED.*ready.*READINESS_WEB' \
  "first-boot receipt records GUI required and observed states separately"
assert_fixed "$INSTALLER" "web_gate_ready=true" \
  "interactive API-only install bypasses only the optional GUI gate"
assert_fixed "$FIRSTBOOT" "web_gate_ready=true" \
  "first-boot API-only install bypasses only the optional GUI gate"
assert_regex "$INSTALLER" 'web_ready=false; web_gate_ready=false' \
  "interactive API-only receipt cannot claim an uninstalled GUI is ready"
assert_regex "$FIRSTBOOT" 'web_ready=false; web_gate_ready=false' \
  "first-boot API-only receipt cannot claim an uninstalled GUI is ready"
assert_fixed "$BUNDLE" 'cp -r "$WEB_STAGE"/. "$STAGE/web"/' \
  "full bundle copies GUI surfaces to the installer-expected web root"
if grep -qF 'cp -r "$WEB_STAGE" "$STAGE/web"' "$BUNDLE"; then
  fail "full bundle does not nest GUI surfaces under web/stage-web"
else
  pass "full bundle does not nest GUI surfaces under web/stage-web"
fi

assert_fixed "$NGINX" "proxy_pass         http://127.0.0.1:8080/api/;" \
  "Pi /api prefix reaches the API /api mount"
assert_fixed "$NGINX" "proxy_pass         http://127.0.0.1:8080/;" \
  "Pi /api-server compatibility prefix preserves its routed suffix"

printf 'Results: %d passed, %d failed\n' "$PASS" "$FAIL"
[ "$FAIL" -eq 0 ]