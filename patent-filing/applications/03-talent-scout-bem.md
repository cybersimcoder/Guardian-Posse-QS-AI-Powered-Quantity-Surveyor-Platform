# Non-Provisional Utility Application Packet — #03 Talent Scout (BEM-Rubric Calibrated Matching)

> Source disclosure: `inventions/03-talent-scout-bem-calibrated-matching.md`. Honesty rules
> per `_TEMPLATE.md`. This packet is filing-preparation assistance, not legal advice.
> Engineering note carried from the disclosure: this is the engineering-weakest candidate in
> the portfolio — every building block is independently known, and only the specific applied
> combination is a candidate for protection. Counsel should pressure-test novelty hard before
> investing in a filing. See PART D for an honest §101/§103 assessment.

---

## Filing checklist (this application)
- [ ] PART A saved as DOCX for upload
- [ ] PART B drawings drafted
- [ ] PART C ADS entered (PTO/AIA/14)
- [ ] PTO/AIA/01 declaration signed (title matches PART A)
- [ ] Entity status decided (micro vs small)
- [ ] PART E references searched + filed as IDS
- [ ] Fees paid; receipt saved; STATUS.md updated

---

## PART A — SPECIFICATION

### Title of the Invention
DISCIPLINE-CALIBRATED SIX-CELL RUBRIC MATCHING OF STRUCTURED CANDIDATE RECORDS WITH DUAL-GRANULARITY FEEDBACK LEARNING, A NON-INFERABLE EXCLUDED CELL, AND AN INTEGRATED ADVERSE-IMPACT GATE

### Cross-Reference to Related Applications
This application claims the benefit of U.S. Provisional Application No. 63/XXX,XXX, filed
June 22, 2026, the entire disclosure of which is incorporated herein by reference.
*(Fill in the real provisional number from your filing receipt; if no provisional was
actually filed for this invention, replace this section with "Not applicable.")*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to automated decision-support for candidate–role
ranking in recruiting systems, and more particularly to a deterministic, explainable, and
auditable scoring pipeline that decomposes a match into a fixed set of rubric axes and learns
from operator feedback at two granularities.

**The problem.** Automated candidate–role ranking tools commonly emit a single opaque "match
percentage." Such a single number is neither explainable nor auditable: it does not tell an
operator *why* a candidate fits, where the risk lies, or which axis of fit is weak. A single
scalar also conflates dimensions that ought to be separated — for example, the credentials a
person holds versus the accomplishments a person has demonstrated versus the tools and
environment a role requires — so an operator cannot tell a credential-rich but
accomplishment-poor candidate from the reverse, even though the two warrant very different
decisions. A further failure mode arises when a system attempts to infer, from an external
profile, a dimension that the profile cannot honestly support (for example, the clarity of
expectations and feedback the candidate experienced at past roles); inferring such a dimension
from profile text manufactures confidence that the data does not justify. Finally, recruiting
decision-support that learns from operator behavior typically updates only one set of
parameters, so the system cannot simultaneously learn fine-grained item preferences and
coarse-grained axis preferences without one washing out the other; and in regulated
jurisdictions an automated employment decision tool must be testable for adverse impact, yet
adverse-impact testing is frequently bolted on after the fact rather than integrated into the
same pipeline that produces the scores. There is a need for a candidate–role matcher that is
deterministic and explainable on a fixed set of axes, that refuses to score an axis it cannot
honestly infer, that learns at two granularities without one overwhelming the other, and that
carries an adverse-impact test as part of the same pipeline.

### Brief Summary of the Invention

A matcher reduces candidate and role text to a bounded set of keyword tags, classifies each
tag by deterministic rule into one of a fixed set of rubric cells, and computes a score as a
sum, over the cells, of the overlapping per-tag weights in a cell multiplied by an
operator-controlled per-cell weight — yielding a per-cell breakdown instead of a single
number. The rubric reserves one designated cell as non-inferable: the classifier never emits
that cell and its default cell weight is zero, so the corresponding dimension is surfaced as
requiring human interview rather than silently scored from profile text. Operator feedback
updates the model at two granularities: per-tag weights are nudged by a feedback-signal-
specific increment, while per-cell weights are nudged by a capped exponential moving average
of the same feedback so that a coarse axis preference accumulates without a single high-tag
candidate dominating it. The raw score is optionally mapped to a reply probability by a
logistic transform, surfaced as a probability only when sample-size thresholds are met, and an
integrated adverse-impact audit applies a four-fifths impact-ratio test with a Fisher's exact
significance test on small samples. The technical effect is a deterministic, explainable,
auditable ranking with an axis-level breakdown, two-rate feedback learning, an honest
non-inferable axis, and an in-pipeline fairness gate.

### Brief Description of the Several Views of the Drawing

- FIG. 1 is a block diagram of the matching pipeline: candidate and role text → tag
  extraction → per-tag rule-based cell classification → per-cell weighted scoring → per-cell
  breakdown output.
- FIG. 2 is a flowchart of the per-tag scoring and cell-aggregation method, including the
  reachability floor short-circuit.
- FIG. 3 is a diagram of the dual-granularity feedback loop: a feedback signal produces a
  per-tag weight delta, and the same per-tag delta drives a capped exponential-moving-average
  update of the per-cell weights via the cached tag-to-cell map.
