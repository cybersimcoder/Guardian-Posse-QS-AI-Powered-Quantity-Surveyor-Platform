# Non-Provisional Utility Application Packet — #10 Truth Sequence (Cohort Fitness Scoring)

> Source disclosure: `inventions/10-truth-sequence-cohort-fitness.md`. Honesty rules
> per `_TEMPLATE.md`. This packet is filing-preparation assistance, not legal advice.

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
COHORT FITNESS SCORING SYSTEM COMPUTING A SEQUENCE-LEVEL SIZE-NORMALIZED METRIC FROM A WORTHY-EVIDENCE CELL FRACTION, A RECENCY-DECAY FACTOR, A BEHAVIOR-COST RECIPROCAL, AND A REPLY INDICATOR OVER A RECRUITER OUTREACH LEDGER

### Cross-Reference to Related Applications
This application claims the benefit of U.S. Provisional Application No. 63/XXX,XXX, filed
June 22, 2026, the entire disclosure of which is incorporated herein by reference.
*(Fill in the real provisional number from your filing receipt; if no provisional was
actually filed for this invention, replace this section with "Not applicable.")*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to computer-implemented evaluation of electronic
outreach campaigns, and more particularly to a data-processing system that computes a
single, size-normalized, comparable fitness score for a recruiter outreach sequence from
the recruiter's own messaging-and-billing ledger and a stored behavioral-evidence
configuration.

**The problem.** A recruiter typically runs multiple electronic outreach sequences in
parallel, each targeting a different population of candidates. Conventional applicant- and
outreach-tracking systems report raw activity counts and rates — for example the number of
messages sent and the fraction of recipients that replied. Those aggregate counters do not
distinguish a sequence whose replies came from candidates exhibiting accomplishment signals
(shipped deliverables, led projects, authored work, measurable outcomes) from a sequence
whose replies came from candidates exhibiting only credential or title signals. They also
do not account for the age of each reply, so an old reply from a strong candidate is treated
identically to a fresh reply from a weak one, which makes side-by-side comparison of
sequences of differing age unreliable. And they do not account for the per-contact
enrichment expenditure that produced each reply, so a sequence that spends heavily on
contact-reveal credits to obtain mediocre replies can appear superior on raw reply rate to a
lean, targeted sequence. The result is that sequences are compared by intuition rather than
by a principled, repeatable metric, and effort is misallocated toward high-volume,
low-evidence activity. There is a need for a system that produces, from data already present
in the recruiter's records, one comparable numeric score per sequence that simultaneously
reflects evidence quality, recency, and expenditure, together with a per-entry explanation
of how the score was formed.

### Brief Summary of the Invention

A computer-implemented system extracts, for a designated outreach sequence, a ledger vector
in which each entry corresponds to one sent message and carries a sent-at timestamp, a binary
reply indicator, and a contact-reveal credit cost. A configuration store associates the
sequence with operator-tunable per-cell weights over a fixed six-cell behavioral-evidence
taxonomy. A computation module derives a sequence-level worthy-evidence weight Φ_W as the
fraction of total cell weight assigned to the single Capacity cell; derives, for each entry,
a recency factor R by exponential decay of the elapsed time since the entry's timestamp under
a configurable half-life; derives, for each entry, a behavior-cost reciprocal Ψ_B as the
multiplicative inverse of that entry's credit cost; and derives a reply-and-cost indicator
δ_A that is one only when the entry both replied and bore a positive credit cost. The module
computes a cohort fitness score Ω as the arithmetic mean over all entries of the product
Φ_W·R·Ψ_B·δ_A, and returns Ω together with a per-entry contribution vector. The technical
effect is a single, size-normalized, cross-sequence-comparable score, accompanied by an
auditable per-entry breakdown, computed deterministically from data already stored in the
recruiter's ledger and configuration.

### Brief Description of the Several Views of the Drawing

- FIG. 1 is a block diagram of the system showing the ledger-extraction layer, the
  behavioral-evidence configuration store, the cohort fitness computation module, and the
  comparison interface.
- FIG. 2 is a flowchart of the cohort fitness computation method from ledger extraction
  through return of the score and per-entry contribution vector.
- FIG. 3 illustrates the worthy-evidence weight Φ_W as the Capacity-cell fraction of the
  six-cell weight vector.
- FIG. 4 is a graph of the recency factor R versus elapsed months for a twelve-month
  half-life.
- FIG. 5 illustrates an A/B comparison of two sequences by Ω and the per-entry contribution
  vector distinguishing accomplishment-bearing contacts from zero-contribution contacts.

### Detailed Description of the Invention

The following describes embodiments in sufficient detail to enable a person of ordinary skill
to make and use the invention, and discloses the best mode contemplated.

