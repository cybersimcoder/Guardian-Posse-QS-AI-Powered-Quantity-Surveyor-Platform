#!/usr/bin/env bash
# =============================================================================
#  pi-tier-config.sh — Canonical four-tier Pi deployment definitions
#
#  Source this file in installer and test scripts to get consistent tier
#  parameters without duplicating them:
#
#    source "$(dirname "$0")/pi-tier-config.sh"
#    pi_tier_config nuclear   # populates PI_TIER_* vars
#    echo "$PI_TIER_MODEL"    # deepseek-r1:7b
#
#  Tiers (BFS demo ladder — same installer, escalating security posture):
#
#    home        Home network — Guardian QS, lightweight local AI
#    enterprise  Enterprise LAN — PCM^RTOS governance overlay
#    ot          OT/Industrial — air-gapped, ENCLAVE_OFFLINE=1
#    nuclear     Nuclear DMZ — strictest isolation, WCET + SACP-CR required
#
#  Variables set by pi_tier_config <tier>:
#    PI_TIER             tier slug
#    PI_TIER_LABEL       human-readable label
#    PI_TIER_MODEL       Ollama model to pull
#    PI_TIER_WEB_APPS    space-separated list of web app slugs included
#    PI_TIER_ENCLAVE     1 = ENCLAVE_OFFLINE=1, 0 = not set
#    PI_TIER_SACP_REQ    1 = SACP-CR export is required before shipping
#    PI_TIER_ARC_THRESH  minimum ARCS score threshold (0-100)
#    PI_TIER_PORT        default service port
# =============================================================================

PI_TIERS="home enterprise ot nuclear"

pi_tier_config() {
  local tier="${1:-}"
  case "$tier" in
    home)
      PI_TIER="home"
      PI_TIER_LABEL="Home Network"
      PI_TIER_MODEL="llama3.2:3b"
      PI_TIER_WEB_APPS="guardian-qs"
      PI_TIER_ENCLAVE=0
      PI_TIER_SACP_REQ=0
      PI_TIER_ARC_THRESH=75
      PI_TIER_PORT=8080
      ;;
    enterprise)
      PI_TIER="enterprise"
      PI_TIER_LABEL="Enterprise LAN"
      PI_TIER_MODEL="llama3.1:8b"
      PI_TIER_WEB_APPS="guardian-qs guardianposse-grid"
      PI_TIER_ENCLAVE=0
      PI_TIER_SACP_REQ=0
      PI_TIER_ARC_THRESH=80
      PI_TIER_PORT=8080
      ;;
    ot)
      PI_TIER="ot"
      PI_TIER_LABEL="OT / Industrial"
      PI_TIER_MODEL="mistral:7b"
      PI_TIER_WEB_APPS="guardian-qs guardianposse-grid nuclear"
      PI_TIER_ENCLAVE=1
      PI_TIER_SACP_REQ=1
      PI_TIER_ARC_THRESH=85
      PI_TIER_PORT=8080
      ;;
    nuclear)
      PI_TIER="nuclear"
      PI_TIER_LABEL="Nuclear DMZ"
      PI_TIER_MODEL="deepseek-r1:7b"
      PI_TIER_WEB_APPS="guardian-qs guardianposse-grid nuclear verified-legal-ai"
      PI_TIER_ENCLAVE=1
      PI_TIER_SACP_REQ=1
      PI_TIER_ARC_THRESH=90
      PI_TIER_PORT=8080
      ;;
    *)
      printf 'pi-tier-config: unknown tier "%s"\n' "$tier" >&2
      printf 'Valid tiers: %s\n' "$PI_TIERS" >&2
      return 1
      ;;
  esac
}

# pi_tier_env_vars <tier>
# Prints the set of .env.offline KEY=VALUE lines specific to this tier.
# Callers can pipe this into an env file or source it.
pi_tier_env_vars() {
  pi_tier_config "$1"
  printf 'AI_LOCAL_MODEL=%s\n' "$PI_TIER_MODEL"
  if [ "$PI_TIER_ENCLAVE" = "1" ]; then
    printf 'ENCLAVE_OFFLINE=1\n'
    # USB mount roots for the air-gapped USB update watcher.
    # Raspberry Pi / Linux: removable media appears under /media (most distros)
    # and /mnt (manual/fstab mounts).  macOS uses /Volumes.
    _os="$(uname -s 2>/dev/null || echo Linux)"
    case "$_os" in
      Darwin) printf 'USB_MOUNT_ROOTS=/Volumes\n' ;;
      *)      printf 'USB_MOUNT_ROOTS=/media:/mnt\n' ;;
    esac
    unset _os
  fi
  printf 'GP_DEPLOY_TIER=%s\n' "$PI_TIER"
}
