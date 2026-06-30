# Invention Disclosure #16 — Self-Calibrating Trade-Entry Veto with a Counterfactual "Shadow Book"

> Source-of-truth disclosure. The filing packet in
> `applications/16-self-calibrating-veto-shadow-book.md` is derived from this. Honesty rules per
> `applications/_TEMPLATE.md`: claim only the specific applied combination, never the classical
> primitives (k-NN / case-based retrieval, weighted similarity, a precision ratio, a bounded
> controller); preserve every disclaimer (fail-open on thin data; a measured precision is
> evidence not proof; tamper-evident not tamper-proof; thresholds configurable); never fabricate
> trade data, dates, or numbers.
>
> **Deliberate exclusion (trade secret).** Per the disclosure's own §5 recommendation, the
> specific bounded-calibration numeric constants — exact step sizes, the precision low/high band
> values, the minimum-sample counts, and the exact resolution horizon — are trade secrets, are
> NOT part of what is claimed here, and must never be transcribed as concrete values. Only their
> symbolic roles and their bounded / pinned behavior are described.

## Inventor / assignee
- Inventor: James Michael Collins
- Assignee: Guardian Posse, LLC (Velocity Capital Growth)
- Conception / reduction-to-practice: TODO — corroborate from version history and the system's
  own tamper-evident decision ledger before handing to counsel (do not invent)
- Status: pre-filing draft; provisional to be filed (see `../STATUS.md`)

## Field
Automated and semi-automated securities-trading systems; specifically the governance guard
layer that decides whether a strategy-generated order is allowed to execute, and how that guard
measures and adapts its own quality over time.

## Shared technical substrate
The guard layer is implemented as **pure, deterministic functions separated from all I/O**: the
decision mathematics take plain inputs and return a verdict with no random-number generation, no
wall-clock reads, and no network/database calls; a thin service layer supplies persistence and
live pricing. This separation is load-bearing — it makes every guard verdict **replayable and
auditable** (identical inputs always produce an identical verdict), which is exactly what lets
the system later re-derive, re-price, and grade its own past decisions. Each guard is also
**fail-open**: on thin data or an I/O fault it declines to act rather than blocking trading.

## The problem (the unobservable counterfactual)
A trade-entry veto blocks orders it predicts will lose. A veto's value is its **precision**: if
it keeps blocking setups that would have won, it silently destroys return — and you normally
never find out, because a trade you did not take produces no profit-and-loss to learn from.
Conventional systems either never measure veto quality, or must turn the veto off (live A/B) to
observe the counterfactual, which is costly and slow. There is no closed feedback loop that
improves a veto from the very decisions it suppressed.

## The construction

### Foundational layer — instance-level, white-box analog veto
Before a candidate entry, the system retrieves the *k* most similar past **closed** trades
("analogs") by the structural shape of the setup — strategy, sector, market regime at entry,
direction, and (optionally) a composite score — using a weighted similarity in [0, 1]:

```
similarity(a,b) = ( Σ over present dims d:  w_d · match_d(a,b) ) / ( Σ over present dims d: w_d )
```

- Each dimension contributes **only when defined on both** candidate and analog; the weights are
  **renormalized over the dimensions actually present**, so a missing dimension is *not counted*
  rather than penalized.
- Categorical dimensions (strategy / sector / regime / direction) score 1 on an exact normalized
  match, 0 otherwise. The numeric composite dimension uses a **Gaussian proximity kernel**
  `exp(−(Δ²)/(2σ²))` so near scores count as partial matches.
- The veto is **conjunctive and conservative**: it fires only when the retrieved cohort is
  *both* net-negative *and* at-or-below a win-rate ceiling, and only when the cohort is large
  enough (≥ a minimum-sample gate); otherwise it **fails open**. Because it is conjunctive, a
  single outlier loss inside an otherwise-winning cohort cannot block a sound setup.
- The verdict is fully **white-box**: it names the exact analog trades and their realized P&L
  ("the N closest past setups netted −$X at Y% win-rate [tickers…]"), so the reasoning is
  human-auditable rather than a black-box probability.

Reference implementation: `server/regretMemory.ts` (`regretSimilarity`, `retrieveAnalogs`,
`evaluateRegretVeto`).

### Core novel mechanism — counterfactual shadow book + bounded self-calibration (four-step loop)
1. **Record a shadow.** Every time the veto fires, persist a shadow of the would-be trade: the
   candidate's identity and direction, the cohort justification (size, net P&L, win-rate,
   average similarity), a **reference (entry) price captured at veto time**, and a future
   resolution timestamp `resolveAfter = vetoTime + HORIZON`.
2. **Resolve after a horizon.** Once the horizon elapses, re-price the symbol and compute the
   direction-signed would-be return the blocked trade would have realized:
   ```
   wouldBeReturnPct = ((resolvedPrice − refPrice) / refPrice) · 100      (long)
                    = −that                                              (short)
   ```
   Degenerate inputs (non-finite, non-positive reference price) return null and leave the shadow
   **pending** for a later pass (fail-safe).
