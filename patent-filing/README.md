# Patent Filing — Guardian Posse, LLC

**Status: internal working file. NOT public-facing. NOT legal advice.**

This directory holds the raw material an attorney needs to evaluate and file
patent applications on the inventions developed in this repository. It is an
**inventor's record**, assembled by engineering to hand to counsel — it is not a
substitute for a patent attorney's prior-art search, claim drafting, or filing.

---

## How to use this folder

1. Read `STATUS.md` — the single source of truth for what stage each invention is at.
2. Each file in `inventions/` is one candidate invention: the problem, the exact math
   (with source file references), example embodiments, candidate claims, and an honest
   novelty/prior-art assessment.
3. Fill in every `TODO:` (inventor legal names, conception dates, public disclosure log)
   before handing to counsel. Do **not** invent these.
4. Take the whole folder to the patent attorney. They decide novelty and non-obviousness,
   draft legal claims, and file.

---

## Legal notices before anything is published

### "Patent Pending" is a legal status, not a marketing word
Under 35 U.S.C. § 292 (false marking), the phrase **"Patent Pending" may only be
used after a patent application has actually been filed**. Using it before filing
carries penalties. Public sites display **"Patent application in preparation"** until
filing. Flip the status in `STATUS.md` and the per-site `patent.ts` config the moment
the attorney files and provides an application number.

### Public disclosure starts the clock
Publicly describing, demoing, selling, or offering the invention:
- Starts a **12-month grace period** in the U.S.
- Can **immediately forfeit rights** in most other countries (absolute novelty)

Log every public disclosure in each invention file's "Public disclosure log".
**Talk to counsel before broadening what the public pages reveal about the methods.**

---

## The unified mathematical framework

All six inventions below share a single mathematical spine. Understanding that spine
is the fastest path to understanding the novelty claims.

### Core formula

    T = exp( Σ wᵢ · ln rᵢ / Σ wᵢ )   ∈ [ε_hard, 1]

`T` is the VeriGate Trust Score (VTS), a weighted geometric mean in the log domain.
`wᵢ > 0` is the weight of check `i`. `rᵢ ∈ [ε_hard, 1]` is its reliability:

| Check result | Reliability rᵢ |
|---|---|
| Failed HARD | ε_hard (e.g. 0.0001) |
| Failed SOFT | ε_soft (e.g. 0.5) |
| Passed, margin m | ρ_floor + (1 − ρ_floor) · m |
| Passed, binary (no margin) | 1 |

### Four machine-proved properties (Isabelle/HOL, no `sorry`)

| Property | Theorem ID | Statement |
|---|---|---|
| P1 Bounded | `vts_bounded` | ε_hard ≤ T ≤ 1 always |
| P2 Monotone | `vts_cons_mono_second` | Raising any rᵢ never lowers T |
| P3 Severity-gated | `vts_severity_gate` | One hard failure forces T ≤ ε_hard^(wⱼ/Σw) |
| P4 Lift factor | `vts_lift_factor` | Repair ratio T_new/T_old = ε_hard^(−wⱼ/Σw) |

### The duality theorem (core novel result, no `sorry`)

When an adversary can fail exactly one check (all others at r=1):

| Who | Optimal choice | Mathematical backing |
|---|---|---|
| Adversary (minimises T) | Fail argmax wⱼ | `vts_adversarial_optimal` |
| Verifier (maximises lift) | Fix argmax wⱼ | `vts_dual_symmetry` |

**The adversary's best attack target and the verifier's most valuable fix are the same check.** The weight assignment is simultaneously a formal threat model and a repair priority specification.

### System architecture

```
Incoming decoded payload
        │
        ▼
┌──────────────────────────────────────────────────────┐
│  EDGE GATE  (deterministic fast path, ≤1 ms)         │
│                                                      │
│  7 checks in canonical order:                        │
│    1. codebook.id/version   (hard)   w=2.5           │
│    2. schema.id/required    (hard)   w=2.5           │
│    3. range.bounds          (hard*)  w=2.5           │
│    4. drift.size            (soft)   w=0.8           │
│    5. corruption.checksum   (hard)   w=2.5           │
│    6. consistency.rule      (hard*)  w=1.5           │
│    7. codeword.roundtrip /  (hard)   w=2.5           │
│       codeword.chain                                 │
│                                                      │
│  VTS combiner: T = exp(Σwᵢ·ln rᵢ / Σwᵢ)            │
│                                                      │
│  OPM (Outvoting-Prevention Monitor):                 │
│    P3 assertion for each hard-failed check j:        │
│    confidence ≤ round(100·ε_hard^(wⱼ/Σw)) + 1       │
│    Violation → security event                        │
│                                                      │
│  Sensitivity analysis (duality theorem):             │
│    For each failing check j:                         │
│    liftFactor = ε^(-wⱼ/Σw)                          │
│    recoveredConf ≈ confidence × liftFactor           │
│                                                      │
│  AttestationReceipt (SHA-256 attested):              │
│    · verdict, confidence                             │
│    · checksRun                                       │
│    · provedProperties  (3 always-true theorem IDs)  │
│    · formalAssertions  (OPM results, P3 checked)     │
│    · checkSensitivity  (lift table, P4 backed)       │
│    · inputHash, digest                               │
└──────────────────────────────────────────────────────┘
        │
        ▼ (rejected / flagged / sampled)
┌──────────────────────────────────────────────────────┐
│  CORE DEEP-CHECK  (multi-agent consensus, deferred)  │
│    agent verdicts → reconciled verdict               │
│    replay stability check                            │
└──────────────────────────────────────────────────────┘
```

