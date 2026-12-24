theory TripleRetentionWearCoherenceGate_Properties
  imports Main
begin

(*
 * TripleRetentionWearCoherenceGate_Properties.thy — TRWCG (Invention #50, PCM-XXVII)
 *
 * Generalizes WearRotationCoherenceGate_Properties.thy (WRCG, #44) by adding
 * a second, independent veto condition: the heavier slot's PCM-II Phase
 * Coherence retention state falling below a calibrated floor.
 *
 *   gate(worn, retentionOk) = VetoWorn        if worn
 *                            = VetoRetention   if ¬worn ∧ ¬retentionOk
 *                            = Allow           if ¬worn ∧ retentionOk
 *
 * Properties proved here:
 *   TRWCG.1  trwcg_retention_veto_soundness — retention below floor ⟹ veto,
 *                                              independent of wear
 *   TRWCG.2  trwcg_subsumes_wrcg            — whenever retention is safe,
 *                                              TRWCG's decision reduces to
 *                                              exactly WRCG's own worn-only
 *                                              rule
 *   TRWCG.3  trwcg_allow_iff_both_safe      — Allow iff neither worn nor
 *                                              below the retention floor
 *)

datatype TrwcgDecision = Allow | VetoWorn | VetoRetention

definition gate :: "bool \<Rightarrow> bool \<Rightarrow> TrwcgDecision" where
  "gate worn retentionOk \<equiv>
     if worn then VetoWorn
     else if \<not> retentionOk then VetoRetention
     else Allow"

(* WRCG's own two-valued decision, reproduced here for the subsumption proof *)
datatype WrcgDecision = WAllow | WVeto

definition wrcgGate :: "bool \<Rightarrow> WrcgDecision" where
  "wrcgGate worn \<equiv> if worn then WVeto else WAllow"

(* ── TRWCG.1 — Retention veto soundness ─────────────────────────────────── *)

theorem trwcg_retention_veto_soundness:
  assumes "\<not> worn" and "\<not> retentionOk"
  shows "gate worn retentionOk = VetoRetention"
  using assms unfolding gate_def by simp

(* ── TRWCG.2 — WRCG subsumption ──────────────────────────────────────────
   Whenever retention is safe (retentionOk), TRWCG's decision carries
   exactly the same information as WRCG's worn-only decision: Allow
   corresponds to WAllow, and VetoWorn corresponds to WVeto. VetoRetention
   is unreachable when retentionOk holds, so no new outcome appears on the
   subset of cases WRCG already covers. *)

theorem trwcg_subsumes_wrcg:
  assumes "retentionOk"
  shows "(gate worn retentionOk = Allow) = (wrcgGate worn = WAllow)"
    and "(gate worn retentionOk = VetoWorn) = (wrcgGate worn = WVeto)"
    and "gate worn retentionOk \<noteq> VetoRetention"
  using assms unfolding gate_def wrcgGate_def by (cases worn, auto)+

(* ── TRWCG.3 — Three-way non-interference ────────────────────────────────
   Allow is reached if and only if the pair is neither worn nor below the
   retention floor — the two veto branches are jointly exhaustive over the
   non-Allow outcomes. *)

theorem trwcg_allow_iff_both_safe:
  "gate worn retentionOk = Allow \<longleftrightarrow> \<not> worn \<and> retentionOk"
  unfolding gate_def by (cases worn; cases retentionOk; auto)

end
