#!/usr/bin/env bash
# A user LaunchAgent is not guaranteed privacy permission to read scripts or
# its working directory under these macOS protected folders, even if Terminal
# can read them. This is a path preflight, not a complete launchd readiness test.
gp_mac_hub_autostart_path_guard() {
  local root="${1:-}" user_home="${2:-}"
  if [[ -z "$root" || -z "$user_home" ]]; then
    echo "Hub autostart path and user home must be specified." >&2
    return 1
  fi

  case "$root" in
    "$user_home"/Downloads|"$user_home"/Downloads/*|\
    "$user_home"/Documents|"$user_home"/Documents/*|\
    "$user_home"/Desktop|"$user_home"/Desktop/*|\
    "$user_home"/Library/Mobile\ Documents|"$user_home"/Library/Mobile\ Documents/*|\
    "$user_home"/Library/CloudStorage|"$user_home"/Library/CloudStorage/*)
      echo "Hub autostart blocked: macOS may deny LaunchAgents access to the installation at $root." >&2
      echo "Keep a backup of the entire installation and its local state, then move it to an owner-controlled folder outside Downloads, Documents, Desktop, and cloud-synced folders." >&2
      echo "Re-run the installer from the new location to update its absolute launchd paths; verify local state and startup before deleting the old copy." >&2
      echo "Changing executable permissions or disabling macOS privacy protections is not a remedy." >&2
      return 1 ;;
  esac
}