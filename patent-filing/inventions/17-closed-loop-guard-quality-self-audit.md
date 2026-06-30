# Invention Disclosure #17 — Closed-Loop Self-Audit of Guard Quality that Feeds Self-Calibration

> Source-of-truth disclosure. The filing packet in
> `applications/17-closed-loop-guard-quality-self-audit.md` is derived from this. Honesty rules
> per `applications/_TEMPLATE.md`: claim only the specific applied combination, never the
> classical primitives (a precision ratio, a coverage fraction, a min() of two rates, a mean of
> available terms); preserve every disclaimer (insufficient-data exclusion; tamper-evident not
> tamper-proof; a health score is evidence not proof); never fabricate metrics, dates, or
> numbers.
>
> **Deliberate exclusion (trade secret).** The specific numeric thresholds (minimum
> resolved-sample counts, any score cutoffs) inherit the trade-secret treatment of #16's
> bounded-calibration constants and must never be transcribed as concrete values — only their
> symbolic roles are described.

## Inventor / assignee
- Inventor: James Michael Collins
- Assignee: Guardian Posse, LLC (Velocity Capital Growth)
- Conception / reduction-to-practice: TODO — corroborate before counsel (do not invent)
- Status: pre-filing draft; provisional to be filed (see `../STATUS.md`)

## Field
Governance and observability of automated trade-decision guard layers; specifically, scoring the
**quality of a trading system's own guards** and feeding that score back into the guards.

## Shared technical substrate
Same pure-deterministic, I/O-separated, replayable, fail-open guard substrate as #16. This audit
consumes the replayable verdicts and the tamper-evident decision ledger those guards produce.

## The problem
Trading systems report trade performance (returns, Sharpe, drawdown) but **not the quality of
their own safety guards**. Operators cannot tell whether a veto is earning its keep, whether
position reconciliation is voting on real multi-source evidence, or whether the decision record
is deterministic and tamper-free. And even when such metrics are computed, they are typically
dashboards a human reads — they do **not feed back** into the system's behavior.

## The construction — three guard-quality pillars + loop closure
A **pure aggregator** scores guard quality as a first-class 0..1 health report across three
structurally different pillars:

- **Pillar 1 — Veto precision (from #16):** `correct / (correct + miss)` over resolved
  counterfactual shadows; reported **insufficient-data and excluded** from the overall score
  below a minimum resolved-sample count, rather than scored as 0.
- **Pillar 2 — Reconciliation quality:** `score = quorumCoverage · (1 − archivedRatio)`, where
  `quorumCoverage` is the fraction of tracked positions whose latest verdict drew on a
  multi-source quorum (≥ 2 independent broker signals) and `archivedRatio` is the fraction
  force-closed. A high score means positions are voted on with real corroboration and hysteresis
  is keeping transient blips out of the archive (see #18).
- **Pillar 3 — Determinism:** `min(integrityRate, reproductionRate)`, where `integrityRate` is
  the fraction of tamper-evident decision chains that still verify and `reproductionRate` is the
  fraction of decisions that replay byte-for-byte from their seed. The **worse of the two** is
  taken — a perfect replay rate cannot excuse a tampered chain, and vice versa.

The **overall score is the mean of only the available (non-null) pillars**, so a pillar that
lacks data lowers neither numerator nor denominator (it is never silently scored as 0).

### The inventive point — loop closure
Pillar 1 is **not an independent vanity metric**: it is the *same* precision measurement that
#16's self-calibration consumes to loosen/tighten the veto. The self-audit therefore **closes
the loop** — the system measures the quality of a guard and feeds that measurement back into the
guard's own thresholds. Guard quality becomes **both an observable** (for operators) **and an
actuator** (for the system).

Reference implementation: `server/selfAudit.ts` (`scoreRegretPillar`, `scoreReconPillar`,
`scoreDeterminismPillar`, `buildSelfAuditReport`), surfaced at `GET /api/admin/self-audit`.
Determinism inputs derive from a per-portfolio hash-chained decision ledger
(`server/decisionChain.ts`, `verifyChain`) and a deterministic replay harness.

## What we believe is novel / inventive (claim seeds)
- Treating **guard quality (not trade P&L)** as the scored quantity, across three structurally
  different guard types, with a principled **insufficient-data exclusion** rule (mean of
  available pillars only).
- **Closing the measurement → actuation loop**: the audit's Pillar-1 output is literally the
  calibration input of #16, rather than terminating at a human dashboard.
- **Conservative-by-construction composites**: worst-of (`min`) for determinism; coverage
  discounted by force-close ratio for reconciliation — resisting a single flattering sub-metric
  masking a real failure.

## Advantages
- Gives operators a single, honest 0..1 view of guard health that cannot be gamed by one rosy
  sub-metric or by a pillar that simply lacks data.
- Turns an audit metric into a control input, so the system self-corrects rather than waiting on
  a human to read a chart.

## Worked embodiment
With enough resolved shadows, Pillar 1 = veto precision; Pillar 2 = quorum coverage × (1 −
archived ratio); Pillar 3 = min(chain-integrity rate, replay-reproduction rate). If the veto
pillar lacks samples it is excluded and the overall score is the mean of Pillars 2 and 3. The
emitted Pillar-1 precision is the exact value #16's calibrator reads on its next pass to nudge
the veto thresholds — demonstrating the closed loop.

## Why non-obvious (for PART D, not the spec)
Trading dashboards report P&L-quality metrics and stop there; SRE/health-scoring composites
exist but are read by humans. The non-predictable combination is scoring *guard* quality across
three heterogeneous guard types with an exclusion-not-zero rule and conservative worst-of
composites, **and** wiring one pillar back in as the controller input for the guard it measures.

## Honest scope limits
- A health score is **evidence** of guard quality, not a proof of correctness or future
  performance.
- Pillar 3 depends on a **tamper-evident, not tamper-proof**, ledger and a replay harness.
- Pillars excluded for insufficient data report exactly that; they are not a pass.
- Minimum-sample counts and any cutoffs are **configurable** (and their values are trade secret).
- No classical primitive (a precision ratio, a coverage fraction, a `min` of two rates, a mean)
  is claimed standing alone.

## Alternative embodiments (for claim breadth)
- Additional pillars (e.g., latency-budget adherence, data-freshness) folded into the same
  exclusion-aware mean.
- Weighting pillars by confidence/sample size rather than an unweighted mean.
- Feeding back more than one pillar (e.g., reconciliation quality gating archive eligibility).
- Signing the health report for third-party attestation.

## Prior-art seed (expand for IDS)
- Trading-system performance/risk reporting (returns, Sharpe, drawdown).
- SRE / service-health composite scoring; SLO error budgets.
- Tamper-evident / hash-chained audit logs and reproducible-replay frameworks.
- Closed-loop / self-adaptive control and autonomic-computing literature.
- Applicant's own public disclosures of the system (note the § 102(b) date).
