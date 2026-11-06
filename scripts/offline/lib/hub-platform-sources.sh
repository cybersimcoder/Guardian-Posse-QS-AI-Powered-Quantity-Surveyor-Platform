#!/usr/bin/env bash
# Read-only full-platform source preflight. Never sources customer configuration.
gp_hub_require_platform_sources() {
  local root="$1" app item
  local apps=(
    guardian-qs forward-plan-engine bfs-recruiter-guide-reference guardianposse-grid guardian-crm
    verified-legal-ai ai-governance-evidence kojie-tools kojie-talent-scout
    sovereign-wl-composer lsoa-desktop-agent autospec
  )
  if [ ! -d "$root/artifacts" ] || [ -L "$root/artifacts" ]; then
    echo "ERROR: full-platform artifact directory is missing or linked; preserve this checkout." >&2
    return 1
  fi
  for app in "${apps[@]}"; do
    if [ ! -d "$root/artifacts/$app" ] || [ -L "$root/artifacts/$app" ]; then
      echo "ERROR: full-platform source missing or linked: $app. No application may be silently omitted." >&2
      return 1
    fi
    for item in package.json index.html vite.config.ts; do
      if [ ! -f "$root/artifacts/$app/$item" ] || [ -L "$root/artifacts/$app/$item" ]; then
        echo "ERROR: full-platform source missing or linked: $app/$item. Obtain a complete reviewed checkout." >&2
        return 1
      fi
    done
    if [ ! -d "$root/artifacts/$app/src" ] || [ -L "$root/artifacts/$app/src" ]; then
      echo "ERROR: full-platform source missing or linked: $app/src. Obtain a complete reviewed checkout." >&2
      return 1
    fi
  done
  echo "FULL_PLATFORM_SOURCE_PRESENT 12 (source presence only; not build or native acceptance)"
}
