#!/usr/bin/env bash
# ============================================================================
#  Drift test: canonical ARCS warning markers present in every domain Pi
#              target block inside the TypeScript route source
#
#  PURPOSE
#  -------
#  test-sovereign-pi-arcs-source-drift.sh covers the 7 SovereignPi Hardware
#  Series targets.  This companion test covers the four older domain Pi
#  targets (nuclear-dnd, doe-facility, ot-sensor, sfp-guardian) that also
#  carry ARCS self-certification blocks.  A regression in any of those targets
#  would otherwise be silent.
#
#  THREE CANONICAL MARKERS (must appear in each target block)
#  ----------------------------------------------------------
#    M1  "Hub unreachable"              — non-200 heartbeat warning
#    M2  "ARCS certification skipped"  — tail of that same warning line
#    M3  "--skip-arcs set"             — bypass advisory
#
#  TARGETS CHECKED (domain Pi scripts)
#  ------------------------------------
#    nuclear-dnd   — FAM-NDP GP-#1408–#1417  (NRC 10 CFR 835)
#    doe-facility  — FAM-DFI GP-#1418–#1427  (DOE Orders 473.3/420.1C)
#    ot-sensor     — FAM-DFI GP-#1419        (NERC CIP-007)
#    sfp-guardian  — FAM-NDP GP-#1408,#1412  (10 CFR 50.65)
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
#    bash scripts/offline/test-domain-pi-arcs-source-drift.sh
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

# 4 domain Pi targets
TARGETS=(
  "nuclear-dnd"
  "doe-facility"
  "ot-sensor"
  "sfp-guardian"
)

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
  else
    fail "$target: M1 'Hub unreachable' MISSING"
  fi

  # M2: ARCS certification skipped
  if grep -qF -- "$M2" <<< "$BLOCK"; then
    pass "$target: M2 'ARCS certification skipped' present"
  else
    fail "$target: M2 'ARCS certification skipped' MISSING"
  fi

  # M3: --skip-arcs set
  if grep -qF -- "$M3" <<< "$BLOCK"; then
    pass "$target: M3 '--skip-arcs set' present"
  else
    fail "$target: M3 '--skip-arcs set' MISSING"
  fi
done

# ── Global count guard ────────────────────────────────────────────────────────
# Each marker must appear at least 4 times in the domain target range
# (nuclear-dnd through sfp-guardian — before the arcs-certifier block).
# We extract only the domain section to avoid false positives from the
# SovereignPi targets that also carry these markers.
printf '\n--- Global occurrence counts (domain Pi section) ---\n'

# Extract lines between "nuclear-dnd" and "arcs-certifier" blocks
DOMAIN_SECTION="$(awk \
  'BEGIN { found=0 }
   /target === "nuclear-dnd"/ { found=1 }
   found && /target === "arcs-certifier"/ { found=0 }
   found { print }
  ' "$TS_SOURCE")"

for marker in "$M1" "$M2" "$M3"; do
  COUNT="$(printf '%s\n' "$DOMAIN_SECTION" | grep -cF -- "$marker" || true)"
  if [ "$COUNT" -ge 4 ]; then
    pass "Domain section: '$marker' appears ${COUNT}x (≥4 required)"
  else
    fail "Domain section: '$marker' appears only ${COUNT}x (need ≥4, one per domain Pi target)"
  fi
done

# ── arcs-certifier: hub-unreachable fallback drift check ─────────────────────
# The arcs-certifier Pi is a Node.js agent (not a bash script), so it uses
# a try/catch pattern instead of bash echo warnings.  The mandatory markers:
#   CERT_M1  "hub unreachable — silently skip, will retry"  (catch comment)
#   CERT_M2  "setInterval(announce, 30_000)"                (retry loop)
printf '\n--- arcs-certifier: hub-unreachable fallback (Node.js agent, task #553) ---\n'

CERT_M1="hub unreachable — silently skip, will retry"
CERT_M2="setInterval(announce, 30_000)"

CERT_BLOCK="$(awk \
  'BEGIN { found=0 }
   /target === "arcs-certifier"/ { found=1 }
   found && /target === "arcs-mesh-monitor"/ { found=0 }
   found { print }
  ' "$TS_SOURCE")"

if grep -qF -- "$CERT_M1" <<< "$CERT_BLOCK"; then
  pass "arcs-certifier: catch comment 'hub unreachable — silently skip, will retry' present"
else
  fail "arcs-certifier: catch comment 'hub unreachable — silently skip, will retry' MISSING"
fi

if grep -qF -- "$CERT_M2" <<< "$CERT_BLOCK"; then
  pass "arcs-certifier: setInterval(announce, 30_000) retry present"
else
  fail "arcs-certifier: setInterval(announce, 30_000) retry MISSING"
fi

# ── Summary ───────────────────────────────────────────────────────────────────
echo
printf 'Results: %d passed, %d failed\n' "$PASS" "$FAIL"
[ "$FAIL" -eq 0 ]
