#!/usr/bin/env bash
# Local qualification only. No Mac, existing database or credential is used.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."
bash scripts/offline/prepare-catalog-postgres-fixture.sh
node --test --test-concurrency=1 \
  scripts/offline/test-mac-hub-scoped-catalog.cjs \
  scripts/offline/test-mac-hub-scoped-catalog-process-real.cjs \
  scripts/offline/test-mac-hub-scoped-catalog-postgres.cjs
printf '%s\n' 'CATALOG_PREFLIGHT_PASS — exact-version SQL and owned-process checks; not installed-Mac authorization.'
