#!/usr/bin/env bash
# Focused content guard for the Letter I counsel-review portfolio draft.
set -euo pipefail

DOC="patent-filing/portfolio/LETTER-I-CYBERSECURITY-BY-DESIGN-GOVERNED-MULTI-AGENT-EVIDENCE-INSTALLER-ENFORCED-CONTINUOUS-POSTURE.md"
PASS=0
FAIL=0

ok() { printf '  OK  %s\n' "$1"; PASS=$((PASS + 1)); }
fail() { printf ' FAIL %s\n' "$1"; FAIL=$((FAIL + 1)); }

[[ -f "$DOC" ]] || { printf ' FAIL Missing %s\n' "$DOC"; exit 1; }

require() {
  local label="$1"
  local pattern="$2"
  if grep -Fqi -- "$pattern" "$DOC"; then ok "$label"; else fail "$label"; fi
}

require "claim-oriented title" "CYBERSECURITY-BY-DESIGN SYSTEM"
require "plain-language value line" "Value, in plain language"
require "filed #11 boundary" "#11 Verifiable Compliance Bundle"
require "filed #14 boundary" "#14 Safety-Floor Action Gate"
require "filed #15 boundary" "#15 Record-Replay-Evaluate"
require "preparing #55 boundary" "#55 PCEB"
require "preparing #67 boundary" "#67 FAM-PTR"
require "preparing #87 boundary" "#87 FCPR"
require "code-only PCLC boundary" "FAM-PCLC"
require "code-only GPGV boundary" "FAM-GPGV"
require "state machine" "State machine"
require "explicit fail states" "Explicit fail states"
require "receipt chain" "Receipt chain"
require "installer Pi enclave cycle" "Installer/Pi/enclave enforcement cycle"
require "alternative embodiments" "Alternative embodiments"
require "IP boundary" "Partner and IP boundary"
require "CMMC NIST disclaimer" "CMMC/NIST disclaimer"
require "preparation marker" "Patent application in preparation"
require "revision hedge" "may require revision"

printf '\nResults: %d passed, %d failed\n' "$PASS" "$FAIL"
[[ "$FAIL" -eq 0 ]]