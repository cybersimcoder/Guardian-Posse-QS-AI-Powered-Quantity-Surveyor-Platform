#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"; I="$ROOT/scripts/offline/install-quadradisic-governor.sh"; A="$ROOT/releases/sovereign-components/quadradisic-governor-1.0.0-linux.tar.gz"
grep -q 'install-quadradisic-governor.sh' "$ROOT/scripts/offline/install-sovereign-package.sh" || { echo "FAIL Sovereign installer is not wired to dedicated Quadradisic installer"; exit 1; }
TMP="$(mktemp -d)"; trap 'chmod -R u+w "$TMP" 2>/dev/null || true; rm -rf "$TMP"' EXIT; R="$TMP/runtime"
bash "$I" --archive "$A" --root "$R" --skip-start --dry-run; [ ! -e "$R" ] || exit 1
bash "$I" --archive "$A" --root "$R" --skip-start; bash "$I" --root "$R" --verify-install
grep -q '"state":"STAGED"' "$R"/receipts/*.json
TOKEN=quadradisic-test-token-0123456789abcdef
TEST_AUDIT_KEY=quadradisic-test-audit-key-0123456789abcdef0123456789abcdef
PORT=29891 AUDIT_SIGNING_KEY="$TEST_AUDIT_KEY" QGX_OPERATOR_TOKEN="$TOKEN" QGX_OPERATOR_EMAIL=qgx-test@localhost QGX_INSTALL_DIR="$R/current" "$R/current/runtime/run-api.sh" >"$TMP/runtime.log" 2>&1 &
pid=$!; for _ in $(seq 1 60); do curl -fsS http://127.0.0.1:29891/health >/dev/null 2>&1 && break; sleep .1; done
curl -fsS http://127.0.0.1:29891/health | grep -q process-ready
code="$(curl -sS -o "$TMP/noauth" -w '%{http_code}' http://127.0.0.1:29891/api/quadradisic/readiness)"; [ "$code" = 401 ]
code="$(curl -sS -o "$TMP/ready" -w '%{http_code}' -H "Authorization: Bearer $TOKEN" http://127.0.0.1:29891/api/quadradisic/readiness)"
[ "$code" = 200 ] && grep -q '"ready":true' "$TMP/ready" || { cat "$TMP/runtime.log" "$TMP/ready"; exit 1; }
curl -fsS -H "Authorization: Bearer $TOKEN" http://127.0.0.1:29891/api/quadradisic/acceptance/self-test >"$TMP/decision"
grep -q '"simulation":true' "$TMP/decision"; grep -q '"authorizationDecision":false' "$TMP/decision"
grep -q '"quorum":4' "$TMP/decision"; grep -q '"valid":true' "$TMP/decision"
kill "$pid"; wait "$pid" 2>/dev/null || true
bash "$I" --archive "$A" --root "$R" --skip-start
mkdir "$TMP/v2"; tar -xzf "$A" -C "$TMP/v2"; d="$(find "$TMP/v2" -mindepth 1 -maxdepth 1 -type d)"
node - "$d/release-manifest.json" <<'NODE'
const fs=require("fs"),f=process.argv[2],m=JSON.parse(fs.readFileSync(f));m.version="1.0.1";fs.writeFileSync(f,JSON.stringify(m,null,2)+"\n");
NODE
mv "$d" "$TMP/v2/quadradisic-governor-1.0.1-linux"; tar -C "$TMP/v2" -czf "$TMP/v2.tar.gz" quadradisic-governor-1.0.1-linux; sha256sum "$TMP/v2.tar.gz" >"$TMP/v2.tar.gz.sha256"
bash "$I" --archive "$TMP/v2.tar.gz" --sha256-file "$TMP/v2.tar.gz.sha256" --root "$R" --skip-start
bash "$I" --root "$R" --rollback --skip-start
[ "$(basename "$(readlink -f "$R/current")")" = quadradisic-governor-1.0.0 ]
cp "$A" "$TMP/bad"; printf X >>"$TMP/bad"; set +e; bash "$I" --archive "$TMP/bad" --sha256-file "$A.sha256" --root "$R" --skip-start >/dev/null 2>&1; rc=$?; set -e; [ "$rc" -ne 0 ]
bash "$I" --root "$R" --uninstall; [ ! -e "$R/current" ] && [ -d "$R/releases/quadradisic-governor-1.0.0" ]
echo "PASS Quadradisic Governor standalone installer tests"