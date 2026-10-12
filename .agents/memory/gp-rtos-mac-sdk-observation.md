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
