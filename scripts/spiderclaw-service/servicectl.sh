#!/usr/bin/env bash
# SpiderClaw native service lifecycle contract.  This script intentionally does
# not install Node, Ollama, or a model: readiness is earned only by live probes.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib/contract.sh
source "$SCRIPT_DIR/lib/contract.sh"

usage() {
  cat <<'EOF'
Usage: servicectl.sh install|start|stop|restart|status|logs|uninstall

Environment:
  SPIDERCLAW_SERVICE_ROOT  Override deterministic state root (tests/portable installs)
  SPIDERCLAW_EXECUTABLE    Absolute runtime command (default: <install>/run-api.sh)
  SPIDERCLAW_PORT          Local API port (default: 8080)
  SPIDERCLAW_DRY_RUN=1     Print native manager commands without executing them
EOF
}

main() {
  [ "$#" -ge 1 ] || { usage >&2; exit 64; }
  sc_init_paths
  sc_require_target
  case "$1" in
    install|start|stop|restart|status|logs|uninstall) ;;
    *) usage >&2; exit 64 ;;
  esac
  case "$SC_PLATFORM" in
    linux) source "$SCRIPT_DIR/adapters/systemd.sh";;
    macos) source "$SCRIPT_DIR/adapters/launchd.sh";;
    *) sc_die "unsupported platform '$SC_PLATFORM'; use windows/SpiderClawService.ps1 on Windows" ;;
  esac
  "sc_${1}"
}
main "$@"