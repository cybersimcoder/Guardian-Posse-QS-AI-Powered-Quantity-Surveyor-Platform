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
# -fno-stack-protector: the freestanding boundary must NOT depend on the stack-smashing
# runtime (__stack_chk_fail/__stack_chk_guard). Some hardened host toolchains (e.g. the
# Nix gcc wrapper) inject -fstack-protector-strong by default; disabling it here keeps
# the "no OS/libc runtime dependency" claim honest rather than allowlisting that symbol.
FS_FLAGS="-std=$STD $INC -O2 -ffreestanding -fno-exceptions -fno-rtti \
  -fno-threadsafe-statics -fno-stack-protector -Wall -Wextra -Werror -pedantic-errors"

# Symbols the C standard requires even of a FREESTANDING implementation; an RTOS
# toolchain provides these. The compiler may emit calls to them. Everything else
# (malloc/free/new/printf/fopen/pthread/socket/…) is forbidden by exclusion.
SYMBOL_ALLOWLIST="memcpy memmove memset memcmp"
# Headers a freestanding C++ core is allowed to include.
INCLUDE_ALLOWLIST="cstdint cstddef"

pass='true'

# 0) Fail HARD if a required tool is missing — a skipped check must never read as pass.
for tool in "$CXX" nm grep python3 size readelf cmp; do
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
  FREESTANDING_DETAIL="abcodec + abgate compile with -ffreestanding -fno-exceptions -fno-rtti -fno-stack-protector -Wall -Wextra -Werror -pedantic-errors"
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

# 3b) Forward standard-conformance. BOTH cores must ALSO compile under a NEWER C++
#     standard with the same freestanding strict flags — proving the portability
#     boundary is not pinned to a single toolchain standard revision.
FWD_STD="c++20"
FWD_FLAGS="-std=$FWD_STD $INC -O2 -ffreestanding -fno-exceptions -fno-rtti \
  -fno-threadsafe-statics -fno-stack-protector -Wall -Wextra -Werror -pedantic-errors"
FWDSTD_OK=true
if ! $CXX $FWD_FLAGS -c src/abcodec.cpp -o build/abcodec.fwd.o 2> build/fwd_compile.log; then
  FWDSTD_OK=false
fi
if ! $CXX $FWD_FLAGS -c src/abgate.cpp -o build/abgate.fwd.o 2>> build/fwd_compile.log; then
  FWDSTD_OK=false
fi
if [ "$FWDSTD_OK" = true ]; then
  FWDSTD_DETAIL="abcodec + abgate also compile freestanding-strict under -std=$FWD_STD (boundary holds across -std=$STD and -std=$FWD_STD)"
else
  pass='false'
  FWDSTD_DETAIL="forward -std=$FWD_STD freestanding compile FAILED (see build/fwd_compile.log)"
fi

# 3c) Reproducible build. A second independent freestanding compile of each core must
#     be byte-identical to the first — deterministic object output, no embedded
#     timestamps/paths. Depends on the freestanding objects from step 1.
REPRO_OK=false
if [ "$FREESTANDING_OK" = true ]; then
  REPRO_BUILD_OK=true
  $CXX $FS_FLAGS -c src/abcodec.cpp -o build/abcodec.fs2.o 2>/dev/null || REPRO_BUILD_OK=false
  $CXX $FS_FLAGS -c src/abgate.cpp -o build/abgate.fs2.o 2>/dev/null || REPRO_BUILD_OK=false
  if [ "$REPRO_BUILD_OK" = true ] \
     && cmp -s build/abcodec.fs.o build/abcodec.fs2.o \
     && cmp -s build/abgate.fs.o build/abgate.fs2.o; then
    REPRO_OK=true
    REPRO_DETAIL="two independent same-host freestanding compiles of each core are byte-identical (deterministic recompilation on this build host; not a cross-rebuilder reproducibility claim)"
  else
    pass='false'
    REPRO_DETAIL="freestanding object output is NOT byte-identical across recompiles"
  fi
else
  pass='false'
  REPRO_DETAIL="skipped: freestanding object not built"
fi

