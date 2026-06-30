# Non-Provisional Utility Application Packet — #15 Record-Replay-Evaluate Assurance Harness for Nondeterministic AI Agents

> Source disclosure: `inventions/15-agent-reproducibility-assurance-harness.md`. Honesty rules
> per `_TEMPLATE.md`. This packet is filing-preparation assistance, not legal advice.
>
> **Deliberate exclusion.** "Sovereign 144" constants/equations are trade secrets — not part of
> this invention, never to be transcribed or filed.

---

## Filing checklist (this application)
- [ ] PART A saved as DOCX for upload
- [ ] PART B drawings drafted (you draw them; descriptions provided)
- [ ] PART C ADS entered (PTO/AIA/14)
- [ ] PTO/AIA/01 declaration signed (title matches PART A)
- [ ] Entity status decided (micro vs small — see filing-kit/micro-entity-and-fees.md)
- [ ] PART E references searched + filed as IDS
- [ ] Fees paid; receipt saved; STATUS.md updated
- [ ] **§102(b) note:** confirm first public-disclosure date of the harness and file within
      12 months; foreign filings may already be barred by prior public disclosure.

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED RECORD-REPLAY-EVALUATE ASSURANCE HARNESS THAT CONVERTS A NONDETERMINISTIC AGENT RUN INTO AN AUDITABLE ARTIFACT BY MEASURING A REPLAY-BASED DETERMINISM SCORE AND APPLYING A NAMED-CRITERIA GATE WITH A TRI-STATE REPLAY-EVIDENCE CRITERION AND A FORCED-ZERO RULE FOR CLAIMED-BUT-UNREPLAYED DETERMINISM