**System context (FIG. 1).** A recruiter operates a software platform that stores outreach
records and a per-sequence behavioral-evidence configuration. The system comprises four
cooperating components: (1) a ledger-extraction layer that reads the records for a designated
sequence; (2) a behavioral-evidence configuration store that holds operator-tunable per-cell
weights; (3) a cohort fitness computation module that is a pure, deterministic function with
no machine-learning model and no external network dependency; and (4) a comparison interface,
such as an application-programming-interface endpoint, that accepts a sequence identifier,
invokes the other components, and returns a structured result. The computation module is
intentionally rule-based and side-effect-free so that its output is reproducible and
auditable from its inputs alone.

**The fixed six-cell behavioral-evidence taxonomy.** The configuration store represents each
sequence's evidence preferences as a weight assigned to each of six cells. The six cells, by
single-letter code and label, are: K (Knowledge) — credentials, education, formal training;
C (Capacity) — a track record of shipped accomplishments rather than titles; M (Motives) —
signals of intrinsic fit such as portfolio, open-source contribution, or written stance; I
(Information) — clarity of expectations and feedback in past roles; T (Instrumentation) —
access to the tools, platforms, and methods a role requires; and E (Environment) — past
employers or programs known to support the work being sought. The taxonomy is adapted from
the two-axis (Individual / Environmental) by three-dimension (Information / Instrumentation /
Motivation) structure of Gilbert's Behavior Engineering Model (Gilbert, *Human Competence:
Engineering Worthy Performance*, 1978/2007). This methodology is *aligned with*, and not
certified by, any standards body or the framework's originator; the system applies the
framework, originally developed for in-role performance evaluation, to pre-hire signals drawn
from external profile data, which is a noisier setting, and accordingly the Information (I)
cell — which cannot be reliably inferred from an external profile — defaults to a weight of
zero, meaning "interview required," not "irrelevant."

**Definitions of every variable and constant.** The cohort fitness score is

```
Ω = (1/N) · Σᵢ₌₁..N ( Φ_W · R · Ψ_B · δ_A )ᵢ
```

with the following definitions:

- `Ω` (Omega) — the cohort fitness score for the sequence: a size-normalized,
  evidence-weighted reply velocity per unit behavior cost. Dimensionless; in the implemented
  embodiment it lies in the interval [0, 1).
- `N` — the ledger entry count, equal to the total number of sent messages in the sequence;
  N ≥ 1 for a defined score.
- `Φ_W` (Phi-W) — the worthy-evidence weight, the fraction of the operator's total configured
  cell weight that is assigned to the Capacity (C) cell; Φ_W ∈ [0, 1]. In the best mode Φ_W
  is computed once per sequence and applied to every entry (a sequence-level constant).
- `R` — the recency factor for an entry, an exponential decay of the elapsed time since the
  entry's sent-at timestamp; R ∈ (0, 1].
- `Ψ_B` (Psi-B) — the behavior-cost reciprocal for an entry, equal to 1/Bᵢ where Bᵢ is the
  credit cost charged for the contact reveal of that entry; units of 1/credit.
- `δ_A` (delta-A) — the accomplishment / reply indicator for an entry, equal to 1.0 when the
  contact replied AND Bᵢ > 0, and 0.0 otherwise.
- `t½` — the half-life constant of the recency decay; t½ = 12 months in the best mode and is
  configurable.

**Computing the worthy-evidence weight Φ_W (FIG. 3).** Given the operator's per-cell weight
vector {w_K, w_C, w_M, w_I, w_T, w_E},

```
Φ_W = w_C / ( w_K + w_C + w_M + w_I + w_T + w_E )
```

In the best mode the default weights are w_C = 1.5 and w_K = w_M = w_T = w_E = 1.0 and
w_I = 0.0, which operationalizes the framework's axiom that worthy performance is measured by
accomplishments rather than activity by granting the Capacity cell a premium. With those
defaults the denominator is 1.5 + 1.0 + 1.0 + 0.0 + 1.0 + 1.0 = 5.5 and Φ_W = 1.5 / 5.5 ≈
0.2727. Φ_W is operator-tunable: lowering w_C reduces the accomplishment premium and raising
it amplifies the evidence gate. In the implemented embodiment, individual cell weights read
from stored configuration are clamped to the range [0, 3] to prevent a malformed
configuration from distorting the score; the resulting Φ_W is clamped to at most 1; and if no
cell data is available or the total weight is non-positive, Φ_W falls back to 1 (a
no-penalty default).

**Computing the recency factor R (FIG. 4).** For an entry with sent-at timestamp `sentAt`
evaluated at a reference time `now`,

```
monthsSince = max( 0, ( now − sentAt ) / oneMonth )
R = exp( −ln(2) · monthsSince / t½ )
```

where `oneMonth` is a fixed average month length (in the implemented embodiment
1000·60·60·24·30.4375 milliseconds, i.e. 30.4375 days), and a negative elapsed time arising
from a future-dated timestamp is clamped to zero so that R never exceeds 1. With t½ = 12
months, a message sent at the reference time scores R = 1.0, a message sent twelve months
earlier scores R = 0.5, and a message sent twenty-four months earlier scores R = 0.25. The
half-life parameterization of the decay uses the same temporal-discounting vocabulary as a
sister calibration module in the applicant's platform, which keeps the mathematical
vocabulary consistent across domains.

