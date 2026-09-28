#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════════
#  Guardian Posse™ — Hak5 Loot Sync
#  Pulls loot from a mounted Hak5 device and posts it to a configured local/offline Hub.
#  Packet Squirrel synchronization is explicitly operator-invoked after mount.
#  The shared-key PCAP route is offline-only; hosted Hub uploads require the
#  signed Pi2 helper, enrollment, and an owner-bound passive campaign.
#
#  Usage:
#    bash scripts/offline/loot-sync.sh [OPTIONS]
#
#  Options:
#    --device auto|bashbunny|squirrel|sharkjack  Which device to pull from
#                                                (default: auto-detect)
#    --hub-url URL          Hub URL (default: reads HUB_URL from .env.offline)
#    --node-id ID           Pi node ID (default: hostname)
#    --loot-dir DIR         Local loot staging dir (default: /var/gp/loot)
#    --pcap-dir DIR         Local Hub PCAP dir (default: /var/gp/pcap)
#    --mount-base DIR       USB mount base dir (default: /media/pi or /run/media)
#    --dry-run              Print what would be synced without doing it
#    --offline-only         Explicitly permit legacy PCAP upload to private Hub IPs only
#    --quiet                Suppress progress output
#
#  Pi2 install: /opt/spiderclaw/loot-sync.sh (offline-only; operator invoked using the
#  gp-loot-sync.service oneshot after verifying the device has mounted).
#
#  Receipts: LOOT-CR (Hub API) · HKAT-CR (auto from pentest agent)
# ═══════════════════════════════════════════════════════════════════════════════

set -euo pipefail

# ── Defaults ──────────────────────────────────────────────────────────────────
DEVICE="auto"
HUB_URL=""
NODE_ID="$(hostname | tr -d '.-' | head -c 16)"
LOOT_DIR="/var/gp/loot"
PCAP_DIR="${PCAP_DIR:-/var/gp/pcap}"
DRY_RUN=0
QUIET=0
OFFLINE_ONLY=0

# Common mount bases — try in order
MOUNT_BASES=("/media/pi" "/media/$USER" "/run/media/$USER" "/media" "/run/media" "/mnt" "/Volumes")

# Device label → mount subdirectory name
BASHBUNNY_LABELS=("BASHBUNNY" "BashBunny" "bashbunny")
SQUIRREL_LABELS=("squirrel" "Squirrel" "SQUIRREL" "PacketSquirrel")
SHARKJACK_NET="172.16.24.1"      # SharkJack default USB-ethernet IP
PINEAPPLE_NET="172.16.42.1"      # WiFi Pineapple Mark VII default management IP
LANTURTLE_NET="172.16.32.1"      # LAN Turtle default USB-ethernet IP

# ── Argument parsing ──────────────────────────────────────────────────────────
while [[ $# -gt 0 ]]; do
  case "$1" in
    --device)       DEVICE="$2"; shift 2 ;;
    --hub-url)      HUB_URL="$2"; shift 2 ;;
    --node-id)      NODE_ID="$2"; shift 2 ;;
    --loot-dir)     LOOT_DIR="$2"; shift 2 ;;
    --pcap-dir)     PCAP_DIR="$2"; shift 2 ;;
    --mount-base)   MOUNT_BASES=("$2"); shift 2 ;;
    --dry-run)      DRY_RUN=1; shift ;;
    --offline-only) OFFLINE_ONLY=1; shift ;;
    --quiet)        QUIET=1; shift ;;
    *) printf 'Unknown option: %s\n' "$1" >&2; exit 1 ;;
  esac
done

# ── Helpers ───────────────────────────────────────────────────────────────────
log() { [[ $QUIET -eq 1 ]] && return; printf '  %s\n' "$*"; }
step() { [[ $QUIET -eq 1 ]] && return; printf '\n  ── %s\n' "$*"; }
ok()   { printf '  ✓ %s\n' "$*"; }
warn() { printf '  ⚠ %s\n' "$*" >&2; }

file_sha256() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{print $1}'
  else
    shasum -a 256 "$1" | awk '{print $1}'
  fi
}

file_size() {
  if stat -c '%s' "$1" >/dev/null 2>&1; then
    stat -c '%s' "$1"
  else
    stat -f '%z' "$1"
  fi
}

is_offline_hub_target() {
  python3 - "$HUB_URL" <<'PY'
import ipaddress
import sys
from urllib.parse import urlsplit

try:
    url = urlsplit(sys.argv[1])
    if url.scheme not in ("http", "https") or not url.hostname or url.username or url.password:
        raise ValueError("invalid URL")
    host = url.hostname.lower().rstrip(".")
    if host == "localhost":
        raise SystemExit(0)
    address = ipaddress.ip_address(host)
    if isinstance(address, ipaddress.IPv4Address):
        allowed = any(address in ipaddress.ip_network(net) for net in (
            "10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16",
            "127.0.0.0/8", "169.254.0.0/16",
        ))
    else:
        allowed = any(address in ipaddress.ip_network(net) for net in (
            "::1/128", "fc00::/7", "fe80::/10",
        ))
        if address.ipv4_mapped:
            mapped = address.ipv4_mapped
            allowed = any(mapped in ipaddress.ip_network(net) for net in (
                "10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16",
                "127.0.0.0/8", "169.254.0.0/16",
            ))
    if not allowed:
        raise ValueError("target is not loopback or a private LAN address")
except Exception as exc:
    print(f"shared-key Hub requests are offline-only; refusing Hub target: {exc}", file=sys.stderr)
    raise SystemExit(1)
PY
}