---

## Candidate inventions

| # | Short name | Eng. strength | Key theorem IDs |
|---|---|---|---|
| 01 | CRTA + Chain Binding | **Strongest** | — (cryptographic, not algebraic) |
| 02 | VeriGate edge attestation + VTS system | Moderate | P1, P2, P3 |
| 03 | Talent Scout BEM calibrated matching | Weakest | — |
| 04 | Verified Legal AI replay-identity + verdict | Moderate | — |
| 05 | OPM — runtime formal property assertion | **Strong** | P3 (`vts_severity_gate`) |
| 06 | Adversarial-Verifier Duality + Sensitivity | **Strong** | P4 (`vts_lift_factor`, `vts_dual_symmetry`) |

The strength column is an **engineering** read. Only the attorney's prior-art search
determines patentability.

---

## Invention 01: CRTA — Codeword Round-Trip Attestation

**Core novelty:** A keyed HMAC over (codebook_id, codebook_version, codeword_bits,
sequence_number) stamped by the encoder **at the decode boundary** and verified by an
independent verifier. Unlike payload-layer integrity (self-checksum over decoded data),
CRTA authenticates the **codeword-to-codebook binding** — it detects a substituted or
drifted codebook even when the resulting decoded payload is structurally valid.

**Chain Binding extension:** Optional `prevTag` field extends the HMAC input to include
the previous block's tag:

    tag_N = HMAC(key, {codebookId, version, bits_N, seq_N, prevTag: tag_{N-1}})

This closes the replay gap without stateful verifier storage. The encoder writes the
chain; the shared key authenticates it. An attacker without the key cannot forge a
valid chain link.

**Unique attack class closed:** A payload that passes all 6 semantic checks (range,
schema, drift, consistency, corruption, codebook version) but was decoded from the
WRONG codebook — a "structurally valid wrong codebook" injection. No other check
in the pipeline catches this. CRTA is the only check that authenticates the
encoder-side codebook identity under a shared secret.

**Source files:** `lib/verigate-contract/src/crta.ts`, `lib/verigate-edge/src/checks.ts`
(function `checkCodewordRoundtrip`)

---

## Invention 02: VeriGate Edge Attestation + VTS System

**Core novelty:** The two-tier architecture (deterministic fast path + deferred
multi-agent consensus) with cryptographically attested receipts that carry the
full check record. The receipt is content-addressable (SHA-256 over all fields
including the new formal properties), enabling stateless replay verification.

**What is NOT claimed:** The weighted geometric mean formula itself (classical,
documented in code as "we do NOT claim to have invented it"). The claim is the
specific combination: bespoke per-domain check definitions + margin/reliability
mappings + CRTA check + two-tier architecture + SHA-256 attested receipt with
formal property fields.

**Source files:** `lib/verigate-edge/src/verifier.ts`, `lib/verigate-contract/src/schemas.ts`

---

## Invention 03: Talent Scout — BEM-Rubric Calibrated Matching

**Core novelty:** The application of a four-field BEM (Background, Experience,
Motivators, Skills) rubric to structured résumé matching, with calibrated weights
per discipline. This is the weakest candidate — components are prior art; novelty
is in the specific combination and domain mapping.

**What is NOT claimed:** Any AI or LLM inference (explicitly disavowed in code).
The scorer is a keyword-weighted deterministic function.

---

## Invention 04: Verified Legal AI — Replay-Identity + Verdict Contract

**Core novelty:** A verification protocol where each legal analysis run produces a
content-addressable receipt (SHA-256 over input + model config + effective parameters),
enabling stateless replay: re-running the same inputs produces the same receipt hash,
which confirms the run is reproducible without retaining the full model state.

**Unique property:** The "replay-identity" hash is pinned to the STORED effective
configuration at run time, not the module defaults — preventing a class of drift
where configuration changes silently alter old receipts.

**Source files:** `artifacts/api-server/src/services/legalVerifyContract.ts`,
`lib/db/src/schema.ts` (legal_verify_runs table)

---

## Invention 05: OPM — Outvoting-Prevention Monitor

**Core novelty:** A runtime module that asserts the machine-proved P3 severity-gating
theorem at every VTS computation:

    After computing confidence C, for each hard-failed check j with weight wⱼ:
    ASSERT  C ≤ round(100 · ε_hard^(wⱼ/Σw)) + 1

The `+1` is a principled IEEE-754 rounding tolerance. A violation means the runtime
has diverged from its Isabelle specification — a **security event**, not a logic error.
The assertion result is part of the SHA-256 attested receipt.

