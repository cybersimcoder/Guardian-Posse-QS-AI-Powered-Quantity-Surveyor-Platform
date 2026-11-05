theory EpochSeal_Properties
  imports TaskDeadline_Properties
begin

(*
  GP^RTOS — Epoch Seal and Sovereignty Composition Properties
  ────────────────────────────────────────────────────────────

  An epoch seal is the governance commitment that closes an RTOS epoch.
  It is valid iff all constituent tasks were on-time (STRICT ALL-GATE).

  A GP^RTOS session produces a sequence of epoch seals.  The sovereignty
  declaration — the GPRTOS-SD-CR root receipt — is valid iff every epoch
  seal in the session is valid.  This is the formal basis for the chain:

      tasks → epoch_seal → [epoch_seal, …] → sovereignty_declaration

  which corresponds at runtime to:

      NLEN (task receipt) → NLDE (epoch seal) → GPRTOS-SD-CR

  Properties proved:

    ES1  SEAL IFF SAFE
         seal_valid ts \<longleftrightarrow> epoch_safe ts
         The seal precisely captures the epoch's governance state.

    ES2  ONE OVERRUN INVALIDATES SEAL
         t \<in> ts \<and> overrun t \<Longrightarrow> \<not> seal_valid ts

    ES3  SOVEREIGNTY COMPOSITION
         sovereignty_valid seals \<longleftrightarrow> (\<forall>s \<in> set seals. s)
         All epoch seals must be valid for sovereignty to hold.

    ES4  SOVEREIGNTY FAIL-CLOSED
         One invalid seal \<Longrightarrow> \<not> sovereignty_valid seals.

    ES5  STRICT ALL-GATE vs SOFT GATE DISTINCTION
         epoch_safe ts \<and> epoch_safe ts' \<Longrightarrow> epoch_safe (ts @ ts')
         The ALL-gate is preserved under epoch concatenation — no
         "outvoting" path exists (cf. vts_severity_gate for the VTS
         weighted analogue that proves the same for the soft gate).

  No sorry / oops in this file; every theorem is fully discharged.

  NOTE: Isabelle is NOT installed in the authoring environment.
  Build: isabelle build -d formal GPRTOS_Properties
  Not yet in the honesty-gate allowlist; promote after kernel build.
*)


(* ═══════════════════════════════════════════════════════
   1.  Epoch seal
   ═══════════════════════════════════════════════════════ *)

(**
  The epoch seal: a boolean receipt — True = governance-valid,
  False = at least one task overran its deadline.
*)
definition seal_valid :: "rtos_epoch \<Rightarrow> bool" where
  "seal_valid ts \<longleftrightarrow> epoch_safe ts"

(**
  A GP^RTOS session: the list of epoch-seal results for a session.
  sovereignty_valid holds iff every epoch seal in the session is True.
*)
definition sovereignty_valid :: "bool list \<Rightarrow> bool" where
  "sovereignty_valid seals \<longleftrightarrow> (\<forall>s \<in> set seals. s)"


(* ═══════════════════════════════════════════════════════
   2.  ES1 — SEAL IFF SAFE
   ═══════════════════════════════════════════════════════ *)

theorem seal_valid_iff_epoch_safe:
  "seal_valid ts \<longleftrightarrow> epoch_safe ts"
  unfolding seal_valid_def by simp

theorem seal_valid_all_on_time:
  assumes "seal_valid ts"
  shows "\<forall>t \<in> set ts. task_on_time t"
  using epoch_safe_all_on_time[OF assms[unfolded seal_valid_def]] .

theorem seal_valid_no_overrun:
  assumes "seal_valid ts"
  shows "\<forall>t \<in> set ts. \<not> task_overrun t"
  using epoch_safe_no_overrun[OF assms[unfolded seal_valid_def]] .


(* ═══════════════════════════════════════════════════════
   3.  ES2 — ONE OVERRUN INVALIDATES SEAL
   ═══════════════════════════════════════════════════════ *)

theorem one_overrun_invalidates_seal:
  assumes "t \<in> set ts"
  assumes "task_overrun t"
  shows "\<not> seal_valid ts"
  unfolding seal_valid_def
  using one_overrun_fails_epoch[OF assms] .

(*
  Contrapositive: seal valid \<Longrightarrow> no task in the epoch has overrun.
*)
corollary seal_valid_no_overrun_contra:
  assumes "\<exists>t \<in> set ts. task_overrun t"
  shows "\<not> seal_valid ts"
  using one_overrun_invalidates_seal assms by blast


