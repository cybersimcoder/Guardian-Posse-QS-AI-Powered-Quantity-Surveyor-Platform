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
#  of the known SovereignPi targets.  A drift between the route source and
#  the fixture would otherwise leave a silent gap.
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
#  DYNAMIC TARGET RECONCILIATION
#  ------------------------------
#  The TARGETS array below is the authoritative list for this test.  On
#  every run the script also scans the TypeScript source for all targets
#  that appear inside the "SovereignPi Hardware Series" section.  If the
#  two lists differ — a new target was added to the source without updating
#  TARGETS, or a stale entry was left in TARGETS after removal from the
#  source — the reconciliation step fails before any marker checks run.
#
#  To add a new SovereignPi target:
#    1.  Add the target block (with all three ARCS markers) to kojie-hub.ts
#    2.  Add the target's slug to the TARGETS array below
#    Both steps must land together or this test will fail.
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

# ── Authoritative TARGETS array ───────────────────────────────────────────────
# 14 SovereignPi targets (GP-#1847–#1853 + later service/domain Pi targets).
# Keep this list in sync with the "SovereignPi Hardware Series" section of
# kojie-hub.ts.  The reconciliation block below will catch any mismatch.
TARGETS=(
  "fpe-harvest-pi"
  "gp-hub-pi"
  "mint-pi"
  "pentest-pi-elite"
  "pcm-signal-pi"
  "postquantum-pi"
  "cmmc-pi"
  "guardian-qs-pi"
  "sacl-intelligence-pi"
  "white-label-pi"
  "hipaa-wellness-pi"
  "verified-legal-pi"
  "personal-hub-networking-pi"
  "ghn-home-network"
)

# ── Dynamic target extraction from source ─────────────────────────────────────
# Scan kojie-hub.ts from the "SovereignPi Hardware Series" comment and collect
# every `} else if (target === "X")` target name that appears before the
# section ends (detected by the `const meshPort` line that opens the legacy
# pi1/pi2 handling).
SOURCE_TARGETS=()
while IFS= read -r name; do
  [[ -n "$name" ]] && SOURCE_TARGETS+=("$name")
done < <(awk '
  /── SovereignPi Hardware Series/ { in_section=1; next }
  in_section && /const meshPort/ { exit }
  in_section && /} else if \(target === "/ {
    s = $0
    sub(/.*target === "/, "", s)
    sub(/".*/, "", s)
    print s
  }
' "$TS_SOURCE")

if [ "${#SOURCE_TARGETS[@]}" -eq 0 ]; then
  printf ' FAIL Could not extract any SovereignPi targets from %s\n' "$TS_SOURCE" >&2
  exit 1
fi

# ── Reconciliation: TARGETS array vs. source ──────────────────────────────────
printf '\n--- SovereignPi target reconciliation ---\n'
printf '  Source has %d target(s):' "${#SOURCE_TARGETS[@]}"
for t in "${SOURCE_TARGETS[@]}"; do printf ' %s' "$t"; done
printf '\n'
printf '  TARGETS array has %d entry(ies):' "${#TARGETS[@]}"
for t in "${TARGETS[@]}"; do printf ' %s' "$t"; done
printf '\n'

declare -A src_map=()
for t in "${SOURCE_TARGETS[@]}"; do src_map["$t"]=1; done
declare -A tgt_map=()
for t in "${TARGETS[@]}"; do tgt_map["$t"]=1; done

reconcile_ok=true
for t in "${SOURCE_TARGETS[@]}"; do
  if [ -z "${tgt_map[$t]+x}" ]; then
    fail "Reconcile: '$t' found in source but MISSING from TARGETS array — add it to the drift test"
    reconcile_ok=false
  fi
done
for t in "${TARGETS[@]}"; do
  if [ -z "${src_map[$t]+x}" ]; then
    fail "Reconcile: '$t' is in TARGETS array but NOT found in source — stale entry or section moved"
    reconcile_ok=false
  fi
done
if $reconcile_ok; then
  pass "Reconcile: TARGETS array matches source (${#TARGETS[@]} targets)"
fi

SOURCE="$(cat "$TS_SOURCE")"

# Per-marker block-level counters: incremented for each SovereignPi target
# whose extracted block contains that marker.  Used by the global count guard
# below so the check is scoped to exactly the TARGETS blocks — not the full
# file (which would count domain-Pi markers too and skew the threshold).
_M1_BLOCK_COUNT=0
_M2_BLOCK_COUNT=0
_M3_BLOCK_COUNT=0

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
  # Use here-string (not printf|grep) to avoid SIGPIPE false-negatives under pipefail.
  if grep -qF -- "$M1" <<< "$BLOCK"; then
    pass "$target: M1 'Hub unreachable' present"
    _M1_BLOCK_COUNT=$((_M1_BLOCK_COUNT+1))
  else
    fail "$target: M1 'Hub unreachable' MISSING"
  fi

  # M2: ARCS certification skipped
  if grep -qF -- "$M2" <<< "$BLOCK"; then
    pass "$target: M2 'ARCS certification skipped' present"
    _M2_BLOCK_COUNT=$((_M2_BLOCK_COUNT+1))
  else
    fail "$target: M2 'ARCS certification skipped' MISSING"
  fi

  # M3: --skip-arcs set
  if grep -qF -- "$M3" <<< "$BLOCK"; then
    pass "$target: M3 '--skip-arcs set' present"
    _M3_BLOCK_COUNT=$((_M3_BLOCK_COUNT+1))
  else
    fail "$target: M3 '--skip-arcs set' MISSING"
  fi
done

# ── Global count guard ────────────────────────────────────────────────────────
# Verify every TARGETS entry had each marker in its own extracted block.
# We use the per-block counters accumulated above rather than grep-ing the
# whole source file; that approach is immune to markers appearing in
# domain-Pi or other non-SovereignPi sections (which would inflate the count
# without satisfying the per-target requirement).
NUM_TARGETS="${#TARGETS[@]}"
printf '\n--- Global block-coverage counts (threshold: %d, one per target) ---\n' "$NUM_TARGETS"

for marker_pair in "M1:$M1:$_M1_BLOCK_COUNT" "M2:$M2:$_M2_BLOCK_COUNT" "M3:$M3:$_M3_BLOCK_COUNT"; do
  _label="${marker_pair%%:*}"
  _rest="${marker_pair#*:}"
  _marker="${_rest%%:*}"
  _count="${_rest##*:}"
  if [ "$_count" -ge "$NUM_TARGETS" ]; then
    pass "Global ${_label}: '${_marker}' present in ${_count}/${NUM_TARGETS} target blocks"
  else
    fail "Global ${_label}: '${_marker}' found in only ${_count}/${NUM_TARGETS} target blocks (need all ${NUM_TARGETS})"
  fi
done

# ── Summary ───────────────────────────────────────────────────────────────────
echo
printf 'Results: %d passed, %d failed\n' "$PASS" "$FAIL"
[ "$FAIL" -eq 0 ]
