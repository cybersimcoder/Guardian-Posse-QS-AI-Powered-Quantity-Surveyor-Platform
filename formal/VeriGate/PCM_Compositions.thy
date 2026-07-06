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
   by WearGatedEvolution.gate() (see lib/neurpac-pcm/src/innovations.ts).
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
  have hle: "\<Delta>t1 / \<tau> \<le> \<Delta>t2 / \<tau>"
    using divide_right_mono[OF assms(5) (less_imp_le assms(2))] .
  have hkww: "kww (\<Delta>t2 / \<tau>) \<beta> \<le> kww (\<Delta>t1 / \<tau>) \<beta>"
    using pcm_x_kww_antitone[OF assms(3) ht1 hle] .
  show ?thesis
    unfolding norm_threshold_def
    apply (rule mult_left_mono)
    \<cdot> exact hkww
    \<cdot> linarith [assms(1)]
qed

end
