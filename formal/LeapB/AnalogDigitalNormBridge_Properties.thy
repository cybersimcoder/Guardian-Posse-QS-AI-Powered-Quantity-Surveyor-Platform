theory AnalogDigitalNormBridge_Properties
  imports Main HOL.Real HOL.Archimedean_Field
begin

(* ───────────────────────────────────────────────────────────────────────────
   PCM-XXVIII: Analog-Digital Norm Bridge (ADNB) — Invention GP-#51

   Composes two EXISTING, independently implemented primitives that never
   talk to each other in the implementation:
     - PCM-VI  NormBinder   : Hamming-weight (discrete norm) CRTA binding
     - PCM-VII AnalogCodec  : continuous resistance-state interpolation,
                               quantized to one of `mlcLevels` discrete rungs

   Two theorems (mirroring `levelIndex` / `withinQuantizationBound` in
   analogDigitalNormBridge.ts exactly):
     ADNB.1  Level boundedness       — the discrete rung committed for any
                                        alpha in [0,1] and L >= 1 always lies
                                        in [0, L-1], with no need for the
                                        implementation's defensive clamp.
     ADNB.2  Quantization step bound — the round-to-nearest interpolation
                                        coordinate never drifts from the true
                                        coordinate by more than half a level
                                        step, 1 / (2*(L-1)).

   ADNB.3 (non-invasive extension of NormBinder.buildCRTAMaterial when no
   analog codeword is supplied) is a direct structural consequence of
   `buildAdnbMaterial`'s definition — documented in the TypeScript source
   rather than given a separate Isabelle theorem, the same convention used
   for PKPI.3 (see PufKeyedPortIsolation_Properties.thy), since it follows
   immediately from the object-literal key set/order rather than requiring
   an independent numeric argument.
   ─────────────────────────────────────────────────────────────────────────── *)

(* ── Round-half-up, matching Math.round for nonnegative arguments ────────── *)

definition nearest :: "real \<Rightarrow> int" where
  "nearest x \<equiv> \<lfloor>x + 1/2\<rfloor>"

(* Standard round-to-nearest error bound, for ANY real x (sign-agnostic). *)

lemma nearest_bound: "\<bar>x - real_of_int (nearest x)\<bar> \<le> 1/2"
proof -
  have h: "real_of_int \<lfloor>x + 1/2\<rfloor> \<le> x + 1/2 \<and> x + 1/2 < real_of_int \<lfloor>x + 1/2\<rfloor> + 1"
    using floor_correct[of "x + 1/2"] by simp
  thus ?thesis unfolding nearest_def by linarith
qed

(* ── The committed level, before any defensive clamp ──────────────────────
   levelRaw alpha L = nearest (alpha * (L - 1)), matching the implementation's
   `Math.round(codeword.quantizedAlpha * (codeword.mlcLevels - 1))` exactly
   (the implementation clamps afterwards only as defense-in-depth). *)

definition levelRaw :: "real \<Rightarrow> nat \<Rightarrow> int" where
  "levelRaw alpha L \<equiv> nearest (alpha * real (L - 1))"

(* ── ADNB.1 — level boundedness (the un-clamped value is already in range) ─ *)

theorem ADNB_1_level_lower_bound:
  assumes "0 \<le> alpha" and "L \<ge> 1"
  shows "levelRaw alpha L \<ge> 0"
proof -
  have nonneg: "alpha * real (L - 1) \<ge> 0"
    using assms by simp
  have "nearest (alpha * real (L - 1)) \<ge> nearest 0"
    unfolding nearest_def using nonneg
    by (intro floor_mono) simp
  moreover have "nearest 0 = 0" unfolding nearest_def by simp
  ultimately show ?thesis unfolding levelRaw_def by simp
qed

theorem ADNB_1_level_upper_bound:
  assumes "alpha \<le> 1" and "L \<ge> 1"
  shows "levelRaw alpha L \<le> int (L - 1)"
proof -
  have scale_nonneg: "0 \<le> real (L - 1)" using assms(2) by simp
  have one_minus_alpha_nonneg: "0 \<le> 1 - alpha" using assms(1) by simp
  have product_nonneg: "0 \<le> (1 - alpha) * real (L - 1)"
    using mult_nonneg_nonneg[OF one_minus_alpha_nonneg scale_nonneg] .
  have diff_nonneg: "real (L - 1) - alpha * real (L - 1) \<ge> 0"
    using product_nonneg by (simp only: left_diff_distrib)
  have le: "alpha * real (L - 1) \<le> real (L - 1)"
    using diff_nonneg by linarith
  have "nearest (alpha * real (L - 1)) \<le> nearest (real (L - 1))"
    unfolding nearest_def using le by (intro floor_mono) simp
  moreover have "nearest (real (L - 1)) = int (L - 1)"
    unfolding nearest_def by simp
  ultimately show ?thesis unfolding levelRaw_def by simp
qed

corollary ADNB_1_level_bounded:
  assumes "0 \<le> alpha" and "alpha \<le> 1" and "L \<ge> 1"
  shows "0 \<le> levelRaw alpha L \<and> levelRaw alpha L \<le> int (L - 1)"
  using ADNB_1_level_lower_bound ADNB_1_level_upper_bound assms by blast

(* ── ADNB.2 — quantization step bound ──────────────────────────────────────
   quantizedAlpha = levelRaw alpha L / (L - 1) (real division, L >= 2). The
   committed coordinate never differs from the true `alpha` by more than
   half a level step. *)

definition quantizedAlpha :: "real \<Rightarrow> nat \<Rightarrow> real" where
  "quantizedAlpha alpha L \<equiv> real_of_int (levelRaw alpha L) / real (L - 1)"

theorem ADNB_2_quantization_step_bound:
  assumes "L \<ge> 2"
  shows "\<bar>alpha - quantizedAlpha alpha L\<bar> \<le> 1 / (2 * real (L - 1))"
proof -
  have Lpos: "real (L - 1) > 0" using assms by simp
  let ?d = "real (L - 1)"
  let ?q = "real_of_int (levelRaw alpha L)"
  have round_error: "\<bar>alpha * ?d - ?q\<bar> \<le> 1/2"
    using nearest_bound unfolding levelRaw_def by simp
  have scaled_diff: "(alpha - ?q / ?d) * ?d = alpha * ?d - ?q"
    using Lpos by (simp add: field_simps)
  have abs_scale: "\<bar>(alpha - ?q / ?d) * ?d\<bar> = \<bar>alpha * ?d - ?q\<bar>"
    using scaled_diff by simp
  have abs_pos_scale: "\<bar>alpha - ?q / ?d\<bar> * ?d = \<bar>(alpha - ?q / ?d) * ?d\<bar>"
    using Lpos by (simp add: abs_mult)
  have "\<bar>alpha - ?q / ?d\<bar> * ?d = \<bar>alpha * ?d - ?q\<bar>"
    using abs_pos_scale abs_scale by simp
  then have "\<bar>alpha - quantizedAlpha alpha L\<bar> * ?d \<le> 1/2"
    using round_error unfolding quantizedAlpha_def by simp
  then have "\<bar>alpha - quantizedAlpha alpha L\<bar> \<le> (1/2) / ?d"
    using Lpos by (simp add: le_divide_eq)
  then show ?thesis using Lpos by (simp add: field_simps)
qed

end
