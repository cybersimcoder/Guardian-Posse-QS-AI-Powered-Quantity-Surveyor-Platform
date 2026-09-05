#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
ARCHIVE="$REPO_ROOT/releases/sovereign-components/quadradisic-governor-1.0.0-linux.tar.gz"
SHA_FILE="$ARCHIVE.sha256"; ROOT="${QGX_PACKAGE_ROOT:-/opt/quadradisic-governor}"
PORT=8091 ENV_FILE="" SKIP_START=0 DRY_RUN=0 VERIFY=0 ROLLBACK=0 UNINSTALL=0
usage(){ echo "Usage: $0 [--archive FILE] [--sha256-file FILE] [--root DIR] [--port PORT] [--env-file FILE] [--skip-start] [--dry-run] [--verify-install|--rollback|--uninstall]"; }
die(){ echo "ERROR: $*" >&2; exit 1; }
while (($#)); do case "$1" in
  --archive) ARCHIVE="${2:?}"; shift 2;; --sha256-file) SHA_FILE="${2:?}"; shift 2;;
  --root) ROOT="${2:?}"; shift 2;; --port) PORT="${2:?}"; shift 2;; --env-file) ENV_FILE="${2:?}"; shift 2;;
  --skip-start) SKIP_START=1; shift;; --dry-run) DRY_RUN=1; shift;; --verify-install) VERIFY=1; shift;;
  --rollback) ROLLBACK=1; shift;; --uninstall) UNINSTALL=1; shift;; -h|--help) usage; exit 0;; *) die "unknown option: $1";; esac; done
[ "$(uname -s)" = Linux ] || die "Quadradisic standalone package supports Linux only"
case "$(uname -m)" in x86_64|aarch64) ;; *) die "Quadradisic supports x86_64 or aarch64 only";; esac
[[ "$PORT" =~ ^[1-9][0-9]{0,4}$ ]] && [ "$PORT" -le 65535 ] || die "invalid port"
[[ "$ROOT" =~ ^/[A-Za-z0-9._/-]+$ ]] || die "root must be an absolute systemd-safe path"
[ -z "$ENV_FILE" ] || { [ -f "$ENV_FILE" ] && [ ! -L "$ENV_FILE" ] || die "env file must be a regular non-symlink"; }
current="$ROOT/current"; previous="$ROOT/previous"; receipts="$ROOT/receipts"
verify_tree(){
  local release="$1"; [ -d "$release" ] || die "release missing"
  node - "$release" <<'NODE'
const fs=require("fs"),path=require("path"),crypto=require("crypto"),root=process.argv[2],m=JSON.parse(fs.readFileSync(path.join(root,"release-manifest.json")));
if(m.schema!=="quadradisic-governor-release-v1"||m.name!=="quadradisic-governor")throw Error("invalid release manifest");
const wanted=new Map(m.files.map(x=>[x.path,x])),actual=[];function walk(d){for(const e of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,e.name);if(e.isDirectory())walk(p);else if(e.isFile())actual.push(path.relative(root,p).split(path.sep).join("/"));}}walk(root);
const allowed=new Set([...wanted.keys(),"release-manifest.json","sbom.spdx.json"]);if(actual.length!==allowed.size||actual.some(x=>!allowed.has(x)))throw Error("release tree differs");
for(const [name,x] of wanted){const p=path.resolve(root,name);if(!p.startsWith(root+path.sep)||!fs.existsSync(p))throw Error("unsafe path");const b=fs.readFileSync(p);if(crypto.createHash("sha256").update(b).digest("hex")!==x.sha256||b.length!==x.size||(fs.statSync(p).mode&511).toString(8)!==x.mode)throw Error("release mismatch: "+name);}
const s=JSON.parse(fs.readFileSync(path.join(root,"sbom.spdx.json")));if(s.spdxVersion!=="SPDX-2.3"||new Set((s.files||[]).map(x=>x.fileName)).size!==wanted.size)throw Error("SBOM mismatch");
NODE
}
active(){ [ -L "$current" ] || die "no active release"; local p; p="$(readlink -f "$current")"; [[ "$p" == "$ROOT/releases/"* ]] || die "active release escapes root"; printf '%s' "$p"; }
service(){ local release="$1" action="$2"; QGX_INSTALL_DIR="$current" QGX_EXECUTABLE="$current/runtime/run-api.sh" QGX_PORT="$PORT" "$release/runtime/service/servicectl.sh" "$action"; }
if [ "$VERIFY" = 1 ]; then verify_tree "$(active)"; echo "Quadradisic Governor installation verified"; exit 0; fi
if [ "$UNINSTALL" = 1 ]; then [ ! -L "$current" ] || { service "$(active)" uninstall || true; rm -f "$current"; }; echo "Quadradisic Governor deactivated; releases retained"; exit 0; fi
if [ "$ROLLBACK" = 1 ]; then
  [ -L "$previous" ] || die "no previous release"; old="$(active)"; prior="$(readlink -f "$previous")"; [[ "$prior" == "$ROOT/releases/"* ]] || die "invalid previous"
  verify_tree "$prior"; ln -sfn "$prior" "$current"; ln -sfn "$old" "$previous"; [ "$SKIP_START" = 1 ] || service "$prior" restart; echo "Quadradisic Governor rolled back"; exit 0
