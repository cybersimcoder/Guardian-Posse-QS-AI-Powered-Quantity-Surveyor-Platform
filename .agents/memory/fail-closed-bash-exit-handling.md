---
name: Fail-closed Bash exit handling
description: Shell failure semantics that can accidentally turn a rejected install into a successful exit
---

Security-critical shell installers and source-promotion batches must explicitly branch or `||` on every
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

A validation heredoc must also gate every later commit, push or publication.
Starting a new command list after its terminator does not preserve an earlier
`&&` chain.

**Why:** A nonzero validator can otherwise be followed by successful promotion
commands, making the overall shell result look successful.

**How to apply:** Explicitly exit on the validator's failure before any mutation,
or keep validation and promotion in separate tool calls and inspect the result.

Operator terminal pastes must not be treated as atomic guarded scripts.

**Why:** A Pi installation paste delivered the bracketed-paste opener literally
and rejected the opening `(`. Subsequent lines ran in the interactive parent
shell, including `set -eu`, and reached installation approval after the earlier
public-key path gate had failed. An interactive `read` can also consume a later
pasted command instead of the intended answer.

**How to apply:** Cancel approval after any parsing or trust failure. Collect
interactive answers separately from executable blocks, confirm an independently
approved public-key file before resuming the dry run, and never infer passed
preconditions merely because an installation approval prompt is visible.

For terminal-mediated privileged installation, keep operator approval separate
from pasted executable input and deliver the action as one complete parsed
command with explicit guards. Chain post-install verification only after a
successful installation.

**Why:** Operator-reported Pi verification succeeded with this delivery after
the earlier multiline interactive paste lost its grouping. A one-line command
does not expose subsequent privileged lines as independent commands when its
opening is rejected.

**How to apply:** Guard occupied roots and exact installer bytes explicitly,
avoid interactive `read` inside streamed paste blocks, and retain failed
installation state rather than deleting it or automatically retrying.