#!/usr/bin/env bash
# Software qualification only. Never installs on, pairs or commands equipment.
set -euo pipefail
cd "$(dirname "$0")/../../.."
node --test artifacts/api-server/scripts/runtime-import-contract.test.mjs scripts/test-stage-api-production-runtime.mjs
node --test scripts/spiderclaw-pi/isabelle-harness.test.mjs
node --test scripts/offline/api-component/controller.test.mjs scripts/offline/api-component/native.test.mjs scripts/offline/api-component/protocol.test.mjs
pnpm --filter @workspace/api-server exec vitest run src/lib/isabelleHarnessDownload.test.ts
pnpm --filter @workspace/guardian-qs exec vitest run \
  src/lib/command-menu-access.test.ts \
  src/lib/hubUrl.local.test.ts \
  src/components/layout/Sidebar.local-admin.test.tsx \
  src/pages/__tests__/dashboard.local-admin.test.tsx \
  src/components/LocalHubAdministration.test.tsx \
  src/components/InstallationStart.test.tsx \
  src/components/__tests__/FullHubInstallFlow.test.tsx
pnpm --filter @workspace/guardian-qs exec vitest run \
  src/lib/local-operator.test.tsx \
  src/lib/__tests__/localHubSession.test.tsx \
  src/components/__tests__/LocalHubAccountPanel.test.tsx \
  src/components/__tests__/LocalAccountRecovery.test.tsx \
  src/components/layout/GlobalNav.test.tsx \
  src/components/__tests__/GlobalNav.adminScroll.test.tsx
pnpm --filter @workspace/kojie-talent-scout exec vitest run \
  src/lib/session-exchange.test.ts \
  src/components/layout/AppLayout.test.tsx
pnpm --filter @guardian-posse/nucleus-sdk run build
pnpm --filter @workspace/guardian-qs exec vitest run \
  src/lib/apiSessionExchange.test.ts \
  src/lib/apiHostedIdentity.test.ts \
  src/lib/authContext.online.test.tsx \
  src/lib/__tests__/authContext.account-settings.test.tsx \
  src/components/NucleusCodecPanel.test.tsx \
  src/components/NetworkNucleusEvidencePanel.test.tsx \
  src/components/GovernorApprovalAttention.test.tsx \
  src/components/ScopedActionDialog.test.tsx \
  src/components/__tests__/GlobalNav \
  src/components/layout/GlobalNav.test.tsx \
  src/components/layout/branding.test.ts \
  src/pages/__tests__/hub.smoke.test.tsx
pnpm --filter @workspace/api-server exec vitest run \
  src/middleware/adminDashboardAccess.test.ts src/routes/auth.clerk-exchange.test.ts \
  src/routes/mac-owner-auth.test.ts src/routes/platform-hub-evidence.test.ts \
  src/hosted/governor-app.test.ts
pnpm --filter @guardian-posse/nucleus-sdk run test
pnpm run test:mac-nucleus-build
node --test scripts/offline/test-full-hub-links.mjs
node --test scripts/offline/test-full-hub-install-entrypoints.mjs
node --test scripts/offline/test-live-branch-install-guide.mjs
bash scripts/offline/test-native-capability-source.sh
node --test scripts/offline/test-hub-platform-sources.mjs
node --test scripts/pi-telemetry/test-pi-network-governance.mjs \
  scripts/pi-telemetry/test-pi-fleet-local-evidence.mjs \
  scripts/pi-telemetry/test-pi-local-evidence-refresh.mjs \
  scripts/pi-telemetry/test-pi-evidence-port-isolation.mjs \
  scripts/pi-telemetry/test-pi-network-retention.mjs \
  scripts/pi-telemetry/test-pi-fleet-agent-persistence.mjs \
  scripts/pi-telemetry/test-pi-install-production.mjs
pnpm --filter @workspace/api-server exec vitest run src/lib/apiBuildInputDigest.test.ts
node --test scripts/offline/test-mac-nucleus-publisher-readonly.cjs
pnpm --filter @workspace/guardian-qs exec vitest run \
  src/lib/local-operator.test.tsx
# A fresh disposable database is mandatory, and workers run sequentially:
# imported feature-table bootstraps otherwise race PostgreSQL type creation.
bash artifacts/api-server/scripts/test-with-ephemeral-db.sh \
  src/services/aurVerification.live.test.ts \
  src/services/aurSnapshotExport.live.test.ts \
  src/app.offline-nucleus-auth.smoke.test.ts \
  src/middleware/offlineGovernanceReadAuth.test.ts \
  src/lib/offlineIdentityMode.test.ts \
  src/lib/localOperatorAccess.test.ts \
  src/lib/nativeNucleusDestination.test.ts \
  src/lib/dependencyPatches.test.ts \
  src/middlewares/clerkProxyMiddleware.test.ts \
  src/routes/nucleus-proxy.auth.integration.test.ts \
  src/routes/nucleus-proxy.native-egress.test.ts \
  src/routes/nucleus-proxy.operator-capture.test.ts \
  src/routes/guardian-governor.postgres.integration.test.ts \
  src/routes/guardian-governor.smoke.test.ts \
  src/routes/network-nucleus.test.ts \
  src/services/networkNucleusEvidence.test.ts \
  src/lib/nucleus-governed-probe.test.ts \
  src/services/nucleusFailureReports.test.ts
# Telemetry setup and CRM failure isolation are also mandatory source gates.
# Run in their own disposable database so source verification cannot mutate
# an operator's retained records.
bash artifacts/api-server/scripts/test-with-ephemeral-db.sh \
  src/lib/piTelemetrySchema.test.ts \
  src/routes/crm-clients.schema-isolation.test.ts \
  src/routes/pi-telemetry.receipt-proof.test.ts \
  src/routes/pi-telemetry.receipt-reconciliation.test.ts
# The local Governor suite requires its separate Unix-socket database guard.
# Do not count its default skip in the shared disposable cluster as coverage.
(cd artifacts/api-server && bash scripts/test-local-governor-postgres.sh)
