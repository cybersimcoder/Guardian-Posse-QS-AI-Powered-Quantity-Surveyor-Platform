# Invention Disclosure #15 — Record-Replay-Evaluate Assurance Harness for Nondeterministic AI Agents, with an "Honest Reproducibility" Gate

> Source-of-truth disclosure. The filing packet in
> `applications/15-agent-reproducibility-assurance-harness.md` is derived from this. Honesty
> rules per `applications/_TEMPLATE.md`: claim only the specific applied combination, never the
> classical primitives (hashing, diff similarity, criteria suites); preserve every disclaimer
> (a measured score is evidence not proof; tamper-evident not tamper-proof; thresholds
> configurable); never fabricate eval data, dates, or numbers.
>
> **Deliberate exclusion.** The "Sovereign 144" proprietary numeric constants and equations are
> trade secrets, are NOT part of this invention, and must never be transcribed here or filed.

## Inventor / assignee
- Inventor: James Michael Collins
- Assignee: Guardian Posse, LLC (Guardian Posse Cybersecurity)
- Conception: TODO (confirm before handing to counsel — do not invent)
- Status: pre-filing draft; provisional to be filed (see `../STATUS.md`)

## Field
Governance, auditability, and assurance of nondeterministic AI / LLM-based agent systems;
specifically, quantifying reproducibility of agent runs and gating them against explicit,
named pass/fail criteria for high-assurance / regulated use.

## The problem
AI agents are nondeterministic: the same input can yield different outputs across runs.
High-assurance and regulated programs require that automated decisions be measurable,
bounded, replayable, auditable, and tied to explicit criteria. Today, "this agent is
deterministic" is typically an asserted flag, not a measured fact, and there is no standard
way to (a) prove reproducibility by re-running, (b) distinguish "we cannot replay this" from
"we could have replayed but didn't," or (c) prevent an unverified determinism claim from
silently passing a gate.

## The construction (record → replay → evaluate)
A computer-implemented method that converts a nondeterministic agent run into an auditable
artifact through a record → replay → evaluate loop:

1. **Record.** Capture an immutable run manifest binding: a canonical, order-independent hash
   of the inputs; the model, provider, sampling temperature, and seed; the code-commit SHA;
   and a content hash of the produced output. This creates a tamper-evident link between
   inputs, code version, and output.
2. **Replay.** Re-execute the run through a registered executor for that agent using the
   recorded inputs, and compute a continuous determinism score in [0, 1] as the normalized
   similarity between the original and replayed outputs (1.0 = byte-identical). This
   **measures** reproducibility rather than asserting it.
3. **Evaluate.** Score the run against a suite of explicit, named criteria, each returning
   pass / fail / not-applicable, and apply a hard gate: if any required criterion fails, the
   run fails the gate.

### The two "honest" asymmetric criteria (the distinctive elements)
- **Replay-evidence gate.** Returns **not-applicable** when no executor is registered (replay
  genuinely impossible — do not penalize an un-adapted agent), but **fails** when an executor
  exists yet no replay was performed (reproducibility was possible and was not demonstrated —
  a real gap that must not pass silently).
- **Claimed-but-unproven determinism.** If a run claims determinism but was never replayed,
  the determinism score is **forced to 0** so the determinism criterion evaluates and fails,
  rather than getting a free pass on an unverified claim.

### Detailed mechanism (as embodied)
- **Canonicalization & hashing.** Inputs/outputs are serialized to a stable,
  order-independent string (sorted-key JSON with fixed separators, string-coerced fallback)
  and SHA-256 hashed, yielding a stable `input_hash` and `content_hash`.
- **Code binding.** A best-effort commit SHA (from environment or `git rev-parse`) binds each
  run to versioned code, so replay is against a known code state.
- **Run manifest.** A record carrying agent name, inputs, task type, provider, model,
  temperature, seed, params, self-reported confidence, latency budget, and a
  deterministic-claim flag; it computes its own `input_hash`.
- **Executor registry.** `register_executor(agent_name, fn)` maps an agent to a callable
  `(inputs, manifest) → output`. Replay uses it to re-run with recorded inputs. A
  deterministic, seeded **reference executor** is included so the harness can prove its own
  measurement integrity offline (a self-test yielding determinism 1.0 and a green gate with
  no external AI calls).
- **Determinism score.** `similarity(a, b)` = normalized `difflib.SequenceMatcher` ratio in
  [0, 1], tolerating functionally-equivalent but non-identical outputs while still producing
  a continuous, comparable metric.
