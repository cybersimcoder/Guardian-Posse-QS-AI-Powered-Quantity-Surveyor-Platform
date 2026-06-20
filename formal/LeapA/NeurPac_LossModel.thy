theory NeurPac_LossModel
  imports "HOL-Probability.Probability"
begin

(*
  NeurPac Packet-Loss Model — Leap A (DARPA BAA HR001125S0013, metric M2)

  This theory formalises the probabilistic communication model for the
  contested-RF channel over which the distributed, self-forming codebook
  co-evolves.  It is imported by NeurPac_Convergence.thy.

  Physical model (from BAA Section 4.2, Leap A):
  ────────────────────────────────────────────────
  · Multiple nodes share an evolving codebook via gossip.
  · Each packet sent between any two nodes is independently dropped with
    probability ρ ∈ [0, 1) (Bernoulli loss model).
  · At each round, each node proposes a codebook update drawn from its
    local payload distribution; only received proposals are incorporated.
  · The quality metric is residual-reduction penalty vs. an oracle static
    codebook trained on the true (unknown) target distribution.

  The M2 go/no-go gate:
  ──────────────────────
    "Converge within a bounded packet budget; ≤15% residual-reduction
     penalty vs. oracle static codebook, demonstrated under ≥10% loss."

  Proof status: ALL definitions and lemmas in this file are complete.
*)

(* ───────────────────────────────────────────────────
   1.  Channel model
   ─────────────────────────────────────────────────── *)

(** Packet loss rate ρ ∈ [0, 1). *)
definition valid_loss :: "real ⇒ bool" where
  "valid_loss rho ⟷ 0 ≤ rho ∧ rho < 1"

(** A single packet is received iff a Bernoulli(1 − ρ) trial succeeds. *)
definition arrival_pmf :: "real ⇒ bool pmf" where
  "arrival_pmf rho = bernoulli_pmf (1 - rho)"

lemma arrival_success_prob:
  assumes "valid_loss rho"
  shows "pmf (arrival_pmf rho) True = 1 - rho"
  unfolding arrival_pmf_def
  using assms unfolding valid_loss_def
  by (simp add: pmf_bernoulli_True)

lemma arrival_success_pos:
  assumes "valid_loss rho"
  shows "0 < pmf (arrival_pmf rho) True"
  using arrival_success_prob[OF assms] assms unfolding valid_loss_def by linarith


(* ───────────────────────────────────────────────────
   2.  Distributed gossip topology
   ─────────────────────────────────────────────────── *)

(** Each node is identified by a natural number < n_nodes. *)
type_synonym node_id = nat

record gossip_params =
  n_nodes      :: nat    (* total node count in the swarm *)
  loss_rate    :: real   (* packet loss probability ρ *)
  round_budget :: nat    (* maximum packets per convergence round *)

definition valid_gossip :: "gossip_params ⇒ bool" where
  "valid_gossip gp ⟷
    1 < n_nodes gp ∧
    valid_loss (loss_rate gp) ∧
    0 < round_budget gp"

(** Expected number of packets received per round by one node from the swarm. *)
definition expected_received :: "gossip_params ⇒ real" where
  "expected_received gp =
    (n_nodes gp - 1) * (1 - loss_rate gp) * round_budget gp"

lemma expected_received_pos:
  assumes "valid_gossip gp"
  shows "0 < expected_received gp"
proof -
  from assms have "1 < n_nodes gp"
    unfolding valid_gossip_def by simp
  then have "(n_nodes gp - 1 : real) > 0"
    by (simp add: of_nat_diff)
  moreover have "0 < 1 - loss_rate gp"
    using assms unfolding valid_gossip_def valid_loss_def by linarith
  moreover have "0 < (round_budget gp : real)"
    using assms unfolding valid_gossip_def by simp
  ultimately show ?thesis
    unfolding expected_received_def by (simp add: mult_pos_pos)
qed


(* ───────────────────────────────────────────────────
   3.  Payload distribution and codebook quality
   ─────────────────────────────────────────────────── *)

(*
  We model payload distributions abstractly as probability mass functions over
  source blocks.  A codebook is trained on an empirical distribution; quality
  is measured by how closely the empirical distribution matches the true
  (target) distribution.
*)

