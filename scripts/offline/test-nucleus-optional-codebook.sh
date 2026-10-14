#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
snippet="$(sed -n '/^_DEFAULT_NUCLEUS_CODEBOOK=/,/^_API_BASE=/p' "$REPO_ROOT/scripts/offline/start.sh" | sed '$d')"
[ -n "$snippet" ] || { echo "Nucleus codebook startup guard missing" >&2; exit 1; }

scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT
mkdir -p "$scratch/.nucleus"

# Default missing artifact is optional only when there is no approval pin.
result="$(REPO_ROOT="$scratch" NUCLEUS_CODEBOOK_PATH="" NUCLEUS_CODEBOOK_APPROVED_DIGEST="" \
  bash -c "$snippet"$'\n''printf "codebook=%s" "$_NUCLEUS_CODEBOOK"')"
[ "$result" = "codebook=" ]

# Neither an approved artifact nor a custom configured path can disappear
# without stopping startup.
if REPO_ROOT="$scratch" NUCLEUS_CODEBOOK_PATH="" NUCLEUS_CODEBOOK_APPROVED_DIGEST="approved" \
  bash -c "$snippet" >/dev/null 2>&1; then
  echo "Missing approved codebook was accepted" >&2
  exit 1
fi
if REPO_ROOT="$scratch" NUCLEUS_CODEBOOK_PATH="$scratch/other.json" \
  NUCLEUS_CODEBOOK_APPROVED_DIGEST="" bash -c "$snippet" >/dev/null 2>&1; then
  echo "Missing custom codebook was accepted" >&2
  exit 1
fi

printf '{}\n' > "$scratch/.nucleus/codebook.json"
result="$(REPO_ROOT="$scratch" NUCLEUS_CODEBOOK_PATH="$scratch/.nucleus/codebook.json" \
  NUCLEUS_CODEBOOK_APPROVED_DIGEST="approved" \
  bash -c "$snippet"$'\n''printf "codebook=%s" "$_NUCLEUS_CODEBOOK"')"
[ "$result" = "codebook=$scratch/.nucleus/codebook.json" ]
echo "Nucleus optional-codebook startup guard: PASS"