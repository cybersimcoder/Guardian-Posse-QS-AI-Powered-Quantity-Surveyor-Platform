theory PcmComplianceEvidenceBinding_Properties
  imports Main
begin

(* ───────────────────────────────────────────────────────────────────────────
   PCM-XXXII: PCM Compliance Evidence Binding (PCEB) — Invention GP-#55

   Composes an EXISTING evidence surface (every family A–J CRTA-style tag
   this portfolio already produces) with an EXISTING, hand-authored
   compliance control catalog (complianceMap.ts) that never talks to it.

   Two theorems (mirroring `classifyClaim` / `ComplianceEvidenceChain.bind`
   in pcmComplianceEvidenceBinding.ts exactly):
     PCEB.1  Classification soundness — the classifier partitions the full
                                          {relevance} x {hash present/absent}
                                          space into exactly three, mutually
                                          exclusive outcomes.
     PCEB.2  Binding soundness        — bind() emits a receipt (advances the
                                          chain) if and only if the claim
                                          classifies as Valid.
   ─────────────────────────────────────────────────────────────────────────── *)

(* ── Model ──────────────────────────────────────────────────────────────── *)

datatype Relevance = Governs | Evidenced | Gated
datatype Classification = Valid | MissingEvidence | UnauthorizedEvidence
datatype BindOutcome = Emitted | Rejected

(* `hasHash` models `evidenceArtifactHash !== undefined && .length > 0`. *)

definition classify :: "Relevance \<Rightarrow> bool \<Rightarrow> Classification" where
  "classify rel hasHash \<equiv>
      if rel = Evidenced \<and> \<not>hasHash then MissingEvidence
      else if rel \<noteq> Evidenced \<and> hasHash then UnauthorizedEvidence
     else Valid"

(* ── PCEB.1 — classification soundness ────────────────────────────────────
   Each outcome is an iff on exactly the condition `classify` tests for, and
   the three outcomes exhaustively and exclusively cover every (rel, hasHash)
   pair — Relevance has exactly three constructors and hasHash is boolean,
   so the case split in `classify_def` is total by construction. *)

theorem PCEB_1_missing_evidence_sound:
  "classify rel hasHash = MissingEvidence \<longleftrightarrow> (rel = Evidenced \<and> \<not>hasHash)"
  unfolding classify_def by simp

theorem PCEB_1_unauthorized_evidence_sound:
  "classify rel hasHash = UnauthorizedEvidence \<longleftrightarrow> (rel \<noteq> Evidenced \<and> hasHash)"
  unfolding classify_def by (cases rel) simp_all

theorem PCEB_1_valid_sound:
  "classify rel hasHash = Valid \<longleftrightarrow>
     (rel = Evidenced \<and> hasHash) \<or> (rel \<noteq> Evidenced \<and> \<not>hasHash)"
  unfolding classify_def by (cases rel) simp_all

theorem PCEB_1_exhaustive_exclusive:
  "(classify rel hasHash = Valid) \<or>
   (classify rel hasHash = MissingEvidence) \<or>
   (classify rel hasHash = UnauthorizedEvidence)"
  unfolding classify_def by (cases rel; cases hasHash) auto

theorem PCEB_1_mutually_exclusive:
  "\<not>(classify rel hasHash = Valid \<and> classify rel hasHash = MissingEvidence)"
  "\<not>(classify rel hasHash = Valid \<and> classify rel hasHash = UnauthorizedEvidence)"
  "\<not>(classify rel hasHash = MissingEvidence \<and> classify rel hasHash = UnauthorizedEvidence)"
  by simp_all

(* ── Bind definition — mirrors ComplianceEvidenceChain.bind's rule exactly ─
   bind emits a receipt (Emitted) only when the claim classifies as Valid;
   every other classification is Rejected before any tag is computed. *)

definition bind :: "Classification \<Rightarrow> BindOutcome" where
  "bind cls \<equiv> if cls = Valid then Emitted else Rejected"

(* ── PCEB.2 — binding soundness ────────────────────────────────────────────
   A receipt is emitted iff the claim classifies as Valid — no
   MissingEvidence or UnauthorizedEvidence claim can ever advance the chain. *)

theorem PCEB_2_emitted_iff_valid:
  "bind cls = Emitted \<longleftrightarrow> cls = Valid"
  unfolding bind_def by (cases cls) simp_all

theorem PCEB_2_missing_evidence_rejected:
  "bind MissingEvidence = Rejected"
  unfolding bind_def by simp

theorem PCEB_2_unauthorized_evidence_rejected:
  "bind UnauthorizedEvidence = Rejected"
  unfolding bind_def by simp

(* End-to-end corollary tying classification to bind outcome directly, the
   single property a caller relies on when treating an emitted PCEB receipt
   as proof that its underlying claim was never overclaimed or under-tagged. *)

corollary PCEB_end_to_end:
  "bind (classify rel hasHash) = Emitted \<longleftrightarrow>
     (rel = Evidenced \<and> hasHash) \<or> (rel \<noteq> Evidenced \<and> \<not>hasHash)"
  using PCEB_2_emitted_iff_valid PCEB_1_valid_sound by simp

end
