#!/usr/bin/env bash
# Startup controls only. No application, network test, or permanent configuration.
set -euo pipefail
[[ "$(id -u)" == 0 ]] || { echo "STOP: root is required" >&2; exit 1; }
[[ "$(hostname)" == gp-cloud-pilot-1 ]] || { echo "STOP: wrong target host" >&2; exit 1; }
MODE="${1:-baseline}"
[[ "$MODE" == baseline || "$MODE" == split ]] || { echo "STOP: expected baseline or split" >&2; exit 1; }
printf '\n=== SYSTEMD VERSION ===\n'
systemd --version
printf '\n=== ACCOUNT LOOKUP CONFIGURATION ===\n'
grep -E '^(passwd|group):' /etc/nsswitch.conf

control() {
  local label="$1" unit runner result pid
  shift
  unit="gp-cloud-startup-${label}-$(date +%s)-$$"
  printf '\n=== STARTUP CONTROL: %s ===\n' "$label"
  systemd-run --unit="$unit" --wait --collect --service-type=exec \
    --property=TimeoutStartSec=8s --property=RuntimeMaxSec=4s \
    --property=StandardOutput=journal --property=StandardError=journal \
    "$@" /usr/bin/true &
  runner=$!
  sleep 1
  if kill -0 "$runner" 2>/dev/null; then
    systemctl show "$unit" -p ActiveState -p SubState -p MainPID -p ControlPID -p Result || :
    pid="$(systemctl show "$unit" -p MainPID --value)" || pid=0
    if [[ "$pid" =~ ^[1-9][0-9]*$ ]]; then
      printf 'PRE_EXEC_WAIT_CHANNEL: '
      cat "/proc/$pid/wchan" || printf 'process ended before inspection\n'
      printf '\n'
    fi
  fi
  if wait "$runner"; then result=0; else result=$?; fi
  printf 'CONTROL_EXIT_CODE[%s]=%s\n' "$label" "$result"
  journalctl --unit="$unit" --no-pager --lines=30 --output=cat
}

SANDBOX=(
  --property=NoNewPrivileges=yes
  --property=PrivateTmp=yes
  --property=ProtectSystem=strict
  --property=ProtectHome=yes
  --property=IPAddressDeny=any
  --property=IPAddressAllow=localhost
  '--property=RestrictAddressFamilies=AF_UNIX AF_INET'
)
if [[ "$MODE" == split ]]; then
  control dynamic-ip-policy --property=DynamicUser=yes \
    --property=IPAddressDeny=any --property=IPAddressAllow=localhost
  control dynamic-other-restrictions --property=DynamicUser=yes \
    --property=NoNewPrivileges=yes --property=PrivateTmp=yes \
    --property=ProtectSystem=strict --property=ProtectHome=yes \
    '--property=RestrictAddressFamilies=AF_UNIX AF_INET'
  echo "DIAGNOSTICS_ONLY: split startup controls completed; no network-enforcement verdict; application remains stopped."
  exit 0
fi
control minimal
control dynamic-user --property=DynamicUser=yes
control dynamic-sandbox --property=DynamicUser=yes "${SANDBOX[@]}"
if awk -F: '$3 == 65534 && $4 == 65534 { found++ } END { exit(found != 1) }' /etc/passwd &&
   awk -F: '$3 == 65534 { found++ } END { exit(found != 1) }' /etc/group; then
  control local-user-sandbox --property=User=65534 --property=Group=65534 "${SANDBOX[@]}"
else
  echo "SKIPPED local-user-sandbox: expected local UID/GID 65534 not found."
fi
echo "DIAGNOSTICS_ONLY: startup controls completed; no network-enforcement verdict; application remains stopped."
