#!/usr/bin/env bash
# Software qualification only: synthetic fixtures, temporary SDK state and a
# disposable PostgreSQL database. No live relay, target installation, customer
# corpus, authority private key, activation or production promotion is used.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."
pnpm --filter @guardian-posse/nucleus-sdk test
bash artifacts/api-server/scripts/test-with-ephemeral-db.sh \
  src/services/pcm4CodebookRegistry.test.ts \
  src/services/pcm4CodebookAcceptance.test.ts \
  src/services/pcm4CodebookAuthority.integration.test.ts \
  src/services/catalogRuntimeReadiness.test.ts \
  src/services/verigateCore.smoke.test.ts \
  src/services/verigateCore.crta.test.ts \
  src/lib/guardianPosseRelay.bootstrap.test.ts \
  src/lib/guardianPosseRelay.test.ts \
  src/routes/verigate.integration.test.ts
pnpm --filter @workspace/guardian-qs exec vitest run \
  src/pages/__tests__/Products.smoke.test.tsx \
  src/pages/__tests__/Products.links.test.ts \
  src/pages/__tests__/Products.readiness.test.tsx \
  src/components/__tests__/LiveRuntimeEvidence.test.tsx
printf '%s\n' 'SOFTWARE_QUALIFICATION_PASS — not a signed release, native-target acceptance or live relay receipt.'
