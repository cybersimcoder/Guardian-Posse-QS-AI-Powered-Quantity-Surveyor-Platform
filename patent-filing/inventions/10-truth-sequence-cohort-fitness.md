# Invention #10 — Truth Sequence Cohort Fitness Scoring System

**Status:** disclosure-ready  
**Stage:** disclosure-ready → attorney-review pending  
**Inventor(s):** James Michael Collins  
**Conception date:** 2026-06-20  
**Bar date (public-disclosure clock):** 2027-06-20  
**Related inventions:** #03 (BEM calibrated matching), #08 (Platt Calibration Formal Bounds), #09 (Domain-Agnostic Formally Verified AI Confidence Certification)

---

## One-sentence summary

A computer-implemented system and method that computes a sequence-level cohort fitness score Ω by aggregating per-candidate worthy-evidence weights, recency-decay factors, behavior-cost reciprocals, and accomplishment indicators across a recruiter's outreach ledger — enabling recruiters to compare sequences by evidence-weighted reply velocity per unit behavior cost.

---

## Problem this solves

Recruiters running multiple outreach sequences have no cross-sequence comparability metric. Existing ATS tools report raw activity counts (messages sent, reply rate) that treat all outreach identically — a sequence targeting credential-rich passive candidates costs the same and reads the same as one targeting accomplishment-backed active candidates. Three gaps:

1. **No evidence weighting** — raw reply rate does not distinguish replies from candidates with verified accomplishment signals from replies from candidates whose profiles show only credentials and titles.  
2. **No recency weighting** — an older reply from a highly qualified candidate counts the same as a fresh reply from a weak candidate, making sequence A/B comparisons misleading when sequences differ in age.  
3. **No cost normalization** — sequences that spend heavily on enrichment and get mediocre replies look better on raw reply rate than lean, targeted sequences.

The result: recruiters A/B-test sequences by gut feel instead of a principled metric. They over-index on activity theater (high message volume, low accomplishment replies) and under-index on worthy-performance outreach.

---

## The invention

### The formula

```
Ω = (1/N) · Σᵢ₌₁..N ( Φ_W · R · Ψ_B · δ_A )ᵢ
```

**Symbol definitions:**

| Symbol | Name | Definition | Range |
|--------|------|-----------|-------|
| Ω | Cohort fitness | Size-normalized, evidence-weighted reply velocity per unit behavior cost | [0, 1) |
| N | Ledger entry count | Total sent messages in the sequence | ≥ 1 |
| Φ_W | Worthy-evidence weight | BEM Cell C (Capacity) fraction of the operator's weighted BEM configuration | [0, 1] |
| R | Recency factor | exp(−ln(2) · monthsSince / t½), t½ = 12 months | (0, 1] |
| Ψ_B | Behavior-cost reciprocal | 1 / Bᵢ where Bᵢ = credits charged for this contact reveal | 1/credit |
| δ_A | Accomplishment indicator | 1.0 if contact replied AND Bᵢ > 0; 0.0 otherwise | {0, 1} |

### The worthy-evidence gate (Φ_W)

The core novelty is **Φ_W** — a gate derived from the Gilbert Behavioral Engineering Model (Gilbert 1978/2007). The BEM partitions candidate signals into six cells across two axes (Individual / Environmental) and three dimensions (Information / Instrumentation / Motivation). Cell C ("Capacity") exclusively captures accomplishment signals: shipped deliverables, authored patents, led projects, measurable outcomes. The other cells capture knowledge (K), motives (M), tooling access (T), employer environment (E), and information clarity (I).

Φ_W operationalizes Gilbert's axiom "Worthy Performance = accomplishments, not behavior" as a continuous weight:

```
Φ_W = w_C / Σ(w_K + w_C + w_M + w_I + w_T + w_E)
```

where w_cell is the operator's configured per-cell weight (defaults: C=1.5, K=M=T=E=1.0, I=0.0).

