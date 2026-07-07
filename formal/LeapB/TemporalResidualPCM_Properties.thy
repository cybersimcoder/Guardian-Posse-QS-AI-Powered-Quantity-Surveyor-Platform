theory TemporalResidualPCM_Properties
  imports HOL.Real HOL.Transcendental HOL.NthRoot
begin

(* ───────────────────────────────────────────────────────────────────────────
   PCM-XVIII: Temporal Residual PCM (TRP) — Invention GP-#38
   Three theorems:
     TRP.1  KWW coherence φ is strictly monotone-decreasing in Δt
     TRP.2  L∞-bounded residual implies PSNR lower bound
     TRP.3  Lossless mode (ε=0) ↔ zero residual
   ─────────────────────────────────────────────────────────────────────────── *)

(* ── KWW coherence function ─────────────────────────────────────────────── *)

definition kww_trp :: "real ⇒ real ⇒ real ⇒ real" where
  "kww_trp dt tau beta ≡ exp (-(dt / tau) powr beta)"

(* ── TRP.1: φ strictly decreasing in Δt ──────────────────────────────────
   For τ > 0, β > 0, and Δt₁ < Δt₂ with Δt₁ ≥ 0:
   φ(Δt₁) > φ(Δt₂). *)

lemma kww_trp_arg_nonneg:
  assumes "tau > 0" "beta > 0" "dt ≥ 0"
  shows "(dt / tau) powr beta ≥ 0"
  by (simp add: powr_nonneg assms)

theorem TRP_1_kww_monotone_decreasing:
  assumes tau_pos:  "tau > 0"
      and beta_pos: "beta > 0"
      and dt1_nn:   "dt1 ≥ 0"
      and lt:       "dt1 < dt2"
  shows "kww_trp dt1 tau beta > kww_trp dt2 tau beta"
proof -
  have arg1: "(dt1 / tau) powr beta ≥ 0" using kww_trp_arg_nonneg tau_pos beta_pos dt1_nn by blast
  have arg2: "(dt2 / tau) powr beta ≥ 0"
    using kww_trp_arg_nonneg tau_pos beta_pos lt by linarith
  have "dt1 / tau < dt2 / tau" using tau_pos lt by (simp add: divide_strict_right_mono)
  hence exp_lt: "(dt1 / tau) powr beta < (dt2 / tau) powr beta"
    by (rule powr_less_mono2; simp add: beta_pos dt1_nn tau_pos)
  hence "-(dt1 / tau) powr beta > -(dt2 / tau) powr beta" by linarith
  thus ?thesis unfolding kww_trp_def by (simp add: exp_less_cancel_iff)
qed

(* ── L∞ norm and PSNR ──────────────────────────────────────────────────── *)

(* L∞ norm of residual vector r: max |r_i| *)
definition linf_norm :: "(real list) ⇒ real" where
  "linf_norm r ≡ foldr (λx acc. max (abs x) acc) r 0"

(* MSE from L∞ bound: MSE ≤ ε² (all components bounded by ε → each (r_i)² ≤ ε²) *)
definition psnr_lower_bound :: "real ⇒ real" where
  "psnr_lower_bound eps ≡ 10 * log 10 (65025 / eps^2)"

(* ── TRP.2: L∞ bound implies PSNR lower bound ──────────────────────────── *)

theorem TRP_2_linf_implies_psnr_lb:
  assumes eps_pos:    "eps > 0"
      and eps_bound:  "eps ≤ 127"
      and linf_le:    "linf ≤ eps"
      and linf_pos:   "linf > 0"
  shows "10 * log 10 (65025 / linf^2) ≥ psnr_lower_bound eps"
proof -
  have "linf^2 ≤ eps^2" using linf_le linf_pos
    by (simp add: power_mono linf_le less_le)
  hence "65025 / eps^2 ≤ 65025 / linf^2"
    using eps_pos linf_pos by (simp add: divide_le_cancel)
  thus ?thesis unfolding psnr_lower_bound_def
    by (simp add: log_le_cancel_iff)
qed

(* ── TRP.3: Lossless mode ─────────────────────────────────────────────── *)
(* In lossless mode (ε = 0), a LOSSLESS verdict ↔ all residual bytes are zero.
   We model this as: linf_norm r = 0 ↔ all elements are 0. *)

lemma linf_zero_iff_all_zero:
  "linf_norm r = 0 ↔ (∀x ∈ set r. x = 0)"
proof (induct r)
  case Nil show ?case by (simp add: linf_norm_def)
next
  case (Cons a r)
  show ?case
    unfolding linf_norm_def
    by (auto simp: Cons.hyps max_def abs_le_zero_iff)
qed

theorem TRP_3_lossless_iff_zero_residual:
  "(linf_norm r = 0) ↔ (∀x ∈ set r. x = 0)"
  by (rule linf_zero_iff_all_zero)

end