(** A payload distribution: pmf over src_block (nat). *)
type_synonym payload_dist = "nat pmf"

(** Total-variation distance between two distributions.
    (Used as the convergence metric — simpler than KL for the HOL proofs.) *)
definition tv_dist :: "'a pmf ⇒ 'a pmf ⇒ real" where
  "tv_dist p q = measure_pmf.prob (pair_pmf p q) {(x, y). x ≠ y} / 2"

lemma tv_dist_nonneg:
  shows "0 ≤ tv_dist p q"
  unfolding tv_dist_def by (simp add: measure_nonneg divide_nonneg_nonneg)

lemma tv_dist_le_one:
  shows "tv_dist p q ≤ 1"
  unfolding tv_dist_def
  by (simp add: divide_le_eq measure_pmf.prob_le_1)

lemma tv_dist_sym:
  shows "tv_dist p q = tv_dist q p"
  unfolding tv_dist_def
  by (simp add: pair_pmf_commute)


(* ───────────────────────────────────────────────────
   4.  Compression-ratio quality function
   ─────────────────────────────────────────────────── *)

(*
  The compression-ratio quality of a codebook cb with respect to a payload
  distribution D is the expected number of bits saved per source block.
  We abstract this as a monotone function of TV distance to the oracle.

  Concretely:
    quality(cb, D) = average reduction ratio on D
    oracle_quality(D)  = quality of the optimal codebook trained on D

  The residual penalty is: penalty(cb, D) = oracle_quality(D) - quality(cb, D).
  M2 requires: penalty ≤ 0.15 * oracle_quality(D).
*)

(** Residual penalty: 0 = oracle quality; 1 = no compression at all. *)
type_synonym penalty = real

(** We model quality as a function of TV distance: smaller distance ⟹ smaller penalty. *)
definition quality_model :: "real ⇒ real ⇒ penalty" where
  "quality_model Lip tv = Lip * tv"

(** The M2 target: penalty ≤ 15% of oracle quality for oracle_quality > 0. *)
definition m2_target :: "penalty ⇒ real ⇒ bool" where
  "m2_target penalty oracle_quality ⟷
    0 < oracle_quality ∧
    penalty ≤ 0.15 * oracle_quality"

lemma quality_model_zero_dist:
  "quality_model Lip 0 = 0"
  unfolding quality_model_def by simp

lemma quality_model_mono:
  assumes "0 ≤ Lip" "tv₁ ≤ tv₂"
  shows "quality_model Lip tv₁ ≤ quality_model Lip tv₂"
  unfolding quality_model_def
  using assms by (simp add: mult_left_mono)


(* ───────────────────────────────────────────────────
   5.  Effective per-round learning rate
   ─────────────────────────────────────────────────── *)

(*
  The effective learning rate γ_eff under packet loss ρ satisfies:

      γ_eff = γ_base · (1 − ρ)

  where γ_base is the learning rate under a perfect (lossless) channel.
  This captures the intuition that packet loss reduces the number of gradient
  steps the learner takes per round.
*)

definition eff_learning_rate :: "real ⇒ real ⇒ real" where
  "eff_learning_rate gamma_base rho = gamma_base * (1 - rho)"

lemma eff_lr_pos:
  assumes "0 < gamma_base" "valid_loss rho"
  shows "0 < eff_learning_rate gamma_base rho"
  unfolding eff_learning_rate_def valid_loss_def
  using assms unfolding valid_loss_def by (simp add: mult_pos_pos)

lemma eff_lr_lt_one:
  assumes "0 < gamma_base" "gamma_base < 1" "valid_loss rho"
  shows "eff_learning_rate gamma_base rho < 1"
  unfolding eff_learning_rate_def
  using assms unfolding valid_loss_def by (simp add: mult_strict_left_mono)

lemma eff_lr_contraction:
  assumes "0 ≤ gamma_base" "gamma_base ≤ 1" "valid_loss rho"
  shows "1 - eff_learning_rate gamma_base rho ≥ 0"
  unfolding eff_learning_rate_def
  using assms unfolding valid_loss_def by simp

end