- **Criteria & gate.** Each `Criterion` has an id, description, a predicate returning
  `Optional[bool]` (None = not-applicable), a required flag, and a severity. A representative
  suite checks: non-empty captured output; binding to content+input hash (auditable); binding
  to a commit SHA; model explicitly pinned (not "auto"/"default"); sampling temperature ≤ a
  bound; latency within budget; replay-evidence-present; determinism ≥ a minimum; and
  confidence ≥ a minimum. The gate passes only if no required criterion fails; not-applicable
  criteria never fail the gate. Thresholds are centralized and environment-overridable so the
  "bar" is auditable and tunable per program.
- **Fleet metrics.** Summary metrics aggregate across all recorded runs (e.g., average
  determinism score, evaluation pass rate) to expose the "determinism gap" across an agent
  fleet.

## What we believe is novel / inventive (claim seeds)
- A **measured, continuous determinism score** obtained by replaying a recorded run through a
  registered executor, replacing an asserted determinism flag with evidence.
- The **tri-state replay-evidence gate** with asymmetric semantics: not-applicable when
  replay is impossible, fail when replay is possible but absent — encoding "replayable where
  possible" as an enforceable rule.
- **Forcing a claimed-but-unreplayed run to score 0** on determinism, so unverified
  determinism claims cannot pass the gate.
- A **tamper-evident chain of custody** for agent decisions: each run bound to content hash +
  input hash + commit SHA, enabling replay against versioned code.
- A **self-validating harness**: a deterministic reference executor that proves the
  measurement apparatus itself yields 1.0 on a truly deterministic agent.
- The composite record→replay→evaluate method with an explicit, named, thresholded criteria
  suite and a hard required-criterion gate.

## Advantages
- Turns "trust me, it's deterministic" into a measured, auditable number.
- Distinguishes **cannot replay** from **did not replay** — preventing silent passes.
- Domain-agnostic: applies to any nondeterministic agent, not just security.
- Auditable and tunable: criteria and thresholds are explicit and per-program.

## Worked self-test (measurement integrity)
Register the deterministic reference executor and replay a recorded run of it: the original
and replayed outputs are byte-identical, so `similarity = 1.0`, the replay-evidence criterion
returns pass (executor present AND replay performed), determinism ≥ minimum holds, and the
gate is green — with no external AI calls. This demonstrates that the apparatus itself does
not manufacture or suppress reproducibility.

## Why non-obvious (for PART D, not the spec)
Experiment trackers and eval harnesses record runs and score outputs, but they treat
"deterministic" as an asserted attribute and treat "no replay" as neutral. The
non-predictable combination is the **asymmetric honesty semantics**: encoding "replay was
possible but not done" as a *failure* while "replay impossible" is *not-applicable*, and
*forcing* an unreplayed determinism claim to a failing score — so that the gate cannot be
passed by assertion, only by demonstrated evidence.

## Honest scope limits
- A high determinism score is **evidence** of reproducibility, NOT a proof of correctness;
  "passed the gate" ≠ "the answer is true."
- The manifest chain is tamper-evident / auditable, not tamper-proof.
- Thresholds (temperature bound, determinism minimum, confidence minimum, latency budget) are
  configurable parameters of the embodiment.
- The similarity metric is a textual diff ratio; semantic equivalence is approximated, not
  guaranteed.
- No classical primitive (SHA-256, `difflib` ratio, a criteria/checklist suite, commit-SHA
  binding) is claimed standing alone.

## Alternative embodiments (for claim breadth)
- Semantic / embedding-based similarity instead of textual diff for the score.
- Multiple replays producing a statistical distribution (variance, percentiles) rather than a
  single score.
- Criteria bundled into named policy suites selected per regulatory program.
- Application to multi-step agent traces / tool-call sequences, scoring each step.
- Cross-model replay (replay on a pinned model to detect model-version drift).
- Signing the manifest/verdict for third-party attestation.

## Prior-art seed (expand for IDS)
- ML experiment-tracking / model-card / lineage systems (MLflow, Weights & Biases, model
  provenance).
- LLM evaluation harnesses and "LLM-as-judge" frameworks.
- Reproducible-build and software-attestation work (SLSA, in-toto).
- AI governance / model-risk-management tooling.
- Applicant's own public disclosures of the harness (note the § 102(b) date).
