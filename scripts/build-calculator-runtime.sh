#!/usr/bin/env bash
# Reproducibly assemble the calculator runtime. Requires GNU tar and Node only.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="$ROOT/releases/sovereign-components"
STAGE="$(mktemp -d)"; trap 'rm -rf "$STAGE"' EXIT
VERSION="${1:-1.0.0}"
[[ "$VERSION" =~ ^[A-Za-z0-9._-]{1,64}$ ]] || { echo "unsafe version" >&2; exit 1; }
NAME="calculator-runtime-$VERSION-linux"
mkdir -p "$STAGE/$NAME/runtime" "$STAGE/$NAME/public" "$OUT"
[ -d "$ROOT/artifacts/kojie-tools/dist/public" ] || { echo "missing built SPA: artifacts/kojie-tools/dist/public" >&2; exit 1; }
cp "$ROOT/scripts/calculator-runtime/server.mjs" "$STAGE/$NAME/runtime/server.mjs"
cp -a "$ROOT/artifacts/kojie-tools/dist/public/." "$STAGE/$NAME/public/"
chmod 755 "$STAGE/$NAME/runtime/server.mjs"
node - "$STAGE/$NAME" "$VERSION" <<'NODE'
const fs=require("fs"),path=require("path"),crypto=require("crypto");
const [root,version]=process.argv.slice(2), files=[];
function walk(d){for(const e of fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){const p=path.join(d,e.name);if(e.isDirectory())walk(p);else if(e.isFile())files.push(p)}}
walk(root);
const entries=files.map(p=>({path:path.relative(root,p).split(path.sep).join("/"),sha256:crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex"),size:fs.statSync(p).size}));
fs.writeFileSync(path.join(root,"release-manifest.json"),JSON.stringify({schema:"calculator-runtime-release-manifest-v1",name:"calculator-runtime",version,files:entries},null,2)+"\n");
const sbom={spdxVersion:"SPDX-2.3",SPDXID:"SPDXRef-DOCUMENT",name:`calculator-runtime-${version}`,dataLicense:"CC0-1.0",documentNamespace:`https://guardianposse.com/spdx/calculator-runtime-${version}`,creationInfo:{created:"1970-01-01T00:00:00Z",creators:["Organization: Guardian Posse","Tool: build-calculator-runtime.sh"]},packages:[{SPDXID:"SPDXRef-Package",name:"calculator-runtime",versionInfo:version,downloadLocation:"NOASSERTION",filesAnalyzed:true,licenseConcluded:"NOASSERTION",licenseDeclared:"NOASSERTION",copyrightText:"NOASSERTION"}],files:entries.map((x,i)=>({SPDXID:`SPDXRef-File-${i}`,fileName:x.path,checksums:[{algorithm:"SHA256",checksumValue:x.sha256}],licenseConcluded:"NOASSERTION",copyrightText:"NOASSERTION"})),relationships:entries.map((_,i)=>({spdxElementId:"SPDXRef-Package",relationshipType:"CONTAINS",relatedSpdxElement:`SPDXRef-File-${i}`}))};
fs.writeFileSync(path.join(root,"sbom.spdx.json"),JSON.stringify(sbom,null,2)+"\n");
NODE
# A fixed mtime and sorted names make identical input trees produce identical media.
tar --sort=name --mtime='@0' --owner=0 --group=0 --numeric-owner -C "$STAGE" -czf "$OUT/$NAME.tar.gz" "$NAME"
(cd "$OUT" && sha256sum "$NAME.tar.gz" >"$NAME.tar.gz.sha256")
echo "built $OUT/$NAME.tar.gz"