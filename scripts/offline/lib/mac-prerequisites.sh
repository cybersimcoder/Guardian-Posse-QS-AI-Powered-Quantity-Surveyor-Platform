#!/usr/bin/env bash
# Shared macOS prerequisite provisioning. Source this file; PATH remains selected
# for the caller and its LaunchAgent. Never relink an existing global toolchain.

gp_mac_prereq_error() { printf 'ERROR: %s\n' "$*" >&2; return 1; }
gp_mac_prereq_step() { printf '[Mac prerequisites] %s\n' "$*"; }
gp_mac_installer_digest() { /usr/bin/shasum -a 256 "$1"; }

gp_mac_find_brew() {
  command -v brew 2>/dev/null && return 0
  local candidate
  for candidate in /opt/homebrew/bin/brew /usr/local/bin/brew; do
    if [ -x "$candidate" ]; then printf '%s\n' "$candidate"; return 0; fi
  done
  return 1
}

gp_mac_install_brew() {
  # Reviewed immutable upstream installer; TLS alone is not the byte binding.
  local commit=85d1a3fc80d8a63932f632aca8f787de11d14a64
  local expected=5f333bbe53bc490e51e7ccb1df8779b3dd6ee73a1a7379efda216edb08ccb148
  local staging actual status
  staging="$(mktemp -d "${TMPDIR:-/tmp}/gp-homebrew.XXXXXX")" || return 1
  if ! curl --fail --show-error --silent --location --proto '=https' --proto-redir '=https' --tlsv1.2 \
    --connect-timeout 20 --max-time 180 \
    "https://raw.githubusercontent.com/Homebrew/install/$commit/install.sh" \
    --output "$staging/install.sh"; then
    rm -rf "$staging"
    gp_mac_prereq_error "Homebrew installer download failed; rerun the same installer to resume."
    return 1
  fi
  actual="$(gp_mac_installer_digest "$staging/install.sh")" || { rm -rf "$staging"; return 1; }
  if [ "${actual%% *}" != "$expected" ]; then
    rm -rf "$staging"
    gp_mac_prereq_error "Homebrew installer checksum mismatch; nothing downloaded will execute."
    return 1
  fi
  gp_mac_prereq_step "Installing Homebrew; approve native administrator/Command Line Tools prompts if requested."
  # Do not pipe network responses into a shell or suppress native approval.
  if /bin/bash "$staging/install.sh"; then status=0; else status=$?; fi
  rm -rf "$staging"
  return "$status"
}

