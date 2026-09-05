#!/usr/bin/env bash
# Immutable Guardian Posse product lifecycle manager (Linux).
set -euo pipefail
PRODUCT="${1:?product id required}"; shift
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; REPO="$(cd "$HERE/../.." && pwd)"
VERSION="${GP_PRODUCT_VERSION:-1.0.0}"; ROOT="${GP_PRODUCT_ROOT:-/opt/$PRODUCT}"; PORT="${GP_PORT:-8788}"
ARCH="$(uname -m)"; ARCHIVE="$REPO/releases/standalone-products/$PRODUCT-$VERSION-linux-$ARCH.tar.gz"
ACTION=install; CONFIRM=0
while (($#)); do case "$1" in install|status|verify|rollback|deactivate|uninstall) ACTION="$1";; --rollback) ACTION=rollback;; --deactivate) ACTION=deactivate;; --confirm-uninstall) CONFIRM=1;; *) echo "ERROR: unknown action/option: $1" >&2; exit 2;; esac; shift; done
die(){ echo "ERROR: $*" >&2; exit 1; }
[ "$(uname -s)" = Linux ] || die "Linux required"; case "$ARCH" in x86_64|aarch64);; *) die "unsupported architecture";; esac
[[ "$ROOT" =~ ^/[A-Za-z0-9._/-]+$ ]] || die "unsafe root"
CURRENT="$ROOT/current"; PREVIOUS="$ROOT/previous"; UNIT="/etc/systemd/system/$PRODUCT.service"; PIDFILE="$ROOT/service.pid"
FIXTURE=0; [ "${GP_SERVICE_ADAPTER:-systemd}" = fixture ] && FIXTURE=1
[ "$FIXTURE" = 1 ] || [ "${GP_SERVICE_ADAPTER:-systemd}" = systemd ] || die "production only supports systemd (set GP_SERVICE_ADAPTER=fixture for tests)"
[ "$FIXTURE" = 0 ] && [ "${GP_DEVELOPMENT_FIXTURE:-0}" != 1 ] || true
target_of(){ [ -L "$1" ] && readlink -f "$1" || true; }
verify_release() {
  node "$HERE/verify-product-release.mjs" "$1"
  if [ "${GP_DEVELOPMENT_FIXTURE:-0}" != 1 ]; then
    [ -n "${GP_RELEASE_TRUST_REGISTRY_PATH:-}" ] && [ -n "${GP_RELEASE_EXPECTED_KEY_ID:-}" ] || die "production requires pinned release trust registry and expected key ID"
    node "$HERE/verify-release-signature.mjs" "$1" "$GP_RELEASE_TRUST_REGISTRY_PATH" "$GP_RELEASE_EXPECTED_KEY_ID"
  fi
}
stop_service() {
  if [ "$FIXTURE" = 1 ]; then
    if [ -s "$PIDFILE" ]; then kill "$(cat "$PIDFILE")" 2>/dev/null || true; rm -f "$PIDFILE"; fi
  else systemctl disable --now "$PRODUCT.service" 2>/dev/null || true; fi
}
start_service() {
  if [ "$FIXTURE" = 1 ]; then
    stop_service; command -v node >/dev/null || die "node is required"
    GP_PRODUCT_ROOT="$CURRENT" GP_PORT="$PORT" GP_BIND_HOST=127.0.0.1 node "$CURRENT/runtime/server.mjs" >"$ROOT/service.log" 2>&1 & echo $! >"$PIDFILE"
  else
    mkdir -p "$(dirname "$UNIT")"
    cat >"$UNIT" <<EOF
[Unit]
Description=Guardian Posse $PRODUCT standalone runtime
[Service]
Environment=GP_PRODUCT_ROOT=$CURRENT
Environment=GP_PORT=$PORT
EnvironmentFile=-$ROOT/runtime.env
ExecStart=$(command -v node) $CURRENT/runtime/server.mjs
Restart=on-failure
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadOnlyPaths=$ROOT/current
[Install]
WantedBy=multi-user.target
EOF
    systemctl daemon-reload; systemctl enable --now "$PRODUCT.service"
  fi
}
service_state(){ if [ "$FIXTURE" = 1 ]; then [ -s "$PIDFILE" ] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null && echo running || echo stopped; else systemctl is-active "$PRODUCT.service" 2>/dev/null || true; fi; }
probe() { # health must pass before readiness state can be reported
  local endpoint="$1" i body
  for i in $(seq 1 "${GP_LIFECYCLE_POLL_ATTEMPTS:-20}"); do
    body="$(curl --fail --silent --show-error --max-time 2 "http://127.0.0.1:$PORT$endpoint" 2>/dev/null || true)"
    [ -n "$body" ] && { printf '%s' "$body"; return 0; }; sleep 1
  done; return 1
}
receipt() {
  local release="$1" state="$2" health="$3" ready="$4" v manifest envelope key fixture archivehash
  v="$(node -p "require('$release/product-metadata.json').version")"
  manifest="$(sha256sum "$release/release-manifest.json"|awk '{print $1}')"; envelope="$(sha256sum "$release/release-signature.json"|awk '{print $1}')"
  key="$(node -e "try{console.log(JSON.parse(require('fs').readFileSync(process.argv[1])).keyId||'fixture')}catch{console.log('fixture')}" "$release/release-signature.json")"
  archivehash=""; [ -f "$ARCHIVE" ] && archivehash="$(sha256sum "$ARCHIVE"|awk '{print $1}')"
  mkdir -p "$ROOT/receipts"
  node -e 'console.log(JSON.stringify({product:process.argv[1],version:process.argv[2],platform:"linux",arch:process.argv[3],archiveSha256:process.argv[4],manifestSha256:process.argv[5],releaseSignatureEnvelopeSha256:process.argv[6],signerKeyId:process.argv[7],fixture:process.argv[8]==="1",activatedReleasePath:process.argv[9],healthResult:process.argv[10],readinessState:process.argv[11],timestamp:new Date().toISOString()},null,2))' "$PRODUCT" "$v" "$ARCH" "$archivehash" "$manifest" "$envelope" "$key" "${GP_DEVELOPMENT_FIXTURE:-0}" "$(target_of "$CURRENT")" "$health" "$state" >"$ROOT/receipts/$v.json"
}
activate() {
  local target="$1" old health readiness state
  old="$(target_of "$CURRENT")"; ln -sTfn "$target" "$CURRENT"; [ -n "$old" ] && [ "$old" != "$target" ] && ln -sTfn "$old" "$PREVIOUS"
  start_service
  if ! health="$(probe /__gp/health)"; then
    stop_service; [ -n "$old" ] && ln -sTfn "$old" "$CURRENT" && start_service
    die "static health failed; previous release restored"
  fi
  readiness="$(probe /__gp/readiness || true)"
  state="$(node -e 'try {const x=JSON.parse(process.argv[1]); console.log(x.state==="READY"?"READY":x.state==="STAGED"?"STAGED":"NOT_READY")} catch {console.log("NOT_READY")}' "$readiness")"
  receipt "$target" "$state" "$health" "$state"; echo "$state"
}
case "$ACTION" in
  deactivate) stop_service; rm -f "$CURRENT"; [ "$FIXTURE" = 1 ] || { rm -f "$UNIT"; systemctl daemon-reload || true; }; echo "deactivated; immutable releases retained";;
  uninstall) [ "$CONFIRM" = 1 ] || die "uninstall deletes immutable releases, configuration, and receipts; rerun with --confirm-uninstall"; stop_service; rm -rf "$ROOT"; [ "$FIXTURE" = 1 ] || { rm -f "$UNIT"; systemctl daemon-reload || true; }; echo "uninstalled immutable releases and configuration";;
  status) target="$(target_of "$CURRENT")"; [ -n "$target" ] || die "no active release"; verify_release "$target"; health="$(probe /__gp/health || true)"; readiness="$(probe /__gp/readiness || true)"; node -e 'console.log(JSON.stringify({currentTarget:process.argv[1],immutableVerification:"passed",serviceState:process.argv[2],health:process.argv[3]||"unavailable",readiness:process.argv[4]||"unavailable"}))' "$target" "$(service_state)" "$health" "$readiness";;
  verify) target="$(target_of "$CURRENT")"; [ -n "$target" ] || die "no active release"; verify_release "$target"; echo "verified";;
  rollback) target="$(target_of "$PREVIOUS")"; [ -n "$target" ] || die "no previous release"; verify_release "$target"; activate "$target";;
  install)
    [ -f "$ARCHIVE" ] && [ -f "$ARCHIVE.sha256" ] || die "archive and hash sidecar required"; (cd "$(dirname "$ARCHIVE")" && sha256sum -c "$(basename "$ARCHIVE").sha256") >/dev/null
    tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT; tar -tzf "$ARCHIVE"|awk '$0~/^\//||$0~/(^|\/)\.\.(\/|$)/{exit 1}' || die "unsafe archive"; tar -tvzf "$ARCHIVE"|awk 'substr($1,1,1)!~/[-d]/{exit 1}' || die "archive contains symlink, hardlink, device, or other non-regular entry"; tar -xzf "$ARCHIVE" -C "$tmp" --no-same-owner --no-same-permissions
    candidate="$(find "$tmp" -mindepth 1 -maxdepth 1 -type d)"; [ "$(printf '%s\n' "$candidate"|wc -l)" = 1 ] || die "archive layout"; verify_release "$candidate"
    v="$(node -p "require('$candidate/product-metadata.json').version")"; mkdir -p "$ROOT/releases"; target="$ROOT/releases/$PRODUCT-$v"
    if [ -e "$target" ]; then verify_release "$target"; cmp -s "$candidate/release-manifest.json" "$target/release-manifest.json" || die "immutable release collision"; else mv "$candidate" "$target"; find "$target" -type f -exec chmod a-w {} +; fi
    activate "$target";;
esac