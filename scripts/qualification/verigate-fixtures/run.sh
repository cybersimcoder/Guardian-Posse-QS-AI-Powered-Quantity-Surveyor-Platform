#!/bin/sh
# Start ONE fixture process. It may not launch children, workers or services.
set -eu
HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
ROOT=$(CDPATH= cd -- "$HERE/../../.." && pwd -P)
# Clear startup variables before Node reads them, not merely after preloads.
exec env -i PATH="$PATH" node --disable-warning=ExperimentalWarning --permission \
  --allow-fs-read="$HERE" \
  --allow-fs-read="$ROOT/package.json" \
  --allow-fs-read="$ROOT/lib/nucleus-sdk/package.json" \
  --allow-fs-read="$ROOT/lib/nucleus-sdk/src/codec.ts" \
  --allow-fs-read="$ROOT/lib/nucleus-sdk/src/fastCodec.ts" \
  --allow-fs-read="$ROOT/lib/nucleus-sdk/src/codebookBuilder.ts" \
  --import="$HERE/guard.mjs" "$HERE/cli.mjs" "$@"
