#!/usr/bin/env bash
sc_manager() { command -v launchctl >/dev/null 2>&1 || sc_die "launchctl is required on macOS"; }
sc_install() {
  sc_manager; sc_require_runtime; sc_mkdirs
  local tmp="${SC_UNIT}.tmp.$$"
  if [ "${SPIDERCLAW_DRY_RUN:-0}" = 1 ]; then sc_note "would write $SC_UNIT"; else
    mkdir -p "$(dirname "$SC_UNIT")"
    cat >"$tmp" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>Label</key><string>com.guardianposse.spiderclaw</string><key>ProgramArguments</key><array><string>/bin/bash</string><string>-c</string><string>set -a; [ -f "$SC_CONFIG/service.env" ] &amp;&amp; . "$SC_CONFIG/service.env"; exec "$SC_EXECUTABLE"</string></array><key>WorkingDirectory</key><string>$SC_INSTALL</string><key>RunAtLoad</key><true/><key>KeepAlive</key><true/><key>ProcessType</key><string>Background</string><key>StandardOutPath</key><string>$SC_LOG/service.log</string><key>StandardErrorPath</key><string>$SC_LOG/service.log</string></dict></plist>
EOF
    chmod 644 "$tmp"; mv -f "$tmp" "$SC_UNIT"
  fi
  # Replacing a plist is idempotent: unload a prior label before loading it.
  sc_run launchctl bootout system/com.guardianposse.spiderclaw || true
  sc_run launchctl bootstrap system "$SC_UNIT"
  sc_note "installed (not ready until status live probes pass)"
}
sc_start() { sc_manager; sc_run launchctl kickstart -k system/com.guardianposse.spiderclaw; }
sc_stop() { sc_manager; sc_run launchctl kill SIGTERM system/com.guardianposse.spiderclaw || true; }
sc_restart() { sc_stop; sc_start; }
sc_status() {
  sc_manager
  local active
  if launchctl print system/com.guardianposse.spiderclaw >/dev/null; then active=0; else active=$?; fi
  sc_readiness || true
  return "$active"
}
sc_logs() { [ -f "$SC_LOG/service.log" ] && tail -n 200 "$SC_LOG/service.log" || sc_note "no service log exists"; }
sc_uninstall() { sc_manager; sc_run launchctl bootout system/com.guardianposse.spiderclaw || true; sc_run rm -f "$SC_UNIT"; sc_note "plist removed; runtime, configuration, state, and logs intentionally retained"; }