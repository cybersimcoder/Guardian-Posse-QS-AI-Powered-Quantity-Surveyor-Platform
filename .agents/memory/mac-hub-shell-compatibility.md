---
name: Mac Hub shell compatibility
description: Stock macOS Bash compatibility and the limits of Darwin fixture tests on Linux.
---

Keep Mac Hub installer, preflight, and supervisor scripts compatible with stock `/bin/bash` 3.2 unless a newer shell is an explicit, validated prerequisite.

**Why:** Linux tests that mock `uname` as Darwin still run the Linux shell. They cannot establish macOS shell compatibility. In particular, Bash 3.2 nounset behavior can reject expansion of declared-but-empty arrays even when Bash 5.2 succeeds, breaking the first collision check or a core-only supervisor wait.

**How to apply:** Avoid relying on modern empty-array semantics or Bash 4+ features in shared launch paths. Guard optional arrays with explicit state, and distinguish source curation and Linux fixtures from execution on real macOS/Bash 3.2. Retain physical-host acceptance as a separate gate.