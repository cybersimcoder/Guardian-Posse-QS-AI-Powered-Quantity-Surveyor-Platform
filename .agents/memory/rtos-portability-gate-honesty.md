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

## Build gotchas (durable)
- Toolchain available is g++ + make + nm + python3 + jq — NO cmake, NO clang. Drive
  the harness with a plain Makefile, not CMake.
- Makefile recipes MUST be tab-indented (the write tool emits spaces → "missing
  separator"); and don't name a `.PHONY` target `build` when the dir is `build/`
  (circular-dependency warning) — phony is `binaries`.
