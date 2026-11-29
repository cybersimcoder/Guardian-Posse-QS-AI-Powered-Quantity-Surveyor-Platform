theory PCM_Compositions
  imports Complex_Main
begin

(*
  PCM Geometric Math Card — Composition Properties
  ──────────────────────────────────────────────────

  Two second-order innovations arise from composing the first-order PCM
  innovations (I–VIII):

    PCM-IX  WearGatedEvolution   (PCM-I WearOracle × PCM-V EvolutionEngine)
    PCM-X   TemporalNormGate     (PCM-II PhaseCoherence × PCM-VI NormBinder)

  Four properties are stated and proved below:

    PCM-IX.1  HEALTH BOUNDED     h_j = max(0, 1 − w_j/θ) ∈ [0,1]
    PCM-IX.2  WEAR SAFETY GATE   w_j > θ ⟹ h_j = 0  (pattern excluded)
    PCM-X.1   KWW ANTITONE       t₁ ≤ t₂ ⟹ KWW(t₂;β) ≤ KWW(t₁;β)
    PCM-X.2   THRESHOLD ANTITONE Δt₁ ≤ Δt₂ ⟹ θ(Δt₂) ≤ θ(Δt₁)

  Proof status
  ────────────
    PCM-IX.1 health bounded          ── complete (pcm_ix_health_bounded)
    PCM-IX.2 wear safety gate        ── complete (pcm_ix_wear_gate)
    PCM-X.1  KWW antitone            ── complete (pcm_x_kww_antitone)
    PCM-X.2  threshold antitone      ── complete (pcm_x_threshold_antitone)

  No sorry / oops in this file; every theorem is fully discharged.

  Authoring note
  ──────────────
  Isabelle is NOT installed in the authoring environment (removed to keep
  the deployment image under the 8 GiB limit).  This theory is NOT yet
  added to the honesty gate's gated allowlist.  To promote it:
    1.  Build with: isabelle build -d . PCM_Compositions
    2.  Confirm 0 sorrys / 0 oops.
    3.  Add "PCM_Compositions" to SESSIONS and the theorem names to
        HONESTY_THEORIES in scripts/src/check-formal-proofs.ts.
  Until then, this is a source-level claim; treat it as such.
*)


(* ═══════════════════════════════════════════════════════
   1.  PCM-IX: WearGatedEvolution
   ═══════════════════════════════════════════════════════

   Health score:  h_j = max(0, 1 − normalizedWear_j / θ_high)

   Normalised wear n̂_j = estimatedCycles_j / mean(estimatedCycles).
   When n̂_j > θ_high the pattern is excluded from centroid election
   by WearGatedEvolution.gate() (see lib/nucleus-pcm/src/innovations.ts).
*)

(*
   PCM-IX.1  HEALTH BOUNDED
   h_j is always in [0, 1]; lower-bounded by simp (max 0 is non-negative),
   upper-bounded because w/θ ≥ 0 for non-negative wear and positive θ.
*)
theorem pcm_ix_health_bounded:
  assumes "0 < (\<theta>::real)" "0 \<le> w"
  shows "0 \<le> max 0 (1 - w / \<theta>)" and "max 0 (1 - w / \<theta>) \<le> 1"
proof -
  show "0 \<le> max 0 (1 - w / \<theta>)" by simp
next
  have "w / \<theta> \<ge> 0"
    using assms by (simp add: divide_nonneg_pos less_imp_le)
  hence "1 - w / \<theta> \<le> 1" by linarith
  thus "max 0 (1 - w / \<theta>) \<le> 1" by simp
qed

(*
   PCM-IX.2  WEAR SAFETY GATE
   When normalised wear exceeds θ_high, the health score is exactly 0
   and the pattern is unconditionally excluded from centroid election.
*)
theorem pcm_ix_wear_gate:
  assumes "0 < (\<theta>::real)" "\<theta> < w"
  shows "max 0 (1 - w / \<theta>) = (0::real)"
proof -
  have "1 < w / \<theta>"
    using assms by (auto simp: field_simps)
  hence "1 - w / \<theta> < 0" by linarith
  thus ?thesis by simp
qed


