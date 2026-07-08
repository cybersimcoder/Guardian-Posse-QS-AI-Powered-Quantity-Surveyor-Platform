# Invention Disclosure #45 — Audit Head-Anchor Checkpoint (AHAC): External Off-Chain Checkpointing for Tail-Truncation Detection in a Hash-Chained Audit Stream

> Source-of-truth disclosure. Filing packet in `applications/45-ahac-audit-head-anchor-checkpoint.md`.
> Honesty rules: claim the specific external checkpoint-and-compare mechanism that detects
> chain-shortening and head-MAC disappearance relative to a prior anchor, not audit logging,
> hash chains, or tamper detection in the abstract.

## Inventor / assignee
- Inventor: James Michael Collins
- Assignee: Guardian Posse, LLC
- Conception: 2026-07-08 (disclosure); reduction to practice: live in
  `artifacts/api-server/src/lib/audit-anchor.ts` (built prior to this filing round, wired into
  `enclave/monitor.ts` and `enclave/anchor-cli.ts`, unit-tested in `audit-anchor.test.ts`)
- Status: preparing (not yet filed)

## Field
Hash-chained audit log integrity: detecting deletion of the most recent records at the tail
of an append-only chain, a class of tampering an internal hash chain alone cannot see.

## The problem — a named, previously admitted gap
The project's own hash-chained audit stream (`audit-chain.ts`, AU-3.3 sequence integrity) is
explicit about a documented limitation, stated directly in its own source and in
`docs/compliance/posture-roadmap.md`: a hash chain over rows `r_1 … r_n` where each row binds
`prevMac` of the row before it detects deletion, reorder, or splice IN THE MIDDLE of the
chain — but if an attacker deletes the LAST k rows (`r_{n-k+1} … r_n`) entirely, the
remaining prefix `r_1 … r_{n-k}` still verifies as a perfectly intact chain. Nothing internal
to the chain records how long it used to be. This is tail truncation, and it was a named,
admitted, unimplemented gap prior to this invention.

## The construction

### External checkpoint
`writeChainAnchor(stream)` reads the live chain state — `headId`, `headMac`, `count` — via
`chainState()` (itself paginating to exhaustion, capped and honestly flagged `truncated` if
the cap is hit) and appends a `ChainAnchor {stream, headId, headMac, count, anchoredAt}`
record to an **append-only, off-database** log (`audit-anchors.jsonl`), outside the same
storage the chain itself lives in.

### Comparison — pure decision function
`compareAnchor(anchor, current)` classifies the live chain against the last written anchor
with no I/O, so the decision logic is unit-testable independent of a database or filesystem:

    no-anchor        no prior checkpoint exists; tail truncation cannot yet be judged
    tail-truncated   current.count < anchor.count             (chain is now SHORTER)
    rewritten        anchor.headMac ∉ current.macs             (anchored head vanished, chain not shorter)
    intact           current.count ≥ anchor.count AND anchor.headMac ∈ current.macs

### Verification entry point
`verifyAgainstAnchor(stream)` reads the latest anchor and the live chain state and returns the
classification above — the operational check an operator or the enclave monitor runs
periodically or on demand (already wired into `enclave/monitor.ts` and exposed via
`enclave/anchor-cli.ts`).

### Why this closes the gap that an internal-only chain cannot
An internal hash chain is a STATEMENT ABOUT THE ROWS PRESENT: "these rows, in this order,
are unmodified since being written." It has no memory of how many rows there WERE. AHAC adds
that memory, EXTERNALLY, so a comparison against a point in the past becomes possible: if the
live count has gone down, or the previously anchored head MAC is no longer present at all,
rows were removed after the anchor was taken — regardless of whether the remaining rows still
pass their own internal chain verification.

## Formal properties (proved, Isabelle/HOL, no sorrys)
**AHAC.1 (truncation detection soundness):** `compareAnchor` returns `tail-truncated`
whenever, and only whenever, `current.count < anchor.count`.

**AHAC.2 (rewrite detection soundness):** given `current.count ≥ anchor.count`, `compareAnchor`
returns `rewritten` whenever, and only whenever, the anchored head MAC is absent from the
current MAC set.

**AHAC.3 (intact iff neither fault):** `compareAnchor` returns `intact` exactly when neither
the truncation nor the rewrite condition holds — the three non-`no-anchor` outcomes are
mutually exclusive and jointly exhaustive over `(count comparison, head-MAC presence)`.

## Embodiments
- **Scheduled re-anchoring.** `writeChainAnchor` invoked on a fixed cadence (e.g. by
  `enclave/monitor.ts`) so the maximum undetectable tail-truncation window is bounded by the
  anchor interval.
- **WORM / off-box anchor store.** The default anchor path is inside the repo for development;
  the documented production posture is `ENCLAVE_AUDIT_ANCHOR_DIR` pointed at a write-once or
  off-box medium, raising (not eliminating) the bar against an attacker who also controls the
  primary disk.
- **Multi-stream anchoring.** One anchor log holds interleaved per-stream checkpoints (the
  anchor record carries its own `stream` field), so a single append-only file checkpoints every
  chained audit stream in the deployment.

## What is claimed
(1) A system that periodically checkpoints the head MAC and row count of a hash-chained
append-only log to a store outside that log's own storage medium. (2) A pure comparison
function that classifies the live chain against the last checkpoint into `tail-truncated`
(count decreased), `rewritten` (anchored head MAC absent despite non-decreasing count), or
`intact`. (3) AHAC.1/2/3 formal properties (proved). Not claimed: hash chains, audit logging,
or tamper detection in the abstract — only this specific external-checkpoint-and-compare
construction closing the tail-truncation blind spot of an internal-only hash chain.

## Honesty / scope note
AHAC.1/2/3 proved in `formal/LeapB/AuditHeadAnchorCheckpoint_Properties.thy` (Isabelle/HOL,
no sorrys). Isabelle absent from the deployment image; source-audited via `proofs:check`,
pending kernel confirmation. Live in `artifacts/api-server/src/lib/audit-anchor.ts`
(pre-existing implementation; this disclosure and its formal/patent documentation are new).
AHAC is only as trustworthy as the anchor STORE: an attacker who controls the same disk the
anchor file lives on can rewrite the anchor too — the honest deployment posture (documented in
the module's own header) is an append-only / WORM / off-box anchor location, which RAISES the
bar and is not, by itself, tamper-proof. AHAC detects truncation RELATIVE TO the last anchor;
rows added and then removed entirely between two anchor writes are invisible to it — anchor
often to bound the blind window.
