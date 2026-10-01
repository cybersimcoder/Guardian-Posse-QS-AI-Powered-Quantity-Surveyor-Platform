#!/usr/bin/env bash
set -euo pipefail

SOURCE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PREFIX="${PI_HOME_PASSIVE_PREFIX:-/usr/local/libexec/pi-home-passive}"
UNIT_DIR="${PI_HOME_PASSIVE_UNIT_DIR:-/etc/systemd/system}"
SYSTEMCTL="${PI_HOME_PASSIVE_SYSTEMCTL:-systemctl}"
STATE_ROOT="${PI_HOME_PASSIVE_STATE_ROOT:-/var/lib/pi-fleet/home-network-passive}"
FLEET_AGENT="${PI_HOME_PASSIVE_AGENT:-/usr/local/sbin/pi-fleet-agent}"
INSTALL_COMMAND="${PI_HOME_PASSIVE_INSTALL_COMMAND:-install}"
CURRENT="$PREFIX/current"
PREVIOUS="$PREFIX/previous"
TIMER="pi-home-passive-sample.timer"
SERVICE="pi-home-passive-sample.service"
MANAGED_MARKER=".managed-by-pi-home-passive"
MANAGED_MARKER_CONTENT="pi-home-passive-source-addon-v1"

usage() {
  echo "usage: $0 install | update | rollback | uninstall" >&2
  return 2
}