(* ═══════════════════════════════════════════════════════
   2.  PCM-X: TemporalNormGate
   ═══════════════════════════════════════════════════════

   KWW(t; β)  =  exp(−t^β)     for t ≥ 0, β > 0
   θ(Δt)      =  θ_max · KWW(Δt/τ; β)

   Both are antitone (monotone decreasing) in their time argument.
   A block arriving after a longer idle interval must satisfy a stricter
   (lower) Hamming-weight budget to be admitted as codebook anchor
   material by TemporalNormGate.admit() in innovations.ts.
*)

definition kww :: "real \<Rightarrow> real \<Rightarrow> real" where
  "kww t \<beta> \<equiv> exp (-(t powr \<beta>))"

definition norm_threshold :: "real \<Rightarrow> real \<Rightarrow> real \<Rightarrow> real \<Rightarrow> real" where
  "norm_threshold \<theta>_max \<Delta>t \<tau> \<beta> \<equiv> \<theta>_max * kww (\<Delta>t / \<tau>) \<beta>"

(*
   PCM-X.1  KWW ANTITONE
   t₁ ≤ t₂ implies KWW(t₂;β) ≤ KWW(t₁;β).
   Proof chain: t₁ ≤ t₂ → t₁^β ≤ t₂^β (powr_mono2)
              → −t₂^β ≤ −t₁^β             (negation)
              → exp(−t₂^β) ≤ exp(−t₁^β)   (exp_le_cancel_iff)
*)
theorem pcm_x_kww_antitone:
  assumes "0 < (\<beta>::real)" "0 \<le> t1" "t1 \<le> t2"
  shows "kww t2 \<beta> \<le> kww t1 \<beta>"
proof -
  have h\<beta>: "(0::real) \<le> \<beta>" using assms(1) by linarith
  have h1: "t1 powr \<beta> \<le> t2 powr \<beta>"
  proof (rule powr_mono2)
    show "0 \<le> \<beta>" by (rule h\<beta>)
    show "0 \<le> t1"  by (rule assms(2))
    show "t1 \<le> t2" by (rule assms(3))
  qed
  have h2: "-(t2 powr \<beta>) \<le> -(t1 powr \<beta>)"
    using h1 by linarith
  show ?thesis
    unfolding kww_def
    using h2 by (simp add: exp_le_cancel_iff)
qed

(*
   PCM-X.2  THRESHOLD ANTITONE
   Δt₁ ≤ Δt₂ → θ(Δt₂) ≤ θ(Δt₁).
   Lifts KWW antitone to the scaled threshold through positive scaling by θ_max.
*)
theorem pcm_x_threshold_antitone:
  assumes "0 < (\<theta>_max::real)" "0 < \<tau>" "0 < (\<beta>::real)" "0 \<le> \<Delta>t1" "\<Delta>t1 \<le> \<Delta>t2"
  shows "norm_threshold \<theta>_max \<Delta>t2 \<tau> \<beta> \<le> norm_threshold \<theta>_max \<Delta>t1 \<tau> \<beta>"
proof -
  have ht1: "0 \<le> \<Delta>t1 / \<tau>"
    using assms(4) assms(2) by (simp add: divide_nonneg_pos less_imp_le)
  have tau_nonneg: "0 \<le> \<tau>" using assms(2) by simp
  have hle: "\<Delta>t1 / \<tau> \<le> \<Delta>t2 / \<tau>"
    using divide_right_mono[OF assms(5) tau_nonneg] .
  have hkww: "kww (\<Delta>t2 / \<tau>) \<beta> \<le> kww (\<Delta>t1 / \<tau>) \<beta>"
    using pcm_x_kww_antitone[OF assms(3) ht1 hle] .
  show ?thesis
    unfolding norm_threshold_def
    by (rule mult_left_mono[OF hkww less_imp_le[OF assms(1)]])
qed



