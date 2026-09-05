#!/usr/bin/env bash
# Safe immutable installer for the FPE loopback runtime; no network downloads.
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; REPO="$(cd "$DIR/../.." && pwd)"
ARCHIVE="$REPO/releases/sovereign-components/forward-plan-engine-1.0.0-linux.tar.gz"; SHA_FILE="$ARCHIVE.sha256"; ROOT="${FPE_RUNTIME_ROOT:-/opt/forward-plan-engine}"; PORT=8790; SKIP=0; VERIFY=0; ROLLBACK=0; UNINSTALL=0
die(){ echo "ERROR: $*" >&2; exit 1; }; while (($#)); do case "$1" in --archive) ARCHIVE="$2";shift 2;;--sha256-file)SHA_FILE="$2";shift 2;;--root)ROOT="$2";shift 2;;--port)PORT="$2";shift 2;;--skip-start)SKIP=1;shift;;--verify-install)VERIFY=1;shift;;--rollback)ROLLBACK=1;shift;;--uninstall)UNINSTALL=1;shift;;*)die "unknown option: $1";;esac;done
[ "$(uname -s)" = Linux ] || die "Forward Plan Engine supports Linux only"; case "$(uname -m)" in x86_64|aarch64);;*)die "Forward Plan Engine supports x86_64 or aarch64 only";;esac; [[ "$ROOT" =~ ^/[A-Za-z0-9._/-]+$ ]] || die "root must be an absolute safe path"; [[ "$PORT" =~ ^[1-9][0-9]{0,4}$ ]]&&[ "$PORT" -le 65535 ]||die "invalid port"
verify(){ node - "$1" <<'NODE'
const fs=require("fs"),path=require("path"),crypto=require("crypto"),r=process.argv[2],m=JSON.parse(fs.readFileSync(path.join(r,"release-manifest.json")));if(m.schema!=="forward-plan-engine-release-manifest-v1"||m.calculatorRuntimeContract?.projectControls?.count!==18)throw Error("invalid FPE manifest or calculator contract");const wanted=new Map(m.files.map(x=>[x.path,x])),got=[];function w(d){for(const e of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,e.name);if(e.isDirectory())w(p);else if(e.isFile())got.push(path.relative(r,p).split(path.sep).join("/"))}}w(r);const allowed=new Set([...wanted.keys(),"release-manifest.json","sbom.spdx.json"]);if(got.length!==allowed.size||got.some(x=>!allowed.has(x)))throw Error("release file set differs");for(const [n,x]of wanted){const p=path.resolve(r,n),b=fs.readFileSync(p),actual=(fs.statSync(p).mode&0o777).toString(8),sealed=(parseInt(x.mode,8)&0o111?0o555:0o444).toString(8);if(!p.startsWith(r+"/")||b.length!==x.size||(actual!==x.mode&&actual!==sealed)||crypto.createHash("sha256").update(b).digest("hex")!==x.sha256)throw Error("release file mismatch: "+n)}if(JSON.parse(fs.readFileSync(path.join(r,"sbom.spdx.json"))).spdxVersion!=="SPDX-2.3")throw Error("SPDX missing");
NODE
}
current="$ROOT/current"; previous="$ROOT/previous"; unit="/etc/systemd/system/forward-plan-engine.service"
if [ "$VERIFY" = 1 ];then [ -L "$current" ]||die "no active release"; verify "$(readlink -f "$current")";echo "Forward Plan Engine installation verified";exit;fi
if [ "$UNINSTALL" = 1 ];then systemctl disable --now forward-plan-engine.service 2>/dev/null||true;rm -f "$unit" "$current";systemctl daemon-reload 2>/dev/null||true;echo "Forward Plan Engine deactivated; immutable releases retained";exit;fi
if [ "$ROLLBACK" = 1 ];then [ -L "$previous" ]||die "no previous release";old="$(readlink -f "$current")";prior="$(readlink -f "$previous")";verify "$prior";ln -sfn "$prior" "$current";ln -sfn "$old" "$previous";[ "$SKIP" = 1 ]||systemctl restart forward-plan-engine.service;echo "Forward Plan Engine rolled back";exit;fi
[ -f "$ARCHIVE" ]&&[ -f "$SHA_FILE" ]||die "local archive and checksum required";expected="$(awk '{print $1}' "$SHA_FILE")";actual="$(sha256sum "$ARCHIVE"|awk '{print $1}')";[ "$expected" = "$actual" ]||die "archive SHA-256 mismatch";tmp="$(mktemp -d)";trap 'rm -rf "$tmp"' EXIT;tar -tzf "$ARCHIVE"|awk '$0~/^\//||$0~/(^|\/)\.\.(\/|$)/{exit 1}'||die "unsafe archive";tar -xzf "$ARCHIVE" -C "$tmp" --no-same-owner --no-same-permissions;candidate="$(find "$tmp" -mindepth 1 -maxdepth 1 -type d)";[ "$(printf '%s\n' "$candidate"|wc -l)" = 1 ]||die "archive must contain one release";verify "$candidate";version="$(node -e 'let x=require(process.argv[1]);if(x.name!=="forward-plan-engine")process.exit(1);process.stdout.write(x.version)' "$candidate/release-manifest.json")";mkdir -p "$ROOT/releases";target="$ROOT/releases/forward-plan-engine-$version";if [ -e "$target" ];then verify "$target";cmp -s "$candidate/release-manifest.json" "$target/release-manifest.json"||die "changed bytes rejected";else mv "$candidate" "$target";chmod -R a-w "$target";fi
FPE_ROOT="$target/public" FPE_PORT="$PORT" node "$target/runtime/server.mjs" >"$ROOT/candidate.log" 2>&1 & pid=$!;ok=0;for _ in $(seq 1 30);do curl -fsS "http://127.0.0.1:$PORT/__gp/smoke"|grep -q '"shell":true'&&ok=1&&break;sleep .2;done;kill "$pid" 2>/dev/null||true;wait "$pid" 2>/dev/null||true;[ "$ok" = 1 ]||die "candidate FPE shell probe failed";old="";[ ! -L "$current" ]||old="$(readlink -f "$current")";ln -sfn "$target" "$current";[ -z "$old" ]||[ "$old" = "$target" ]||ln -sfn "$old" "$previous";mkdir -p "$ROOT";printf '{"schema":"forward-plan-engine-install-receipt-v1","archiveSha256":"%s","state":"%s","readiness":"%s"}\n' "$actual" "$([ "$SKIP" = 1 ]&&echo STAGED||echo NOT_READY)" "$([ "$SKIP" = 1 ]&&echo NOT_READY||echo NOT_READY)" >"$ROOT/installation-receipt.json"
if [ "$SKIP" = 0 ];then nodebin="$(readlink -f "$(command -v node)")";mkdir -p "$ROOT/bin";ln -sfn "$nodebin" "$ROOT/bin/node";cat >"$unit" <<EOF
[Unit]
Description=Forward Plan Engine loopback runtime
After=calculator-runtime.service
Requires=calculator-runtime.service
[Service]
Environment=FPE_ROOT=$ROOT/current/public
Environment=FPE_PORT=$PORT
Environment=CALCULATOR_RUNTIME_URL=http://127.0.0.1:8787
ExecStart=$ROOT/bin/node $ROOT/current/runtime/server.mjs
Restart=on-failure
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadOnlyPaths=$ROOT
[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload;systemctl enable --now forward-plan-engine.service;fi;echo "Forward Plan Engine $version activated"