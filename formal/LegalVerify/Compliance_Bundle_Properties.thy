theory Compliance_Bundle_Properties
  imports Main
begin

(*
  Verifiable Compliance Bundle — Isabelle/HOL structural properties
  (sorry-free; see HONEST STATUS OF THIS THEORY below for the machine-check scope).
  Invention #11 (Patent application in preparation).

  WHAT THIS IS
  ────────────
  Each Verified Legal AI run already emits six independent compliance artifacts:

    1. input            — SHA-256 of (question || jurisdiction || effective config)
    2. output           — SHA-256 of (verdict || answer || citations)
    3. grounding        — SHA-256 of the retrieved corpus passages (or ABSENT)
    4. lcra-head        — head of the LCRA citation-attestation chain (#07, or ABSENT)
    5. confidence-cert  — hash of the formally-bounded calibrated confidence cert (#08/#09)
    6. regulatory-map   — hash of the ABA / NIST AI RMF / EU AI Act evidence map

  Invention #11 binds these six into ONE commitment: a Merkle root over the six
  labeled leaves, with (a) domain-separated leaf/node hashing, (b) selective-
  disclosure inclusion proofs that reveal the disclosable leaves (confidence-cert,
  regulatory-map) while hiding the privileged ones (input, output, grounding,
  lcra-head), and (c) a cross-run transparency chain prevRoot -> chainedHead.

  HONEST SCOPE
  ────────────
  * Merkle trees and hash chains are CLASSICAL primitives. The novelty claimed is
    the COMBINATION — the specific six-leaf compliance commitment with selective
    disclosure of exactly the non-privileged leaves and a per-run transparency
    chain — not the primitives themselves.
  * This is a SINGLE-WRITER ledger. The construction is tamper-EVIDENT (any edit
    is detectable by recomputation), NOT tamper-PROOF. A writer who controls the
    store can rewrite the whole chain; what they cannot do is forge a selective-
    disclosure proof that folds to a previously-published root.
  * The injectivity hypotheses below are the standard ALGEBRAIC IDEALIZATION of
    (i) SHA-256 collision resistance and (ii) the fixed-length, domain-separated
    encoding that makes a node's two child preimages unambiguously recoverable.
    We do not prove computational hardness (that is outside HOL's scope); under
    the collision-resistance hypothesis we prove the STRUCTURAL binding properties
    the construction relies on. This mirrors the PRF-idealization style of
    LCRA_Properties.thy (Invention #07).

  PROPERTIES PROVED  (no sorry in this file)
  ──────────────────
    CB1  BINDING        bundle_root is injective in the six leaf values; hence any
                        change to ANY leaf changes the root.
                        (bundle_root_inj, bundle_binding)
    CB2  DISCLOSURE     A selective-disclosure inclusion proof for the
                        confidence-cert (resp. regulatory-map) leaf that folds to
                        the published root pins exactly the committed leaf — a
                        tampered disclosed value cannot verify.
                        (cert_disclosure_sound, regmap_disclosure_sound)
    CB3  CHAIN          The transparency chain head binds both the previous root
                        and the current root; reordering / deleting a run (which
                        changes a prevRoot) or editing a run (which changes its
                        root) changes the chained head.
                        (chain_edit_detectable, chain_reorder_detectable)

  HONEST STATUS OF THIS THEORY
  ────────────────────────────
    This file is sorry-free and was machine-checked in Isabelle/HOL 2025 in the
    development environment while Isabelle was installed. Isabelle (~1.5-2 GB)
    was subsequently removed to keep the deployment image under the 8 GiB
    Autoscale limit, so the kernel check is NOT re-runnable in the deployed
    environment; the source here is preserved and re-verifiable with a standard
    Isabelle/HOL install (isabelle build -d formal LegalVerify_Compliance). As an
    independent second check that DOES run in-environment, the STRUCTURAL CORE of
    CB1-CB3 is also machine-checked by the Z3 SMT solver, under the SAME
    injectivity axioms as the compliance_bundle locale, via the standard
    unsat-of-negation method — see scripts/src/check-smt-bundle.ts (run by
    `pnpm --filter @workspace/scripts run proofs:smt`). Each obligation is also
    shown to be FALSIFIABLE once the axioms are removed, so the SMT result is
    non-vacuous and each property is shown to depend on collision resistance.
    Both checks operate under the identical collision-resistance idealization;
    neither proves the computational hardness of SHA-256.
*)

(* ─────────────────────────────────────────────────────────────────────────────
   1.  Types
   ───────────────────────────────────────────────────────────────────────────── *)

type_synonym label   = string   (* the six fixed leaf labels                      *)
type_synonym hashval = string   (* a leaf VALUE: a fixed-length hex SHA-256 digest *)

(* The DIGEST carrier produced by the hash operators is the locale type parameter
   'h fixed below — kept ABSTRACT so the collision-resistance idealization can be
   instantiated by a free datatype whose constructors are injective and pairwise
   distinct (see the cb_tag interpretation at the end of the file). *)

(* ─────────────────────────────────────────────────────────────────────────────
   2.  Collision-resistance locale
   ─────────────────────────────────────────────────────────────────────────────

   We fix three abstract operators and assume the structural consequences of
   collision resistance + fixed-length, domain-separated encoding:

     leaf  l v   = H( LEAF_PREFIX  ++ l ++ 0x00 ++ v )
     node  a b   = H( NODE_PREFIX  ++ a ++ b )           (a, b fixed-length)
     chain p  r  = H( CHAIN_PREFIX ++ (p ?? GENESIS) ++ r )

   leaf_inj    : same-label leaves collide only on equal values.
   node_inj_l  : a node's LEFT  child is recoverable (no length ambiguity).
   node_inj_r  : a node's RIGHT child is recoverable.
   chain_inj_r : the chained head determines the current root.
   chain_inj_p : the chained head determines the previous root.                *)

locale compliance_bundle =
  fixes leaf  :: "label \<Rightarrow> hashval \<Rightarrow> 'h"
    and node  :: "'h \<Rightarrow> 'h \<Rightarrow> 'h"
    and chain :: "'h option \<Rightarrow> 'h \<Rightarrow> 'h"
  assumes leaf_inj:    "\<And>l v v'. leaf l v = leaf l v' \<Longrightarrow> v = v'"
      and node_inj_l:  "\<And>a b a' b'. node a b = node a' b' \<Longrightarrow> a = a'"
      and node_inj_r:  "\<And>a b a' b'. node a b = node a' b' \<Longrightarrow> b = b'"
      and chain_inj_r: "\<And>p r r'. chain p r = chain p r' \<Longrightarrow> r = r'"
      and chain_inj_p: "\<And>p p' r. chain p r = chain p' r \<Longrightarrow> p = p'"
begin

(* ─────────────────────────────────────────────────────────────────────────────
   3.  The six-leaf Merkle root (promote-odd, matching legalVerifyBundle.ts)
   ─────────────────────────────────────────────────────────────────────────────

   leaves : [h0 h1 h2 h3 h4 h5]
   level1 : [node h0 h1, node h2 h3, node h4 h5]          (n0, n1, n2)
   level2 : [node n0 n1, n2]                              (n2 promoted, odd)
   root   :  node (node n0 n1) n2                                              *)

definition root6 where
  "root6 h0 h1 h2 h3 h4 h5 =
     node (node (node h0 h1) (node h2 h3)) (node h4 h5)"

definition bundle_root where
  "bundle_root v0 v1 v2 v3 v4 v5 =
     root6 (leaf ''input'' v0)
           (leaf ''output'' v1)
           (leaf ''grounding'' v2)
           (leaf ''lcra-head'' v3)
           (leaf ''confidence-cert'' v4)
           (leaf ''regulatory-map'' v5)"

(* ─────────────────────────────────────────────────────────────────────────────
   4.  CB1 — Binding: the root is injective in all six leaf values
   ───────────────────────────────────────────────────────────────────────────── *)

theorem bundle_root_inj:
  assumes "bundle_root v0 v1 v2 v3 v4 v5 = bundle_root w0 w1 w2 w3 w4 w5"
  shows "v0 = w0 \<and> v1 = w1 \<and> v2 = w2 \<and> v3 = w3 \<and> v4 = w4 \<and> v5 = w5"
proof -
  from assms
  have top:
    "node (node (node (leaf ''input'' v0) (leaf ''output'' v1))
                (node (leaf ''grounding'' v2) (leaf ''lcra-head'' v3)))
          (node (leaf ''confidence-cert'' v4) (leaf ''regulatory-map'' v5))
   = node (node (node (leaf ''input'' w0) (leaf ''output'' w1))
                (node (leaf ''grounding'' w2) (leaf ''lcra-head'' w3)))
          (node (leaf ''confidence-cert'' w4) (leaf ''regulatory-map'' w5))"
    unfolding bundle_root_def root6_def by simp
  (* split the top node *)
  from top have L:
    "node (node (leaf ''input'' v0) (leaf ''output'' v1))
          (node (leaf ''grounding'' v2) (leaf ''lcra-head'' v3))
   = node (node (leaf ''input'' w0) (leaf ''output'' w1))
          (node (leaf ''grounding'' w2) (leaf ''lcra-head'' w3))"
    by (rule node_inj_l)
  from top have R:
    "node (leaf ''confidence-cert'' v4) (leaf ''regulatory-map'' v5)
   = node (leaf ''confidence-cert'' w4) (leaf ''regulatory-map'' w5)"
    by (rule node_inj_r)
  (* split the two level-1 nodes under L *)
  from L have L0:
    "node (leaf ''input'' v0) (leaf ''output'' v1)
   = node (leaf ''input'' w0) (leaf ''output'' w1)"
    by (rule node_inj_l)
  from L have L1:
    "node (leaf ''grounding'' v2) (leaf ''lcra-head'' v3)
   = node (leaf ''grounding'' w2) (leaf ''lcra-head'' w3)"
    by (rule node_inj_r)
  (* recover each leaf, then each value *)
  have "leaf ''input'' v0 = leaf ''input'' w0"   using L0 by (rule node_inj_l)
  hence v0: "v0 = w0" by (rule leaf_inj)
  have "leaf ''output'' v1 = leaf ''output'' w1" using L0 by (rule node_inj_r)
  hence v1: "v1 = w1" by (rule leaf_inj)
  have "leaf ''grounding'' v2 = leaf ''grounding'' w2" using L1 by (rule node_inj_l)
  hence v2: "v2 = w2" by (rule leaf_inj)
  have "leaf ''lcra-head'' v3 = leaf ''lcra-head'' w3" using L1 by (rule node_inj_r)
  hence v3: "v3 = w3" by (rule leaf_inj)
  have "leaf ''confidence-cert'' v4 = leaf ''confidence-cert'' w4" using R by (rule node_inj_l)
  hence v4: "v4 = w4" by (rule leaf_inj)
  have "leaf ''regulatory-map'' v5 = leaf ''regulatory-map'' w5" using R by (rule node_inj_r)
  hence v5: "v5 = w5" by (rule leaf_inj)
  from v0 v1 v2 v3 v4 v5 show ?thesis by simp
qed

(* Any change to any leaf value changes the root (contrapositive of binding). *)
corollary bundle_binding:
  assumes "(v0, v1, v2, v3, v4, v5) \<noteq> (w0, w1, w2, w3, w4, w5)"
  shows "bundle_root v0 v1 v2 v3 v4 v5 \<noteq> bundle_root w0 w1 w2 w3 w4 w5"
proof
  assume "bundle_root v0 v1 v2 v3 v4 v5 = bundle_root w0 w1 w2 w3 w4 w5"
  from bundle_root_inj[OF this] have "(v0,v1,v2,v3,v4,v5) = (w0,w1,w2,w3,w4,w5)" by simp
  with assms show False by contradiction
qed

(* ─────────────────────────────────────────────────────────────────────────────
   5.  CB2 — Selective-disclosure soundness
   ─────────────────────────────────────────────────────────────────────────────

   A regulator is given a disclosable leaf value plus its inclusion proof (the
   sibling hashes on the path to the root) and recomputes the fold. We prove that
   if the fold lands on the published root, the disclosed value is exactly the one
   committed — so a tampered disclosed value provably cannot verify.

   confidence-cert is leaf index 4. Its path to the root is:
     step 1 : sibling = regulatory-map leaf (h5), position RIGHT  -> node x h5
     step 2 : sibling = M = node n0 n1,          position LEFT   -> node M (node x h5)
   where M = node (node (leaf input v0) (leaf output v1))
                  (node (leaf grounding v2) (leaf lcra-head v3)).                *)

theorem cert_disclosure_sound:
  assumes fold: "node M (node x H) = bundle_root v0 v1 v2 v3 v4 v5"
      and M_def: "M = node (node (leaf ''input'' v0) (leaf ''output'' v1))
                           (node (leaf ''grounding'' v2) (leaf ''lcra-head'' v3))"
      and H_def: "H = leaf ''regulatory-map'' v5"
  shows "x = leaf ''confidence-cert'' v4"
proof -
  have "bundle_root v0 v1 v2 v3 v4 v5
      = node M (node (leaf ''confidence-cert'' v4) (leaf ''regulatory-map'' v5))"
    unfolding bundle_root_def root6_def using M_def by simp
  with fold
  have "node M (node x H)
      = node M (node (leaf ''confidence-cert'' v4) (leaf ''regulatory-map'' v5))"
    by simp
  hence "node x H = node (leaf ''confidence-cert'' v4) (leaf ''regulatory-map'' v5)"
    by (rule node_inj_r)
  thus "x = leaf ''confidence-cert'' v4" by (rule node_inj_l)
qed

(*
   regulatory-map is leaf index 5. Its path to the root is:
     step 1 : sibling = confidence-cert leaf (h4), position LEFT  -> node h4 x
     step 2 : sibling = M = node n0 n1,            position LEFT  -> node M (node h4 x)  *)

theorem regmap_disclosure_sound:
  assumes fold: "node M (node G x) = bundle_root v0 v1 v2 v3 v4 v5"
      and M_def: "M = node (node (leaf ''input'' v0) (leaf ''output'' v1))
                           (node (leaf ''grounding'' v2) (leaf ''lcra-head'' v3))"
      and G_def: "G = leaf ''confidence-cert'' v4"
  shows "x = leaf ''regulatory-map'' v5"
proof -
  have "bundle_root v0 v1 v2 v3 v4 v5
      = node M (node (leaf ''confidence-cert'' v4) (leaf ''regulatory-map'' v5))"
    unfolding bundle_root_def root6_def using M_def by simp
  with fold
  have "node M (node G x)
      = node M (node (leaf ''confidence-cert'' v4) (leaf ''regulatory-map'' v5))"
    by simp
  hence "node G x = node (leaf ''confidence-cert'' v4) (leaf ''regulatory-map'' v5)"
    by (rule node_inj_r)
  thus "x = leaf ''regulatory-map'' v5" by (rule node_inj_r)
qed

(* ─────────────────────────────────────────────────────────────────────────────
   6.  CB3 — Cross-run transparency chain
   ─────────────────────────────────────────────────────────────────────────────

   chainedHead = chain prevRoot root. Editing a run changes its root; deleting,
   inserting or reordering a run changes the prevRoot seen by the next run. Either
   way the chained head differs, so the tampering is detectable downstream.       *)

theorem chain_edit_detectable:
  assumes "r \<noteq> r'"
  shows "chain p r \<noteq> chain p r'"
  using assms chain_inj_r by blast

theorem chain_reorder_detectable:
  assumes "p \<noteq> p'"
  shows "chain p r \<noteq> chain p' r"
  using assms chain_inj_p by blast

(* The genesis run (prevRoot = None) and any non-genesis run with the same root
   produce different chained heads — a run cannot be silently moved to the front
   of the chain. *)
theorem chain_genesis_distinct:
  assumes "p \<noteq> None"
  shows "chain None r \<noteq> chain p r"
  using assms chain_inj_p by blast

end  (* locale compliance_bundle *)

(* ─────────────────────────────────────────────────────────────────────────────
   7.  The hypotheses are consistent (a model of the locale exists)
   ─────────────────────────────────────────────────────────────────────────────

   We exhibit a model so the locale assumptions are not vacuously contradictory.
   Plain string concatenation is NOT a model — without a length discipline a
   node's two child preimages are not uniquely decodable, which is precisely the
   ambiguity that fixed-length SHA-256 outputs remove in practice. Instead we use
   the free `tag` datatype, whose constructors are injective and pairwise distinct
   by construction — the abstract counterpart of collision-resistant, domain-
   separated, fixed-length encoding.                                             *)

datatype tag =
    LeafT label hashval
  | NodeT tag tag
  | ChainT "tag option" tag

interpretation cb_tag:
  compliance_bundle "\<lambda>l v. LeafT l v" "\<lambda>a b. NodeT a b" "\<lambda>p r. ChainT p r"
proof
  fix l v v' show "LeafT l v = LeafT l v' \<Longrightarrow> v = v'" by simp
next
  fix a b a' b' show "NodeT a b = NodeT a' b' \<Longrightarrow> a = a'" by simp
next
  fix a b a' b' show "NodeT a b = NodeT a' b' \<Longrightarrow> b = b'" by simp
next
  fix p r r' show "ChainT p r = ChainT p r' \<Longrightarrow> r = r'" by simp
next
  fix p p' r show "ChainT p r = ChainT p' r \<Longrightarrow> p = p'" by simp
qed

end