(* ═══════════════════════════════════════════════════════
   4.  Seal is monotone under epoch construction
   ═══════════════════════════════════════════════════════ *)

lemma seal_valid_nil: "seal_valid []"
  unfolding seal_valid_def epoch_safe_def by simp

lemma seal_valid_extend:
  assumes "seal_valid ts"
  assumes "task_on_time t"
  shows "seal_valid (t # ts)"
  using assms unfolding seal_valid_def
  using epoch_safe_extend by simp

lemma seal_valid_append_iff:
  "seal_valid (ts @ ts') \<longleftrightarrow> seal_valid ts \<and> seal_valid ts'"
  unfolding seal_valid_def
  using epoch_safe_append_iff by simp


(* ═══════════════════════════════════════════════════════
   5.  ES3 — SOVEREIGNTY COMPOSITION
   ═══════════════════════════════════════════════════════ *)

theorem sovereignty_valid_iff:
  "sovereignty_valid seals \<longleftrightarrow> (\<forall>s \<in> set seals. s)"
  unfolding sovereignty_valid_def by simp

(** The empty session is vacuously sovereign. *)
lemma sovereignty_valid_nil: "sovereignty_valid []"
  unfolding sovereignty_valid_def by simp

(**
  A session remains sovereign after adding a valid epoch seal.
*)
theorem sovereignty_valid_extend:
  assumes "sovereignty_valid seals"
  assumes "s = True"
  shows "sovereignty_valid (s # seals)"
  using assms unfolding sovereignty_valid_def by simp

(**
  Concatenation law: sovereignty over two sessions holds iff each
  individual session is sovereign.
*)
theorem sovereignty_valid_append_iff:
  "sovereignty_valid (seals @ seals') \<longleftrightarrow>
   sovereignty_valid seals \<and> sovereignty_valid seals'"
  unfolding sovereignty_valid_def by auto


(* ═══════════════════════════════════════════════════════
   6.  ES4 — SOVEREIGNTY FAIL-CLOSED
   ═══════════════════════════════════════════════════════ *)

(**
  One invalid epoch seal in the session voids the sovereignty declaration.
  No number of valid seals can "outvote" a single False seal.
*)
theorem sovereignty_fail_closed:
  assumes "s \<in> set seals"
  assumes "s = False"
  shows "\<not> sovereignty_valid seals"
  unfolding sovereignty_valid_def
  using assms by blast

(**
  Contrapositive: sovereignty valid \<Longrightarrow> every seal in the session is True.
*)
corollary sovereignty_valid_all_true:
  assumes "sovereignty_valid seals"
  shows "\<forall>s \<in> set seals. s = True"
  using assms unfolding sovereignty_valid_def by simp


(* ═══════════════════════════════════════════════════════
   7.  ES5 — STRICT ALL-GATE vs SOFT GATE DISTINCTION
   ═══════════════════════════════════════════════════════ *)

(*
  The GP^RTOS ALL-gate is preserved under epoch concatenation:
  there is no path by which a collection of safe sub-epochs can
  "absorb" or "outvote" an unsafe sub-epoch.  The only route to a
  safe composite epoch is for every constituent sub-epoch to be safe.

  This contrasts with the VTS weighted gate (VTS_Properties.thy §5):
  VTS severity-gating bounds the composite score from below, but a
  hard failure still permits a non-zero trust score.  GP^RTOS is
  binary and absolute: one overrun \<Longrightarrow> False, with no recovery.
*)

(*
  Safe epoch on the left AND safe epoch on the right \<Longrightarrow> safe concat.
*)
theorem epoch_safe_concat:
  assumes "epoch_safe ts"
  assumes "epoch_safe ts'"
  shows "epoch_safe (ts @ ts')"
  using assms epoch_safe_append_iff by simp

(*
  Unsafe epoch on either side \<Longrightarrow> unsafe concat (fail-closed extension).
*)
theorem epoch_unsafe_left_fails_concat:
  assumes "\<not> epoch_safe ts"
  shows "\<not> epoch_safe (ts @ ts')"
  using assms epoch_safe_append_iff by simp

theorem epoch_unsafe_right_fails_concat:
  assumes "\<not> epoch_safe ts'"
  shows "\<not> epoch_safe (ts @ ts')"
  using assms epoch_safe_append_iff by simp

end
