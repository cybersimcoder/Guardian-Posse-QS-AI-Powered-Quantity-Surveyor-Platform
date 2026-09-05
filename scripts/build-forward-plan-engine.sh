#!/usr/bin/env bash
# Deterministically assemble the standalone Forward Plan Engine Linux release.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"; OUT="$ROOT/releases/sovereign-components"
VERSION="${1:-1.0.0}"; [[ "$VERSION" =~ ^[A-Za-z0-9._-]{1,64}$ ]] || { echo "unsafe version" >&2; exit 1; }
NAME="forward-plan-engine-$VERSION-linux"; STAGE="$(mktemp -d)"; trap 'rm -rf "$STAGE"' EXIT
[ -f "$ROOT/artifacts/forward-plan-engine/dist/public/index.html" ] || { echo "missing FPE build; run pnpm --dir artifacts/forward-plan-engine build" >&2; exit 1; }
mkdir -p "$STAGE/$NAME/runtime" "$STAGE/$NAME/public" "$OUT"
cp "$ROOT/scripts/forward-plan-engine/server.mjs" "$STAGE/$NAME/runtime/server.mjs"
cp -a "$ROOT/artifacts/forward-plan-engine/dist/public/." "$STAGE/$NAME/public/"
# Normalize modes before recording the exact mode manifest.  This avoids build
# host umask/source-mode drift while retaining the executable runtime entrypoint.
find "$STAGE/$NAME" -type d -exec chmod 755 {} +
find "$STAGE/$NAME" -type f -exec chmod 644 {} +
chmod 755 "$STAGE/$NAME/runtime/server.mjs"
node - "$STAGE/$NAME" "$VERSION" "$ROOT/artifacts/kojie-tools/public/kojie-tools-calculator-inventory.json" <<'NODE'
const fs=require("fs"),path=require("path"),crypto=require("crypto");const [root,version,inventoryFile]=process.argv.slice(2),files=[];
function walk(d){for(const e of fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){const p=path.join(d,e.name);if(e.isDirectory())walk(p);else if(e.isFile())files.push(p)}} walk(root);
const entries=files.map(p=>({path:path.relative(root,p).split(path.sep).join("/"),sha256:crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex"),size:fs.statSync(p).size,mode:(fs.statSync(p).mode&0o777).toString(8)}));
const items=JSON.parse(fs.readFileSync(inventoryFile)).items.filter(x=>x.categoryKey==="project-controls").map(({id,route,label})=>({id,route,label}));if(items.length!==18)throw Error("expected 18 project-controls inventory items");
fs.writeFileSync(path.join(root,"release-manifest.json"),JSON.stringify({schema:"forward-plan-engine-release-manifest-v1",name:"forward-plan-engine",version,files:entries,calculatorRuntimeContract:{component:"calculator-runtime",projectControls:{count:18,items}}},null,2)+"\n");
const sbom={spdxVersion:"SPDX-2.3",SPDXID:"SPDXRef-DOCUMENT",name:`forward-plan-engine-${version}`,dataLicense:"CC0-1.0",documentNamespace:`https://guardianposse.com/spdx/forward-plan-engine-${version}`,creationInfo:{created:"1970-01-01T00:00:00Z",creators:["Organization: Guardian Posse","Tool: build-forward-plan-engine.sh"]},packages:[{SPDXID:"SPDXRef-Package",name:"forward-plan-engine",versionInfo:version,downloadLocation:"NOASSERTION",filesAnalyzed:true,licenseConcluded:"NOASSERTION",licenseDeclared:"NOASSERTION",copyrightText:"NOASSERTION"}],files:entries.map((x,i)=>({SPDXID:`SPDXRef-File-${i}`,fileName:x.path,checksums:[{algorithm:"SHA256",checksumValue:x.sha256}],licenseConcluded:"NOASSERTION",copyrightText:"NOASSERTION"})),relationships:entries.map((_,i)=>({spdxElementId:"SPDXRef-Package",relationshipType:"CONTAINS",relatedSpdxElement:`SPDXRef-File-${i}`}))};fs.writeFileSync(path.join(root,"sbom.spdx.json"),JSON.stringify(sbom,null,2)+"\n");
NODE
tar --sort=name --mtime='@0' --owner=0 --group=0 --numeric-owner -C "$STAGE" -czf "$OUT/$NAME.tar.gz" "$NAME"
(cd "$OUT" && sha256sum "$NAME.tar.gz" >"$NAME.tar.gz.sha256")
echo "built $OUT/$NAME.tar.gz"