**Computing the behavior-cost term Ψ_B·δ_A.** For each entry, let Bᵢ be the credit cost
charged for the contact reveal (defaulting to 1 when not recorded). Then Ψ_B = 1/Bᵢ when
Bᵢ > 0 and Ψ_B = 0 when Bᵢ = 0; and δ_A = 1.0 when the entry both replied and Bᵢ > 0, else
δ_A = 0.0. The product Ψ_B·δ_A is the accomplishment-per-unit-cost contribution of the entry:
a reply obtained at half the credit cost contributes twice as much, and an entry that bore no
behavior cost contributes nothing under the Bᵢ > 0 condition.

**The computation method (FIG. 2).** The method proceeds as follows:
1. The ledger-extraction layer queries a datastore, joining outreach-message records
   (carrying a sent-at timestamp, a reply status, and a credit cost) with the
   sequence-configuration record (carrying the per-cell weights), to construct, for the
   designated sequence, an array of entries each having {sentAt, replied, creditCost} and the
   sequence's cell-weight vector.
2. The computation module computes the sequence-level Φ_W from the cell-weight vector as
   above.
3. For each entry the module computes R, Ψ_B, and δ_A, forms the per-entry contribution
   c_i = Φ_W·R·Ψ_B·δ_A, accumulates Σ c_i, and records a contribution record
   {sentAt, replied, r, phi_w, psi_b, delta_a, contribution} (each numeric field rounded for
   display).
4. The module computes Ω = (Σ c_i) / N (Ω = 0 when N = 0), and additionally computes the
   count of replied entries and the mean recency factor across replied entries.
5. The comparison interface returns a structured result comprising Ω, N, the replied count,
   the sequence-level Φ_W, the mean replied-recency, a default behavior-cost reciprocal, the
   per-entry contribution vector sorted ascending by timestamp, a human-readable
   interpretation string, and the computation timestamp.

**Worked example (best mode).** Consider a sequence configured with the default cell weights,
so Φ_W = 1.5 / 5.5 ≈ 0.2727, and evaluated at a reference time `now`. Suppose N = 4 sent
messages with the following entries, each at the default credit cost B = 1 (so Ψ_B = 1.0 and
δ_A = 1.0 only when replied):

- Entry 1: sent 0 months ago, replied. R = exp(0) = 1.0; δ_A = 1; c₁ = 0.2727·1.0·1.0·1.0 =
  0.27270.
- Entry 2: sent 12 months ago, replied. R = 0.5; δ_A = 1; c₂ = 0.2727·0.5·1.0·1.0 = 0.13635.
- Entry 3: sent 6 months ago, did not reply. δ_A = 0; c₃ = 0.
- Entry 4: sent 24 months ago, replied. R = 0.25; δ_A = 1; c₄ = 0.2727·0.25·1.0·1.0 =
  0.06818.

Then Σ c_i = 0.27270 + 0.13635 + 0 + 0.06818 = 0.47723 and Ω = 0.47723 / 4 ≈ 0.11931. The
replied count is 3 and the mean replied-recency is (1.0 + 0.5 + 0.25)/3 = 0.5833. A second
sequence achieving the same three replies but at credit cost B = 2 per reveal would have
Ψ_B = 0.5 for those entries and thus approximately half the Ω, and a third sequence whose
replies were all fresh would score higher, illustrating how the single number simultaneously
rewards evidence weighting, recency, and cost efficiency. The per-entry contribution vector
exposes that Entry 3 contributed zero — activity without accomplishment — while Entries 1, 2,
and 4 drove the score.

