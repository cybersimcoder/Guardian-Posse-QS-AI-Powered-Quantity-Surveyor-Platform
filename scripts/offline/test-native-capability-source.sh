#!/usr/bin/env bash
# Linux source qualification only. Never installs a service or runs a scan.
set -euo pipefail
cd "$(dirname "$0")/../.."

if [[ "$(uname -s)" != Linux ]]; then
  printf '%s\n' 'Run this source-only gate on the approved Linux review runner, not target equipment.' >&2
  exit 2
fi

printf '%s\n' \
  'SOURCE QUALIFICATION ONLY: Linux/fixture evidence, not physical Mac/Pi acceptance.' \
  'No service activation, publisher signing, enrollment or network scan is authorized.'

python3 scripts/offline/test-operator-manual.py
node --test scripts/offline/test-nucleus-mirror-env.cjs
node --test scripts/offline/test-operator-setup.mjs
python3 scripts/offline/test-operator-packaging.py
python3 scripts/offline/test-gp-rtos-refreshed-source-transfer.py
python3 scripts/offline/test-gp-rtos-tool-usability.py
python3 scripts/offline/test-gp-rtos-approved-build-handoff.py
python3 scripts/offline/test-gp-rtos-failed-build-evidence.py
python3 scripts/offline/test-gp-rtos-mac-fresh-build.py
python3 scripts/offline/test-gp-rtos-build-self-test.py
python3 scripts/offline/test-gp-rtos-build-diagnostics.py
python3 scripts/offline/test-gp-rtos-build-integration.py
python3 scripts/offline/test-package-gp-rtos-mac-candidate.py
python3 scripts/offline/test-sign-gp-rtos-mac-candidate.py
bash scripts/offline/test-gp-rtos-mac-service.sh
node --test \
  scripts/offline/test-check-gp-rtos-mac-native.mjs \
  scripts/offline/test-gp-rtos-mac-hub-bridge.mjs \
  scripts/offline/test-gp-rtos-bridge-handoff.mjs \
  scripts/pi-telemetry/test-pi-command-approval-guard.mjs \
  scripts/pi-telemetry/test-orchestrator-approval-effects.mjs

# The campaign lifecycle tests must never use an operator's retained database.
bash artifacts/api-server/scripts/test-with-ephemeral-db.sh \
  src/services/pentestCampaignGovernance.test.ts \
  src/services/pentestCampaignGovernance.validation.test.ts \
  src/routes/pentest-pi.retest-expiry.test.ts

printf '%s\n' \
  'SOURCE QUALIFICATION PASSED.' \
  'Native Mac release/service acceptance and authorized Pi 2 execution/stop remain NOT VERIFIED.'
