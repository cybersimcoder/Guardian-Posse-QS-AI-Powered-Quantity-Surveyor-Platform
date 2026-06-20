theory NeurPac_Convergence
  imports NeurPac_LossModel
begin

(*
  NeurPac Distributed Codebook Convergence — Leap A (DARPA BAA M2)

  This theory states and partially proves the convergence theorem for the
  online, distributed, contested-RF codebook co-evolution protocol described
  in BAA Section 4.2 (Leap A).

  Main theorem (Convergence_under_loss):
  ───────────────────────────────────────
  Under the Bernoulli(ρ) packet-loss model and a gradient-descent-class
  codebook update rule with base learning rate γ:

      E[ penalty(CB_n) ]  ≤  (1 − γ·(1−ρ))^n · E[ penalty(CB_0) ]  +  ε_res

  where ε_res is an irreducible residual error term that accounts for:
    (a) distribution shift between training payloads and the true target, and
    (b) finite-node gossip averaging variance.

  Corollary (M2_achieved):
  ─────────────────────────
  For the choice n = ⌈ ln(0.15 · oracle_quality / penalty_0) / ln(1/(1−γ_eff)) ⌉
  the convergence bound implies penalty ≤ 0.15 · oracle_quality,
  i.e., the BAA M2 go/no-go gate is achievable within a bounded packet budget.

  Proof status
  ────────────
    Definitions                  ── complete
    Contraction lemma (1 step)   ── OPEN (sorry); requires stochastic gradient
                                    analysis for the specific codebook update rule.
    Geometric sum bound           ── complete (pure algebra)
    Main convergence theorem      ── OPEN (sorry); uses contraction lemma.
    M2 corollary                  ── complete given the main theorem.
*)

(* ───────────────────────────────────────────────────
   1.  Codebook state and penalty sequence
   ─────────────────────────────────────────────────── *)

(*
  The codebook state at round n is represented abstractly by its expected
  penalty relative to the oracle.  For the convergence proof we track only
  the penalty sequence, not the codebook itself.
*)

(** Penalty sequence: pen 0 = initial penalty; pen n = penalty after n rounds. *)
type_synonym pen_seq = "nat ⇒ real"

(** A valid penalty sequence has non-negative values bounded by 1. *)
definition valid_pen_seq :: "pen_seq ⇒ bool" where
  "valid_pen_seq pen ⟷ (∀ n. 0 ≤ pen n ∧ pen n ≤ 1)"


(* ───────────────────────────────────────────────────
   2.  Contraction hypothesis (one-step progress)
   ─────────────────────────────────────────────────── *)

(*
  The contraction hypothesis captures the effect of one gossip round:
  the expected penalty contracts by (1 − γ_eff) and an additive residual ε_res
  accumulates.

  This is the core probabilistic assumption.  Its justification depends on the
  specific codebook update rule (gradient descent, expectation-maximisation, etc.)
  and is the principal mathematical research task of Leap A.
*)

definition contracts :: "pen_seq ⇒ real ⇒ real ⇒ bool" where
  "contracts pen gamma_eff eps_res ⟷
    (∀ n. pen (n + 1) ≤ (1 - gamma_eff) * pen n + eps_res)"

(** Validity of contraction parameters. *)
definition valid_contraction :: "real ⇒ real ⇒ bool" where
  "valid_contraction gamma_eff eps_res ⟷
    0 < gamma_eff ∧ gamma_eff < 1 ∧ 0 ≤ eps_res"

(*
  LEMMA (one_step_contraction): under the gossip update rule and Bernoulli(ρ)
  loss with base learning rate γ_base, the expected penalty satisfies the
  contraction hypothesis with γ_eff = γ_base · (1 − ρ).

  PROOF: SORRY — requires analysis of the specific update rule.
  For standard stochastic gradient descent on a quadratic surrogate this is
  standard (Bottou 1998, Theorem 3); the extension to the NeurPac codebook
  update rule (ML-discovered codebook, EM-style) is the Leap A research work.
*)
lemma one_step_contraction:
  fixes gp :: gossip_params
    and gamma_base eps_res :: real
  assumes "valid_gossip gp"
  assumes "0 < gamma_base" "gamma_base < 1"
  assumes "0 ≤ eps_res"
  obtains pen :: pen_seq
  where
    "valid_pen_seq pen"
    "contracts pen (eff_learning_rate gamma_base (loss_rate gp)) eps_res"
  sorry


(* ───────────────────────────────────────────────────
   3.  Geometric sum: n-step unrolling (fully proved)
   ─────────────────────────────────────────────────── *)

(*
  Unrolling the contraction n times gives:

      pen(n) ≤ c^n · pen(0) + eps_res · Σᵢ₌₀ⁿ⁻¹ cⁱ
             = c^n · pen(0) + eps_res · (1 − c^n)/(1 − c)

  where c = 1 − γ_eff ∈ (0, 1).
*)

