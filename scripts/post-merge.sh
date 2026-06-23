#!/bin/bash
set -e
pnpm install --frozen-lockfile
pnpm --filter db push-force
pnpm --filter @workspace/api-server run gen:verifier-assets
pnpm --filter @workspace/api-server run gen:verifier-signature
pnpm --filter @workspace/atombeam-grid run gen:oscal
pnpm --filter @workspace/atombeam-grid run gen:whitepaper-pdf
