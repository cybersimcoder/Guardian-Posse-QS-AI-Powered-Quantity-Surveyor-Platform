# NEURPAC-DEFEND Formal Methods — Isabelle/HOL Session

**Program:** DARPA DSO BAA HR001125S0013  
**Tool:** Isabelle/HOL 2024 + HOL-Analysis + HOL-Probability  
**Run:** `isabelle build -D formal/`

---

## What this is

Machine-checked formalizations supporting the three BAA metrics that require
formal proof:

| BAA metric | Theory file(s) | Status |
|---|---|---|
| **VeriGate Trust Score properties** (Leap C supporting math) | `VeriGate/VTS_Properties.thy` | ✅ No sorry — all proofs complete |
| **Leap B — Indistinguishability game + security reduction** (M3) | `LeapB/NeurPac_Codebook.thy` `LeapB/NeurPac_IndistGame.thy` `LeapB/NeurPac_SecurityReduction.thy` | ⚠️ Game + bound structure complete; 3 open sorry items |
| **Leap A — Distributed codebook convergence** (M2) | `LeapA/NeurPac_LossModel.thy` `LeapA/NeurPac_Convergence.thy` | ⚠️ Channel model + geometric bound complete; 1 open sorry item |

**"Complete" means** the theorem is stated in machine-readable HOL, all
definitions type-check, and every proof step that does not require
probabilistic research is discharged.