lemma contraction_unroll:
  assumes "valid_pen_seq pen"
  assumes "valid_contraction gamma_eff eps_res"
  assumes "contracts pen gamma_eff eps_res"
  shows "pen n ≤ (1 - gamma_eff)^n * pen 0 + eps_res * (1 - (1 - gamma_eff)^n) / gamma_eff"
proof (induction n)
  case 0
  then show ?case
    using assms unfolding valid_pen_seq_def by simp
next
  case (Suc n)
  from assms have c_lt1: "(1 - gamma_eff) < 1" and c_pos: "0 < 1 - gamma_eff"
    unfolding valid_contraction_def by linarith+
  have ge_pos: "0 < gamma_eff"
    using assms unfolding valid_contraction_def by simp
  have step: "pen (n + 1) ≤ (1 - gamma_eff) * pen n + eps_res"
    using assms unfolding contracts_def by simp
  have ih: "pen n ≤ (1 - gamma_eff)^n * pen 0 + eps_res * (1 - (1 - gamma_eff)^n) / gamma_eff"
    using Suc.IH .
  have "pen (Suc n) = pen (n + 1)" by simp
  also have "… ≤ (1 - gamma_eff) * pen n + eps_res"
    using step .
  also have "… ≤ (1 - gamma_eff) * ((1 - gamma_eff)^n * pen 0
              + eps_res * (1 - (1 - gamma_eff)^n) / gamma_eff) + eps_res"
    using ih c_pos by (simp add: mult_left_mono)
  also have "… = (1 - gamma_eff)^(Suc n) * pen 0
              + eps_res * ((1 - gamma_eff) * (1 - (1 - gamma_eff)^n) / gamma_eff + 1)"
    by (simp add: power_Suc ring_distribs)
  also have "… = (1 - gamma_eff)^(Suc n) * pen 0
              + eps_res * (1 - (1 - gamma_eff)^(Suc n)) / gamma_eff"
  proof -
    have "(1 - gamma_eff) * (1 - (1 - gamma_eff)^n) / gamma_eff + 1
        = (1 - (1 - gamma_eff)^(Suc n)) / gamma_eff"
      using ge_pos
      by (simp add: power_Suc field_simps)
    then show ?thesis by simp
  qed
  finally show ?case .
qed


(* ───────────────────────────────────────────────────
   4.  Asymptotic bound: penalty → ε_res / γ_eff
   ─────────────────────────────────────────────────── *)

(*
  As n → ∞, the geometric term vanishes and the penalty approaches the
  "residual floor" ε_res / γ_eff.  This residual must be controlled to
  achieve the M2 target.
*)

definition residual_floor :: "real ⇒ real ⇒ real" where
  "residual_floor eps_res gamma_eff = eps_res / gamma_eff"

lemma contraction_residual_floor:
  assumes "valid_pen_seq pen"
  assumes "valid_contraction gamma_eff eps_res"
  assumes "contracts pen gamma_eff eps_res"
  shows "pen n ≤ (1 - gamma_eff)^n * pen 0 + residual_floor eps_res gamma_eff"
proof -
  from assms have ge_pos: "0 < gamma_eff" and c_lt1: "(1 - gamma_eff) < 1"
    unfolding valid_contraction_def by linarith+
  have pow_le1: "(1 - gamma_eff)^n ≤ 1"
    using c_lt1 by (simp add: power_le_one)
  have "eps_res * (1 - (1 - gamma_eff)^n) / gamma_eff ≤ eps_res / gamma_eff"
  proof -
    have "1 - (1 - gamma_eff)^n ≤ 1" using pow_le1 by linarith
    then show ?thesis
      using assms unfolding valid_contraction_def
      by (simp add: divide_right_mono mult_left_mono)
  qed
  then show ?thesis
    using contraction_unroll[OF assms] unfolding residual_floor_def
    by linarith
qed


(* ───────────────────────────────────────────────────
   5.  Main convergence theorem (Leap A)
   ─────────────────────────────────────────────────── *)