# 3d) Zero mutable global state. The freestanding objects must carry NO .data and NO
#     .bss — no mutable globals, no dependency on a runtime zero-init (.bss) segment.
#     Report the ACTUAL section sizes measured by `size` (host x86-64 .text).
ZEROGS_OK=false
if [ "$FREESTANDING_OK" = true ]; then
  SIZE_OUT="$(size build/abcodec.fs.o build/abgate.fs.o 2>/dev/null)"
  SUM_DATA="$(echo "$SIZE_OUT" | awk 'NR>1{d+=$2} END{print d+0}')"
  SUM_BSS="$(echo "$SIZE_OUT" | awk 'NR>1{b+=$3} END{print b+0}')"
  TEXT_ABC="$(size build/abcodec.fs.o 2>/dev/null | awk 'NR>1{print $1}')"
  TEXT_ABG="$(size build/abgate.fs.o 2>/dev/null | awk 'NR>1{print $1}')"
  if [ "$SUM_DATA" = "0" ] && [ "$SUM_BSS" = "0" ]; then
    ZEROGS_OK=true
    ZEROGS_DETAIL="no mutable global state: .data=0 .bss=0 across both cores (.text host x86-64: abcodec=${TEXT_ABC}B, abgate=${TEXT_ABG}B)"
  else
    pass='false'
    ZEROGS_DETAIL="unexpected mutable global state: .data=$SUM_DATA .bss=$SUM_BSS bytes"
  fi
else
  pass='false'
  ZEROGS_DETAIL="skipped: freestanding object not built"
fi

# 3e) No static initializers. Neither core may emit a .init_array / global constructor
#     — i.e. no C++ runtime-startup work has to run before main() on the target.
NOINIT_OK=false
if [ "$FREESTANDING_OK" = true ]; then
  INIT_SECT="$(readelf -SW build/abcodec.fs.o build/abgate.fs.o 2>/dev/null | grep -Eo '\.(init_array|ctors)' | sort -u | xargs 2>/dev/null || true)"
  INIT_SYMS="$(nm build/abcodec.fs.o build/abgate.fs.o 2>/dev/null | grep -Eo '_GLOBAL__sub_I[^ ]*|__static_initialization[^ ]*' | sort -u | xargs 2>/dev/null || true)"
  if [ -z "$INIT_SECT" ] && [ -z "$INIT_SYMS" ]; then
    NOINIT_OK=true
    NOINIT_DETAIL="no .init_array/.ctors section and no global-constructor symbols in either core (no pre-main runtime startup)"
  else
    pass='false'
    NOINIT_DETAIL="static initializers present: sections[$INIT_SECT] symbols[$INIT_SYMS]"
  fi
else
  pass='false'
  NOINIT_DETAIL="skipped: freestanding object not built"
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

# 4b) Sanitizer-clean run. Build the harness under ASan+UBSan (no-recover) and run it.
#     This proves the codec + edge-gate code paths are free of memory errors and
#     undefined behavior on the host — UB that "happens to work" on x86 is a classic
#     source of breakage when porting to another architecture/RTOS. Leak detection is
#     disabled (the sandbox cannot ptrace); scope is memory errors + UB, not leaks.
SAN_FLAGS="-std=$STD $INC -O1 -g -fno-omit-frame-pointer -fsanitize=address,undefined -fno-sanitize-recover=all"
SAN_OK=false
if $CXX $SAN_FLAGS harness/harness_main.cpp src/abcodec.cpp src/abgate.cpp -o build/abharness.san 2> build/san_compile.log; then
  if ASAN_OPTIONS=detect_leaks=0 UBSAN_OPTIONS=halt_on_error=1 ./build/abharness.san > build/harness.san.json 2> build/san_run.log; then
    if [ -s build/san_run.log ]; then
      pass='false'
      SAN_DETAIL="sanitizer run produced diagnostics (see build/san_run.log)"
    else
      SAN_OK=true
      SAN_DETAIL="harness runs clean under ASan+UBSan (-fsanitize=address,undefined, -fno-sanitize-recover): no memory error or undefined behavior on host (leak detection N/A in sandbox)"
    fi
  else
    pass='false'
    SAN_DETAIL="harness FAILED under ASan+UBSan (see build/san_run.log)"
  fi
