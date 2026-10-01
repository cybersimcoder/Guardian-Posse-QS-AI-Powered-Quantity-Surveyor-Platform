#!/usr/bin/env bash
# Explicit local activation of the Pi log sender as a root-owned system service.
# No remote access is attempted. Without --enable this validates existing config
# only; --enable requires root and installs a sanitized, root-owned config copy.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENABLE=false
CONFIG_FILE="${GP_PI_LOG_PUSH_CONFIG:-}"
CUSTODY_DIR="/etc/gp-c2edge"
CONFIG_DEST="${CUSTODY_DIR}/pi-log-push.env"
STAGED_SCRIPT="${CUSTODY_DIR}/pi-push-logs.sh"
UNIT_DIR="/etc/systemd/system"
UNIT_FILE="${UNIT_DIR}/gp-pi-log-push.service"

usage() {
  echo "Usage: bash activate-pi-log-push.sh [--config existing-env-file] [--enable]"
  echo "  --enable  Explicitly install and start the root-owned system service at boot (requires root)."
}

die() { echo "$1" >&2; exit 1; }

config_owner() { stat -c '%u' "$1"; }
config_mode() { stat -c '%a' "$1"; }
mode_is_private() { (( (8#$1 & 077) == 0 )); }

validate_source_file() {
  local path="$1" expected_owner="$2"
  local owner
  [[ ! -L "$path" && -f "$path" && -r "$path" ]] ||
    die "Existing config must be a readable regular file, not a symlink."
  owner="$(config_owner "$path")"
  [[ "$owner" == "$expected_owner" || "$owner" == 0 ]] ||
    die "Existing config is not owned by the invoking account."
  mode_is_private "$(config_mode "$path")" ||
    die "Existing config has group/world permissions; refusing to read it."
}

# Parse only literal dotenv assignments for the required keys. Do not source a
# user-controlled file as root. Emit base64 internally so credentials never
# appear in terminal output or unit files.
load_config_values() {
  local path="$1" encoded
  encoded="$(python3 - "$path" <<'PY'
import base64, ipaddress, re, shlex, sys
from urllib.parse import urlsplit

wanted = ("GP_EDGE_URL", "GP_API_KEY", "GP_PI_NODE_ID")
values = {}
try:
    with open(sys.argv[1], encoding="utf-8") as stream:
        for raw in stream:
            line = raw.strip()
            if not line or line.startswith("#"):
                continue
            match = re.fullmatch(r"(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)", line)
            if not match or match.group(1) not in wanted:
                continue
            key, value = match.groups()
            if key in values:
                raise ValueError()
            parsed = shlex.split(value, comments=False, posix=True)
            if len(parsed) != 1:
                raise ValueError()
            value = parsed[0]
            if any(ord(ch) < 32 for ch in value) or "$" in value or "`" in value:
                raise ValueError()
            values[key] = value
    if not values.get("GP_EDGE_URL") or not values.get("GP_API_KEY"):
        raise ValueError()
    parsed_url = urlsplit(values["GP_EDGE_URL"])
    if parsed_url.scheme not in ("http", "https") or not parsed_url.hostname:
        raise ValueError()
    if parsed_url.scheme == "http":
        host = parsed_url.hostname.lower()
        is_loopback = host == "localhost"
        try:
            is_loopback = is_loopback or ipaddress.ip_address(host).is_loopback
        except ValueError:
            pass
        if not is_loopback:
            print("Pending/insecure: plain HTTP to a non-loopback GP_EDGE_URL is not allowed; configure HTTPS or loopback.", file=sys.stderr)
            sys.exit(2)
    if any(ch.isspace() for ch in values["GP_EDGE_URL"]):
        raise ValueError()
    if not values.get("GP_PI_NODE_ID"):
        values["GP_PI_NODE_ID"] = "pi-node"
    for key in wanted:
        print(base64.b64encode(values[key].encode()).decode())
except Exception:
    print("Invalid or incomplete literal Pi config.", file=sys.stderr)
    sys.exit(1)
PY
  )" || die "Existing config is not a supported safe literal env file."
  local EDGE_B64 API_B64 NODE_B64
  {
    IFS= read -r EDGE_B64
    IFS= read -r API_B64
    IFS= read -r NODE_B64
  } <<< "$encoded"
  GP_EDGE_URL="$(printf '%s' "$EDGE_B64" | base64 -d)"
  GP_API_KEY="$(printf '%s' "$API_B64" | base64 -d)"
  GP_PI_NODE_ID="$(printf '%s' "$NODE_B64" | base64 -d)"
}

resolve_config() {
  if [[ -z "$CONFIG_FILE" ]]; then
    for candidate in /opt/gp/.env.offline /etc/gp/.env.offline "${HOME}/.env.offline"; do
      if [[ -f "$candidate" || -L "$candidate" ]]; then CONFIG_FILE="$candidate"; break; fi
    done
  fi
  [[ -n "$CONFIG_FILE" ]] || die "Existing Pi config not found; configure GP_EDGE_URL and GP_API_KEY first."
}

check_bounded_sender() {
  grep -Fq 'LOG_BATCH_LIMIT=100' "${SCRIPT_DIR}/pi-push-logs.sh" &&
    grep -Fq 'LOG_BATCH_MAX_CHARS=4096' "${SCRIPT_DIR}/pi-push-logs.sh" &&
    grep -Fq 'RETRY_MAX_FILES=20' "${SCRIPT_DIR}/pi-push-logs.sh" &&
    grep -Fq 'RETRY_MAX_BYTES=1048576' "${SCRIPT_DIR}/pi-push-logs.sh" &&
    grep -Fq 'write_log_cursor()' "${SCRIPT_DIR}/pi-push-logs.sh" &&
    grep -Fq 'ensure_private_retry_dir()' "${SCRIPT_DIR}/pi-push-logs.sh" ||
      die "Pi sender bounded-log safeguards are missing; refusing activation."
}

escape_systemd() {
  local value="$1"
  value="${value//\\/\\\\}"
  value="${value//\"/\\\"}"
  value="${value//%/%%}"
  printf '%s' "$value"
}

ensure_root_custody_dir() {
  if [[ -e "$CUSTODY_DIR" || -L "$CUSTODY_DIR" ]]; then
    [[ ! -L "$CUSTODY_DIR" && -d "$CUSTODY_DIR" ]] ||
      die "Root config custody directory is unsafe; refusing to modify it."
    [[ "$(config_owner "$CUSTODY_DIR")" == 0 ]] ||
      die "Root config custody directory is not root-owned; refusing to modify it."
    mode_is_private "$(config_mode "$CUSTODY_DIR")" ||
      die "Root config custody directory is accessible to group/world; refusing to modify it."
  else
    mkdir -m 700 "$CUSTODY_DIR"
    chown root:root "$CUSTODY_DIR"
    chmod 700 "$CUSTODY_DIR"
  fi
}

install_root_config() {
  ensure_root_custody_dir
  if [[ -e "$CONFIG_DEST" || -L "$CONFIG_DEST" ]]; then
    [[ ! -L "$CONFIG_DEST" && -f "$CONFIG_DEST" && "$(config_owner "$CONFIG_DEST")" == 0 ]] ||
      die "Existing root Pi config is unsafe; refusing to replace it."
    mode_is_private "$(config_mode "$CONFIG_DEST")" ||
      die "Existing root Pi config is not private; refusing to change its permissions."
    # Preserve established root-owned values/identity on reruns.
    load_config_values "$CONFIG_DEST"
    return
  fi

  local TMP_CONFIG
  TMP_CONFIG="$(mktemp "${CUSTODY_DIR}/.pi-log-push.XXXXXX")"
  {
    printf 'GP_EDGE_URL=%q\n' "$GP_EDGE_URL"
    printf 'GP_API_KEY=%q\n' "$GP_API_KEY"
    printf 'GP_PI_NODE_ID=%q\n' "$GP_PI_NODE_ID"
  } > "$TMP_CONFIG"
  chmod 600 "$TMP_CONFIG"
  chown root:root "$TMP_CONFIG"
  mv "$TMP_CONFIG" "$CONFIG_DEST"
}

install_staged_sender() {
  local SOURCE_SCRIPT="${SCRIPT_DIR}/pi-push-logs.sh"
  [[ ! -L "$SOURCE_SCRIPT" && -f "$SOURCE_SCRIPT" && -r "$SOURCE_SCRIPT" ]] ||
    die "Pi sender source is not a regular readable file; refusing staging."
  if [[ -e "$STAGED_SCRIPT" || -L "$STAGED_SCRIPT" ]]; then
    [[ ! -L "$STAGED_SCRIPT" && -f "$STAGED_SCRIPT" && "$(config_owner "$STAGED_SCRIPT")" == 0 ]] ||
      die "Existing staged Pi sender is unsafe or symlinked; refusing to replace it."
    (( (8#$(config_mode "$STAGED_SCRIPT") & 022) == 0 )) ||
      die "Existing staged Pi sender is writable by group/world; refusing to replace it."
  fi

  local TMP_SCRIPT
  TMP_SCRIPT="$(mktemp "${CUSTODY_DIR}/.pi-push-logs.XXXXXX")"
  cp "$SOURCE_SCRIPT" "$TMP_SCRIPT"
  chmod 600 "$TMP_SCRIPT"
  chown root:root "$TMP_SCRIPT"
  mv "$TMP_SCRIPT" "$STAGED_SCRIPT"
}

install_system_service() {
  install_root_config
  install_staged_sender
  if [[ -e "$UNIT_FILE" || -L "$UNIT_FILE" ]]; then
    [[ ! -L "$UNIT_FILE" && -f "$UNIT_FILE" && "$(config_owner "$UNIT_FILE")" == 0 ]] ||
      die "Existing system service file is unsafe; refusing to replace it."
  fi
  local CONFIG_ESCAPED SCRIPT_ESCAPED TMP_UNIT
  CONFIG_ESCAPED="$(escape_systemd "$CONFIG_DEST")"
  SCRIPT_ESCAPED="$(escape_systemd "$STAGED_SCRIPT")"
  TMP_UNIT="$(mktemp "${UNIT_DIR}/.gp-pi-log-push.XXXXXX")"
  cat > "$TMP_UNIT" <<UNIT
[Unit]
Description=GP Pi C2 Edge log push (opt-in)
Wants=network-online.target
After=network-online.target

[Service]
Type=simple
User=root
Environment="GP_PI_LOG_PUSH_CONFIG=${CONFIG_ESCAPED}"
Environment="GP_PI_LOG_CACHE=/var/lib/gp-pi-log-push/log-push-cursor"
Environment="GP_PI_RETRY_DIR=/var/lib/gp-pi-log-push/log-retry"
ExecStart=/bin/bash "${SCRIPT_ESCAPED}" --watch --interval 60
Restart=on-failure
RestartSec=15
StateDirectory=gp-pi-log-push
StateDirectoryMode=0700
ProtectSystem=strict
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
UNIT
  chmod 644 "$TMP_UNIT"
  chown root:root "$TMP_UNIT"
  mv "$TMP_UNIT" "$UNIT_FILE"
  systemctl daemon-reload
  systemctl enable --now gp-pi-log-push.service
}

main() {
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --enable) ENABLE=true; shift ;;
      --config)
        [[ $# -ge 2 ]] || { usage >&2; exit 2; }
        CONFIG_FILE="$2"; shift 2 ;;
      -h|--help) usage; exit 0 ;;
      *) usage >&2; exit 2 ;;
    esac
  done
  if [[ "$ENABLE" == true && "$EUID" -ne 0 ]]; then
    die "--enable requires root; no service or config was changed."
  fi
  resolve_config
  local EXPECTED_OWNER="${SUDO_UID:-$(id -u)}"
  validate_source_file "$CONFIG_FILE" "$EXPECTED_OWNER"
  load_config_values "$CONFIG_FILE"
  check_bounded_sender

  if [[ "$ENABLE" != true ]]; then
    echo "Existing Pi config and bounded log collection validated; credentials were not displayed."
    echo "No service was installed or started. Re-run with --enable to opt in on this Pi."
    return 0
  fi
  command -v systemctl >/dev/null 2>&1 || die "systemctl is unavailable; refusing system-service activation."
  install_system_service
  echo "Root-owned Pi log-push system service enabled for multi-user boot; credentials were not displayed."
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  main "$@"
fi