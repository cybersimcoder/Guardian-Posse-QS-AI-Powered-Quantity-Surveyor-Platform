---
name: Read-only Git execution boundary
description: Avoid worktree filter execution in diagnostic commands that promise not to execute candidate code.
---

For a native diagnostic promising no candidate-code execution, keep Git
observation identity-only unless repository-defined filter execution has been
explicitly addressed. Do not infer that disabling hooks and fsmonitor also
disables clean/process filters used for worktree comparison.

**Why:** A read-only Git operation can still invoke configured programs while
computing working-tree contents. No repository mutation is a weaker promise
than no candidate-code execution. Status/diff output cannot safely establish
clean-source acceptance under the stronger promise by itself.

**How to apply:** Leave working-tree changes explicitly unverified in narrow
preflights. Use separately reviewed source-verification procedures when actual
changed-source acceptance is needed; never substitute a matching commit for
proof of a clean or loaded runtime.

An isolated/shared review clone does not necessarily isolate Git LFS storage.
Disable process filters as well as smudge filters before a source-only checkout,
or explicitly give the clone its own LFS storage.

**Why:** An inherited absolute LFS storage setting directed a temporary clone's
checkout into the main workspace's Git metadata. Disabling only the smudge
filter did not disable the LFS process filter.

**How to apply:** Inspect effective filters before materializing review source;
do not bypass workspace Git protections to make a temporary checkout succeed.
LFS pointer files are not delivered asset bytes and must not be called verified
assets merely because the checkout completed.
