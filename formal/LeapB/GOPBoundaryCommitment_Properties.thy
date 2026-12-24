theory GOPBoundaryCommitment_Properties
  imports HOL.List HOL.Nat
begin

(* ───────────────────────────────────────────────────────────────────────────
   PCM-XXI: GOP Boundary Commitment (GBC) — Invention GP-#41
   Proven claims:
     GBC.1  modeled I-frame hash occurs at leaf 0 in the leaf list
     GBC.2  GOP sequence adjacent strict monotonicity when validation passes
     GBC.3  the modeled leaf list includes the I-frame hash

   UNPROVED: the separate claim that every invalid sequence has a first-pair
   nonincrease is false (counterexample documented below). This theory models
   a leaf list, not cryptographic Merkle paths or SHA-256.
   ─────────────────────────────────────────────────────────────────────────── *)

(* ── Abstract Merkle structure ──────────────────────────────────────────── *)

(* Model a Merkle tree as a list of leaf hashes (each a nat for simplicity).
   The tree has exactly one I-frame leaf at position 0, then N chunk leaves. *)

definition gbc_leaves :: "nat \<Rightarrow> nat list \<Rightarrow> nat list" where
  "gbc_leaves iframe_hash chunk_hashes \<equiv> iframe_hash # chunk_hashes"

(* The I-frame leaf is always at position 0 in a GBC Merkle tree. *)
lemma gbc_leaf0_is_iframe:
  "gbc_leaves h chunks ! 0 = h"
  unfolding gbc_leaves_def by simp

(* ── GBC.1: I-frame is committed in the Merkle structure ─────────────── *)

theorem GBC_1_iframe_committed:
  "iframeHash \<in> set (gbc_leaves iframeHash chunks)"
  unfolding gbc_leaves_def by simp

(* Stronger form: the I-frame hash is always the head of the leaf list. *)
theorem GBC_1_iframe_is_head:
  "hd (gbc_leaves iframeHash chunks) = iframeHash"
  unfolding gbc_leaves_def by simp

(* ── GBC.2: GOP sequence strict monotonicity ─────────────────────────── *)

(* Model GOP indices as a natural number sequence.
   Validity requires every adjacent pair to increase strictly. A sequence can
   be invalid because of a later pair, so invalidity says nothing by itself
   about the first pair. *)

fun gop_seq_valid :: "nat list \<Rightarrow> bool" where
  "gop_seq_valid []       = True"
| "gop_seq_valid [_]      = True"
| "gop_seq_valid (a#b#rest) = (a < b \<and> gop_seq_valid (b#rest))"

(* UNPROVED: this stronger violation claim is false. A bad sequence need not
   have a nonincreasing first pair: gopIndex = 3, prevGopIndex = 2, rest = []
   is invalid but does not satisfy gopIndex <= prevGopIndex. *)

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
  shows "iframeHash \<in> set leaves"
  using assms unfolding gbc_leaves_def by auto

end