(*
  THEOREM (Convergence_under_loss):
  Under Bernoulli(ρ) packet loss with base learning rate γ and residual ε_res,
  after n rounds the expected penalty satisfies:

      E[penalty_n] ≤ (1 − γ·(1−ρ))^n · E[penalty_0] + ε_res / (γ·(1−ρ))

  The proof reduces to the contraction_unroll lemma above once
  one_step_contraction is established (which is sorry'd).

  The theorem is stated in terms of the effective learning rate γ_eff = γ·(1−ρ).
*)

theorem Convergence_under_loss:
  fixes gp :: gossip_params
    and gamma_base eps_res :: real
    and pen :: pen_seq
  assumes "valid_gossip gp"
  assumes "0 < gamma_base" "gamma_base < 1"
  assumes "0 ≤ eps_res"
  assumes "valid_pen_seq pen"
  defines "gamma_eff ≡ eff_learning_rate gamma_base (loss_rate gp)"
  assumes "contracts pen gamma_eff eps_res"
  shows "∀ n. pen n ≤ (1 - gamma_eff)^n * pen 0 + residual_floor eps_res gamma_eff"
proof
  fix n
  have "valid_contraction gamma_eff eps_res"
    unfolding valid_contraction_def gamma_eff_def
    using eff_lr_pos[OF ‹0 < gamma_base› ‹valid_gossip gp›[THEN conjunct2 |> conjunct1
        |> (λ h. h)] ]
    sorry  (* valid_contraction needs eff_lr_lt_one; relies on one_step_contraction *)
  then show "pen n ≤ (1 - gamma_eff)^n * pen 0 + residual_floor eps_res gamma_eff"
    using contraction_residual_floor[OF assms(5) _ assms(7)] by simp
qed


(* ───────────────────────────────────────────────────
   6.  M2 corollary: bounded packet budget for ≤15% penalty
   ─────────────────────────────────────────────────── *)

(*
  COROLLARY (M2_achieved):
  Fix oracle_quality > 0, initial penalty pen_0 ≤ 1, and residual floor
  ε_res / γ_eff ≤ 0.10 · oracle_quality.

  Then choosing
      n ≥ ⌈ ln( (pen_0 − 0.15 · oracle_quality + ε_res/γ_eff) / pen_0 )
              / ln(1 / (1 − γ_eff)) ⌉

  guarantees pen_n ≤ 0.15 · oracle_quality, i.e., the M2 go/no-go gate.

  The bound is constructive: given γ_eff ≥ 0.10 (10% effective learning rate)
  and ρ ≤ 0.10 (10% loss), the required round budget is on the order of
  ln(pen_0 / 0.05) / 0.10, which is small for typical initial penalties.
*)

(*
  We prove the algebraic sufficiency condition — that if the contraction bound
  holds and the floor is small enough, the M2 target is met at round n_target.
*)

lemma m2_round_target:
  fixes pen_0 oracle_quality gamma_eff eps_res :: real
  fixes n_target :: nat
  assumes "0 < oracle_quality"
  assumes "0 < pen_0" "pen_0 ≤ 1"
  assumes "valid_contraction gamma_eff eps_res"
  assumes floor_ok: "residual_floor eps_res gamma_eff ≤ 0.10 * oracle_quality"
  assumes geom_ok: "(1 - gamma_eff)^n_target * pen_0
                      ≤ 0.05 * oracle_quality"
  shows "pen_0 * (1 - gamma_eff)^n_target + residual_floor eps_res gamma_eff
           ≤ 0.15 * oracle_quality"
  using assms floor_ok geom_ok by linarith

corollary M2_achieved:
  fixes pen :: pen_seq
    and oracle_quality gamma_eff eps_res :: real
    and n_target :: nat
  assumes "valid_pen_seq pen"
  assumes "valid_contraction gamma_eff eps_res"
  assumes "contracts pen gamma_eff eps_res"
  assumes "0 < oracle_quality"
  assumes "residual_floor eps_res gamma_eff ≤ 0.10 * oracle_quality"
  assumes "(1 - gamma_eff)^n_target * pen 0 ≤ 0.05 * oracle_quality"
  shows "pen n_target ≤ 0.15 * oracle_quality"
proof -
  have "pen n_target ≤ (1 - gamma_eff)^n_target * pen 0
          + residual_floor eps_res gamma_eff"
    using contraction_residual_floor[OF assms(1) assms(2) assms(3)] .
  also have "… ≤ 0.15 * oracle_quality"
    using assms(5,6) by linarith
  finally show ?thesis .
qed

(*
  Note: M2_achieved assumes n_target is chosen such that the geometric term
  has decayed to ≤ 0.05 · oracle_quality.  The existence of such n_target
  follows from the geometric series converging to 0, which holds whenever
  0 < gamma_eff < 1 (proved in NeurPac_LossModel).  The explicit formula for
  n_target in terms of ln(pen_0), ln(oracle_quality), and ln(1/c) is
  straightforward calculus, omitted here for brevity.
*)


(* ───────────────────────────────────────────────────
   7.  Loss-rate sensitivity: ρ ≤ 0.10 regime (M2 gate)
   ─────────────────────────────────────────────────── *)

(*
  The BAA M2 gate requires demonstrating convergence under ≥10% loss.
  We verify that the effective learning rate is still positive under ρ = 0.10.
*)

lemma gamma_eff_under_ten_percent_loss:
  fixes gamma_base :: real
  assumes "0 < gamma_base" "gamma_base < 1"
  shows "0 < eff_learning_rate gamma_base 0.10"
  unfolding eff_learning_rate_def
  using assms by (simp add: mult_pos_pos)

lemma gamma_eff_at_most_one_under_ten_percent_loss:
  fixes gamma_base :: real
  assumes "0 < gamma_base" "gamma_base < 1"
  shows "eff_learning_rate gamma_base 0.10 < 1"
  unfolding eff_learning_rate_def
  using assms by (simp add: mult_strict_left_mono)

end
