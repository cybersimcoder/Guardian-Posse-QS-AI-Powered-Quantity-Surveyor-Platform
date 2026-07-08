theory AnalogDigitalNormBridge_Properties
  imports HOL.Real HOL.Archimedean_Field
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
                                        alpha ∈ [0,1] and L ≥ 1 always lies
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

definition nearest :: "real ⇒ int" where
  "nearest x ≡ ⌊x + 1/2⌋"

(* Standard round-to-nearest error bound, for ANY real x (sign-agnostic). *)

lemma nearest_bound: "¦x - real_of_int (nearest x)¦ ≤ 1/2"
proof -
  have h: "real_of_int ⌊x + 1/2⌋ ≤ x + 1/2 ∧ x + 1/2 < real_of_int ⌊x + 1/2⌋ + 1"
    using floor_correct by blast
  thus ?thesis unfolding nearest_def by linarith
qed

(* ── The committed level, before any defensive clamp ──────────────────────
   levelRaw alpha L = nearest (alpha * (L - 1)), matching the implementation's
   `Math.round(codeword.quantizedAlpha * (codeword.mlcLevels - 1))` exactly
   (the implementation clamps afterwards only as defense-in-depth). *)

definition levelRaw :: "real ⇒ nat ⇒ int" where
  "levelRaw alpha L ≡ nearest (alpha * real (L - 1))"

(* ── ADNB.1 — level boundedness (the un-clamped value is already in range) ─ *)

theorem ADNB_1_level_lower_bound:
  assumes "0 ≤ alpha" and "L ≥ 1"
  shows "levelRaw alpha L ≥ 0"
proof -
  have nonneg: "alpha * real (L - 1) ≥ 0"
    using assms by simp
  have "nearest (alpha * real (L - 1)) ≥ nearest 0"
    unfolding nearest_def using nonneg
    by (intro floor_mono) simp
  moreover have "nearest 0 = 0" unfolding nearest_def by simp
  ultimately show ?thesis unfolding levelRaw_def by simp
qed

theorem ADNB_1_level_upper_bound:
  assumes "alpha ≤ 1" and "L ≥ 1"
  shows "levelRaw alpha L ≤ int (L - 1)"
proof -
  have le: "alpha * real (L - 1) ≤ real (L - 1)"
    using assms by (simp add: mult_left_le_one_le)
  have "nearest (alpha * real (L - 1)) ≤ nearest (real (L - 1))"
    unfolding nearest_def using le by (intro floor_mono) simp
  moreover have "nearest (real (L - 1)) = int (L - 1)"
    unfolding nearest_def by simp
  ultimately show ?thesis unfolding levelRaw_def by simp
qed

corollary ADNB_1_level_bounded:
  assumes "0 ≤ alpha" and "alpha ≤ 1" and "L ≥ 1"
  shows "0 ≤ levelRaw alpha L ∧ levelRaw alpha L ≤ int (L - 1)"
  using ADNB_1_level_lower_bound ADNB_1_level_upper_bound assms by blast

(* ── ADNB.2 — quantization step bound ──────────────────────────────────────
   quantizedAlpha = levelRaw alpha L / (L - 1) (real division, L ≥ 2). The
   committed coordinate never differs from the true `alpha` by more than
   half a level step. *)

definition quantizedAlpha :: "real ⇒ nat ⇒ real" where
  "quantizedAlpha alpha L ≡ real_of_int (levelRaw alpha L) / real (L - 1)"

theorem ADNB_2_quantization_step_bound:
  assumes "L ≥ 2"
  shows "¦alpha - quantizedAlpha alpha L¦ ≤ 1 / (2 * real (L - 1))"
proof -
  have Lpos: "real (L - 1) > 0" using assms by simp
  have "¦(alpha * real (L - 1)) - real_of_int (levelRaw alpha L)¦ ≤ 1/2"
    using nearest_bound unfolding levelRaw_def by simp
  hence "¦alpha - quantizedAlpha alpha L¦ * real (L - 1) ≤ 1/2"
    unfolding quantizedAlpha_def
    by (simp add: field_simps abs_mult Lpos)
  thus ?thesis using Lpos by (simp add: field_simps)
qed

end
