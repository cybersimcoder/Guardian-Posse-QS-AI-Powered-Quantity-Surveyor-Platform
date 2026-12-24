theory PerceptualQualityAttestation_Properties
  imports HOL.Real HOL.Transcendental
begin

(* ───────────────────────────────────────────────────────────────────────────
   PCM-XIX: Perceptual Quality Attestation (PQA) — Invention GP-#39
   Three theorems:
     PQA.1  PSNR gate ADMITTED ⊆ TRP.2 QUALITY_BOUNDED for matching ε
      PQA.2  Simplified SSIM numerator-to-denominator ratio is at most 1
     PQA.3  HMAC collision-resistance (stated as security assumption)
   ─────────────────────────────────────────────────────────────────────────── *)

(* ── PSNR and TRP.2 relationship ────────────────────────────────────────── *)

(* PSNR(linf) = 10·log₁₀(65025 / linf²) for linf > 0 *)
definition psnr_from_linf :: "real \<Rightarrow> real" where
  "psnr_from_linf linf \<equiv> 10 * log 10 (65025 / linf^2)"

(* ε matching: given T_dB, the L∞ bound that gives exactly PSNR = T_dB is
   ε(T) = 255 / 10^(T_dB/20) *)
definition linf_from_psnr_threshold :: "real \<Rightarrow> real" where
  "linf_from_psnr_threshold T \<equiv> 255 / (10 powr (T / 20))"

(* ── PQA.1: PSNR gate ADMITTED ⊆ TRP.2 gate QUALITY_BOUNDED ────────────
   If PSNR(linf) ≥ T then linf ≤ ε(T) = 255 / 10^(T/20). *)

theorem PQA_1_psnr_gate_implies_linf_bound:
  assumes T_pos:    "T > 0"
      and linf_pos: "linf > 0"
      and psnr_ge:  "psnr_from_linf linf \<ge> T"
  shows "linf \<le> linf_from_psnr_threshold T"
proof -
  have "10 * log 10 (65025 / linf^2) \<ge> T"
    using psnr_ge unfolding psnr_from_linf_def by simp
  hence "log 10 (65025 / linf^2) \<ge> T / 10" by linarith
  hence "65025 / linf^2 \<ge> 10 powr (T/10)"
  proof -
    have log_order:
      "log 10 (10 powr (T/10)) \<le> log 10 (65025 / linf^2)"
      using \<open>log 10 (65025 / linf^2) \<ge> T / 10\<close>
      by (simp; linarith)
    have pos1: "0 < 10 powr (T/10)" by simp
    have pos2: "0 < 65025 / linf^2" using linf_pos by simp
    have base_gt_one: "(1::real) < 10" by simp
    have iff:
      "log 10 (10 powr (T/10)) \<le> log 10 (65025 / linf^2)
       \<longleftrightarrow> 10 powr (T/10) \<le> 65025 / linf^2"
      using log_le_cancel_iff[OF base_gt_one pos1 pos2] .
    from iff log_order show ?thesis by blast
  qed
  hence "linf^2 \<le> 65025 / (10 powr (T/10))"
  proof -
    have linf_sq_pos: "0 < linf^2" using linf_pos by simp
    have powr_pos: "0 < 10 powr (T/10)" by simp
    have product_bound:
      "(10 powr (T/10)) * linf^2 \<le> 65025"
      using \<open>65025 / linf^2 \<ge> 10 powr (T/10)\<close> linf_sq_pos
      by (simp add: pos_le_divide_eq)
    have "linf^2 * (10 powr (T/10)) \<le> 65025"
      using product_bound by (simp add: mult.commute)
    with powr_pos show ?thesis by (simp add: pos_le_divide_eq)
  qed
  moreover have "linf_from_psnr_threshold T ^ 2 = 65025 / (10 powr (T/10))"
    unfolding linf_from_psnr_threshold_def
    by (simp add: power_divide powr_power)
  ultimately have "linf^2 \<le> (linf_from_psnr_threshold T)^2" by simp
  thus ?thesis
    using linf_pos linf_from_psnr_threshold_def T_pos
    by (auto intro: power2_le_imp_le)
qed

(* ── SSIM building blocks ──────────────────────────────────────────────── *)

(* Single-block simplified SSIM numerator and denominator *)
definition ssim_num :: "real \<Rightarrow> real \<Rightarrow> real \<Rightarrow> real \<Rightarrow> real \<Rightarrow> real" where
  "ssim_num muX muY sigXY C1 C2 \<equiv>
     (2 * muX * muY + C1) * (2 * sigXY + C2)"

definition ssim_den :: "real \<Rightarrow> real \<Rightarrow> real \<Rightarrow> real \<Rightarrow> real \<Rightarrow> real \<Rightarrow> real" where
  "ssim_den muX muY sigX2 sigY2 C1 C2 \<equiv>
     (muX^2 + muY^2 + C1) * (sigX2 + sigY2 + C2)"

(* ── PQA.2: simplified SSIM ratio upper-bounded by 1 ──────────────────── *)

