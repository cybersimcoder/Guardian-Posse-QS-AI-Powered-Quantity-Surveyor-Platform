theory TaskDeadline_Properties
  imports Complex_Main
begin

(*
  GP^RTOS — Task Deadline and Fail-Closed Properties
  ────────────────────────────────────────────────────

  GP^RTOS is Guardian Posse's purpose-built real-time OS governance layer.
  Every governed task carries a budget (maximum allowed elapsed time in RTOS
  ticks).  If a task's elapsed time exceeds its budget it MUST issue a halt
  receipt and fail closed — no continuation, no partial credit.

  This theory formalises the core GP^RTOS safety invariants:

    D1  HALT MONOTONE
        Once a task has overrun its budget, further elapsed time cannot
        bring it back within budget (elapsed is non-decreasing at runtime).

    D2  MUTUAL EXCLUSION
        A task is on-time OR overrun — never both.  Every task falls into
        exactly one of the two governance classes.

    D3  STRICT ALL-GATE (fail-closed composition)
        A GP^RTOS epoch is governance-safe iff EVERY constituent task is
        on-time.  One overrun — regardless of its weight — voids the entire
        epoch.  This is the key distinction from the VTS weighted soft-gate
        (VTS_Properties.thy): GP^RTOS uses an unconditional ALL-gate.

    D4  EXTENSION MONOTONE
        Adding an on-time task to a safe epoch preserves safety.
        Adding an overrun task to any epoch breaks safety.
        Concatenation: safe(ts @ ts') ↔ safe(ts) ∧ safe(ts').

  Corresponds to:
    native/gp-rtos-harness/demo/gp_rtos_demo.c — encoder → queue →
    decoder → epoch seal → sovereignty declaration chain.
    Each step is a governed RTOS task with a hard deadline budget.
    Deadline miss → halt receipt (NLDE tag) → epoch marked invalid.

  Proof status
  ────────────
    D1  halt_monotone, halt_monotone_le          — complete
    D2  overrun_not_on_time, on_time_not_overrun,
        task_on_time_or_overrun                  — complete
    D3  one_overrun_fails_epoch,
        epoch_safe_all_on_time,
        epoch_safe_no_overrun,
        epoch_safe_iff                           — complete
    D4  epoch_safe_nil, epoch_safe_extend,
        epoch_unsafe_overrun_cons,
        epoch_safe_cons_iff,
        epoch_safe_append_iff                    — complete

  No sorry / oops in this file; every theorem is fully discharged.

  NOTE: Isabelle is NOT installed in the authoring environment (removed to
  keep the deployment image under 8 GiB; see formal-proofs-honesty-gate.md).
  The source is sorry-free (audited by scripts/src/check-formal-proofs.ts)
  and machine-checkable by any standard Isabelle/HOL install:
    isabelle build -d formal GPRTOS_Properties
  Not yet added to the honesty-gate allowlist — promote after kernel build.
*)


(* ═══════════════════════════════════════════════════════
   1.  Types and definitions
   ═══════════════════════════════════════════════════════ *)

(**
  A governed RTOS task: (budget, elapsed) in tick units.
  fst t = budget  (maximum allowed ticks)
  snd t = elapsed (ticks consumed so far)
*)
type_synonym rtos_task = "nat \<times> nat"

(** Task is within budget: elapsed \<le> budget. *)
definition task_on_time :: "rtos_task \<Rightarrow> bool" where
  "task_on_time t \<longleftrightarrow> snd t \<le> fst t"

(** Task has exceeded its budget: elapsed > budget.
    Triggers halt receipt — fail closed by construction. *)
definition task_overrun :: "rtos_task \<Rightarrow> bool" where
  "task_overrun t \<longleftrightarrow> fst t < snd t"

(** An epoch is a list of governed tasks. *)
type_synonym rtos_epoch = "rtos_task list"

(**
  Epoch is governance-safe iff every constituent task is on-time.
  This is the STRICT ALL-GATE: any single overrun voids the epoch,
  regardless of the number or weight of on-time tasks.
*)
definition epoch_safe :: "rtos_epoch \<Rightarrow> bool" where
  "epoch_safe ts \<longleftrightarrow> (\<forall>t \<in> set ts. task_on_time t)"


(* ═══════════════════════════════════════════════════════
   2.  D1 — HALT MONOTONE
   ═══════════════════════════════════════════════════════ *)

