#!/usr/bin/env bash
# Install only a locally supplied, hash-verified standalone SpiderClaw release.
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
if [ -f "$SCRIPT_DIR/spiderclaw-1.0.0-linux.tar.gz" ]; then
  ARCHIVE="$SCRIPT_DIR/spiderclaw-1.0.0-linux.tar.gz"
else
  ARCHIVE="$REPO_ROOT/releases/sovereign-components/spiderclaw-1.0.0-linux.tar.gz"
fi
SHA_FILE=""; ROOT="${SPIDERCLAW_PACKAGE_ROOT:-/opt/spiderclaw-package}"
PORT=8080 MODEL="${AI_LOCAL_MODEL:-llama3.2:3b}" ENV_FILE="" SKIP_START=0 DRY_RUN=0 VERIFY=0 ROLLBACK=0 UNINSTALL=0
usage(){ cat <<EOF
Usage: $0 [--archive FILE] [--sha256-file FILE] [--root DIR] [--port PORT]
          [--model MODEL] [--env-file FILE] [--skip-start] [--verify-media|--dry-run]
          [--verify-install|--rollback|--uninstall]

The optional env file is installed mode 0600 and may reference local PostgreSQL
and other operator-managed settings. Do not pass secret values on the command line.
EOF
}
die(){ echo "ERROR: $*" >&2; exit 1; }
while (($#)); do case "$1" in
  --archive) ARCHIVE="${2:?}"; shift 2;; --sha256-file) SHA_FILE="${2:?}"; shift 2;;
  --root) ROOT="${2:?}"; shift 2;; --port) PORT="${2:?}"; shift 2;;
  --model) MODEL="${2:?}"; shift 2;; --env-file) ENV_FILE="${2:?}"; shift 2;;
  --skip-start) SKIP_START=1; shift;; --verify-media|--dry-run) DRY_RUN=1; shift;;
  --verify-install) VERIFY=1; shift;; --rollback) ROLLBACK=1; shift;; --uninstall) UNINSTALL=1; shift;;
  -h|--help) usage; exit 0;; *) die "unknown option: $1";; esac; done
[ "$((VERIFY + ROLLBACK + UNINSTALL))" -le 1 ] || die "choose one verification or lifecycle action"
[ "$DRY_RUN" = 0 ] || [ "$((VERIFY + ROLLBACK + UNINSTALL))" = 0 ] ||
  die "--verify-media cannot be combined with installation or lifecycle checks"
