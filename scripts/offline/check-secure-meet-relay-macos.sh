#!/bin/bash
# Read-only guest inventory. No networking, installs, config reads or capture.
# Sourcing defines functions only, allowing synthetic fixtures on non-Mac hosts.

secure_meet_relay_probe() {
  case "$1" in
    kernel) /usr/bin/uname -s ;;
    version) /usr/bin/sw_vers -productVersion ;;
    architecture) /usr/bin/uname -m ;;
    brew)
      command -v brew >/dev/null 2>&1 ||
        [ -x /opt/homebrew/bin/brew ] || [ -x /usr/local/bin/brew ]
      ;;
    turnserver)
      command -v turnserver >/dev/null 2>&1 ||
        [ -x /opt/homebrew/bin/turnserver ] || [ -x /usr/local/bin/turnserver ]
      ;;
    tcp) /usr/sbin/lsof -nP -t "-iTCP:$2" -sTCP:LISTEN ;;
    udp) /usr/sbin/lsof -nP -t "-iUDP:$2" ;;
    *) return 64 ;;
  esac
}

secure_meet_relay_preflight() {
  local kernel version architecture tool protocol port status observed
  if [ "$#" -gt 1 ] || { [ "$#" -eq 1 ] && [ "$1" != "--help" ]; }; then
    printf '%s\n' 'Usage: bash check-secure-meet-relay-macos.sh [--help]' >&2
    return 64
  fi
  if [ "$#" -eq 1 ]; then
    printf '%s\n' 'Run inside the proposed macOS relay VM. Read-only; never installs or changes networking.'
    return 0
  fi
  printf '%s\n' 'schema=jacob.secure-meet-relay-preflight.v1' \
    'qualification=NOT_QUALIFIED' 'execution_location=OPERATOR_SELECTED_NOT_ATTESTED'
  kernel="$(secure_meet_relay_probe kernel 2>/dev/null)" || kernel=unknown
  if [ "$kernel" != Darwin ]; then
    printf '%s\n' 'platform=UNSUPPORTED_OR_UNAVAILABLE'
    return 2
  fi
  printf '%s\n' 'platform=macOS'
  version="$(secure_meet_relay_probe version 2>/dev/null)" || version=unavailable
  if [[ ! "$version" =~ ^[0-9]+(\.[0-9]+){1,3}$ ]]; then version=unavailable; fi
  printf 'os_version=%s\n' "$version"
  architecture="$(secure_meet_relay_probe architecture 2>/dev/null)" || architecture=unavailable
  case "$architecture" in arm64|x86_64) ;; *) architecture=unavailable ;; esac
  printf 'architecture=%s\n' "$architecture"
  for tool in brew turnserver; do
    if secure_meet_relay_probe "$tool" >/dev/null 2>&1; then
      printf '%s=FOUND_NOT_EXECUTED\n' "$tool"
    else
      printf '%s=NOT_FOUND_IN_STANDARD_LOCATIONS\n' "$tool"
    fi
  done
  for protocol in tcp udp; do
    for port in 3478 5349 443; do
      status=0
      observed="$(secure_meet_relay_probe "$protocol" "$port" 2>/dev/null)" || status=$?
      if [ "$status" -eq 0 ] && [[ "$observed" =~ [0-9] ]]; then
        printf '%s_%s=VISIBLE_SOCKET_DO_NOT_REPLACE\n' "$protocol" "$port"
      elif [ "$status" -eq 1 ] && [ -z "$observed" ]; then
        printf '%s_%s=NOT_OBSERVED_NOT_VERIFIED_FREE\n' "$protocol" "$port"
      else
        printf '%s_%s=UNKNOWN\n' "$protocol" "$port"
      fi
    done
  done
  printf '%s\n' 'visibility=UNPRIVILEGED_MAY_BE_INCOMPLETE' \
    'dns_tls_external_reachability=NOT_TESTED' \
    'vm_network_mode=NOT_VERIFIED' 'turn_configuration_credentials=NOT_READ' \
    'host_changes=NONE' 'next_step=REVIEW_GUEST_IDENTITY_AND_APPROVE_EXACT_INSTALL_PLAN'
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  secure_meet_relay_preflight "$@"
fi
