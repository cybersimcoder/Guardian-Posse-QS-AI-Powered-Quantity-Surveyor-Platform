#!/usr/bin/env bash
# run_gate.sh — runs the full verification gate and assembles a single JSON report.
#
# Static portability checks (this script) + runtime harness (abharness) → one report
# at build/gate-report.json. Honest scope: this proves the portability BOUNDARY and
# codec correctness on THIS host; it does NOT run on, or certify for, any RTOS.
#
# The static portability scans use ALLOWLISTS, not blacklists: the core may only pull
# in a tightly curated set of undefined symbols (the C-standard freestanding-required
# mem* helpers) and may only include freestanding headers. ANYTHING outside the
# allowlist fails the gate — so the "no heap/OS/libc dependency" claim is enforced,
# not merely spot-checked.
set -u
cd "$(dirname "$0")/.."
mkdir -p build

CXX="${CXX:-g++}"
STD="${STD:-c++17}"
INC="-Iinclude"
FS_FLAGS="-std=$STD $INC -O2 -ffreestanding -fno-exceptions -fno-rtti \
  -fno-threadsafe-statics -Wall -Wextra -Werror -pedantic-errors"

# Symbols the C standard requires even of a FREESTANDING implementation; an RTOS
# toolchain provides these. The compiler may emit calls to them. Everything else
# (malloc/free/new/printf/fopen/pthread/socket/…) is forbidden by exclusion.
SYMBOL_ALLOWLIST="memcpy memmove memset memcmp"
# Headers a freestanding C++ core is allowed to include.
INCLUDE_ALLOWLIST="cstdint cstddef"

pass='true'

# 0) Fail HARD if a required tool is missing — a skipped check must never read as pass.
for tool in "$CXX" nm grep python3; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "FATAL: required tool '$tool' not found; cannot run gate." >&2
    exit 2
  fi
done

# 1) Freestanding strict-conformance compile of the portability boundary. BOTH
#    OS-independent cores must compile under the strict flags: the reference codec
#    (abcodec) AND the freestanding edge gate (abgate).
FREESTANDING_OK=true
if ! $CXX $FS_FLAGS -c src/abcodec.cpp -o build/abcodec.fs.o 2> build/fs_compile.log; then
  FREESTANDING_OK=false
fi
if ! $CXX $FS_FLAGS -c src/abgate.cpp -o build/abgate.fs.o 2>> build/fs_compile.log; then
  FREESTANDING_OK=false
fi
if [ "$FREESTANDING_OK" = true ]; then
  FREESTANDING_DETAIL="abcodec + abgate compile with -ffreestanding -fno-exceptions -fno-rtti -Wall -Wextra -Werror -pedantic-errors"
else
  pass='false'
  FREESTANDING_DETAIL="freestanding compile FAILED (see build/fs_compile.log)"
fi

# 2) Undefined-symbol ALLOWLIST scan. Collect every undefined (U) symbol BOTH
#    freestanding objects reference; subtract the freestanding allowlist; anything
#    left fails. (abgate's crypto + math are injected vtables → indirect calls, so
#    it references no external symbols at all.)
NOHEAP_OK=false
if [ "$FREESTANDING_OK" = true ]; then
  UNDEF="$(nm -u -C build/abcodec.fs.o build/abgate.fs.o 2>/dev/null | sed -E 's/^[[:space:]]*U[[:space:]]+//' | grep -vE '^[^[:space:]]+\.fs\.o:?$' | grep -v '^$' | sort -u)"
  DISALLOWED=""
  while IFS= read -r sym; do
    [ -z "$sym" ] && continue
    allowed=false
    for a in $SYMBOL_ALLOWLIST; do [ "$sym" = "$a" ] && allowed=true; done
    [ "$allowed" = false ] && DISALLOWED="$DISALLOWED $sym"
  done <<< "$UNDEF"
  DISALLOWED="$(echo "$DISALLOWED" | xargs 2>/dev/null || true)"
  if [ -z "$DISALLOWED" ]; then
    NOHEAP_OK=true
    FOUND="$(echo "$UNDEF" | xargs 2>/dev/null || true)"
    [ -z "$FOUND" ] && FOUND="none"
    NOHEAP_DETAIL="no undefined symbols outside the freestanding allowlist ($SYMBOL_ALLOWLIST); objects reference: $FOUND"
  else
    pass='false'
    NOHEAP_DETAIL="forbidden undefined symbol(s) outside allowlist: $DISALLOWED"
  fi