- FIG. 4 is a diagram of the six-cell rubric taxonomy showing the designated non-inferable
  cell that the classifier never emits and that defaults to zero weight.
- FIG. 5 is a flowchart of the optional calibration and adverse-impact gate: raw score →
  logistic reply-probability transform gated on sample thresholds, and a four-fifths
  impact-ratio test with a Fisher's exact small-sample significance test.

### Detailed Description of the Invention

The following describes embodiments in sufficient detail to enable a person of ordinary skill
to make and use the invention, and discloses the best mode contemplated. The pipeline is
deterministic: every stage is a pure function of its inputs, and there is no machine-learned
language model, no semantic embedding, and no reinforcement learning in the scoring path. The
scoring is keyword-weighted deterministic scoring whose weights are nudged by human
accept/reject feedback. The six-cell rubric is a typed application of a published behavior-
engineering taxonomy and is attributed as such; the rubric and its underlying behavioral
theory are not themselves claimed as new.

**Stage 1 — tag extraction (FIG. 1).** Candidate text and role text are each reduced to a
bounded, deduplicated, lowercased set of keyword *tags* by a deterministic tokenizer:

- The input strings (for a role, a brief and optional requirements; for a candidate, the
  concatenation of title, headline, summary, company name, a space-joined skills list, and an
  optional extra free-text field) are joined and lowercased.
- The text is split on runs of characters outside the set `[a-z0-9+#-]`, so that `+`, `#`, and
  `-` are preserved inside tokens (preserving signal-bearing tokens such as `c#`, `sec+`, and
  `iso-27001`), while `.` and `/` act as separators (so punctuation-glued compounds such as
  `and/or` or `planning/scheduling` split into their parts).
- Leading and trailing hyphens are stripped from each token; tokens shorter than `TAG_MIN_LEN
  = 3` characters are dropped; tokens present in a fixed stopword set (English function words
  plus recruiting-brief boilerplate such as "position", "required", "experience") are dropped;
  duplicates are dropped, preserving first-seen (insertion) order for determinism.
- Token accumulation stops at `TAG_MAX = 64` entries to bound the per-tag weight map.
- After the cap, a synonym-canonicalization pass appends canonical forms for domain terms
  recognized in the text (for example, a brief mentioning "Earned Value Management System" and
  "Primavera P6" appends canonical tags such as `evms`, `p6`, and `primavera`), so that a
  candidate and a role that use different surface forms of the same concept still match by
  plain set intersection. These appended canonical tags may grow the set past `TAG_MAX`; this
  is intentional because they are high-precision additions.

**Stage 2 — per-tag rule-based cell classification (FIG. 1, FIG. 4).** Each tag is classified
into exactly one cell of a fixed six-cell rubric. The six cells are denoted by single-letter
codes for compact storage and correspond to a two-axis-by-three-dimension taxonomy of an
individual-repertory axis and an environmental-support axis crossed with information,
instrumentation, and motivation dimensions:

- `K` — Knowledge (individual × information): credentials, education, formal training.
- `C` — Capacity (individual × instrumentation): demonstrated accomplishments and output, not
  titles.
- `M` — Motives (individual × motivation): intrinsic-fit signals such as open-source work,
  portfolio, or writing.
- `I` — Information (environment × information): clarity of expectations and feedback at past
  roles. This is the designated **non-inferable** cell.
- `T` — Instrumentation (environment × instrumentation): tools, platforms, methods, and
  domain tooling a role requires.
- `E` — Environment (environment × motivation): past employers/programs whose presence
  suggests a supportive working environment.

Classification is performed by a deterministic rule: each of the cells `C`, `M`, `T`, `E`, and
`K` owns a set of substring patterns, and a tag is assigned to the first cell, in the fixed
precedence order `[C, M, T, E, K]`, any of whose patterns is a substring of the (already
lowercased) tag; a tag matching no pattern falls through to `K`. The classifier returns a
confidence of `1.0` on a direct pattern hit and `0.5` on the `K` fall-through, so the operator
can see which cells are well-supported and which are weak. The precedence order is chosen so
that the more specific accomplishment (`C`), motive (`M`), tool (`T`), and employer (`E`)
signals win over the generic knowledge catch-all (`K`). The `I` cell has **no pattern set**:
the classifier can never emit `I`. This makes the non-inferability of the environmental-
information dimension a structural invariant of the classifier rather than a runtime
convention — that dimension is surfaced as "interview required," not scored from profile text.

**Stage 3 — per-cell weighted scoring (FIG. 1, FIG. 2).** Let the role tag set be `S`, the
candidate tag set be `D`, and the overlap be `S ∩ D`. Let `W(t)` be the learned weight of tag
`t`, defaulting to `DEFAULT_WEIGHT = 1.0` for any tag with no learned weight and constrained
to the interval `[WEIGHT_MIN, WEIGHT_MAX] = [-1.0, 2.0]`. Let `cell(t)` be the classification
of tag `t`, and let `W_cell(c)` be the operator-controlled per-cell weight of cell `c`,
constrained to `[CELL_WEIGHT_MIN, CELL_WEIGHT_MAX] = [0, 2]`. For each cell `c`, the raw
per-cell score is the sum of the learned weights of the overlapping tags classified into that
cell, and the weighted per-cell score is that raw score times the cell weight:

```
perCellRaw(c)      = Σ_{ t ∈ (S ∩ D),  cell(t) = c }  W(t)
perCellWeighted(c) = perCellRaw(c) · W_cell(c)
Score_BEM          = Σ_{c ∈ {K,C,M,I,T,E}}  perCellWeighted(c)
```

The output is the breakdown — `Score_BEM`, the per-cell raw scores, the per-cell weighted
scores, the count of overlapping tags per cell, and the per-cell classification confidence —
not merely the scalar total. The default per-cell weights are `W_cell = {K: 1.0, C: 1.5,
M: 1.0, I: 0.0, T: 1.0, E: 1.0}`. The Capacity cell `C` is up-weighted to `1.5` by default to
operationalize the rubric's axiom that worthy performance is measured by accomplishments
rather than activity, and the non-inferable cell `I` defaults to `0.0` so that it contributes
nothing to the total unless an operator deliberately raises it with explicit knowledge that
the underlying signal is weak.

**Reachability floor (FIG. 2).** When candidate reachability context is supplied, an
unreachable candidate short-circuits to a total score of zero with a `disqualifiedReason` of
`"no_reachable_email"`: reachability is satisfied only when a non-empty contact address is
present and its validation status is `valid` (a status of `unknown` is treated as not yet
reachable). This hard floor prevents downstream effort being spent on unreachable candidates
regardless of how well their tags match.

**Stage 4 — dual-granularity feedback learning (FIG. 3).** Operator feedback is one of a fixed
set of signals, each with an associated per-tag increment: `accept = +0.15`, `reject = -0.10`,
`skip = -0.02`, and `reply = +0.25`. On a feedback event for a candidate, every tag present on
that candidate has its weight nudged by the signal's increment and re-clamped to `[-1.0, 2.0]`;
the per-tag deltas actually applied are recorded for audit. This is the fine-grained update.

The coarse-grained update reuses the same per-tag deltas to nudge the per-cell weights. Using
a cached tag-to-cell map, the per-tag deltas are summed within each cell to produce a per-cell
driver `Σδ_c`. The driver is first hard-capped in magnitude to `BEM_CELL_PER_EVENT_DELTA_CAP =
1.0`, then applied through an exponential-moving-average factor `BEM_CELL_EMA_ALPHA = 0.05`:

```
Σδ_c            = Σ_{ t : cell(t) = c }  tagDelta(t)
cappedDriver(c) = clamp( Σδ_c , −1.0 , +1.0 )
W_cell(c)      ← clamp( W_cell(c) + 0.05 · cappedDriver(c) , 0 , 2 )
```

The cap is applied *before* the EMA factor so that the maximum net change to any one cell
weight per feedback event is `0.05 · 1.0 = 0.05`; without the cap, a 64-tag candidate whose
tags all land in one cell under a `reply` signal could otherwise push that cell by
`0.05 · 64 · 0.25 = 0.80` in a single event and overwhelm the `[0, 2]` cell range. The
exponential moving average is chosen over a Bayesian posterior because the feedback population
per operator (on the order of tens to low hundreds of events) is too small for a meaningful
posterior and the available signal is a flat accept/reject rather than a probability; the EMA
has a single tuning knob, bounded behavior, and avoids false precision. Cells with no
represented tag in a given feedback event are left unchanged. The net effect is that an
operator whose successful outcomes consistently come from one cell slowly up-weights that
cell's axis while the per-tag weights independently track individual item preferences — two
granularities learning at once without one washing out the other.

**Stage 5 — optional reply-probability calibration (FIG. 5).** The raw score is a ranking
signal whose absolute magnitude has no probabilistic meaning. An optional calibration stage
fits a two-parameter logistic mapping `P(reply) = σ(A · Score + B)` to historic
`(score, replied)` pairs, where `σ` is the logistic function. The parameters `A` and `B` are
fit by Newton's method on a smoothed negative log-likelihood, using smoothed targets
`t₊ = (N₊ + 1)/(N₊ + 2)` for replied samples and `t₋ = 1/(N₋ + 2)` for non-replied samples
(where `N₊` and `N₋` are the counts of positive and negative training points), which prevents
the logistic parameters from being driven to infinity in regions with no counter-examples. The
fit is marked *trustworthy*, and therefore surfaced as a probability rather than as a "not yet
calibrated" indicator, only when there are at least `MIN_SAMPLES = 20` samples and at least
`MIN_POSITIVES = 3` positive (replied) samples and at least one of each class; otherwise the
predictor returns the empirical positive rate and the trustworthy flag is false. The fit also
records the minimum and maximum scores seen so that out-of-distribution inputs can be flagged.