flush_dir() {
  python3 - "$1" <<'PY'
import os
import sys
fd = os.open(sys.argv[1], os.O_RDONLY)
try:
    os.fsync(fd)
finally:
    os.close(fd)
PY
}

flush_file() {
  python3 - "$1" <<'PY'
import os
import sys
fd = os.open(sys.argv[1], os.O_RDONLY)
try:
    os.fsync(fd)
finally:
    os.close(fd)
PY
}

# Verified temporary copy plus atomic hard-link create-if-absent. An identical
# retry is safe; different bytes never overwrite the existing capture.
store_pcap_noclobber() {
  local source="$1" destination="$2" expected_sha="$3" expected_size="$4"
  local parent temp actual_sha actual_size
  parent="$(dirname "$destination")"
  if [[ -L "$parent" || ! -d "$parent" || -L "$destination" ]]; then
    warn "Unsafe PCAP storage path: $destination"
    return 1
  fi
  if [[ -e "$destination" ]]; then
    if [[ -f "$destination" ]] &&
       actual_size="$(file_size "$destination")" &&
       actual_sha="$(file_sha256 "$destination")" &&
       [[ "$actual_size" == "$expected_size" && "$actual_sha" == "$expected_sha" ]]; then
      return 0
    fi
    warn "PCAP filename collision with different bytes: $destination"
    return 1
  fi

  temp="$(mktemp "$parent/.gp-pcap-copy.XXXXXX")" || {
    warn "Cannot create temporary PCAP in $parent"
    return 1
  }
  if ! cp -pP "$source" "$temp" || [[ -L "$temp" || ! -f "$temp" ]]; then
    rm -f "$temp"
    warn "Could not safely copy PCAP: $source"
    return 1
  fi
  chmod 0600 "$temp" || { rm -f "$temp"; return 1; }
  actual_size="$(file_size "$temp")" || { rm -f "$temp"; return 1; }
  actual_sha="$(file_sha256 "$temp")" || { rm -f "$temp"; return 1; }
  if [[ "$actual_size" != "$expected_size" || "$actual_sha" != "$expected_sha" ]]; then
    rm -f "$temp"
    warn "PCAP copy size/hash verification failed: $source"
    return 1
  fi
  flush_file "$temp" || {
    rm -f "$temp"
    warn "Could not sync verified PCAP bytes before staging: $source"
    return 1
  }
  if ! ln "$temp" "$destination" 2>/dev/null; then
    rm -f "$temp"
    if [[ -f "$destination" && ! -L "$destination" ]] &&
       [[ "$(file_size "$destination")" == "$expected_size" ]] &&
       [[ "$(file_sha256 "$destination")" == "$expected_sha" ]]; then
      return 0
    fi
    warn "Could not create PCAP without overwriting an existing file: $destination"
    return 1
  fi
  rm -f "$temp"
  flush_dir "$parent" || {
    warn "PCAP was staged but its containing directory could not be synced: $parent"
    return 1
  }
}

# ── Load Hub URL from .env.offline if not provided ────────────────────────────
ENV_FILE="${GP_LOOT_SYNC_ENV_FILE:-/etc/spiderclaw/loot-sync.env}"
if [[ ! -r "$ENV_FILE" ]]; then
  ENV_FILE="${OFFLINE_ENV_FILE:-$HOME/.env.offline}"
fi
if [[ "$ENV_FILE" == /etc/spiderclaw/loot-sync.env && ( -e "$ENV_FILE" || -L "$ENV_FILE" ) ]]; then
  if [[ -L "$ENV_FILE" || ! -f "$ENV_FILE" ]] ||
     [[ "$(stat -c '%U' "$ENV_FILE" 2>/dev/null || echo unknown)" != root ]] ||
     [[ "$(stat -c '%a' "$ENV_FILE" 2>/dev/null || echo 000)" != 600 &&
        "$(stat -c '%a' "$ENV_FILE" 2>/dev/null || echo 000)" != 400 ]]; then
    warn "Unsafe Pi2 loot-sync config; require a root-owned regular file with mode 0400 or 0600: $ENV_FILE"
    exit 1
  fi
fi
if [[ -z "$HUB_URL" ]]; then
  if [[ -f "$ENV_FILE" ]]; then
    _stored_url="$(grep '^HUB_URL=' "$ENV_FILE" 2>/dev/null | head -1 | sed 's/^HUB_URL=//' | tr -d '"' || true)"
    [[ -n "$_stored_url" ]] && HUB_URL="$_stored_url"
  fi
  if [[ -z "$HUB_URL" ]] && [[ -f "$HOME/hub-info.env" ]]; then
    _stored_url="$(grep '^HUB_URL=' "$HOME/hub-info.env" 2>/dev/null | head -1 | sed 's/^HUB_URL=//' | tr -d '"' || true)"
    [[ -n "$_stored_url" ]] && HUB_URL="$_stored_url"
  fi
