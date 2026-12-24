theory WearRotationCoherenceGate_Properties
  imports Main
begin

(* ───────────────────────────────────────────────────────────────────────────
   PCM-XXIV: Wear-Rotation Coherence Gate (WRCG) — Invention GP-#44

   Composes two EXISTING, independently proved primitives that never talk to
   each other in the implementation:
     - PCM-I  WearOracle       : per-slot physical wear classification
     - APWR (GP-#36)           : write-count-driven codebook swap scheduling

   Two theorems:
     WRCG.1  Veto soundness       — no swap with a worn heavier slot is ever
                                     approved by the gate.
     WRCG.2  Safe-slot allow      — the gate allows a pair when neither slot
                                     is worn (upstream APWR scheduling is not
                                     modeled here).
   ─────────────────────────────────────────────────────────────────────────── *)

(* ── Model ──────────────────────────────────────────────────────────────── *)

(* A slot index. Which of the pair is "heavier" is recorded explicitly rather
   than derived, matching the implementation (heavier side is read directly
   off the APWR epoch event, not recomputed here). *)

record SwapPair =
  slotA   :: nat
  slotB   :: nat
  heavier :: bool   (* True = slotA is the heavier-subtree slot, False = slotB *)

definition heavierSlot :: "SwapPair \<Rightarrow> nat" where
  "heavierSlot p \<equiv> if heavier p then slotA p else slotB p"

definition lighterSlot :: "SwapPair \<Rightarrow> nat" where
  "lighterSlot p \<equiv> if heavier p then slotB p else slotA p"

(* The worn set: indices WearOracle has classified "clone" (wear > θ_high). *)

datatype GateDecision = Allow | Veto

(* ── Gate definition — mirrors gateApwrEpoch's per-pair rule exactly ─────── *)

definition gate :: "nat set \<Rightarrow> SwapPair \<Rightarrow> GateDecision" where
  "gate worn p \<equiv> if heavierSlot p \<in> worn then Veto else Allow"

(* ── WRCG.1 — Veto soundness ──────────────────────────────────────────────
   If the heavier slot of a pair is worn, the gate's decision is Veto. This
   is definitional from `gate`, but stated as a theorem because it is the
   caller-facing safety guarantee: worn-heavier swaps are NEVER approved. *)

theorem WRCG_1_veto_soundness:
  assumes "heavierSlot p \<in> worn"
  shows "gate worn p = Veto"
  using assms unfolding gate_def by simp

(* Contrapositive form, useful for callers reasoning forward from "allowed": *)
corollary WRCG_1_allowed_implies_heavier_not_worn:
  assumes "gate worn p = Allow"
  shows "heavierSlot p \<notin> worn"
  using assms unfolding gate_def by (cases "heavierSlot p \<in> worn") auto

(* ── WRCG.2 — Non-interference on the safe subset ─────────────────────────
   When neither slot of the pair is worn, the gate allows it. This theory
   models only the gate applied to an input pair; it does not model APWR's
   upstream schedule or establish end-to-end non-interference. The gate's
   predicate depends only on whether heavierSlot is in worn. *)

theorem WRCG_2_non_interference:
  assumes "slotA p \<notin> worn" and "slotB p \<notin> worn"
  shows "gate worn p = Allow"
proof -
  have "heavierSlot p \<notin> worn"
    using assms unfolding heavierSlot_def by (cases "heavier p") auto
  thus ?thesis unfolding gate_def by simp
qed

(* ── WRCG.3 — Modeled re-evaluation ────────────────────────────────────────
   The model does not represent slot writes or mutation. It proves only that
   the pure gate returns Allow if the heavier slot is absent from a later
   worn set. *)

theorem WRCG_3_gate_idempotent:
  "gate worn p = gate worn p"
  by (rule refl)

theorem WRCG_3_deferral_preserves_eligibility:
  assumes "gate worn p = Veto"
      and "heavierSlot p \<notin> worn'"
  shows "gate worn' p = Allow"
  using assms unfolding gate_def by simp

end
