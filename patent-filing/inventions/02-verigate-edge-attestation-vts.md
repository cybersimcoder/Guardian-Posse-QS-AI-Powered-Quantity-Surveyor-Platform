# Invention Disclosure — VeriGate Edge Attestation & Trust Score (VTS)

## 1. Title
Deterministic edge attestation pipeline that fuses heterogeneous integrity checks
into a single bounded, severity-gated trust score and a tamper-evident receipt
within a fixed latency budget.

## 2. Status
Stage: disclosure-ready. (Mirror `STATUS.md`.)

## 3. Inventor(s) & assignee
- Inventor(s): James Michael Collins
- Conception date: 2026-06-20
- Assignee: Guardian Posse, LLC (confirm assignment)

## 4. Field of the invention
Real-time integrity verification of decoded data payloads at the network edge.

## 5. Background / problem
Edge devices must decide, in microseconds and deterministically, whether a decoded
payload can be trusted. Multiple independent checks (codebook round-trip, schema,
numeric range, silent-corruption checksum, drift, consistency) each yield partial
evidence of different severity. Naively averaging them lets a single critical
failure be masked by many passing checks; naive AND-ing throws away the useful
"how close to the edge" margin of continuous checks. A method is needed that
(a) combines heterogeneous evidence, (b) makes a single hard failure dominate by
construction (not a bolted-on clamp), (c) preserves continuous margins, and
(d) emits a reproducible, tamper-evident receipt fast enough for the hot path.

## 6. Summary of the invention
Each check is mapped to a **reliability** value rᵢ ∈ [ε_hard, 1] according to its
outcome and severity, and the reliabilities are combined as a **weighted
geometric mean in the log domain** to produce a trust score T ∈ [ε_hard, 1].
Severity gating is **intrinsic** to the math: because the combiner is
multiplicative in log space, a single hard-failed check (rᵢ = ε_hard) bounds the
whole score, with no post-hoc override. A separate verdict (verified / caveated /
rejected) is derived from the worst check severity, and the result is stamped into
a digest-bearing attestation **receipt**, all within a measured latency budget.

## 7. Detailed description (the actual method)
Implemented in `lib/verigate-edge/src/verifier.ts` (`computeVts`, `EdgeVerifier`),
with reliability mapping in `reliabilityOf` and weights in
`lib/verigate-edge/src/registry.ts` (`DEFAULT_VTS`). Checks in
`lib/verigate-edge/src/checks.ts`.

**Reliability mapping** (`reliabilityOf`):
- failed HARD check → `ε_hard` (default 1e-4)
- failed SOFT check → `ε_soft` (default 0.5), ε_hard ≪ ε_soft
- passing check with a continuous margin m → `ρ_floor + (1 − ρ_floor)·m`
- passing structural/binary check (no margin) → 1 (identity)
- non-finite/poisoned reliability → collapses to ε_hard (fail-closed)

**Margin** for a numeric field (`checks.ts`, `insideMargin`):
`m = 1 − |value − center| / half_width`.

**Combiner** (`computeVts`):
```
T = exp( Σ wᵢ · ln rᵢ  /  Σ wᵢ )      ∈ [ε_hard, 1]
confidence = round(100 · T)
```
where wᵢ is the weight of the check's family (checkId prefix), defaulting to a
configured default weight; non-positive/non-finite weights fall back to 1.

**Default weights** (`DEFAULT_VTS`, registry): codebook / schema / range /
corruption / codeword = 2.5; drift = 0.8; consistency = 1.5.

**Verdict** (`deriveVerdict`): any hard failure → `rejected`; else any soft
failure → `caveated`; else `verified`.

**Receipt** (`EdgeVerifier.verify`): builds an `UnsignedReceipt`
(receiptId, contractVersion, inputHash, codebookVersion, checksRun, verdict,
confidence, latencyMicros, issuedAt) and stamps `digest = digestReceipt(body)`
(SHA-256 over canonical JSON) → tamper-evident `AttestationReceipt`. Latency is
measured and compared against a `fastPathBudgetMicros`.