**Key property:** Φ_W is tunable. An operator who down-weights the Capacity cell (e.g. to 1.0) reduces the accomplishment premium. An operator who up-weights it (e.g. to 2.0) amplifies the evidence gate. This makes the patent claim extensible to any BEM-parameterised context.

### The recency gate (R)

```
R = exp( −ln(2) · monthsSince / t½ )
```

with t½ = 12 months (configurable). This is the same half-life parameterisation used in the Sovereign144 Platt calibration module (Invention #08) for temporal discounting, making the math vocabulary cross-domain consistent. A reply from today scores R=1.0; from 12 months ago R=0.5; from 24 months ago R=0.25.

### The behavior-cost gate (Ψ_B · δ_A)

```
Ψ_B = 1 / Bᵢ     (Bᵢ > 0)
δ_A = 1.0 if replied, else 0.0
```

The product Ψ_B · δ_A is the accomplishment-per-unit-cost contribution for each entry. A sequence that achieves the same reply count with half the enrichment cost scores twice as high on this component.

### The system architecture (the patent-eligible claim)

The formula alone is not the invention. The patentable system comprises:

1. **Ledger extraction layer** — a database query that joins `recruiter_messages` (sentAt, status, creditCost) with `recruiter_sequences` (bemCellWeightsJson) to construct the per-entry ledger vector (sentAt, replied, Bᵢ) for a given sequence. This is a specific data architecture binding the outreach ledger to the accomplishment-evidence model.

2. **BEM Cell C weight extractor** — a deterministic function `computePhiW(cellWeights)` that reads the operator's stored BEM configuration and returns the Cell C fraction. This is not ML — it is a rule-based computation over a formally-defined 6-cell taxonomy.

3. **Cohort fitness aggregator** — `computeCohortFitness(entries, seqBem, now)` implementing the formula above. Pure, deterministic, no LLM dependency. Returns a structured result including per-entry contribution audit trail.

4. **A/B sequence comparison interface** — the `/recruiter/sequences/:id/cohort-fitness` endpoint returns Ω alongside the per-entry contribution vector, enabling recruiters to compare sequences by Ω and drill into which contacts drove accomplishment vs. which contributed zero (activity theater).

5. **Cross-domain mathematical vocabulary** — the same Φ_W evidence-gating structure appears in the legal verification engine (Invention #09) where evidence-backed citations are gated by a worthy-evidence predicate before entering the confidence calibration. Φ_W is the recruiting instantiation of that predicate.

---

## Novelty analysis (35 USC 102)

Prior art search required but the following combinations are believed novel:

1. **BEM-gated scoring applied to recruiter sequence selection** — no prior art found for applying Gilbert's Behavioral Engineering Model as a mathematical weight in a recruiter outreach scoring formula.

2. **Recency-weighted reply velocity normalized by behavior cost** — ATS systems (Greenhouse, Lever, iCIMS) track raw reply counts and rates but do not apply temporal decay or cost normalization. LinkedIn Recruiter tracks InMail reply rates without BEM weighting.

3. **Structured audit trail from the formula** — the per-entry `{ sentAt, r, phi_w, psi_b, delta_a, contribution }` vector makes the scoring explainable per-candidate, not just aggregate. No known prior art applies this level of per-entry formula transparency to recruiter sequence evaluation.

4. **Cross-domain mathematical vocabulary shared with legal AI confidence calibration** — the same BEM-gate + recency-decay architecture appears in the legal domain (Invention #09), making this a novel multi-domain application of a common formal framework.

---

## Non-obviousness analysis (35 USC 103)

A person of ordinary skill in the art (POSA = senior software engineer with knowledge of ATS systems and basic statistics) would not obviously combine:
- Gilbert's BEM (1978, a human performance engineering framework) with
- Platt-scaled temporal decay (a calibration technique from machine learning), and
- Apollo/Hunter credit-based cost modeling  

into a unified cohort fitness score for recruiter sequence A/B comparison. The combination requires: (a) knowledge of Gilbert's formal BEM model, (b) recognition that Cell C weight is the correct quantification of "accomplishment vs activity," (c) the insight to apply half-life temporal decay (from the sister Sovereign144 system) to outreach recency, and (d) the architectural decision to bind the formula to the recruiter's actual billing ledger rather than an estimated cost.

---

## Utility (35 USC 101)

The system solves a concrete, practical problem: **recruiters cannot A/B-test outreach sequences by a principled evidence-quality metric**. Ω provides that metric. The system:
- Produces a definite numeric output (Ω ∈ [0,1)) for any sequence with at least one sent message
- Enables direct sequence-to-sequence comparison
- Generates a per-entry audit trail the recruiter can inspect
- Integrates with the existing Talent Scout pipeline (no new data required; all inputs are already in the DB)

To survive Alice/Mayo 35 USC 101 analysis, the claims must be written as the **system** (ledger extraction + BEM gate + aggregation + comparison interface), not as the mathematical formula alone.

---

## Claims (draft — for attorney review)

**Independent claim 1 (method):**

A computer-implemented method for evaluating recruiter outreach sequences comprising:
- extracting a ledger vector from a database, wherein each entry comprises a sent-at timestamp, a binary reply indicator, and a contact-reveal credit cost;
- determining a worthy-evidence weight by computing the Cell C fraction of an operator-configured Behavioral Engineering Model cell weight vector;
- computing a recency factor for each entry as an exponential decay function of time elapsed since the entry's sent-at timestamp, with a configurable half-life;
- computing a behavior-cost reciprocal for each entry as the multiplicative inverse of the entry's contact-reveal credit cost;
- computing a cohort fitness score as the arithmetic mean over all entries of the product of the worthy-evidence weight, the recency factor, the behavior-cost reciprocal, and the reply indicator; and
- returning the cohort fitness score and a per-entry contribution vector for display.

**Independent claim 2 (system):**

A computer system comprising:
- a database storing recruiter outreach records including sent-at timestamps, reply status, and contact-reveal credit costs;
- a behavioral evidence model configuration store associating per-cell weights with a six-cell taxonomy (Knowledge, Capacity, Motives, Information, Instrumentation, Environment);
- a cohort fitness computation module implementing the method of claim 1;
- an API endpoint that accepts a sequence identifier, queries the database, invokes the computation module, and returns a structured result including the cohort fitness score, the worthy-evidence weight, and a per-entry audit vector.

**Dependent claims (to be expanded with counsel):**
- Claim 3: wherein the worthy-evidence weight is computed at the per-candidate level using a stored per-message Cell C fraction field.
- Claim 4: wherein the behavioral evidence model cell weights are operator-tunable via a pairwise forced-choice interface.
- Claim 5: wherein the cohort fitness score is used to rank multiple recruiter sequences for A/B comparison.
- Claim 6: wherein the system further comprises a cross-domain shared framework in which the worthy-evidence gate is also applied in a legal AI verification engine to gate citation-grounded confidence scores.

---

## Public disclosure log

| Date | Venue | Description |
|------|-------|-------------|
| 2026-06-20 | kojie.works / Talent Scout live app | Truth Sequence formula displayed on Home.tsx marketing page |
| 2026-06-20 | This invention disclosure | First written reduction to practice |

---

## TODO before attorney handoff

- [ ] Prior art search: USPTO full-text, Google Patents, ACM DL for "behavioral evidence model recruiter" + "recency-weighted reply rate" + "ATS sequence scoring formula"
- [ ] Confirm claim 6 (cross-domain link to #09) with patent counsel — may strengthen or dilute
- [ ] Decision: file as continuation of #03 (BEM calibrated matching) or standalone?
- [ ] Confirm assignee: Kojie.works LLC or James Michael Collins personally
- [ ] Complete inventor legal name, address, citizenship on USPTO ADS form
