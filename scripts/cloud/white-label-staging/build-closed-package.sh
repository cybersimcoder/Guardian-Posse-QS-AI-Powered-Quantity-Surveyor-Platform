#!/usr/bin/env bash
# Produce the narrow staged application. Debian packages are a separate input.
set -euo pipefail
root=$(git rev-parse --show-toplevel)
cd "$root"
export LC_ALL=C
version=22.23.5
out="$root/generated-artifacts/white-label-staging"
mkdir -p "$out"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
stage="$work/pilot"
mkdir -p "$stage"/{bin,public,share}

node_archive="node-v${version}-linux-x64.tar.xz"
base="https://nodejs.org/dist/v${version}"
curl -fsS --proto '=https' --max-time 120 "$base/SHASUMS256.txt" -o "$work/SHASUMS256.txt"
curl -fsS --proto '=https' --max-time 120 "$base/$node_archive" -o "$work/$node_archive"
(cd "$work"; awk -v name="$node_archive" '$2 == name { print; found++ } END { if (found != 1) exit 1 }' SHASUMS256.txt | sha256sum -c -)
tar -xJf "$work/$node_archive" -C "$work" "node-v${version}-linux-x64/bin/node"
install -m 0755 "$work/node-v${version}-linux-x64/bin/node" "$stage/bin/node"
test "$("$stage/bin/node" --version)" = "v${version}"

env -i PATH="$PATH" HOME="$HOME" NODE_ENV=production GP_WL_PILOT_BUILD=1 \
  GP_WL_PILOT_CLOSED_BUILD=1 BASE_PATH=/ PORT=18444 \
  pnpm --filter @workspace/sovereign-wl-composer run build
cp -R artifacts/sovereign-wl-composer/dist/pilot/. "$stage/public/"
pnpm --filter @workspace/api-server exec esbuild src/white-label-pilot/start.ts \
  --bundle --platform=node --target=node22 --format=cjs --external:pg-native \
  --outfile="$stage/bin/server.cjs"
cp artifacts/api-server/src/white-label-pilot/schema.sql "$stage/share/"
cp scripts/cloud/white-label-staging/white-label-closed.service "$stage/share/"
cp scripts/cloud/white-label-staging/{install-closed,prepare-debian-postgres,install-debian-postgres}.sh "$stage/share/"
(
  cd "$stage"
  find . -type f -print0 | sort -z | xargs -0 sha256sum > "$work/MANIFEST"
  cp "$work/MANIFEST" ./MANIFEST.sha256
)
tar --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner -C "$work" -czf "$out/closed-pilot-linux-amd64.tar.gz" pilot
(cd "$out"; sha256sum closed-pilot-linux-amd64.tar.gz > closed-pilot-linux-amd64.tar.gz.sha256)
cat "$out/closed-pilot-linux-amd64.tar.gz.sha256"