fi
HUB_URL="${HUB_URL:-${GP_API_BASE:-}}"
HUB_URL="${HUB_URL:-http://localhost:8080}"

normalize_hub_api_base() {
  local base="${1%/}"
  while [[ "$base" == */ ]]; do base="${base%/}"; done
  case "$base" in
    */api-server/api|*/api) printf '%s' "$base" ;;
    */api-server)          printf '%s/api' "$base" ;;
    # A standalone Mac/Pi Hub and published site mount their API at /api.
    # A Replit path-routed preview needs the caller to pass /api-server
    # explicitly; guessing that prefix breaks the default localhost Hub.
    *)                     printf '%s/api' "$base" ;;
  esac
}
HUB_API_BASE="$(normalize_hub_api_base "$HUB_URL")"

KOJIE_API_KEY="${KOJIE_API_KEY:-$(grep '^KOJIE_API_KEY=' "$ENV_FILE" 2>/dev/null | head -1 | sed 's/^KOJIE_API_KEY=//' | tr -d '"' || true)}"

step "Guardian Posse™ Loot Sync"
log "Hub        : $HUB_URL"
log "Hub API    : $HUB_API_BASE"
log "Node ID    : $NODE_ID"
log "Loot dir   : $LOOT_DIR"
log "Device     : $DEVICE"
[[ $DRY_RUN -eq 1 ]] && log "Mode       : DRY RUN (no files written, no API calls)"