**What makes it novel:** Not the assertion itself (runtime assertions are not novel),
but the specific combination: a **machine-proved** theorem asserted at each runtime
computation, with the assertion result included in a **cryptographically attested**
per-computation receipt, classified as a **security event category** separate from
business-logic failures.

**Isabelle theorem:** `VTS_Properties.vts_severity_gate` (sorry-free).

**Source files:** `lib/verigate-edge/src/opm.ts`, `formal/VeriGate/VTS_Properties.thy`

---

## Invention 06: Adversarial-Verifier Duality and VTS Sensitivity Analysis

**Core novelty:** A formally proved theorem establishing that, under a weighted geometric
mean evidence combiner, the adversary's optimal check to attack and the verifier's
highest-priority check to repair are **mathematically identical** — both equal argmax wⱼ.

**The three new machine-proved theorems (all sorry-free):**

**(a) Lift factor** (`vts_lift_factor`): repairing a hard-failed check multiplies T by:

    liftFactor = ε_hard^(−wⱼ/Σw) = exp(−wⱼ · ln ε_hard / Σw) > 1

**(b) Adversarial optimality** (`vts_adversarial_optimal`): failing the higher-weight
check gives strictly lower T than failing a lower-weight check (all others at r=1):

    w₁ < w₂  ⟹  ε_hard^(w₂/Σw) < ε_hard^(w₁/Σw)

**(c) Duality** (`vts_dual_symmetry`): the lift from repairing the higher-weight check
exceeds the lift from the lower-weight check:

    w₁ < w₂  ⟹  ε_hard^(−w₁/Σw) < ε_hard^(−w₂/Σw)

Together: the check that most damages VTS when failed = the check most worth fixing
when failed = argmax wⱼ.

**Runtime implementation:** `computeVtsSensitivity` in `opm.ts` produces a per-check
table in every receipt: gradient (for passing checks) or counterfactual lift factor
(for failing checks). The failing check with the highest liftFactor IS the adversary's
optimal target, formally.

**Source files:** `lib/verigate-edge/src/opm.ts`, `formal/VeriGate/VTS_Properties.thy` §6,
`lib/verigate-contract/src/schemas.ts` (`CheckSensitivity` type)

---

## Cross-cutting honesty note

Several of these modules contain source comments that deliberately disavow novelty:

- The VTS formula: *"classical — we do NOT claim to have invented it"*
- The Talent Scout scorer: *"no AI inside, straightforward keyword-weighted scoring"*
- CRTA bits: *"synthetic stand-ins in this prototype"*

These disavowals are preserved here on purpose. Do not let claim drafting drift into
claiming the classical building blocks themselves. The candidate novelty is in specific
combinations, bespoke domain mappings, and — for Inventions 05 and 06 — in the
specific application of machine-checked formal proofs to runtime evidence combination.
The attorney should pressure-test even those claims.

---

## Formal proof status (as of this writing)

| Theorem ID | File | Status | Backs |
|---|---|---|---|
| `vts_bounded` | `VTS_Properties.thy` | ✅ sorry-free | Receipt `provedProperties` |
| `vts_cons_mono_second` | `VTS_Properties.thy` | ✅ sorry-free | Receipt `provedProperties` |
| `vts_severity_gate` | `VTS_Properties.thy` | ✅ sorry-free | OPM `formalAssertions` (#05) |
| `vts_lift_factor` | `VTS_Properties.thy` | ✅ sorry-free | Sensitivity `checkSensitivity` (#06) |
| `vts_adversarial_optimal` | `VTS_Properties.thy` | ✅ sorry-free | Duality claim (#06) |
| `vts_dual_symmetry` | `VTS_Properties.thy` | ✅ sorry-free | Duality claim (#06) |
| `lossless` | `NeurPac_Codebook.thy` | ✅ sorry-free | Receipt `provedProperties` |
| `HNDL_regime` | `NeurPac_SecurityReduction.thy` | ✅ sorry-free | DARPA M3 |
| `M2_achieved` | `NeurPac_Convergence.thy` | ✅ sorry-free (conditional) | DARPA M2 |
| `IND_NeurPac` | `NeurPac_SecurityReduction.thy` | ⚠️ 2 sorry items | DARPA M3 (research frontier) |

---

## TODO before attorney handoff

- [ ] Fill inventor legal name(s) and conception date(s) in every disclosure.
- [ ] Complete the "Public disclosure log" in each disclosure (any live page, demo, talk,
      or sale that describes the method, with dates).
- [ ] Confirm assignee entity name and that inventor→assignee assignment exists.
- [ ] Decide provisional vs non-provisional strategy (provisional is cheaper, secures a
      date, buys 12 months — but only the later non-provisional's claims are examined).
- [ ] Attorney to run prior-art search, particularly for Inventions 05 and 06, against:
      runtime-assertion literature (Frama-C, SPARK, Design by Contract),
      proof-carrying code literature, and adversarial evidence-combination literature.