else
  pass='false'
  SAN_DETAIL="ASan+UBSan instrumented build FAILED (see build/san_compile.log)"
fi

# 4c) FreeRTOS telemetry demonstrator (POSIX/Linux simulator port). Compile and RUN
#     the encode->queue->decode telemetry demo under the REAL FreeRTOS scheduler via
#     the GCC/POSIX ("Linux simulator") kernel port (pthreads) on THIS build host.
#     This is a portability + FUNCTIONAL proof only, kept DISTINCT from the
#     freestanding host gate above: it is NOT execution on target hardware, NOT a
#     WCET/footprint proof, NOT certification. The reference codec is not AtomBeam's
#     Neurpac codec and the CRTA tag uses a non-FIPS demo key. A build or run failure
#     fails the gate (a skipped demonstrator must never read as pass).
FREERTOS_JSON="freertos/build/freertos-run.json"
FREERTOS_RC=1
if ! command -v make >/dev/null 2>&1; then
  pass='false'
  echo "FATAL: 'make' not found; cannot build the FreeRTOS demonstrator." >&2
else
  rm -f "$FREERTOS_JSON"
  if make -C freertos run > build/freertos_make.log 2>&1; then
    FREERTOS_RC=0
  else
    FREERTOS_RC=$?
    pass='false'
  fi
fi
[ "$FREERTOS_RC" -eq 0 ] || pass='false'

# 4c-ii) Sanitizer-clean RUN of the FreeRTOS demonstrator (ASan+UBSan). Step 4b only
#        sanitizer-checks the OS-independent codec/gate cores via the hosted harness;
#        it says nothing about the RTOS INTEGRATION layer itself (tasks, queue
#        plumbing, static message buffers) exercised by telemetry_demo.cpp. This
#        rebuilds the SAME demonstrator + kernel objects under ASan+UBSan (separate
#        object tree, never mixed with the plain build) and runs it under the real
#        FreeRTOS scheduler. A build/run failure or any diagnostic output fails the
#        gate. Leak detection disabled (sandbox cannot ptrace) — scope is memory
#        errors + UB, not leaks. Still NOT on-target, NOT WCET, NOT certification.
FREERTOS_SAN_ERR="freertos/build/freertos-run-san.err.log"
FREERTOS_SAN_JSON="freertos/build/freertos-run-san.json"
FREERTOS_SAN_OK=false
if command -v make >/dev/null 2>&1; then
  rm -f "$FREERTOS_SAN_ERR" "$FREERTOS_SAN_JSON"
  if make -C freertos run-san > build/freertos_san_make.log 2>&1; then
    # The demonstrator ALWAYS prints a human-readable summary to stderr (pass or
    # fail), so a non-empty log does not by itself indicate a sanitizer error — grep
    # for the actual ASan/UBSan diagnostic markers instead.
    if grep -qE 'ERROR: (AddressSanitizer|LeakSanitizer)|runtime error:|SUMMARY: (Address|UndefinedBehavior)Sanitizer' "$FREERTOS_SAN_ERR" 2>/dev/null; then
      pass='false'
      FREERTOS_SAN_DETAIL="FreeRTOS demonstrator sanitizer run produced diagnostics (see $FREERTOS_SAN_ERR)"
    elif [ ! -s "$FREERTOS_SAN_JSON" ] || ! grep -q '"overall": "pass"' "$FREERTOS_SAN_JSON"; then
      pass='false'
      FREERTOS_SAN_DETAIL="FreeRTOS demonstrator ASan+UBSan run did not report overall=pass (see $FREERTOS_SAN_JSON / $FREERTOS_SAN_ERR)"
    else
      FREERTOS_SAN_OK=true
      FREERTOS_SAN_DETAIL="FreeRTOS demonstrator (encoder/decoder tasks + queue) runs clean under ASan+UBSan (-fsanitize=address,undefined, -fno-sanitize-recover): no memory error or undefined behavior in the RTOS integration layer on host (leak detection N/A in sandbox)"
    fi
  else
    pass='false'
    FREERTOS_SAN_DETAIL="FreeRTOS demonstrator ASan+UBSan build/run FAILED (see build/freertos_san_make.log)"
  fi