### Cross-Reference to Related Applications
Not applicable. *(If a provisional is filed for this invention before the non-provisional,
replace with the § 119(e) benefit claim per the template.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to governance, auditability, and assurance of
nondeterministic AI agent systems, and more particularly to measuring the reproducibility of
agent runs and gating them against explicit pass/fail criteria.

**The problem.** AI agents are nondeterministic: identical inputs can yield different outputs
across runs. Regulated and high-assurance programs require automated decisions to be
measurable, bounded, replayable, auditable, and tied to explicit criteria. In practice "this
agent is deterministic" is an asserted attribute rather than a measured fact; there is no
standard mechanism to prove reproducibility by re-running, to distinguish an agent that cannot
be replayed from one that simply was not replayed, or to prevent an unverified determinism
claim from silently passing a gate.

### Brief Summary of the Invention

A harness records an immutable run manifest that binds an order-independent hash of the
inputs, the model, provider, sampling temperature and seed, a code-commit identifier, and a
content hash of the output. It replays the run through a registered executor using the
recorded inputs and computes a continuous determinism score as the normalized similarity
between the original and replayed outputs. It then evaluates the run against a suite of named
criteria, each returning pass, fail, or not-applicable, and applies a hard gate that fails if
any required criterion fails. Two criteria carry deliberately asymmetric semantics: a
replay-evidence criterion returns not-applicable when no executor is registered (replay is
genuinely impossible) but fails when an executor exists yet no replay was performed; and a
determinism criterion is forced to score zero, and therefore to fail, when a run claims
determinism but was never replayed. The technical effect is to convert an unverifiable
assertion of reproducibility into a measured, auditable number and to prevent an unproven
determinism claim from passing the gate, while not penalizing an agent for which replay is
genuinely impossible.

### Brief Description of the Several Views of the Drawing
- FIG. 1 — Record → replay → evaluate pipeline with the executor registry.
- FIG. 2 — Run-manifest fields and the canonicalization/SHA-256 hashing of inputs and output.
- FIG. 3 — Criteria suite and the hard required-criterion gate (pass/fail/not-applicable).
- FIG. 4 — Asymmetric semantics: tri-state replay-evidence outcome and the
  claimed-but-unreplayed → determinism-forced-to-0 path.

### Detailed Description of the Invention

*Canonicalization & hashing.* Inputs and outputs are serialized to a stable,
order-independent string (sorted-key JSON with fixed separators, with a string-coerced
fallback) and hashed with SHA-256, yielding a stable `input_hash` and `content_hash`.

*Code binding.* A best-effort commit identifier (from environment or `git rev-parse`) binds
each run to versioned code so that replay is against a known code state.

*Run manifest.* A record carrying agent name, inputs, task type, provider, model, temperature,
seed, parameters, self-reported confidence, latency budget, and a deterministic-claim flag,
and computing its own `input_hash`.

*Executor registry.* `register_executor(agent_name, fn)` maps an agent to a callable
`(inputs, manifest) → output`; replay re-runs the agent with the recorded inputs. A
deterministic, seeded reference executor is included so the harness can verify its own
measurement integrity offline.

*Determinism score.* `similarity(a, b)` is a normalized sequence-matching ratio in [0, 1]
(1.0 = byte-identical), tolerating functionally equivalent but non-identical outputs while
remaining continuous and comparable.

*Criteria & gate.* Each criterion has an identifier, a description, a predicate returning an
optional boolean (none = not-applicable), a required flag, and a severity. A representative
suite checks: non-empty captured output; binding to content and input hashes; binding to a
commit identifier; an explicitly pinned model (not "auto"/"default"); sampling temperature
within a bound; latency within budget; replay-evidence present; determinism at or above a
minimum; and confidence at or above a minimum. The gate passes only if no required criterion
fails; not-applicable criteria never fail the gate. Thresholds are centralized and
environment-overridable.

*Asymmetric ("honest") criteria.* The replay-evidence criterion returns not-applicable when
no executor is registered, but fails when an executor exists and no replay was performed. The
determinism criterion is forced to a score of zero when the run claims determinism but was not
replayed, so the claim cannot pass unverified.

*Fleet metrics.* Aggregate metrics across recorded runs (e.g., average determinism score,
evaluation pass rate) expose the determinism gap across an agent fleet.

*Worked self-test.* Replaying a recorded run of the deterministic reference executor yields
byte-identical outputs, so similarity = 1.0, the replay-evidence criterion passes, determinism
meets the minimum, and the gate is green with no external AI calls — demonstrating that the
apparatus neither manufactures nor suppresses reproducibility.

*Honest scope limits.* A high determinism score is evidence of reproducibility, not a proof of
correctness; passing the gate is not a claim that the answer is true. The manifest chain is
tamper-evident, not tamper-proof. Thresholds are configurable parameters of the embodiment,
and the textual-diff similarity only approximates semantic equivalence.

### Claims

1. A computer-implemented method for assuring a nondeterministic agent run, comprising:
   recording a manifest that binds an order-independent hash of inputs to the run, a model,
   provider, sampling temperature and seed, a code-commit identifier, and a content hash of an
   output of the run; replaying the run through an executor registered for the agent using the
   recorded inputs and computing a determinism score as a normalized similarity between the
   output and a replayed output; evaluating the run against a suite of named criteria each
   returning pass, fail, or not-applicable; and applying a gate that fails the run if any
   required criterion fails; wherein a replay-evidence criterion returns not-applicable when no
   executor is registered for the agent and fails when an executor is registered but no replay
   was performed.
2. The method of claim 1, wherein a determinism criterion is forced to a failing score when
   the manifest indicates a determinism claim and no replay was performed.
3. The method of claim 1, wherein the order-independent hash and the content hash are computed
   by serializing to a sorted-key representation with fixed separators and applying SHA-256.
4. The method of claim 1, wherein the code-commit identifier binds the run to versioned code so
   that replaying re-executes against a known code state.
5. The method of claim 1, wherein the suite further comprises criteria requiring a non-empty
   output, an explicitly pinned model, a sampling temperature within a bound, a latency within a
   budget, and a confidence at or above a minimum.
6. The method of claim 1, wherein not-applicable criteria never cause the gate to fail.
7. The method of claim 1, wherein thresholds for the criteria are centralized and overridable
   per evaluating program.
8. The method of claim 1, further comprising registering a deterministic reference executor and
   replaying a recorded run thereof to verify that the method yields a determinism score
   indicating byte-identical reproduction without an external model call.
9. The method of claim 1, further comprising aggregating determinism scores and gate outcomes
   across a plurality of recorded runs to produce fleet-level reproducibility metrics.
10. The method of claim 1, wherein the determinism score is computed using one of a textual
    sequence-matching ratio and an embedding-based semantic similarity.
11. A system comprising one or more processors and memory storing instructions that, when
    executed, cause the system to perform the method of claim 1, the system comprising an
    executor registry, a manifest recorder, a replay module, and a criteria-gate evaluator.
12. The method of claim 1, wherein replaying comprises a plurality of replays producing a
    statistical distribution of determinism scores.

### Abstract of the Disclosure
A harness converts a nondeterministic agent run into an auditable artifact. It records a
manifest binding an order-independent input hash, model/provider/temperature/seed, a
commit identifier, and an output content hash; replays the run through a registered executor to
measure a continuous determinism score; and evaluates the run against named pass/fail/
not-applicable criteria under a hard gate that fails if any required criterion fails. A
replay-evidence criterion is not-applicable when no executor is registered but fails when an
executor exists yet no replay occurred, and a claimed-but-unreplayed determinism claim is
forced to a failing score. A deterministic reference executor verifies the harness's own
measurement integrity. The effect is to replace asserted determinism with measured, auditable
evidence and to prevent unverified claims from passing the gate.

---

## PART B — DRAWINGS (you must draft these; black-and-white line art)
FIG. 1 record→replay→evaluate pipeline; FIG. 2 manifest fields + canonical SHA-256 hashing;
FIG. 3 criteria suite + hard gate; FIG. 4 asymmetric replay-evidence/forced-zero semantics.
Total sheets: 4. Suggested publication figure: FIG. 1.

---

## PART C — APPLICATION DATA SHEET (PTO/AIA/14) DATA
- Title: *(= PART A title)*
- Inventor: James Michael Collins, residence/mailing TODO
- Applicant: inventor (or Guardian Posse, LLC if assignment executed — see filing-kit)
- Attorney docket no.: `GP-NP-15`
- Domestic benefit: none unless a provisional is filed first (then 63/XXX,XXX, date)
- Drawing sheets: 4 · Suggested figure for publication: FIG. 1

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD  *(prosecution support — DO NOT file in the spec)*
- **§101 eligibility:** moderate. The claims recite a specific technical mechanism (replay
  through a registered executor, content/commit binding, asymmetric criteria with a forced-zero
  rule) producing a concrete, auditable improvement in agent assurance — a practical
  application, not the abstract idea of "evaluating outputs." Tie the claims to the measured
  replay and the asymmetric gate to stay clear of mental-process characterization.
- **§103 Graham analysis:** (1) scope/content — experiment-tracking/lineage systems (MLflow,
  W&B), LLM eval/"LLM-as-judge" harnesses, reproducible-build/attestation (SLSA, in-toto), AI
  model-risk tooling; (2) differences — measuring determinism by replay rather than asserting
  it; tri-state replay-evidence semantics; forcing a claimed-but-unreplayed run to score 0;
  self-validating reference executor; (3) ordinary skill — an ML platform/assurance engineer;
  (4) secondary considerations — none established to date.
- **Why non-obvious (KSR-proof):** prior tools treat "deterministic" as an asserted attribute
  and "no replay" as neutral; the non-predictable combination encodes "replay possible but not
  done" as a failure while "replay impossible" is not-applicable, and forces an unreplayed
  determinism claim to fail — so the gate is passable only by demonstrated evidence, not by
  assertion.

---

## PART E — IDS REFERENCES (file as PTO/SB/08; expand with your own search)
- ML experiment-tracking / lineage / model-card systems (MLflow, Weights & Biases) — NPL.
- LLM evaluation harness and "LLM-as-judge" literature.
- Reproducible-build and software-attestation work (SLSA, in-toto).
- AI governance / model-risk-management frameworks (e.g., NIST AI RMF) as NPL.
- Applicant's own public disclosures of the harness (mark § 102(b) date; copy attached).
