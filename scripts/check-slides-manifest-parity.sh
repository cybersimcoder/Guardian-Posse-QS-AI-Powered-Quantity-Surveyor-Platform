#!/usr/bin/env bash
# check-slides-manifest-parity.sh
#
# Task #932 — Catch a mismatch between slides-manifest.json entries and actual
# slide files before the deck ships.
#
# For each slide deck artifact, this script:
#   1. Reads slides-manifest.json and extracts the declared filepath for each slide.
#   2. Checks that each declared file actually exists on disk.
#   3. Checks that every .tsx file in the slides directory has a manifest entry
#      pointing to it (no orphan files).
#
# Exit 0 = all decks consistent · Exit 1 = at least one mismatch found

set -euo pipefail

GREEN="\033[0;32m"; RED="\033[0;31m"; YELLOW="\033[0;33m"; RESET="\033[0m"
PASS=0; FAIL=0

# ── Deck definitions: "manifest_path  slides_dir  artifact_name" ─────────────
DECKS=(
  "artifacts/gp-executive-briefing/src/data/slides-manifest.json  artifacts/gp-executive-briefing/src/pages/slides  GP Executive Briefing"
  "artifacts/gp-platform-tech-brief/src/data/slides-manifest.json  artifacts/gp-platform-tech-brief/src/pages/slides  GP Platform Tech Brief"
)

check_deck() {
  local manifest="$1"
  local slides_dir="$2"
  local name="$3"

  echo "── $name ──────────────────────────────────────────"

  if [ ! -f "$manifest" ]; then
    echo -e "${RED}  ❌ FAIL${RESET}  manifest not found: $manifest"
    FAIL=$((FAIL+1))
    return
  fi

  # Extract declared filepaths from manifest (handles both list and {slides:[...]} shapes)
  local declared
  declared=$(python3 - "$manifest" <<'PYEOF'
import sys, json, pathlib
with open(sys.argv[1]) as f:
    d = json.load(f)
slides = d if isinstance(d, list) else d.get("slides", [])
for s in slides:
    fp = s.get("filepath") or s.get("file") or ""
    if fp:
        print(fp)
PYEOF
  )

  local deck_fail=0

  # 1. Check every declared file exists
  while IFS= read -r fp; do
    [ -z "$fp" ] && continue
    # fp may be relative to artifact root (e.g. "src/pages/slides/Slide1.tsx")
    # or absolute-ish ("artifacts/gp-executive-briefing/src/pages/slides/Slide1.tsx")
    # Resolve relative to artifact root
    local artifact_root
    artifact_root=$(dirname "$(dirname "$(dirname "$manifest")")")
    local abs_path
    if [[ "$fp" == /* ]] || [[ "$fp" == artifacts/* ]]; then
      abs_path="$fp"
    else
      abs_path="${artifact_root}/${fp}"
    fi

    if [ ! -f "$abs_path" ]; then
      echo -e "${RED}  ❌ FAIL${RESET}  manifest declares missing file: $fp"
      FAIL=$((FAIL+1))
      deck_fail=1
    fi
  done <<< "$declared"

  # 2. Check every slide .tsx in slides_dir has a manifest entry
  if [ -d "$slides_dir" ]; then
    while IFS= read -r slide_file; do
      [ -z "$slide_file" ] && continue
      local basename_only
      basename_only=$(basename "$slide_file")
      if ! echo "$declared" | grep -q "$basename_only"; then
        echo -e "${YELLOW}  ⚠️  ORPHAN${RESET}  slide file not in manifest: $slide_file"
        FAIL=$((FAIL+1))
        deck_fail=1
      fi
    done < <(find "$slides_dir" -name "*.tsx" 2>/dev/null | sort)
  fi

  # 3. Summary for this deck
  local count
  count=$(echo "$declared" | grep -c . || echo 0)
  if [ "$deck_fail" -eq 0 ]; then
    echo -e "${GREEN}  ✅ PASS${RESET}  $count slides declared — all present, no orphans"
    PASS=$((PASS+1))
  fi
}

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "  SLIDES MANIFEST PARITY CHECK"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

for deck_spec in "${DECKS[@]}"; do
  read -r manifest slides_dir name <<< "$deck_spec"
  check_deck "$manifest" "$slides_dir" "$name"
  echo ""
done

echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo -e "  ${GREEN}PASS: $PASS${RESET}   ${RED}FAIL: $FAIL${RESET}"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

if [ "$FAIL" -gt 0 ]; then
  echo -e "${RED}❌ Manifest parity check FAILED${RESET}"
  exit 1
else
  echo -e "${GREEN}✅ All slide decks consistent${RESET}"
  exit 0
fi