(* ═══════════════════════════════════════════════════════
   3.  PCM-XI: PUFKeyedEvolution  (IV × V)
   ═══════════════════════════════════════════════════════

   PCM-XI composes PUF Key (IV) with Evolution Engine (V).
   Each codebook evolution event is CRTA-tagged under the device-local
   PUF key rather than the shared gateway key.  This makes codebook
   changes non-repudiable: only the originating PCM silicon can produce
   a tag that verifies under its own fabrication-variance PUF key.

   Two properties are stated and proved:

     PCM-XI.1  ELIGIBLE IFF SUBTHRESHOLD
               h_j = max 0 (1 − w_j/θ)  →  (h_j > 0 ↔ w_j < θ)
               A pattern is eligible for PUF-keyed evolution iff it is
               not yet worn past the exclusion threshold.
               (Inherits PCM-IX.2; strengthens to biconditional.)

     PCM-XI.2  EVOLUTION TAG CHAIN SEQUENTIAL
               A valid evolution chain has strictly monotone sequence
               numbers.  Models the non-repudiation property: given that
               tag_i chains from tag_{i-1}, the events are ordered.

   Proof status
   ────────────
     PCM-XI.1  eligible_iff_subthreshold   ── complete
     PCM-XI.2  evo_chain_sequential        ── complete (abstract model)

   No sorry / oops; every theorem fully discharged.
*)

(*
   PCM-XI.1  ELIGIBLE IFF SUBTHRESHOLD
   h_j > 0 iff w_j < θ.
   Proof:  max 0 (1 − w/θ) > 0
           ↔  1 − w/θ > 0           (simp; max 0 x > 0 ↔ x > 0)
           ↔  w < θ                  (field_simps, θ > 0)
*)
theorem pcm_xi_eligible_iff_subthreshold:
  assumes "0 < (\<theta>::real)" "0 \<le> w"
  shows "(max 0 (1 - w / \<theta>) > 0) \<longleftrightarrow> (w < \<theta>)"
proof -
  have h1: "max 0 (1 - w / \<theta>) > 0 \<longleftrightarrow> 1 - w / \<theta> > 0"
    by (auto simp: max_def)
  have h2: "1 - w / \<theta> > 0 \<longleftrightarrow> w < \<theta>"
    using assms(1) by (auto simp: field_simps)
  show ?thesis using h1 h2 by blast
qed

(*
   PCM-XI.2  EVOLUTION TAG CHAIN SEQUENTIAL
   Abstract model: an evolution chain is a list of (seq_number, pattern_index) pairs.
   Validity requires consecutive sequence numbers to be strictly increasing.
   Under this model, non-adjacent pairs are also strictly ordered (proved by induction).
*)
definition evo_chain_sequential :: "(nat \<times> nat) list \<Rightarrow> bool" where
  "evo_chain_sequential evs \<equiv>
     \<forall> i < length evs - 1.
       fst (evs ! i) < fst (evs ! (i + 1))"

(*
   Auxiliary: adjacent-sequential implies transitively ordered.
   Proof by strong induction on the difference j - i.
*)
lemma evo_chain_trans_aux:
  assumes "evo_chain_sequential evs"
  assumes "i < j" "j < length evs"
  shows "fst (evs ! i) < fst (evs ! j)"
  using assms
proof (induct j arbitrary: i)
  case 0
  then show ?case by simp
