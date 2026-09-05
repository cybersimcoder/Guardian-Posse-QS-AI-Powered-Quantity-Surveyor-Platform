#!/usr/bin/env bash
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$HERE/lib/contract.sh"
. "$HERE/adapters/systemd.sh"
qgx_init
case "${1:-}" in
  install) qgx_install;; start) qgx_start;; stop) qgx_stop;; restart) qgx_restart;;
  status) qgx_status;; uninstall) qgx_uninstall;;
  *) qgx_die "usage: $0 install|start|stop|restart|status|uninstall";;
esac