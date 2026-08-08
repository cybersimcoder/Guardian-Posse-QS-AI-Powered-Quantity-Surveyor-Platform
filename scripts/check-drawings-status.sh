#!/usr/bin/env bash
# check-drawings-status.sh
# Scans all patent-filing/applications/*.md files and reports any that still
# have an open "[ ] PART B drawings drafted" checkbox.
# Exits 1 if any open items are found (CI-friendly).

set -euo pipefail

# Allow APPS_DIR to be overridden via env var for isolated testing.
APPS_DIR="${APPS_DIR:-$(cd "$(dirname "$0")/../patent-filing/applications" && pwd)}"

if [[ ! -d "$APPS_DIR" ]]; then
  echo "ERROR: applications directory not found: $APPS_DIR" >&2
  exit 2
fi

mapfile -t open_files < <(
  grep -rl '\[ \] PART B drawings drafted' "$APPS_DIR"/*.md 2>/dev/null \
    | grep -v '_TEMPLATE\.md' \
    || true
)

if [[ ${#open_files[@]} -eq 0 ]]; then
  echo "✓ All applications have PART B drawings checked off."
  exit 0
fi

echo "✗ The following application(s) still have open PART B drawings:"
for f in "${open_files[@]}"; do
  # Print just the filename for readability
  echo "  $(basename "$f")"
  # Show the exact open line(s) for context
  grep -n '\[ \] PART B drawings drafted' "$f" | sed 's/^/    line /'
done
echo ""
echo "Total: ${#open_files[@]} application(s) with incomplete drawings."
exit 1
