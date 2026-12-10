---
name: Filesystem-bound test fixtures
description: Temporary-directory placement affects native acquisition guards and ancestor asset discovery tests.
---

Make synthetic acquisition contracts independent of the runner's actual free
space using explicit child-process filesystem observations. Pair sufficient-space
fixtures with rejection immediately below the real threshold; never change the
production guard or report synthetic acquisition as native toolchain evidence.

**Why:** The retained evaluator requires 8 GiB available before acquisition.
Temporary filesystems and CI workers can have less available space, making
synthetic-byte fetch contracts fail before reaching their intended assertions.
Changing temporary-directory placement alone does not make CI capacity stable.

**How to apply:** Confine mocked capacity to synthetic test-process preloads,
retain checksum, no-clobber and offline assertions, and verify low-space refusal
before any fetch. Real acquisition/integration checks must use actual capacity;
ignored workspace-local temporary storage can satisfy their real prerequisites.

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

Keep compiler-socket test fixtures under a short disposable temporary parent,
independently of where qualification reports and the private test HOME live.

**Why:** A long workspace-local TMPDIR can make positive Mac build fixtures
correctly hit the socket-path refusal before reaching the behavior being tested.
This is a fixture prerequisite, not justification to relax the runtime guard.

**How to apply:** Scope a short TMPDIR to those synthetic tests only. Retain
their reports separately and preserve tests that deliberately reject long paths.

Set private fixture directory and file modes explicitly after recursive copies.

**Why:** On the workspace test filesystem, copying a private directory with
`fs.cpSync` produced a destination with mode 0755. The read-only recovery guard
correctly refused that positive fixture before reaching checksum assertions.

**How to apply:** Establish the fixture's intended private modes after copying,
and keep separate negative permission tests. Do not weaken the native guard or
change real retained-backup permissions to accommodate copied test fixtures.