**Optional per-candidate worthy-evidence embodiment.** In an alternative embodiment, an
entry may additionally carry a per-candidate Capacity fraction (for example a stored
per-message field equal to that candidate's weighted Capacity-cell score divided by the
candidate's total weighted score), in which case the per-entry Φ_W is taken from that
per-candidate fraction (clamped to [0, 1]) instead of the sequence-level constant. The best
mode and the principal claims use the sequence-level Φ_W constant; the per-candidate variant
is a dependent embodiment.

**A/B comparison interface (FIG. 5).** Because Ω is size-normalized by N and bounded, two or
more sequences may be ranked directly by Ω for A/B comparison, and the returned per-entry
contribution vector lets the operator drill into which contacts drove accomplishment and
which contributed zero.

**Cross-domain vocabulary.** The same worthy-evidence-gating structure — a worthy-evidence
predicate weighting a quantity before aggregation — appears in a separate legal-verification
embodiment of the applicant's platform, where evidence-backed citations are gated before
entering a confidence calibration; Φ_W is the recruiting instantiation of that predicate.
This shared vocabulary is noted for completeness and is the subject of a dependent claim.

**Scope and limitations (honest disclosure).** The system is rule-based and deterministic;
it employs no machine-learning model, and its outputs are reproducible from its inputs. The
behavioral-evidence taxonomy is *aligned with* a published human-performance framework and is
not certified by any standards body or by the framework's originator; the framework was
developed for in-role evaluation and is here applied to noisier pre-hire signals, and the
Information cell is deliberately weight-zero by default because it is not inferable from an
external profile. Exponential decay with a half-life, an arithmetic-mean aggregation, a
behavioral-evidence rubric, and credit-based contact-reveal cost accounting are each
individually known; the invention resides in the specific applied combination of (i) deriving
a worthy-evidence weight as the Capacity-cell fraction of a stored six-cell weight vector,
(ii) deriving a per-entry recency factor by half-life exponential decay, (iii) deriving a
per-entry behavior-cost reciprocal from the recruiter's actual contact-reveal credit ledger,
(iv) gating each entry by a reply-and-positive-cost indicator, and (v) aggregating their
product as a size-normalized mean to produce one cross-sequence-comparable score with a
per-entry audit trail. No classical primitive — the decay function, the mean, the rubric, or
the credit model — is claimed standing alone. In a prototype the credit cost may default to a
constant of 1 per contact and the per-candidate Capacity fraction may be absent (so Φ_W is
the sequence-level constant); a fuller deployment may vary credit cost by enrichment tier and
populate a per-candidate Capacity fraction.

### Claims

What is claimed is:

1. A computer-implemented method for evaluating an electronic outreach sequence, the method
   comprising: extracting from a datastore, for a designated sequence, a ledger vector in
   which each entry of a plurality of entries comprises a sent-at timestamp, a binary reply
   indicator, and a contact-reveal credit cost; determining a worthy-evidence weight by
   computing a fraction equal to a Capacity-cell weight divided by a sum of per-cell weights
   of an operator-configured six-cell behavioral-evidence weight vector stored in association
   with the designated sequence, the six cells being Knowledge, Capacity, Motives,
   Information, Instrumentation, and Environment; computing, for each entry, a recency factor
   as an exponential decay, under a configurable half-life, of an elapsed time between the
   entry's sent-at timestamp and a reference time; computing, for each entry, a behavior-cost
   reciprocal as a multiplicative inverse of the entry's contact-reveal credit cost when said
   credit cost is positive; computing, for each entry, a reply-and-cost indicator that equals
   one when the entry's reply indicator is true and the entry's contact-reveal credit cost is
   positive and equals zero otherwise; computing a cohort fitness score as an arithmetic mean,
   over the plurality of entries, of a product of the worthy-evidence weight, the recency
   factor, the behavior-cost reciprocal, and the reply-and-cost indicator; and returning the
   cohort fitness score together with a per-entry contribution vector identifying, for each
   entry, the recency factor, the worthy-evidence weight applied, the behavior-cost
   reciprocal, the reply-and-cost indicator, and the product thereof.

2. The method of claim 1, wherein the exponential decay computes the recency factor as the
   exponential of a negative product of the natural logarithm of two, a count of months
   elapsed since the sent-at timestamp, and a reciprocal of the half-life, with the count of
   months clamped to be non-negative.

3. The method of claim 2, wherein the half-life is twelve months, such that an entry sent at
   the reference time yields a recency factor of one, an entry sent twelve months before the
   reference time yields a recency factor of one-half, and an entry sent twenty-four months
   before the reference time yields a recency factor of one-quarter.

4. The method of claim 1, wherein the Capacity-cell weight defaults to one and one-half and
   each of the Knowledge, Motives, Instrumentation, and Environment cell weights defaults to
   one and the Information cell weight defaults to zero, and wherein each per-cell weight read
   from the configuration is clamped to a bounded range before the fraction is computed.

5. The method of claim 1, wherein the worthy-evidence weight is computed once per sequence as
   a sequence-level constant and applied identically to every entry of the plurality of
   entries.

6. The method of claim 1, further comprising, when an entry carries a per-candidate Capacity
   fraction, substituting the per-candidate Capacity fraction, clamped to a range from zero to
   one, for the worthy-evidence weight applied to that entry in place of the sequence-level
   worthy-evidence weight.

7. The method of claim 1, wherein the worthy-evidence weight is clamped to a maximum of one,
   and wherein, when a sum of the per-cell weights is non-positive, the worthy-evidence weight
   is set to a no-penalty default of one.

8. The method of claim 1, wherein the behavior-cost reciprocal is set to zero for an entry
   whose contact-reveal credit cost is zero, such that an entry bearing no behavior cost
   contributes zero to the cohort fitness score.

9. The method of claim 1, further comprising computing a count of entries whose reply
   indicator is true and whose contact-reveal credit cost is positive, and a mean recency
   factor over said entries, and returning both with the cohort fitness score.

10. The method of claim 1, further comprising ranking a plurality of electronic outreach
    sequences against one another for A/B comparison according to their respective cohort
    fitness scores, each cohort fitness score being size-normalized by its respective entry
    count.

11. The method of claim 1, wherein the per-entry contribution vector is returned sorted in
    ascending order of sent-at timestamp together with a human-readable interpretation string
    indicating a count and percentage of entries that replied and the cohort fitness score.

12. The method of claim 1, wherein the extracting comprises joining outreach-message records
    that store the sent-at timestamp, the reply indicator, and the contact-reveal credit cost
    with a sequence-configuration record that stores the six-cell behavioral-evidence weight
    vector.

13. The method of claim 1, wherein the cohort fitness score and the per-entry contribution
    vector are computed by a deterministic, side-effect-free module that invokes no
    machine-learning model.

14. The method of claim 1, wherein the worthy-evidence weight is a recruiting instantiation
    of a worthy-evidence predicate that is also applied, in a legal-verification engine, to
    gate citation-grounded confidence scores before calibration.

15. A computer system for evaluating an electronic outreach sequence, the system comprising:
    a datastore storing outreach-message records including sent-at timestamps, reply statuses,
    and contact-reveal credit costs; a configuration store associating a sequence with an
    operator-configured weight for each of a six-cell behavioral-evidence taxonomy comprising
    Knowledge, Capacity, Motives, Information, Instrumentation, and Environment; a computation
    module configured to determine a worthy-evidence weight as a fraction of total cell weight
    assigned to the Capacity cell, to compute for each entry of a ledger vector for the
    sequence a recency factor by exponential decay under a configurable half-life of elapsed
    time since the entry's sent-at timestamp, a behavior-cost reciprocal as a multiplicative
    inverse of the entry's contact-reveal credit cost, and a reply-and-cost indicator equal to
    one only when the entry replied and the credit cost is positive, and to compute a cohort
    fitness score as an arithmetic mean over the entries of the product of the worthy-evidence
    weight, the recency factor, the behavior-cost reciprocal, and the reply-and-cost
    indicator; and an interface that accepts a sequence identifier, queries the datastore and
    the configuration store, invokes the computation module, and returns a structured result
    comprising the cohort fitness score, the worthy-evidence weight, and a per-entry
    contribution vector.

16. The system of claim 15, wherein the computation module computes the recency factor as the
    exponential of a negative product of the natural logarithm of two, a count of months
    elapsed, and a reciprocal of the half-life, the half-life being twelve months.

17. The system of claim 15, wherein the Capacity cell weight defaults to one and one-half, the
    Information cell weight defaults to zero, and each remaining cell weight defaults to one,
    and wherein each per-cell weight is clamped to a bounded range before the fraction is
    computed.

18. The system of claim 15, wherein the interface ranks a plurality of sequences for A/B
    comparison by their respective size-normalized cohort fitness scores and returns the
    per-entry contribution vector sorted by sent-at timestamp.

19. A non-transitory computer-readable medium storing instructions that, when executed by one
    or more processors, cause the one or more processors to perform operations comprising:
    extracting, for a designated electronic outreach sequence, a ledger vector in which each
    entry comprises a sent-at timestamp, a binary reply indicator, and a contact-reveal credit
    cost; determining a worthy-evidence weight as a fraction equal to a Capacity-cell weight
    divided by a sum of per-cell weights of a stored six-cell behavioral-evidence weight
    vector comprising Knowledge, Capacity, Motives, Information, Instrumentation, and
    Environment; computing for each entry a recency factor by exponential decay under a
    configurable half-life of elapsed time since the entry's sent-at timestamp, a behavior-cost
    reciprocal as a multiplicative inverse of the entry's contact-reveal credit cost, and a
    reply-and-cost indicator equal to one only when the entry replied and the credit cost is
    positive; computing a cohort fitness score as an arithmetic mean over the entries of the
    product of the worthy-evidence weight, the recency factor, the behavior-cost reciprocal,
    and the reply-and-cost indicator; and returning the cohort fitness score together with a
    per-entry contribution vector.

20. The non-transitory computer-readable medium of claim 19, wherein the operations further
    comprise setting the behavior-cost reciprocal to zero for an entry whose contact-reveal
    credit cost is zero, clamping the worthy-evidence weight to a maximum of one, and setting
    the worthy-evidence weight to a no-penalty default of one when the sum of the per-cell
    weights is non-positive.

### Abstract of the Disclosure

A computer-implemented system computes a single, size-normalized, cross-sequence-comparable
fitness score for an electronic recruiter outreach sequence from data already present in the
recruiter's records. For a designated sequence, the system extracts a ledger vector whose
entries each carry a sent-at timestamp, a reply indicator, and a contact-reveal credit cost,
and reads a stored six-cell behavioral-evidence weight vector. A deterministic module derives
a worthy-evidence weight as the Capacity-cell fraction of total weight, a per-entry recency
factor by half-life exponential decay, a per-entry behavior-cost reciprocal from the credit
cost, and a reply-and-positive-cost indicator, then computes the score as the arithmetic mean
of their product over all entries. The system returns the score with a per-entry contribution
vector that exposes which contacts drove accomplishment and which contributed zero, enabling
principled A/B comparison of sequences by evidence-weighted reply velocity per unit behavior
cost.

---

## PART B — DRAWINGS (draft as black-and-white line art; ~5 sheets)

- **FIG. 1** Block diagram: ledger-extraction layer (join of outreach-message records +
  sequence-configuration record) → cohort fitness computation module → comparison interface,
  with the behavioral-evidence configuration store feeding the module.
- **FIG. 2** Flowchart: extract ledger vector → compute Φ_W → for each entry compute R, Ψ_B,
  δ_A and contribution → sum and divide by N → return Ω + per-entry contribution vector.
- **FIG. 3** Φ_W as the Capacity-cell slice of the six-cell weight bar/pie (defaults C=1.5,
  K=M=T=E=1.0, I=0.0; Φ_W = 1.5/5.5 ≈ 0.273).
- **FIG. 4** Curve of R = exp(−ln2·months/12) versus elapsed months (R=1.0 at 0, 0.5 at 12,
  0.25 at 24).
- **FIG. 5** A/B comparison: two sequences ranked by Ω, with a per-entry contribution table
  highlighting a zero-contribution (no-reply) entry versus accomplishment-bearing entries.

Total drawing sheets: 5. Suggested figure for publication: **FIG. 1**.

---

## PART C — APPLICATION DATA SHEET (PTO/AIA/14) DATA
- **Title:** COHORT FITNESS SCORING SYSTEM COMPUTING A SEQUENCE-LEVEL SIZE-NORMALIZED METRIC FROM A WORTHY-EVIDENCE CELL FRACTION, A RECENCY-DECAY FACTOR, A BEHAVIOR-COST RECIPROCAL, AND A REPLY INDICATOR OVER A RECRUITER OUTREACH LEDGER
- **Inventor:** James Michael Collins — residence: Russellville, Arkansas, USA; mailing: 3509 E 4th St, Russellville, AR 72802, USA
- **Applicant:** inventor (or Kojie.works LLC / Guardian Posse, LLC if assignment executed — confirm assignee)
- **Attorney docket no.:** GP-NP-10
- **Domestic benefit:** Provisional 63/XXX,XXX filed 2026-06-22 (confirm or set "none")
- **Drawing sheets:** 5 · **Suggested figure for publication:** FIG. 1

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD  *(prosecution support — DO NOT file in the spec)*

**§101 eligibility — HIGH risk.** This is the highest-§101-risk class in the portfolio: the
core score Ω = (1/N)·Σ(Φ_W·R·Ψ_B·δ_A) is, standing alone, a **mathematical concept**, and a
claim directed only to computing that formula would be directed to an abstract idea and would
fail Alice/Mayo. **The formula alone is not patentable; this must be stated honestly.** The
invention that is claimed is the **system** that computes Ω from a specific, real data
architecture: a ledger-extraction layer that joins the recruiter's actual
outreach-message records (sent-at, reply status, contact-reveal credit cost) with a stored
six-cell behavioral-evidence configuration; a deterministic worthy-evidence extractor that
derives Φ_W as the **sequence-level** Capacity-cell fraction of that configuration (not a
per-candidate value in the principal claims); a per-entry recency and behavior-cost
derivation bound to the recruiter's billing ledger; and a comparison interface returning a
per-entry contribution audit vector.
- *Step 2A prong 1:* the claims recite a mathematical concept (yes), so proceed.
- *Step 2A prong 2 (practical application):* argue the claims integrate the concept into a
  practical application — a concrete improvement to outreach-campaign evaluation technology
  that produces a size-normalized, cross-sequence-comparable metric **plus a per-entry,
  inspectable contribution vector** computed deterministically from data already stored,
  bound to a specific six-cell taxonomy and to the actual credit ledger. The recited data
  structures (the joined ledger vector, the six-cell weight vector, the contribution vector)
  and the specific binding of the score to the billing ledger and the Capacity-cell fraction
  are more than instructions to "apply the math."
- *Step 2B (inventive concept):* the ordered combination — extract-join → Capacity-fraction
  gate → half-life recency → billing-ledger cost reciprocal → reply-and-cost gate →
  size-normalized mean → per-entry audit trail — is the significantly-more. Keep the claims
  foregrounding the system/implementation, as drafted. Expect and plan to traverse a §101
  rejection; the strongest assets are the concrete data architecture and the auditable
  per-entry output.

**Controlling legal authorities (quoted).** *(Verbatim from `filing-kit/legal-authorities.md`;
re-verify each quote and pin-cite against the official source before filing.)*

*35 U.S.C. § 101 — Inventions patentable:* "Whoever invents or discovers any new and useful
process, machine, manufacture, or composition of matter, or any new and useful improvement
thereof, may obtain a patent therefor, subject to the conditions and requirements of this
title." The judicial exception (Alice, 573 U.S. at 216): "Laws of nature, natural phenomena,
and abstract ideas are not patentable."

*35 U.S.C. § 103 — Conditions for patentability; non-obvious subject matter:* "A patent for a
claimed invention may not be obtained, notwithstanding that the claimed invention is not
identically disclosed as set forth in section 102, if the differences between the claimed
invention and the prior art are such that the claimed invention as a whole would have been
obvious before the effective filing date of the claimed invention to a person having ordinary
skill in the art to which the claimed invention pertains. Patentability shall not be negated by
the manner in which the invention was made."

*35 U.S.C. § 112(a) — Written description / enablement / best mode* (relevant because PART A
discloses the best mode — default weights w_C = 1.5, t½ = 12 months, the credit-cost default of
1, and the worked example): "The specification shall contain a written description of the
invention, and of the manner and process of making and using it, in such full, clear, concise,
and exact terms as to enable any person skilled in the art to which it pertains, or with which it
is most nearly connected, to make and use the same, and shall set forth the best mode
contemplated by the inventor or joint inventor of carrying out the invention."

*Honest §101 concession (this is packet #10 — highest-risk class).* The metric Ω alone — the
formula Ω = (1/N)·Σ(Φ_W·R·Ψ_B·δ_A) — is **not patentable** under § 101; standing alone it is a
mathematical concept of the kind the judicial exception excludes. What is claimed is the
**system** that *computes, asserts, and acts on* Ω: the ledger-extraction join of the
recruiter's actual outreach-message records with a stored six-cell behavioral-evidence
configuration, the deterministic worthy-evidence extractor, the per-entry recency and
billing-ledger cost derivation, and the comparison interface returning a per-entry contribution
audit vector.

*Alice step one (Enfish, 822 F.3d at 1335-36).* The "first step in the Alice inquiry … asks
whether the focus of the claims is on the specific asserted improvement in computer capabilities
… or, instead, on a process that qualifies as an 'abstract idea' for which computers are invoked
merely as a tool." Here the focus is a **specific technical improvement** to outreach-campaign
evaluation technology — producing a size-normalized, cross-sequence-comparable score together
with a per-entry, inspectable contribution vector, computed deterministically from data already
stored and bound to a fixed six-cell taxonomy and to the actual contact-reveal credit ledger —
not the bare arithmetic.

*Alice step two (Alice/Mayo).* Under Alice (573 U.S. at 217-18), step two is "a search for an
'inventive concept'—i.e., an element or combination of elements that is 'sufficient to ensure
that the patent in practice amounts to significantly more than a patent upon the [ineligible
concept] itself.'" Per Mayo (566 U.S. at 72), "to transform an unpatentable law of nature into a
patent-eligible application of such a law, one must do more than simply state the law of nature
while adding the words 'apply it.'" The ordered combination here — extract-join → Capacity-cell
fraction gate → half-life recency → billing-ledger cost reciprocal → reply-and-cost gate →
size-normalized mean → per-entry audit trail — is the inventive concept; it is far more than
reciting Ω and adding "apply it."

*DDR Holdings (773 F.3d at 1257).* The claimed solution is "necessarily rooted in computer
technology in order to overcome a problem specifically arising in the realm of computer
networks": the score is derived from, and bound to, the recruiter's own electronic
messaging-and-billing ledger and a stored configuration, and the per-entry contribution vector
is an artifact of the deterministic computation over that data architecture — it is not a
pen-and-paper exercise but an operation on the platform's stored records.

*Graham factual inquiries (383 U.S. at 17-18)* — integrating with the Graham analysis below
(not duplicating it): "Under § 103, the scope and content of the prior art are to be determined;
differences between the prior art and the claims at issue are to be ascertained; and the level
of ordinary skill in the pertinent art resolved. Against this background, the obviousness or
nonobviousness of the subject matter is determined. Such secondary considerations as commercial
success, long felt but unsolved needs, failure of others, etc., might be utilized to give light
to the circumstances surrounding the origin of the subject matter sought to be patented." The
four Graham factors are worked through immediately below; consistent with the honesty rule, no
secondary considerations are asserted ("none established to date").

*KSR (550 U.S. at 416).* "The combination of familiar elements according to known methods is
likely to be obvious when it does no more than yield predictable results." The combination here
does **more** than yield predictable results: binding the Capacity-cell fraction of a stored
six-cell weight vector to half-life recency and to the reciprocal of the *actual* billing-ledger
credit cost, gated by a reply-and-positive-cost indicator and aggregated as a size-normalized
mean with a per-entry audit trail, produces a cross-sequence-comparable, evidence-and-cost-aware
metric that the separate known elements (decay, mean, rubric, credit model) do not provide and
that is not the predictable sum of those parts.

**§103 Graham analysis.**
1. *Scope/content of prior art:* applicant- and outreach-tracking systems reporting raw reply
   counts and rates; InMail/message reply-rate reporting; exponential/half-life temporal
   decay as a general discounting technique; arithmetic-mean aggregation; behavioral-evidence
   rubrics such as Gilbert's Behavior Engineering Model (a human-performance framework);
   credit/seat-based contact-enrichment cost models.
2. *Differences:* none of the references derive a worthy-evidence weight as the
   **Capacity-cell fraction of a stored six-cell weight vector**, multiply it by a
   **half-life recency factor** and a **reciprocal of the recruiter's actual contact-reveal
   credit cost** gated by a **reply-and-positive-cost indicator**, and aggregate the product
   as a **size-normalized mean** to produce one cross-sequence-comparable score with a
   per-entry contribution audit vector. The references track activity; they do not gate by
   evidence quality, do not decay by recency, and do not normalize by actual expenditure, and
   none binds all three to one comparable number with a per-entry explanation.
3. *Level of ordinary skill:* a senior software engineer with knowledge of
   applicant-tracking systems and basic statistics.
4. *Secondary considerations:* none established to date. The Truth Sequence formula was
   displayed on the applicant's live marketing page and first reduced to writing on
   2026-06-20 (see PART E); no commercial success, industry praise, licensing, or
   long-felt-need market evidence is asserted. A technical-gap argument is available — raw
   reply rate does not distinguish evidence quality, recency, or cost — but it is asserted as
   the unaddressed failure mode, not as market success.

**Why non-obvious (KSR-proof).** The decay function, the mean, the rubric, and the credit
model are each individually known, but combining them yields a **specific, non-predictable**
technical result the separate elements do not provide: a single size-normalized score that is
**directly comparable across sequences of differing age, evidence quality, and expenditure**,
accompanied by a per-entry contribution vector that makes the score explainable
contact-by-contact (distinguishing accomplishment from activity theater). The non-predictable
step is choosing the **Capacity-cell fraction of a six-cell behavioral-evidence weight vector
as the evidence gate** and binding it, together with half-life recency and the
**reciprocal of the actual billing-ledger credit cost**, into one mean-aggregated metric —
rather than estimating cost, weighting all replies equally, or ignoring recency. The
attorney/examiner inquiry to anticipate: whether assembling known decay, mean, rubric, and
cost terms is obvious; distinguish on the specific applied combination, the sequence-level
Capacity-fraction gate, the binding to the actual credit ledger, and the per-entry auditable
output, which together address a failure mode (non-comparable, evidence-blind activity
counters) the separate elements leave open.

**Honesty disclaimers carried into PART D.** Only the specific applied combination is
claimed; no classical primitive (exponential/half-life decay, arithmetic mean, the
behavioral-evidence rubric/notation, the credit-based cost model) is claimed standing alone.
The behavioral-evidence taxonomy is **aligned with, not certified by**, Gilbert's framework
or any standards body, and is applied to noisier pre-hire signals than its original in-role
purpose; the Information cell is weight-zero by default (interview-required, not irrelevant).
The system is rule-based and deterministic, employing no machine-learning model.

---

## PART E — IDS REFERENCES (file as PTO/SB/08; expand with your own ppubs.uspto.gov search)
- Gilbert, Thomas F., *Human Competence: Engineering Worthy Performance* (Tribute Edition),
  Pfeiffer / International Society for Performance Improvement (ISPI), 2007 (originally
  published McGraw-Hill, 1978), ISBN 978-0-7879-9615-4 — the Behavior Engineering Model and its
  two-axis-by-three-dimension six-cell framework (NPL — attach copy).
- Documentation/patents for applicant- and outreach-tracking systems reporting reply counts
  and rates (e.g., Greenhouse, Lever, iCIMS, LinkedIn Recruiter InMail reporting) (search &
  add; attach copies as located).
- Literature on exponential/half-life temporal decay for discounting (search & add).
- Documentation for credit/seat-based contact-enrichment cost models (e.g., Apollo, Hunter)
  (search & add).
- Literature/patents on weighted scoring and arithmetic-mean aggregation of campaign metrics
  (search & add).
- **Applicant's own public disclosure (NPL — attach capture + date):** the Truth Sequence
  cohort-fitness formula displayed on the kojie.works / Talent Scout live application Home
  page at https://kojie.works (and this monorepo's implementation `cohortFitness.ts` and
  `bem.ts`) describing the Ω score, the BEM Cell-C worthy-evidence weight Φ_W, the half-life
  recency factor, and the per-entry contribution vector, first publicly displayed 2026-06-20
  (see the invention's public disclosure log). Capture a dated PDF/screenshot on filing day;
  the 35 U.S.C. § 102(b)(1)(A) grace period applies but the disclosure must still be listed in
  the IDS.
