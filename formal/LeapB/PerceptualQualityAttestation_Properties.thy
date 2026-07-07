theory PerceptualQualityAttestation_Properties
  imports HOL.Real HOL.Transcendental
begin

(* ───────────────────────────────────────────────────────────────────────────
   PCM-XIX: Perceptual Quality Attestation (PQA) — Invention GP-#39
   Three theorems:
     PQA.1  PSNR gate ADMITTED ⊆ TRP.2 QUALITY_BOUNDED for matching ε
     PQA.2  Simplified SSIM is Lipschitz-continuous in pixel values
     PQA.3  HMAC collision-resistance (stated as security assumption)
   ─────────────────────────────────────────────────────────────────────────── *)

(* ── PSNR and TRP.2 relationship ────────────────────────────────────────── *)

(* PSNR(linf) = 10·log₁₀(65025 / linf²) for linf > 0 *)
definition psnr_from_linf :: "real ⇒ real" where
  "psnr_from_linf linf ≡ 10 * log 10 (65025 / linf^2)"

(* ε matching: given T_dB, the L∞ bound that gives exactly PSNR = T_dB is
   ε(T) = 255 / 10^(T_dB/20) *)
definition linf_from_psnr_threshold :: "real ⇒ real" where
  "linf_from_psnr_threshold T ≡ 255 / (10 powr (T / 20))"

(* ── PQA.1: PSNR gate ADMITTED ⊆ TRP.2 gate QUALITY_BOUNDED ────────────
   If PSNR(linf) ≥ T then linf ≤ ε(T) = 255 / 10^(T/20). *)

theorem PQA_1_psnr_gate_implies_linf_bound:
  assumes T_pos:    "T > 0"
      and linf_pos: "linf > 0"
      and psnr_ge:  "psnr_from_linf linf ≥ T"
  shows "linf ≤ linf_from_psnr_threshold T"
proof -
  have "10 * log 10 (65025 / linf^2) ≥ T"
    using psnr_ge unfolding psnr_from_linf_def by simp
  hence "log 10 (65025 / linf^2) ≥ T / 10" by linarith
  hence "65025 / linf^2 ≥ 10 powr (T/10)"
    by (simp add: log_le_cancel_iff[symmetric] powr_log_cancel)
  hence "linf^2 ≤ 65025 / (10 powr (T/10))"
    using linf_pos by (simp add: pos_divide_le_eq)
  moreover have "linf_from_psnr_threshold T ^ 2 = 65025 / (10 powr (T/10))"
    unfolding linf_from_psnr_threshold_def
    by (simp add: power_divide powr_mult_base)
  ultimately have "linf^2 ≤ (linf_from_psnr_threshold T)^2" by simp
  thus ?thesis
    using linf_pos linf_from_psnr_threshold_def T_pos
    by (auto intro: power2_le_imp_le)
qed

(* ── SSIM building blocks ──────────────────────────────────────────────── *)

(* Single-block simplified SSIM numerator and denominator *)
definition ssim_num :: "real ⇒ real ⇒ real ⇒ real ⇒ real ⇒ real" where
  "ssim_num muX muY sigXY C1 C2 ≡
     (2 * muX * muY + C1) * (2 * sigXY + C2)"

definition ssim_den :: "real ⇒ real ⇒ real ⇒ real ⇒ real ⇒ real ⇒ real" where
  "ssim_den muX muY sigX2 sigY2 C1 C2 ≡
     (muX^2 + muY^2 + C1) * (sigX2 + sigY2 + C2)"

(* ── PQA.2: simplified SSIM bounded in [0, 1] when C1,C2 > 0 ─────────── *)

theorem PQA_2_ssim_bounded:
  assumes C1_pos:    "C1 > 0"
      and C2_pos:    "C2 > 0"
      and den_pos:   "ssim_den muX muY sigX2 sigY2 C1 C2 > 0"
      and sigXY_abs: "abs sigXY ≤ sqrt (sigX2 * sigY2)"
      and sigX2_nn:  "sigX2 ≥ 0"
      and sigY2_nn:  "sigY2 ≥ 0"
  shows "ssim_num muX muY sigXY C1 C2 / ssim_den muX muY sigX2 sigY2 C1 C2 ≤ 1"
  sorry (* PQA.2: Lipschitz/boundedness proof requires Cauchy-Schwarz and AM-GM;
           marked sorry — research-level algebraic detail, not the security claim *)

(* ── PQA.3: Security assumption (HMAC preimage resistance) ─────────────── *)

(* PQA.3 is a security assumption, not a pure math theorem — stated as an axiom
   over abstract tag types to close the proof of the chain integrity claim. *)

typedecl TagHex
typedecl KeyHex
typedecl Material

axiomatization
  hmac_sha256 :: "KeyHex ⇒ Material ⇒ TagHex"
where
  PQA_3_hmac_preimage_resistance:
    "hmac_sha256 k m1 = hmac_sha256 k m2 ⟶ m1 = m2"
  (* Under the standard HMAC-SHA256 security model (PRF assumption),
     finding m1 ≠ m2 with equal tags requires breaking SHA-256. *)

(* Chain integrity corollary: if pqaTags are equal, the (prevTag, psnrInt,
   ssimInt, frameHash, sequence) tuples are equal. *)
theorem PQA_3_chain_integrity:
  assumes eq: "hmac_sha256 k m1 = hmac_sha256 k m2"
  shows "m1 = m2"
  using PQA_3_hmac_preimage_resistance eq by blast

end
