#!/bin/sh
# Machine-checked proofs of the harness C code.
# Usage: proofs/run-proofs.sh [gate|epoch|codec|hash|key|roundtrip]  (default: all)
# Needs frama-c, alt-ergo, z3, cvc5 and cbmc. With nix, they are fetched for
# this run only and are not added to the project image.
set -eu
cd "$(dirname "$0")/.."
ONLY=${1:-}
PAR=${GP_PROOF_JOBS:-4}
if [ -z "${GP_PROOF_SHELL:-}" ] && ! command -v frama-c >/dev/null 2>&1; then
  command -v nix-shell >/dev/null 2>&1 || { echo "frama-c not found and nix unavailable" >&2; exit 2; }
  exec nix-shell -p framac alt-ergo why3 z3 cvc5 cbmc --run "GP_PROOF_SHELL=1 sh proofs/run-proofs.sh $ONLY"
fi
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
export HOME="$WORK"
why3 config detect >/dev/null 2>&1

wanted() { [ -z "$ONLY" ] || [ "$ONLY" = "$1" ]; }

# wp <name> <frama-c arguments>: fails unless every obligation is proved.
wp() {
  name=$1; shift
  wanted "$name" || return 0
  frama-c "$@" \
    -wp -wp-rte -wp-split -wp-auto wp:split,wp:bitrange \
    -wp-prover alt-ergo,z3,cvc5 -wp-timeout 30 -wp-par "$PAR" >"$WORK/$name.log" 2>&1 || { cat "$WORK/$name.log"; exit 1; }
  line=$(grep -E 'Proved goals:' "$WORK/$name.log") || { cat "$WORK/$name.log"; exit 1; }
  echo "$name: $line"
  done_n=$(echo "$line" | sed -E 's/.*: *([0-9]+) *\/ *([0-9]+).*/\1/')
  all_n=$(echo "$line" | sed -E 's/.*: *([0-9]+) *\/ *([0-9]+).*/\2/')
  if [ "$done_n" != "$all_n" ] || [ "$all_n" = 0 ]; then
    grep -E 'Timeout|Unknown|Failed|Stronger' "$WORK/$name.log" >&2; exit 1
  fi
}

TRUSTED='-cpp-extra-args=-Iinclude -include proofs/gp_trusted.h'
wp gate  "$TRUSTED" src/gp_governance.c
wp epoch "$TRUSTED" proofs/epoch_properties.c -wp-fct no_recovery
# Codec and hash: memory safety, termination; no trusted assumptions of ours.
wp codec -cpp-extra-args=-Iinclude src/gp_nc2.c -warn-signed-overflow
wp hash  -cpp-extra-args=-Iinclude src/gp_sha256.c

# cbmc_run <name> <cbmc arguments>: exhaustive only up to the stated bounds.
cbmc_run() {
  name=$1; shift
  wanted "$name" || return 0
  cbmc -Iinclude "$@" --unwinding-assertions --bounds-check --pointer-check >"$WORK/$name.log" 2>&1 ||
    { tail -30 "$WORK/$name.log"; exit 1; }
  grep -q 'VERIFICATION SUCCESSFUL' "$WORK/$name.log" || { tail -30 "$WORK/$name.log"; exit 1; }
  echo "$name: $(grep -E '^\*\* [0-9]+ of [0-9]+ failed' "$WORK/$name.log")"
}
cbmc_run key proofs/cbmc_key_gate.c src/gp_sha256.c --unwind 90
cbmc_run roundtrip proofs/cbmc_nc2_roundtrip.c src/gp_nc2.c -DGP_RT_MAX=6 \
  --unwind 8 --unwindset gp_nc2_encode.0:32769