theorem PQA_2_ssim_upper_bound:
  assumes C1_pos:    "C1 > 0"
      and C2_pos:    "C2 > 0"
      and den_pos:   "ssim_den muX muY sigX2 sigY2 C1 C2 > 0"
      and sigXY_abs: "abs sigXY \<le> sqrt (sigX2 * sigY2)"
      and sigX2_nn:  "sigX2 \<ge> 0"
      and sigY2_nn:  "sigY2 \<ge> 0"
  shows "ssim_num muX muY sigXY C1 C2 / ssim_den muX muY sigX2 sigY2 C1 C2 \<le> 1"
proof -
  have a_pos: "muX\<^sup>2 + muY\<^sup>2 + C1 > 0"
    using C1_pos zero_le_power2[of muX] zero_le_power2[of muY] by linarith
  have b_pos: "sigX2 + sigY2 + C2 > 0"
    using C2_pos sigX2_nn sigY2_nn by linarith
  have amgm_mean: "2 * abs muX * abs muY \<le> muX\<^sup>2 + muY\<^sup>2"
  proof -
    have sq: "0 \<le> (abs muX - abs muY)^2" by simp
    from sq show ?thesis by (simp add: power2_diff; linarith)
  qed
  have sqrt_bound: "2 * sqrt (sigX2 * sigY2) \<le> sigX2 + sigY2"
  proof -
    have sq: "0 \<le> (sqrt sigX2 - sqrt sigY2)^2" by simp
    have "2 * sqrt sigX2 * sqrt sigY2 \<le> (sqrt sigX2)^2 + (sqrt sigY2)^2"
      using sq by (simp add: power2_diff; linarith)
    also have "... = sigX2 + sigY2"
      using sigX2_nn sigY2_nn by simp
    finally have "2 * sqrt sigX2 * sqrt sigY2 \<le> sigX2 + sigY2" .
    moreover have "sqrt (sigX2 * sigY2) = sqrt sigX2 * sqrt sigY2"
      using sigX2_nn sigY2_nn by (simp add: real_sqrt_mult)
    ultimately show ?thesis by simp
  qed
  have abs_mean:
    "abs (2 * muX * muY + C1) \<le> muX\<^sup>2 + muY\<^sup>2 + C1"
  proof -
    have "abs (2 * muX * muY + C1) \<le> abs (2 * muX * muY) + abs C1"
      by (rule abs_triangle_ineq)
    also have "... = 2 * abs muX * abs muY + C1"
      using C1_pos by (simp add: abs_mult)
    also have "... \<le> muX\<^sup>2 + muY\<^sup>2 + C1"
      using amgm_mean by linarith
    finally show ?thesis .
  qed
  have abs_cov:
    "abs (2 * sigXY + C2) \<le> sigX2 + sigY2 + C2"
  proof -
    have "abs (2 * sigXY + C2) \<le> abs (2 * sigXY) + abs C2"
      by (rule abs_triangle_ineq)
    also have "... = 2 * abs sigXY + C2"
      using C2_pos by (simp add: abs_mult)
    also have "... \<le> 2 * sqrt (sigX2 * sigY2) + C2"
      using sigXY_abs by linarith
    also have "... \<le> sigX2 + sigY2 + C2"
      using sqrt_bound by linarith
    finally show ?thesis .
  qed
  have num_bound:
    "ssim_num muX muY sigXY C1 C2 \<le> ssim_den muX muY sigX2 sigY2 C1 C2"
  proof -
    have prod:
      "abs ((2 * muX * muY + C1) * (2 * sigXY + C2))
       \<le> (muX\<^sup>2 + muY\<^sup>2 + C1) * (sigX2 + sigY2 + C2)"
    proof -
      have "abs (2 * muX * muY + C1) * abs (2 * sigXY + C2)
          \<le> (muX\<^sup>2 + muY\<^sup>2 + C1) * (sigX2 + sigY2 + C2)"
        using abs_mean abs_cov a_pos b_pos
        by (intro mult_mono; simp)
      then show ?thesis by (simp add: abs_mult)
    qed
    have "((2 * muX * muY + C1) * (2 * sigXY + C2))
        \<le> abs ((2 * muX * muY + C1) * (2 * sigXY + C2))"
      by simp
    also have "... \<le> (muX\<^sup>2 + muY\<^sup>2 + C1) * (sigX2 + sigY2 + C2)"
      using prod .
    finally show ?thesis unfolding ssim_num_def ssim_den_def .
  qed
  show ?thesis
    using den_pos num_bound by (simp add: ssim_den_def pos_divide_le_eq)
qed

(* ── PQA.3: Security assumption (HMAC preimage resistance) ─────────────── *)

(* PQA.3 is a local security-model assumption over abstract tag types. *)

typedecl TagHex
typedecl KeyHex
typedecl Material

locale PQA_Crypto =
  fixes hmac_sha256 :: "KeyHex \<Rightarrow> Material \<Rightarrow> TagHex"
  assumes PQA_3_hmac_preimage_resistance:
    "hmac_sha256 k m1 = hmac_sha256 k m2 \<longrightarrow> m1 = m2"
begin

(* Satisfiable, for example, when Material and TagHex are singleton types. *)
(* Chain integrity corollary: if pqaTags are equal, the (prevTag, psnrInt,
   ssimInt, frameHash, sequence) tuples are equal. *)
theorem PQA_3_chain_integrity:
  assumes eq: "hmac_sha256 k m1 = hmac_sha256 k m2"
  shows "m1 = m2"
  using PQA_3_hmac_preimage_resistance eq by blast

end

end
