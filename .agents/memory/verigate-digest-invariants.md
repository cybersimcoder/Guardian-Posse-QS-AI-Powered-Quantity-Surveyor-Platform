---
name: VeriGate digest invariants
description: Rules for the verigate edge/core receipt digest and check-list sync; read before touching lib/verigate-edge or api-server verigateCore.
---

# VeriGate digest + check-list invariants

The edge tier (lib/verigate-edge) produces a digest-stamped receipt; the core
(api-server verigateCore) independently re-derives truth and compares.

## Rule 1 — non-deterministic / host-dependent fields stay OUT of the digested body
Timing/latency telemetry (e.g. `timing { totalMicros, budgetMicros, withinBudget }`)
is returned alongside the receipt, NOT inside the digested receipt body.
**Why:** the digest is a checksum over the receipt body; including host-measured,
run-varying values would make the digest non-reproducible and break the core's
verification. **How to apply:** when adding any measured/environmental field,
attach it to the VerifyResult wrapper, never to the part that gets hashed.

## Rule 2 — edge check list and core re-derivation must stay in lockstep
The core's integrity auditor compares `canonicalize(receipt.checksRun)` against
`canonicalize(truth.checks)` where truth = core re-running `verifyPayload`.
**Why:** adding/removing/reordering an edge check (e.g. the 6th `checkConsistency`)
changes checksRun; if the core path doesn't run the identical check set, every
receipt fails integrity. **How to apply:** any edge-check change must flow through
the same shared `runChecks` both tiers use — do not fork the check list.

## Rule 3 — honesty labeling for consistency rules
Consistency rules are declarative and can be `soft` (⇒ caveated) or `hard`
(⇒ rejected). UI copy must not claim the check "rejects" impossible combos in
general — state the rule's actual disposition. The shipped link16
supersonic-low-altitude rule is soft (caveats); uas airborne-dead-battery is hard.

## Context
- Digest is a non-keyed checksum: tamper-evidence, NOT authentication. Per-node
  signing is unbuilt/proposed.
- Core "agents" are deterministic heuristics, not LLM-grounded; calibration is a
  pass-through. Keep these labeled honestly in any UI.
- VeriGate UI lives in artifacts/atombeam-grid (`/verigate`), NOT verified-legal-ai.
