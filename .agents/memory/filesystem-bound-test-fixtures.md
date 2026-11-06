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

Canonicalize newly allocated fixture roots before embedding them in synthetic
receipts or selected-tool wrappers. Exercise a symlinked temporary-parent alias
explicitly; do not relax production path or receipt binding.

**Why:** macOS temporary paths can traverse aliases such as `/var` versus
`/private/var`. Production verification normalized them while test receipts and
wrapper strings retained the alias, causing unrelated negative tests to fail
before reaching their intended assertion.

**How to apply:** Resolve the created directory with `realpath`, then derive
all synthetic receipt and wrapper paths from that root. Keep real retained
receipts immutable and distinguish test-fixture corrections from runtime proof.

Construct case-collision Git fixtures through explicit index entries with
identical worktree bytes, not two distinct case-only files.

**Why:** Default case-insensitive Mac filesystems collapse case-only writes.
An ordinary `git add` can therefore produce no collision even though the test
expects the source-admission guard to reject one.

**How to apply:** Assert both spellings exist in the committed Git tree before
asserting rejection. Retain collision rejection on every host; do not skip the
test or weaken the source guard on macOS.