else
  pass='false'
  FREERTOS_SAN_DETAIL="skipped: 'make' not found"
fi

# 4d) SafeRTOS-SUBSET conformance gate. Two INDEPENDENT enforcements that the
#     codec+gate RTOS integration stays inside the SafeRTOS-safe API subset:
#       (i)  COMPILE-CHECK — build the SafeRTOS-safe reference source -c against a
#            config with configSUPPORT_DYNAMIC_ALLOCATION 0 / STATIC 1 /
#            INCLUDE_vTaskDelete 0. The kernel headers then DO NOT DECLARE the
#            dynamic-CREATION family (xTaskCreate / xQueueCreate /
#            xSemaphoreCreate* / xTimerCreate / ...), so referencing one fails to
#            compile — the compiler IS the enforcement for creation APIs.
#            HONEST SCOPE (see tools/test_safertos_compile_check.py): this kernel
#            version declares vTaskDelete and pvPortMalloc/pvPortCalloc/vPortFree
#            UNCONDITIONALLY (INCLUDE_vTaskDelete only gates the .c
#            IMPLEMENTATION, not the header declaration; portable.h has no guard
#            on the heap functions) — those four tokens compile clean regardless
#            of config and rely SOLELY on check (ii) below, not the compiler.
#       (ii) STATIC SCAN — tools/safertos_conformance.py proves the source uses only
#            the allowlisted subset (this is the ONLY enforcement for
#            vTaskDelete/pvPortMalloc/pvPortCalloc/vPortFree) and asserts the
#            config values that make (i) meaningful for the creation family.
#       (iii) STATIC-ALLOCATION RUN — build the SAME SafeRTOS-safe source into an
#            executable (static tasks/queue, NO kernel heap, NO timers) and RUN it
#            under the real FreeRTOS scheduler via the GCC/POSIX simulator. This
#            proves the subset version actually round-trips telemetry and exercises
#            the edge gate under a scheduler — not merely that it compiles.
#     HONEST SCOPE: this is NOT SafeRTOS (WITTENSTEIN's kernel is licensed and
#     pre-certified; it cannot be built against or certified here). It proves the
#     RTOS-USAGE boundary + a static-allocation FUNCTIONAL run only — NOT on-target
#     execution, NOT WCET, NOT certification. The static-allocation run is host-side
#     under the POSIX simulator, whose own thread plumbing uses host libc; the
#     integration itself allocates nothing dynamically.
SAFERTOS_DIR="freertos/safertos"
SAFERTOS_SRC="$SAFERTOS_DIR/telemetry_safertos.cpp"
SAFERTOS_CFG="$SAFERTOS_DIR/FreeRTOSConfig.h"
SAFERTOS_JSON="build/safertos-conformance.json"
KPORT="freertos/kernel/portable/ThirdParty/GCC/Posix"
SAFERTOS_INC="-I$SAFERTOS_DIR -Ifreertos/kernel/include -I$KPORT -I$KPORT/utils -Ifreertos/include -Iinclude"

SAFERTOS_COMPILE_OK=true
if ! $CXX -std=gnu++17 $SAFERTOS_INC -O2 -Wall -Wextra -c "$SAFERTOS_SRC" -o build/telemetry_safertos.o 2> build/safertos_compile.log; then
  SAFERTOS_COMPILE_OK=false
  pass='false'
fi
if [ "$SAFERTOS_COMPILE_OK" = true ]; then
  SAFERTOS_COMPILE_DETAIL="SafeRTOS-safe reference integration compiles -c against configSUPPORT_DYNAMIC_ALLOCATION 0 / configSUPPORT_STATIC_ALLOCATION 1 / INCLUDE_vTaskDelete 0 — the kernel headers compile out the dynamic-creation API family (xTaskCreate/xQueueCreate/xSemaphoreCreate*/xTimerCreate/...), so the compiler enforces the no-dynamic-creation rule; vTaskDelete and the pvPortMalloc/pvPortCalloc/vPortFree heap family are declared unconditionally by this kernel and are NOT excluded by this compile step (enforced solely by the scanner below, see tools/test_safertos_compile_check.py)"
