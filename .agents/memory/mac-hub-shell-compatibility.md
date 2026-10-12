---
name: Mac Hub shell compatibility
description: Stock macOS Bash compatibility, interactive zsh variable hazards, and the limits of Linux fixture tests.
---

Keep Mac Hub installer, preflight, and supervisor scripts compatible with stock `/bin/bash` 3.2 unless a newer shell is an explicit, validated prerequisite.

**Why:** Linux tests that mock `uname` as Darwin still run the Linux shell. They cannot establish macOS shell compatibility. In particular, Bash 3.2 nounset behavior can reject expansion of declared-but-empty arrays even when Bash 5.2 succeeds, breaking the first collision check or a core-only supervisor wait.

**How to apply:** Avoid relying on modern empty-array semantics or Bash 4+ features in shared launch paths. Guard optional arrays with explicit state, and distinguish source curation and Linux fixtures from execution on real macOS/Bash 3.2. Retain physical-host acceptance as a separate gate.

Use C collation for shell checks of ASCII protocol tags; never assume `[a-z]`
means lowercase bytes under stock Mac Bash and the user's locale.

**Why:** A fresh Mac clone was rejected by index-visibility verification. The
same false rejection of Git's normal uppercase `H` was reproduced under an
English UTF-8 locale with legacy Bash range behavior; C collation retained
rejection of actual lowercase and skip-worktree tags.
The operator subsequently confirmed that prefixing the unchanged verifier with
`LC_ALL=C` passed exact-source verification on the physical Mac.

**How to apply:** Set `LC_ALL=C` for protocol-byte validators and test locale
collation with modern Bash's ASCII-range optimization disabled. For an immutable
older checkout, prefix the unchanged verifier invocation with `LC_ALL=C` rather
than modifying pinned source, clearing real index flags or bypassing the gate.

Do not use `path` as a variable in commands pasted into an interactive Mac zsh
session. Use names such as `endpoint` or `file_path`, or explicitly invoke Bash.

**Why:** zsh's `path` array is tied to `PATH`. An interactive `for path ...` loop
can replace the command search path, making installed tools appear missing and
causing a failed diagnostic to be reported incorrectly as absent configuration.

**How to apply:** Make copy/paste instructions safe for the user's actual shell.
Recover the normal environment with a fresh Terminal tab rather than guessing
custom toolchain paths. Use absolute system-tool paths for recovery checks, and
distinguish a failed check from a confirmed negative result. Bash scripts do not
have this tied-variable behavior; do not rewrite them merely for using `path`.

Treat host-mutating command input and completed diagnostic output as separate
states. A startup-wait message is not completion, and a `heredoc>` prompt means
the shell is still collecting command input.

**Why:** Re-pasting a repair while its first execution waits can queue a second
restart even when the file patch itself is idempotent.

**How to apply:** Prefer separate, short read-only verification after a one-time
mutation. Never request another copy of a waiting repair. Cancel an unintended
unfinished heredoc with Control+C; do not close its delimiter, which would
execute the collected command. Require final status output before declaring
target acceptance.

Use a literal quoted Git object specification, or delimit the variable before
the colon (`"${source_pin}:relative/file"`), in commands pasted into zsh.
Do not use `"$source_pin:relative/file"`.

**Why:** zsh treats a colon immediately after an unbraced variable as a
parameter modifier. A verified fetch succeeded but the subsequent extraction
used a mangled revision/file argument and stopped before running the tool.
The operator also observed a Terminal session-save "parameter not set" error
after a bare strict-subshell staging guard stopped on an existing destination.
The precise cleanup cause was not independently isolated; it reinforces keeping
recipe options separate from interactive-shell cleanup. A cleanup error does
not establish a failed clone or an unhealthy Hub.

**How to apply:** For immutable operator instructions, prefer a literal
`'commit:relative/file'` argument. Bash syntax checks alone cannot detect
interactive zsh expansion differences. Wrap multi-line Bash maintenance
recipes in an explicit `/bin/bash <<'DELIMITER'` block, not a bare subshell;
brace Git revision variables inside the block as well. Test the caller-shell
boundary, not just the inner Bash syntax.