#!/usr/bin/env bash
sc_manager() { command -v systemctl >/dev/null 2>&1 || sc_die "systemctl is required on Linux"; }
sc_install() {
  sc_manager; sc_require_runtime; sc_mkdirs
  local tmp="${SC_UNIT}.tmp.$$"
  if [ "${SPIDERCLAW_DRY_RUN:-0}" = 1 ]; then sc_note "would write $SC_UNIT"; else
    mkdir -p "$(dirname "$SC_UNIT")"
    cat >"$tmp" <<EOF
[Unit]
Description=SpiderClaw native service
After=network-online.target
Wants=network-online.target
[Service]
Type=simple
WorkingDirectory=$SC_INSTALL
EnvironmentFile=-$SC_CONFIG/service.env
ExecStart=$SC_EXECUTABLE
KillMode=control-group
TimeoutStopSec=30
Restart=on-failure
RestartSec=5
StandardOutput=append:$SC_LOG/service.log
StandardError=append:$SC_LOG/service.log
NoNewPrivileges=yes
[Install]
WantedBy=multi-user.target
EOF
    chmod 644 "$tmp"; mv -f "$tmp" "$SC_UNIT"
  fi
  sc_run systemctl daemon-reload; sc_run systemctl enable spiderclaw.service
  sc_note "installed (not ready until status live probes pass)"
}
sc_start() { sc_manager; sc_run systemctl start spiderclaw.service; }
sc_stop() { sc_manager; sc_run systemctl stop spiderclaw.service || true; }
sc_restart() { sc_manager; sc_run systemctl restart spiderclaw.service; }
sc_status() {
  sc_manager
  local active
  if systemctl is-active --quiet spiderclaw.service; then active=0; else active=$?; fi
  sc_readiness || true
  return "$active"
}
sc_logs() { sc_manager; if [ "${SPIDERCLAW_DRY_RUN:-0}" = 1 ]; then sc_run journalctl -u spiderclaw.service -n 200 --no-pager; else journalctl -u spiderclaw.service -n 200 --no-pager; fi; }
sc_uninstall() { sc_manager; sc_run systemctl disable --now spiderclaw.service || true; sc_run rm -f "$SC_UNIT"; sc_run systemctl daemon-reload; sc_note "unit removed; runtime, configuration, state, and logs intentionally retained"; }