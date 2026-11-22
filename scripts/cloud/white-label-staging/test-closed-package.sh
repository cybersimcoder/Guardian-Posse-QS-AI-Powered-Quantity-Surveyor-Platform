#!/usr/bin/env bash
set -euo pipefail
root=$(git rev-parse --show-toplevel)
out="$root/generated-artifacts/white-label-staging"
work=$(mktemp -d)
pid=
trap 'if [[ -n "$pid" ]]; then kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; fi; rm -rf "$work"' EXIT
(cd "$out"; sha256sum --strict -c closed-pilot-linux-amd64.tar.gz.sha256)
tar -xzf "$out/closed-pilot-linux-amd64.tar.gz" -C "$work"
stage="$work/pilot"
(cd "$stage"; sha256sum --strict -c MANIFEST.sha256 >/dev/null)
for script in "$stage/share/"*.sh; do bash -n "$script"; done
test ! -e "$stage/public/index.html"
port=$(node -e 'const s=require("node:net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
cat > "$work/authority" <<'JSON'
{"host":"pilot-staging.guardianposse.com","workspace":"synthetic","deploymentId":"a01339f1-d9ff-4ae2-bb5f-1bbf6188e400","suspended":true,"owner":{"subject":"synthetic_unassigned","email":"unassigned@example.invalid"},"hub":null,"support":null,"checkpoint":{"count":0,"head":"0000000000000000000000000000000000000000000000000000000000000000"}}
JSON
chmod 0600 "$work/authority"
runtime=(env -i PATH="$PATH" PORT="$port" WL_PILOT_CLOSED_INSTALL=1
  WL_PILOT_AUTHORITY_FILE="$work/authority" WL_PILOT_PUBLIC_DIR="$stage/public"
  WL_PILOT_DATABASE_URL='postgresql://localhost/fixture' "$stage/bin/node" "$stage/bin/server.cjs")
"${runtime[@]}" >"$work/server-log" 2>&1 &
pid=$!
url="http://127.0.0.1:$port"
host='Host: pilot-staging.guardianposse.com'
for i in {1..25}; do
  curl -fsS -H "$host" "$url/healthz" >"$work/health" 2>/dev/null && break
  sleep .2
done
if ! grep -q '"customerReady":false' "$work/health"; then cat "$work/server-log"; exit 1; fi
status() { curl -sS -o /dev/null -w '%{http_code}' -H "$1" "$url$2"; }
test "$(status "$host" /)" == 200
test "$(status "$host" /api/white-label-pilot/workspace)" == 403
test "$(status "$host" /api/white-label-pilot/support)" == 403
test "$(status "$host" /api/pi/commands)" == 404
test "$(status 'Host: wrong.example.invalid' /healthz)" == 421
sed -i 's/"suspended":true/"suspended":false/' "$work/authority"
if "${runtime[@]}" >"$work/active-log" 2>&1; then exit 1; fi
grep -q 'cannot start with active authority' "$work/active-log"
echo 'Closed package verified locally: restricted shell, denied customer/support, wrong-host denial, and active-authority rejection.'
