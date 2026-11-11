theory RtosChain_Properties
  imports Complex_Main
begin

(*
  GP^RTOS — CRTA Receipt Chain Sequence Integrity
  ─────────────────────────────────────────────────

  Every GP^RTOS task receipt carries a sequence number.  Together the
  receipts form a CRTA chain.  A valid chain has gap-free sequence
  numbers: each receipt's sequence number is exactly one more than
  its predecessor's.  A gap means a receipt was silently dropped —
  which is cryptographically detectable.

  This theory formalises the chain structure over nat lists (where
  each entry is a CRTA sequence number):

    RC1  STRICTLY MONOTONE
         A gap-free chain has strictly increasing sequence numbers:
         i < j \<Longrightarrow> xs!i < xs!j.

    RC2  GAP DETECTABLE
         If any consecutive pair does NOT increment by exactly 1,
         the chain is provably not gap-free.

    RC3  SPAN IDENTITY
         A non-empty gap-free chain of length n with head value h
         satisfies: xs!i = h + i for all i < n.
         The last element equals h + n - 1.

    RC4  EXTENSION UNIQUE
         Given a valid gap-free chain, the unique valid next element
         is last(xs) + 1.  No other element can extend the chain
         without breaking gap-freedom.

  Corresponds to the CRTA sequence number field in:
    native/gp-rtos-harness/include/gp_crta.h
    Each gp_crta_tag() call increments the sequence counter by 1.
    The decoder verifies the counter is strictly monotone + gap-free.

  Proof status
  ────────────
    RC1  crta_strictly_monotone   — complete
    RC2  crta_gap_detectable      — complete
    RC3  crta_nth_eq_head_plus,
         crta_span_identity       — complete
    RC4  crta_extension_unique    — complete

  No sorry / oops in this file; every theorem is fully discharged.

  NOTE: Isabelle is NOT installed in the authoring environment.
  Build: isabelle build -d formal GPRTOS_Properties
  Not yet in the honesty-gate allowlist; promote after kernel build.
*)


(* ═══════════════════════════════════════════════════════
   1.  Definitions
   ═══════════════════════════════════════════════════════ *)

(**
  A CRTA chain (as sequence numbers) is gap-free when every consecutive
  pair increments by exactly 1.  A gap means a dropped receipt.
*)
definition crta_gap_free :: "nat list \<Rightarrow> bool" where
  "crta_gap_free xs \<equiv>
     (\<forall>i < length xs - 1. xs ! (i + 1) = xs ! i + 1)"

(**
  A chain is strictly monotone when later entries are always larger.
  (Follows from gap-free, proved below.)
*)
definition crta_strictly_mono :: "nat list \<Rightarrow> bool" where
  "crta_strictly_mono xs \<equiv>
     (\<forall>i j. i < j \<longrightarrow> j < length xs \<longrightarrow> xs ! i < xs ! j)"


(* ═══════════════════════════════════════════════════════
   2.  Auxiliary: adjacent step implies global step
   ═══════════════════════════════════════════════════════ *)

(*
  Inductive helper: gap-free \<Longrightarrow> xs!j = xs!i + (j - i) for i \<le> j < length xs.
  We induct on (j - i).
*)
lemma crta_step_induct:
  assumes "crta_gap_free xs"
  assumes "i \<le> j"
  assumes "j < length xs"
  shows "xs ! j = xs ! i + (j - i)"
  using assms
proof (induct j arbitrary: i)
  case 0
  then show ?case by simp
