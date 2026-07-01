theory AttestationAlgebra_Properties
  imports VTS_Properties
begin

(*
  Attestation Composition Algebra — Isabelle/HOL properties (Invention #28).

  Portfolio-unifying construction.  Inventions #01–#27 each emit an evidence
  *receipt*: a content-addressable object carrying a value, a formal (worst-case)
  bound, a weight, a hash, and a proof-obligation identifier.  This theory
  formalizes the deterministic COMPOSITION of such receipts and proves that the
  composition operator ⊕ behaves as a bound-carrying commutative monoid whose
  aggregate score:

    (A1) is ORDER- and GROUPING-INDEPENDENT  (associative + commutative + identity)
    (A2) is RE-DERIVABLE OFFLINE from the leaves, independent of the Merkle
         fold-tree shape (homomorphism agg (xs @ ys) = agg xs ⊕ agg ys)
    (A3) enforces NO-LAUNDERING of a hard failure under composition — a single
         floored receipt caps the composite regardless of how many passing
         receipts are added (lifts the VTS severity-gate, Invention #05/#02, to
         composition)
    (A4) PRESERVES the adversarial-verifier duality of Invention #06 under an
         arbitrary passing context.

  The composition is expressed over the SAME log-domain accumulator that the
  machine-checked VeriGate Trust Score (VTS) combiner uses (VTS_Properties):

      accumulator  (S, W) = ( Σ wᵢ·ln rᵢ ,  Σ wᵢ )
      a ⊕ b       = ( S_a + S_b , W_a + W_b )        (componentwise +)
      score (S,W) = ( if W > 0 then exp (S / W) else 1 )

  so that  score (agg wr) = vts wr  and every property below reduces to the
  already-proved VTS lemmas.  A receipt's "value" is its reliability r; its
  "formal bound" is the ε_hard floor enforced by wr_valid (eps ≤ r); the hash
  and proof-obligation identifier are the content-address / obligation label of
  the receipt and are structural (SHA-256 is a classical primitive and is NOT a
  claimed element of the algebra — see the disclosure).

  ── VERIFICATION STATUS (read this) ──────────────────────────────────────────
  This theory is written to be sorry-free and mirrors, almost mechanically, the
  proof idioms of the machine-checked VTS_Properties (same session lineage).
  It was NOT kernel-checked in the environment that authored it (Isabelle ~1.5–2
  GB was removed from this project's Nix image to keep the deployment under the
  8 GiB Autoscale limit — see scripts/src/check-formal-proofs.ts).  It therefore
  ships in its own Isabelle session (`VeriGate_Composition`, see formal/ROOT)
  that INHERITS the sorry-free `VeriGate_Trust` image, and is DELIBERATELY NOT
  YET added to the gated honesty allowlist (SESSIONS / HONESTY_THEORIES in
  scripts/src/check-formal-proofs.ts).

  WHAT *IS* MACHINE-CHECKED IN-ENVIRONMENT.  The FIRST-ORDER ARITHMETIC CORE of
  the four properties below is independently machine-checked here by the Z3 SMT
  solver (unsat-of-negation) — see scripts/src/check-smt-proofs.ts, run
  `pnpm --filter @workspace/scripts run proofs:smt`:
    • A1  oplus_assoc / oplus_commute / oplus_id_*  (the ⊕ commutative-monoid
          laws over the (S,W) accumulator) and accumulator-level order/grouping
          independence;
    • A3  the no-laundering bound/sign inequalities (a non-positive contribution
          keeps the accumulator ≤ the floored bound; division by a positive
          total weight preserves the bound and its strictly-negative sign);
    • A4  the duality strict-ordering step (dividing a strictly-ordered pair of
          negative numerators by a common positive denominator preserves order).
  NOT covered by SMT (reported as such by the gate): (1) the transcendental
  exp/ln monotonicity and sign facts — assumed as explicit background, not
  re-proved; (2) the INDUCTIVE list-level results (agg_append for all lists,
  wln_sum_nonpos, merkle_fold_shape_independent) — these remain for the Isabelle
  kernel.

  Therefore describe these theorems as "arithmetic core machine-checked by SMT
  (Z3); full inductive theory formalized, pending independent Isabelle kernel
  confirmation" — NEVER as unqualified "machine-checked" — until this file is
  built by a standard Isabelle/HOL install
  (`isabelle build -d formal VeriGate_Composition`) and then promoted into the
  gated allowlist.  The patent disclosure (patent-filing/inventions/28-*.md)
  states this same status.
*)

(* ───────────────────────────────────────────────────
   1.  Composition accumulator and operator
   ─────────────────────────────────────────────────── *)

(** The aggregatable content of a receipt bundle: (S, W) = (Σ w·ln r, Σ w). *)
definition agg :: "wr_pair list \<Rightarrow> real \<times> real" where
  "agg wr = (wln_sum wr, w_total wr)"

(** The composition operator ⊕ : componentwise addition of accumulators. *)
definition oplus :: "(real \<times> real) \<Rightarrow> (real \<times> real) \<Rightarrow> (real \<times> real)" where
  "oplus a b = (fst a + fst b, snd a + snd b)"

(** Identity element of the monoid: the empty accumulator. *)
definition acc_id :: "real \<times> real" where
  "acc_id = (0, 0)"

(** The score read off an accumulator; agrees with vts on aggregated lists. *)
definition score :: "(real \<times> real) \<Rightarrow> real" where
  "score a = (if snd a > 0 then exp (fst a / snd a) else 1)"

(** score of an aggregated list is exactly the VTS score. *)
lemma score_agg: "score (agg wr) = vts wr"
  by (simp add: score_def agg_def vts_def)


(* ───────────────────────────────────────────────────
   2.  A1 — ⊕ is a commutative monoid (order/grouping independence)
   ─────────────────────────────────────────────────── *)

lemma oplus_assoc: "oplus (oplus a b) c = oplus a (oplus b c)"
  by (simp add: oplus_def add.assoc)

lemma oplus_commute: "oplus a b = oplus b a"
  by (simp add: oplus_def add.commute)

lemma oplus_id_left: "oplus acc_id a = a"
  by (simp add: oplus_def acc_id_def)

lemma oplus_id_right: "oplus a acc_id = a"
  by (simp add: oplus_def acc_id_def)


(* ───────────────────────────────────────────────────
   3.  A2 — homomorphism + Merkle fold-shape independence
   ─────────────────────────────────────────────────── *)

lemma wln_sum_append: "wln_sum (xs @ ys) = wln_sum xs + wln_sum ys"
  by (simp add: wln_sum_def)

lemma w_total_append: "w_total (xs @ ys) = w_total xs + w_total ys"
  by (simp add: w_total_def)

(** agg is a monoid homomorphism from (list, @) to (accumulator, ⊕). *)
theorem agg_append: "agg (xs @ ys) = oplus (agg xs) (agg ys)"
  by (simp add: agg_def oplus_def wln_sum_append w_total_append)

lemma agg_Nil: "agg [] = acc_id"
  by (simp add: agg_def acc_id_def wln_sum_def w_total_def)

(**
  Merkle fold-shape independence: combining two subtrees' accumulators with ⊕
  yields exactly the score of the flat concatenation of their leaves.  With
  oplus_assoc / oplus_commute this extends to any binary fold-tree over the
  same multiset of leaves, so the aggregate score is re-derivable offline from
  the leaves regardless of the order or grouping in which subtrees are combined.
*)
corollary merkle_fold_shape_independent:
  "score (oplus (agg xs) (agg ys)) = vts (xs @ ys)"
  by (simp add: agg_append[symmetric] score_agg)

(**
  Adjacent-swap invariance of the accumulator.  Since every permutation is a
  composition of adjacent transpositions, this establishes that agg — and hence
  the score — depends only on the multiset of receipts, not their order (A1).
*)
lemma agg_swap: "agg (a # b # rest) = agg (b # a # rest)"
  by (simp add: agg_def wln_sum_def w_total_def case_prod_beta add.left_commute)

corollary vts_order_independent: "vts (a # b # rest) = vts (b # a # rest)"
  by (metis score_agg agg_swap)


(* ───────────────────────────────────────────────────
   4.  A3 — no-laundering: a floored receipt caps the composite
   ─────────────────────────────────────────────────── *)

(**
  A single hard-failed receipt (w_h, eps) — value pinned to the ε_hard floor —
  bounds the composite score by exp(w_h·ln eps / W) for ANY valid bundle of
  further receipts, no matter how many pass.  A number of passing receipts can
  never "outvote" / launder away a floored one.  This lifts vts_severity_gate
  (Invention #05/#02) from a single VTS computation to the composition operator.
*)
theorem no_laundering:
  assumes rest_valid: "wr_valid rest eps"
  assumes eps: "0 < eps" "eps \<le> 1"
  assumes wh: "0 < w_h"
  shows "vts ((w_h, eps) # rest) \<le> exp (w_h * ln eps / w_total ((w_h, eps) # rest))"
proof -
  let ?W = "w_total ((w_h, eps) # rest)"
  have Wr_pos: "w_total rest > 0" using w_total_pos[OF rest_valid] .
  have W_eq: "?W = w_h + w_total rest" by (simp add: w_total_def)
  have W_pos: "?W > 0" using wh Wr_pos W_eq by linarith
  have s_eq: "wln_sum ((w_h, eps) # rest) = w_h * ln eps + wln_sum rest"
    by (simp add: wln_sum_def)
  have s_le: "wln_sum ((w_h, eps) # rest) \<le> w_h * ln eps"
    using wln_sum_nonpos[OF rest_valid] s_eq by linarith
  then have "wln_sum ((w_h, eps) # rest) / ?W \<le> w_h * ln eps / ?W"
    using W_pos by (simp add: divide_right_mono)
  then have "exp (wln_sum ((w_h, eps) # rest) / ?W) \<le> exp (w_h * ln eps / ?W)"
    by (simp add: exp_le_cancel_iff)
  then show ?thesis
    unfolding vts_def using W_pos by simp
qed

(**
  Strict form: when the failure is below full trust (eps < 1) the composite is
  strictly below 1 — a floored receipt can never be laundered up to a clean pass.
*)
corollary no_laundering_strict:
  assumes rest_valid: "wr_valid rest eps"
  assumes eps: "0 < eps" "eps < 1"
  assumes wh: "0 < w_h"
  shows "vts ((w_h, eps) # rest) < 1"
proof -
  let ?W = "w_total ((w_h, eps) # rest)"
  have le1: "eps \<le> 1" using eps(2) by simp
  have Wr_pos: "w_total rest > 0" using w_total_pos[OF rest_valid] .
  have W_pos: "?W > 0" using wh Wr_pos by (simp add: w_total_def)
  have lneg: "ln eps < 0" using eps by (simp add: ln_less_zero)
  have num: "w_h * ln eps < 0" using mult_pos_neg[OF wh lneg] by simp
  have "w_h * ln eps / ?W < 0" using divide_neg_pos[OF num W_pos] by simp
  then have "exp (w_h * ln eps / ?W) < 1" by (simp add: exp_less_one_iff)
  then show ?thesis using no_laundering[OF rest_valid eps(1) le1 wh] by linarith
qed


(* ───────────────────────────────────────────────────
   5.  A4 — adversarial-verifier duality preserved under composition
   ─────────────────────────────────────────────────── *)

(**
  Invention #06's duality (highest-weight failing check is simultaneously the
  adversary's optimal target and the verifier's highest-value fix) is STABLE
  under composition with an arbitrary passing context: embedding the two
  candidate failures inside any all-passing context `ctx` preserves the strict
  ordering.  Failing the higher-weight receipt still yields the strictly lower
  composite score.
*)
theorem dual_stable_under_context:
  assumes eps: "0 < eps" "eps < 1"
  assumes ws: "0 < w1" "0 < w2" "w1 < w2"
  assumes ctx: "\<forall>(w, r) \<in> set ctx. w > 0 \<and> r = 1"
  assumes wt: "w_total ctx = Wc" "Wc \<ge> 0"
  shows "vts ((w2, eps) # (w1, 1) # ctx) < vts ((w1, eps) # (w2, 1) # ctx)"
proof -
  have le1: "eps \<le> 1" using eps(2) by simp
  have rest2: "\<forall>(w, r) \<in> set ((w1, 1) # ctx). w > 0 \<and> r = 1"
    using ws(1) ctx by auto
  have wt2: "w_total ((w1, 1) # ctx) = w1 + Wc"
    using wt(1) by (simp add: w_total_def)
  have nn2: "w1 + Wc \<ge> 0" using ws(1) wt(2) by linarith
  have V2: "vts ((w2, eps) # (w1, 1) # ctx) = exp (w2 * ln eps / (w2 + (w1 + Wc)))"
    using vts_severity_gate[OF eps(1) le1 ws(2) rest2 wt2 nn2] .
  have rest1: "\<forall>(w, r) \<in> set ((w2, 1) # ctx). w > 0 \<and> r = 1"
    using ws(2) ctx by auto
  have wt1: "w_total ((w2, 1) # ctx) = w2 + Wc"
    using wt(1) by (simp add: w_total_def)
  have nn1: "w2 + Wc \<ge> 0" using ws(2) wt(2) by linarith
  have V1: "vts ((w1, eps) # (w2, 1) # ctx) = exp (w1 * ln eps / (w1 + (w2 + Wc)))"
    using vts_severity_gate[OF eps(1) le1 ws(1) rest1 wt1 nn1] .
  have lneg: "ln eps < 0" using eps by (simp add: ln_less_zero)
  have den: "w1 + w2 + Wc > 0" using ws wt(2) by linarith
  have "w2 * ln eps < w1 * ln eps"
    using mult_strict_right_mono_neg[OF ws(3) lneg] by simp
  then have "w2 * ln eps / (w1 + w2 + Wc) < w1 * ln eps / (w1 + w2 + Wc)"
    using divide_strict_right_mono[OF _ den] by blast
  then have "exp (w2 * ln eps / (w1 + w2 + Wc)) < exp (w1 * ln eps / (w1 + w2 + Wc))"
    by (simp add: exp_less_cancel_iff)
  then show ?thesis
    unfolding V2 V1 by (simp add: ac_simps)
qed

(*
  Summary.  Sections 2–5 establish that ⊕ makes attestation receipts a
  bound-carrying commutative monoid: aggregation is order/grouping independent
  and offline re-derivable (A1/A2), a floored receipt cannot be laundered by
  composition (A3, lifting the VTS severity-gate to the operator), and the
  adversarial-verifier duality of Invention #06 survives composition with any
  passing context (A4).  This is the deterministic-math core of Invention #28.
  See patent-filing/inventions/28-attestation-composition-algebra.md.
*)

end
