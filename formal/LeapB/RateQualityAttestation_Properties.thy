theory RateQualityAttestation_Properties
  imports HOL.Real HOL.Transcendental
begin

(* ───────────────────────────────────────────────────────────────────────────
   PCM-XX: Rate-Quality Attestation (RQA) — Invention GP-#40
   Three theorems:
     RQA.1  Changing compressedBytes changes compressionRatio (determinism)
     RQA.2  PSNR floor is antitone in compressionRatio (rate-distortion ordering)
     RQA.3  HMAC chain tag changes when any HMAC input changes (preimage)
   ─────────────────────────────────────────────────────────────────────────── *)

(* ── Compression ratio ───────────────────────────────────────────────────── *)

definition compression_ratio :: "real ⇒ real ⇒ real" where
  "compression_ratio rawBytes compressedBytes ≡
     if compressedBytes > 0 then rawBytes / compressedBytes else 0"

(* ── RQA.1: ratio is determined by (rawBytes, compressedBytes) ─────────── *)

theorem RQA_1_ratio_deterministic:
  assumes "compressedBytes1 > 0" "compressedBytes2 > 0" "rawBytes > 0"
      and eq: "compression_ratio rawBytes compressedBytes1 = compression_ratio rawBytes compressedBytes2"
  shows "compressedBytes1 = compressedBytes2"
proof -
  have "rawBytes / compressedBytes1 = rawBytes / compressedBytes2"
    using eq assms unfolding compression_ratio_def by simp
  thus ?thesis using assms by (simp add: divide_cancel_left)
qed

(* ── PSNR floor model ───────────────────────────────────────────────────── *)

(* Model: PSNR floor = f(ratio) for a given threshold T.
   We use f(r) = PSNR_max - k * log(r) — a standard rate-distortion approximation.
   The key property is antitonicity (monotone-decreasing). *)

definition psnr_floor_model :: "real ⇒ real ⇒ real ⇒ real" where
  "psnr_floor_model psnr_max k ratio ≡ psnr_max - k * log 2 ratio"

(* ── RQA.2: PSNR floor is antitone in ratio ─────────────────────────────── *)

theorem RQA_2_floor_antitone:
  assumes k_pos:  "k > 0"
      and r1_pos: "r1 > 1"
      and lt:     "r1 < r2"
  shows "psnr_floor_model psnr_max k r1 > psnr_floor_model psnr_max k r2"
proof -
  have "log 2 r1 < log 2 r2"
    using lt r1_pos by (simp add: log_less_cancel_iff)
  hence "k * log 2 r1 < k * log 2 r2" using k_pos by (simp add: mult_strict_left_mono)
  thus ?thesis unfolding psnr_floor_model_def by linarith
qed

(* ── RQA.3: Security assumption (HMAC) ─────────────────────────────────── *)

(* Same security axiom pattern as PQA.3 — distinct material → distinct tags
   under HMAC-SHA256 preimage resistance. *)
typedecl RqaMaterial

axiomatization
  rqa_hmac :: "nat ⇒ RqaMaterial ⇒ nat"
where
  RQA_3_hmac_preimage_resistance:
    "rqa_hmac k m1 = rqa_hmac k m2 ⟶ m1 = m2"

theorem RQA_3_chain_integrity:
  assumes "rqa_hmac k m1 = rqa_hmac k m2"
  shows "m1 = m2"
  using RQA_3_hmac_preimage_resistance assms by blast

end
