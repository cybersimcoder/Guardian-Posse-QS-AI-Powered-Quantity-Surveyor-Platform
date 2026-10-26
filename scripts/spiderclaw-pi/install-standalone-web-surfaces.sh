#!/usr/bin/env bash
# Map the current standalone archive's required static assets onto nginx's
# stable PI1 URLs. Output only endpoints whose included assets were installed.
set -euo pipefail

WEB_SOURCE="${1:-}"
WEB_ROOT="${2:-}"
[ -n "$WEB_SOURCE" ] && [ -n "$WEB_ROOT" ] || {
  echo "Usage: install-standalone-web-surfaces.sh WEB_SOURCE WEB_ROOT" >&2
  exit 2
}
[ -d "$WEB_SOURCE" ] || {
  echo "Standalone web source is missing: $WEB_SOURCE" >&2
  exit 1
}

install_surface() {
  local source="$1" destination="$2" endpoint="$3" staging backup
  [ -d "$source" ] || return 0
  [ -s "$source/index.html" ] || {
    echo "Included standalone web surface has no non-empty index.html: $source" >&2
    return 1
  }
  mkdir -p "$WEB_ROOT"
  staging="${destination}.stage.$$"
  backup="${destination}.previous.$$"
  rm -rf "$staging" "$backup"
  mkdir -p "$staging"
  cp -a "$source"/. "$staging"/
  if [ -e "$destination" ]; then
    mv "$destination" "$backup"
  fi
  if mv "$staging" "$destination"; then
    rm -rf "$backup"
  else
    [ ! -e "$backup" ] || mv "$backup" "$destination"
    rm -rf "$staging"
    return 1
  fi
  printf '%s\n' "$endpoint"
}

if [ -d "$WEB_SOURCE/guardian-qs" ]; then
  install_surface "$WEB_SOURCE/guardian-qs" "$WEB_ROOT/guardian-qs" "/" || exit 1
fi

GRID_SOURCE=""
if [ -d "$WEB_SOURCE/guardianposse-grid" ]; then
  GRID_SOURCE="$WEB_SOURCE/guardianposse-grid"
elif [ -d "$WEB_SOURCE/guardianposse-grid" ]; then
  GRID_SOURCE="$WEB_SOURCE/guardianposse-grid"
fi
if [ -n "$GRID_SOURCE" ]; then
  install_surface "$GRID_SOURCE" "$WEB_ROOT/guardianposse-grid" "/guardianposse-grid/" || exit 1
fi