#!/usr/bin/env bash
# Build a credential-free sign-in candidate. This does not install anything.
set -euo pipefail
root=$(git rev-parse --show-toplevel)
cd "$root"
export LC_ALL=C
out="$root/generated-artifacts/white-label-staging"
mkdir -p "$out"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
stage="$work/auth-shadow"
mkdir "$stage"

env -i PATH="$PATH" HOME="$HOME" NODE_ENV=production GP_WL_PILOT_BUILD=1 \
  BASE_PATH=/ PORT=18447 pnpm --filter @workspace/sovereign-wl-composer run build
cp -R artifacts/sovereign-wl-composer/dist/pilot "$stage/public"
pnpm --filter @workspace/api-server exec esbuild src/white-label-pilot/start.ts \
  --bundle --platform=node --target=node22 --format=cjs --external:pg-native \
  --outfile="$stage/server.cjs"
grep -Fq '<meta name="gp-pilot-clerk-publishable-key" content="">' "$stage/public/workspace.html"
test ! -e "$stage/public/index.html"
cp scripts/cloud/white-label-staging/white-label-auth-shadow.service "$stage/"
printf '127.0.0.1 localhost api.clerk.com\n' > "$stage/clerk-hosts"
(
  cd "$stage"
  find . -type f -print0 | sort -z | xargs -0 sha256sum > "$work/MANIFEST"
  cp "$work/MANIFEST" MANIFEST.sha256
)
tar --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner -C "$work" \
  -czf "$out/staging-auth-shadow.tar.gz" auth-shadow
(cd "$out"; sha256sum staging-auth-shadow.tar.gz > staging-auth-shadow.tar.gz.sha256)
cat "$out/staging-auth-shadow.tar.gz.sha256"