fi
[ -f "$ARCHIVE" ] && [ -f "$SHA_FILE" ] || die "local archive and sidecar are required"
expected="$(awk '{print $1}' "$SHA_FILE")"; [[ "$expected" =~ ^[a-fA-F0-9]{64}$ ]] || die "invalid sidecar"
actual="$(sha256sum "$ARCHIVE"|awk '{print $1}')"; [ "$actual" = "$expected" ] || die "archive SHA-256 mismatch"
tmp="$(mktemp -d)"; trap 'chmod -R u+w "$tmp" 2>/dev/null || true; rm -rf "$tmp"' EXIT
tar -tzf "$ARCHIVE"|awk 'BEGIN{ok=1}$0~/^\//||$0~/(^|\/)\.\.(\/|$)/{ok=0}END{exit ok?0:1}' || die "unsafe archive path"
tar -xzf "$ARCHIVE" -C "$tmp" --no-same-owner --no-same-permissions
candidate="$(find "$tmp" -mindepth 1 -maxdepth 1 -type d|head -n1)"; [ -n "$candidate" ] || die "archive must contain one release"
verify_tree "$candidate"; bash -n "$candidate"/runtime/run-api.sh "$candidate"/runtime/service/servicectl.sh "$candidate"/runtime/service/lib/contract.sh "$candidate"/runtime/service/adapters/systemd.sh
node --check "$candidate/dist/server.cjs" >/dev/null
[ "$DRY_RUN" = 0 ] || { echo "Quadradisic Governor candidate verified (dry run)"; exit 0; }
version="$(node -e 'const m=require(process.argv[1]);if(!/^[A-Za-z0-9._-]{1,64}$/.test(m.version))process.exit(1);process.stdout.write(m.version)' "$candidate/release-manifest.json")" || die "invalid version"
mkdir -p "$ROOT/releases" "$receipts"; target="$ROOT/releases/quadradisic-governor-$version"
if [ -e "$target" ]; then verify_tree "$target"; cmp -s "$candidate/release-manifest.json" "$target/release-manifest.json" || die "installed version has different bytes"; else mv "$candidate" "$target"; chmod -R a-w "$target"; fi
old=""; [ ! -L "$current" ] || old="$(readlink -f "$current")"; ln -sfn "$target" "$current"; [ -z "$old" ] || [ "$old" = "$target" ] || ln -sfn "$old" "$previous"
mkdir -p "$ROOT/bin"; ln -sfn "$(readlink -f "$(command -v node)")" "$ROOT/bin/node"
state=STAGED; readiness=NOT_READY
if [ "$SKIP_START" = 0 ]; then
  [ -n "$ENV_FILE" ] || die "--env-file is required for activation"
  config=/etc/quadradisic-governor/service.env; mkdir -p "$(dirname "$config")"; install -m 600 "$ENV_FILE" "$config"
  for k in DATABASE_URL AUDIT_SIGNING_KEY QGX_OPERATOR_TOKEN; do grep -q "^${k}=" "$config" || die "$k is required in env file"; done
  { grep -vE '^(PORT|QGX_INSTALL_DIR|QGX_NODE)=' "$config" || true; printf 'PORT=%s\nQGX_INSTALL_DIR=%s\nQGX_NODE=%s\n' "$PORT" "$current" "$ROOT/bin/node"; } >"$config.tmp"
  chmod 600 "$config.tmp"; mv "$config.tmp" "$config"; service "$target" install; service "$target" start
  qgx_token="$(node -e 'const fs=require("fs"),line=fs.readFileSync(process.argv[1],"utf8").split(/\r?\n/).find(x=>x.startsWith("QGX_OPERATOR_TOKEN="));if(line)process.stdout.write(line.slice(19))' "$config")"
  live=""
  for _ in $(seq 1 30); do
    live="$(QGX_OPERATOR_TOKEN="$qgx_token" service "$target" status 2>/dev/null || true)"
    grep -q '"ready":true' <<<"$live" && break
    sleep 1
  done
  if grep -q '"ready":true' <<<"$live"; then state=READY; readiness=GOVERNANCE_READY; else state=INSTALLED; fi
fi
printf '{"schema":"quadradisic-install-receipt-v1","version":"%s","archiveSha256":"%s","port":%s,"signed":false,"state":"%s","readiness":"%s","hardwareExecutionProven":false,"certificationProven":false}\n' "$version" "$actual" "$PORT" "$state" "$readiness" >"$receipts/quadradisic-$version-$actual.json"
echo "Quadradisic Governor $version activated; state=$state readiness=$readiness"
[ "$SKIP_START" = 1 ] || [ "$state" = READY ] || die "live authenticated Quadradisic readiness did not pass"