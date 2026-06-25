---
name: RTOS portability gate honesty
description: How the AtomBeam RTOS portability/correctness harness must claim only what it proves, and why its static gate uses allowlists.
---

# RTOS portability + codec-correctness gate (native/atombeam-codec-harness)

A real freestanding C++ reference codec + harness with two gates (Correctness, RTOS
Portability) emitting `build/gate-report.json`; surfaced on atombeam-grid `/rtos` and a
Home section, plus a published `machine-rtos-harness` readiness artifact.

## Honest boundary (the whole point)
- Proves a PORTABILITY BOUNDARY (freestanding, no heap, no OS/libc dependency) +
  codec correctness ON THE BUILD HOST only. It is NOT execution on, or certification
  for, any RTOS. Never let copy drift toward "runs on" / "certified".
- RTOS cert regimes (VxWorks Cert DO-178C, QNX Safety ASIL D, INTEGRITY-178 EAL6+,
  etc.) are each TARGET's OWN posture, reproduced as gate criteria — never AtomBeam's.
  Keep `atomBeamStatus` (boundary/precondition/unproven/conditional) separate from the
  target's `targetCert` (certified/pursuing/qualifiable/uncertified).
- Reference codec ≠ AtomBeam's proprietary codec; CRTA tag uses a demo HMAC key + a
  non-FIPS software HMAC-SHA256. Disclose all three every place the gate is shown.

## Static-gate rule: allowlists, not blacklists
**Why:** a blacklist symbol/header scan can pass while missing real deps (memcpy,
`<cstring>`, runtime helpers), so the "no heap/OS/libc dependency" claim would be an
overclaim — fatal in a STRICT-HONESTY context (architect flagged this as blocking).
**How to apply:** `run_gate.sh` collects ALL undefined symbols (`nm -u`) and ALL
angle-bracket includes across BOTH freestanding cores, then fails on anything outside
a curated allowlist:
- symbol allowlist = the C-standard freestanding-required `memcpy/memmove/memset/memcmp`
- include allowlist = `cstdint cstddef`
Report the ACTUAL found symbols/includes in the check detail, not a generic "no
forbidden X" sentence. Fail HARD (exit 2) if `nm`/`grep`/`python3`/compiler are
missing — a skipped check must never read as pass.

## The gate now scans TWO freestanding cores
The portability boundary is `abcodec.cpp` (reference codec) AND `abgate.cpp` (the real
freestanding edge gate, behind `include/abgate/abgate.hpp`). Both must compile under the
freestanding flags and pass the symbol/include allowlist scans; the harness links BOTH
into `abharness`. `abgate` keeps zero external symbols because crypto AND math (`ln`/`exp`)
are caller-injected vtables → indirect calls. The edge gate is exercised by
`edgeGateTests()` folded into the existing `gCorrectness` bucket (clean→Verified,
stale→Caveated, corruption/injection/forgery→Rejected, incoherence→Caveated, plus
determinism + fail-closed-no-crypto + confidence-ordering). Folding into correctness
keeps `rtosGateReport.ts`'s 3-gate JSON shape stable — no TS/assemble_report.py change.
**Honesty:** abgate is REAL + host-verified by the gate, but still does NOT execute on
an RTOS and on-target WCET is unproven; white-paper §3.1 and BridgeDemo §4 say exactly
that — never let it drift to "runs on target".

## No report drift
`make gate` copies `build/gate-report.json` → `artifacts/atombeam-grid/src/data/
gate-report.generated.json`; `rtosGateReport.ts` imports that JSON (tsconfig has
`resolveJsonModule`) and casts to `GateReport`. Never hand-copy the checks table back
into the .ts — the import is the anti-drift guarantee.

