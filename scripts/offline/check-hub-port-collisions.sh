#!/usr/bin/env bash
# Read-only fail-closed preflight for the listener ports selected by start.sh.
# Process identity is diagnostic only: an occupied port is never adopted.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
source "$SCRIPT_DIR/lib/hub-port-config.sh"
ENV_FILE="${OFFLINE_ENV_FILE:-$REPO_ROOT/.env.offline}"
API_OVERRIDE=""
LOCAL_CONFIG_ONLY=0
FULL_PLATFORMS=0
SELECT_API_PORT=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --env-file) [[ $# -ge 2 ]] || { echo '{"ok":false,"error":"--env-file requires a path"}' >&2; exit 2; }
                ENV_FILE="$2"; shift 2 ;;
    --api-port) [[ $# -ge 2 ]] || { echo '{"ok":false,"error":"--api-port requires a value"}' >&2; exit 2; }
                API_OVERRIDE="$2"; shift 2 ;;
    --local-config-only) LOCAL_CONFIG_ONLY=1; shift ;;
    --full-platforms) FULL_PLATFORMS=1; shift ;;
    --select-api-port) SELECT_API_PORT=1; shift ;;
    *) echo '{"ok":false,"error":"unknown option"}' >&2; exit 2 ;;
  esac
done

_json_error() {
  printf '{"ok":false,"error":"%s"}\n' "$1" >&2
  exit 1
}

_listener_json() {
  # Keep JSON construction outside printf's nested command substitution.
  # The native macOS shell must pass the entire array as one argument.
  printf '%s' "$1" | perl -MJSON::PP -0777 -e '
    my $input = <STDIN> // "";
    my @records;
    for my $entry (split /,/, $input) {
      my ($pid, $name) = split /:/, $entry, 2;
      die "Invalid listener diagnostic\n"
        unless defined($name) && $pid =~ /\A(?:[0-9]+|unknown)\z/
          && $name =~ /\A[A-Za-z0-9_.-]+\z/;
      push @records, sprintf("{\"pid\":%s,\"name\":%s}",
        JSON::PP::encode_json($pid), JSON::PP::encode_json($name));
    }
    print "[", join(",", @records), "]";
  '
}

_env_value() {
  local key="$1" value rc
  if value="$(gp_hub_config_value "$ENV_FILE" "$key")"; then
    printf '%s' "$value"
  else
    rc=$?
    [[ "$rc" == 1 ]] && return 1
    return 2
  fi
}

_configured_value() {
  local name="$1" fallback="$2" configured rc
  if configured="$(_env_value "$name")"; then
    printf '%s' "$configured"
  else
    rc=$?
    [[ "$rc" == 1 ]] || _json_error "unsupported or invalid reserved port/profile syntax in local config"
    if [[ "$LOCAL_CONFIG_ONLY" != 1 && ${!name+x} ]]; then
      printf '%s' "${!name}"
    else
      printf '%s' "$fallback"
    fi
  fi
}

_port_value() {
  local name="$1" fallback="$2" configured rc
  if [[ "$LOCAL_CONFIG_ONLY" != 1 && -n "${!name:-}" ]]; then
    printf '%s' "${!name}"
    return
  fi
  if configured="$(_env_value "$name")"; then
    printf '%s' "${configured:-$fallback}"
  else
    rc=$?
    [[ "$rc" == 1 ]] || _json_error "unsupported or invalid reserved port/profile syntax in local config"
    printf '%s' "$fallback"
  fi
}

API_PORT="${API_OVERRIDE:-$(_port_value PORT 8080)}"
ENCODER_PORT="$(_port_value NUCLEUS_ENCODER_PORT 7340)"
DECODER_PORT="$(_port_value NUCLEUS_DECODER_PORT 7341)"
QS_PORT="$(_port_value GUARDIAN_PORT 5173)"
CORE_ONLY="$(_configured_value CORE_ONLY 0)"
[[ "$FULL_PLATFORMS" != 1 ]] || CORE_ONLY=0

declare -a SERVICES=(
  "api:$API_PORT"
  "nucleus-encoder:$ENCODER_PORT"
  "nucleus-decoder:$DECODER_PORT"
  "guardian-qs:$QS_PORT"
)
_JACOB_SINGLE_FRONTEND=0
if [ -f "$REPO_ROOT/scripts/jacob/packaging-inputs.cjs" ]; then
  node "$REPO_ROOT/scripts/jacob/packaging-inputs.cjs" "$REPO_ROOT" >/dev/null ||
    _json_error "unified frontend source incomplete"
  _JACOB_SINGLE_FRONTEND=1
fi
if [[ "$FULL_PLATFORMS" == "1" ]] || { [[ "$CORE_ONLY" != "1" ]] && [ "$_JACOB_SINGLE_FRONTEND" = 0 ]; }; then
  SERVICES+=(
    "forward-plan-engine:5174"
    "guardianposse-grid:5176"
    "guardian-crm:5177"
    "verified-legal-ai:5178"
    "ai-governance-evidence:5179"
    "kojie-tools:5180"
    "kojie-talent-scout:5181"
    "sovereign-wl-composer:5182"
    "lsoa-desktop-agent:5183"
    "autospec:5184"
  )
fi

