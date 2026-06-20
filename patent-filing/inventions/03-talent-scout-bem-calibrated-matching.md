# Invention Disclosure — Talent Scout: BEM-Rubric Calibrated Matching

## 1. Title
Explainable candidate–role matching that scores keyword overlap across a
behavior-engineering rubric, learns per-tag and per-cell weights from recruiter
feedback, calibrates to a reply probability, and gates on a fairness audit.

## 2. Status
Stage: disclosure-ready. (Mirror `STATUS.md`.)
**Engineering opinion: this is the weakest of the four — the building blocks are
each prior art; only the specific combination is a candidate. The attorney should
pressure-test novelty hard before investing in a filing.**

## 3. Inventor(s) & assignee
- Inventor(s): James Michael Collins
- Conception date: 2026-06-20
- Assignee: Guardian Posse, LLC (confirm assignment)

## 4. Field of the invention
Automated candidate–job ranking / recruiting decision support.

## 5. Background / problem
A single opaque "match %" is neither explainable nor auditable, and it does not
tell a recruiter *why* a candidate fits or where the risk is. Recruiters also
want the system to learn from their accept/reject behavior without an
unexplainable black box, and regulated jurisdictions (e.g. NYC Local Law 144)
require bias auditing of automated employment decision tools.

## 6. Summary of the invention
Candidate and role are reduced to keyword **tags**; each tag is classified into a
cell of Gilbert's six-cell **Behavior Engineering Model (BEM)**; the match score
is the sum, per cell, of overlapping tag weights times an operator-controlled
**cell weight**, yielding an explainable six-axis breakdown instead of one number.
Per-tag weights are nudged by recruiter feedback; per-cell weights are nudged by a
capped **exponential moving average** of the same feedback. The raw score is
mapped to a **reply probability** via Platt scaling (only when the fit is
trustworthy), and a **four-fifths-rule** bias audit (with Fisher's exact test on
small samples) flags adverse impact.

## 7. Detailed description (the actual method)
Honesty note carried from source: `scoutScoring.ts` documents the base scorer as
"no AI inside … straightforward keyword-weighted scoring … no reinforcement
learning, no LLMs." BEM is explicitly attributed to Gilbert (1978). These
disavowals must be preserved.

**Tags** (`scoutScoring.ts`, `extractTags`/`profileToTags`): lowercase, split on
non-alphanumeric except `+ # -` (to preserve `c#`, `sec+`, `iso-27001`), drop
stopwords, cap at `TAG_MAX = 64`, append synonym canonicalizations.

**Base score** (`scoreCandidate`):
`Score = Σ_{t ∈ (candidate ∩ sequence)} W(t)`, default `W = 1.0`, learned
`W ∈ [-1.0, 2.0]`.

**Feedback learning** (`applyFeedback`): per-tag deltas
accept +0.15, reject −0.10, skip −0.02, reply +0.25, clamped to [−1, 2].