**Provable properties** (documented in source and on the public page):
1. Bounded: T ∈ [ε_hard, 1].
2. Monotone: raising any check's margin never lowers T.
3. Intrinsic severity gating: one hard failure bounds T ≤ ε_hard^(wᵢ/Σw).

## 8. Example embodiment
A payload passes schema and range with margins 0.9 and 0.7 but fails the
codebook round-trip (hard). reliability of the codeword check = ε_hard = 1e-4;
the log-domain combiner drives T toward zero regardless of the passing checks →
verdict `rejected`, confidence ≈ 0, with a digest-stamped receipt explaining
which check failed — produced inside the microsecond budget.

## 9. Candidate claims (DRAFT — for attorney to refine)
**Independent (method):** A method for attesting a decoded payload at an edge
device, comprising: executing a plurality of integrity checks, each producing an
outcome, a severity, and optionally a continuous margin; mapping each check to a
reliability value in a bounded interval, wherein a failed check of a first
severity is mapped to a first floor value and a failed check of a second, lower
severity is mapped to a higher floor value, and a passing check with a margin is
mapped between a reliability floor and one in proportion to the margin; combining
the reliabilities as a weighted geometric mean to produce a bounded trust score
such that a single failed check of the first severity bounds the trust score; and
emitting a receipt comprising the trust score, a verdict derived from the worst
severity, and a content digest of the receipt.

**Dependent:** wherein the geometric mean is computed in the log domain as
`exp(Σ wᵢ ln rᵢ / Σ wᵢ)`; wherein a non-finite reliability collapses to the first
floor value; wherein the margin is `1 − |value − center|/half_width`; wherein the
emitting occurs within a fixed latency budget and the receipt records measured
latency; wherein one of the checks is the codeword round-trip attestation of
disclosure #01.

## 10. Novelty — what is believed new
**The combiner math itself is NOT claimed as new** — the source explicitly
documents it as the classical weighted noisy-AND / log-evidence family. The
candidate novelty is the **system**: the specific per-check reliability/severity
mapping (hard/soft floors + continuous-margin reliability + fail-closed
collapse), the property that severity gating falls out of the multiplicative math
rather than a post-hoc clamp, and the integration into a fixed-budget
deterministic edge attestation that emits a digest-bearing receipt — including
the codeword round-trip check as one input.

## 11. Known / suspected prior art to discuss with counsel
Weighted geometric mean / log-opinion-pool evidence fusion; noisy-AND; Dempster–
Shafer / Bayesian sensor fusion; trust/reputation scoring; remote attestation
(TPM/DICE) and signed measurement receipts. The attorney must assess whether the
specific mapping + intrinsic-gating + edge-receipt combination is non-obvious.

## 12. Enablement & best mode
Fully enabled by the cited source. Best mode: ε_hard = 1e-4, ε_soft = 0.5,
margin-based continuous reliability, family weights per `DEFAULT_VTS`, SHA-256
receipt digest over canonical JSON, hot-path latency measured against a budget.

## 13. Drawings needed
- Pipeline diagram: checks → reliability mapping → weighted log-geometric-mean →
  trust score + verdict → digest receipt.
- Graph showing one hard failure collapsing T despite other passing checks.
- Receipt structure diagram.

## 14. Public disclosure log (bar-date critical)

| Date | Event | What was disclosed | Disclosed by |
|---|---|---|---|
| 2026-06-20 | Method described in this disclosure document, committed to the Guardian Posse / Energration monorepo and deployed to the public Replit environment. The AtomBeam VeriGate page publicly documents the combiner formula and its three provable properties. | VTS weighted geometric-mean combiner, `vts_bounded` / `vts_cons_mono_second` Isabelle theorems, AttestationReceipt structure | James Michael Collins |

**Bar date notice:** The one-year grace period under 35 U.S.C. § 102(b)(1)(B) begins **2026-06-20**. A U.S. non-provisional application must be filed by **2027-06-20** to preserve domestic rights. Consult counsel immediately for PCT/international coverage.

## 15. Honest scope limits
The combiner is classical and is not itself claimed as the invention. The per-check
margins are designed heuristics calibrated on **synthetic** data, not
field-validated. Reliability floors are configured constants, not learned. The
receipt digest is tamper-evident, not a public-key signature by itself.
