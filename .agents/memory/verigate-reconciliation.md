---
name: VeriGate check-shape reconciliation
description: Cross-package invariant — how api-server core trusts edge receipts, and why edge check output must stay deterministic and version-locked.
---

# VeriGate receipt reconciliation invariant

The api-server VeriGate core (`verigateCore.ts`) never trusts an uplinked
receipt's self-reported `checksRun` as truth. It independently re-derives truth by
calling `verifyPayload(payload)` and then compares the uplinked receipt against the
re-derivation with **strict** equality:

- `inputHash` equality
- `verdict` equality
- `canonicalize(receipt.checksRun) === canonicalize(truth.checks)`

**Why this matters:** any change to the *shape* of a CheckResult emitted by
`@workspace/verigate-edge` (adding/removing fields like `margin`, changing
checkIds, reordering checks) changes the canonicalized string. Because both sides
re-derive with the *same* edge code at runtime, in-version receipts always agree —
but a cross-version receipt (old receipt without the new field vs new
re-derivation with it) would be flagged "forged/stale". This prototype persists no
cross-version receipts, so it is a latent compatibility caveat, not a live bug.

**How to apply:**
- Keep edge check output fully deterministic for a given envelope (no time, no
  randomness in `checksRun`), or the integrity-auditor will report disagreement.
- Ship contract + edge changes in lockstep; if receipts ever get persisted across
  versions, normalize/version-gate the `checksRun` comparison instead of relying on
  the optional-schema field alone.
- There is a `vts.test.ts` test asserting `canonicalize` equality of re-derived
  checks across scenarios — keep it green when touching check output.
