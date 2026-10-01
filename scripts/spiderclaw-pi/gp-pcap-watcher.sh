#!/usr/bin/env bash
# Observe closed PCAP files for optional metadata-only receipts. This process
# does not start, control, or stop packet capture.
set -euo pipefail
umask 0077

WATCH_DIR="${GP_PCAP_WATCH_DIR:-/var/gp/captures}"
LOG_DIR="${GP_PCAP_LOG_DIR:-/var/log/spiderclaw}"
LOG_FILE="${LOG_DIR}/rpca-cr.log"
LOCK_FILE="${LOG_DIR}/rpca-cr.lock"
MAX_FILE_BYTES="${GP_PCAP_MAX_FILE_BYTES:-104857600}"       # 100 MiB
MAX_RETAINED_BYTES="${GP_PCAP_MAX_RETAINED_BYTES:-536870912}" # 512 MiB
LOG_MAX_BYTES=1048576

fail() {
  printf 'gp-pcap-watcher: %s\n' "$*" >&2
  exit 1
}

is_uint() { [[ "${1:-}" =~ ^[0-9]+$ ]]; }

valid_api_base() {
  python3 - "$1" <<'PY'
import ipaddress, re, sys
from urllib.parse import urlsplit
try:
    raw = sys.argv[1]
    if not re.fullmatch(r"[A-Za-z0-9:/._~\-\[\]]+", raw) or len(raw) > 2048:
        raise ValueError("unsafe URL characters")
    u = urlsplit(raw)
    if not u.hostname or u.username is not None or u.password is not None:
        raise ValueError("invalid authority")
    if u.netloc.endswith(":"):
        raise ValueError("empty port")
    _ = u.port
    if u.query or u.fragment:
        raise ValueError("query and fragment are not allowed")
    api_path = u.path.rstrip("/")
    if not api_path.endswith("/api") or "//" in api_path:
        raise ValueError("API base path must end in /api")
    if any(part in {".", ".."} for part in api_path.split("/")):
        raise ValueError("invalid API base path")
    if u.scheme == "https":
        raise SystemExit(0)
    if u.scheme != "http":
        raise ValueError("unsupported scheme")
    host = u.hostname.lower()
    try:
        is_loopback = ipaddress.ip_address(host).is_loopback
    except ValueError:
        is_loopback = host == "localhost"
        if not re.fullmatch(r"(?=.{1,253}$)(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)(?:\.(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?))*", host):
            raise ValueError("invalid DNS hostname")
    if not is_loopback:
        raise ValueError("cleartext HTTP is limited to loopback")
except Exception:
    raise SystemExit(1)
PY
}

campaign_id_for_path() {
  python3 - "$1" <<'PY'
import sys
from urllib.parse import quote
print(quote(sys.argv[1], safe=""))
PY
}

is_uint "$MAX_FILE_BYTES" && (( MAX_FILE_BYTES > 0 && MAX_FILE_BYTES <= 104857600 )) ||
  fail "GP_PCAP_MAX_FILE_BYTES must be between 1 and 104857600; refusing to watch."
is_uint "$MAX_RETAINED_BYTES" && (( MAX_RETAINED_BYTES > 0 && MAX_RETAINED_BYTES <= 536870912 )) ||
  fail "GP_PCAP_MAX_RETAINED_BYTES must be between 1 and 536870912; refusing to watch."
[[ -d "$WATCH_DIR" && ! -L "$WATCH_DIR" ]] || fail "capture directory is missing or is a symlink."
[[ -d "$LOG_DIR" && ! -L "$LOG_DIR" ]] || fail "log directory is missing or is a symlink."
[[ ! -L "$LOG_FILE" && ! -L "$LOCK_FILE" ]] || fail "watcher log or lock file is a symlink."
command -v inotifywait >/dev/null 2>&1 || fail "inotifywait is unavailable."
command -v flock >/dev/null 2>&1 || fail "flock is unavailable."
exec 9>"$LOCK_FILE"
flock -n 9 || fail "another watcher already owns the log/capture stream."

