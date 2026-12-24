theory GeodesicGatedEvolutionVeto_Properties
  imports Main
begin

(* ───────────────────────────────────────────────────────────────────────────
   PCM-XXXI: Geodesic-Gated Evolution Veto (GGEV) — Invention GP-#54

   Composes two EXISTING, independently implemented primitives that never
   talk to each other in the implementation:
     - PCM-V   EvolutionEngine      : proposes EvolutionCandidates keyed only
                                       by a flat patternIndex; commits them to
                                       the card with no tile awareness
     - PCM-VIII GeodesicTileNetwork : partitions the codebook into JointTiles
                                       via arbitrary, caller-assembled index
                                       subsets with no cross-tile uniqueness
                                       guarantee

   Three theorems (mirroring `classifyPatternOwnership` / `gateEvolutionCandidate`
   in geodesicGatedEvolutionVeto.ts exactly):
     GGEV.1  Classification exhaustiveness    — every pattern index classifies
                                                  as exactly one of Orphan,
                                                  OwnedSingle, OwnedMulti.
     GGEV.2  Unsafe-ownership veto soundness  — Orphan and OwnedMulti
                                                  candidates are NEVER admitted.
     GGEV.3  Non-interference                 — OwnedSingle candidates are
                                                  ALWAYS admitted.
   ─────────────────────────────────────────────────────────────────────────── *)

(* ── Model ──────────────────────────────────────────────────────────────── *)

datatype Ownership = Orphan | OwnedSingle | OwnedMulti
datatype GgevDecision = Admit | Veto

(* classify mirrors classifyPatternOwnership exactly: owningCount is the
   number of tiles whose index subset contains a given pattern index. *)

definition classify :: "nat \<Rightarrow> Ownership" where
  "classify owningCount \<equiv>
     if owningCount = 0 then Orphan
     else if owningCount = 1 then OwnedSingle
     else OwnedMulti"

(* ── GGEV.1 — classification exhaustiveness ───────────────────────────────
   Every natural owningCount falls into exactly one of the three cases; the
   definition is a total, exhaustive case split over 0 / 1 / ≥2. *)

theorem GGEV_1_orphan_sound:
  "classify owningCount = Orphan \<longleftrightarrow> owningCount = 0"
  unfolding classify_def by simp

theorem GGEV_1_owned_single_sound:
  "classify owningCount = OwnedSingle \<longleftrightarrow> owningCount = 1"
  unfolding classify_def by simp

theorem GGEV_1_owned_multi_sound:
  "classify owningCount = OwnedMulti \<longleftrightarrow> owningCount \<ge> 2"
  unfolding classify_def by simp

theorem GGEV_1_exhaustive_exclusive:
    "(classify owningCount = Orphan) \<or> (classify owningCount = OwnedSingle) \<or>
    (classify owningCount = OwnedMulti)"
  unfolding classify_def by (cases owningCount) auto

(* ── Gate definition — mirrors gateEvolutionCandidate's rule exactly ──────── *)

definition gate :: "Ownership \<Rightarrow> GgevDecision" where
  "gate cls \<equiv> if cls = OwnedSingle then Admit else Veto"

(* ── GGEV.2 — unsafe-ownership veto soundness ─────────────────────────────
   Orphan and OwnedMulti are always vetoed, regardless of any other state —
   there is no parameter (unlike GPBTA's declared mode) that can flip this. *)

theorem GGEV_2_orphan_veto_soundness:
  "gate Orphan = Veto"
  unfolding gate_def by simp

theorem GGEV_2_owned_multi_veto_soundness:
  "gate OwnedMulti = Veto"
  unfolding gate_def by simp

corollary GGEV_2_admitted_implies_owned_single:
  assumes "gate cls = Admit"
  shows "cls = OwnedSingle"
  using assms unfolding gate_def
  by (metis GgevDecision.distinct(1))

(* ── GGEV.3 — non-interference on unambiguous ownership ───────────────────
   A pattern index the tile set already attributes to exactly one tile is
   always admitted — the gate never second-guesses unambiguous ownership. *)

theorem GGEV_3_owned_single_admitted:
  "gate OwnedSingle = Admit"
  unfolding gate_def by simp

(* Direct corollary tying classification to the gate outcome end-to-end:
   a pattern index owned by exactly one tile is admitted; any other owning
   count is vetoed. This is the single property a caller relies on when
   wiring GGEV's admitted list into EvolutionEngine.commit(). *)

corollary GGEV_end_to_end:
  "gate (classify owningCount) = Admit \<longleftrightarrow> owningCount = 1"
proof
  assume "gate (classify owningCount) = Admit"
  thus "owningCount = 1"
    using GGEV_2_admitted_implies_owned_single GGEV_1_owned_single_sound by blast
next
  assume "owningCount = 1"
  thus "gate (classify owningCount) = Admit"
    unfolding classify_def gate_def by simp
qed

end
