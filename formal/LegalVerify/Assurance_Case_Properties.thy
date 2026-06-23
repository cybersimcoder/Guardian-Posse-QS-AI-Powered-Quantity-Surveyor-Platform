theory Assurance_Case_Properties
  imports Main
begin

(*
  ARCOS-methodology-aligned Assurance Case — Isabelle/HOL machine-checked properties.
  Invention #12 (Patent application in preparation).

  WHAT THIS IS
  ────────────
  Each Verified Legal AI run emits a per-run ASSURANCE CASE: a claim → argument →
  evidence graph in GSN/SACM-ALIGNED notation. Every node carries a content digest

    node_digest = H( NODE_PREFIX ++ encode(node) )

  and the whole argument is folded, left to right, into ONE case root that is SEEDED
  from the run's Verifiable Compliance Bundle root (Invention #11):

    seed          = H( SEED_PREFIX ++ bundle_root )
    acc_0         = seed
    acc_{i+1}     = H( FOLD_PREFIX ++ acc_i ++ node_digest_i )
    case_root     = acc_n

  So the case is cryptographically BOUND to the #11 bundle: the same argument folded
  over a different evidence bundle yields a different case root, and editing any
  argument node changes its digest and hence the root.

  HONEST SCOPE
  ────────────
  * "ARCOS-methodology-aligned" and "GSN/SACM-aligned" describe NOTATION and
    METHODOLOGY only. This is NOT an ARCOS certification, NOT a DO-178C credit, and
    NOT an OMG SACM / GSN Community Standard conformance certification.
  * SHA-256, hash folds and Merkle commitments are CLASSICAL primitives. The novelty
    claimed is the COMBINATION — a per-run, theorem-grounded argument graph folded
    into one digest bound to the six-leaf compliance bundle — not the primitives.
  * The construction is SINGLE-WRITER and tamper-EVIDENT (any edit is detectable by
    recomputation), NOT tamper-PROOF. A writer who controls the store can rewrite the
    whole case; what they cannot do is exhibit an edited node, or a different bound
    bundle root, that still folds to a previously-published case root.
  * The injectivity hypotheses below are the standard ALGEBRAIC IDEALIZATION of
    (i) SHA-256 collision resistance and (ii) the fixed-length, domain-separated
    encoding that makes the fold operands unambiguously recoverable. We do not prove
    computational hardness (outside HOL's scope); under the collision-resistance
    hypothesis we prove the STRUCTURAL binding properties the construction relies on.
    This mirrors Compliance_Bundle_Properties.thy (#11) and LCRA_Properties.thy (#07).

  PROPERTIES PROVED  (no sorry in this file)
  ──────────────────
    AC0  FOLD-INJ      The left fold is injective in the accumulator seed AND the
                       node-digest sequence (over equal-length sequences).
                       (acc_inj)
    AC1  CASE-BINDING  Editing any node in the argument (changing the digest list)
                       changes the case root.                       (case_binding)
    AC2  SEED-BINDING  Rebinding the same argument to a different compliance-bundle
                       root changes the case root — the case cannot be transplanted
                       onto a different evidence bundle undetected.  (seed_binding)
    AC3  NODE-EDIT     Lifting AC1 through injective per-node digesting: editing the
                       argument node CONTENT changes the case root.
                       (node_edit_detectable)
*)

(* ─────────────────────────────────────────────────────────────────────────────
   1.  Collision-resistance locale
   ─────────────────────────────────────────────────────────────────────────────

   We fix three abstract operators and assume the structural consequences of
   collision resistance + fixed-length, domain-separated encoding:

     seed b   = H( SEED_PREFIX ++ b )                 (b = bound bundle root)
     step a d = H( FOLD_PREFIX ++ a ++ d )            (a, d fixed-length)
     ndig n   = H( NODE_PREFIX ++ encode n )          (per-node content digest)

   seed_inj    : the seed determines the bound bundle root.
   step_inj_l  : a fold step's accumulator operand is recoverable.
   step_inj_r  : a fold step's node-digest operand is recoverable.
   ndig_inj    : a node digest determines the node content.                     *)

locale assurance_case =
  fixes seed :: "'h \<Rightarrow> 'h"
    and step :: "'h \<Rightarrow> 'h \<Rightarrow> 'h"
    and ndig :: "'n \<Rightarrow> 'h"
  assumes seed_inj:   "\<And>b b'. seed b = seed b' \<Longrightarrow> b = b'"
      and step_inj_l: "\<And>a d a' d'. step a d = step a' d' \<Longrightarrow> a = a'"
      and step_inj_r: "\<And>a d a' d'. step a d = step a' d' \<Longrightarrow> d = d'"
      and ndig_inj:   "\<And>n n'. ndig n = ndig n' \<Longrightarrow> n = n'"
begin

(* ─────────────────────────────────────────────────────────────────────────────
   2.  The fold (left fold, matching assuranceCase.ts)
   ───────────────────────────────────────────────────────────────────────────── *)

primrec foldacc :: "'h \<Rightarrow> 'h list \<Rightarrow> 'h" where
  "foldacc s [] = s"
| "foldacc s (d # ds) = foldacc (step s d) ds"

definition case_root :: "'h \<Rightarrow> 'h list \<Rightarrow> 'h" where
  "case_root b ds = foldacc (seed b) ds"

(* ─────────────────────────────────────────────────────────────────────────────
   3.  AC0 — the fold is injective in (seed, digest list) over equal lengths
   ───────────────────────────────────────────────────────────────────────────── *)

lemma acc_inj:
  "length ds = length ds' \<Longrightarrow> foldacc s ds = foldacc s' ds'
     \<Longrightarrow> s = s' \<and> ds = ds'"
proof (induct ds arbitrary: s s' ds')
  case Nil
  then show ?case by (cases ds') auto
next
  case (Cons d rest)
  from Cons.prems(1) obtain d' rest'
    where ds': "ds' = d' # rest'" and len: "length rest = length rest'"
    by (cases ds') auto
  from Cons.prems(2) ds'
  have fold_eq: "foldacc (step s d) rest = foldacc (step s' d') rest'" by simp
  from Cons.hyps[OF len fold_eq]
  have step_eq: "step s d = step s' d'" and rest_eq: "rest = rest'" by auto
  from step_eq have "s = s'" by (rule step_inj_l)
  moreover from step_eq have "d = d'" by (rule step_inj_r)
  ultimately show ?case using ds' rest_eq by simp
qed

theorem case_root_inj:
  assumes "length ds = length ds'"
      and "case_root b ds = case_root b' ds'"
  shows "b = b' \<and> ds = ds'"
proof -
  from assms(2) have "foldacc (seed b) ds = foldacc (seed b') ds'"
    unfolding case_root_def .
  from acc_inj[OF assms(1) this]
  have seed_eq: "seed b = seed b'" and "ds = ds'" by auto
  from seed_eq have "b = b'" by (rule seed_inj)
  with \<open>ds = ds'\<close> show ?thesis by simp
qed

(* ─────────────────────────────────────────────────────────────────────────────
   4.  AC1 — editing the argument (digest sequence) changes the case root
   ───────────────────────────────────────────────────────────────────────────── *)

corollary case_binding:
  assumes "length ds = length ds'" and "ds \<noteq> ds'"
  shows "case_root b ds \<noteq> case_root b ds'"
proof
  assume "case_root b ds = case_root b ds'"
  from case_root_inj[OF assms(1) this] have "ds = ds'" by simp
  with assms(2) show False by simp
qed

(* ─────────────────────────────────────────────────────────────────────────────
   5.  AC2 — rebinding to a different bundle root changes the case root
   ───────────────────────────────────────────────────────────────────────────── *)

corollary seed_binding:
  assumes "length ds = length ds'" and "b \<noteq> b'"
  shows "case_root b ds \<noteq> case_root b' ds'"
proof
  assume "case_root b ds = case_root b' ds'"
  from case_root_inj[OF assms(1) this] have "b = b'" by simp
  with assms(2) show False by simp
qed

(* ─────────────────────────────────────────────────────────────────────────────
   6.  AC3 — editing node CONTENT changes the case root (per-node digesting)
   ───────────────────────────────────────────────────────────────────────────── *)

lemma map_ndig_inj:
  assumes "map ndig ns = map ndig ns'"
  shows "ns = ns'"
  using assms
proof (induct ns arbitrary: ns')
  case Nil
  then show ?case by simp
next
  case (Cons a as)
  from Cons.prems obtain b bs where ns': "ns' = b # bs"
    by (cases ns') auto
  with Cons.prems have h: "ndig a = ndig b" and t: "map ndig as = map ndig bs"
    by auto
  from h have "a = b" by (rule ndig_inj)
  moreover from Cons.hyps[OF t] have "as = bs" .
  ultimately show ?case using ns' by simp
qed

definition case_root_n :: "'h \<Rightarrow> 'n list \<Rightarrow> 'h" where
  "case_root_n b ns = case_root b (map ndig ns)"

theorem node_edit_detectable:
  assumes "length ns = length ns'" and "ns \<noteq> ns'"
  shows "case_root_n b ns \<noteq> case_root_n b ns'"
proof
  assume "case_root_n b ns = case_root_n b ns'"
  hence eq: "case_root b (map ndig ns) = case_root b (map ndig ns')"
    unfolding case_root_n_def .
  have len: "length (map ndig ns) = length (map ndig ns')"
    using assms(1) by simp
  from case_root_inj[OF len eq] have "map ndig ns = map ndig ns'" by simp
  from map_ndig_inj[OF this] assms(2) show False by simp
qed

end  (* locale assurance_case *)

(* ─────────────────────────────────────────────────────────────────────────────
   7.  The hypotheses are consistent (a model of the locale exists)
   ─────────────────────────────────────────────────────────────────────────────

   We exhibit a model so the locale assumptions are not vacuously contradictory.
   Plain string concatenation is NOT a model — without a length discipline a fold
   step's two operands are not uniquely decodable, precisely the ambiguity that
   fixed-length SHA-256 outputs remove in practice. Instead we use the free `av`
   datatype, whose constructors are injective and pairwise distinct by construction
   — the abstract counterpart of collision-resistant, domain-separated, fixed-length
   encoding.                                                                       *)

datatype av =
    SeedH av
  | StepH av av
  | NdigH nat

interpretation av_free:
  assurance_case "SeedH" "StepH" "NdigH"
proof
  fix b b' show "SeedH b = SeedH b' \<Longrightarrow> b = b'" by simp
next
  fix a d a' d' show "StepH a d = StepH a' d' \<Longrightarrow> a = a'" by simp
next
  fix a d a' d' show "StepH a d = StepH a' d' \<Longrightarrow> d = d'" by simp
next
  fix n n' show "NdigH n = NdigH n' \<Longrightarrow> n = n'" by simp
qed

end