# ── Mount point discovery ─────────────────────────────────────────────────────
find_mount() {
  local labels=("$@")
  for base in "${MOUNT_BASES[@]}"; do
    for label in "${labels[@]}"; do
      local path="$base/$label" candidate
      for candidate in "$path" "$base"/*/"$label"; do
        if [[ -d "$candidate" ]] && mountpoint -q "$candidate" 2>/dev/null; then
          echo "$candidate"; return 0
        fi
        # Dry runs may inspect an unmounted fixture/layout. A live sync must
        # never treat an ordinary directory as an attached device.
        if [[ $DRY_RUN -eq 1 && -d "$candidate/loot" ]]; then
          echo "$candidate"; return 0
        fi
      done
    done
  done
  return 1
}

# ── Post to Hub loot ingest API ───────────────────────────────────────────────
post_loot() {
  local device="$1" count="$2" files_json="$3" raw_preview="$4"
  local ts
  ts="$(date -u +"%Y-%m-%dT%H:%M:%SZ")"

  if [[ $DRY_RUN -eq 1 ]]; then
    log "DRYRUN: POST $HUB_API_BASE/loot/ingest"
    log "DRYRUN:   device=$device count=$count"
    return 0
  fi

  local payload
  payload="$(python3 -c "
import json, sys
print(json.dumps({
  'device':    sys.argv[1],
  'timestamp': sys.argv[2],
  'fileCount': int(sys.argv[3]),
  'nodeId':    sys.argv[4],
  'raw':       sys.argv[5][:500],
}))
" "$device" "$ts" "$count" "$NODE_ID" "$raw_preview" 2>/dev/null || \
  printf '{"device":"%s","timestamp":"%s","fileCount":%s,"nodeId":"%s","raw":""}' \
    "$device" "$ts" "$count" "$NODE_ID")"

  local http_code
  http_code="$(curl -s -o /tmp/gp-loot-resp.json -w "%{http_code}" \
    --max-time 15 \
    -X POST "$HUB_API_BASE/loot/ingest" \
    -H "Content-Type: application/json" \
    -H "x-api-key: $KOJIE_API_KEY" \
    -d "$payload" 2>/dev/null || echo "000")"

  if [[ "$http_code" == "200" ]]; then
    local artifact_id
    artifact_id="$(python3 -c "import json,sys; d=json.load(open('/tmp/gp-loot-resp.json')); print(d.get('artifact',{}).get('id','?'))" 2>/dev/null || echo "?")"
    ok "Loot receipt: $artifact_id ($count files from $device)"
    return 0
  else
    warn "Hub returned HTTP $http_code — loot not registered"
    [[ -f /tmp/gp-loot-resp.json ]] && cat /tmp/gp-loot-resp.json >&2 || true
    return 1
  fi
}

# ── BASH BUNNY ────────────────────────────────────────────────────────────────
sync_bashbunny() {
  step "Bash Bunny"
  local mount
  if ! mount="$(find_mount "${BASHBUNNY_LABELS[@]}")"; then
    warn "Bash Bunny not found. Is it plugged in with switch at position 3 (Arming Mode)?"
    warn "Expected mount at: /media/pi/BASHBUNNY or /run/media/<user>/BASHBUNNY"
    return 1
  fi
  log "Mount point : $mount"

  local loot_src="$mount/loot"
  if [[ ! -d "$loot_src" ]]; then
    warn "No loot folder at $loot_src — no payloads run yet, or device just mounted"
    return 1
  fi

  local dest="$LOOT_DIR/bash-bunny-$(date +%s)"
  local count raw_preview

  count="$(find "$loot_src" -type f | wc -l | tr -d ' ')"
  raw_preview="BashBunny loot folder: $count regular files"

  log "Files found : $count"

  if [[ $DRY_RUN -eq 0 ]]; then
    if [[ -L "$LOOT_DIR" ]]; then
      warn "Configured local loot directory may not be a symlink: $LOOT_DIR"
      return 1
    fi
    mkdir -p -m 0700 "$LOOT_DIR"
    if [[ -L "$LOOT_DIR" || ! -d "$LOOT_DIR" ]]; then
      warn "Configured local loot directory is not a safe directory: $LOOT_DIR"
      return 1
    fi
    dest="$(mktemp -d "$LOOT_DIR/bash-bunny-$(date +%s).XXXXXX")" || {
      warn "Could not create a unique Bash Bunny staging directory under $LOOT_DIR"
      return 1
    }
    chmod 0700 "$dest" || {
      warn "Could not secure Bash Bunny staging directory: $dest"
      return 1
    }
    flush_dir "$LOOT_DIR" || {
      warn "Bash Bunny staging directory was created but its parent could not be synced: $LOOT_DIR"
      return 1
    }
    local stage_output
    if ! stage_output="$(python3 - "$loot_src" "$dest" <<'PY'
import hashlib
import os
import secrets
import stat
import sys

source_path, destination_path = sys.argv[1:]
DIRECTORY = os.O_RDONLY | getattr(os, "O_DIRECTORY", 0) | getattr(os, "O_NOFOLLOW", 0)
READ_FILE = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0)

def fail(message):
    raise RuntimeError(message)

def open_directory(path):
    try:
        return os.open(path, DIRECTORY)
    except OSError as exc:
        fail(f"cannot safely open directory {path!r}: {exc}")

def entries_for(directory_fd, relative):
    entries = []
    try:
        with os.scandir(directory_fd) as iterator:
            for entry in iterator:
                name = entry.name
                if not name or name in (".", "..") or "/" in name or "\x00" in name:
                    fail(f"unsafe path component below {relative or '.'}: {name!r}")
                try:
                    info = entry.stat(follow_symlinks=False)
                except OSError as exc:
                    fail(f"cannot inspect {os.path.join(relative, name)!r}: {exc}")
                if stat.S_ISLNK(info.st_mode):
                    fail(f"symlink rejected: {os.path.join(relative, name)!r}")
                if not (stat.S_ISDIR(info.st_mode) or stat.S_ISREG(info.st_mode)):
                    fail(f"non-regular loot entry rejected: {os.path.join(relative, name)!r}")
                entries.append((name, info.st_mode))
    except OSError as exc:
        fail(f"cannot enumerate {relative or 'loot root'}: {exc}")
    return sorted(entries, key=lambda item: item[0])

def validate_tree(source_fd, relative=""):
    entries = entries_for(source_fd, relative)
    for name, mode in entries:
        if stat.S_ISDIR(mode):
            try:
                child_fd = os.open(name, DIRECTORY, dir_fd=source_fd)
            except OSError as exc:
                fail(f"unsafe or changed source directory {os.path.join(relative, name)!r}: {exc}")
            try:
                validate_tree(child_fd, os.path.join(relative, name))
            finally:
                os.close(child_fd)
    return entries

def fsync_directory(fd, path):
    try:
        os.fsync(fd)
    except OSError as exc:
        fail(f"could not durably sync directory {path!r}: {exc}")

def copy_tree(source_fd, destination_fd, relative=""):
    count = 0
    for name, mode in entries_for(source_fd, relative):
        child_relative = os.path.join(relative, name)
        if stat.S_ISDIR(mode):
            try:
                os.mkdir(name, 0o700, dir_fd=destination_fd)
                src_child = os.open(name, DIRECTORY, dir_fd=source_fd)
                dst_child = os.open(name, DIRECTORY, dir_fd=destination_fd)
            except OSError as exc:
                fail(f"cannot create safe destination directory {child_relative!r}: {exc}")
            try:
                count += copy_tree(src_child, dst_child, child_relative)
                fsync_directory(dst_child, child_relative)
            finally:
                os.close(src_child)
                os.close(dst_child)
            continue

        try:
            source_file = os.open(name, READ_FILE, dir_fd=source_fd)
        except OSError as exc:
            fail(f"cannot safely open source file {child_relative!r}: {exc}")
        temp_name = f".gp-loot-{secrets.token_hex(16)}.tmp"
        temp_fd = -1
        try:
            before = os.fstat(source_file)
            if not stat.S_ISREG(before.st_mode):
                fail(f"source changed to a non-regular file: {child_relative!r}")
            temp_fd = os.open(temp_name, os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_NOFOLLOW", 0),
                              0o600, dir_fd=destination_fd)
            source_hash = hashlib.sha256()
            source_size = 0
            while True:
                chunk = os.read(source_file, 1024 * 1024)
                if not chunk:
                    break
                source_hash.update(chunk)
                source_size += len(chunk)
                view = memoryview(chunk)
                while view:
                    written = os.write(temp_fd, view)
                    if written <= 0:
                        fail(f"short write while staging {child_relative!r}")
                    view = view[written:]
            after = os.fstat(source_file)
            if (before.st_dev, before.st_ino, before.st_size, before.st_mtime_ns, before.st_ctime_ns) != \
                    (after.st_dev, after.st_ino, after.st_size, after.st_mtime_ns, after.st_ctime_ns):
                fail(f"source changed while being staged: {child_relative!r}")
            os.fsync(temp_fd)
            os.close(temp_fd)
            temp_fd = -1

            staged_fd = os.open(temp_name, READ_FILE, dir_fd=destination_fd)
            try:
                staged_hash = hashlib.sha256()
                staged_size = 0
                while True:
                    chunk = os.read(staged_fd, 1024 * 1024)
                    if not chunk:
                        break
                    staged_hash.update(chunk)
                    staged_size += len(chunk)
            finally:
                os.close(staged_fd)
            digest = source_hash.hexdigest()
            if staged_size != source_size or staged_hash.hexdigest() != digest:
                fail(f"staged size/SHA-256 verification failed: {child_relative!r}")

            try:
                os.link(temp_name, name, src_dir_fd=destination_fd, dst_dir_fd=destination_fd,
                        follow_symlinks=False)
            except OSError as exc:
                fail(f"destination collision or atomic install failed for {child_relative!r}: {exc}")
            os.unlink(temp_name, dir_fd=destination_fd)
            fsync_directory(destination_fd, os.path.join(destination_path, relative))
            print(f"Verified {child_relative!r}: sha256={digest} size={source_size}B")
            count += 1
        finally:
            if temp_fd >= 0:
                os.close(temp_fd)
            try:
                os.unlink(temp_name, dir_fd=destination_fd)
            except FileNotFoundError:
                pass
            os.close(source_file)
    return count

try:
    src_fd = open_directory(source_path)
    dst_fd = open_directory(destination_path)
    try:
        validated = validate_tree(src_fd)
        if not any(stat.S_ISREG(mode) for _, mode in validated):
            # Descendant files are checked by the recursive copy below.
            def contains_file(fd, relative=""):
                for name, mode in entries_for(fd, relative):
                    if stat.S_ISREG(mode):
                        return True
                    child = os.open(name, DIRECTORY, dir_fd=fd)
                    try:
                        if contains_file(child, os.path.join(relative, name)):
                            return True
                    finally:
                        os.close(child)
                return False
            if not contains_file(src_fd):
                fail("no regular loot files were found")
        count = copy_tree(src_fd, dst_fd)
        if count == 0:
            fail("no regular loot files were staged")
        fsync_directory(dst_fd, destination_path)
        print(f"STAGED_COUNT={count}")
    finally:
        os.close(src_fd)
        os.close(dst_fd)
except Exception as exc:
    print(f"Bash Bunny staging failed: {exc}", file=sys.stderr)
    raise SystemExit(1)
PY
    )"; then
      warn "Bash Bunny files were not fully staged; source bytes remain on the device. Any verified partial files remain at $dest"
      return 1
    fi
    printf '%s\n' "$stage_output" | sed '$d'
    count="${stage_output##*STAGED_COUNT=}"
    ok "Loot staged to $dest ($count regular files; each size and SHA-256 verified)"
  else
    log "DRYRUN: would copy $loot_src → $dest (regular files only, symlinks skipped)"
    log "DRYRUN: no remote metadata notification will be sent"
    return 0
  fi

  # Bash Bunny content is retained locally by default. Shared-key metadata
  # notifications are permitted only by an explicit offline-only opt-in and a
  # verified loopback/private-LAN Hub target.
  if [[ "$OFFLINE_ONLY" -ne 1 ]]; then
    warn "Bash Bunny files are safely staged locally; remote metadata was skipped. Pass --offline-only to notify an explicit private Hub."
    return 0
  fi
  if ! is_offline_hub_target; then
    warn "Bash Bunny files are safely staged locally; remote metadata was rejected for this non-private Hub target."
    return 1
  fi
  if [[ -z "$KOJIE_API_KEY" ]]; then
    warn "Bash Bunny files are safely staged locally; remote metadata was not sent because KOJIE_API_KEY is not configured."
    return 1
  fi
  post_loot "BashBunny" "$count" "[]" "$raw_preview"
}

# ── PACKET SQUIRREL ───────────────────────────────────────────────────────────
sync_squirrel() {
  step "Packet Squirrel"
  local mount
  if ! mount="$(find_mount "${SQUIRREL_LABELS[@]}")"; then
    warn "Packet Squirrel not found in Arming Mode."
    warn "To enter Arming Mode: hold the button while plugging in — LED turns blue"
    warn "Expected mount at: /media/pi/squirrel"
    return 1
  fi
  log "Mount point : $mount"
  if [[ -L "$mount" || ! -d "$mount" ]]; then
    warn "Packet Squirrel mount must be a real directory (not a symlink)."
    return 1
  fi

  local pcap_src="$mount/loot"
  [[ -d "$mount/captures" && ! -L "$mount/captures" ]] && pcap_src="$mount/captures"
  [[ -d "$mount/pcap" && ! -L "$mount/pcap" ]] && pcap_src="$mount/pcap"

  if [[ ! -d "$pcap_src" || -L "$pcap_src" ]]; then
    warn "No capture folder found on Packet Squirrel mount at $mount"
    log  "Tried: loot/, captures/, pcap/"
    return 1
  fi

  local count=0 src_file raw_preview
  while IFS= read -r -d '' src_file; do count=$((count+1)); done \
    < <(find "$pcap_src" -type f \( -iname "*.pcap" -o -iname "*.pcapng" \) -print0)
  if [[ "$count" -eq 0 ]]; then
    warn "No regular PCAP/PCAPNG files found on Packet Squirrel."
    return 1
  fi
  if [[ $DRY_RUN -eq 0 ]]; then
    if [[ "$OFFLINE_ONLY" -ne 1 ]]; then
      warn "Legacy shared-key PCAP transfer requires explicit --offline-only; use the signed Pi2 helper for hosted Hub uploads."
      return 1
    fi
    is_offline_hub_target || return 1
  fi
  if [[ $DRY_RUN -eq 0 && -z "$KOJIE_API_KEY" ]]; then
    warn "KOJIE_API_KEY is not configured. Packet Squirrel uploads require a Hub loot API key."
    warn "Set it in /etc/spiderclaw/loot-sync.env (root-owned mode 0600); PENTEST_API_KEY is a separate credential."
    return 1
  fi
  raw_preview="PacketSquirrel PCAPs: $count files. Sizes: $(du -sh "$pcap_src" 2>/dev/null | cut -f1)"

  log "PCAPs found : $count"
  log "Source dir  : $pcap_src"

  local run_id="$(date +%s)-$$"
  local pcap_dest="$LOOT_DIR/packet-squirrel-$run_id"
  local gp_pcap_dir="$PCAP_DIR"

  if [[ $DRY_RUN -eq 0 ]]; then
    if [[ -L "$LOOT_DIR" || -L "$gp_pcap_dir" ]]; then
      warn "Configured Packet Squirrel storage directories may not be symlinks."
      return 1
    fi
    mkdir -p -m 0700 "$LOOT_DIR" "$gp_pcap_dir"
    if [[ -L "$LOOT_DIR" || -L "$gp_pcap_dir" || -e "$pcap_dest" ]]; then
      warn "Unsafe or colliding Packet Squirrel staging path."
      return 1
    fi
    mkdir -m 0700 "$pcap_dest"

    local index=0 base ext stem safe_stem fname staged sha size expected_response response_file http_code
    local upload_failed=0
    while IFS= read -r -d '' src_file; do
      [[ -f "$src_file" && ! -L "$src_file" ]] || {
        warn "Skipping source that is no longer a regular non-symlink file."
        upload_failed=1
        continue
      }
      base="$(basename "$src_file")"
      ext="${base##*.}"
      ext="$(printf '%s' "$ext" | tr '[:upper:]' '[:lower:]')"
      case "$ext" in pcap|pcapng) ;; *) continue ;; esac
      stem="${base%.*}"
      safe_stem="$(printf '%s' "$stem" | LC_ALL=C tr -c 'A-Za-z0-9_.-' '_' | cut -c1-80)"
      [[ -n "$safe_stem" ]] || safe_stem="capture"
      index=$((index+1))
      fname="squirrel-${run_id}-$(printf '%04d' "$index")-${safe_stem}.${ext}"
      staged="$pcap_dest/$fname"
      if [[ -L "$src_file" ]] || ! sha="$(file_sha256 "$src_file")" ||
         ! size="$(file_size "$src_file")" || [[ "$size" -le 0 ]]; then
        warn "Unable to read a non-empty Packet Squirrel PCAP safely: $base"
        upload_failed=1
        continue
      fi

      if ! store_pcap_noclobber "$src_file" "$staged" "$sha" "$size"; then
        upload_failed=1
        continue
      fi
      if ! store_pcap_noclobber "$staged" "$gp_pcap_dir/$fname" "$sha" "$size"; then
        upload_failed=1
        continue
      fi
      ok "PCAP saved locally: $gp_pcap_dir/$fname (sha256=$sha size=${size}B)"

      response_file="$(mktemp "${TMPDIR:-/tmp}/gp-pcap-upload.XXXXXX")" || {
        warn "Cannot create a temporary Hub response file."
        upload_failed=1
        continue
      }
      http_code="$(curl -sS -o "$response_file" -w "%{http_code}" \
        --max-time 60 \
        -X POST "$HUB_API_BASE/loot/pcap/upload?filename=${fname}" \
        -H "Authorization: Bearer $KOJIE_API_KEY" \
        -H "Content-Type: application/octet-stream" \
        -H "X-PCAP-SHA256: $sha" \
        -H "X-PCAP-Size: $size" \
        --data-binary "@$staged" 2>/dev/null || echo "000")"

      expected_response="$(python3 - "$response_file" "$fname" "$sha" "$size" <<'PY'
import json
import sys
try:
    data = json.load(open(sys.argv[1], encoding="utf-8"))
    ok = (
        data.get("ok") is True
        and data.get("filename") == sys.argv[2]
        and data.get("sha256") == sys.argv[3]
        and str(data.get("sizeBytes")) == sys.argv[4]
    )
    print("yes" if ok else "no")
except Exception:
    print("no")
PY
)"
      rm -f "$response_file"
      if [[ "$http_code" != "200" || "$expected_response" != "yes" ]]; then
        warn "Hub did not confirm the exact PCAP bytes (HTTP $http_code; $fname). Local verified copies are retained for retry."
        upload_failed=1
        continue
      fi

      ok "Hub verified PCAP: $fname (sha256=$sha size=${size}B)"
      if ! post_loot "PacketSquirrel" "1" "[]" "PCAP: $fname sha256=$sha size=${size}B"; then
        warn "PCAP is safely stored, but its LOOT-CR metadata receipt was not acknowledged."
        upload_failed=1
      fi
    done < <(find "$pcap_src" -type f \( -iname "*.pcap" -o -iname "*.pcapng" \) -print0)

    if [[ "$upload_failed" -ne 0 ]]; then
      warn "One or more Packet Squirrel files failed staging or Hub verification; no success is reported for those files."
      return 1
    fi
    flush_dir "$pcap_dest" && flush_dir "$gp_pcap_dir" || {
      warn "PCAP bytes were copied, but local directory metadata could not be synced."
      return 1
    }
    log "Retention boundary: local copies remain on this Hub's configured filesystem; backup/retention are host-managed. Cloud autoscale storage is not claimed durable."
  else
    log "DRYRUN: would copy $pcap_src → $pcap_dest and $gp_pcap_dir"
    log "DRYRUN: would verify each staged size and SHA-256 before Hub upload"
    log "DRYRUN: would issue a metadata receipt only after an exact Hub size/hash acknowledgement"
  fi
}

# ── SHARKJACK (USB-ethernet SSH pull) ─────────────────────────────────────────
sync_sharkjack() {
  step "SharkJack"
  log "SharkJack appears as a USB ethernet interface at $SHARKJACK_NET"

  # Check if SharkJack is reachable
  if ! ping -c 1 -W 2 "$SHARKJACK_NET" >/dev/null 2>&1; then
    warn "SharkJack at $SHARKJACK_NET is not reachable"
    warn "Make sure it's in Arming Mode (switch UP) and the USB-ethernet interface is up"
    warn "Run: sudo dhclient <interface>  or set static IP on the USB-ethernet NIC"
    return 1
  fi

  log "SharkJack reachable at $SHARKJACK_NET"
  local dest="$LOOT_DIR/sharkjack-$(date +%s)"

  if [[ $DRY_RUN -eq 0 ]]; then
    mkdir -p "$dest"
    log "Pulling /root/loot from SharkJack via SCP..."
    if scp -o StrictHostKeyChecking=no \
          -o ConnectTimeout=10 \
          -r "root@$SHARKJACK_NET:/root/loot/" "$dest/" 2>/dev/null; then
      local count
      count="$(find "$dest" -type f | wc -l | tr -d ' ')"
      ok "SharkJack loot pulled: $count files → $dest"
      post_loot "SharkJack" "$count" "[]" \
        "SharkJack loot: $count files from $SHARKJACK_NET. Files: $(ls "$dest/loot" 2>/dev/null | head -10 | tr '\n' ' ')"
    else
      warn "SCP failed — SharkJack default password is 'hak5shark'"
      warn "Try manually: ssh root@$SHARKJACK_NET"
      return 1
    fi
  else
    log "DRYRUN: would SCP root@$SHARKJACK_NET:/root/loot/ → $dest"
  fi
}

# ── WIFI PINEAPPLE (SSH pull from management IP) ──────────────────────────────
sync_pineapple() {
  step "WiFi Pineapple"
  log "WiFi Pineapple management IP: $PINEAPPLE_NET"

  if ! ping -c 1 -W 2 "$PINEAPPLE_NET" >/dev/null 2>&1; then
    warn "WiFi Pineapple at $PINEAPPLE_NET is not reachable"
    warn "Make sure it is powered, connected via USB/ethernet, and the management interface is up"
    warn "Run: ssh root@$PINEAPPLE_NET  (default password: pineapple)"
    return 1
  fi

  log "WiFi Pineapple reachable at $PINEAPPLE_NET"
  local dest="$LOOT_DIR/pineapple-$(date +%s)"

  if [[ $DRY_RUN -eq 0 ]]; then
    mkdir -p "$dest"

    # Pull module captures (PineAP logs, client data, handshakes)
    log "Pulling /pineapple/modules/recon/sites, /pineapple/modules/cabinet..."
    scp -o StrictHostKeyChecking=no \
        -o ConnectTimeout=10 \
        -r "root@$PINEAPPLE_NET:/pineapple/modules/" "$dest/" 2>/dev/null || true

    # Pull PineAP client log if present
    scp -o StrictHostKeyChecking=no \
        -o ConnectTimeout=10 \
        "root@$PINEAPPLE_NET:/tmp/pineap.log" "$dest/pineap.log" 2>/dev/null || true

    local count
    count="$(find "$dest" -type f | wc -l | tr -d ' ')"

    if [[ $count -eq 0 ]]; then
      warn "No loot files found on Pineapple — it may not have run any modules yet"
      return 1
    fi

    ok "WiFi Pineapple loot pulled: $count files → $dest"
    post_loot "WiFiPineapple" "$count" '["AC.L1-3.1.1","SC.L2-3.13.8"]' \
      "WiFi Pineapple loot: $count files from $PINEAPPLE_NET. Module data: $(ls "$dest/modules" 2>/dev/null | head -5 | tr '\n' ' ')"
  else
    log "DRYRUN: would SCP root@$PINEAPPLE_NET:/pineapple/modules/ → $dest"
    log "DRYRUN: would SCP root@$PINEAPPLE_NET:/tmp/pineap.log → $dest/pineap.log"
  fi
}

# ── LAN TURTLE (SSH pull from USB-ethernet management IP) ─────────────────────
sync_lanturtle() {
  step "LAN Turtle"
  log "LAN Turtle management IP: $LANTURTLE_NET"

  if ! ping -c 1 -W 2 "$LANTURTLE_NET" >/dev/null 2>&1; then
    warn "LAN Turtle at $LANTURTLE_NET is not reachable"
    warn "Make sure it is plugged into USB-ethernet and the DHCP lease is active"
    warn "Run: ssh root@$LANTURTLE_NET  (default password: hak5turtle)"
    return 1
  fi

  log "LAN Turtle reachable at $LANTURTLE_NET"
  local dest="$LOOT_DIR/lanturtle-$(date +%s)"

  if [[ $DRY_RUN -eq 0 ]]; then
    mkdir -p "$dest"

    # Pull /tmp/loot (autossh sessions, scan results, module outputs)
    log "Pulling /tmp/loot from LAN Turtle..."
    if scp -o StrictHostKeyChecking=no \
          -o ConnectTimeout=10 \
          -r "root@$LANTURTLE_NET:/tmp/loot/" "$dest/" 2>/dev/null; then
      local count
      count="$(find "$dest" -type f | wc -l | tr -d ' ')"
      ok "LAN Turtle loot pulled: $count files → $dest"
      post_loot "LANTurtle" "$count" '["IA.L1-3.5.1","AC.L1-3.1.1"]' \
        "LAN Turtle loot: $count files from $LANTURTLE_NET. Files: $(ls "$dest/loot" 2>/dev/null | head -10 | tr '\n' ' ')"
    else
      warn "SCP from LAN Turtle failed — default password: hak5turtle"
      warn "Try manually: ssh root@$LANTURTLE_NET"
      return 1
    fi
  else
    log "DRYRUN: would SCP root@$LANTURTLE_NET:/tmp/loot/ → $dest"
  fi
}

# ── AUTO-DETECT ───────────────────────────────────────────────────────────────
auto_detect() {
  local found=0

  # Try Bash Bunny (USB mass storage mount)
  if find_mount "${BASHBUNNY_LABELS[@]}" >/dev/null 2>&1; then
    log "Auto-detected: Bash Bunny"
    sync_bashbunny && found=$((found+1))
  fi

  # Try Packet Squirrel (USB mass storage mount)
  if find_mount "${SQUIRREL_LABELS[@]}" >/dev/null 2>&1; then
    log "Auto-detected: Packet Squirrel"
    sync_squirrel && found=$((found+1))
  fi

  # Try SharkJack (USB-ethernet at 172.16.24.1)
  if ping -c 1 -W 1 "$SHARKJACK_NET" >/dev/null 2>&1; then
    log "Auto-detected: SharkJack at $SHARKJACK_NET"
    sync_sharkjack && found=$((found+1))
  fi

  # Try WiFi Pineapple (management IP at 172.16.42.1)
  if ping -c 1 -W 1 "$PINEAPPLE_NET" >/dev/null 2>&1; then
    log "Auto-detected: WiFi Pineapple at $PINEAPPLE_NET"
    sync_pineapple && found=$((found+1))
  fi

  # Try LAN Turtle (USB-ethernet at 172.16.32.1)
  if ping -c 1 -W 1 "$LANTURTLE_NET" >/dev/null 2>&1; then
    log "Auto-detected: LAN Turtle at $LANTURTLE_NET"
    sync_lanturtle && found=$((found+1))
  fi

  if [[ $found -eq 0 ]]; then
    warn "No Hak5 devices detected."
    log  "Checked: Bash Bunny mount, Packet Squirrel mount, SharkJack at $SHARKJACK_NET,"
    log  "         WiFi Pineapple at $PINEAPPLE_NET, LAN Turtle at $LANTURTLE_NET"
    log  "Run with --device bashbunny|squirrel|sharkjack|pineapple|lanturtle to force"
    exit 1
  fi
}

# ── Main dispatch ─────────────────────────────────────────────────────────────
printf '\n  ╔══════════════════════════════════════════════════════╗\n'
printf   '  ║  Guardian Posse™  Hak5 Loot Sync                    ║\n'
printf   '  ║  Hub: %-46s║\n' "$HUB_URL"
printf   '  ╚══════════════════════════════════════════════════════╝\n\n'

case "$DEVICE" in
  auto)         auto_detect ;;
  bashbunny)    sync_bashbunny ;;
  squirrel)     sync_squirrel ;;
  sharkjack)    sync_sharkjack ;;
  pineapple)    sync_pineapple ;;
  lanturtle)    sync_lanturtle ;;
  *) warn "Unknown device: $DEVICE (use auto|bashbunny|squirrel|sharkjack|pineapple|lanturtle)"; exit 1 ;;
esac

step "Done"
log "Loot artifacts visible at: $HUB_URL/loot-viewer"
log "LOOT-CR receipts issued automatically on ingest"
