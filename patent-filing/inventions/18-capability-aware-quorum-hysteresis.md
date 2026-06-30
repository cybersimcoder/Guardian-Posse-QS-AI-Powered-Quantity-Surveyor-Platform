# Invention Disclosure #18 — Capability-Aware Multi-Source Quorum + Hysteresis State Machine Against Phantom Position Closes

> Source-of-truth disclosure. The filing packet in
> `applications/18-capability-aware-quorum-hysteresis.md` is derived from this. Honesty rules per
> `applications/_TEMPLATE.md`: claim only the specific applied combination, never the classical
> primitives (a voting quorum, a debounce/hysteresis state machine); preserve every disclaimer
> (fail-safe polarity; configurable thresholds); never fabricate data, dates, or numbers.
>
> **Deliberate exclusion (trade secret).** The specific numeric gate values (the consecutive-
> absence count K and the minimum dwell-time window) inherit the trade-secret treatment of #16's
> calibration constants and must never be transcribed as concrete values — only their symbolic
> roles (a count gate and a time gate) are described.

## Inventor / assignee
- Inventor: James Michael Collins
- Assignee: Guardian Posse, LLC (Velocity Capital Growth)
- Conception / reduction-to-practice: TODO — corroborate before counsel (do not invent)
- Status: pre-filing draft; provisional to be filed (see `../STATUS.md`)

## Field
Reconciliation of automated-trading positions against brokerage state; specifically, safely
deciding when a position open in the system's book but absent at the broker may be force-closed.

## Shared technical substrate
Same pure-deterministic, I/O-separated, replayable, fail-open/fail-safe guard substrate as #16
and #17. The quorum and the state transition are pure functions; a thin service layer supplies
the broker snapshots.

## The problem (phantom closes)
Reconciliation force-closes "orphan" positions — open in the system's book but absent at the
broker. Acting on a **single absent snapshot is dangerous**: a transient API error, a truncated
bulk response, or one lagging endpoint can make a live position momentarily look gone, and
force-closing on that noise **realizes a phantom P&L and corrupts the book**.

## The construction — two cooperating pure defenses

### 1. Capability-aware, asymmetric conservative quorum
Several independent broker signals — open positions, open orders, and (where the adapter
supports it) recent account activities — each vote **present / absent / unknown**. The verdict is
deliberately **asymmetric (present-dominant)**:
- **present** if *any* available source says present (a present vote protects the position);
- **absent** only when at least one source answered and *none* said present;
- **unknown** if no source is available.

Crucially it is **capability-aware**: no specific endpoint is mandatory, so the quorum adapts to
whatever a given broker adapter can expose and degrades gracefully across heterogeneous adapters.

### 2. Hysteresis state machine: LIVE → SUSPECT → QUARANTINE → ARCHIVED
A position becomes **archived (force-close eligible) only after a dual count-and-time gate**: at
least *K* consecutive **absent** verdicts **and** a minimum wall-clock window elapsed since it
first became SUSPECT. Transition rules:
- a single **present** verdict at any non-terminal state recovers it straight to **LIVE**;
- **unknown** verdicts neither advance nor reset (they **hold**);
- **ARCHIVED** is terminal.

Reference implementation: `server/reconState.ts` (`quorumVote`, `nextReconState`,
`RECON_CONFIG`).

## What we believe is novel / inventive (claim seeds)
- A **capability-aware, present-dominant** quorum where absence requires consensus (at least one
  source answered and none says present) — the correct safety polarity for avoiding phantom
  closes — that adapts its source membership to broker capability.
- A **dual count-and-time hysteresis gate** for the irreversible force-close: neither a burst of
  rapid polls (count alone) nor a single long gap (time alone) can trigger archival.
- The coupling of the asymmetric quorum to the four-state hysteresis machine with present →
  immediate-recover, unknown → hold, ARCHIVED → terminal semantics.

## Advantages
- Eliminates a class of phantom force-closes caused by transient/partial broker-data gaps.
- Works across heterogeneous broker adapters without requiring any one endpoint.
- Pure and deterministic, so every reconciliation verdict and state transition is replayable and
  auditable (and feeds #17's Pillar-2 reconciliation-quality score).

## Worked embodiment
A position's broker snapshot momentarily omits it: open-orders source votes absent, open-
positions source is briefly errored (unknown), activities unsupported. No source says present and
one answered absent → verdict absent → state advances LIVE → SUSPECT. On the next poll the
positions source recovers and votes present → verdict present → state snaps back to LIVE; no
archival, no phantom close. Only after *K* consecutive absent verdicts spanning the minimum dwell
window does a position reach ARCHIVED and become force-close eligible.

## Why non-obvious (for PART D, not the spec)
Voting quorums and debounce/hysteresis machines are each well known, but the non-predictable
combination is the **present-dominant, capability-aware quorum** (absence-requires-consensus,
membership varies with adapter capability) coupled to a **dual count-AND-time** gate on an
*irreversible* financial action — chosen specifically for the asymmetric cost of a phantom close
versus a delayed legitimate one.

## Honest scope limits
- The polarity is intentionally **fail-safe** (bias toward keeping a position live); it can delay
  a legitimate close, which is the accepted trade-off.
- The count K and dwell window are **configurable** (and their values are trade secret).
- The quorum is only as good as the broker signals available; with no source it returns unknown
  and holds.
- No classical primitive (a voting quorum, a hysteresis/debounce state machine) is claimed
  standing alone.

## Alternative embodiments (for claim breadth)
- Additional broker signals (fills, ledger entries) as further quorum members.
- Weighted votes by source reliability instead of flat present-dominant logic.
- Adaptive K / dwell window as a function of recent broker-feed reliability.
- Applying the same present-dominant quorum + dual-gate hysteresis to other irreversible
  reconciliation actions beyond force-close.

## Prior-art seed (expand for IDS)
- Broker / position reconciliation and trade-break exception handling.
- Voting / quorum and consensus mechanisms under partial availability.
- Debounce / hysteresis state machines in monitoring and control systems.
- Capability negotiation / graceful degradation across heterogeneous adapters.
- Applicant's own public disclosures of the system (note the § 102(b) date).