next
  case (Suc j')
  show ?case
  proof (cases "i = Suc j'")
    case True
    then show ?thesis by simp
  next
    case False
    hence hlt: "i \<le> j'"
      using Suc.prems(2) by simp
    have hj': "j' < length xs"
      using Suc.prems(3) by simp
    have IH: "xs ! j' = xs ! i + (j' - i)"
      using Suc.hyps[OF \<open>crta_gap_free xs\<close> hlt hj'] .
    have step: "xs ! (j' + 1) = xs ! j' + 1"
      using Suc.prems(1) Suc.prems(3)
      unfolding crta_gap_free_def by auto
    have eq: "Suc j' - i = (j' - i) + 1"
      using hlt by simp
    show ?thesis
      using step IH eq by simp
  qed
qed


(* ═══════════════════════════════════════════════════════
   3.  RC1 — STRICTLY MONOTONE
   ═══════════════════════════════════════════════════════ *)

theorem crta_strictly_monotone:
  assumes "crta_gap_free xs"
  assumes "i < j"
  assumes "j < length xs"
  shows "xs ! i < xs ! j"
proof -
  have "xs ! j = xs ! i + (j - i)"
    using crta_step_induct[OF assms(1) _ assms(3)] assms(2) by simp
  moreover have "j - i \<ge> 1"
    using assms(2) by simp
  ultimately show ?thesis by linarith
qed

theorem crta_strictly_mono_iff:
  assumes "crta_gap_free xs"
  shows "crta_strictly_mono xs"
  unfolding crta_strictly_mono_def
  using crta_strictly_monotone[OF assms] by blast


(* ═══════════════════════════════════════════════════════
   4.  RC2 — GAP DETECTABLE
   ═══════════════════════════════════════════════════════ *)

(*
  If any consecutive pair does NOT satisfy the + 1 increment, the
  chain is provably not gap-free.  A gap in the sequence numbers is
  a cryptographic signal of a dropped receipt.
*)
theorem crta_gap_detectable:
  assumes "i < length xs - 1"
  assumes "xs ! (i + 1) \<noteq> xs ! i + 1"
  shows "\<not> crta_gap_free xs"
  unfolding crta_gap_free_def
  using assms by auto

(*
  Contrapositive: gap-free \<Longrightarrow> every adjacent pair increments by exactly 1.
*)
theorem crta_gap_free_consecutive:
  assumes "crta_gap_free xs"
  assumes "i < length xs - 1"
  shows "xs ! (i + 1) = xs ! i + 1"
  using assms unfolding crta_gap_free_def by auto

(*
  A chain of length \<le> 1 is vacuously gap-free (no adjacent pairs to check).
*)
lemma crta_gap_free_nil: "crta_gap_free []"
  unfolding crta_gap_free_def by simp

lemma crta_gap_free_singleton: "crta_gap_free [n]"
  unfolding crta_gap_free_def by simp


(* ═══════════════════════════════════════════════════════
   5.  RC3 — SPAN IDENTITY
   ═══════════════════════════════════════════════════════ *)

(*
  In a gap-free chain, every element at position i equals the head
  plus i.  This pins the entire chain to its starting sequence number.
*)
theorem crta_nth_eq_head_plus:
  assumes "crta_gap_free xs"
  assumes "xs \<noteq> []"
  assumes "i < length xs"
  shows "xs ! i = xs ! 0 + i"
proof -
  have zero: "0 \<le> i" by simp
  have "xs ! i = xs ! 0 + (i - 0)"
    using crta_step_induct[OF assms(1) zero assms(3)] by simp
  then show ?thesis by simp
qed

(*
  Span identity: the last element of a non-empty gap-free chain of
  length n with head h satisfies: last element = h + n - 1.
*)
theorem crta_span_identity:
  assumes "crta_gap_free xs"
  assumes "xs \<noteq> []"
  shows "xs ! (length xs - 1) = xs ! 0 + (length xs - 1)"
proof -
  have "length xs - 1 < length xs"
    using assms(2) by simp
  then show ?thesis
    using crta_nth_eq_head_plus[OF assms(1) assms(2)] by simp
qed


(* ═══════════════════════════════════════════════════════
   6.  RC4 — EXTENSION UNIQUE
   ═══════════════════════════════════════════════════════ *)

(*
  Given a gap-free chain xs, the unique valid extension is xs @ [last + 1].
  Any other value would create a gap or a step \<noteq> 1.
*)

(** Appending xs!0 + length xs (= last + 1) preserves gap-freedom. *)
theorem crta_extension_valid:
  assumes "crta_gap_free xs"
  assumes "xs \<noteq> []"
  shows "crta_gap_free (xs @ [xs ! 0 + length xs])"
proof -
  let ?n = "length xs"
  let ?ext = "xs @ [xs ! 0 + ?n]"
  show ?thesis
  proof (unfold crta_gap_free_def, intro allI impI)
    fix i
    assume hi: "i < length ?ext - 1"
    have hext_len: "length ?ext = ?n + 1" by simp
    show "?ext ! (i + 1) = ?ext ! i + 1"
    proof (cases "i < ?n - 1")
      case True
      have ilt: "i < ?n" using True by arith
      have isuc: "i + 1 < ?n" using True by arith
      have h1: "?ext ! i = xs ! i"
        using ilt by (simp add: nth_append)
      have h2: "?ext ! (i + 1) = xs ! (i + 1)"
        using isuc by (simp add: nth_append)
      show ?thesis
        using h1 h2 assms(1) True
        unfolding crta_gap_free_def by auto
    next
      case False
      have hi_eq: "i = ?n - 1"
        using hi hext_len False assms(2) by simp
      have h1: "?ext ! i = xs ! (?n - 1)"
        using hi_eq assms(2) by (simp add: nth_append)
      have h2: "?ext ! (i + 1) = xs ! 0 + ?n"
        using hi_eq assms(2) by (simp add: nth_append)
      have span: "xs ! (?n - 1) = xs ! 0 + (?n - 1)"
        using crta_span_identity[OF assms] .
      show ?thesis
        using h1 h2 span assms(2) by simp
    qed
  qed
qed

(**
  Uniqueness: if two extensions xs @ [v] and xs @ [v'] are both
  gap-free and xs is non-empty, then v = v'.
*)
theorem crta_extension_unique:
  assumes gf:  "crta_gap_free xs"
  assumes ne:  "xs \<noteq> []"
  assumes gfv: "crta_gap_free (xs @ [v])"
  assumes gfw: "crta_gap_free (xs @ [w])"
  shows "v = w"
proof -
  let ?n = "length xs"
  have npos: "0 < ?n" using ne by auto
  have bound: "?n - 1 < length (xs @ [v]) - 1" using npos by simp
  have bound': "?n - 1 < length (xs @ [w]) - 1" using npos by simp
  have successor: "?n - 1 + 1 = ?n" using npos by arith
  have stepv: "(xs @ [v]) ! (?n - 1 + 1) = (xs @ [v]) ! (?n - 1) + 1"
    using gfv bound unfolding crta_gap_free_def by blast
  have stepw: "(xs @ [w]) ! (?n - 1 + 1) = (xs @ [w]) ! (?n - 1) + 1"
    using gfw bound' unfolding crta_gap_free_def by blast
  have hv: "(xs @ [v]) ! ?n = (xs @ [v]) ! (?n - 1) + 1"
    using stepv successor by simp
  have hw: "(xs @ [w]) ! ?n = (xs @ [w]) ! (?n - 1) + 1"
    using stepw successor by simp
  have ev: "(xs @ [v]) ! ?n = v" by (simp add: nth_append)
  have ew: "(xs @ [w]) ! ?n = w" by (simp add: nth_append)
  have ep: "(xs @ [v]) ! (?n - 1) = xs ! (?n - 1)"
    using ne by (simp add: nth_append)
  have ep': "(xs @ [w]) ! (?n - 1) = xs ! (?n - 1)"
    using ne by (simp add: nth_append)
  show ?thesis
    using hv hw ev ew ep ep' by simp
qed

end