else
  SAFERTOS_COMPILE_DETAIL="SafeRTOS-subset compile-check FAILED (see build/safertos_compile.log)"
fi

rm -f "$SAFERTOS_JSON"
python3 tools/safertos_conformance.py \
  --source "$SAFERTOS_SRC" --config "$SAFERTOS_CFG" --out "$SAFERTOS_JSON"
SAFERTOS_SCAN_RC=$?
[ "$SAFERTOS_SCAN_RC" -eq 0 ] || pass='false'

# 4d-iii) STATIC-ALLOCATION RUN of the SafeRTOS-safe source under the FreeRTOS
#         scheduler (GCC/POSIX simulator; static tasks/queue, no kernel heap, no
#         timers). A build or run failure fails the gate — a skipped run never reads
#         as pass. Kept DISTINCT from the dynamic FreeRTOS demonstrator (4c).
SAFERTOS_RUN_JSON="freertos/build/safertos-run.json"
SAFERTOS_RUN_RC=1
if ! command -v make >/dev/null 2>&1; then
  pass='false'
  echo "FATAL: 'make' not found; cannot build the SafeRTOS-subset static-allocation run." >&2
else
  rm -f "$SAFERTOS_RUN_JSON"
  if make -C freertos safertos-run > build/safertos_run_make.log 2>&1; then
    SAFERTOS_RUN_RC=0
  else
    SAFERTOS_RUN_RC=$?
    pass='false'
  fi
fi
[ "$SAFERTOS_RUN_RC" -eq 0 ] || pass='false'

# 4d-iv) Sanitizer-clean RUN of the SafeRTOS-subset static-allocation demonstrator
#        (ASan+UBSan). Same rationale as 4c-ii, applied to the STATIC-ALLOCATION
#        integration: proves the static task/queue plumbing (no kernel heap, no
#        timers) is memory/UB-clean on this host, not merely that it round-trips.
#        Separate object tree from every other build. A build/run failure or any
#        diagnostic output fails the gate. Still NOT SafeRTOS, NOT on-target, NOT
#        WCET, NOT certification.
SAFERTOS_SAN_ERR="freertos/build/safertos-run-san.err.log"
SAFERTOS_SAN_JSON="freertos/build/safertos-run-san.json"
SAFERTOS_SAN_OK=false
if command -v make >/dev/null 2>&1; then
  rm -f "$SAFERTOS_SAN_ERR" "$SAFERTOS_SAN_JSON"
  if make -C freertos safertos-run-san > build/safertos_san_make.log 2>&1; then
    # The demonstrator ALWAYS prints a human-readable summary to stderr (pass or
    # fail), so a non-empty log does not by itself indicate a sanitizer error — grep
    # for the actual ASan/UBSan diagnostic markers instead.
    if grep -qE 'ERROR: (AddressSanitizer|LeakSanitizer)|runtime error:|SUMMARY: (Address|UndefinedBehavior)Sanitizer' "$SAFERTOS_SAN_ERR" 2>/dev/null; then
      pass='false'
      SAFERTOS_SAN_DETAIL="SafeRTOS-subset static-allocation sanitizer run produced diagnostics (see $SAFERTOS_SAN_ERR)"
    elif [ ! -s "$SAFERTOS_SAN_JSON" ] || ! grep -q '"overall": "pass"' "$SAFERTOS_SAN_JSON"; then
      pass='false'
      SAFERTOS_SAN_DETAIL="SafeRTOS-subset static-allocation ASan+UBSan run did not report overall=pass (see $SAFERTOS_SAN_JSON / $SAFERTOS_SAN_ERR)"
    else
      SAFERTOS_SAN_OK=true
      SAFERTOS_SAN_DETAIL="SafeRTOS-subset static-allocation demonstrator (static tasks/queue, no kernel heap, no timers) runs clean under ASan+UBSan (-fsanitize=address,undefined, -fno-sanitize-recover): no memory error or undefined behavior in the RTOS integration layer on host (leak detection N/A in sandbox)"
    fi
  else
    pass='false'
    SAFERTOS_SAN_DETAIL="SafeRTOS-subset static-allocation ASan+UBSan build/run FAILED (see build/safertos_san_make.log)"
  fi
