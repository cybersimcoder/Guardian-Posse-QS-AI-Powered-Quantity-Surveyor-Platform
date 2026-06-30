# Non-Provisional Utility Application Packet — #17 Closed-Loop Self-Audit of Guard Quality

> Source disclosure: `inventions/17-closed-loop-guard-quality-self-audit.md`. Honesty rules per
> `_TEMPLATE.md`. This packet is filing-preparation assistance, not legal advice.
>
> **Deliberate exclusion (trade secret).** Minimum resolved-sample counts and any score cutoffs
> inherit the trade-secret treatment of #16's calibration constants — never transcribe as
> concrete values.
>
> **Filing-vehicle note.** Per the disclosure's §5, #16 and #17 may be filed together as one
> continuation-friendly specification, with #18 as an additional embodiment. This packet is
> drafted to stand alone; counsel may consolidate.

---

## Filing checklist (this application)
- [ ] PART A saved as DOCX for upload
- [ ] PART B drawings drafted (you draw them; descriptions provided)
- [ ] PART C ADS entered (PTO/AIA/14)
- [ ] PTO/AIA/01 declaration signed (title matches PART A)
- [ ] Entity status decided (micro vs small — see filing-kit/micro-entity-and-fees.md)
- [ ] PART E references searched + filed as IDS
- [ ] Fees paid; receipt saved; STATUS.md updated
- [ ] **§102(b) note:** confirm first public-disclosure date and file within 12 months.

---

## PART A — SPECIFICATION

### Title of the Invention
TRADE-GOVERNANCE SYSTEM THAT COMPUTES A COMPOSITE GUARD-QUALITY HEALTH SCORE FROM HETEROGENEOUS GUARD PILLARS WITH AN INSUFFICIENT-DATA EXCLUSION RULE AND CONSERVATIVE COMPOSITES, AND FEEDS A VETO-PRECISION PILLAR BACK AS THE CONTROL INPUT THAT ADJUSTS THE VETO'S OWN THRESHOLDS