**Stage 6 — integrated adverse-impact gate (FIG. 5).** An adverse-impact audit is computed
over the same pipeline's outcomes. For each demographic group `g` with at least one eligible
member, the selection rate is `rate(g) = selected(g) / n(g)`. The reference group is the group
with the highest selection rate (ties broken by alphabetical key for determinism). The impact
ratio for a group is `ratio(g) = rate(g) / rate(reference)`. A group is *flagged* for adverse
impact when `ratio(g) < FOUR_FIFTHS_THRESHOLD = 0.8` and the group is not below the
small-sample threshold `SMALL_SAMPLE_THRESHOLD = 30`; groups below the threshold are marked
`smallSample` and not flagged on the ratio alone. For significance on small samples, a
two-sided Fisher's exact test is computed on the two-by-two contingency table of each group
against the reference group (selected/not-selected by group/reference), summing the
hypergeometric probabilities of all tables at least as extreme as the observed table
conditional on the fixed margins; for sample sizes above a cap the report defers to a
chi-squared test instead. The audit also reports per-group average score and a sensitivity gap
(the number of additional selections that would lift a flagged group's ratio back to 0.8). The
audit is part of the same pipeline that produces the scores, not a separately applied tool.

**Worked example (best mode).** Consider a nuclear-decommissioning role whose brief and
requirements extract tags including `primavera` and `p6` (which classify into `T` by the
instrumentation pattern set) and accomplishment terms that classify into `C`. A candidate
record extracts to tags that overlap mostly the `T` tags but few or no `C` tags. With default
weights, the candidate's per-cell breakdown shows a high Instrumentation (`T`) score and a low
Capacity (`C`) score: `perCellRaw(T)` is the sum of the default-`1.0` weights of the
overlapping tool tags, `perCellWeighted(T) = perCellRaw(T) · 1.0`, while `perCellWeighted(C)`
is near zero, and `perCellWeighted(I) = perCellRaw(I) · 0.0 = 0` because `I` is non-inferable
and defaults to zero. The operator sees the six-axis breakdown, recognizes a tools-strong but
accomplishment-thin profile, and accepts the candidate. The `accept` signal applies `+0.15`
to each of the candidate's tags (re-clamped to `[-1.0, 2.0]`); the same per-tag deltas, summed
within the `T` cell, are capped to at most `1.0` and applied through the `0.05` EMA factor, so
the `T` cell weight rises by at most `0.05` for that event. Over a cohort of selections,
selection-rate ratios are computed per group; where every group's ratio is at or above `0.8`
(and groups have `n ≥ 30`), no adverse impact is flagged, and Fisher's exact p-values
accompany small groups. The best mode uses `TAG_MAX = 64`, the per-tag weight range
`[-1.0, 2.0]`, the signal increments `{accept +0.15, reject -0.10, skip -0.02, reply +0.25}`,
the per-cell weight range `[0, 2]`, the EMA factor `0.05` with per-event driver cap `1.0`, the
default cell weights `{K:1.0, C:1.5, M:1.0, I:0.0, T:1.0, E:1.0}`, the calibration thresholds
`n ≥ 20` and positives `≥ 3`, the four-fifths threshold `0.8`, and the small-sample threshold
`n ≥ 30`, all as recited above.

**Scope and limitations (honest disclosure).** The scoring is deterministic keyword-weighted
scoring; it performs no semantic or language-model matching, and a tag matches a role tag only
by exact set membership after canonicalization. Tag-to-cell classification is by coarse
substring matching, which can miscategorize tokens; the patterns are intended to be refined by
auditable side-by-side evaluation rather than replaced by an inference model. The underlying
behavior-engineering taxonomy was designed for in-role performance evaluation and is here
applied to noisier pre-hire profile data, which is why per-cell confidence is exposed and why
the environmental-information cell `I` is structurally non-inferable and interview-only. Each
individual component of the pipeline — keyword-overlap matching, a published six-cell
behavior-engineering taxonomy, feedback-nudged weights, an exponential moving average, logistic
probability calibration, the four-fifths impact-ratio rule, and Fisher's exact test — is
individually known and is **not** claimed as new; the matter regarded as the invention is the
specific applied combination of these elements into one deterministic pipeline, namely: the
six-cell rubric used as the scoring basis with a designated structurally non-inferable cell;
the per-cell weighted decomposition; the dual-granularity learning that updates per-tag weights
by signal-specific increments and per-cell weights by a capped exponential moving average of
the same per-tag deltas; and the in-pipeline adverse-impact gate. The calibration stage is
optional and surfaces a probability only above the stated sample thresholds; below them it does
not assert a calibrated probability. In a prototype, candidate records and feedback events may
be limited or synthetic; a production deployment integrates live operator feedback and live
demographic-outcome counts.

### Claims

What is claimed is:

1. A method for ranking a candidate for a role in a recruiting decision-support system, the
   method comprising: extracting, by a deterministic tokenizer, a bounded set of lowercased
   keyword tags from candidate record text and a bounded set of lowercased keyword tags from
   role text, the tokenizer preserving designated intra-token characters, dropping stopwords,
   and capping the number of tags at a fixed maximum; classifying each tag, by a deterministic
   rule that assigns the tag to a first cell, in a fixed precedence order, having a substring
   pattern matching the tag, into one cell of a fixed plurality of rubric cells that includes a
   designated cell for which no substring pattern exists such that the rule never assigns any
   tag to the designated cell; computing a score as a sum, over the cells, of a per-cell
   weighted score, wherein the per-cell weighted score for a cell is a sum of learned per-tag
   weights of the tags that are present in both the candidate tag set and the role tag set and
   that are classified into that cell, multiplied by an operator-controlled per-cell weight for
   that cell, the per-cell weight for the designated cell defaulting to zero; updating the
   per-tag weights by a feedback-signal-specific increment applied to the tags of the candidate
   and updating the per-cell weights by an exponential moving average of a per-cell sum of the
   same per-tag increments, the per-cell sum being hard-capped in magnitude before the
   exponential-moving-average factor is applied; and outputting a per-cell score breakdown
   comprising the per-cell weighted scores.

2. The method of claim 1, wherein the fixed plurality of rubric cells comprises six cells
   corresponding to a two-axis-by-three-dimension taxonomy of an individual-repertory axis and
   an environmental-support axis crossed with an information dimension, an instrumentation
   dimension, and a motivation dimension, and wherein the designated cell is the environmental-
   information cell that is surfaced as requiring human interview rather than being scored from
   the candidate record text.

3. The method of claim 1, wherein the per-tag weights are constrained to a fixed interval and
   the per-cell weights are constrained to a fixed interval, and wherein the feedback-signal-
   specific increment is selected from a fixed set of increments comprising distinct positive
   increments for an accept signal and a reply signal and distinct negative increments for a
   reject signal and a skip signal.

4. The method of claim 1, wherein the hard cap on the per-cell sum bounds a single feedback
   event's net change to any one per-cell weight to a product of the exponential-moving-average
   factor and a fixed per-event driver cap, such that no single candidate having many tags in
   one cell can dominate that cell's accumulated weight.

5. The method of claim 1, wherein the classifying returns a confidence value that is a first
   value upon a direct substring-pattern match and a lower second value upon a fall-through to
   a catch-all knowledge cell, and wherein the outputting further comprises a per-cell
   confidence derived from the confidence values of the tags classified into each cell.

6. The method of claim 1, further comprising mapping the score to a reply probability by a
   two-parameter logistic transform whose parameters are fit to historic score-and-outcome
   pairs using smoothed targets, and surfacing the reply probability as a calibrated
   probability only when a count of training samples meets a minimum sample threshold and a
   count of positive samples meets a minimum positive threshold, and otherwise indicating that
   the mapping is not yet calibrated.

7. The method of claim 1, further comprising computing an adverse-impact audit over outcomes
   of the recruiting decision-support system by computing, for each demographic group, a
   selection rate, computing an impact ratio of each group's selection rate to a highest
   group's selection rate, and flagging a group as adversely impacted when its impact ratio is
   below a four-fifths threshold and the group's count is at or above a small-sample threshold.

8. The method of claim 7, wherein the adverse-impact audit further comprises computing a
   two-sided Fisher's exact significance test on a two-by-two contingency table of each group
   against the highest group when a group's count is below the small-sample threshold.

9. The method of claim 1, further comprising, when reachability context for the candidate
   indicates that the candidate lacks a contact address whose validation status is valid,
   short-circuiting the score to zero and setting a disqualification reason.

10. The method of claim 1, wherein the extracting splits the text on runs of characters
    outside a set that retains a plus sign, a hash sign, and a hyphen inside tokens, and wherein
    after capping the number of tags the extracting appends canonical synonym tags recognized in
    the text so that differing surface forms of a concept match by set intersection.

11. The method of claim 1, wherein the per-cell weighted score, the per-cell raw score, a count
    of overlapping tags per cell, and the per-cell weights are output together as an
    explainable axis-level breakdown in place of a single scalar match value.

12. A system for ranking a candidate for a role, comprising one or more processors and memory
    storing instructions that, when executed, cause the system to perform the method of claim 1.

13. The system of claim 12, wherein the instructions further cause the system to perform the
    method of claim 7.

14. A non-transitory computer-readable medium storing instructions that, when executed by one
    or more processors, cause the one or more processors to perform the method of claim 1.

15. The non-transitory computer-readable medium of claim 14, wherein the instructions further
    cause the one or more processors to update the per-cell weights by the exponential moving
    average of the hard-capped per-cell sum of the per-tag increments as recited in claim 4.

### Abstract of the Disclosure

A recruiting decision-support method reduces candidate and role text to bounded keyword tag
sets, classifies each tag by a deterministic substring rule into one cell of a fixed six-cell
rubric that includes a designated cell the rule never emits, and computes a score as a sum over
cells of overlapping per-tag weights times an operator-controlled per-cell weight, the
designated cell defaulting to zero so its dimension is surfaced for interview rather than
scored. The method outputs a per-cell breakdown instead of a single number. Operator feedback
updates per-tag weights by signal-specific increments and updates per-cell weights by a capped
exponential moving average of the same increments, learning at two granularities without one
dominating. The raw score is optionally mapped to a reply probability surfaced only above
sample thresholds, and an integrated adverse-impact audit applies a four-fifths impact-ratio
test with a Fisher's exact small-sample test.

---

## PART B — DRAWINGS (draft as black-and-white line art; ~5 sheets)

- **FIG. 1** Pipeline block diagram: candidate text + role text → deterministic tokenizer
  (tag sets, `TAG_MAX = 64`) → rule-based tag→cell classifier → per-cell weighted scorer →
  per-cell breakdown output. Label the per-tag weight map `W` and per-cell weights `W_cell`.
- **FIG. 2** Flowchart of per-tag scoring and cell aggregation: for each overlapping tag add
  `W(t)` to `perCellRaw(cell(t))`; multiply each cell by `W_cell`; sum to total. Show the
  reachability-floor short-circuit to total=0 with `no_reachable_email`.
- **FIG. 3** Dual-granularity feedback loop: feedback signal → per-tag delta (`accept +0.15`,
  `reject −0.10`, `skip −0.02`, `reply +0.25`, clamp `[−1,2]`) → cached tag→cell map →
  per-cell sum → cap to `±1.0` → `×0.05` EMA → clamp cell weight `[0,2]`.
- **FIG. 4** Six-cell rubric taxonomy grid (individual/environment × information/
  instrumentation/motivation = K, C, M, I, T, E), highlighting `I` as the non-inferable cell
  with no pattern set and default weight 0, and `C` up-weighted to 1.5.
- **FIG. 5** Calibration + fairness gate: raw score → logistic `σ(A·Score+B)` gated on
  `n ≥ 20` and positives `≥ 3`; and impact ratio = rate/max-rate, flag `< 0.8` when `n ≥ 30`,
  Fisher's exact two-sided on small samples.

Total drawing sheets: 5. Suggested figure for publication: **FIG. 1**.

---

## PART C — APPLICATION DATA SHEET (PTO/AIA/14) DATA
- **Title:** DISCIPLINE-CALIBRATED SIX-CELL RUBRIC MATCHING OF STRUCTURED CANDIDATE RECORDS WITH DUAL-GRANULARITY FEEDBACK LEARNING, A NON-INFERABLE EXCLUDED CELL, AND AN INTEGRATED ADVERSE-IMPACT GATE
- **Inventor:** James Michael Collins — residence: Russellville, Arkansas, USA; mailing: 3509 E 4th St, Russellville, AR 72802, USA
- **Applicant:** inventor (or Guardian Posse, LLC if assignment executed)
- **Attorney docket no.:** GP-NP-03
- **Domestic benefit:** Provisional 63/XXX,XXX filed 2026-06-22 (confirm or set "none")
- **Drawing sheets:** 5 · **Suggested figure for publication:** FIG. 1

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD  *(prosecution support — DO NOT file in the spec)*

**Honest engineering posture (carry into every prosecution decision).** This is the
engineering-weakest candidate in the portfolio. Every building block — keyword-overlap
matching, the published six-cell behavior-engineering taxonomy, feedback-nudged weights, an
exponential moving average, logistic probability calibration, the four-fifths impact-ratio
rule, and Fisher's exact test — is individually prior art. The only candidate for protection is
the specific applied combination. Counsel should weigh obviousness of combining known parts
heavily and pressure-test novelty before investing in a full prosecution. There is **no** AI,
LLM, semantic embedding, or reinforcement learning in the claims, and none should be argued —
the system is deterministic keyword-weighted scoring; claiming AI inference would be both
inaccurate and an invitation to an enablement/written-description attack.

**§101 eligibility — HIGHEST risk in the portfolio.** This invention is the most exposed to an
abstract-idea rejection because candidate scoring against a rubric can be characterized under
Step 2A prong 1 as both a *mental process* (a human evaluator scoring a résumé against a
rubric) and a *method of organizing human activity* (recruiting/hiring). Honesty requires
conceding that the **rubric and the scoring formula alone are not patentable**: a six-cell
taxonomy, a weighted sum, a logistic transform, and the four-fifths rule are, respectively, an
organizing scheme and mathematical concepts. The eligibility argument therefore cannot rest on
the math. It must rest on the **specific deterministic system and domain mapping** as a
practical application / inventive concept under Step 2A prong 2 and Step 2B, foregrounding the
concrete, non-mental technical features that a human evaluator does not and practically cannot
perform the same way: (i) a deterministic tokenizer with explicit character-class rules,
intra-token character preservation, a fixed `TAG_MAX` bound, and post-cap synonym
canonicalization; (ii) a rule-based classifier with a fixed precedence order and a **structural
type-level invariant** that one designated cell has no pattern set and is therefore never
emitted — a concrete data-structure constraint, not a mental judgment; (iii) **dual-granularity
learning** in which the very same per-tag deltas drive a **capped-before-EMA** per-cell update
with a provable per-event bound (`0.05 · 1.0 = 0.05`) that prevents a high-tag candidate from
dominating an axis — a specific numerical control structure; and (iv) integration of the
fairness audit into the same automated pipeline. The realistic posture: expect a §101
rejection; argue the claimed combination is a concrete improvement to recruiting decision-
support *tools* (explainable axis-level output replacing an opaque scalar, an honest
non-inferable axis, bounded two-rate learning, in-pipeline auditability), not the abstract idea
of evaluating candidates. If the examiner maintains the rejection on the scoring core,
fall-back amendments should lean on the tokenizer determinism, the structural excluded-cell
invariant, and the capped-EMA bound as the inventive concept. Do not overclaim; the honest
internal assessment is that this is the application most likely to require narrowing or to be
abandoned if prosecution proves expensive.

**Controlling legal authorities (quoted).** Quoted verbatim from `filing-kit/legal-authorities.md`
(re-verify each quote and pin-cite against the official source before filing).

*35 U.S.C. § 101 — Inventions patentable:* "Whoever invents or discovers any new and useful
process, machine, manufacture, or composition of matter, or any new and useful improvement
thereof, may obtain a patent therefor, subject to the conditions and requirements of this title."
The judicial exception (Alice, 573 U.S. at 216): "Laws of nature, natural phenomena, and abstract
ideas are not patentable."

*35 U.S.C. § 103 — Conditions for patentability; non-obvious subject matter:* "A patent for a
claimed invention may not be obtained, notwithstanding that the claimed invention is not
identically disclosed as set forth in section 102, if the differences between the claimed
invention and the prior art are such that the claimed invention as a whole would have been obvious
before the effective filing date of the claimed invention to a person having ordinary skill in the
art to which the claimed invention pertains. Patentability shall not be negated by the manner in
which the invention was made."

*35 U.S.C. § 112(a) — written description / enablement / best mode* (relevant here because the
Detailed Description must enable the deterministic pipeline and disclose the best mode, and because
claiming any machine-learned inference the system does not perform would invite an
enablement/written-description attack): "The specification shall contain a written description of
the invention, and of the manner and process of making and using it, in such full, clear, concise,
and exact terms as to enable any person skilled in the art to which it pertains, or with which it
is most nearly connected, to make and use the same, and shall set forth the best mode contemplated
by the inventor or joint inventor of carrying out the invention."

*Honest §101 concession for this packet (highest-risk #03).* The **rubric and the scoring formula
alone are not patentable** under § 101: a six-cell taxonomy is an organizing scheme, and a weighted
sum, a logistic transform, and the four-fifths rule are mathematical concepts. The claimed
invention is not the formula or metric — it is the **system that computes, asserts, and acts on**
it: the deterministic tokenizer, the rule-based classifier with a structurally non-inferable cell,
the capped-before-EMA dual-granularity update, and the in-pipeline adverse-impact gate.

*Alice step one (Enfish, 822 F.3d at 1335-36).* The first step "asks whether the focus of the
claims is on the specific asserted improvement in computer capabilities … or, instead, on a process
that qualifies as an 'abstract idea' for which computers are invoked merely as a tool." Here the
focus is a specific asserted improvement in recruiting decision-support tools: replacing an opaque
scalar match percentage with a deterministic per-cell breakdown, enforcing non-inferability as a
type-level data-structure invariant (a designated cell with no pattern set that the classifier can
never emit), and bounding feedback learning with a provable per-event cap (`0.05 · 1.0 = 0.05`) so
two granularities learn without one washing out the other — not the idea of evaluating candidates
for which a computer is a mere tool.

*Alice step two (Alice/Mayo).* The two-step framework (Alice, 573 U.S. at 217-18, quoting Mayo):
"First, we determine whether the claims at issue are directed to one of those patent-ineligible
concepts. … If so, we then ask, '[w]hat else is there in the claims before us?' … We have described
step two of this analysis as a search for an 'inventive concept'—i.e., an element or combination of
elements that is 'sufficient to ensure that the patent in practice amounts to significantly more
than a patent upon the [ineligible concept] itself.'" Per Mayo, 566 U.S. at 72, "to transform an
unpatentable law of nature into a patent-eligible application of such a law, one must do more than
simply state the law of nature while adding the words 'apply it.'" The applied combination supplies
the inventive concept and is "significantly more" than the bare rubric/formula: the specific
combination of the structural excluded-cell invariant, the capped-before-EMA coupling of the same
per-tag deltas to per-cell weights, the trustworthiness-gated calibration, and the integrated
fairness gate does more than "apply" a scoring formula.

*DDR Holdings, 773 F.3d at 1257.* The claimed solution is "necessarily rooted in computer
technology in order to overcome a problem specifically arising in the realm of computer networks" —
here, the problem that automated sourcing/matching tools emit a confident-but-opaque scalar and
silently manufacture confidence on a dimension the profile data cannot honestly support; the
structural non-inferable cell and the deterministic, auditable, bounded-learning pipeline are
computer-implemented remedies to that computer-tool failure mode, not a longhand mental process.

*Graham factual inquiries (Graham, 383 U.S. at 17-18)* — integrating with the four-factor Graham
analysis below (not duplicated here): "Under § 103, the scope and content of the prior art are to be
determined; differences between the prior art and the claims at issue are to be ascertained; and
the level of ordinary skill in the pertinent art resolved. Against this background, the obviousness
or nonobviousness of the subject matter is determined. Such secondary considerations as commercial
success, long felt but unsolved needs, failure of others, etc., might be utilized to give light to
the circumstances surrounding the origin of the subject matter sought to be patented." The four
Graham factors are worked through in the "§103 Graham analysis" subsection immediately following,
and on factor 4 (secondary considerations) this packet honestly states **none established to date**.

*KSR (KSR, 550 U.S. at 416).* "The combination of familiar elements according to known methods is
likely to be obvious when it does no more than yield predictable results." This is the dispositive
risk for the engineering-weakest packet in the portfolio, and it is conceded squarely below: the
non-obviousness case therefore rests only on the **specific, non-predictable** technical reasons in
"Why non-obvious (KSR-proof) — stated honestly" — the deliberate *refusal to score* a designated
cell as a type-level invariant (contrary to the ordinary impulse to extract maximal signal) and the
cap-before-EMA control structure that yields a provable per-event bound — not on the obvious
assembly of a known rubric, known feedback learning, known calibration, and a known fairness test.

**§103 Graham analysis.**
1. *Scope/content of prior art:* the published Behavior Engineering Model (Gilbert, 1978) —
   explicitly prior art; TF-IDF / keyword-overlap matching; learning-to-rank with relevance
   feedback; exponential moving averages; Platt scaling / logistic probability calibration
   (Platt, 1999); the EEOC Uniform Guidelines four-fifths rule (29 CFR 1607.4(D)); Fisher's
   exact test; and existing applicant-tracking / sourcing matchers and bias-audit vendor tools
   (including tools built for NYC Local Law 144 compliance).
2. *Differences:* no prior art combines all of (a) a six-cell behavior-engineering rubric used
   as the *scoring basis* with one cell made **structurally non-inferable** (no pattern set,
   never emitted, default-zero weight, surfaced as interview-only), (b) **dual-granularity
   feedback** that updates per-tag weights by signal-specific increments and per-cell weights by
   a **capped-before-EMA** of the *same* per-tag deltas with a bounded per-event effect, (c)
   reply-probability calibration **gated on trustworthiness thresholds**, and (d) an **in-
   pipeline** four-fifths/Fisher adverse-impact gate — assembled into one deterministic,
   explainable, auditable matcher emitting a per-cell breakdown.
3. *Level of ordinary skill:* a software engineer or data scientist building recruiting
   decision-support, familiar with keyword matching, basic statistics, probability calibration,
   and employment-discrimination audit metrics.
4. *Secondary considerations:* **none established to date.** Do not assert commercial success,
   industry praise, licensing, or long-felt need as market hype. A modest technical-gap argument
   is available — that a single opaque match percentage is non-explainable and non-auditable and
   that inferring a non-inferable axis manufactures false confidence — but state it as the
   unaddressed technical gap, not as market success. May be supported later by adoption or audit-
   outcome evidence if it materializes.

**Why non-obvious (KSR-proof) — stated honestly.** Under KSR, a combination that merely yields
predictable results is obvious, and counsel must take seriously that much of this combination is
predictable assembly. The narrowest defensible non-predictable technical reasons are: (1) the
**structural exclusion** of one rubric cell — making non-inferability a type-level invariant of
the classifier (no pattern set, never emitted) rather than a tuning choice — is a deliberate
*refusal to score*, which is contrary to the ordinary impulse to extract maximal signal from
available data and is not a predictable extension of keyword matching; and (2) the **cap-before-
EMA** coupling, in which the *same* per-tag deltas that perform fine-grained learning are summed
per cell, hard-capped, and only then EMA-smoothed, yielding a provable per-event bound that lets
two granularities learn simultaneously without one washing out the other — a specific control
structure, not a generic "also learn the weights" step. The examiner inquiry to anticipate:
whether assembling a known rubric, known feedback learning, known calibration, and a known
fairness test is obvious to try with a predictable result. Distinguish on (1) and (2) above and
on the integrated explainable-breakdown output; concede in fallback positions that the bare
rubric/scoring is not the invention.

---

## PART E — IDS REFERENCES (file as PTO/SB/08; expand with your own ppubs.uspto.gov search)
- Gilbert, Thomas F., *Human Competence: Engineering Worthy Performance* (McGraw-Hill 1978;
  Tribute Edition, Pfeiffer/ISPI 2007, ISBN 978-0-7879-9615-4), describing the Behavior Engineering
  Model (the six-cell taxonomy) — explicitly prior art (NPL — attach copy).
- Platt, John C., "Probabilistic Outputs for Support Vector Machines and Comparisons to Regularized
  Likelihood Methods," in *Advances in Large Margin Classifiers* (A. Smola, P. Bartlett, B.
  Schölkopf, D. Schuurmans, eds.), MIT Press, 1999, pp. 61–74, describing logistic probability
  calibration with smoothed targets (NPL — attach copy).
- U.S. Equal Employment Opportunity Commission, Uniform Guidelines on Employee Selection
  Procedures, 29 C.F.R. § 1607.4(D) (1978), the four-fifths (80%) rule (NPL — attach copy).
- New York City Local Law 144 of 2021 (Automated Employment Decision Tools) and implementing rules,
  Rules of the City of New York, Title 6, §§ 5-300 to 5-304 (eff. July 5, 2023), on bias audits of
  automated employment decision tools (NPL — attach copy).
- Agresti, Alan, *Categorical Data Analysis*, 3rd ed., Wiley, 2013, § 3.5.1 (Fisher's exact test),
  ISBN 978-0-470-46363-5 (NPL — attach copy).
- Literature/patents on applicant-tracking and résumé–job keyword/TF-IDF matching and on
  learning-to-rank with relevance feedback (search ppubs.uspto.gov & add).
- Literature/patents on automated bias-audit / adverse-impact tooling for hiring (search & add).
- **Applicant's own public disclosure (NPL — attach capture + date):** the live public Kojie Talent
  Scout matching page at https://kojie.works/talent-scout/match (and the Kojie Talent Scout site at
  https://kojie.works/talent-scout/) and the Guardian Posse / Energration monorepo describing the
  BEM-calibrated matching algorithm, the six-axis score decomposition, the discipline ontology, and
  the dual-granularity feedback approach, first publicly disclosed/deployed **2026-06-20** (see the
  invention's public disclosure log; the §102(b)(1)(B) one-year grace period runs from 2026-06-20,
  so a U.S. non-provisional must be filed by 2027-06-20 to preserve domestic rights). Capture a
  dated PDF/screenshot on filing day; the 35 U.S.C. § 102(b)(1)(A) grace period applies but the
  disclosure must still be listed in the IDS.
