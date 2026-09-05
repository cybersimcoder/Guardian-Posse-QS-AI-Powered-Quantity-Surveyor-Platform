#!/usr/bin/env bash
set -euo pipefail
action="${1:-}"; root="${KOJIE_SERVICE_ROOT:-/}"; install="${KOJIE_INSTALL_DIR:-${root%/}/opt/kojie-tools-calculator-library/current}"
unit="${root%/}/etc/systemd/system/kojie-tools-calculator-library.service"; port="${KOJIE_PORT:-8092}"
die(){ echo "kojie-tools-service: ERROR: $*" >&2; exit 1; }
case "$action" in
  install)
    command -v systemctl >/dev/null 2>&1 || die "systemctl is required"
    mkdir -p "$(dirname "$unit")" "${root%/}/var/log/kojie-tools-calculator-library"
    cat >"$unit.tmp" <<EOF
[Unit]
Description=Guardian Posse Kojie Tools Calculator Library
After=network.target
[Service]
Type=simple
WorkingDirectory=$install
Environment=PORT=$port
Environment=KOJIE_PUBLIC_DIR=$install/public
ExecStart=${KOJIE_NODE:-/usr/bin/node} $install/runtime/server.mjs
KillMode=control-group
Restart=on-failure
RestartSec=5
NoNewPrivileges=yes
PrivateTmp=yes
ProtectSystem=strict
StandardOutput=append:${root%/}/var/log/kojie-tools-calculator-library/service.log
StandardError=append:${root%/}/var/log/kojie-tools-calculator-library/service.log
[Install]
WantedBy=multi-user.target
EOF
    chmod 644 "$unit.tmp"; mv "$unit.tmp" "$unit"; systemctl daemon-reload; systemctl enable kojie-tools-calculator-library.service;;
  start|stop|restart) systemctl "$action" kojie-tools-calculator-library.service;;
  status) curl -fsS --connect-timeout 2 --max-time 5 "http://127.0.0.1:${port}/kojie-tools/health";;
  uninstall) if command -v systemctl >/dev/null 2>&1; then systemctl disable --now kojie-tools-calculator-library.service || true; rm -f "$unit"; systemctl daemon-reload; fi;;
  *) die "usage: $0 install|start|stop|restart|status|uninstall";;
esac