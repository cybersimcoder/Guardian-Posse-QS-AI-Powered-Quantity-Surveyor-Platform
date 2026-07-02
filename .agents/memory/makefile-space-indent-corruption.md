---
name: Makefile recipe lines silently corrupted to spaces
description: A GNU Makefile with all-space (no tab) recipe indentation builds fine on a copy of the environment where a gate report was generated, but "missing separator" fails identically here — check raw bytes before assuming your own edit broke it.
---

Found `freertos/Makefile` with every recipe line indented with 8 literal spaces (verified via `od -An -tx1`, zero `0x09` tab bytes in the whole file) even though a committed `gate-report.generated.json` claimed a very recent successful `make gate` run. GNU Make requires a literal tab to start a recipe line; this file could not have built in this environment as committed.

**Why:** some editor/tool along the way (not this session's edits — confirmed via `git log`/`git show` that the space-indentation predates the current changes) silently converted tabs to spaces. The stale-but-recent-looking gate report was misleading evidence; a green report timestamp is not proof the underlying build currently works in *this* environment.

**How to apply:** if `make` fails with "missing separator", don't trust `read`/`cat -n` rendering (tabs and 8 spaces can look identical) — check raw bytes with `od -An -tx1` or `grep -nP '^\t'` vs `grep -nP '^        '`. Fix by replacing only the leading whitespace of true recipe lines (not variable-continuation lines) with a literal tab, then re-verify individual targets before running the full gate.
