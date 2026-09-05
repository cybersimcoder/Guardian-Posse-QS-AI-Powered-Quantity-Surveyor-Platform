#!/usr/bin/env bash
# Install only a locally supplied, hash-verified Calculator Runtime release.
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
VERSION=1.0.0
ARCHIVE="$REPO_ROOT/releases/sovereign-components/calculator-runtime-$VERSION-linux.tar.gz"
SHA_FILE="$ARCHIVE.sha256"; ROOT="${CALCULATOR_RUNTIME_ROOT:-/opt/calculator-runtime}"
MODE=offline PORT=8787 UPSTREAM="" SKIP_START=0 DRY_RUN=0 VERIFY=0 ROLLBACK=0 UNINSTALL=0
usage(){ cat <<EOF
Usage: $0 [--archive FILE] [--sha256-file FILE] [--root DIR] [--mode offline|online]
          [--port PORT] [--online-upstream HTTPS_URL] [--skip-start] [--dry-run]
          [--verify-install|--rollback|--uninstall]
EOF
}
die(){ echo "ERROR: $*" >&2; exit 1; }
while (($#)); do case "$1" in
  --archive) ARCHIVE="${2:?}"; shift 2;; --sha256-file) SHA_FILE="${2:?}"; shift 2;;
  --root) ROOT="${2:?}"; shift 2;; --mode) MODE="${2:?}"; shift 2;;
  --port) PORT="${2:?}"; shift 2;; --online-upstream) UPSTREAM="${2:?}"; shift 2;;
  --skip-start) SKIP_START=1; shift;; --dry-run) DRY_RUN=1; shift;;
  --verify-install) VERIFY=1; shift;; --rollback) ROLLBACK=1; shift;; --uninstall) UNINSTALL=1; shift;;
  -h|--help) usage; exit 0;; *) die "unknown option: $1";; esac; done
