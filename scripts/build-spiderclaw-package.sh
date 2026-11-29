#!/usr/bin/env bash
# Deterministically assemble the standalone Linux SpiderClaw native-service package.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="$ROOT/releases/sovereign-components"
STAGE="$(mktemp -d)"; trap 'chmod -R u+w "$STAGE" 2>/dev/null || true; rm -rf "$STAGE"' EXIT
VERSION="${1:-1.0.0}"
[[ "$VERSION" =~ ^[A-Za-z0-9._-]{1,64}$ ]] || { echo "unsafe version" >&2; exit 1; }
NAME="spiderclaw-$VERSION-linux"
DEST="$STAGE/$NAME"
mkdir -p "$DEST/dist" "$DEST/runtime/service/lib" "$DEST/runtime/service/adapters" "$OUT"
pnpm --filter @workspace/api-server exec esbuild "$ROOT/scripts/spiderclaw-runtime/server.ts" \
  --bundle --platform=node --format=cjs --target=node20 --outfile="$DEST/dist/server.cjs"
cp "$ROOT/scripts/spiderclaw-pi/run-api.sh" "$DEST/runtime/run-api.sh"
cp "$ROOT/scripts/spiderclaw-service/servicectl.sh" "$DEST/runtime/service/servicectl.sh"
cp "$ROOT/scripts/spiderclaw-service/lib/contract.sh" "$DEST/runtime/service/lib/contract.sh"
cp "$ROOT/scripts/spiderclaw-service/adapters/systemd.sh" "$DEST/runtime/service/adapters/systemd.sh"
chmod 755 "$DEST/runtime/run-api.sh" "$DEST/runtime/service/servicectl.sh"
# Seal payload permissions before recording them. Installation applies the same
# no-write posture, so post-activation mode verification remains exact.
chmod -R a-w "$DEST/dist" "$DEST/runtime"
node - "$DEST" "$VERSION" <<'NODE'
const fs=require("fs"),path=require("path"),crypto=require("crypto");
const [root,version]=process.argv.slice(2), files=[];
function walk(d){for(const e of fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){const p=path.join(d,e.name);if(e.isDirectory())walk(p);else if(e.isFile())files.push(p)}}
walk(root);
const entries=files.map(p=>({path:path.relative(root,p).split(path.sep).join("/"),sha256:crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex"),size:fs.statSync(p).size,mode:(fs.statSync(p).mode&0o777).toString(8)}));
fs.writeFileSync(path.join(root,"release-manifest.json"),JSON.stringify({schema:"spiderclaw-release-manifest-v1",name:"spiderclaw",version,platform:"linux",architectures:["x86_64","aarch64"],files:entries},null,2)+"\n");
const sbom={spdxVersion:"SPDX-2.3",SPDXID:"SPDXRef-DOCUMENT",name:`spiderclaw-${version}`,dataLicense:"CC0-1.0",documentNamespace:`https://guardianposse.com/spdx/spiderclaw-${version}`,creationInfo:{created:"1970-01-01T00:00:00Z",creators:["Organization: Guardian Posse","Tool: build-spiderclaw-package.sh"]},packages:[{SPDXID:"SPDXRef-Package",name:"spiderclaw",versionInfo:version,downloadLocation:"NOASSERTION",filesAnalyzed:true,licenseConcluded:"NOASSERTION",licenseDeclared:"NOASSERTION",copyrightText:"NOASSERTION"}],files:entries.map((x,i)=>({SPDXID:`SPDXRef-File-${i}`,fileName:x.path,checksums:[{algorithm:"SHA256",checksumValue:x.sha256}],licenseConcluded:"NOASSERTION",copyrightText:"NOASSERTION"})),relationships:entries.map((_,i)=>({spdxElementId:"SPDXRef-Package",relationshipType:"CONTAINS",relatedSpdxElement:`SPDXRef-File-${i}`}))};
fs.writeFileSync(path.join(root,"sbom.spdx.json"),JSON.stringify(sbom,null,2)+"\n");
NODE
python3 "$ROOT/scripts/release-content-gate.py" "$DEST"
tar --sort=name --mtime='@0' --owner=0 --group=0 --numeric-owner -C "$STAGE" -czf "$OUT/$NAME.tar.gz" "$NAME"
python3 "$ROOT/scripts/release-content-gate.py" "$OUT/$NAME.tar.gz"
(cd "$OUT" && sha256sum "$NAME.tar.gz" >"$NAME.tar.gz.sha256")
echo "built $OUT/$NAME.tar.gz"