(*
  Once a task has overrun its budget, adding any number of additional
  elapsed ticks (delta) cannot bring it back within budget.
  Elapsed is non-decreasing during execution; the budget is fixed.
*)
theorem halt_monotone:
  fixes budget elapsed delta :: nat
  assumes "task_overrun (budget, elapsed)"
  shows "task_overrun (budget, elapsed + delta)"
  using assms unfolding task_overrun_def by simp

(*
  Monotonicity under \<le>: if the task had already overrun at elapsed e1,
  it remains overrun at any later time e2 \<ge> e1.
*)
theorem halt_monotone_le:
  fixes budget e1 e2 :: nat
  assumes "task_overrun (budget, e1)"
  assumes "e1 \<le> e2"
  shows "task_overrun (budget, e2)"
  using assms unfolding task_overrun_def by simp


(* ═══════════════════════════════════════════════════════
   3.  D2 — MUTUAL EXCLUSION
   ═══════════════════════════════════════════════════════ *)

theorem overrun_not_on_time:
  assumes "task_overrun t"
  shows "\<not> task_on_time t"
  using assms unfolding task_overrun_def task_on_time_def by simp

theorem on_time_not_overrun:
  assumes "task_on_time t"
  shows "\<not> task_overrun t"
  using assms unfolding task_overrun_def task_on_time_def by simp

(*
  Every task falls into exactly one governance class: on-time or overrun.
  (Follows from nat trichotomy: \<le> or <.)
*)
theorem task_on_time_or_overrun:
  "task_on_time t \<or> task_overrun t"
  unfolding task_on_time_def task_overrun_def
  by (cases t) (simp add: le_less_linear)


(* ═══════════════════════════════════════════════════════
   4.  D3 — STRICT ALL-GATE (fail-closed composition)
   ═══════════════════════════════════════════════════════ *)

(*
  If any single task in an epoch has overrun, the epoch is NOT
  governance-safe, regardless of all other tasks.
  This is the GP^RTOS fail-closed design in formal terms.
*)
theorem one_overrun_fails_epoch:
  assumes "t \<in> set ts"
  assumes "task_overrun t"
  shows "\<not> epoch_safe ts"
proof -
  have "\<not> task_on_time t" using overrun_not_on_time[OF assms(2)] .
  then show ?thesis unfolding epoch_safe_def using assms(1) by blast
qed

theorem epoch_safe_all_on_time:
  assumes "epoch_safe ts"
  shows "\<forall>t \<in> set ts. task_on_time t"
  using assms unfolding epoch_safe_def by simp

theorem epoch_safe_no_overrun:
  assumes "epoch_safe ts"
  shows "\<forall>t \<in> set ts. \<not> task_overrun t"
  using epoch_safe_all_on_time[OF assms] on_time_not_overrun
  by blast

(** The biconditional: epoch safe \<longleftrightarrow> all tasks on-time. *)
theorem epoch_safe_iff:
  "epoch_safe ts \<longleftrightarrow> (\<forall>t \<in> set ts. task_on_time t)"
  unfolding epoch_safe_def by simp


(* ═══════════════════════════════════════════════════════
   5.  D4 — EXTENSION MONOTONE
   ═══════════════════════════════════════════════════════ *)

(** The empty epoch is trivially safe (vacuous governance). *)
lemma epoch_safe_nil: "epoch_safe []"
  unfolding epoch_safe_def by simp

(** Adding an on-time task to a safe epoch preserves safety. *)
theorem epoch_safe_extend:
  assumes "epoch_safe ts"
  assumes "task_on_time t"
  shows "epoch_safe (t # ts)"
  using assms unfolding epoch_safe_def by simp

(** Adding an overrun task to any epoch breaks safety. *)
theorem epoch_unsafe_overrun_cons:
  assumes "task_overrun t"
  shows "\<not> epoch_safe (t # ts)"
  using one_overrun_fails_epoch[of t "t # ts"] assms by simp

(** Inductive characterisation: epoch safe \<longleftrightarrow> head on-time AND tail safe. *)
theorem epoch_safe_cons_iff:
  "epoch_safe (t # ts) \<longleftrightarrow> task_on_time t \<and> epoch_safe ts"
  unfolding epoch_safe_def by simp

(**
  Concatenation law: safe(ts @ ts') \<longleftrightarrow> safe(ts) \<and> safe(ts').
  An epoch formed from two sub-epochs is safe iff both sub-epochs are safe.
*)
theorem epoch_safe_append_iff:
  "epoch_safe (ts @ ts') \<longleftrightarrow> epoch_safe ts \<and> epoch_safe ts'"
  unfolding epoch_safe_def by auto

end