## Expanded static + runtime checks (build-host-measurable only)
Static gate (now 7): freestanding_strict_compile, no_heap_no_os_symbols,
no_os_headers_in_core, plus forward_std_conformance (both cores ALSO compile
freestanding-strict under -std=c++20 → boundary not pinned to one std revision),
reproducible_build (`cmp` two independent freestanding compiles → byte-identical;
SAME-HOST deterministic recompilation ONLY, never a cross-rebuilder reproducibility
claim), zero_mutable_global_state (`size` shows .data=0/.bss=0), no_static_init
(`readelf`/`nm`: no .init_array/.ctors + no global ctors → no pre-main startup).
Runtime gate (now 4): determinism_encode/decode, output_bound_conformance, plus
sanitizer_clean (harness rebuilt with ASan+UBSan, clean run). Preflight now also
hard-fails if `size`/`readelf`/`cmp` missing. Page check rows AUTO-render from JSON;
only §1/§2 prose needs hand-editing when checks change.
- **Sanitizer scope:** must run with `ASAN_OPTIONS=detect_leaks=0` — the sandbox can't
  ptrace so LSan is fatal. Honest scope = memory errors + UB on host, NOT leak detection.

## Stack-protector vs freestanding symbol scan (durable, non-obvious)
The Nix gcc-wrapper injects `-fstack-protector-strong` by DEFAULT, so freestanding
objects reference `__stack_chk_fail` (a real hosted runtime symbol) → breaks
no_heap_no_os_symbols. **Fix = add `-fno-stack-protector` to the freestanding flags
(FS_FLAGS, FWD_FLAGS, FREESTANDING_DETAIL, Makefile FREESTANDING_FLAGS), NOT allowlist
the symbol.** Allowlisting would mask a genuine runtime dependency; disabling the
protector is the correct freestanding-profile posture (no such runtime exists on a
bare target). Note in user-facing copy it's a freestanding portability profile, not a
hardened release build. Side effect: removing the protector slightly changes .text
sizes — expected.

## Verticals on the /rtos page (scoping + per-vertical honesty)
**Why:** /rtos is RTOS/edge-portability ONLY. Data centers (hosted Linux servers, not
real-time) and Legal (the separate verified-legal-ai product, with its OWN verifier/
audit-pack/regulatory stack) are deliberately OFF — adding them would be a category
error in a STRICT-HONESTY context. Drones + Maritime are the two edge verticals.
**How to apply:** each vertical is a §-article rendering a data-driven pipeline +
standards matrix that REUSES the shared posture/owner/pipeline-status vocab from
`dronesCert.ts` (so verticals score on one scale). Drones (§5) is MORE mature: it has
REAL committed VxWorks SDK templates → a `scaffolded` pipeline stage. Maritime (§6,
`maritimeCert.ts` + `MaritimeCertPosture.tsx`) is genuinely EARLIER: shared host
freestanding boundary = `proven`, everything maritime-specific = `not-started`,
`scaffolded`=0 (shown truthfully in the 3-cell counter) — never fabricate a maritime
SDK kit. Maritime standards are the TARGET's, owners honest: IEC 60945 + IMO
MSC.428(98) = partner/operator-owned (equipment / SMS, not the codec); IACS UR E22
(SW quality) + E27 (on-board equipment cyber) + IEC 61508 + DoD RMF/ATO = precondition
only. Split E27 (equipment, AtomBeam scope) from E26 (ship-level, operator scope — NOT
represented). Maritime §6 cross-links (not duplicates) the Home maritime C4ISR section
(`${BASE}#maritime`) for the transport/Link 16/CANES/PMW 160 posture.

## Build gotchas (durable)
- Toolchain available is g++ + make + nm + python3 + jq + size + readelf + cmp — NO
  cmake, NO clang. Drive the harness with a plain Makefile, not CMake.
- Makefile recipes MUST be tab-indented (the write/edit tool silently converts a file's
  recipe TABs → 8 spaces on save → "missing separator"; this happens even when you only
  edit a nearby variable line). After ANY edit tool touches the Makefile, restore tabs:
  `sed -i 's/^        /\t/' Makefile` (the 2-space variable continuation must stay
  spaces). Don't name a `.PHONY` target `build` when the dir is `build/`
  (circular-dependency warning) — phony is `binaries`.