else
  pass='false'
  NOHEAP_DETAIL="skipped: freestanding object not built"
fi

# 3) Header ALLOWLIST scan. Every angle-bracket include in EITHER core must be in
#    the freestanding allowlist; any other (incl. <cstring>, <cstdlib>, <vector>,
#    <cmath>, OS headers, …) fails.
INCS="$(grep -hoE '#include[[:space:]]*<[^>]+>' \
  src/abcodec.cpp include/abcodec/abcodec.hpp \
  src/abgate.cpp include/abgate/abgate.hpp \
  | sed -E 's/.*<([^>]+)>.*/\1/' | sort -u)"
BAD_INC=""
while IFS= read -r inc; do
  [ -z "$inc" ] && continue
  allowed=false
  for a in $INCLUDE_ALLOWLIST; do [ "$inc" = "$a" ] && allowed=true; done
  [ "$allowed" = false ] && BAD_INC="$BAD_INC $inc"
done <<< "$INCS"
BAD_INC="$(echo "$BAD_INC" | xargs 2>/dev/null || true)"
FOUND_INC="$(echo "$INCS" | sed 's/^/</; s/$/>/' | xargs 2>/dev/null || true)"
if [ -z "$BAD_INC" ]; then
  NOOS_OK=true
  NOOS_DETAIL="only freestanding headers (allowlist: $INCLUDE_ALLOWLIST); cores include: $FOUND_INC"
else
  NOOS_OK=false
  pass='false'
  NOOS_DETAIL="forbidden header(s) outside allowlist: $BAD_INC"
fi

# 4) Build + run the hosted harness (correctness + runtime portability).
HOSTED_FLAGS="-std=$STD $INC -O2 -Wall -Wextra -Werror -pedantic-errors"
HARNESS_BUILD_OK=true
if ! $CXX $HOSTED_FLAGS -c src/abcodec.cpp -o build/abcodec.o 2> build/host_compile.log; then
  HARNESS_BUILD_OK=false; pass='false'
fi
if [ "$HARNESS_BUILD_OK" = true ] && ! $CXX $HOSTED_FLAGS -c src/abgate.cpp -o build/abgate.o 2>> build/host_compile.log; then
  HARNESS_BUILD_OK=false; pass='false'
fi
if [ "$HARNESS_BUILD_OK" = true ] && ! $CXX $HOSTED_FLAGS harness/harness_main.cpp build/abcodec.o build/abgate.o -o build/abharness 2>> build/host_compile.log; then
  HARNESS_BUILD_OK=false; pass='false'
fi

HARNESS_RC=1
if [ "$HARNESS_BUILD_OK" = true ]; then
  ./build/abharness > build/harness.json 2> build/harness.err.log
  HARNESS_RC=$?
  [ $HARNESS_RC -ne 0 ] && pass='false'
else
  echo '{"harness":"abcodec-harness","gates":{"correctness":{"total":0,"failed":0,"checks":[]},"portability_runtime":{"total":0,"failed":0,"checks":[]}},"harnessOverall":"fail"}' > build/harness.json
fi

# 5) Assemble the final report.
python3 tools/assemble_report.py \
  --freestanding-ok "$FREESTANDING_OK" --freestanding-detail "$FREESTANDING_DETAIL" \
  --noheap-ok "$NOHEAP_OK" --noheap-detail "$NOHEAP_DETAIL" \
  --noos-ok "$NOOS_OK" --noos-detail "$NOOS_DETAIL" \
  --harness-rc "$HARNESS_RC" \
  --harness-json build/harness.json \
  --overall "$pass" \
  --out build/gate-report.json

# 6) Publish the report to the web app as committed data (eliminates copy-drift).
#    Skip silently if the web data dir is absent (e.g. harness used standalone).
WEB_DATA="${WEB_DATA:-../../artifacts/atombeam-grid/src/data}"
if [ -d "$WEB_DATA" ]; then
  cp build/gate-report.json "$WEB_DATA/gate-report.generated.json"
fi

echo
if [ "$pass" = true ]; then
  echo "GATE: PASS  -> build/gate-report.json"
  exit 0
else
  echo "GATE: FAIL  -> build/gate-report.json"
  exit 1
fi
