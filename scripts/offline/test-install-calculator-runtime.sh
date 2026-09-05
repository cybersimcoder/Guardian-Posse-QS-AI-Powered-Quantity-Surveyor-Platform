#!/usr/bin/env bash
# Focused regression contract for the standalone calculator release installer.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TMP="$(mktemp -d)"; trap 'chmod -R u+w "$TMP" 2>/dev/null || true; rm -rf "$TMP"' EXIT
INSTALL="$ROOT/scripts/offline/install-calculator-runtime.sh"
R="$TMP/runtime" A="$ROOT/releases/sovereign-components/calculator-runtime-1.0.0-linux.tar.gz"
bash "$INSTALL" --root "$R" --archive "$A" --skip-start --port 29878
bash "$INSTALL" --root "$R" --verify-install
[ -L "$R/current" ] || { echo "FAIL current release"; exit 1; }
# Exercise the installed bytes in both operating modes. Offline must serve the
# SPA and refuse backend calls; connected mode must start with an explicit HTTPS
# upstream and return a bounded gateway error when that upstream is unavailable.
CALCULATOR_ROOT="$R/current/public" CALCULATOR_MODE=offline CALCULATOR_PORT=29880 \
  node "$R/current/runtime/server.mjs" >"$TMP/offline.log" 2>&1 &
offline_pid=$!
for _ in $(seq 1 30); do curl -fsS "http://127.0.0.1:29880/__gp/health" >/dev/null 2>&1 && break; sleep .1; done
[ "$(curl -sS -o /dev/null -w '%{http_code}' http://127.0.0.1:29880/)" = 200 ] || { echo "FAIL offline SPA"; exit 1; }
[ "$(curl -sS -o /dev/null -w '%{http_code}' http://127.0.0.1:29880/api/test)" = 503 ] || { echo "FAIL offline API boundary"; exit 1; }
kill "$offline_pid"; wait "$offline_pid" 2>/dev/null || true
CALCULATOR_ROOT="$R/current/public" CALCULATOR_MODE=online CALCULATOR_PORT=29881 \
  CALCULATOR_ONLINE_UPSTREAM=https://127.0.0.1:1 node "$R/current/runtime/server.mjs" >"$TMP/online.log" 2>&1 &
online_pid=$!
for _ in $(seq 1 30); do curl -fsS "http://127.0.0.1:29881/__gp/health" >/dev/null 2>&1 && break; sleep .1; done
[ "$(curl -sS -o /dev/null -w '%{http_code}' http://127.0.0.1:29881/api/test)" = 502 ] || { echo "FAIL bounded online proxy"; exit 1; }
kill "$online_pid"; wait "$online_pid" 2>/dev/null || true
set +e
bad="$(bash "$INSTALL" --root "$R" --archive "$A" --mode online --skip-start 2>&1)"; rc=$?
set -e
[ "$rc" -ne 0 ] && grep -q HTTPS <<<"$bad" || { echo "FAIL online HTTPS validation"; exit 1; }
cp "$A" "$TMP/tampered.tar.gz"; printf x >>"$TMP/tampered.tar.gz"
set +e
bash "$INSTALL" --root "$R" --archive "$TMP/tampered.tar.gz" --sha256-file "$A.sha256" --skip-start >/dev/null 2>&1; rc=$?
set -e
[ "$rc" -ne 0 ] && [ -L "$R/current" ] || { echo "FAIL tampering preserved release"; exit 1; }
# A post-verification candidate failure must not move the active symlink.
mkdir "$TMP/bin"
cat >"$TMP/bin/curl" <<'EOF'
#!/usr/bin/env bash
exit 1
EOF
chmod +x "$TMP/bin/curl"
before="$(readlink -f "$R/current")"
set +e
PATH="$TMP/bin:$PATH" bash "$INSTALL" --root "$R" --archive "$A" --skip-start --port 29879 >/dev/null 2>&1; rc=$?
set -e
[ "$rc" -ne 0 ] && [ "$before" = "$(readlink -f "$R/current")" ] || { echo "FAIL failed candidate replaced active release"; exit 1; }
# Build a second sealed version from the same verified payload to exercise a
# real two-release rollback rather than pointing previous at current.
mkdir "$TMP/v2"; tar -xzf "$A" -C "$TMP/v2"
v1dir="$(find "$TMP/v2" -mindepth 1 -maxdepth 1 -type d)"
node - "$v1dir/release-manifest.json" <<'NODE'
const fs=require("fs"),file=process.argv[2],m=JSON.parse(fs.readFileSync(file));m.version="1.0.1";fs.writeFileSync(file,JSON.stringify(m,null,2)+"\n");
NODE
mv "$v1dir" "$TMP/v2/calculator-runtime-1.0.1-linux"
tar -C "$TMP/v2" -czf "$TMP/v2.tar.gz" calculator-runtime-1.0.1-linux
sha256sum "$TMP/v2.tar.gz" >"$TMP/v2.tar.gz.sha256"
bash "$INSTALL" --root "$R" --archive "$TMP/v2.tar.gz" --sha256-file "$TMP/v2.tar.gz.sha256" --skip-start --port 29878
bash "$INSTALL" --root "$R" --rollback --skip-start
[ "$(basename "$(readlink -f "$R/current")")" = "calculator-runtime-1.0.0" ] || { echo "FAIL rollback target"; exit 1; }
bash "$INSTALL" --root "$R" --uninstall
[ ! -e "$R/current" ] && [ -d "$R/releases/calculator-runtime-1.0.0" ] || { echo "FAIL uninstall retention"; exit 1; }
echo "PASS calculator runtime installer focused tests"