3. **Label the veto.** CORRECT when the would-be trade did *not* win
   (`wouldBeReturnPct ≤ winThreshold`, default 0 — the veto avoided a loss/flat); MISS when it
   would have won. Precision over all resolved shadows: `precision = correct / (correct + miss)`.
4. **Calibrate — deterministically and within hard bounds.** Precision feeds a bounded nudge of
   the *same* veto's thresholds:
   - too few resolved samples → **HOLD** (never calibrate on noise);
   - precision below the low band (vetoing winners) → **LOOSEN**: decrement the win-rate ceiling
     (veto fires less often) and increment the similarity floor (demand closer analogs);
   - precision above the high band (vetoes paying off) → **TIGHTEN**: increment the win-rate
     ceiling;
   - otherwise → **HOLD**.
   Every adjusted parameter is **clamped to a hard min/max with a fixed step size** ("safety
   rails" the loop may never cross), and one parameter — the net-P&L ceiling that defines "the
   cohort lost money" — is **pinned** (never moved by the loop) so the loop cannot erode the
   veto's bright-line semantic. Calibration is **per-portfolio** and the calibrated thresholds
   are served back into the live veto on the next decision.

Reference implementation: pure math in `server/regretShadow.ts` (`computeWouldBeReturn`,
`isVetoCorrect`, `computeVetoPrecision`, `calibrateThresholds`, `shadowResolveAfter`); I/O
orchestration in `server/regretShadowService.ts` (`recordRegretShadow`, `resolvePendingShadows`,
`calibratePortfolio`, `getCalibratedThresholds`).

## What we believe is novel / inventive (claim seeds)
- **Manufacturing a training signal from non-events**: persisting a shadow of each *suppressed*
  trade and re-pricing it over a fixed horizon to recover the otherwise-missing counterfactual
  P&L — without ever disabling the veto to observe it.
- A **deterministic, hard-bounded self-calibration loop** (bounded step sizes, a held-out
  neutral band, a *pinned* bright-line parameter, a minimum-sample gate) rather than a free
  optimizer — auditable and stable, the opposite of opaque online auto-tuning.
- The calibrated veto is itself **instance-level and white-box** (case-based analog retrieval
  with renormalized partial-credit similarity), so both the decision and its self-correction are
  explainable end-to-end.
- The composite four-step closed loop (record → resolve → label → bounded-calibrate) applied to
  a conjunctive net-negative-AND-win-rate-ceiling veto.

## Advantages
- Measures and improves veto precision from real outcomes **without** a costly live A/B that
  re-exposes capital to the trades the veto was meant to block.
- Adaptation is bounded and auditable; a held-out neutral band and pinned bright-line keep it
  stable and prevent semantic drift.
- Decisions and self-corrections are human-readable, not black-box.

## Worked embodiment
The veto fires on a candidate long whose cohort of analogs is net-negative at/below the win-rate
ceiling; a shadow is recorded with the entry-time reference price and `resolveAfter`. After the
horizon, the symbol is re-priced; the would-be long return is negative, so the veto is graded
CORRECT. Over many resolved shadows precision sits above the high band, so the loop TIGHTENS the
win-rate ceiling by one fixed step (clamped to its max), while the net-P&L bright-line ceiling
stays pinned. The next decision in that portfolio uses the updated thresholds.

## Why non-obvious (for PART D, not the spec)
Off-policy / counterfactual evaluation and k-NN trade filters exist, but they do not derive a
learning signal from *suppressed* trades via a horizon-resolved shadow book, and online
auto-tuners optimize freely rather than nudging within hard rails with a pinned bright-line and a
neutral band. The non-predictable combination is recovering the missing counterfactual from
non-events *and* feeding it into a deterministic, partially-pinned, byte-replayable controller.

## Honest scope limits
- Fail-open by design: on thin data / I/O fault the veto declines to act (it does not block).
- A measured precision is **evidence** of veto quality, not a proof that any individual
  suppressed trade would have lost; horizon re-pricing approximates the counterfactual.
- The decision ledger is **tamper-evident / auditable, not tamper-proof**.
- All thresholds, the horizon, step sizes, sample gates, and the precision band are
  **configurable parameters** of the embodiment (and their specific values are trade secret).
- No classical primitive (k-NN retrieval, weighted/Gaussian similarity, a precision ratio, a
  clamped controller) is claimed standing alone.

## Alternative embodiments (for claim breadth)
- Additional or alternative similarity dimensions; learned dimension weights (kept within rails).
- Multiple resolution horizons (e.g., a term structure of would-be returns) per shadow.
- Alternative labeling thresholds (risk-adjusted, drawdown-aware) instead of a flat win line.
- Calibration scoped per-strategy or per-regime in addition to per-portfolio.
- Signing each shadow/verdict for third-party attestation of the calibration history.

## Prior-art seed (expand for IDS)
- Counterfactual / off-policy evaluation; inverse-propensity / doubly-robust estimators.
- Online-learning auto-tuning of trading parameters; bandit execution agents.
- Case-based reasoning and k-NN trade filters.
- Tamper-evident / hash-chained audit logs.
- Applicant's own public disclosures of the system (note the § 102(b) date).
