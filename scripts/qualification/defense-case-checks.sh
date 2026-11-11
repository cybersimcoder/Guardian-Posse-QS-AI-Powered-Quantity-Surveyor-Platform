#!/usr/bin/env bash
# Regression checks only. No production POST, device command, or deployment.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."
node scripts/qualification/defense-case-manifest.mjs --check
node --test scripts/qualification/defense-case-manifest.test.mjs
bash artifacts/api-server/scripts/test-with-ephemeral-db.sh \
  src/services/aiEscapeSimulation.policy-denial.test.ts \
  src/services/aiEscapeSimulation.isolation.test.ts \
  src/routes/ai-escape-pentest.auth.integration.test.ts \
  src/routes/ai-escape-pentest.persistence.test.ts
pnpm --filter @workspace/guardianposse-grid exec vitest run \
  src/pages/DefenseCase.test.tsx src/pages/DefenseRecordedChecks.test.tsx \
  src/pages/DefenseTestProcedure.test.tsx src/pages/defenseRecordedApi.test.ts \
  src/lib/api.test.ts
pnpm --filter @workspace/guardianposse-grid exec tsc --noEmit
