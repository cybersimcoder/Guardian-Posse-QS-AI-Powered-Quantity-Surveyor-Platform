---
name: GP_RTOS Mac SDK observation
description: Operator-confirmed macOS system-header selection for native hosted GP_RTOS evaluation.
---

On the operator's ARM64 Mac, the discovered Apple clang executable could not
find standard C headers in an isolated hosted GP_RTOS build. Selecting the
macOS SDK with `xcrun --sdk macosx --show-sdk-path` and supplying that location
as `SDKROOT` made the system-header probe usable and the hosted harness complete
five roundtrips. This is operator-returned on-device evidence, not a signed
release or independently enrolled node.

**Why:** Compiler availability alone was a false positive for a usable Mac
build environment; repeated smoke runs without the SDK context failed before
the GP_RTOS source could be assessed.

**How to apply:** Validate macOS SDK headers and bind the selected SDK when
compiling on the Mac. Treat a passing hosted-POSIX roundtrip as native build
feasibility only. It does not prove launchd operation, real-time timing,
formal proofs, signed release trust or a governed Hub connection.

Require fresh native compilation outside archived build-output paths, even
when a reviewed Git checkout is clean.

**Why:** A physical Mac evaluation passed source verification but make reported
"Nothing to be done" and lipo rejected the retained artifact. The archive
included a tracked Linux ELF binary with timestamps matching its source; CI
success and source cleanliness did not establish that a Mac compiler ran.

**How to apply:** Isolate native build targets from tracked/archived products.
Regression tests need a stale foreign target and a negative control proving
that the old invocation skips compilation. Preserve the failed Mac checkout;
do not delete its tracked outputs or patch it to obtain a passing retry.
A local fix needs separately reviewed canonical admission and new execution
approval before another physical attempt.
