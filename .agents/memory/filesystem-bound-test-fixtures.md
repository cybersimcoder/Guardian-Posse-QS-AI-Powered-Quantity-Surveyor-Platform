---
name: Filesystem-bound test fixtures
description: Temporary-directory placement affects native acquisition guards and ancestor asset discovery tests.
---

Place acquisition fixtures on a filesystem that satisfies the real free-space
guard. Do not disable that guard merely to make a synthetic download test pass.

**Why:** The retained evaluator requires 8 GiB available before acquisition.
The environment's temporary filesystem can have less space than the workspace,
so synthetic-byte tests can fail before their mocked fetch is reached.

**How to apply:** Use ignored workspace-local temporary storage for those
space-dependent tests, retaining all checksum, no-clobber and offline assertions.

Keep asset-discovery fixtures outside a real checkout when testing automatic
ancestor search, or explicitly bind the fixture's configured root.

**Why:** A missing fixture runner beneath a real repository can correctly resolve
an ancestor's real runner instead, changing the test result without a code change.

**How to apply:** Do not globally reuse workspace-local TMPDIR for unrelated
download-builder tests. Keep filesystem ancestry isolated, particularly when
asserting missing packaged assets or a prohibition on fallback.