### Cross-Reference to Related Applications
Not applicable. *(If consolidated with #16, or if a provisional is filed first, add the
appropriate benefit/cross-reference per the template.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to observability and governance of automated
trade-decision guard layers, and more particularly to scoring the quality of a trading system's
own guards and feeding that score back into the guards.

**The problem.** Trading systems report trade performance such as returns, Sharpe ratio, and
drawdown, but not the quality of their own safety guards; an operator cannot tell whether an
entry veto earns its keep, whether position reconciliation votes on real multi-source evidence,
or whether the decision record is deterministic and tamper-free. Where such metrics are computed
at all, they typically terminate at a human-read dashboard and do not feed back into the system's
behavior.

### Brief Summary of the Invention

A pure aggregator computes a composite guard-quality health score in [0,1] from a plurality of
structurally different guard-quality pillars: a veto-precision pillar equal to correct over
correct-plus-miss across resolved counterfactual records; a reconciliation-quality pillar equal
to a multi-source quorum coverage discounted by a force-close ratio; and a determinism pillar
equal to the minimum of a chain-integrity rate and a replay-reproduction rate. A pillar lacking
sufficient data is excluded from the composite rather than scored as zero, and the overall score
is the mean of only the available pillars. The veto-precision pillar is fed back as the control
input that adjusts the entry veto's own suppression thresholds, so guard quality is simultaneously
an operator-facing observable and an actuator. The technical effect is an honest, hard-to-game
measure of guard health that also drives the system to self-correct rather than waiting on human
interpretation.

### Brief Description of the Several Views of the Drawing
- FIG. 1 — Three guard-quality pillars feeding the exclusion-aware mean to a 0..1 health score.
- FIG. 2 — Pillar definitions: veto precision; quorum coverage × (1 − archived ratio);
  min(integrity rate, reproduction rate).
- FIG. 3 — Loop closure: the veto-precision pillar routed back as the calibration input to the
  entry veto's thresholds.
- FIG. 4 — Insufficient-data exclusion: a null pillar omitted from numerator and denominator.

### Detailed Description of the Invention

*Shared substrate.* The aggregator and pillar scorers are pure deterministic functions over the
replayable verdicts and the tamper-evident decision ledger produced by the guard layer.

*Pillar 1 — veto precision.* `precision = correct / (correct + miss)` over resolved
counterfactual shadow records (as produced by the self-calibrating veto of the related
disclosure). Below a minimum resolved-sample count the pillar reports insufficient-data and is
excluded from the overall score rather than scored as zero.

*Pillar 2 — reconciliation quality.* `score = quorumCoverage · (1 − archivedRatio)`, where
`quorumCoverage` is the fraction of tracked positions whose latest verdict drew on a multi-source
quorum of at least two independent broker signals and `archivedRatio` is the fraction
force-closed. A high score indicates positions are corroborated and hysteresis keeps transient
gaps out of the archive.

*Pillar 3 — determinism.* `min(integrityRate, reproductionRate)`, where `integrityRate` is the
fraction of tamper-evident decision chains that still verify and `reproductionRate` is the
fraction of decisions that replay byte-for-byte from their seed. Taking the worse of the two
prevents a perfect replay rate from excusing a tampered chain and vice versa.

*Composite.* The overall score is the arithmetic mean of only the available (non-null) pillars,
so a pillar lacking data lowers neither numerator nor denominator.

*Loop closure.* The Pillar-1 precision value emitted by the audit is the same value the entry
veto's bounded calibration consumes to loosen or tighten its thresholds; the audit therefore
closes a measurement-to-actuation loop in which guard quality is both observed and used to
actuate the guard.

*Worked embodiment.* With sufficient resolved shadows, the overall score is the mean of all three
pillars; if the veto pillar lacks samples it is excluded and the score is the mean of the
reconciliation and determinism pillars. The emitted Pillar-1 precision is read by the veto
calibrator on its next pass to adjust thresholds.

*Best mode.* The report is produced by a pure aggregator surfaced at an administrative endpoint;
determinism inputs derive from a per-portfolio hash-chained decision ledger and a deterministic
replay harness.

*Honest scope limits.* A health score is evidence of guard quality, not a proof of correctness or
of future performance. Pillar 3 depends on a tamper-evident, not tamper-proof, ledger. Excluded
pillars report insufficient data; exclusion is not a pass. Minimum-sample counts and cutoffs are
configurable.

### Claims

1. A trade-governance system comprising one or more processors and memory storing instructions
   that, when executed, compute a composite health score from a plurality of guard-quality
   pillars including (i) a veto precision over resolved counterfactual records, (ii) a
   reconciliation quality equal to a multi-source quorum coverage discounted by a force-close
   ratio, and (iii) a determinism score equal to the minimum of a chain-integrity rate and a
   replay-reproduction rate; wherein a pillar lacking sufficient data is excluded from the
   composite rather than scored as zero; and wherein the veto precision is fed back as a control
   input that adjusts a suppression threshold of an entry veto.
2. The system of claim 1, wherein the composite health score is the arithmetic mean of only the
   available pillars.
3. The system of claim 1, wherein the veto-precision pillar reports an insufficient-data state
   below a minimum count of resolved counterfactual records and is omitted from the mean.
4. The system of claim 1, wherein the reconciliation quality multiplies a fraction of positions
   whose latest verdict drew on at least two independent broker signals by one minus a fraction
   of positions force-closed.
5. The system of claim 1, wherein the determinism score takes the worse of the chain-integrity
   rate and the replay-reproduction rate.
6. The system of claim 1, wherein the chain-integrity rate is computed over a per-portfolio
   hash-chained decision ledger and the replay-reproduction rate is computed by re-executing
   recorded decisions from their seeds.
7. The system of claim 1, wherein the veto whose threshold is adjusted suppresses a candidate
   entry when a cohort of structurally similar prior closed trades is net-negative and at or
   below a win-rate threshold.
8. The system of claim 1, wherein the pillars and the composite are computed by pure
   deterministic functions enabling byte-for-byte replay of the health report.
9. The system of claim 1, wherein the composite health score is exposed at an administrative
   interface as an operator-facing observable.
10. A computer-implemented method comprising the operations the system of claim 1 is configured
    to perform.
11. The system of claim 1, wherein at least one further pillar measuring latency-budget adherence
    or data freshness is folded into the same exclusion-aware mean.
12. The system of claim 1, wherein each pillar is composed conservatively such that a single
    favorable sub-metric cannot raise the pillar above its least favorable constituent.

### Abstract of the Disclosure
A trade-governance system scores the quality of its own guards. A pure aggregator computes a
composite 0..1 health score from heterogeneous pillars: a veto precision over resolved
counterfactual records; a reconciliation quality equal to multi-source quorum coverage discounted
by a force-close ratio; and a determinism score equal to the minimum of a chain-integrity rate
and a byte-for-byte replay rate. A pillar lacking data is excluded from the composite rather than
scored as zero, and the overall score is the mean of the available pillars. The veto-precision
pillar is fed back as the control input that adjusts the entry veto's own thresholds, making guard
quality both an operator-facing observable and an actuator so the system self-corrects rather than
relying on a human-read dashboard.

---

## PART B — DRAWINGS (you must draft these; black-and-white line art)
FIG. 1 three pillars → exclusion-aware mean → health score; FIG. 2 pillar formulas; FIG. 3 loop
closure (Pillar-1 → veto calibration); FIG. 4 null-pillar exclusion. Total sheets: 4. Suggested
publication figure: FIG. 3.

---

## PART C — APPLICATION DATA SHEET (PTO/AIA/14) DATA
- Title: *(= PART A title)*
- Inventor: James Michael Collins, residence/mailing TODO
- Applicant: inventor (or Guardian Posse, LLC if assignment executed — see filing-kit)
- Attorney docket no.: `GP-NP-17`
- Domestic benefit: none unless a provisional is filed first (then 63/XXX,XXX, date)
- Drawing sheets: 4 · Suggested figure for publication: FIG. 3

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD  *(prosecution support — DO NOT file in the spec)*
- **§101 eligibility:** moderate. Tie the claims to the concrete improvement — a pure,
  byte-replayable audit over a hash-chained ledger whose output actuates another guard's
  thresholds — rather than the abstract idea of "scoring quality." The determinism pillar
  (chain-integrity and replay-reproduction) and the closed measurement-to-actuation loop are
  specific technical operations.
- **§103 Graham analysis:** (1) scope/content — trading performance/risk reporting, SRE/service
  health composite scoring, reproducible-replay and tamper-evident logs, autonomic/self-adaptive
  control; (2) differences — scoring *guard* quality across three heterogeneous guard types with
  an exclusion-not-zero rule and conservative composites, and feeding one pillar back as the
  guard's controller input; (3) ordinary skill — a trading-platform/reliability engineer; (4)
  secondary considerations — none established to date.
- **Why non-obvious (KSR-proof):** prior composites are human-read and treat missing data as zero
  or simply average everything; the non-predictable combination excludes-not-zeroes, composes
  conservatively (worst-of, coverage-discounted), and routes the precision pillar back as the
  actuator for the guard it measures.

---

## PART E — IDS REFERENCES (file as PTO/SB/08; expand with your own search)
- Trading-system performance/risk reporting literature.
- SRE / service-health composite scoring; SLO error-budget references.
- Tamper-evident / hash-chained audit-log and reproducible-replay frameworks.
- Autonomic-computing / self-adaptive closed-loop control references.
- Applicant's own public disclosures of the system (mark § 102(b) date; copy attached).
