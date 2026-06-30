# Non-Provisional Utility Application Packet — #16 Self-Calibrating Trade-Entry Veto with a Counterfactual "Shadow Book"

> Source disclosure: `inventions/16-self-calibrating-veto-shadow-book.md`. Honesty rules per
> `_TEMPLATE.md`. This packet is filing-preparation assistance, not legal advice.
>
> **Deliberate exclusion (trade secret).** The specific bounded-calibration numeric constants
> (exact step sizes, precision low/high band values, minimum-sample counts, resolution horizon)
> are trade secrets — not part of what is claimed and never to be transcribed as concrete values.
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
- [ ] **§102(b) note:** confirm first public-disclosure date of the system and file within
      12 months; foreign filings may already be barred by prior public disclosure.

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED METHOD FOR GOVERNING AUTOMATED TRADE ENTRIES BY A WHITE-BOX ANALOG VETO THAT LEARNS FROM SUPPRESSED TRADES VIA A HORIZON-RESOLVED COUNTERFACTUAL SHADOW BOOK AND A DETERMINISTIC, HARD-BOUNDED, PARTIALLY-PINNED SELF-CALIBRATION LOOP

### Cross-Reference to Related Applications
Not applicable. *(If a provisional is filed for this invention first, replace with the
§ 119(e) benefit claim per the template. If consolidated with #17, cross-reference accordingly.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to governance of automated securities-trading
decisions, and more particularly to a guard that decides whether a strategy-generated entry is
permitted to execute and that measures and adapts its own quality over time.

**The problem.** A trade-entry veto blocks orders predicted to lose, and its value lies in its
precision: a veto that repeatedly blocks setups that would have won silently destroys return,
and that error is ordinarily unobservable because a trade not taken produces no realized
profit-and-loss from which to learn. Existing approaches either do not measure veto quality at
all, or require disabling the veto in a live experiment to observe the counterfactual, which
re-exposes capital and is slow; none provides a closed feedback loop that improves the veto from
the very decisions it suppressed.

### Brief Summary of the Invention

A guard evaluates a candidate entry against a cohort of the k most structurally similar prior
closed trades and suppresses the entry only when the cohort is both net-negative and at or below
a win-rate ceiling and is large enough, otherwise failing open. Responsive to each suppression
the system persists a shadow record capturing a reference price and a future resolution time;
after the resolution time it re-prices the instrument, computes a direction-signed would-be
return, and labels the suppression correct when the would-be trade did not win and incorrect when
it would have won. A precision is computed over resolved shadow records and is used to adjust, by
a fixed step and within hard minimum/maximum bounds, one or more of the veto's own suppression
thresholds — looser when the veto blocks winners, tighter when its blocks pay off, and held when
samples are too few or precision lies in a neutral band — while at least one bright-line
threshold remains pinned. Suppression and adjustment are pure deterministic functions, so every
verdict and calibration step is byte-for-byte replayable and auditable. The technical effect is
recovery of an otherwise-unobservable counterfactual training signal from suppressed trades and a
stable, bounded improvement of the guard without disabling it.

### Brief Description of the Several Views of the Drawing
- FIG. 1 — Guard pipeline: candidate → analog retrieval → conjunctive veto → live decision; the
  pure-math core separated from the I/O service layer.
- FIG. 2 — Weighted analog similarity with renormalization over present dimensions and the
  Gaussian numeric kernel.
- FIG. 3 — Shadow-book loop: record shadow → wait horizon → re-price → label correct/miss →
  precision.
- FIG. 4 — Bounded calibration state machine (HOLD / LOOSEN / TIGHTEN) with clamped step,
  neutral band, minimum-sample gate, and the pinned bright-line parameter.

### Detailed Description of the Invention

*Shared substrate.* The decision mathematics are pure deterministic functions with no
random-number generation, no wall-clock reads, and no network/database access; a thin service
layer supplies persistence and live pricing. Identical inputs always yield an identical verdict,
making each verdict replayable and auditable. Each guard is fail-open: on thin data or an I/O
fault it declines to act rather than blocking trading.

*Analog retrieval and similarity.* For a candidate entry the system retrieves the k most similar
prior closed trades by strategy, sector, market regime at entry, direction, and optionally a
composite score, scoring
`similarity(a,b) = (Σ_{present d} w_d·match_d(a,b)) / (Σ_{present d} w_d)`. A dimension
contributes only when defined on both trades, and the weights are renormalized over the present
dimensions so a missing dimension is not counted rather than penalized. Categorical dimensions
score 1 on an exact normalized match and 0 otherwise; the numeric composite dimension scores via
a Gaussian proximity kernel `exp(−Δ²/(2σ²))`.

*Conjunctive veto.* The veto fires only when the retrieved cohort is both net-negative and at or
below a win-rate ceiling and contains at least a minimum number of analogs; otherwise it fails
open. Being conjunctive, a single outlier loss in an otherwise-winning cohort cannot block a
sound setup. The verdict names the contributing analog trades and their realized profit-and-loss,
making it white-box.

*Shadow book.* On each firing the system persists a shadow comprising the candidate's identity
and direction, the cohort justification (size, net P&L, win-rate, average similarity), a
reference price captured at veto time, and `resolveAfter = vetoTime + HORIZON`. After the horizon
the resolver re-prices the symbol and computes a direction-signed would-be return,
`wouldBeReturnPct = ((resolvedPrice − refPrice)/refPrice)·100` for a long and the negative
thereof for a short. Non-finite or non-positive reference prices return null and leave the shadow
pending for a later pass.

*Labeling and precision.* A suppression is labeled correct when `wouldBeReturnPct ≤ winThreshold`
(default 0) and a miss otherwise; `precision = correct / (correct + miss)` over all resolved
shadows.

*Bounded self-calibration.* Precision drives a bounded adjustment of the same veto's thresholds:
below a minimum resolved-sample count the state HOLDs; below a low precision band the state
LOOSENs (decrement the win-rate ceiling, increment the similarity floor); above a high precision
band the state TIGHTENs (increment the win-rate ceiling); otherwise HOLD. Every adjusted
parameter is clamped to a hard minimum/maximum and moved by a fixed step, and the net-P&L ceiling
that defines "the cohort lost money" is pinned and never moved by the loop. Calibration state is
maintained per portfolio and the calibrated thresholds are served back into the live veto on the
next decision.

*Worked embodiment.* A candidate long is vetoed because its analog cohort is net-negative at or
below the win-rate ceiling; a shadow is recorded with the entry-time reference price. After the
horizon the re-priced would-be long return is negative, so the suppression is labeled correct.
Across many resolved shadows precision exceeds the high band, so the loop tightens the win-rate
ceiling by one clamped step while the pinned net-P&L bright-line is unchanged; the next decision
in that portfolio uses the updated thresholds.

*Best mode.* The veto, shadow recording, resolution, labeling, precision, and calibration are
implemented as pure functions invoked synchronously in the decision path (veto, recording) and a
scheduled pass (resolution, calibration), so the entire history replays byte-for-byte; thresholds
are stored per portfolio.

*Honest scope limits.* Fail-open by design. A measured precision is evidence of veto quality, not
a proof that any individual suppressed trade would have lost; horizon re-pricing approximates the
counterfactual. The ledger is tamper-evident, not tamper-proof. The horizon, step sizes, sample
gates, bands, and thresholds are configurable parameters.

### Claims

1. A computer-implemented method for governing automated trade entries, comprising: evaluating a
   candidate entry against a cohort of the k most structurally-similar prior closed trades and
   suppressing the entry when the cohort is both net-negative and at or below a win-rate
   threshold; responsive to each suppression, persisting a shadow record comprising a reference
   price and a future resolution time; after the resolution time, re-pricing the shadowed
   instrument, computing a direction-signed would-be return, and labeling the suppression correct
   or incorrect by comparison to a win threshold; computing a precision over resolved shadow
   records; and adjusting, within fixed bounds and by a fixed step, one or more suppression
   thresholds as a deterministic function of said precision, while holding at least one
   bright-line threshold fixed.
2. The method of claim 1, wherein the structural similarity is a weighted sum whose weights are
   renormalized over only the feature dimensions present on both the candidate and the prior
   trade.
3. The method of claim 2, wherein a numeric feature dimension contributes via a Gaussian
   proximity kernel and categorical dimensions contribute on an exact normalized match.
4. The method of claim 1, wherein the suppression additionally requires the cohort to contain at
   least a minimum number of prior trades and otherwise fails open.
5. The method of claim 1, wherein the adjustment holds when fewer than a minimum number of shadow
   records have resolved.
6. The method of claim 1, wherein adjusting comprises loosening the suppression when the
   precision is below a low band by decrementing the win-rate threshold and incrementing a
   similarity floor, and tightening the suppression when the precision is above a high band by
   incrementing the win-rate threshold.
7. The method of claim 1, wherein the held bright-line threshold is a net-profit-and-loss ceiling
   defining when the cohort is net-negative.
8. The method of claim 1, wherein the would-be return is computed as a function of the reference
   price captured at suppression time and a price obtained at the resolution time, and a
   non-finite or non-positive reference price leaves the shadow record pending.
9. The method of claim 1, wherein calibration state is maintained independently per portfolio and
   the adjusted thresholds are applied to a subsequent entry decision for that portfolio.
10. The method of claim 1, wherein the suppression and the adjustment are pure deterministic
    functions enabling byte-for-byte replay of each verdict and calibration step.
11. A system comprising one or more processors and memory storing instructions that, when
    executed, cause the system to perform the method of claim 1, the system comprising a pure
    decision core separated from an input/output service layer that supplies persistence and
    live pricing.
12. The method of claim 1, wherein the suppression verdict identifies the contributing prior
    trades and their realized profit-and-loss.

### Abstract of the Disclosure
A trade-entry guard suppresses a candidate order when a cohort of the most structurally similar
prior closed trades is both net-negative and at or below a win-rate ceiling, otherwise failing
open. Each suppression is recorded as a shadow with a reference price and a future resolution
time; after the horizon the instrument is re-priced, a direction-signed would-be return is
computed, and the suppression is labeled correct or incorrect, yielding a precision over resolved
shadows. The precision drives a deterministic, hard-bounded, fixed-step adjustment of the veto's
own thresholds — looser when it blocks winners, tighter when its blocks pay off, held on thin
data — while a bright-line net-P&L ceiling stays pinned. Pure deterministic functions make every
verdict and calibration step replayable, recovering an otherwise-unobservable counterfactual
signal from suppressed trades without disabling the guard.

---

## PART B — DRAWINGS (you must draft these; black-and-white line art)
FIG. 1 guard pipeline + pure/IO separation; FIG. 2 renormalized weighted similarity + Gaussian
kernel; FIG. 3 shadow-book record→resolve→label→precision loop; FIG. 4 bounded calibration state
machine with clamp, neutral band, sample gate, pinned bright-line. Total sheets: 4. Suggested
publication figure: FIG. 3.

---

## PART C — APPLICATION DATA SHEET (PTO/AIA/14) DATA
- Title: *(= PART A title)*
- Inventor: James Michael Collins, residence/mailing TODO
- Applicant: inventor (or Guardian Posse, LLC if assignment executed — see filing-kit)
- Attorney docket no.: `GP-NP-16`
- Domestic benefit: none unless a provisional is filed first (then 63/XXX,XXX, date)
- Drawing sheets: 4 · Suggested figure for publication: FIG. 3

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD  *(prosecution support — DO NOT file in the spec)*
- **§101 eligibility:** moderate. Anchor the claims to the concrete technical mechanism — a
  pure-deterministic, byte-replayable guard that recovers a counterfactual signal from suppressed
  trades and adjusts its own thresholds within hard rails — rather than the abstract idea of
  "deciding whether to trade." The shadow-book re-pricing and the clamped, partially-pinned
  controller are specific, non-mental operations; emphasize them over any characterization as
  organizing trading activity.
- **§103 Graham analysis:** (1) scope/content — counterfactual/off-policy evaluation, k-NN/
  case-based trade filters, online-learning auto-tuning of trading parameters, tamper-evident
  audit logs; (2) differences — a learning signal derived from *suppressed* (non-executed) trades
  via a horizon-resolved shadow book, and bounded/deterministic/partially-pinned calibration
  rather than free optimization; (3) ordinary skill — a quantitative-trading software engineer;
  (4) secondary considerations — none established to date.
- **Why non-obvious (KSR-proof):** the non-predictable combination recovers the missing
  counterfactual from non-events and feeds it into a deterministic, hard-bounded controller with a
  pinned bright-line and a neutral band — improving the guard without disabling it, which free
  auto-tuners and counterfactual estimators do not teach in combination.

---

## PART E — IDS REFERENCES (file as PTO/SB/08; expand with your own search)
- Counterfactual / off-policy evaluation; inverse-propensity and doubly-robust estimators — NPL.
- Online-learning auto-tuning of trading parameters; bandit execution agents — patents + NPL.
- Case-based-reasoning and k-NN trade-filter literature.
- Tamper-evident / hash-chained audit-log patents.
- Applicant's own public disclosures of the system (mark § 102(b) date; copy attached).
