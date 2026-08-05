#!/usr/bin/env bash
# ============================================================================
#  Drift test: canonical ARCS warning markers present in every SovereignPi
#              target block inside the TypeScript route source
#
#  PURPOSE
#  -------
#  test-sovereign-pi-arcs-warning.sh exercises the ARCS heartbeat block
#  behaviour using a bash fixture.  This companion test verifies that the
#  *actual* source in artifacts/api-server/src/routes/kojie-hub.ts still
#  contains the exact marker strings the fixture depends on, for every one
#  of the 7 SovereignPi targets.  A drift between the route source and the
#  fixture would otherwise leave a silent gap.
#
#  THREE CANONICAL MARKERS (must appear in each target block)
#  ----------------------------------------------------------
#    M1  "Hub unreachable"              — non-200 heartbeat warning
#    M2  "ARCS certification skipped"  — tail of that same warning line
#    M3  "--skip-arcs set"             — bypass advisory
#
#  TARGETS CHECKED (GP-#1847–#1853, SovereignPi Hardware Series)
#  --------------------------------------------------------------
#    fpe-harvest-pi, gp-hub-pi, mint-pi, pentest-pi-elite,
#    pcm-signal-pi,  postquantum-pi,  cmmc-pi
#
#  HOW IT WORKS
#  ------------
#  Rather than spinning up the API server, we read the raw TypeScript source
#  and locate each target's section.  We extract the text between the target
#  guard line and the next `} else if` / closing brace, then grep each
#  extracted block for the three markers.  This approach is fast, offline,
#  and catches the drift without any network dependency.
#
#  Usage:
#    bash scripts/offline/test-sovereign-pi-arcs-source-drift.sh
#    Exit code: 0 = all pass, non-zero = one or more failures.
# ============================================================================
set -euo pipefail

PASS=0; FAIL=0

pass() { printf '  OK  %s\n' "$1"; PASS=$((PASS+1)); }
fail() { printf ' FAIL %s\n' "$1"; FAIL=$((FAIL+1)); }

TS_SOURCE="artifacts/api-server/src/routes/kojie-hub.ts"

if [ ! -f "$TS_SOURCE" ]; then
  printf ' FAIL Source file not found: %s\n' "$TS_SOURCE" >&2
  exit 1
fi

# Canonical markers (must survive unchanged in the TypeScript source)
M1="Hub unreachable"
M2="ARCS certification skipped"
M3="--skip-arcs set"

# 7 SovereignPi targets (GP-#1847–#1853)
TARGETS=(
  "fpe-harvest-pi"
  "gp-hub-pi"
  "mint-pi"
  "pentest-pi-elite"
  "pcm-signal-pi"
  "postquantum-pi"
  "cmmc-pi"
)

SOURCE="$(cat "$TS_SOURCE")"

# For each target, extract the text of its block and check the three markers.
# Extraction strategy: from the line `target === "<name>"` to the next
# `} else if (target` or end-of-file, whichever comes first.
for target in "${TARGETS[@]}"; do
  printf '\n--- Target: %s ---\n' "$target"

  # Use awk to slice the block for this target
  BLOCK="$(awk \
    -v tgt="$target" \
    'BEGIN { found=0 }
     /target === "/ && index($0, tgt) > 0 { found=1 }
     found && /} else if \(target ===/ && index($0, tgt) == 0 { found=0 }
     found { print }
    ' "$TS_SOURCE")"

  if [ -z "$BLOCK" ]; then
    fail "$target: could not locate target block in $TS_SOURCE"
    continue
  fi

  # M1: Hub unreachable
  if printf '%s\n' "$BLOCK" | grep -qF -- "$M1"; then
    pass "$target: M1 'Hub unreachable' present"
  else
    fail "$target: M1 'Hub unreachable' MISSING"
  fi

  # M2: ARCS certification skipped
  if printf '%s\n' "$BLOCK" | grep -qF -- "$M2"; then
    pass "$target: M2 'ARCS certification skipped' present"
  else
    fail "$target: M2 'ARCS certification skipped' MISSING"
  fi

  # M3: --skip-arcs set
  if printf '%s\n' "$BLOCK" | grep -qF -- "$M3"; then
    pass "$target: M3 '--skip-arcs set' present"
  else
    fail "$target: M3 '--skip-arcs set' MISSING"
  fi
done

# ── Global count guard ────────────────────────────────────────────────────────
# Each marker must appear at least 7 times (once per target) to be sure no
# target was silently dropped.
printf '\n--- Global occurrence counts ---\n'

for marker in "$M1" "$M2" "$M3"; do
  COUNT="$(grep -cF -- "$marker" "$TS_SOURCE" || true)"
  if [ "$COUNT" -ge 7 ]; then
    pass "Global: '$marker' appears ${COUNT}x (≥7 required)"
  else
    fail "Global: '$marker' appears only ${COUNT}x in source (need ≥7, one per SovereignPi target)"
  fi
done

# ── Summary ───────────────────────────────────────────────────────────────────
echo
printf 'Results: %d passed, %d failed\n' "$PASS" "$FAIL"
[ "$FAIL" -eq 0 ]