[ -n "$SHA_FILE" ] || SHA_FILE="$ARCHIVE.sha256"
[ "$(uname -s)" = Linux ] || die "standalone SpiderClaw package supports Linux only"
case "$(uname -m)" in x86_64|aarch64) ;; *) die "SpiderClaw supports x86_64 or aarch64 only";; esac
[[ "$PORT" =~ ^[1-9][0-9]{0,4}$ ]] && [ "$PORT" -le 65535 ] || die "--port must be valid"
[[ "$ROOT" =~ ^/[A-Za-z0-9._/-]+$ ]] || die "--root must be an absolute systemd-safe path"
[[ "$MODEL" =~ ^[A-Za-z0-9._:/-]{1,128}$ ]] || die "--model contains unsafe characters"
[ -z "$ENV_FILE" ] || { [ -f "$ENV_FILE" ] && [ ! -L "$ENV_FILE" ] || die "--env-file must be a regular non-symlink file"; }
current="$ROOT/current"; previous="$ROOT/previous"; receipts="$ROOT/receipts"
run(){ if [ "$DRY_RUN" = 1 ]; then printf 'DRY-RUN:'; printf ' %q' "$@"; echo; else "$@"; fi; }
verify_tree(){
  local release="$1"; [ -d "$release" ] || die "release missing: $release"
  node - "$release" <<'NODE'
const fs=require("fs"),path=require("path"),crypto=require("crypto"),root=process.argv[2];
const m=JSON.parse(fs.readFileSync(path.join(root,"release-manifest.json")));if(m.schema!=="spiderclaw-release-manifest-v1"||m.name!=="spiderclaw")throw Error("invalid release manifest");
const wanted=new Map(m.files.map(x=>[x.path,x])),actual=[];
function walk(d){for(const e of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,e.name);if(e.isDirectory())walk(p);else if(e.isFile())actual.push(path.relative(root,p).split(path.sep).join("/"));else throw Error("non-regular release entry");}}
walk(root);const permitted=new Set([...wanted.keys(),"release-manifest.json","sbom.spdx.json"]);
if(actual.length!==permitted.size||actual.some(x=>!permitted.has(x)))throw Error("release file set differs from manifest");
for(const [name,x] of wanted){const p=path.resolve(root,name);if(!p.startsWith(root+path.sep)||!fs.existsSync(p))throw Error("unsafe or missing path");const b=fs.readFileSync(p);if(crypto.createHash("sha256").update(b).digest("hex")!==x.sha256||b.length!==x.size||(fs.statSync(p).mode&0o777).toString(8)!==x.mode)throw Error("release mismatch: "+name);}
const s=JSON.parse(fs.readFileSync(path.join(root,"sbom.spdx.json")));if(s.spdxVersion!=="SPDX-2.3")throw Error("SPDX 2.3 SBOM missing");
const names=new Set((s.files||[]).map(x=>x.fileName));if(names.size!==wanted.size||[...wanted.keys()].some(x=>!names.has(x)))throw Error("SBOM differs from manifest");
NODE
}
active_release(){ [ -L "$current" ] || die "no active release"; local p; p="$(readlink -f "$current")"; [[ "$p" == "$ROOT/releases/"* ]] || die "active release escapes root"; printf '%s' "$p"; }
service(){
  local release="$1" action="$2"
  SPIDERCLAW_INSTALL_DIR="$current" SPIDERCLAW_EXECUTABLE="$current/runtime/run-api.sh" \
  SPIDERCLAW_PORT="$PORT" AI_LOCAL_MODEL="$MODEL" "$release/runtime/service/servicectl.sh" "$action"
}
if [ "$VERIFY" = 1 ]; then
  verify_tree "$(active_release)"
  echo "SpiderClaw installation verified: installed files only; service and governance readiness not tested."
  exit 0
fi
if [ "$UNINSTALL" = 1 ]; then
  if [ "$DRY_RUN" = 0 ] && [ -L "$current" ]; then service "$(active_release)" uninstall || true; rm -f "$current"; fi
  echo "SpiderClaw deactivated; immutable releases retained"; exit 0
fi
if [ "$ROLLBACK" = 1 ]; then
  [ -L "$previous" ] || die "no previous release available"; old="$(active_release)"; prior="$(readlink -f "$previous")"
  [[ "$prior" == "$ROOT/releases/"* ]] && [ "$old" != "$prior" ] || die "invalid previous release"
  verify_tree "$prior"; run ln -sfn "$prior" "$current"; run ln -sfn "$old" "$previous"
  [ "$SKIP_START" = 1 ] || service "$prior" restart
  echo "SpiderClaw rolled back"; exit 0
fi
[ -f "$ARCHIVE" ] && [ -f "$SHA_FILE" ] || die "local archive and SHA-256 sidecar are required"
for tool in node tar sha256sum; do command -v "$tool" >/dev/null || die "required tool is missing: $tool"; done
expected="$(awk '{print $1}' "$SHA_FILE")"; [[ "$expected" =~ ^[a-fA-F0-9]{64}$ ]] || die "invalid SHA-256 sidecar"
tmp="$(mktemp -d)"; trap 'chmod -R u+w "$tmp" 2>/dev/null || true; rm -rf "$tmp"' EXIT
cp -- "$ARCHIVE" "$tmp/media.tar.gz"
actual="$(sha256sum "$tmp/media.tar.gz"|awk '{print $1}')"; [ "$actual" = "${expected,,}" ] || die "archive SHA-256 mismatch"
tar -tzf "$tmp/media.tar.gz" | awk 'BEGIN{ok=1}$0~/^\//||$0~/(^|\/)\.\.(\/|$)/{ok=0}END{exit ok?0:1}' || die "unsafe archive path"
LC_ALL=C tar -tvzf "$tmp/media.tar.gz" | awk 'substr($0,1,1)!="d" && substr($0,1,1)!="-" {bad=1} END{exit bad?1:0}' ||
  die "archive contains links or special files"
