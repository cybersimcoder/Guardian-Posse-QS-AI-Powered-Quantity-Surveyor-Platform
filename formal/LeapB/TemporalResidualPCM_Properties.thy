theory TemporalResidualPCM_Properties
  imports HOL.Real HOL.Transcendental HOL.NthRoot
begin

(* ───────────────────────────────────────────────────────────────────────────
   PCM-XVIII: Temporal Residual PCM (TRP) — Invention GP-#38
   Three theorems:
     TRP.1  KWW coherence is strictly monotone-decreasing in delta-t
     TRP.2  PSNR expression is bounded below for positive linf <= eps <= 127
     TRP.3  Lossless mode (eps=0) iff zero residual
   ─────────────────────────────────────────────────────────────────────────── *)

(* ── KWW coherence function ─────────────────────────────────────────────── *)

definition kww_trp :: "real \<Rightarrow> real \<Rightarrow> real \<Rightarrow> real" where
  "kww_trp dt tau beta \<equiv> exp (-((dt / tau) powr beta))"

(* ── TRP.1: coherence strictly decreasing in delta-t ──────────────────────
   For tau > 0, beta > 0, and dt1 < dt2 with dt1 >= 0:
   coherence(dt1) > coherence(dt2). *)

lemma kww_trp_arg_nonneg:
  fixes dt tau beta :: real
  assumes "tau > 0" "beta > 0" "dt \<ge> 0"
  shows "(dt / tau) powr beta \<ge> 0"
  using assms by (auto simp: powr_def)

theorem TRP_1_kww_monotone_decreasing:
  assumes tau_pos:  "tau > 0"
      and beta_pos: "beta > 0"
      and dt1_nn:   "dt1 \<ge> 0"
      and lt:       "dt1 < dt2"
  shows "kww_trp dt1 tau beta > kww_trp dt2 tau beta"
proof -
  have arg1: "(dt1 / tau) powr beta \<ge> 0" using kww_trp_arg_nonneg tau_pos beta_pos dt1_nn by blast
  have dt2_nn: "dt2 \<ge> 0" using dt1_nn lt by linarith
  have arg2: "(dt2 / tau) powr beta \<ge> 0"
    using kww_trp_arg_nonneg[OF tau_pos beta_pos dt2_nn] .
  have base_lt: "dt1 / tau < dt2 / tau"
    using tau_pos lt by (simp add: divide_strict_right_mono)
  hence exp_lt: "(dt1 / tau) powr beta < (dt2 / tau) powr beta"
  proof -
    have base_nn: "0 \<le> dt1 / tau" using dt1_nn tau_pos by simp
    from powr_less_mono2[OF beta_pos base_nn base_lt] show ?thesis .
  qed
  hence "-((dt1 / tau) powr beta) > -((dt2 / tau) powr beta)" by linarith
  thus ?thesis unfolding kww_trp_def by (simp add: exp_less_cancel_iff)
qed

(* ── L∞ norm and PSNR ──────────────────────────────────────────────────── *)

(* L∞ norm of residual vector r: max |r_i| *)
fun linf_norm :: "(real list) \<Rightarrow> real" where
  "linf_norm [] = 0"
| "linf_norm (x # xs) = max (abs x) (linf_norm xs)"

lemma linf_norm_nonneg: "0 \<le> linf_norm r"
  by (induct r) (auto simp: max_def)

(* MSE from Linf bound: MSE <= eps^2 (all components bounded by eps imply
   each residual square is <= eps^2). *)
definition psnr_lower_bound :: "real \<Rightarrow> real" where
  "psnr_lower_bound eps \<equiv> 10 * log 10 (65025 / eps^2)"

(* ── TRP.2: modeled PSNR expression lower bound ────────────────────────── *)

theorem TRP_2_linf_implies_psnr_lb:
  assumes eps_pos:    "eps > 0"
      and eps_bound:  "eps \<le> 127"
      and linf_le:    "linf \<le> eps"
      and linf_pos:   "linf > 0"
  shows "10 * log 10 (65025 / linf^2) \<ge> psnr_lower_bound eps"
proof -
  have squared_order: "linf^2 \<le> eps^2"
    using power_mono[OF linf_le] linf_pos by simp
  have "65025 / eps^2 \<le> 65025 / linf^2"
    by (rule divide_left_mono[OF squared_order]) (use eps_pos linf_pos in auto)
  moreover have eps_arg_pos: "0 < 65025 / eps^2"
    using eps_pos by (simp add: divide_pos_pos)
  moreover have linf_arg_pos: "0 < 65025 / linf^2"
    using linf_pos by (simp add: divide_pos_pos)
  ultimately have log_order:
    "log 10 (65025 / eps^2) \<le> log 10 (65025 / linf^2)"
    by (simp add: log_le_cancel_iff)
  then show ?thesis unfolding psnr_lower_bound_def by linarith
qed

(* ── TRP.3: Lossless mode ─────────────────────────────────────────────── *)
(* In lossless mode (eps = 0), a LOSSLESS verdict iff all residual bytes are
   zero. We model this as: linf_norm r = 0 iff all elements are 0. *)

lemma linf_zero_iff_all_zero:
  "linf_norm r = 0 \<longleftrightarrow> (\<forall>x \<in> set r. x = 0)"
proof (induct r rule: list.induct)
  case Nil show ?case by simp
next
  case (Cons a r)
  have tail_nonneg: "0 \<le> linf_norm r" by (rule linf_norm_nonneg)
  show ?case using Cons.hyps tail_nonneg
    by (auto simp: max_def abs_le_zero_iff)
qed

theorem TRP_3_lossless_iff_zero_residual:
  "(linf_norm r = 0) \<longleftrightarrow> (\<forall>x \<in> set r. x = 0)"
  by (rule linf_zero_iff_all_zero)

end