[ "$(uname -s)" = Linux ] || die "Calculator Runtime supports Linux only"
case "$(uname -m)" in x86_64|aarch64) ;; *) die "Calculator Runtime supports x86_64 or aarch64 only";; esac
[[ "$MODE" =~ ^(offline|online)$ ]] || die "--mode must be offline or online"
[[ "$PORT" =~ ^[1-9][0-9]{0,4}$ ]] && [ "$PORT" -le 65535 ] || die "--port must be a valid TCP port"
[[ "$ROOT" =~ ^/[A-Za-z0-9._/-]+$ ]] || die "--root must be an absolute systemd-safe path"
if [ "$MODE" = online ]; then [[ "$UPSTREAM" =~ ^https://[^/@]+(/.*)?$ ]] || die "online mode requires --online-upstream HTTPS_URL without credentials"; else [ -z "$UPSTREAM" ] || die "--online-upstream is only valid in online mode"; fi
current="$ROOT/current" previous="$ROOT/previous" receipt="$ROOT/installation-receipt.json" unit="/etc/systemd/system/calculator-runtime.service"
run(){ if [ "$DRY_RUN" = 1 ]; then printf 'DRY-RUN:'; printf ' %q' "$@"; echo; else "$@"; fi; }
verify_tree() {
  local release="$1"; [ -d "$release" ] || die "release missing: $release"
  node - "$release" <<'NODE'
const fs=require("fs"),path=require("path"),crypto=require("crypto"),root=process.argv[2];
const m=JSON.parse(fs.readFileSync(path.join(root,"release-manifest.json"))); if(m.schema!=="calculator-runtime-release-manifest-v1")throw Error("invalid release manifest");
const wanted=new Map(m.files.map(x=>[x.path,x])); const actual=[];
function walk(d){for(const e of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,e.name);if(e.isDirectory())walk(p);else if(e.isFile())actual.push(path.relative(root,p).split(path.sep).join("/"));}}
walk(root); const permitted=new Set([...wanted.keys(),"release-manifest.json","sbom.spdx.json"]);
if(actual.length!==permitted.size||actual.some(x=>!permitted.has(x)))throw Error("release file set differs from manifest");
for(const [name,x] of wanted){const p=path.resolve(root,name);if(!p.startsWith(root+path.sep)||!fs.existsSync(p))throw Error("unsafe or missing manifest path");const b=fs.readFileSync(p),h=crypto.createHash("sha256").update(b).digest("hex");if(h!==x.sha256||b.length!==x.size)throw Error("release file mismatch: "+name);}
const sbom=JSON.parse(fs.readFileSync(path.join(root,"sbom.spdx.json"))); if(sbom.spdxVersion!=="SPDX-2.3")throw Error("SPDX 2.3 SBOM missing");
const s=new Set((sbom.files||[]).map(x=>x.fileName));if(s.size!==wanted.size||[...wanted.keys()].some(x=>!s.has(x)))throw Error("SBOM file set differs from manifest");
NODE
}
if [ "$VERIFY" = 1 ]; then
  [ -L "$current" ] || die "no active release"
  active="$(readlink -f "$current")"; [[ "$active" == "$ROOT/releases/"* ]] || die "active release escapes installation root"
  verify_tree "$active"
  echo "Calculator Runtime installation verified"
  exit 0
fi
if [ "$UNINSTALL" = 1 ]; then
  [ "$DRY_RUN" = 1 ] || { systemctl disable --now calculator-runtime.service 2>/dev/null || true; rm -f "$unit" "$current"; systemctl daemon-reload 2>/dev/null || true; }
  echo "Calculator Runtime deactivated; immutable releases retained"; exit 0
fi
if [ "$ROLLBACK" = 1 ]; then
  [ -L "$previous" ] || die "no previous release available"
  [ -L "$current" ] || die "no active release"
  old="$(readlink -f "$current")"; prior="$(readlink -f "$previous")"
  [[ "$old" == "$ROOT/releases/"* && "$prior" == "$ROOT/releases/"* ]] || die "rollback link escapes installation root"
  [ "$old" != "$prior" ] || die "previous release equals current release"
  verify_tree "$prior"
  run ln -sfn "$prior" "$current"; run ln -sfn "$old" "$previous"
  [ "$SKIP_START" = 1 ] || { systemctl daemon-reload; systemctl restart calculator-runtime.service; }
  echo "Calculator Runtime rolled back"; exit 0
fi
[ -f "$ARCHIVE" ] && [ -f "$SHA_FILE" ] || die "local archive and .sha256 file are required"
expected="$(awk '{print $1}' "$SHA_FILE")"; [[ "$expected" =~ ^[a-fA-F0-9]{64}$ ]] || die "invalid archive SHA-256 file"
actual="$(sha256sum "$ARCHIVE"|awk '{print $1}')"; [ "$actual" = "$expected" ] || die "archive SHA-256 mismatch"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
tar -tzf "$ARCHIVE" | awk 'BEGIN{ok=1} $0 ~ /^\// || $0 ~ /(^|\/)\.\.(\/|$)/ {ok=0} END{exit ok?0:1}' || die "unsafe archive path"
tar -xzf "$ARCHIVE" -C "$tmp" --no-same-owner --no-same-permissions
candidate="$(find "$tmp" -mindepth 1 -maxdepth 1 -type d | head -n1)"; [ -n "$candidate" ] && [ "$(find "$tmp" -mindepth 1 -maxdepth 1 -type d | wc -l)" -eq 1 ] || die "archive must contain one release directory"
verify_tree "$candidate" # no packaged code is executed before this point
VERSION="$(node -e 'const m=require(process.argv[1]);if(m.name!=="calculator-runtime"||!String(m.version).match(/^[A-Za-z0-9._-]{1,64}$/))process.exit(1);process.stdout.write(m.version)' "$candidate/release-manifest.json")" ||
  die "release manifest has an invalid package identity or version"
[ "$DRY_RUN" = 1 ] && { echo "Calculator Runtime candidate verified (dry run)"; exit 0; }
mkdir -p "$ROOT/releases"; target="$ROOT/releases/calculator-runtime-$VERSION"
if [ -e "$target" ]; then
  verify_tree "$target"
  cmp -s "$candidate/release-manifest.json" "$target/release-manifest.json" ||
    die "installed version $VERSION has different immutable payload bytes"
else
  mv "$candidate" "$target"; chmod -R a-w "$target"
fi
# Candidate checks execute only verified release code.
CALCULATOR_ROOT="$target/public" CALCULATOR_MODE="$MODE" CALCULATOR_PORT="$PORT" CALCULATOR_ONLINE_UPSTREAM="$UPSTREAM" node "$target/runtime/server.mjs" >"$ROOT/candidate.log" 2>&1 &
pid=$!; ready=0; for _ in $(seq 1 30); do
  if curl -fsS --max-time 1 "http://127.0.0.1:$PORT/__gp/health" | grep -q '"status":"ok"' &&
     curl -fsS --max-time 1 "http://127.0.0.1:$PORT/__gp/smoke" | grep -q '"result":5'; then ready=1; break; fi; sleep .2; done
kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true
[ "$ready" = 1 ] || die "candidate health or deterministic smoke check failed; active release preserved"
old=""; [ ! -L "$current" ] || old="$(readlink -f "$current")"
ln -sfn "$target" "$current"
if [ -n "$old" ] && [ "$old" != "$target" ]; then ln -sfn "$old" "$previous"; fi
state=READY; readiness=SERVICE_READY
[ "$SKIP_START" = 0 ] || { state=STAGED; readiness=NOT_READY; }
cat >"$receipt" <<EOF
{"schema":"calculator-runtime-install-receipt-v1","version":"$VERSION","mode":"$MODE","archiveSha256":"$actual","signed":false,"signatureReason":"No publisher signature was supplied; SHA-256 integrity verification only.","candidateChecks":"passed","state":"$state","readiness":"$readiness"}
EOF
if [ "$SKIP_START" = 0 ]; then
  node_path="$(command -v node)"; [ -x "$node_path" ] || die "node runtime is required"
  mkdir -p "$ROOT/bin"
  ln -sfn "$(readlink -f "$node_path")" "$ROOT/bin/node"
  cat >"$unit" <<EOF
[Unit]
Description=Calculator Runtime
[Service]
Type=simple
Environment=CALCULATOR_ROOT=$ROOT/current/public
Environment=CALCULATOR_MODE=$MODE
Environment=CALCULATOR_PORT=$PORT
Environment=CALCULATOR_ONLINE_UPSTREAM=$UPSTREAM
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
  systemctl daemon-reload; systemctl enable --now calculator-runtime.service
fi
echo "Calculator Runtime $VERSION activated"