gp_mac_bootstrap_toolchain() {
  local offline="${1:-0}" check_only="${2:-0}" brew_path node_major pnpm_version node_prefix
  local tool_root selected staging
  [ "$(uname -s)" = Darwin ] || { gp_mac_prereq_error "Mac prerequisites require macOS."; return 1; }
  [ "$check_only" = 1 ] || [ "$(id -u)" != 0 ] ||
    { gp_mac_prereq_error "Run Mac installation as the regular installation operator, not sudo/root; native steps request approval when needed."; return 1; }
  case "$offline" in 0|1) ;; *) gp_mac_prereq_error "Invalid offline selection."; return 1 ;; esac
  # Also suppress Corepack network activation and workspace hooks on version probes.
  export COREPACK_ENABLE_NETWORK=0 NPM_CONFIG_IGNORE_PNPMFILE=true npm_config_ignore_pnpmfile=true
  if [ "$offline" = 1 ]; then
    export HOMEBREW_NO_AUTO_UPDATE=1 HOMEBREW_NO_INSTALL_FROM_API=1 HOMEBREW_NO_ANALYTICS=1
  fi
  if ! brew_path="$(gp_mac_find_brew)"; then
    [ "$check_only" != 1 ] || { gp_mac_prereq_error "Repair requires the existing Homebrew installation; provisioning is disabled."; return 1; }
    if [ "$offline" = 1 ]; then
      gp_mac_prereq_error "OFFLINE_CACHE_MISSING: Homebrew. Run prepare-mac-hub-offline.sh on this Mac while connected before disconnecting."
      return 1
    fi
    gp_mac_install_brew || return 1
    brew_path="$(gp_mac_find_brew)" || { gp_mac_prereq_error "Homebrew installation did not produce an executable."; return 1; }
  fi
  # Append, not prepend: an already qualified Node/pnpm pair keeps precedence.
  export PATH="$PATH:$(dirname "$brew_path")"
  _BREW_BIN="$(dirname "$brew_path")"
  gp_mac_prereq_step "Homebrew available."
  node_major=""
  if command -v node >/dev/null 2>&1; then
    node_major="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null)" || node_major=""
  fi
  case "$node_major" in ""|*[!0-9]*) node_major=0 ;; esac
  if [ "$node_major" -lt 22 ]; then
    node_prefix="$("$brew_path" --prefix node@22 2>/dev/null)" || node_prefix=""
    if [ -n "$node_prefix" ] && [ -x "$node_prefix/bin/node" ]; then
      gp_mac_prereq_step "Using the installed keg-only node@22; no Homebrew install or upgrade needed."
      export PATH="$node_prefix/bin:$PATH"
      node_major="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null)" || node_major=0
      case "$node_major" in ""|*[!0-9]*) node_major=0 ;; esac
    fi
  fi
  if [ "$node_major" -lt 22 ]; then
    [ "$check_only" != 1 ] || { gp_mac_prereq_error "Repair requires an existing qualified Node; provisioning is disabled."; return 1; }
    if [ "$offline" != 1 ]; then
      gp_mac_prereq_step "Installing missing qualified Node through the keg-only node@22 formula."
      "$brew_path" install node@22 || return 1
    fi
    node_prefix="$("$brew_path" --prefix node@22)" || return 1
    [ -x "$node_prefix/bin/node" ] || { gp_mac_prereq_error "OFFLINE_CACHE_MISSING: scoped Node 22. Run connected preparation first."; return 1; }
    export PATH="$node_prefix/bin:$PATH"
  fi
  node_major="$(node -p 'process.versions.node.split(".")[0]')" || return 1
  case "$node_major" in ""|*[!0-9]*) gp_mac_prereq_error "Selected Node reported an invalid version."; return 1 ;; esac
  [ "$node_major" -ge 22 ] || { gp_mac_prereq_error "Selected Node must be 22 or newer."; return 1; }
  pnpm_version=""
  if command -v pnpm >/dev/null 2>&1; then pnpm_version="$(pnpm --version 2>/dev/null)" || pnpm_version=""; fi
  if [ "$pnpm_version" != 10.26.1 ]; then
    [ "$check_only" != 1 ] || { gp_mac_prereq_error "Repair requires the existing pinned pnpm; provisioning is disabled."; return 1; }
    tool_root="$HOME/Library/Application Support/GuardianPosse/toolchains"
    selected="$tool_root/pnpm-10.26.1"
    [ ! -L "$tool_root" ] && [ ! -L "$selected" ] ||
      { gp_mac_prereq_error "Refusing a symlinked managed toolchain directory."; return 1; }
    if [ ! -e "$selected" ]; then
      mkdir -p "$tool_root" || return 1
      staging="$(mktemp -d "$tool_root/.pnpm-10.26.1.XXXXXX")" || return 1
      gp_mac_prereq_step "Provisioning pinned pnpm 10.26.1 in a user-scoped directory (offline=$offline)."
      # pnpm's distribution is self-contained. No global npm install or Corepack activation.
      local -a npm_args
      npm_args=(install --prefix "$staging" --ignore-scripts --no-audit --no-fund --package-lock=false)
      [ "$offline" != 1 ] || npm_args+=(--offline)
      if ! npm "${npm_args[@]}" pnpm@10.26.1; then
        rm -rf "$staging"
        gp_mac_prereq_error "Pinned pnpm provisioning failed. Offline mode needs the cache produced by connected preparation."
        return 1
      fi
      pnpm_version="$("$staging/node_modules/.bin/pnpm" --version)" || pnpm_version=""
      if [ "$pnpm_version" != 10.26.1 ]; then
        rm -rf "$staging"
        gp_mac_prereq_error "Provisioned pnpm did not verify as 10.26.1."
        return 1
      fi
      # Atomic reservation prevents a second installer from overwriting a selected pair.
      if ! mkdir "$selected"; then rm -rf "$staging"; return 1; fi
      if ! mv "$staging/node_modules" "$selected/"; then
        rm -rf "$staging"
        gp_mac_prereq_error "Toolchain staging failed; preserve and inspect $selected before retrying."
        return 1
      fi
      rm -rf "$staging"
    fi
    [ -x "$selected/node_modules/.bin/pnpm" ] || { gp_mac_prereq_error "Managed pnpm directory is incomplete; it will not be overwritten."; return 1; }
    export PATH="$selected/node_modules/.bin:$PATH"
  fi
  [ "$(pnpm --version)" = 10.26.1 ] || { gp_mac_prereq_error "Selected pnpm did not verify as 10.26.1."; return 1; }
  gp_mac_prereq_step "Selected $(node --version), pnpm $(pnpm --version). Existing global links and shell profiles were not changed."
}

gp_mac_ensure_build_tools() {
  local offline="${1:-0}" attempt
  if xcrun --find clang >/dev/null 2>&1 && xcrun --sdk macosx --show-sdk-path >/dev/null 2>&1; then return 0; fi
  if [ "$offline" = 1 ]; then
    gp_mac_prereq_error "OFFLINE_CACHE_MISSING: Apple Command Line Tools/SDK. Run connected preparation first."
    return 1
  fi
  gp_mac_prereq_step "Requesting Apple Command Line Tools. Approve the macOS installation dialog; waiting up to 20 minutes."
  xcode-select --install || {
    gp_mac_prereq_error "Apple could not start Command Line Tools installation; selected SDK needs administrator review."
    return 1
  }
  for ((attempt=0; attempt<240; attempt++)); do
    if xcrun --find clang >/dev/null 2>&1 && xcrun --sdk macosx --show-sdk-path >/dev/null 2>&1; then return 0; fi
    sleep 5
  done
  gp_mac_prereq_error "Apple installation has not completed. Approve/complete its dialog, then rerun the same command to resume."
  return 1
}
