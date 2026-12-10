#!/usr/bin/env bash
# Builds a separate non-CUI candidate. Does not deploy, replace or provision.
set -euo pipefail
umask 077
root=$(git rev-parse --show-toplevel)
cd "$root"
out="$root/generated-artifacts/white-label-documents"
mkdir -p "$out"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
stage="$work/document-product"
mkdir -p "$stage"/{bin,share}
env -i PATH="$PATH" HOME="$HOME" NODE_ENV=production GP_WL_DOCUMENTS_BUILD=1 \
  BASE_PATH=/ PORT=18449 pnpm --filter @workspace/sovereign-wl-composer run build
cp -R artifacts/sovereign-wl-composer/dist/documents "$stage/public"
bundle() {
  pnpm --filter @workspace/api-server exec esbuild \
    "src/white-label-pilot/documents/$1.ts" --bundle --platform=node --target=node22 --format=esm \
    '--banner:js=import {createRequire as _createRequire} from "node:module"; const require=_createRequire(import.meta.url);' \
    --external:pg-native "--metafile=$stage/share/$1-inputs.json" "--outfile=$stage/$2"
}
bundle start bin/server.mjs
bundle prepare share/prepare.mjs
bundle maintenance share/maintenance.mjs
cp artifacts/api-server/src/white-label-pilot/documents/schema.sql "$stage/share/"
cp artifacts/api-server/src/white-label-pilot/documents/upgrade-exchange.sql "$stage/share/"
cp scripts/cloud/white-label-staging/document-product.service "$stage/share/"
cp deploy/google-cloud/WHITE-LABEL-DOCUMENTS.md "$stage/share/OPERATIONS.md"
cp deploy/google-cloud/WHITE-LABEL-DOCUMENTS-GAPS.md "$stage/share/READINESS-GAPS.md"
test ! -e "$stage/public/index.html"
test ! -e "$stage/public/workspace.html"
grep -Fq '<meta name="gp-documents-clerk-publishable-key" content="">' "$stage/public/documents.html"
node scripts/cloud/white-label-staging/check-document-package.mjs "$stage"
git rev-parse HEAD > "$stage/share/SOURCE-COMMIT"
# Source commit alone does not represent uncommitted changes. Retain the exact
# selected input hashes as well, without copying unrelated source into release.
node --input-type=module - "$stage" "$root" <<'NODE'
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
const [stage, root]=process.argv.slice(2), files=new Set();
for(const name of ['start','prepare','maintenance']){
  const meta=JSON.parse(fs.readFileSync(`${stage}/share/${name}-inputs.json`));
  for(const input of Object.keys(meta.inputs)){
    const f=path.resolve(root,'artifacts/api-server',input);
    if(fs.existsSync(f))files.add(f);
  }
  fs.writeFileSync(`${stage}/share/${name}-inputs.json`, JSON.stringify(meta).split(stage).join('$RELEASE'));
}
const lines=[...files].sort().map(f=>`${crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')}  ${path.relative(root,f)}`);
fs.writeFileSync(`${stage}/share/BACKEND-INPUTS.sha256`,lines.join('\n')+'\n');
NODE
(
  cd "$stage"
  find . -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum > "$work/MANIFEST.sha256"
  cp "$work/MANIFEST.sha256" MANIFEST.sha256
)
digest=$(sha256sum "$stage/MANIFEST.sha256" | cut -c1-16)
candidate="$out/document-product-$digest.tar.gz"
tar --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner -C "$work" -czf "$work/candidate.tar.gz" document-product
if [[ -e "$candidate" ]]; then
  cmp "$candidate" "$work/candidate.tar.gz"
else
  mv "$work/candidate.tar.gz" "$candidate"
fi
(cd "$out"; sha256sum "$(basename "$candidate")" > "$(basename "$candidate").sha256")
printf 'Candidate built, not installed or signed: %s\n' "$candidate"
