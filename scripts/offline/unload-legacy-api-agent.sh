#!/usr/bin/env bash
set -u
stop() { printf '%s\n' "$1"; exit 1; }
[ "${1:-}" = "--confirm-temporary-unload" ] || stop "STOP: explicit temporary-unload confirmation required"
[ "$(/usr/bin/uname -s 2>/dev/null)" = "Darwin" ] || stop "STOP: run only on the approved Mac"
_api_uid="$(/usr/bin/id -u 2>/dev/null)" || stop "STOP: user identity unavailable"
case "$_api_uid" in ""|*[!0-9]*|0) stop "STOP: use the normal Mac account, without sudo" ;; esac
_api_domain="gui/${_api_uid}"
_api_target="${_api_domain}/com.guardianposse.api-server"
snapshot() {
  local text
  text="$(/bin/launchctl list 2>/dev/null)" || return 1
  printf '%s\n' "$text" | /usr/bin/awk '
    $1 ~ /^(-|[0-9]+)$/ && $2 ~ /^-?[0-9]+$/ &&
    ($3 == "com.guardianposse.hub" || $3 == "com.guardianposse.desktop-agent" ||
     $3 == "com.guardianposse.ollama") { print $1, $2, $3 }'
}
_api_before="$(snapshot)" || stop "STOP: service snapshot unavailable; no unload attempted"
if ! /bin/launchctl print "$_api_target" >/dev/null 2>&1; then
  /bin/launchctl print "$_api_domain" >/dev/null 2>&1 ||
    stop "STOP: user GUI domain unavailable; no unload attempted"
  printf '%s\n' "NO_ACTION: legacy API agent was not observed loaded"
  exit 0
fi
if ! /bin/launchctl bootout "$_api_target" >/dev/null 2>&1; then
  stop "UNLOAD_NOT_CONFIRMED: bootout returned an error; do not retry with sudo"
fi
_api_after="$(snapshot)" || stop "UNLOAD_NOT_CONFIRMED: follow-up service snapshot unavailable"
if /bin/launchctl print "$_api_target" >/dev/null 2>&1; then
  stop "UNLOAD_NOT_CONFIRMED: legacy API agent is still observed loaded"
fi
/bin/launchctl print "$_api_domain" >/dev/null 2>&1 ||
  stop "UNLOAD_NOT_CONFIRMED: user GUI domain could not be verified"
printf '%s\n' "TEMPORARY_UNLOAD_CONFIRMED: com.guardianposse.api-server"
printf '%s\n' "No persistent disable, plist edit, replacement startup, or database command requested."
printf '%s\n' "Other Guardian services BEFORE (PID / last-exit status / label):" "$_api_before"
printf '%s\n' "Other Guardian services AFTER (PID / last-exit status / label):" "$_api_after"
if [ "$_api_before" != "$_api_after" ]; then
  printf '%s\n' "REVIEW: other service metadata changed between observations; no commands targeted those agents."
fi
