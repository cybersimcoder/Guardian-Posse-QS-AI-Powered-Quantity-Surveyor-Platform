#!/usr/bin/env bash
# XML arguments only. No host changes; reuse the existing Hub supervisor.
mac_hub_power_arguments() {
  case "${1:-0}" in
    0) return 0 ;;
    1) printf '    <string>/usr/bin/caffeinate</string>\n    <string>-is</string>\n' ;;
    *) echo "ERROR: unknown Hub power profile" >&2; return 1 ;;
  esac
}