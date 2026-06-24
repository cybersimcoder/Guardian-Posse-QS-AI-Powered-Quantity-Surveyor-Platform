# Invention Disclosure #13 — Multi-Agent Answer-Verification Consensus Gate

> Source-of-truth disclosure. The filing packet in `applications/13-consensus-gate.md`
> is derived from this. Honesty rules per `applications/_TEMPLATE.md`: claim only the
> specific applied combination, never the classical statistical primitives; preserve every
> disclaimer (verified = passed-the-gate not proven-true; tamper-evident not tamper-proof;
> aligned-not-certified; thresholds configurable); never fabricate eval data or numbers.

## Inventor / assignee
- Inventor: James Michael Collins
- Assignee: Guardian Posse, LLC
- Conception: 2026-06-20

## One-line summary
A deterministic, rule-based gate that admits or rejects a machine-generated answer only
when an ensemble of *independent* answering agents simultaneously clears four coupled
guards: a weighted numerical-consensus band, a median-absolute-deviation (MAD) outlier
rejection applied *before* consensus, a categorical citation-agreement threshold, and a
survivor-conditioned supermajority quorum.

## The problem
Ensembling several LLM/agent answers to improve reliability is common, but naïve
aggregation (mean, majority vote, or "ask three models and average") fails in
characteristic ways:
- A single confidently-hallucinated numeric outlier drags the mean and can pass a loose
  band.
- Numeric agreement says nothing about whether the agents agree on the *authority* they
  cite — two agents can land on the same number for different, mutually-exclusive legal or
  regulatory reasons.
- Majority voting counts an agent's vote even when that agent is a statistical outlier or
  cites a regulation outside the accepted set.
There is a need for a single admit/reject gate that couples the *numeric* and *categorical*
channels and refuses to let an agent contribute to the quorum unless it is trustworthy on
*both* channels at once.

## The construction (the four coupled stages)
Let an ensemble of n independent agents each return, for one question, a numeric estimate
xᵢ and a categorical citation cᵢ (the authority it relied on). Uniform weights wᵢ = 1 by
default; calibration weights in production.

**Stage 1 — Numerical consensus.**
- μ = Σ wᵢxᵢ / Σ wᵢ   (weighted mean)
- σ = √( Σ wᵢ(xᵢ − μ)² / Σ wᵢ )
- CV = σ / μ × 100%
- PASS iff CV ≤ 1.0% AND |xᵢ − μ| ≤ 2σ for every kept agent.

**Stage 2 — Outlier rejection (modified Z-score on MAD), applied BEFORE consensus is trusted.**
- x̃ = median(x);  MAD = median(|xᵢ − x̃|)
- Mᵢ = 0.6745 · (xᵢ − x̃) / MAD
- REJECT agent i iff |Mᵢ| > 3.5 (Iglewicz & Hoaglin, 1993).
- The surviving set must satisfy survivors ≥ ⌊n/2⌋ + 1 (a majority must survive), else the
  whole answer is rejected.

**Stage 3 — Citation agreement (Fleiss' κ over the surviving agents).**
- κ = (P̄ − P̄ₑ) / (1 − P̄ₑ),  P̄ = (1/N) Σ Pᵢ,  P̄ₑ = Σⱼ pⱼ²
- PASS iff κ ≥ 0.75 (substantial-to-perfect agreement, Landis & Koch). Treats CFR/NUREG
  references as categorical raters; computed independently of the numeric channel.

**Stage 4 — Survivor-conditioned supermajority quorum (the coupling stage).**
- q = | { i ∈ kept : |xᵢ − μ| ≤ 2σ  ∧  cᵢ ∈ accepted_set } |
- PASS iff q ≥ ⌈3n/4⌉ (3-of-4 strict supermajority).
- An agent counts toward q only if it survived Stage 2 AND lies inside the Stage-1 band AND
  cites a regulation in the accepted equivalence class. This is the novel coupling: numeric
  trust and categorical trust must hold in the *same* agent before its vote counts.

The answer is ADMITTED iff all four stages pass; otherwise REJECTED, and the per-stage
values are emitted as an audit record.

## Worked example (n = 4, one hallucinated outlier)
x = [99.8, 100.0, 100.5, 130.0], citations: three agree on §X, the outlier cites §Y.
- Stage 2: x̃ = 100.25; MAD = median(0.45, 0.25, 0.25, 29.75) = 0.35.
  M(130) = 0.6745·29.75/0.35 ≈ 57.3 → |M| > 3.5 → REJECT. The other three: |M| ≈ 0.87,
  0.48, 0.48 → kept. Survivors = 3 ≥ ⌊4/2⌋+1 = 3. ✓
- Stage 1 on kept {99.8, 100.0, 100.5}: μ = 100.1; σ ≈ 0.294; CV ≈ 0.294% ≤ 1.0%; every
  |xᵢ − μ| ≤ 2σ ≈ 0.589. ✓
- Stage 3: the three survivors all cite §X → perfect agreement, κ = 1.0 ≥ 0.75. ✓
- Stage 4: all 3 survivors are in-band and cite the accepted §X → q = 3; ⌈3·4/4⌉ = 3;
  q ≥ 3. ✓ → ADMIT.
The hallucinated 130/§Y agent is removed; the answer is admitted on the three honest agents,
and because the quorum requires ⌈3n/4⌉ = 3 of the original 4, at most one agent may be lost.

## Why non-obvious (for PART D, not the spec)
Each primitive is individually known. The non-predictable combination is (i) ordering MAD
rejection *ahead* of the consensus/CV test so a confident outlier cannot set the band it is
then judged against, and (ii) gating the quorum on a *conjunction* of numeric-band
membership and categorical-citation membership evaluated on the same agent, so that an agent
agreeing on the number but disagreeing on the authority (or vice-versa) cannot reach quorum.

## Honest scope limits
- Deterministic and rule-based; no ML in the gate itself; reproducible from inputs.
- "Admitted" means "passed the gate," NOT "proven correct." The gate is tamper-evident /
  auditable, not a proof of truth.
- Thresholds (1.0%, 3.5, 0.75, ⌈3n/4⌉, 2σ) are configurable parameters of the embodiment.
- References to published statistical methods are *aligned with* those methods, not
  certified or endorsed by their authors or any standards body.
- No classical primitive (weighted mean, CV, modified Z-score, Fleiss' κ, supermajority) is
  claimed standing alone.

## Prior-art seed (expand for IDS)
- Iglewicz & Hoaglin, *How to Detect and Handle Outliers* (ASQC, 1993) — modified Z-score.
- Fleiss, "Measuring nominal scale agreement among many raters," *Psych. Bull.* (1971).
- Landis & Koch, "The measurement of observer agreement for categorical data," *Biometrics*
  (1977) — the κ banding.
- Applicant's own public "math behind the gate" disclosure (note the § 102(b) date).
