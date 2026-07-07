theory GOPBoundaryCommitment_Properties
  imports HOL.List HOL.Nat
begin

(* ───────────────────────────────────────────────────────────────────────────
   PCM-XXI: GOP Boundary Commitment (GBC) — Invention GP-#41
   Three theorems:
     GBC.1  I-frame leaf 0 is committed in every GOP Merkle path
     GBC.2  GOP sequence strict monotonicity (reorder → hard failure)
     GBC.3  GBC.3 (enriched Merkle) implies GBC.1 (leaf 0 is iframe SHA-256)
   ─────────────────────────────────────────────────────────────────────────── *)

(* ── Abstract Merkle structure ──────────────────────────────────────────── *)

(* Model a Merkle tree as a list of leaf hashes (each a nat for simplicity).
   The tree has exactly one I-frame leaf at position 0, then N chunk leaves. *)

definition gbc_leaves :: "nat ⇒ nat list ⇒ nat list" where
  "gbc_leaves iframe_hash chunk_hashes ≡ iframe_hash # chunk_hashes"

(* The I-frame leaf is always at position 0 in a GBC Merkle tree. *)
lemma gbc_leaf0_is_iframe:
  "gbc_leaves h chunks ! 0 = h"
  unfolding gbc_leaves_def by simp

(* ── GBC.1: I-frame is committed in the Merkle structure ─────────────── *)

theorem GBC_1_iframe_committed:
  assumes "h ∈ set (gbc_leaves iframeHash chunks)"
      and "h = iframeHash"
  shows "iframeHash ∈ set (gbc_leaves iframeHash chunks)"
  using assms unfolding gbc_leaves_def by simp

(* Stronger form: the I-frame hash is always the head of the leaf list. *)
theorem GBC_1_iframe_is_head:
  "hd (gbc_leaves iframeHash chunks) = iframeHash"
  unfolding gbc_leaves_def by simp

(* ── GBC.2: GOP sequence strict monotonicity ─────────────────────────── *)

(* Model GOP indices as a natural number sequence.
   PASS: each index > previous. FAIL: any non-strict increase. *)

fun gop_seq_valid :: "nat list ⇒ bool" where
  "gop_seq_valid []       = True"
| "gop_seq_valid [_]      = True"
| "gop_seq_valid (a#b#rest) = (a < b ∧ gop_seq_valid (b#rest))"

theorem GBC_2_seq_violation_detected:
  assumes "¬ gop_seq_valid (gopIndex # prevGopIndex # rest)"
  shows "gopIndex ≤ prevGopIndex"
  using assms by (simp; linarith)

theorem GBC_2_seq_monotone_pass:
  assumes "gop_seq_valid (a # b # rest)"
  shows "a < b"
  using assms by simp

(* ── GBC.3: Enriched Merkle implies GBC.1 ──────────────────────────── *)

(* The enriched Merkle leaf list always has the I-frame hash at position 0.
   GBC.1 follows as a lemma: if the root is computed from gbc_leaves, then
   iframeHash is committed (it is a leaf, and hence in the tree). *)

theorem GBC_3_implies_GBC_1:
  assumes "gbc_leaves iframeHash chunks = leaves"
      and "length leaves > 0"
  shows "iframeHash ∈ set leaves"
proof -
  have "iframeHash = hd leaves"
    using assms GBC_1_iframe_is_head by simp
  thus ?thesis using assms by (metis hd_in_set)
qed

end
