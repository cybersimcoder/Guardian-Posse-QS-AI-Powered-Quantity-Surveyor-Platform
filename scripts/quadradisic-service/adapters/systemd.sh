#!/usr/bin/env bash
qgx_install(){
  command -v systemctl >/dev/null 2>&1 || qgx_die "systemctl is required"
  [ -x "$QGX_EXEC" ] || qgx_die "runtime executable missing"
  mkdir -p "$QGX_CONFIG" "$QGX_LOG" "$(dirname "$QGX_UNIT")"
  cat >"$QGX_UNIT.tmp" <<EOF
[Unit]
Description=Guardian Posse Quadradisic Governor
After=network-online.target postgresql.service
[Service]
Type=simple
WorkingDirectory=$QGX_INSTALL
EnvironmentFile=$QGX_CONFIG/service.env
ExecStart=$QGX_EXEC
KillMode=control-group
Restart=on-failure
RestartSec=5
NoNewPrivileges=yes
PrivateTmp=yes
ProtectSystem=strict
ReadWritePaths=$QGX_LOG
StandardOutput=append:$QGX_LOG/service.log
StandardError=append:$QGX_LOG/service.log
[Install]
WantedBy=multi-user.target
EOF
  chmod 644 "$QGX_UNIT.tmp"; mv "$QGX_UNIT.tmp" "$QGX_UNIT"
  systemctl daemon-reload; systemctl enable quadradisic-governor.service
}
qgx_start(){ systemctl start quadradisic-governor.service; }
qgx_stop(){ systemctl stop quadradisic-governor.service || true; }
qgx_restart(){ systemctl restart quadradisic-governor.service; }
qgx_uninstall(){
  if command -v systemctl >/dev/null 2>&1; then
    systemctl disable --now quadradisic-governor.service || true
    rm -f "$QGX_UNIT"
    systemctl daemon-reload
  fi
}