#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.."&&pwd)";I="$ROOT/scripts/offline/install-kojie-tools-calculator-library.sh";A="$ROOT/releases/sovereign-components/kojie-tools-calculator-library-1.0.0-linux.tar.gz";T="$(mktemp -d)";pid=""
trap '[ -z "$pid" ]||kill "$pid" 2>/dev/null||true;chmod -R u+w "$T" 2>/dev/null||true;rm -rf "$T"' EXIT;R="$T/root"
bash "$I" --archive "$A" --root "$R" --skip-start --dry-run;bash "$I" --archive "$A" --root "$R" --skip-start;bash "$I" --root "$R" --verify-install;grep -q '"state":"STAGED"' "$R"/receipts/*.json
PORT=29892 KOJIE_PUBLIC_DIR="$R/current/public" "$R/bin/node" "$R/current/runtime/server.mjs" >"$T/log" 2>&1 &pid=$!;for _ in $(seq 1 50);do curl -fsS http://127.0.0.1:29892/health >/dev/null 2>&1&&break;sleep .1;done
curl -fsS http://127.0.0.1:29892/kojie-tools/health -o "$T/health";grep -q '"uniqueRoutes":299' "$T/health"
curl -fsS http://127.0.0.1:29892/kojie-tools/ -o "$T/index";grep -q '<title>' "$T/index"
curl -fsS http://127.0.0.1:29892/kojie-tools/kojie-tools-calculator-inventory.json -o "$T/inventory";grep -q '"dependencyClassification": "unverified"' "$T/inventory"
code="$(curl -sS -o /dev/null -w '%{http_code}' http://127.0.0.1:29892/api/anything)";[ "$code" = 503 ];kill "$pid";wait "$pid" 2>/dev/null||true;pid=""
bash "$I" --archive "$A" --root "$R" --skip-start;cp "$A" "$T/bad";printf X >>"$T/bad";set +e;bash "$I" --archive "$T/bad" --sha256-file "$A.sha256" --root "$R" --skip-start >/dev/null 2>&1;rc=$?;set -e;[ "$rc" -ne 0 ]
mkdir "$T/v2";tar -xzf "$A" -C "$T/v2";d="$(find "$T/v2" -mindepth 1 -maxdepth 1 -type d)"
node - "$d/release-manifest.json" <<'NODE'
const fs=require("fs"),f=process.argv[2],m=JSON.parse(fs.readFileSync(f));m.version="1.0.1";fs.writeFileSync(f,JSON.stringify(m,null,2)+"\n");
NODE
mv "$d" "$T/v2/kojie-tools-calculator-library-1.0.1-linux";tar -C "$T/v2" -czf "$T/v2.tar.gz" kojie-tools-calculator-library-1.0.1-linux;sha256sum "$T/v2.tar.gz" >"$T/v2.tar.gz.sha256"
bash "$I" --archive "$T/v2.tar.gz" --sha256-file "$T/v2.tar.gz.sha256" --root "$R" --skip-start
bash "$I" --root "$R" --rollback --skip-start
[ "$(basename "$(readlink -f "$R/current")")" = kojie-tools-calculator-library-1.0.0 ]
bash "$I" --root "$R" --uninstall;[ ! -e "$R/current" ]&&[ -d "$R/releases/kojie-tools-calculator-library-1.0.0" ];echo "PASS Kojie Tools standalone installer tests"