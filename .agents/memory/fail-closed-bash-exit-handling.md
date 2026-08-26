---
name: Fail-closed Bash exit handling
description: Shell failure semantics that can accidentally turn a rejected install into a successful exit
---

Security-critical shell installers must explicitly branch or `||` on every
verification failure. Do not rely on `set -e` to preserve fail-closed behavior.
An installer invoked as the condition of another script's `if` can inherit
suppressed errexit semantics.

Cleanup traps must capture the original status before cleanup and pass it to the
terminal receipt/exit handler. A successful cleanup command can otherwise
replace the failing status with zero.

**Why:** Bash can suppress errexit in conditional invocation contexts, and an
EXIT trap observes the status of its most recently completed command unless the
original status is preserved first.

**How to apply:** use explicit failure branches for critical commands. In EXIT
traps, save `$?` before cleanup and exit with the saved value.