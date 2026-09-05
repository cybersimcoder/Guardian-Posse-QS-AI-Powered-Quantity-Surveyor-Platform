#!/usr/bin/env bash
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")"&&pwd)"; REPO="$(cd "$HERE/../.."&&pwd)"
A="$REPO/releases/sovereign-components/kojie-tools-calculator-library-1.0.0-linux.tar.gz"; S="$A.sha256"; ROOT="${KOJIE_PACKAGE_ROOT:-/opt/kojie-tools-calculator-library}"; PORT=8092; SKIP=0; DRY=0; VERIFY=0; ROLLBACK=0; UNINSTALL=0
die(){ echo "ERROR: $*" >&2; exit 1; }
while (($#));do case "$1" in --archive)A="${2:?}";shift 2;;--sha256-file)S="${2:?}";shift 2;;--root)ROOT="${2:?}";shift 2;;--port)PORT="${2:?}";shift 2;;--skip-start)SKIP=1;shift;;--dry-run)DRY=1;shift;;--verify-install)VERIFY=1;shift;;--rollback)ROLLBACK=1;shift;;--uninstall)UNINSTALL=1;shift;;*)die "unknown option $1";;esac;done
[ "$(uname -s)" = Linux ]||die "standalone package supports Linux only";case "$(uname -m)" in x86_64|aarch64);;*)die "unsupported architecture";;esac
[[ "$ROOT" =~ ^/[A-Za-z0-9._/-]+$ ]]||die "root must be absolute";[[ "$PORT" =~ ^[1-9][0-9]{0,4}$ ]]&&[ "$PORT" -le 65535 ]||die "invalid port"
C="$ROOT/current";P="$ROOT/previous"
check(){ node - "$1" <<'NODE'
const fs=require("fs"),path=require("path"),c=require("crypto"),root=process.argv[2],m=JSON.parse(fs.readFileSync(path.join(root,"release-manifest.json")));if(m.schema!=="kojie-tools-calculator-release-v1"||m.name!=="kojie-tools-calculator-library")throw Error("bad manifest");const w=new Map(m.files.map(x=>[x.path,x])),a=[];function walk(d){for(const e of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,e.name);e.isDirectory()?walk(p):e.isFile()&&a.push(path.relative(root,p).split(path.sep).join("/"))}}walk(root);const allowed=new Set([...w.keys(),"release-manifest.json","sbom.spdx.json"]);if(a.length!==allowed.size||a.some(x=>!allowed.has(x)))throw Error("tree differs");for(const[n,x]of w){const p=path.resolve(root,n),b=fs.readFileSync(p),s=fs.statSync(p);if(!p.startsWith(root+path.sep)||c.createHash("sha256").update(b).digest("hex")!==x.sha256||b.length!==x.size||(s.mode&511).toString(8)!==x.mode)throw Error("mismatch "+n)}const sb=JSON.parse(fs.readFileSync(path.join(root,"sbom.spdx.json")));if(sb.spdxVersion!=="SPDX-2.3"||(sb.files||[]).length!==w.size)throw Error("SBOM mismatch");const inv=JSON.parse(fs.readFileSync(path.join(root,"public/kojie-tools-calculator-inventory.json")));if(new Set(inv.items.map(x=>x.route)).size!==299)throw Error("inventory route count mismatch");
NODE
}
active(){ [ -L "$C" ]||die "no active release";local p;p="$(readlink -f "$C")";[[ "$p" == "$ROOT/releases/"* ]]||die "active path escapes root";echo "$p"; }
svc(){ KOJIE_INSTALL_DIR="$C" KOJIE_NODE="$ROOT/bin/node" KOJIE_PORT="$PORT" "$1/service/servicectl.sh" "$2"; }
if [ "$VERIFY" = 1 ];then check "$(active)";echo "Kojie Tools installation verified";exit;fi
if [ "$UNINSTALL" = 1 ];then [ ! -L "$C" ]||{ svc "$(active)" uninstall||true;rm -f "$C";};echo "Kojie Tools deactivated; releases retained";exit;fi
if [ "$ROLLBACK" = 1 ];then [ -L "$P" ]||die "no previous release";old="$(active)";prior="$(readlink -f "$P")";check "$prior";ln -sfn "$prior" "$C";ln -sfn "$old" "$P";[ "$SKIP" = 1 ]||svc "$prior" restart;echo "Kojie Tools rolled back";exit;fi
[ -f "$A" ]&&[ -f "$S" ]||die "archive and sidecar required";e="$(awk '{print $1}' "$S")";[[ "$e" =~ ^[a-fA-F0-9]{64}$ ]]||die "bad sidecar";h="$(sha256sum "$A"|awk '{print $1}')";[ "$h" = "$e" ]||die "archive SHA mismatch"
T="$(mktemp -d)";trap 'chmod -R u+w "$T" 2>/dev/null||true;rm -rf "$T"' EXIT;tar -tzf "$A"|awk 'BEGIN{x=1}$0~/^\//||$0~/(^|\/)\.\.(\/|$)/{x=0}END{exit x?0:1}'||die "unsafe archive";tar -xzf "$A" -C "$T" --no-same-owner --no-same-permissions
D="$(find "$T" -mindepth 1 -maxdepth 1 -type d|head -1)";check "$D";node --check "$D/runtime/server.mjs";bash -n "$D/service/servicectl.sh";[ "$DRY" = 0 ]||{ echo "Kojie Tools candidate verified (dry run)";exit; }
V="$(node -e 'const m=require(process.argv[1]);if(!/^[A-Za-z0-9._-]{1,64}$/.test(m.version))process.exit(1);process.stdout.write(m.version)' "$D/release-manifest.json")";mkdir -p "$ROOT/releases" "$ROOT/receipts" "$ROOT/bin";target="$ROOT/releases/kojie-tools-calculator-library-$V"
if [ -e "$target" ];then check "$target";cmp -s "$D/release-manifest.json" "$target/release-manifest.json"||die "same version has different bytes";else mv "$D" "$target";chmod -R a-w "$target";fi
old="";[ ! -L "$C" ]||old="$(readlink -f "$C")";ln -sfn "$target" "$C";[ -z "$old" ]||[ "$old" = "$target" ]||ln -sfn "$old" "$P";ln -sfn "$(readlink -f "$(command -v node)")" "$ROOT/bin/node"
state=STAGED;ready=NOT_READY
if [ "$SKIP" = 0 ];then svc "$target" install;svc "$target" start;for _ in $(seq 1 30);do if out="$(svc "$target" status 2>/dev/null)"&&grep -q '"status":"ready"'<<<"$out";then state=READY;ready=STATIC_LIBRARY_READY;break;fi;sleep 1;done;fi
printf '{"schema":"kojie-tools-install-receipt-v1","version":"%s","archiveSha256":"%s","state":"%s","readiness":"%s","dependencyClassification":"unverified","backendCapabilitiesReady":false,"signed":false}\n' "$V" "$h" "$state" "$ready" >"$ROOT/receipts/kojie-tools-$V-$h.json"
echo "Kojie Tools $V activated; state=$state readiness=$ready";[ "$SKIP" = 1 ]||[ "$state" = READY ]||die "live readiness failed"