validate_path_parents() {
  local target="$1" current="/" part
  [[ "$target" == /* && "$target" != "/" && "$target" != *"//"* &&
     "$target" != */ && "$target" != *"/../"* && "$target" != *"/./"* &&
     "$target" != *$'\n'* ]] || {
    echo "installation paths must be normalized absolute paths: $target" >&2
    return 1
  }
  local -a parts
  IFS='/' read -r -a parts <<<"${target#/}"
  for part in "${parts[@]:0:${#parts[@]}-1}"; do
    [[ -n "$part" ]] || continue
    current="${current%/}/$part"
    [[ ! -L "$current" && -d "$current" ]] || {
      echo "installation path has a missing or symlinked parent: $current" >&2
      return 1
    }
    if [[ "${PI_HOME_PASSIVE_TESTING:-0}" != 1 ]]; then
      local owner mode
      owner="$(stat -c '%u' "$current")"
      mode="$(stat -c '%a' "$current")"
      [[ "$owner" == 0 ]] || {
        echo "installation parent is not root-owned: $current" >&2
        return 1
      }
      if (( (8#$mode & 022) != 0 && (8#$mode & 01000) == 0 )); then
        echo "installation parent is group/world writable without a sticky bit: $current" >&2
        return 1
      fi
    fi
  done
}

validate_owned_file() {
  local file="$1" expected_mode="$2" label="$3"
  [[ -f "$file" && ! -L "$file" &&
     "$(stat -c '%a' "$file")" == "$expected_mode" ]] || {
    echo "$label is not a regular file with mode $expected_mode: $file" >&2
    return 1
  }
  if [[ "${PI_HOME_PASSIVE_TESTING:-0}" != 1 && "$(stat -c '%u' "$file")" != 0 ]]; then
    echo "$label is not root-owned: $file" >&2
    return 1
  fi
}

directory_is_safe_from_untrusted_writes() {
  local directory="$1" mode
  [[ -d "$directory" && ! -L "$directory" ]] || return 1
  [[ "${PI_HOME_PASSIVE_TESTING:-0}" == 1 ]] && return 0
  [[ "$(stat -c '%u' "$directory")" == 0 ]] || return 1
  mode="$(stat -c '%a' "$directory")"
  (( (8#$mode & 022) == 0 ))
}

safe_link_target() {
  local link="$1" target
  [[ -L "$link" ]] || return 1
  target="$(readlink "$link")"
  [[ "$target" == "$PREFIX/versions/"* && -d "$target" && ! -L "$target" ]] || return 1
  printf '%s\n' "$target"
}

atomic_link() {
  local target="$1" link="$2" temporary="${2}.tmp.$$"
  rm -f "$temporary"
  ln -s "$target" "$temporary"
  mv -Tf "$temporary" "$link"
}

render_unit() {
  local source="$1" destination="$2"
  sed "s|@COLLECTOR@|$CURRENT/pi-home-passive-collector.mjs|g" "$source" >"$destination"
}

validate_unit_path() {
  local target="$1" staged="$2"
  if [[ -e "$target" || -L "$target" ]]; then
    [[ -f "$target" && ! -L "$target" ]] || {
      echo "refusing to replace non-regular unit path: $target" >&2
      return 1
    }
    validate_owned_file "$target" 644 "systemd unit" || return 1
    cmp -s "$target" "$staged" || {
      echo "refusing to replace an existing unit not owned by this add-on: $target" >&2
      return 1
    }
  fi
}

uninstall_addon() {
  local temp current_target="" previous_target="" identity_status
  local prefix_exists=false service_exists=false timer_exists=false
  [[ "$PREFIX" != "/" && "$UNIT_DIR" != "/" && "$STATE_ROOT" != "/" ]] || {
    echo "refusing add-on paths at the filesystem root" >&2
    return 1
  }
  temp="$(mktemp -d)"
  trap 'rm -rf "$temp"; trap - RETURN' RETURN
  render_unit "$SOURCE_DIR/pi-home-passive-sample.service" "$temp/$SERVICE"
  cp "$SOURCE_DIR/pi-home-passive-sample.timer" "$temp/$TIMER"

  validate_path_parents "$PREFIX" || return 1
  validate_path_parents "$UNIT_DIR/$SERVICE" || return 1
  validate_path_parents "$STATE_ROOT" || return 1
  [[ -d "$UNIT_DIR" && ! -L "$UNIT_DIR" ]] || {
    echo "systemd unit directory is unavailable or unsafe: $UNIT_DIR" >&2
    return 1
  }
  if ! directory_is_safe_from_untrusted_writes "$UNIT_DIR"; then
    echo "systemd unit directory is not root-owned and private from untrusted writes" >&2
    return 1
  fi
  if [[ -e "$PREFIX" || -L "$PREFIX" ]]; then
    [[ -d "$PREFIX" && ! -L "$PREFIX" &&
       -f "$PREFIX/$MANAGED_MARKER" && ! -L "$PREFIX/$MANAGED_MARKER" &&
       "$(stat -c '%a' "$PREFIX/$MANAGED_MARKER")" == 600 &&
       "$(cat "$PREFIX/$MANAGED_MARKER")" == "$MANAGED_MARKER_CONTENT" ]] || {
      echo "refusing to uninstall an unmarked or unsafe add-on directory: $PREFIX" >&2
      return 1
    }
    if [[ "${PI_HOME_PASSIVE_TESTING:-0}" != 1 &&
          ( "$(stat -c '%u' "$PREFIX/$MANAGED_MARKER")" != 0 ||
            "$(stat -c '%a' "$PREFIX/$MANAGED_MARKER")" != 600 ) ]]; then
      echo "add-on directory or ownership marker is not root-controlled" >&2
      return 1
    fi
    directory_is_safe_from_untrusted_writes "$PREFIX" || {
      echo "add-on directory is not root-controlled or is writable by untrusted users" >&2
      return 1
    }
    prefix_exists=true
    if [[ -e "$CURRENT" || -L "$CURRENT" ]]; then
      current_target="$(safe_link_target "$CURRENT")" || {
        echo "refusing to remove an unmanaged current collector pointer" >&2
        return 1
      }
    fi
    if [[ -e "$PREVIOUS" || -L "$PREVIOUS" ]]; then
      previous_target="$(safe_link_target "$PREVIOUS")" || {
        echo "refusing to remove an unmanaged previous collector pointer" >&2
        return 1
      }
    fi
    if [[ -e "$PREFIX/versions" || -L "$PREFIX/versions" ]]; then
      [[ -d "$PREFIX/versions" && ! -L "$PREFIX/versions" ]] || {
        echo "refusing to remove an unsafe collector versions directory" >&2
        return 1
      }
      if [[ "${PI_HOME_PASSIVE_TESTING:-0}" != 1 &&
            ( "$(stat -c '%u' "$PREFIX/versions")" != 0 ||
              "$(stat -c '%a' "$PREFIX/versions")" != 755 ) ]]; then
        echo "collector versions directory is not root-owned mode 755" >&2
        return 1
      fi
      local version_entry version
      while IFS= read -r -d '' version_entry; do
        version="${version_entry##*/}"
        [[ "$version" =~ ^[a-f0-9]{64}$ &&
           -d "$version_entry" && ! -L "$version_entry" &&
           -f "$version_entry/pi-home-passive-collector.mjs" &&
           ! -L "$version_entry/pi-home-passive-collector.mjs" &&
           "$(sha256sum "$version_entry/pi-home-passive-collector.mjs" | cut -d' ' -f1)" == "$version" ]] || {
          echo "refusing to remove an unmanaged or corrupt collector version: $version_entry" >&2
          return 1
        }
        if [[ "${PI_HOME_PASSIVE_TESTING:-0}" != 1 &&
              ( "$(stat -c '%u' "$version_entry")" != 0 ||
                "$(stat -c '%u' "$version_entry/pi-home-passive-collector.mjs")" != 0 ||
                "$(stat -c '%a' "$version_entry")" != 755 ||
                "$(stat -c '%a' "$version_entry/pi-home-passive-collector.mjs")" != 755 ) ]]; then
          echo "collector version is not root-controlled: $version_entry" >&2
          return 1
        fi
        local version_extra
        version_extra="$(find "$version_entry" -mindepth 1 -maxdepth 1 \
          ! -name pi-home-passive-collector.mjs -print -quit)"
        [[ -z "$version_extra" ]] || {
          echo "refusing to remove unmanaged collector-version content: $version_extra" >&2
          return 1
        }
      done < <(find "$PREFIX/versions" -mindepth 1 -maxdepth 1 -print0)
    fi
    local extra
    extra="$(find "$PREFIX" -mindepth 1 -maxdepth 1 \
      ! -name "$MANAGED_MARKER" ! -name current ! -name previous ! -name versions -print -quit)"
    [[ -z "$extra" ]] || {
      echo "refusing to remove unmanaged add-on content: $extra" >&2
      return 1
    }
  fi

  if [[ -e "$UNIT_DIR/$SERVICE" || -L "$UNIT_DIR/$SERVICE" ]]; then
    validate_owned_file "$UNIT_DIR/$SERVICE" 644 "systemd service unit" || return 1
    cmp -s "$UNIT_DIR/$SERVICE" "$temp/$SERVICE" || {
      echo "refusing to remove a service unit not owned by this add-on" >&2
      return 1
    }
    cp -p "$UNIT_DIR/$SERVICE" "$temp/saved-$SERVICE"
    service_exists=true
  fi
  if [[ -e "$UNIT_DIR/$TIMER" || -L "$UNIT_DIR/$TIMER" ]]; then
    validate_owned_file "$UNIT_DIR/$TIMER" 644 "systemd timer unit" || return 1
    cmp -s "$UNIT_DIR/$TIMER" "$temp/$TIMER" || {
      echo "refusing to remove a timer unit not owned by this add-on" >&2
      return 1
    }
    cp -p "$UNIT_DIR/$TIMER" "$temp/saved-$TIMER"
    timer_exists=true
  fi
  if [[ -e "$STATE_ROOT" || -L "$STATE_ROOT" ]]; then
    [[ -d "$STATE_ROOT" && ! -L "$STATE_ROOT" &&
       "$(stat -c '%a' "$STATE_ROOT")" == 700 &&
       -f "$STATE_ROOT/$MANAGED_MARKER" && ! -L "$STATE_ROOT/$MANAGED_MARKER" &&
       "$(stat -c '%a' "$STATE_ROOT/$MANAGED_MARKER")" == 600 &&
       "$(cat "$STATE_ROOT/$MANAGED_MARKER")" == "$MANAGED_MARKER_CONTENT" ]] || {
      echo "refusing to uninstall from an unmarked or unsafe diagnostics state directory" >&2
      return 1
    }
    if [[ "${PI_HOME_PASSIVE_TESTING:-0}" != 1 &&
          ( "$(stat -c '%u' "$STATE_ROOT")" != 0 ||
            "$(stat -c '%u' "$STATE_ROOT/$MANAGED_MARKER")" != 0 ) ]]; then
      echo "diagnostics state is not root-owned" >&2
      return 1
    fi
    if [[ -e "$STATE_ROOT/measurements.json" || -L "$STATE_ROOT/measurements.json" ]]; then
      validate_owned_file "$STATE_ROOT/measurements.json" 600 "diagnostics report" || return 1
    fi
    local extra_state
    extra_state="$(find "$STATE_ROOT" -mindepth 1 -maxdepth 1 \
      ! -name "$MANAGED_MARKER" ! -name measurements.json -print -quit)"
    [[ -z "$extra_state" ]] || {
      echo "refusing to remove from diagnostics state containing unmanaged content" >&2
      return 1
    }
  fi

  if [[ "$prefix_exists" != true && "$service_exists" != true &&
        "$timer_exists" != true ]]; then
    echo "Passive Home Networking add-on is already uninstalled; local diagnostics data was preserved."
    return 0
  fi

  if [[ "$prefix_exists" == true || "$service_exists" == true || "$timer_exists" == true ]]; then
    [[ -x "$FLEET_AGENT" ]] || {
      echo "cannot safely uninstall an active add-on without its enrolled fleet agent" >&2
      return 1
    }
    identity_status="$("$FLEET_AGENT" identity-status 2>/dev/null)" || {
      echo "cannot verify the enrolled Pi identity; add-on files were not removed" >&2
      return 1
    }
    node - "$identity_status" <<'NODE' || {
const status = JSON.parse(process.argv[2]);
if (status.nodeId !== "pi1-sovereign" || status.role !== "sovereign" ||
    status.keyId !== "pi1-sovereign-ed25519" ||
    status.localEnrollmentConfigured !== true || status.privateKeyPresent !== true ||
    typeof status.publicKeyFingerprintSha256 !== "string" ||
    !/^[a-f0-9]{64}$/i.test(status.publicKeyFingerprintSha256)) {
  throw new Error("verified enrolled Sovereign Pi1 identity required");
}
NODE
      echo "identity mismatch; refusing to uninstall a Sovereign Pi1 add-on from another node" >&2
      return 1
    }
    "$FLEET_AGENT" set-host-diagnostics off || {
      echo "could not disable signed host-diagnostics reporting; add-on files were not removed" >&2
      return 1
    }
  fi

  if ! "$SYSTEMCTL" disable --now "$TIMER"; then
    echo "could not stop and disable the timer; add-on files remain installed and signed diagnostics are opted out" >&2
    return 1
  fi
  rm -f "$UNIT_DIR/$SERVICE" "$UNIT_DIR/$TIMER"
  if ! "$SYSTEMCTL" daemon-reload; then
    [[ "$service_exists" != true ]] || cp -p "$temp/saved-$SERVICE" "$UNIT_DIR/$SERVICE"
    [[ "$timer_exists" != true ]] || cp -p "$temp/saved-$TIMER" "$UNIT_DIR/$TIMER"
    "$SYSTEMCTL" daemon-reload >/dev/null 2>&1 || true
    "$SYSTEMCTL" enable --now "$TIMER" >/dev/null 2>&1 || true
    echo "systemd reload failed; prior units were restored and the timer re-enabled where possible" >&2
    return 1
  fi
  if [[ "$prefix_exists" == true ]]; then
    rm -f "$CURRENT" "$PREVIOUS"
    rm -rf "$PREFIX/versions"
    rm -f "$PREFIX/$MANAGED_MARKER"
    rmdir "$PREFIX" || {
      echo "add-on units are removed, but the now-empty installation directory could not be removed: $PREFIX" >&2
      return 1
    }
  fi
  echo "Passive Home Networking add-on uninstalled; local diagnostics data was preserved at $STATE_ROOT."
  echo "Signed host-diagnostics reporting was opted out; fleet agent installation, keys, identity, other services, router, and network settings were unchanged."
}

install_owned_unit() {
  local target="$1" staged="$2"
  [[ -e "$target" ]] && return 0
  if [[ "${PI_HOME_PASSIVE_TESTING:-0}" == 1 &&
        "${PI_HOME_PASSIVE_TEST_ROOT_OWNER:-0}" != 1 ]]; then
    "$INSTALL_COMMAND" -m 644 "$staged" "$target"
  else
    "$INSTALL_COMMAND" -o root -g root -m 644 "$staged" "$target"
  fi
  printf '%s\n' "$target" >>"$CREATED_UNITS"
}

install_marker() {
  local target="$1" staged="$2"
  if [[ "${PI_HOME_PASSIVE_TESTING:-0}" == 1 &&
        "${PI_HOME_PASSIVE_TEST_ROOT_OWNER:-0}" != 1 ]]; then
    "$INSTALL_COMMAND" -m 600 "$staged" "$target"
  else
    "$INSTALL_COMMAND" -o root -g root -m 600 "$staged" "$target"
  fi
}

validate_hardware_gate() {
  local model platform arch ram_bytes storage_bytes
  if [[ "${PI_HOME_PASSIVE_TESTING:-0}" == 1 ]]; then
    platform="${PI_HOME_PASSIVE_TEST_OS:-}"
    model="${PI_HOME_PASSIVE_TEST_MODEL:-}"
    arch="${PI_HOME_PASSIVE_TEST_ARCH:-}"
    ram_bytes="${PI_HOME_PASSIVE_TEST_RAM_BYTES:-}"
    storage_bytes="${PI_HOME_PASSIVE_TEST_STORAGE_BYTES:-}"
  else
    platform="$(uname -s)"
    arch="$(uname -m)"
    model=""
    for model_file in /proc/device-tree/model /sys/firmware/devicetree/base/model; do
      if [[ -r "$model_file" ]]; then
        model="$(tr -d '\000' <"$model_file")"
        break
      fi
    done
    ram_bytes="$(node -e 'process.stdout.write(String(require("os").totalmem()))')" || {
      echo "could not read installed RAM size" >&2
      return 1
    }
    for required_command in findmnt lsblk readlink; do
      command -v "$required_command" >/dev/null || {
        echo "required command unavailable for storage qualification: $required_command" >&2
        return 1
      }
    done
    local root_source root_device root_type storage_device parent
    root_source="$(findmnt --noheadings --output SOURCE --target / 2>/dev/null)" || {
      echo "could not identify the root storage device; refusing installation" >&2
      return 1
    }
    [[ "$root_source" == /dev/* ]] || {
      echo "root storage source is not a directly verifiable block device: $root_source" >&2
      return 1
    }
    root_device="$(readlink -f "$root_source")" || {
      echo "could not resolve the root storage device: $root_source" >&2
      return 1
    }
    root_type="$(lsblk --noheadings --nodeps --output TYPE "$root_device" 2>/dev/null | tr -d '[:space:]')"
    storage_device="$root_device"
    if [[ "$root_type" == "part" ]]; then
      parent="$(lsblk --noheadings --nodeps --output PKNAME "$root_device" 2>/dev/null | tr -d '[:space:]')"
      [[ -n "$parent" ]] || {
        echo "could not identify the physical parent of root partition $root_device" >&2
        return 1
      }
      storage_device="/dev/$parent"
      root_type="$(lsblk --noheadings --nodeps --output TYPE "$storage_device" 2>/dev/null | tr -d '[:space:]')"
    fi
    [[ "$root_type" == "disk" ]] || {
      echo "root storage layout is unsupported for capacity validation ($root_type)" >&2
      return 1
    }
    storage_bytes="$(lsblk --bytes --noheadings --nodeps --output SIZE "$storage_device" 2>/dev/null | tr -d '[:space:]')"
  fi

  [[ "$platform" == "Linux" ]] || {
    echo "unsupported platform; this pilot add-on requires Linux" >&2
    return 1
  }
  [[ "$model" == *"Raspberry Pi 5"* ]] || {
    echo "unsupported hardware model; this pilot add-on requires Raspberry Pi 5" >&2
    return 1
  }
  [[ "$arch" == "aarch64" ]] || {
    echo "unsupported architecture; this pilot add-on requires Linux aarch64" >&2
    return 1
  }
  # An 8 GB Pi reports less than its nominal capacity after firmware/GPU
  # reservations. Reject 4 GB models without rejecting the supported 8 GB SKU.
  [[ "$ram_bytes" =~ ^[0-9]+$ ]] && (( ram_bytes >= 7516192768 )) || {
    echo "insufficient or unverifiable RAM for the 8 GB Pi 5 pilot candidate" >&2
    return 1
  }
  # Nominal 64 GB cards often expose slightly fewer addressable bytes.
  # Capacity alone does not establish the required A2 media rating.
  [[ "$storage_bytes" =~ ^[0-9]+$ ]] && (( storage_bytes >= 60000000000 )) || {
    echo "insufficient or unverifiable root storage for the nominal 64 GB pilot candidate" >&2
    return 1
  }
}

restore_links() {
  local old_current="$1" old_previous="$2"
  rm -f "$CURRENT" "$PREVIOUS"
  [[ -z "$old_current" ]] || atomic_link "$old_current" "$CURRENT"
  [[ -z "$old_previous" ]] || atomic_link "$old_previous" "$PREVIOUS"
}

run_systemd() {
  "$SYSTEMCTL" daemon-reload &&
    "$SYSTEMCTL" enable --now "$TIMER"
}

main() {
  [[ $# -eq 1 ]] || usage
  local action="$1"
  [[ "$action" == install || "$action" == update ||
     "$action" == rollback || "$action" == uninstall ]] || usage
  if [[ "${PI_HOME_PASSIVE_TESTING:-0}" != 1 && "$EUID" -ne 0 ]]; then
    echo "run this opt-in installer as root on the physical Sovereign Pi" >&2
    return 1
  fi
  [[ -f "$SOURCE_DIR/pi-home-passive-collector.mjs" ]] || {
    echo "collector source is missing" >&2
    return 1
  }
  command -v node >/dev/null || {
    echo "required command unavailable: node" >&2
    return 1
  }
  node --check "$SOURCE_DIR/pi-home-passive-collector.mjs" >/dev/null || {
    echo "collector source failed Node.js syntax validation" >&2
    return 1
  }
  for command in sha256sum sed cmp cut tr find stat; do
    command -v "$command" >/dev/null || { echo "required command unavailable: $command" >&2; return 1; }
  done
  command -v "$INSTALL_COMMAND" >/dev/null || {
    echo "required command unavailable: $INSTALL_COMMAND" >&2
    return 1
  }
  [[ -x "$SYSTEMCTL" ]] || command -v "$SYSTEMCTL" >/dev/null || {
    echo "required command unavailable: $SYSTEMCTL" >&2
    return 1
  }
  if [[ "$action" == uninstall ]]; then
    uninstall_addon
    return $?
  fi
  validate_hardware_gate || return 1
  [[ -x "$FLEET_AGENT" ]] || {
    echo "signed Pi fleet agent is unavailable; this add-on requires an already-enrolled Sovereign Pi1" >&2
    return 1
  }
  local identity_status
  identity_status="$("$FLEET_AGENT" identity-status 2>&1)" || {
    echo "could not verify existing Pi fleet identity; no add-on changes made" >&2
    return 1
  }
  node - "$identity_status" <<'NODE' || {
const status = JSON.parse(process.argv[2]);
if (status.nodeId !== "pi1-sovereign" || status.role !== "sovereign" ||
    status.keyId !== "pi1-sovereign-ed25519" ||
    status.localEnrollmentConfigured !== true || status.privateKeyPresent !== true ||
    typeof status.publicKeyFingerprintSha256 !== "string" ||
    !/^[a-f0-9]{64}$/i.test(status.publicKeyFingerprintSha256)) {
  throw new Error("existing enrolled Sovereign Pi1 identity required");
}
NODE
    echo "existing enrolled Sovereign Pi1 identity required; no add-on changes made" >&2
    return 1
  }
  [[ ! -L "$PREFIX" && ! -L "$PREFIX/versions" &&
     ! -L "$UNIT_DIR" && ! -L "$STATE_ROOT" ]] || {
    echo "refusing symlinked installation directory" >&2
    return 1
  }
  [[ "$PREFIX" != "/" && "$UNIT_DIR" != "/" && "$STATE_ROOT" != "/" ]] || {
    echo "refusing installation paths at the filesystem root" >&2
    return 1
  }
  validate_path_parents "$PREFIX" || return 1
  validate_path_parents "$UNIT_DIR/$SERVICE" || return 1
  validate_path_parents "$STATE_ROOT" || return 1
  [[ -d "$UNIT_DIR" ]] || {
    echo "systemd unit directory is unavailable: $UNIT_DIR" >&2
    return 1
  }
  directory_is_safe_from_untrusted_writes "$UNIT_DIR" || {
    echo "systemd unit directory is not root-controlled or is writable by untrusted users" >&2
    return 1
  }
  local old_current="" old_previous=""
  if [[ -d "$PREFIX" && ( -e "$CURRENT" || -L "$CURRENT" ) ]]; then
    old_current="$(safe_link_target "$CURRENT")" || {
      echo "current add-on path is not a managed version; refusing changes" >&2
      return 1
    }
  fi
  if [[ -d "$PREFIX" && ( -e "$PREVIOUS" || -L "$PREVIOUS" ) ]]; then
    old_previous="$(safe_link_target "$PREVIOUS")" || {
      echo "previous add-on path is not a managed version; refusing changes" >&2
      return 1
    }
  fi
  if [[ -e "$PREFIX" && ! -d "$PREFIX" ]]; then
    echo "refusing to replace non-directory installation path: $PREFIX" >&2
    return 1
  fi
  if [[ -e "$PREFIX/versions" && ! -d "$PREFIX/versions" ]]; then
    echo "refusing to replace non-directory versions path: $PREFIX/versions" >&2
    return 1
  fi
  if [[ -d "$PREFIX" ]]; then
    [[ -f "$PREFIX/$MANAGED_MARKER" && ! -L "$PREFIX/$MANAGED_MARKER" &&
       "$(stat -c '%a' "$PREFIX/$MANAGED_MARKER")" == 600 &&
       "$(cat "$PREFIX/$MANAGED_MARKER")" == "$MANAGED_MARKER_CONTENT" ]] || {
      echo "refusing to modify installation directory without its ownership marker: $PREFIX" >&2
      return 1
    }
    if [[ "${PI_HOME_PASSIVE_TESTING:-0}" != 1 && "$(stat -c '%u' "$PREFIX/$MANAGED_MARKER")" != 0 ]]; then
      echo "installation ownership marker is not root-owned: $PREFIX/$MANAGED_MARKER" >&2
      return 1
    fi
    if [[ "${PI_HOME_PASSIVE_TESTING:-0}" != 1 ]]; then
      local prefix_mode
      [[ "$(stat -c '%u' "$PREFIX")" == 0 ]] || {
        echo "existing installation directory is not root-owned: $PREFIX" >&2
        return 1
      }
      prefix_mode="$(stat -c '%a' "$PREFIX")"
      (( (8#$prefix_mode & 18) == 0 )) || {
        echo "existing installation directory is group/world writable: $PREFIX" >&2
        return 1
      }
    fi
    local unmanaged_entry
    unmanaged_entry="$(find "$PREFIX" -mindepth 1 -maxdepth 1 \
      ! -name "$MANAGED_MARKER" ! -name current ! -name previous ! -name versions -print -quit)"
    [[ -z "$unmanaged_entry" ]] || {
      echo "refusing to modify unmanaged installation directory contents: $unmanaged_entry" >&2
      return 1
    }
  fi
  if [[ -d "$PREFIX/versions" ]]; then
    if [[ "${PI_HOME_PASSIVE_TESTING:-0}" != 1 ]]; then
      [[ "$(stat -c '%u' "$PREFIX/versions")" == 0 ]] || {
        echo "existing versions directory is not root-owned: $PREFIX/versions" >&2
        return 1
      }
      local versions_mode
      versions_mode="$(stat -c '%a' "$PREFIX/versions")"
      [[ "$versions_mode" == 755 ]] || {
        echo "existing versions directory is not mode 755: $PREFIX/versions" >&2
        return 1
      }
    fi
    local version_entry version_name
    while IFS= read -r -d '' version_entry; do
      version_name="${version_entry##*/}"
      [[ "$version_name" =~ ^[a-f0-9]{64}$ && -d "$version_entry" && ! -L "$version_entry" &&
         -f "$version_entry/pi-home-passive-collector.mjs" &&
         ! -L "$version_entry/pi-home-passive-collector.mjs" &&
         "$(sha256sum "$version_entry/pi-home-passive-collector.mjs" | cut -d' ' -f1)" == "$version_name" ]] || {
        echo "refusing to modify unmanaged or invalid version directory: $version_entry" >&2
        return 1
      }
      if [[ "${PI_HOME_PASSIVE_TESTING:-0}" != 1 &&
            ( "$(stat -c '%u' "$version_entry")" != 0 ||
              "$(stat -c '%a' "$version_entry")" != 755 ||
              "$(stat -c '%u' "$version_entry/pi-home-passive-collector.mjs")" != 0 ||
              "$(stat -c '%a' "$version_entry/pi-home-passive-collector.mjs")" != 755 ) ]]; then
        echo "existing collector version is not root-owned mode 755: $version_entry" >&2
        return 1
      fi
    done < <(find "$PREFIX/versions" -mindepth 1 -maxdepth 1 -print0)
  fi
  if [[ -e "$STATE_ROOT" ]]; then
    [[ -d "$STATE_ROOT" && "$(stat -c '%a' "$STATE_ROOT")" == 700 ]] || {
      echo "existing state directory is not a managed private directory; refusing changes: $STATE_ROOT" >&2
      return 1
    }
    [[ -f "$STATE_ROOT/$MANAGED_MARKER" && ! -L "$STATE_ROOT/$MANAGED_MARKER" &&
       "$(stat -c '%a' "$STATE_ROOT/$MANAGED_MARKER")" == 600 &&
       "$(cat "$STATE_ROOT/$MANAGED_MARKER")" == "$MANAGED_MARKER_CONTENT" ]] || {
      echo "refusing to modify state directory without its ownership marker: $STATE_ROOT" >&2
      return 1
    }
    if [[ "${PI_HOME_PASSIVE_TESTING:-0}" != 1 && "$(stat -c '%u' "$STATE_ROOT/$MANAGED_MARKER")" != 0 ]]; then
      echo "state ownership marker is not root-owned: $STATE_ROOT/$MANAGED_MARKER" >&2
      return 1
    fi
    if [[ "${PI_HOME_PASSIVE_TESTING:-0}" != 1 && "$(stat -c '%u' "$STATE_ROOT")" != 0 ]]; then
      echo "existing state directory is not root-owned; refusing changes: $STATE_ROOT" >&2
      return 1
    fi
    if [[ -e "$STATE_ROOT/measurements.json" ]]; then
      validate_owned_file "$STATE_ROOT/measurements.json" 600 "passive diagnostics report" || return 1
    fi
    local state_entry
    state_entry="$(find "$STATE_ROOT" -mindepth 1 -maxdepth 1 \
      ! -name "$MANAGED_MARKER" ! -name measurements.json -print -quit)"
    [[ -z "$state_entry" && ( ! -e "$STATE_ROOT/measurements.json" ||
      ( -f "$STATE_ROOT/measurements.json" && ! -L "$STATE_ROOT/measurements.json" ) ) ]] || {
      echo "refusing to modify unmanaged state directory contents: $STATE_ROOT" >&2
      return 1
    }
  fi

  local temp created_units version_dir version current_changed=false version_present=false
  temp="$(mktemp -d)"
  CREATED_UNITS="$temp/created-units"
  : >"$CREATED_UNITS"
  trap 'rm -rf "$temp"' RETURN
  render_unit "$SOURCE_DIR/pi-home-passive-sample.service" "$temp/$SERVICE"
  cp "$SOURCE_DIR/pi-home-passive-sample.timer" "$temp/$TIMER"
  if [[ "$action" == rollback ]]; then
    [[ -n "$old_current" && -n "$old_previous" ]] || {
      echo "rollback unavailable: no prior managed add-on version exists" >&2
      return 1
    }
  else
    version="$(sha256sum "$SOURCE_DIR/pi-home-passive-collector.mjs" | cut -d' ' -f1)"
    [[ "$version" =~ ^[a-f0-9]{64}$ ]] || {
      echo "could not validate collector SHA-256" >&2
      return 1
    }
    version_dir="$PREFIX/versions/$version"
    if [[ -e "$version_dir" || -L "$version_dir" ]]; then
      [[ -d "$version_dir" && ! -L "$version_dir" &&
         -f "$version_dir/pi-home-passive-collector.mjs" &&
         ! -L "$version_dir/pi-home-passive-collector.mjs" &&
         "$(sha256sum "$version_dir/pi-home-passive-collector.mjs" | cut -d' ' -f1)" == "$version" ]] || {
        echo "existing version directory failed integrity validation" >&2
        return 1
      }
      version_present=true
    fi
  fi
  validate_unit_path "$UNIT_DIR/$SERVICE" "$temp/$SERVICE" || return 1
  validate_unit_path "$UNIT_DIR/$TIMER" "$temp/$TIMER" || return 1

  # Create only the add-on's dedicated paths, after platform, identity, unit,
  # and existing-path checks have all passed. Never chmod an existing directory.
  if [[ ! -d "$PREFIX" ]]; then
    mkdir -p "$PREFIX"
    chmod 755 "$PREFIX"
    printf '%s\n' "$MANAGED_MARKER_CONTENT" >"$temp/marker"
    install_marker "$PREFIX/$MANAGED_MARKER" "$temp/marker"
  fi
  if [[ ! -d "$PREFIX/versions" ]]; then
    mkdir "$PREFIX/versions"
    chmod 755 "$PREFIX/versions"
  fi
  if [[ ! -d "$STATE_ROOT" ]]; then
    mkdir -m 700 "$STATE_ROOT"
    printf '%s\n' "$MANAGED_MARKER_CONTENT" >"$temp/marker"
    install_marker "$STATE_ROOT/$MANAGED_MARKER" "$temp/marker"
  fi
  install_owned_unit "$UNIT_DIR/$SERVICE" "$temp/$SERVICE" || return 1
  install_owned_unit "$UNIT_DIR/$TIMER" "$temp/$TIMER" || return 1

  if [[ "$action" == rollback ]]; then
    atomic_link "$old_previous" "$temp/current"
    atomic_link "$old_current" "$temp/previous"
    mv -Tf "$temp/current" "$CURRENT"
    mv -Tf "$temp/previous" "$PREVIOUS"
    current_changed=true
  else
    if [[ "$version_present" != true ]]; then
      mkdir -m 755 "$version_dir"
      if [[ "${PI_HOME_PASSIVE_TESTING:-0}" == 1 &&
            "${PI_HOME_PASSIVE_TEST_ROOT_OWNER:-0}" != 1 ]]; then
        "$INSTALL_COMMAND" -m 755 "$SOURCE_DIR/pi-home-passive-collector.mjs" "$version_dir/pi-home-passive-collector.mjs"
      else
        "$INSTALL_COMMAND" -o root -g root -m 755 "$SOURCE_DIR/pi-home-passive-collector.mjs" "$version_dir/pi-home-passive-collector.mjs"
      fi
    fi
    if [[ "$old_current" != "$version_dir" ]]; then
      [[ -z "$old_current" ]] || atomic_link "$old_current" "$temp/previous"
      atomic_link "$version_dir" "$temp/current"
      if [[ -n "$old_current" ]]; then mv -Tf "$temp/previous" "$PREVIOUS"; fi
      mv -Tf "$temp/current" "$CURRENT"
      current_changed=true
    fi
  fi

  if ! run_systemd; then
    if [[ "$current_changed" == true ]]; then restore_links "$old_current" "$old_previous"; fi
    "$SYSTEMCTL" daemon-reload >/dev/null 2>&1 || true
    if [[ -z "$old_current" ]]; then "$SYSTEMCTL" disable --now "$TIMER" >/dev/null 2>&1 || true; fi
    while IFS= read -r created; do rm -f "$created"; done <"$CREATED_UNITS"
    echo "systemd activation failed; prior add-on version was restored" >&2
    return 1
  fi
  if [[ "$action" == rollback ]]; then
    echo "Passive Home Networking add-on rolled back to $old_previous."
  else
    echo "Passive Home Networking add-on installed/updated: $CURRENT."
  fi
  echo "Only local host diagnostics and bounded kernel neighbour-cache observations are collected."
  echo "No router changes, network scans, packet captures, traffic/AP metrics, or fleet-agent installation changes were made."
}

main "$@"
