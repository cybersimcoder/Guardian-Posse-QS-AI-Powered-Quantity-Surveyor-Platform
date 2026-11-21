#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
INSTALL="$ROOT/scripts/offline/install-spiderclaw.sh"
A="$ROOT/releases/sovereign-components/spiderclaw-1.0.0-linux.tar.gz"
TMP="$(mktemp -d)"; trap 'chmod -R u+w "$TMP" 2>/dev/null || true; rm -rf "$TMP"' EXIT
R="$TMP/runtime"
media="$(bash "$INSTALL" --archive "$A" --root "$R" --verify-media)"
grep -Fq "no install or service start; NOT_READY" <<<"$media"
[ ! -e "$R" ] || { echo "FAIL dry-run mutation"; exit 1; }
if bash "$INSTALL" --archive "$A" --root "$R" --verify-media --uninstall >/dev/null 2>&1; then
  echo "FAIL mixed media and lifecycle options"; exit 1
fi
mkdir -p "$TMP/unsafe/release"
ln -s "$TMP/nonexistent" "$TMP/unsafe/release/link"
tar -C "$TMP/unsafe" -czf "$TMP/unsafe.tar.gz" release
sha256sum "$TMP/unsafe.tar.gz" >"$TMP/unsafe.tar.gz.sha256"
if bash "$INSTALL" --archive "$TMP/unsafe.tar.gz" --root "$R" --verify-media >"$TMP/bad-type.log" 2>&1; then
  echo "FAIL linked archive approved"; exit 1
fi
grep -Fq "links or special files" "$TMP/bad-type.log"
[ ! -e "$R" ] || { echo "FAIL rejected media mutated target"; exit 1; }
bash "$INSTALL" --archive "$A" --root "$R" --skip-start
bash "$INSTALL" --root "$R" --verify-install
grep -q '"state":"STAGED"' "$R"/receipts/*.json || { echo "FAIL staged receipt"; exit 1; }
if [[ "${1:-}" == --package-only ]]; then
  cp "$A" "$TMP/bad.tar.gz"; printf X >>"$TMP/bad.tar.gz"
  if bash "$INSTALL" --archive "$TMP/bad.tar.gz" --sha256-file "$A.sha256" --root "$TMP/not-created" --verify-media >"$TMP/bad-hash.log" 2>&1; then
    echo "FAIL tampered media approved"; exit 1
  fi
  grep -Fq "archive SHA-256 mismatch" "$TMP/bad-hash.log"
  [ ! -e "$TMP/not-created" ]
  echo "PASS SpiderClaw package and staging tests (service not started)"
  exit 0
fi
PORT=29882 SPIDERCLAW_INSTALL_DIR="$R/current" SPIDERCLAW_KEYS_DIR="$TMP/keys" \
  SPIDERCLAW_STATE_DIR="$TMP/state" AI_LOCAL_BASE_URL=http://127.0.0.1:1/v1 \
  "$R/current/runtime/run-api.sh" >"$TMP/runtime.log" 2>&1 &
runtime_pid=$!
for _ in $(seq 1 40); do curl -fsS http://127.0.0.1:29882/health >/dev/null 2>&1 && break; sleep .1; done
curl -fsS http://127.0.0.1:29882/health | grep -q '"status":"ok"' || { cat "$TMP/runtime.log"; echo "FAIL runtime health"; exit 1; }
curl -fsS http://127.0.0.1:29882/api/spiderclaw/field/status | grep -q '"phase"' || { cat "$TMP/runtime.log"; echo "FAIL field status"; exit 1; }
kill "$runtime_pid"; wait "$runtime_pid" 2>/dev/null || true
bash "$INSTALL" --archive "$A" --root "$R" --skip-start
[ ! -L "$R/previous" ] || { echo "FAIL same-release previous"; exit 1; }
mkdir "$TMP/v2"; tar -xzf "$A" -C "$TMP/v2"; d="$(find "$TMP/v2" -mindepth 1 -maxdepth 1 -type d)"
node - "$d/release-manifest.json" <<'NODE'
const fs=require("fs"),f=process.argv[2],m=JSON.parse(fs.readFileSync(f));m.version="1.0.1";fs.writeFileSync(f,JSON.stringify(m,null,2)+"\n");
NODE
mv "$d" "$TMP/v2/spiderclaw-1.0.1-linux"; tar -C "$TMP/v2" -czf "$TMP/v2.tar.gz" spiderclaw-1.0.1-linux
sha256sum "$TMP/v2.tar.gz" >"$TMP/v2.tar.gz.sha256"
bash "$INSTALL" --archive "$TMP/v2.tar.gz" --sha256-file "$TMP/v2.tar.gz.sha256" --root "$R" --skip-start
bash "$INSTALL" --root "$R" --rollback --skip-start
[ "$(basename "$(readlink -f "$R/current")")" = spiderclaw-1.0.0 ] || { echo "FAIL rollback"; exit 1; }
cp "$A" "$TMP/bad.tar.gz"; printf X >>"$TMP/bad.tar.gz"
set +e; bad="$(bash "$INSTALL" --archive "$TMP/bad.tar.gz" --sha256-file "$A.sha256" --root "$R" --skip-start 2>&1)"; rc=$?; set -e
[ "$rc" -ne 0 ] && grep -q mismatch <<<"$bad" || { echo "FAIL tamper rejection"; exit 1; }
bash "$INSTALL" --root "$R" --uninstall
[ ! -e "$R/current" ] && [ -d "$R/releases/spiderclaw-1.0.0" ] || { echo "FAIL release retention"; exit 1; }
echo "PASS SpiderClaw standalone installer tests"