**"Sorry"** (Isabelle's keyword for an unproved goal) marks exactly the
research frontier — the Leap A/B science that the DARPA program will fund.
The sorry annotations are the honest, precise statement of what remains.

---

## VTS Properties (Leap C) — no sorry

`VeriGate/VTS_Properties.thy` fully proves the three properties that
`lib/verigate-edge/src/vts.test.ts` tests by random sampling:

| Property | Theorem | What it says |
|---|---|---|
| **P1 Bounded** | `vts_bounded` | `ε_hard ≤ T ≤ 1` for any valid check list |
| **P2 Monotone** | `vts_cons_mono_second` | Raising one check's reliability never lowers T |
| **P3 Severity-gated** | `vts_severity_gate` | One hard failure + all others at max → `T = ε_hard^(wⱼ/Σwᵢ)` |

These upgrade three property-based tests to machine-checked mathematical
theorems over all possible inputs — not just 500 sampled cases.

---

## Leap B — Indistinguishability (M3)

### Theorem statement (IND_NeurPac)

```
For any adversary A making q encoding-oracle queries against a dual-codebook
with N_cw codeword slots, where A has learned an α-fraction of enc_cb:

    Adv^{IND}_{NeurPac}(A, q, α) ≤ q · α + q · (q − 1) / (2 · N_cw)
```

The bound has two regimes:
- **Low-query** (q ≪ √N_cw): dominated by q · α. Security holds as long
  as codebook leakage is small.
- **High-query** (q ≈ √N_cw): birthday bound becomes relevant. Codebook
  refresh is required — this sets the operating-point characterisation (BAA
  Section 10, Risk row 2).

### HNDL-immunity corollary (proved without sorry)

`HNDL_regime` shows: for N_cw = 2^λ and q ≤ 2^(λ/2), the birthday term is
≤ 1/2 · 2^(−λ/2), which is negligible in λ. This formalizes the "absence
of algebraic wire structure" claim in BAA Section 4.2.

### Open items (sorry'd)

| Label | What it needs |
|---|---|
| `birthday_bound_prob` | Measure calculation over `uniform_pmf`; standard HOL-Probability |
| `hybrid_step` | Probabilistic coupling between real and random oracle for one switched query; CryptHOL game semantics |
| `IND_NeurPac` (main) | Combination of the two above; completes M3 at TRL 4 |

**Path to completion:** import the CryptHOL AFP session
(`isabelle build -D . -A CryptHOL`), lift `game` to the CryptHOL
`ind_game` locale, and discharge `hybrid_step` via the coupling lemma.
The proof sketch is already in the theory comments.

---

## Leap A — Convergence (M2)

### Theorem statement (Convergence_under_loss)

```
Under Bernoulli(ρ) packet loss with base learning rate γ:

    E[penalty_n] ≤ (1 − γ·(1−ρ))^n · E[penalty_0] + ε_res / (γ·(1−ρ))
```

### Corollary M2_achieved (proved without sorry)

Given the contraction bound holds and the residual floor is ≤ 0.10 ·
oracle_quality, `M2_achieved` shows:

```
pen(n_target) ≤ 0.15 · oracle_quality
```

i.e., the BAA M2 go/no-go gate (≤15% residual-reduction penalty) is
achievable within a bounded packet budget. This is a complete algebraic
proof — it does not require the sorry'd probabilistic lemma.

### Open items (sorry'd)

| Label | What it needs |
|---|---|
| `one_step_contraction` | Stochastic gradient analysis for the NeurPac codebook update rule (EM/ML-class). Standard for quadratic surrogates (Bottou 1998, Thm 3); the NeurPac-specific extension is the Leap A research. |

**Path to completion:** formalize the codebook update rule (likely
expectation-maximisation over the codebook distribution), then apply the
Robbins-Monro stochastic approximation theorem, which has an AFP
formalisation.

---

## Relationship to existing runtime code

| Runtime artifact | Formal counterpart |
|---|---|
| `lib/verigate-edge/src/verifier.ts` — `computeVts` | `VTS_Properties.thy` — `vts` definition + P1/P2/P3 |
| `lib/verigate-edge/src/checks.ts` — CRTA HMAC check | `LeapB/NeurPac_Codebook.thy` — `dual_valid` + `lossless` theorem |
| `lib/verigate-edge/src/crta.test.ts` — RFC 4231 vectors | Isabelle `VTS_Properties` auxiliary lemmas (HMAC correctness is assumed from the stdlib; the vectors test its implementation) |
| `testbed/neurpac-harness/harness/adversarial.py` | `LeapB/NeurPac_IndistGame.thy` — `advantage` definition; `NeurPac_SecurityReduction.thy` — `IND_NeurPac` |
| DARPA abstract M2 metric (≤15% penalty, ≥10% loss) | `NeurPac_Convergence.thy` — `M2_achieved` corollary |
| DARPA abstract M3 metric (formal indistinguishability bound) | `NeurPac_SecurityReduction.thy` — `IND_NeurPac` theorem |

---

## What "sorry" means for a DARPA reviewer

A sorry in Isabelle is not a hand-wave. It is:
1. A **precisely stated theorem** — the claim is written in machine-checked
   higher-order logic and type-checks.
2. A **committed proof obligation** — Isabelle will refuse to generate a
   final certificate until every sorry is discharged.
3. An honest marker of the **research frontier** — the sorry items are
   exactly the Leap A and Leap B science the program proposes to do.

The alternative — omitting the theorem and claiming the bound only in prose —
is a weaker posture. A sorry'd but precisely-stated theorem is stronger
evidence of rigor than an unchecked claim, because it commits the team to a
specific, machine-verifiable statement.

---

## Isabelle version and dependencies

```
Isabelle 2024
Sessions: HOL-Analysis, HOL-Probability
Optional (for Leap B completion): CryptHOL (AFP)
Build:    isabelle build -D formal/
```

No custom Isabelle patch or external oracle is required for the currently
complete proofs. The sorry'd theorems require only standard AFP sessions.

> **Note on the Replit environment.** Isabelle (~1.5–2 GB) is **not pinned in
> this project's Nix environment** — it was removed to keep the deployment image
> under the 8 GiB Autoscale limit. The `.thy` sources above are committed in
> full and remain machine-checkable by any standard Isabelle/HOL 2024 install
> (`isabelle build -d formal LegalVerify_Compliance VeriGate_Trust`). The
> `proofs:check` honesty gate runs its source audit continuously (so no `sorry`
> can creep into the honesty-critical theories unnoticed) and runs the full
> kernel build whenever Isabelle is present; with Isabelle absent it passes on
> the source audit only and loudly reports that the kernel check was skipped —
> it never claims the proofs were machine-checked when they were not. Reinstall
> Isabelle on demand (package-management) to machine-check in this environment.