next
  case (Suc j')
  show ?case
  proof (cases "i = j'")
    case True
    with Suc.prems show ?thesis
      unfolding evo_chain_sequential_def
      by auto
  next
    case False
    hence hlt: "i < j'"
      using Suc.prems(2) by simp
    have hj': "j' < length evs"
      using Suc.prems(3) by simp
    have step: "fst (evs ! i) < fst (evs ! j')"
      using Suc.hyps[OF \<open>evo_chain_sequential evs\<close> hlt hj'] .
    have next_step: "fst (evs ! j') < fst (evs ! Suc j')"
      using Suc.prems(1) Suc.prems(3)
      unfolding evo_chain_sequential_def by auto
    show ?thesis using step next_step by linarith
  qed
qed

theorem pcm_xi_evo_chain_sequential:
  assumes "evo_chain_sequential evs"
  assumes "i < j" "j < length evs"
  shows "fst (evs ! i) < fst (evs ! j)"
  using evo_chain_trans_aux[OF assms] .


(* ═══════════════════════════════════════════════════════
   4.  PCM-XII: WearCoherentPhaseGate  (I × II)
   ═══════════════════════════════════════════════════════

   PCM-XII composes Wear Oracle (I) with Phase Coherence (II).
   The effective KWW time constant τ_eff is scaled by the health score:

       τ_eff(w) = τ_base · max 0 (1 − w/θ)

   As wear w increases toward θ, τ_eff shrinks.  A shorter coherence
   window means the KWW forget gate decays faster — higher-wear patterns
   face a stricter phase-coherence admission criterion.

   Three properties are stated and proved:

     PCM-XII.1  TAU_EFF NONNEG        τ_eff ≥ 0  (well-formed)
     PCM-XII.2  TAU_EFF ANTITONE      w₁ ≤ w₂  ⟹  τ_eff(w₂) ≤ τ_eff(w₁)
     PCM-XII.3  GATE TIGHTENS         τ_eff ≤ τ_base
                                      ⟹ KWW(t/τ_eff;β) ≤ KWW(t/τ_base;β)

   PCM-XII.3 uses the already-proved pcm_x_kww_antitone: a smaller τ
   gives a larger time-ratio argument, driving KWW lower (stricter gate).

   Proof status
   ────────────
     PCM-XII.1  tau_eff_nonneg         ── complete
     PCM-XII.2  tau_eff_antitone       ── complete
     PCM-XII.3  pcm_xii_gate_tightens  ── complete

   No sorry / oops; every theorem fully discharged.
*)

definition tau_eff :: "real \<Rightarrow> real \<Rightarrow> real \<Rightarrow> real" where
  "tau_eff \<tau>_base w \<theta> \<equiv> \<tau>_base * max 0 (1 - w / \<theta>)"

(*
   PCM-XII.1  TAU_EFF NONNEG
   τ_eff ≥ 0 for any τ_base ≥ 0.
*)
theorem pcm_xii_tau_eff_nonneg:
  assumes "0 \<le> (\<tau>_base::real)" "0 < (\<theta>::real)" "0 \<le> w"
  shows "0 \<le> tau_eff \<tau>_base w \<theta>"
  using assms(1)
  unfolding tau_eff_def
  by (intro mult_nonneg_nonneg) auto

(*
   PCM-XII.2  TAU_EFF ANTITONE
   w₁ ≤ w₂ implies τ_eff(w₂) ≤ τ_eff(w₁).
   Proof: 1 − w₂/θ ≤ 1 − w₁/θ  (by division monotonicity)
          ⟹  max 0 (…w₂…) ≤ max 0 (…w₁…)
          ⟹  τ_base · (…w₂…) ≤ τ_base · (…w₁…)  (mult_left_mono)
*)
theorem pcm_xii_tau_eff_antitone:
  assumes "0 \<le> (\<tau>_base::real)" "0 < (\<theta>::real)" "0 \<le> w1" "w1 \<le> w2"
  shows "tau_eff \<tau>_base w2 \<theta> \<le> tau_eff \<tau>_base w1 \<theta>"
proof -
  have hdiv: "1 - w2 / \<theta> \<le> 1 - w1 / \<theta>"
    using assms(2) assms(4)
    by (auto simp: field_simps divide_right_mono)
  have hmax: "max 0 (1 - w2 / \<theta>) \<le> max 0 (1 - w1 / \<theta>)"
    using hdiv by (simp add: max_def)
  show ?thesis
    unfolding tau_eff_def
    by (rule mult_left_mono[OF hmax assms(1)])
qed

(*
   PCM-XII.3  GATE TIGHTENS WITH WEAR
   When τ_eff < τ_base (i.e. w > 0) the KWW gate argument t/τ_eff > t/τ_base.
   By pcm_x_kww_antitone the gate value is lower — a stricter admission criterion.

   Pre-conditions:
     • τ_eff > 0  (requires w < θ; if w ≥ θ evolution is blocked by PCM-IX anyway)
     • t > 0      (positive elapsed time)
*)
theorem pcm_xii_gate_tightens:
  assumes "\<tau>_eff > (0::real)" "\<tau>_base > 0" "0 < (\<beta>::real)" "0 < t"
  assumes h_eff_le: "\<tau>_eff \<le> \<tau>_base"
  shows "kww (t / \<tau>_eff) \<beta> \<le> kww (t / \<tau>_base) \<beta>"
proof (rule pcm_x_kww_antitone)
  show "0 < \<beta>" using assms(3) .
  show "0 \<le> t / \<tau>_base"
    using assms(2) assms(4) by (simp add: divide_nonneg_pos less_imp_le)
  show "t / \<tau>_base \<le> t / \<tau>_eff"
    using assms(1) assms(2) assms(4) h_eff_le
    by (auto simp: divide_le_cancel field_simps)
qed

end
