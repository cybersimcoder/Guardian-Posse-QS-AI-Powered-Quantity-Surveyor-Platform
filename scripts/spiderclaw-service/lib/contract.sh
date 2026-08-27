#!/usr/bin/env bash
# Shared contract; source only from a fail-closed bash caller.
SC_NAME="spiderclaw"
sc_die() { printf 'spiderclaw-service: ERROR: %s\n' "$*" >&2; exit 1; }
sc_note() { printf 'spiderclaw-service: %s\n' "$*"; }
sc_run() {
  if [ "${SPIDERCLAW_DRY_RUN:-0}" = 1 ]; then printf '+ '; printf '%q ' "$@"; printf '\n'; return 0; fi
  "$@"
}
sc_init_paths() {
  SC_PLATFORM="${SPIDERCLAW_PLATFORM:-}"
  if [ -z "$SC_PLATFORM" ]; then
    case "$(uname -s)" in Linux) SC_PLATFORM=linux;; Darwin) SC_PLATFORM=macos;; *) SC_PLATFORM=unknown;; esac
  fi
  SC_ARCH="${SPIDERCLAW_ARCH:-$(uname -m)}"
  SC_PORT="${SPIDERCLAW_PORT:-8080}"
  case "$SC_PORT" in *[!0-9]*|'') sc_die "SPIDERCLAW_PORT must be numeric";; esac
  [ "$SC_PORT" -gt 0 ] 2>/dev/null && [ "$SC_PORT" -lt 65536 ] 2>/dev/null || sc_die "SPIDERCLAW_PORT must be 1..65535"
  case "$SC_PLATFORM" in
    linux) SC_ROOT="${SPIDERCLAW_SERVICE_ROOT:-/}"; SC_CONFIG="${SC_ROOT%/}/etc/spiderclaw"; SC_STATE="${SC_ROOT%/}/var/lib/spiderclaw"; SC_LOG="${SC_ROOT%/}/var/log/spiderclaw"; SC_INSTALL="${SPIDERCLAW_INSTALL_DIR:-${SC_ROOT%/}/opt/spiderclaw}"; SC_UNIT="${SC_ROOT%/}/etc/systemd/system/spiderclaw.service";;
    macos) SC_ROOT="${SPIDERCLAW_SERVICE_ROOT:-/}"; SC_CONFIG="${SC_ROOT%/}/Library/Application Support/SpiderClaw"; SC_STATE="${SC_ROOT%/}/Library/Application Support/SpiderClaw/state"; SC_LOG="${SC_ROOT%/}/Library/Logs/SpiderClaw"; SC_INSTALL="${SPIDERCLAW_INSTALL_DIR:-${SC_ROOT%/}/Library/Application Support/SpiderClaw/runtime}"; SC_UNIT="${SC_ROOT%/}/Library/LaunchDaemons/com.guardianposse.spiderclaw.plist";;
    *) SC_ROOT="${SPIDERCLAW_SERVICE_ROOT:-/}";;
  esac
  SC_EXECUTABLE="${SPIDERCLAW_EXECUTABLE:-$SC_INSTALL/run-api.sh}"
}
sc_require_target() {
  case "$SC_PLATFORM:$SC_ARCH" in
    linux:x86_64|linux:amd64|linux:aarch64|linux:arm64|macos:arm64|macos:aarch64) ;;
    linux:*) sc_die "unsupported Linux architecture '$SC_ARCH' (supported: x64, arm64)" ;;
    macos:*) sc_die "unsupported macOS architecture '$SC_ARCH' (Apple Silicon arm64 required)" ;;
    *) sc_die "unsupported platform '$SC_PLATFORM'" ;;
  esac
}
sc_require_runtime() { [ -x "$SC_EXECUTABLE" ] || sc_die "runtime executable is absent or not executable: $SC_EXECUTABLE"; }
sc_mkdirs() { sc_run mkdir -p "$SC_CONFIG" "$SC_STATE" "$SC_LOG"; }
sc_readiness() {
  local api=false ollama=false model=false model_name="${AI_LOCAL_MODEL:-${SPIDERCLAW_MODEL:-}}"
  command -v curl >/dev/null 2>&1 && curl -fsS --connect-timeout 2 --max-time 3 "http://127.0.0.1:${SC_PORT}/health" >/dev/null 2>&1 && api=true
  command -v curl >/dev/null 2>&1 && curl -fsS --connect-timeout 2 --max-time 3 http://127.0.0.1:11434/api/version >/dev/null 2>&1 && ollama=true
  if [ "$ollama" = true ] && [ -n "$model_name" ] && command -v ollama >/dev/null 2>&1; then
    ollama list 2>/dev/null | awk 'NR>1 {print $1}' | grep -Fxq "$model_name" && model=true
  fi
  printf '{"service":"%s","apiReady":%s,"ollamaReady":%s,"modelReady":%s,"ready":%s,"model":%s}\n' \
    "$SC_NAME" "$api" "$ollama" "$model" "$([ "$api" = true ] && [ "$ollama" = true ] && [ "$model" = true ] && printf true || printf false)" \
    "$(printf '%s' "${model_name:-}" | sed 's/\\/\\\\/g;s/"/\\"/g;s/^/"/;s/$/"/')"
  [ "$api" = true ] && [ "$ollama" = true ] && [ "$model" = true ]
}