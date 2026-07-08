theory PcmComplianceEvidenceBinding_Properties
  imports HOL.Set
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

definition classify :: "Relevance ⇒ bool ⇒ Classification" where
  "classify rel hasHash ≡
     if rel = Evidenced ∧ ¬hasHash then MissingEvidence
     else if rel ≠ Evidenced ∧ hasHash then UnauthorizedEvidence
     else Valid"

(* ── PCEB.1 — classification soundness ────────────────────────────────────
   Each outcome is an iff on exactly the condition `classify` tests for, and
   the three outcomes exhaustively and exclusively cover every (rel, hasHash)
   pair — Relevance has exactly three constructors and hasHash is boolean,
   so the case split in `classify_def` is total by construction. *)

theorem PCEB_1_missing_evidence_sound:
  "classify rel hasHash = MissingEvidence ⟷ (rel = Evidenced ∧ ¬hasHash)"
  unfolding classify_def by simp

theorem PCEB_1_unauthorized_evidence_sound:
  "classify rel hasHash = UnauthorizedEvidence ⟷ (rel ≠ Evidenced ∧ hasHash)"
  unfolding classify_def by (cases rel) simp_all

theorem PCEB_1_valid_sound:
  "classify rel hasHash = Valid ⟷
     (rel = Evidenced ∧ hasHash) ∨ (rel ≠ Evidenced ∧ ¬hasHash)"
  unfolding classify_def by (cases rel) simp_all

theorem PCEB_1_exhaustive_exclusive:
  "(classify rel hasHash = Valid) ∨
   (classify rel hasHash = MissingEvidence) ∨
   (classify rel hasHash = UnauthorizedEvidence)"
  by simp

theorem PCEB_1_mutually_exclusive:
  "¬(classify rel hasHash = Valid ∧ classify rel hasHash = MissingEvidence)"
  "¬(classify rel hasHash = Valid ∧ classify rel hasHash = UnauthorizedEvidence)"
  "¬(classify rel hasHash = MissingEvidence ∧ classify rel hasHash = UnauthorizedEvidence)"
  by simp_all

(* ── Bind definition — mirrors ComplianceEvidenceChain.bind's rule exactly ─
   bind emits a receipt (Emitted) only when the claim classifies as Valid;
   every other classification is Rejected before any tag is computed. *)

definition bind :: "Classification ⇒ BindOutcome" where
  "bind cls ≡ if cls = Valid then Emitted else Rejected"

(* ── PCEB.2 — binding soundness ────────────────────────────────────────────
   A receipt is emitted iff the claim classifies as Valid — no
   MissingEvidence or UnauthorizedEvidence claim can ever advance the chain. *)

theorem PCEB_2_emitted_iff_valid:
  "bind cls = Emitted ⟷ cls = Valid"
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
  "bind (classify rel hasHash) = Emitted ⟷
     (rel = Evidenced ∧ hasHash) ∨ (rel ≠ Evidenced ∧ ¬hasHash)"
  using PCEB_2_emitted_iff_valid PCEB_1_valid_sound by simp

end
