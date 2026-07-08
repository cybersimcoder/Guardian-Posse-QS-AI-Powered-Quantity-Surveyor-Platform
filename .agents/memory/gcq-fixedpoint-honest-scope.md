---
name: GCQ fixed-point local-optimality honest scope
description: Why GCQ.3 (Isabelle) is stated against a held-fixed partition rather than full re-optimised reassignment.
---

When formalizing "a Lloyd/LBG-style fixed point is a local optimum" (single-codeword
replacement cannot decrease distortion), there are two materially different claims:

1. **Fixed-assignment / coordinate-wise stationarity** (true, standard, directly provable
   from the majority-centroid-optimality lemma): replacing one codeword cannot decrease cost
   when the cluster membership induced by the fixed point is held fixed.
2. **Full-reassignment global local-min** (replacing one codeword AND re-optimising every
   point's nearest-neighbour assignment can never decrease *true* total distortion): hand
   analysis found this is NOT a trivial corollary of (1) — a challenger codeword can pull
   points that previously belonged to *other* clusters closer, and there is no compensating
   bound forcing the sum to stay non-negative overall. No counterexample was found by hand
   either, so the claim's truth value is genuinely unclear without deeper work.

**Why:** proving (2) as if it were (1) would be a dishonest strength inflation — this
codebase's formal-proofs conventions treat that as a serious violation (see
formal-proofs-honesty-gate.md, verification-claims-honesty.md).

**How to apply:** when a "fixed point is locally optimal" theorem is requested for any
Lloyd/k-means/LBG-style discrete iterative algorithm, default to formalizing and proving
claim (1) (introduce an explicit `assignment_cost data cb_ref cb` — cost of `cb` under the
partition induced by `cb_ref`, not by `cb` itself) and state the (2)-style stronger claim as
explicitly out of scope in both the `.thy` header and the mirroring code docstring/patent
doc, rather than either sorry-ing it or asserting it as proved. See
`formal/LeapB/GCQ_Properties.thy` (GCQ.3) for the worked pattern.
