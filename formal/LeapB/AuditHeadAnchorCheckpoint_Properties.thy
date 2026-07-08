theory AuditHeadAnchorCheckpoint_Properties
  imports HOL.List HOL.Set HOL.Nat
begin

(* ───────────────────────────────────────────────────────────────────────────
   Audit Head-Anchor Checkpoint (AHAC) — Invention GP-#45

   Three theorems, mirroring the three non-`no-anchor` branches of
   `compareAnchor` in audit-anchor.ts exactly:
     AHAC.1  Truncation detection soundness
     AHAC.2  Rewrite detection soundness (given no truncation)
     AHAC.3  Intact iff neither fault holds; the three outcomes are mutually
             exclusive and jointly exhaustive.
   ─────────────────────────────────────────────────────────────────────────── *)

(* ── Model ──────────────────────────────────────────────────────────────── *)

record ChainAnchor =
  anchorCount :: nat
  anchorHeadMac :: nat   (* model a MAC as a nat; "null" is out of scope of the
                            model since compareAnchor only compares headMac
                            against a non-null anchor.headMac (a genesis
                            anchor with no signed rows is out of scope here,
                            matching the implementation's own null-guard). *)

record ChainState =
  curCount :: nat
  curMacs  :: "nat set"   (* macs present in the current, live chain *)

datatype AnchorStatus = TailTruncated | Rewritten | Intact

definition compareAnchor :: "ChainAnchor ⇒ ChainState ⇒ AnchorStatus" where
  "compareAnchor anchor cur ≡
     if curCount cur < anchorCount anchor then TailTruncated
     else if anchorHeadMac anchor ∉ curMacs cur then Rewritten
     else Intact"

(* ── AHAC.1 — Truncation detection soundness ─────────────────────────────── *)

theorem AHAC_1_truncation_iff_count_decreased:
  "compareAnchor anchor cur = TailTruncated ⟷ curCount cur < anchorCount anchor"
  unfolding compareAnchor_def by simp

(* ── AHAC.2 — Rewrite detection soundness (given no truncation) ──────────── *)

theorem AHAC_2_rewrite_iff_head_mac_absent:
  assumes "curCount cur ≥ anchorCount anchor"
  shows "compareAnchor anchor cur = Rewritten ⟷ anchorHeadMac anchor ∉ curMacs cur"
  using assms unfolding compareAnchor_def by simp

(* ── AHAC.3 — Intact iff neither fault; exclusivity + exhaustiveness ─────── *)

theorem AHAC_3_intact_iff_neither_fault:
  "compareAnchor anchor cur = Intact ⟷
     curCount cur ≥ anchorCount anchor ∧ anchorHeadMac anchor ∈ curMacs cur"
  unfolding compareAnchor_def by simp

theorem AHAC_3_outcomes_exhaustive:
  "compareAnchor anchor cur = TailTruncated ∨
   compareAnchor anchor cur = Rewritten ∨
   compareAnchor anchor cur = Intact"
  unfolding compareAnchor_def by simp

theorem AHAC_3_outcomes_mutually_exclusive:
  "¬ (compareAnchor anchor cur = TailTruncated ∧ compareAnchor anchor cur = Rewritten)"
  "¬ (compareAnchor anchor cur = TailTruncated ∧ compareAnchor anchor cur = Intact)"
  "¬ (compareAnchor anchor cur = Rewritten ∧ compareAnchor anchor cur = Intact)"
  by (simp_all add: AnchorStatus.distinct)

end