else
  pass='false'
  SAFERTOS_SAN_DETAIL="skipped: 'make' not found"
fi

# 4e) SafeRTOS-subset scanner SELF-TEST. The scanner above is only as trustworthy
#     as its completeness: if a future revision drops a token from the forbidden
#     list or weakens the structural detector, a non-subset API could pass
#     silently. tools/test_safertos_conformance.py pins that down — it asserts the
#     REAL source passes 7/7 (positive control) AND that injecting each class of
#     non-subset construct is CAUGHT with the exact expected failing check(s):
#     enumerated-forbidden tokens (xQueueCreate/vTaskDelete/pvPortMalloc), a
#     structurally-detected-but-UNENUMERATED FreeRTOS call
#     (xTaskGetTickCount/xTimerStart/xSemaphoreTake), C/C++ heap (malloc/new), and
#     config drift (dynamic-alloc on / static-alloc off / vTaskDelete re-enabled).
#     A regression in the gate's own detection therefore fails the gate here.
python3 tools/test_safertos_conformance.py
SAFERTOS_SELFTEST_RC=$?
[ "$SAFERTOS_SELFTEST_RC" -eq 0 ] || pass='false'

# 4f) SafeRTOS-subset COMPILE-CHECK self-test. Enforcement (i) above (4d) is only
#     as strong as what the kernel headers actually gate: if a header change
#     stopped declaration-gating the dynamic-creation family, or someone
#     re-claimed compiler enforcement for vTaskDelete/pvPortMalloc (which this
#     kernel version declares UNCONDITIONALLY — see freertos/safertos/README.md
#     "Honest scope"), that drift would go unnoticed. tools/test_safertos_compile_check.py
#     pins BOTH halves down: the real source compiles clean (positive control),
#     injecting xTaskCreate/xQueueCreate FAILS to compile (creation family stays
#     declaration-gated), and injecting vTaskDelete/pvPortMalloc COMPILES CLEAN
#     (documents they are scanner-only, not compiler-excluded, in this kernel).
python3 tools/test_safertos_compile_check.py
SAFERTOS_COMPILE_SELFTEST_RC=$?
[ "$SAFERTOS_COMPILE_SELFTEST_RC" -eq 0 ] || pass='false'

# 5) Assemble the final report.
python3 tools/assemble_report.py \
  --freestanding-ok "$FREESTANDING_OK" --freestanding-detail "$FREESTANDING_DETAIL" \
  --noheap-ok "$NOHEAP_OK" --noheap-detail "$NOHEAP_DETAIL" \
  --noos-ok "$NOOS_OK" --noos-detail "$NOOS_DETAIL" \
  --fwdstd-ok "$FWDSTD_OK" --fwdstd-detail "$FWDSTD_DETAIL" \
  --repro-ok "$REPRO_OK" --repro-detail "$REPRO_DETAIL" \
  --zerogs-ok "$ZEROGS_OK" --zerogs-detail "$ZEROGS_DETAIL" \
  --noinit-ok "$NOINIT_OK" --noinit-detail "$NOINIT_DETAIL" \
  --sanitizer-ok "$SAN_OK" --sanitizer-detail "$SAN_DETAIL" \
  --harness-rc "$HARNESS_RC" \
  --harness-json build/harness.json \
  --freertos-rc "$FREERTOS_RC" \
  --freertos-json "$FREERTOS_JSON" \
  --freertos-san-ok "$FREERTOS_SAN_OK" --freertos-san-detail "$FREERTOS_SAN_DETAIL" \
  --safertos-compile-ok "$SAFERTOS_COMPILE_OK" \
  --safertos-compile-detail "$SAFERTOS_COMPILE_DETAIL" \
  --safertos-json "$SAFERTOS_JSON" \
  --safertos-run-rc "$SAFERTOS_RUN_RC" \
  --safertos-run-json "$SAFERTOS_RUN_JSON" \
  --safertos-san-ok "$SAFERTOS_SAN_OK" --safertos-san-detail "$SAFERTOS_SAN_DETAIL" \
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