OS="$(uname -s)"
case "$OS" in
  Darwin) PROBE=lsof ;;
  Linux)  PROBE=ss ;;
  *) _json_error "unsupported platform; listener state cannot be verified" ;;
esac
command -v "$PROBE" >/dev/null 2>&1 ||
  _json_error "required listener probe unavailable; refusing startup"
command -v perl >/dev/null 2>&1 ||
  _json_error "bounded probe timer unavailable; refusing startup"

declare -a SEEN_PORTS=()
for index in "${!SERVICES[@]}"; do
  entry="${SERVICES[$index]}"
  service="${entry%%:*}"
  port="${entry#*:}"
  [[ "$port" =~ ^[0-9]{1,5}$ ]] && (( 10#$port >= 1 && 10#$port <= 65535 )) ||
    _json_error "invalid configured port for ${service}"
  port="$((10#$port))"
  SERVICES[$index]="${service}:${port}"
  for seen_entry in "${SEEN_PORTS[@]:-}"; do
    if [[ "$SELECT_API_PORT" == 1 && ( "$service" == api || "${seen_entry%%:*}" == api ) ]]; then continue; fi
    [[ "${seen_entry#*:}" != "$port" ]] ||
      _json_error "selected Hub services share port ${port}; resolve local port configuration"
  done
  SEEN_PORTS+=("${service}:${port}")
done

_probe_listeners() {
  local service="$1" port="$2"
  listeners=""
  if [[ "$PROBE" == lsof ]]; then
    if probe_output="$(perl -e 'alarm shift; exec @ARGV or exit 127' 3 \
      lsof -nP -iTCP:"$port" -sTCP:LISTEN 2>&1)"; then
      probe_status=0
    else
      probe_status=$?
    fi
    if [[ "$probe_status" -gt 1 ]] ||
       { [[ "$probe_status" == 1 ]] && [[ -n "$probe_output" ]]; } ||
       printf '%s\n' "$probe_output" | grep -q '^lsof:'; then
      _json_error "listener probe failed for ${service}; refusing startup"
    fi
    if [[ "$probe_status" == 0 && "$probe_output" != COMMAND* ]]; then
      _json_error "listener probe returned unparsed data for ${service}; refusing startup"
    fi
    listeners="$(printf '%s\n' "$probe_output" | awk '
      NR > 1 {
        name = $1; pid = $2
        gsub(/[^A-Za-z0-9_.-]/, "_", name)
        if (pid !~ /^[0-9]+$/) pid = "unknown"
        if (name == "") name = "unknown"
        printf "%s%s:%s", separator, pid, name
        separator = ","
      }
    ')"
  else
    if probe_output="$(perl -e 'alarm shift; exec @ARGV or exit 127' 3 \
      ss -H -ltnp "sport = :$port" 2>/dev/null)"; then
      probe_status=0
    else
      probe_status=$?
    fi
    [[ "$probe_status" == 0 ]] ||
      _json_error "listener probe failed for ${service}; refusing startup"
    if [[ -n "$probe_output" ]]; then
      listeners="$(printf '%s\n' "$probe_output" | awk '
        {
          name = "unknown"; pid = "unknown"
          if (match($0, /users:\(\("[^"]+",pid=[0-9]+/)) {
            owner = substr($0, RSTART, RLENGTH)
            sub(/^.*users:\(\("/, "", owner)
            sub(/,pid=.*/, "", owner)
            name = owner
            owner = substr($0, RSTART, RLENGTH)
            sub(/^.*pid=/, "", owner)
            pid = owner
          }
          gsub(/[^A-Za-z0-9_.-]/, "_", name)
          gsub(/^_+|_+$/, "", name)
          printf "%s%s:%s", separator, pid, name
          separator = ","
        }
      ')"
    fi
  fi
}

if [[ "$SELECT_API_PORT" == 1 ]]; then
  for (( candidate=18800; candidate<=18831; candidate++ )); do
    reserved=0
    for entry in "${SERVICES[@]}"; do
      if [[ "${entry%%:*}" != api && "${entry#*:}" == "$candidate" ]]; then reserved=1; fi
    done
    [[ "$reserved" == 0 ]] || continue
    _probe_listeners api "$candidate"
    if [[ -z "$listeners" ]]; then printf '%s\n' "$candidate"; exit 0; fi
  done
  _json_error "no available dedicated API port in 18800-18831; no listeners were changed"
fi

conflicts=0
for entry in "${SERVICES[@]}"; do
  service="${entry%%:*}"
  port="${entry#*:}"
  _probe_listeners "$service" "$port"
  if [[ -n "$listeners" ]]; then
    conflicts=1
    if ! listeners_json="$(_listener_json "$listeners")"; then
      _json_error "listener diagnostic serialization failed for ${service}; refusing startup"
    fi
    printf '{"ok":false,"service":"%s","port":%s,"status":"occupied","listeners":%s}\n' \
      "$service" "$port" "$listeners_json"
  else
    printf '{"ok":true,"service":"%s","port":%s,"status":"clear"}\n' "$service" "$port"
  fi
done

if [[ "$conflicts" == "1" ]]; then
  echo '{"ok":false,"error":"occupied listeners will not be adopted or stopped; stop only the verified owning Hub unit, then retry"}' >&2
  exit 1
fi