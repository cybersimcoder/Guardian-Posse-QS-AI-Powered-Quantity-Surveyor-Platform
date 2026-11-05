#!/usr/bin/env bash
# Build-only evaluation entrypoint. No downloads, global Java, cron, or signed receipts.
set -euo pipefail
SOURCE_ROOT="${GP_SOURCE_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)}"
MODE=full
DRY_RUN=0
while [ "$#" -gt 0 ]; do
  case "$1" in
    --source-root)
      [ "$#" -ge 2 ] && [ -n "$2" ] && [[ "$2" != --* ]] || { echo "ERROR: --source-root requires a directory" >&2; exit 1; }
      SOURCE_ROOT="$2"; shift 2 ;;
    --skip-proofs)
      [ "$MODE" = full ] || { echo "ERROR: Conflicting evaluation modes" >&2; exit 1; }
      MODE=audit; shift ;;
    --isabelle-only)
      [ "$MODE" = full ] || { echo "ERROR: Conflicting evaluation modes" >&2; exit 1; }
      MODE=toolchain; shift ;;
    --dry-run) DRY_RUN=1; shift ;;
    --offline|--no-jdk) shift ;; # Always no-provisioning; retained compatibility.
    --fetch-toolchain)
      echo "ERROR: Use scripts/offline/prepare-isabelle-toolchain.mjs for explicit archive preparation." >&2; exit 1 ;;
    --help)
      echo "Usage: bash install-isabelle-harness.sh [--source-root DIR] [--offline] [--skip-proofs|--isabelle-only] [--dry-run]"
      echo "Requires pre-staged Isabelle2024, source and cached Node/pnpm/tsx/Z3. Never installs tools or services."
      echo "Source audit, kernel results, archive integrity and hardware acceptance remain separate. No signed CRTA certificate."
      exit 0 ;;
    *) echo "ERROR: Unknown option: $1" >&2; exit 1 ;;
  esac
done
[ -f "$SOURCE_ROOT/scripts/package.json" ] && [ -f "$SOURCE_ROOT/formal/ROOT" ] || {
  echo "ERROR: Complete local proof source missing. Set GP_SOURCE_ROOT or --source-root; no clone/download fallback." >&2; exit 1;
}
cd "$SOURCE_ROOT"
export COREPACK_ENABLE_NETWORK=0 COREPACK_ENABLE_DOWNLOAD_PROMPT=0 npm_config_offline=true
if [ "$MODE" != audit ]; then
  BINARY="${ISABELLE_BIN:-isabelle}"
  command -v "$BINARY" >/dev/null 2>&1 || { echo "ERROR: Pre-stage verified native Isabelle2024 and set ISABELLE_BIN." >&2; exit 1; }
fi
if [ "$DRY_RUN" = 1 ]; then
  echo "Read-only preflight: local source present. Toolchain/dependencies, proofs and hardware NOT VERIFIED."
  exit 0
fi
if [ "$MODE" = toolchain ]; then
  VERSION="$("$BINARY" version)"
  [ "$VERSION" = Isabelle2024 ] || { echo "ERROR: Expected Isabelle2024." >&2; exit 1; }
  echo "Isabelle2024 version reported; not proof, archive provenance, native qualification or hardware acceptance."
  exit 0
fi
if [ "$MODE" = audit ]; then
  pnpm --filter @workspace/scripts run proofs:check --include-rtos-pcm --source-audit-only
  pnpm --filter @workspace/scripts run proofs:smt
  echo "Lightweight evaluation completed; source-only output is never full kernel or hardware acceptance."
else
  pnpm --filter @workspace/scripts run proofs:kernel
  pnpm --filter @workspace/scripts run proofs:smt
  echo "Four-session kernel and SMT evaluation passed. Model evidence only; unsigned, not hardware acceptance."
fi
