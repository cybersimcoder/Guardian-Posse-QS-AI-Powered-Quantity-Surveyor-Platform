#!/usr/bin/env bash
# check-slides-manifest.sh — drift guard for slides-manifest.json (ref #932)
# Ensures every manifest entry points to a real slide file and no orphan files
# exist. Delegates to the validate-slides.ts script in each deck package.
set -euo pipefail

FAIL=0

echo "🔍  Checking gp-platform-tech-brief slides manifest..."
if pnpm --filter @workspace/gp-platform-tech-brief run validate-slides 2>&1; then
  echo "✅  gp-platform-tech-brief manifest OK"
else
  echo "❌  gp-platform-tech-brief manifest FAILED"
  FAIL=1
fi

echo ""
echo "🔍  Checking gp-executive-briefing slides manifest..."
if pnpm --filter @workspace/gp-executive-briefing run validate-slides 2>&1; then
  echo "✅  gp-executive-briefing manifest OK"
else
  echo "❌  gp-executive-briefing manifest FAILED"
  FAIL=1
fi

exit $FAIL