mkdir "$tmp/unpacked"
tar -xzf "$tmp/media.tar.gz" -C "$tmp/unpacked" --no-same-owner --no-same-permissions
candidate="$(find "$tmp/unpacked" -mindepth 1 -maxdepth 1 -type d)"
[ -n "$candidate" ] && [ "$(find "$tmp/unpacked" -mindepth 1 -maxdepth 1 | wc -l)" -eq 1 ] || die "archive must contain one release"
verify_tree "$candidate"
VERSION="$(node -e 'const m=require(process.argv[1]);if(!String(m.version).match(/^[A-Za-z0-9._-]{1,64}$/))process.exit(1);process.stdout.write(m.version)' "$candidate/release-manifest.json")" || die "invalid release version"
# Static candidate checks execute parsers only; live readiness is earned later.
for script in run-api.sh service/servicectl.sh service/lib/contract.sh service/adapters/systemd.sh; do
  bash -n "$candidate/runtime/$script"
done
node --check "$candidate/dist/server.cjs" >/dev/null
[ "$DRY_RUN" = 1 ] && { echo "SpiderClaw media verified: version=$VERSION sha256=$actual; no install or service start; NOT_READY"; exit 0; }
mkdir -p "$ROOT/releases" "$receipts"; target="$ROOT/releases/spiderclaw-$VERSION"
if [ -e "$target" ]; then
  verify_tree "$target"; cmp -s "$candidate/release-manifest.json" "$target/release-manifest.json" || die "installed version has different immutable bytes"
else mv "$candidate" "$target"; chmod -R a-w "$target"; fi
old=""; [ ! -L "$current" ] || old="$(readlink -f "$current")"
ln -sfn "$target" "$current"
[ -z "$old" ] || [ "$old" = "$target" ] || ln -sfn "$old" "$previous"
node_path="$(command -v node)"; [ -x "$node_path" ] || die "node is required"
mkdir -p "$ROOT/bin"; ln -sfn "$(readlink -f "$node_path")" "$ROOT/bin/node"
config=/etc/spiderclaw/service.env
state=STAGED; readiness=NOT_READY
if [ "$SKIP_START" = 0 ]; then
  mkdir -p /etc/spiderclaw
  [ -z "$ENV_FILE" ] || install -m 600 "$ENV_FILE" "$config"
  touch "$config"; chmod 600 "$config"
  { grep -vE '^(PORT|AI_LOCAL_MODEL|SPIDERCLAW_INSTALL_DIR|SPIDERCLAW_NODE)=' "$config" || true
    printf 'PORT=%s\nAI_LOCAL_MODEL=%s\nSPIDERCLAW_INSTALL_DIR=%s\nSPIDERCLAW_NODE=%s\n' "$PORT" "$MODEL" "$current" "$ROOT/bin/node"
  } >"$config.tmp"; chmod 600 "$config.tmp"; mv "$config.tmp" "$config"
  service "$target" install; service "$target" start
  if live="$(service "$target" status 2>/dev/null)" && grep -q '"ready":true' <<<"$live"; then
    state=READY; readiness=SERVICE_READY
  else
    state=INSTALLED; readiness=NOT_READY
  fi
fi
receipt="$receipts/spiderclaw-$VERSION-$actual.json"
printf '{"schema":"spiderclaw-install-receipt-v1","version":"%s","archiveSha256":"%s","port":%s,"model":"%s","signed":false,"state":"%s","readiness":"%s"}\n' \
  "$VERSION" "$actual" "$PORT" "$MODEL" "$state" "$readiness" >"$receipt"
echo "SpiderClaw $VERSION activated; state=$state readiness=$readiness"