**BEM rubric** (`bem.ts`): cells K, C, M, I, T, E (individual×{info,instr,motiv}
and environment×{…}). Rule-based `classifyTag` (substring patterns, precedence
order C, M, T, E, K; confidence 1.0 on hit, 0.5 on K-fallthrough). Default cell
weights `{K:1, C:1.5, M:1, I:0, T:1, E:1}` — Capacity up-weighted to operationalize
Gilbert's "worthy performance = accomplishments"; `I` (environmental information)
defaults to 0 because it cannot be honestly inferred from a profile ("interview
required", enforced as a type-level invariant — the classifier never emits `I`).

**BEM score** (`scoreCandidateBEM`):
`Score_BEM = Σ_{cell} ( Σ_{t ∈ cell ∩ overlap} W(t) ) × W_cell`.
A hard reachability floor zeroes the score for candidates with no valid email
(`disqualifiedReason = "no_reachable_email"`).

**Cell-weight learning** (`applyCellFeedback`): net cell delta =
`α · clamp(Σ tagDelta in cell, ±CAP)`, with `α = BEM_CELL_EMA_ALPHA = 0.05` and
`CAP = BEM_CELL_PER_EVENT_DELTA_CAP = 1.0`, cell weights clamped to [0, 2].

**Calibration** (`services/plattCalibration.ts`): `P(reply) = σ(A·Score + B)`,
A,B fit by Newton's method on smoothed NLL targets
`t₊ = (N₊+1)/(N₊+2)`, `t₋ = 1/(N₋+2)`; marked trustworthy only when N≥20 and
positives≥3.

**Bias audit** (`services/biasAudit.ts`): impact ratio
`Ratio_g = SelectionRate_g / max_g SelectionRate_g`; `flagged` when Ratio < 0.8
and group n ≥ 30; Fisher's exact (two-sided) for significance on small samples.

## 8. Example embodiment
A nuclear-decommissioning role's tags classify into T (tools: `primavera`, `p6`)
and C (accomplishments). A candidate matching mostly T but no C scores high on the
Instrumentation axis and low on Capacity — the recruiter sees the six-axis
breakdown, accepts; `applyFeedback` raises those tag weights, `applyCellFeedback`
nudges the T cell up by α·Σδ. Over the cohort, the four-fifths audit confirms no
flagged adverse impact (n≥30 groups).

## 9. Candidate claims (DRAFT — for attorney to refine)
**Independent (method):** A method for ranking candidates for a role, comprising:
extracting keyword tags from candidate and role text; classifying each tag into
one of a plurality of cells of a behavior-engineering rubric; computing a score as
a sum over cells of (a sum of learned weights of overlapping tags in the cell)
multiplied by an operator-controlled per-cell weight; updating the per-tag weights
by a feedback-signal-specific increment and the per-cell weights by a capped
exponential moving average of the same feedback; and outputting a per-cell score
breakdown.

**Dependent:** wherein a designated environmental-information cell is excluded
from automated scoring by a default zero weight; wherein the score is mapped to a
reply probability by a logistic transform applied only above minimum sample
thresholds; wherein an adverse-impact audit applies the four-fifths rule with a
Fisher's exact significance test; wherein a candidate lacking a validated contact
address is assigned a zero score.

## 10. Novelty — what is believed new
The specific **combination**: a BEM six-cell rubric as the scoring basis with an
intentionally non-inferable cell, dual-granularity learning (per-tag increments +
capped-EMA per-cell), reply-probability calibration gated on trustworthiness, and
an integrated four-fifths/Fisher fairness gate — producing an explainable,
auditable matcher. **No individual component is claimed as new.**

## 11. Known / suspected prior art to discuss with counsel
Gilbert's Behavior Engineering Model (1978) — explicitly prior art; TF-IDF /
keyword-overlap matching; learning-to-rank with feedback; Platt scaling (1999);
EEOC four-fifths rule; Fisher's exact test; existing ATS/sourcing matchers and
bias-audit tools (NYC LL144 vendors). The attorney should weigh obviousness of
combining known parts heavily here.

## 12. Enablement & best mode
Fully enabled by the cited source with the stated constants
(TAG_MAX 64, weights [−1,2], deltas, α 0.05, cap 1.0, cell range [0,2], Platt
n≥20/pos≥3, four-fifths 0.8, small-sample n≥30).

## 13. Drawings needed
- Pipeline: text → tags → BEM classification → per-cell weighted score → six-axis
  breakdown.
- Dual feedback loop (per-tag + per-cell EMA).
- Calibration curve and bias-audit decision flow.

## 14. Public disclosure log (bar-date critical)

| Date | Event | What was disclosed | Disclosed by |
|---|---|---|---|
| 2026-06-20 | Method described in this disclosure document, committed to the Guardian Posse / Energration monorepo and deployed to the public Replit environment. The Kojie Talent Scout site exposes the matching and breakdown approach. | BEM-calibrated matching algorithm, discipline ontology, score decomposition | James Michael Collins |

**Bar date notice:** The one-year grace period under 35 U.S.C. § 102(b)(1)(B) begins **2026-06-20**. A U.S. non-provisional application must be filed by **2027-06-20** to preserve domestic rights. Consult counsel immediately for PCT/international coverage.

## 15. Honest scope limits
Deterministic keyword scoring — no semantic/LLM matching; substring tag
classification is coarse; BEM was designed for in-role evaluation, here applied to
noisier pre-hire profile data (the `I` cell is explicitly interview-only). All
components are prior art; the candidate IP is only the combination.