log_event() {
  local event="$1" now size
  [[ "$event" =~ ^(started|receipts_disabled|scope_missing|missing_api_key|rejected_file|quota_exceeded|receipt_accepted|receipt_failed)$ ]] ||
    return 1
  [[ ! -L "$LOG_FILE" && ! -L "$LOCK_FILE" ]] || return 1
  now="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  if [[ -f "$LOG_FILE" ]]; then
    size="$(stat -c %s "$LOG_FILE" 2>/dev/null)" || return 1
    is_uint "$size" || return 1
    if (( size + ${#now} + ${#event} + 2 > LOG_MAX_BYTES )); then
      [[ ! -L "${LOG_FILE}.1" ]] || return 1
      [[ ! -e "${LOG_FILE}.1" || -f "${LOG_FILE}.1" ]] || return 1
      local rotated
      rotated="$(mktemp "${LOG_DIR}/.rpca-cr.log.XXXXXX")" || return 1
      tail -c "$LOG_MAX_BYTES" "$LOG_FILE" > "$rotated" || {
        rm -f -- "$rotated"
        return 1
      }
      chmod 0600 "$rotated" || {
        rm -f -- "$rotated"
        return 1
      }
      mv -f -- "$rotated" "${LOG_FILE}.1" || return 1
      : > "$LOG_FILE" || return 1
    fi
  elif [[ -e "$LOG_FILE" ]]; then
    return 1
  fi
  printf '%s %s\n' "$now" "$event" >> "$LOG_FILE" || return 1
  chmod 0600 "$LOG_FILE" || return 1
}

retained_bytes() {
  local total
  total="$(find "$WATCH_DIR" -type f \( -iname '*.pcap' -o -iname '*.pcapng' \) \
    -printf '%s\n' 2>/dev/null | awk '{ total += $1 } END { if (NR == 0) total = 0; printf "%.0f", total }')" ||
    return 1
  is_uint "$total" || return 1
  printf '%s' "$total"
}

process_capture() {
  local filename="$1" file size total hash code api_base campaign
  if [[ ! "$filename" =~ ^[A-Za-z0-9._-]+\.(pcap|pcapng)$ ]]; then
    log_event rejected_file
    return 0
  fi
  file="${WATCH_DIR}/${filename}"
  if [[ -L "$file" || ! -f "$file" ]]; then
    log_event rejected_file
    return 0
  fi

  size="$(stat -c %s "$file" 2>/dev/null)" || {
    log_event rejected_file
    return 0
  }
  if ! is_uint "$size" || (( size > MAX_FILE_BYTES )); then
    log_event quota_exceeded
    printf 'gp-pcap-watcher: capture retained; file-size policy exceeded, operator review required.\n' >&2
    return 2
  fi

  total="$(retained_bytes)" || {
    log_event quota_exceeded
    printf 'gp-pcap-watcher: capture retained; could not verify retention quota, operator review required.\n' >&2
    return 2
  }
  if (( total > MAX_RETAINED_BYTES )); then
    log_event quota_exceeded
    printf 'gp-pcap-watcher: captures retained; total retention policy exceeded, operator review required.\n' >&2
    return 2
  fi

  if [[ "${GP_PCAP_RECEIPTS_ENABLED:-0}" != 1 ]]; then
    log_event receipts_disabled
    return 0
  fi
  campaign="${GP_ENGAGEMENT_ID:-}"
  if [[ ! "$campaign" =~ ^[A-Za-z0-9._:-]{1,128}$ ]]; then
    log_event scope_missing
    return 0
  fi
  if [[ -z "${PENTEST_API_KEY:-}" ]]; then
    log_event missing_api_key
    return 0
  fi
  api_base="${GP_API_BASE:-}"
  valid_api_base "$api_base" || {
    log_event receipt_failed
    return 0
  }

  hash="$(sha256sum "$file" | awk '{print $1}')" || {
    log_event receipt_failed
    return 0
  }
  [[ "$hash" =~ ^[a-f0-9]{64}$ ]] || {
    log_event receipt_failed
    return 0
  }
  # The archive API records metadata only; it does not receive these file bytes.
  # Build JSON with a real encoder rather than interpolating operator data.
  local payload
  payload="$(python3 - "$campaign" "$file" "$hash" "$size" <<'PY'
import json, sys
print(json.dumps({
    "engagementId": sys.argv[1], "filePath": sys.argv[2],
    "fileHash": sys.argv[3], "fileSizeBytes": int(sys.argv[4]),
    "archiveMethod": "local",
}, separators=(",", ":")))
PY
)" || {
    log_event receipt_failed
    return 0
  }
  local campaign_path campaign_response
  campaign_path="$(campaign_id_for_path "$campaign")" || {
    log_event scope_missing
    return 0
  }
  campaign_response="$(curl --fail --silent --show-error --max-time 15 \
    "${api_base%/}/pentest-pi/campaigns/${campaign_path}" \
    --header "Authorization: Bearer ${PENTEST_API_KEY}" 2>/dev/null | head -c 65537)" || {
      log_event scope_missing
      return 0
    }
  (( ${#campaign_response} <= 65536 )) || {
    log_event scope_missing
    return 0
  }
  if ! python3 - "$campaign_response" "$campaign" <<'PY'
import datetime, json, sys
try:
    campaign = json.loads(sys.argv[1])["campaign"]
    now = datetime.datetime.now(datetime.timezone.utc)
    start = datetime.datetime.fromisoformat(campaign["window_start"].replace("Z", "+00:00"))
    end = datetime.datetime.fromisoformat(campaign["window_end"].replace("Z", "+00:00"))
    valid = (
        campaign.get("campaign_id") == sys.argv[2]
        and campaign.get("mode") == "passive"
        and campaign.get("status") == "approved"
        and campaign.get("authorization_confirmed") is True
        and campaign.get("operator_approved") is True
        and start <= now <= end
    )
    raise SystemExit(0 if valid else 1)
except Exception:
    raise SystemExit(1)
PY
  then
    log_event scope_missing
    return 0
  fi
  code="$(curl --silent --show-error --max-time 20 --output /dev/null \
    --write-out '%{http_code}' --request POST "${api_base%/}/pentest-pi/pcap/archive" \
    --header "Content-Type: application/json" \
    --header "Authorization: Bearer ${PENTEST_API_KEY}" \
    --data "$payload" 2>/dev/null)" || {
      log_event receipt_failed
      return 0
    }
  if [[ "$code" =~ ^2[0-9][0-9]$ ]]; then
    log_event receipt_accepted
  else
    log_event receipt_failed
  fi
}

log_event started || fail "could not safely write bounded watcher log."
if [[ "${GP_PCAP_RECEIPTS_ENABLED:-0}" != 1 ]]; then
  log_event receipts_disabled || fail "could not write watcher log."
fi

set +e
inotifywait --monitor --event close_write --format '%f' "$WATCH_DIR" 2>/dev/null |
  while IFS= read -r filename; do
    process_capture "$filename"
    result=$?
    if (( result == 2 )); then
      exit 1
    fi
  done
pipeline_status=("${PIPESTATUS[@]}")
set -e
(( ${pipeline_status[0]:-1} == 0 && ${pipeline_status[1]:-1} == 0 )) ||
  fail "watcher stopped; no capture was deleted."