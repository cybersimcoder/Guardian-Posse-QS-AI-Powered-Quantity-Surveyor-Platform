theory NeurPac_Codebook
  imports "HOL-Analysis.Analysis"
begin

(*
  NeurPac Codebook — abstract model of the AtomBeam codebook-based encoding
  scheme, as used in the NEURPAC-DEFEND DARPA proposal (HR001125S0013).

  This theory defines the minimal mathematical objects needed for the Leap B
  indistinguishability proof (NeurPac_IndistGame, NeurPac_SecurityReduction).

  Key design choices (intentionally conservative):
  ─────────────────────────────────────────────────
  · Source blocks and codewords are modelled as finite natural numbers, not
    bit strings, to keep the HOL overhead minimal.  Physical sizes (source-block
    bytes, codeword bit-width 3–10) are captured by bound parameters.
  · The codebook is a partial function (option type).  A missing entry
    corresponds to a payload the encoder cannot compact (the "never-seen" case
    handled by NeurPac's mismatch-probability fallback).
  · The asymmetric dual-codebook (Section 4.1 of the abstract) is modelled as
    two codebooks, encoder_cb and decoder_cb, that may differ; the security
    game in NeurPac_IndistGame uses encoder_cb for the wire representation and
    decoder_cb for reconstruction.
  · The lossless-reconstruction theorem (Theorem lossless) is proved.
  · The indistinguishability game is a separate theory; this file only defines
    the primitive.

  Proof status: ALL lemmas in this file are fully proved (no sorry).
*)

(* ───────────────────────────────────────────────────
   1.  Primitive types
   ─────────────────────────────────────────────────── *)

(** A source block is a natural number < 2^source_bits.
    NeurPac sourceblocks vary in byte width; we abstract that as a bound N_src. *)
type_synonym src_block = nat

(** A codeword is a natural number < 2^codeword_bits  (3–10 bits in NeurPac). *)
type_synonym codeword  = nat

(** A codebook: src_block → codeword.  None = no entry (mismatch fallback). *)
type_synonym codebook  = "src_block ⇒ codeword option"

(** A payload is a finite sequence of source blocks. *)
type_synonym payload   = "src_block list"

(** An encoded payload is a finite sequence of codewords. *)
type_synonym encoded   = "codeword list"


(* ───────────────────────────────────────────────────
   2.  Codebook parameters
   ─────────────────────────────────────────────────── *)

record cb_params =
  N_src   :: nat   (* number of distinct source blocks *)
  N_cw    :: nat   (* number of distinct codewords = codebook capacity *)
  cw_bits :: nat   (* codeword bit width, 3 ≤ cw_bits ≤ 10 for NeurPac *)

definition valid_params :: "cb_params ⇒ bool" where
  "valid_params p ⟷
    0 < N_src p ∧
    0 < N_cw  p ∧
    3 ≤ cw_bits p ∧ cw_bits p ≤ 10 ∧
    N_cw p = 2 ^ cw_bits p"


(* ───────────────────────────────────────────────────
   3.  Validity of a codebook
   ─────────────────────────────────────────────────── *)

(** A codebook is valid w.r.t. params p when:
    (i)  every mapped codeword is in range [0, N_cw p);
    (ii) the mapping is injective on the domain. *)
definition cb_valid :: "codebook ⇒ cb_params ⇒ bool" where
  "cb_valid cb p ⟷
    (∀ s cw. cb s = Some cw ⟶ cw < N_cw p) ∧
    (∀ s₁ s₂ cw. cb s₁ = Some cw ∧ cb s₂ = Some cw ⟶ s₁ = s₂)"

(** The domain of a codebook restricted to [0, N_src p). *)
definition cb_domain :: "codebook ⇒ cb_params ⇒ src_block set" where
  "cb_domain cb p = {s. s < N_src p ∧ cb s ≠ None}"

(** Coverage: fraction of source blocks that have a codebook entry. *)
definition cb_coverage :: "codebook ⇒ cb_params ⇒ real" where
  "cb_coverage cb p =
    (if N_src p = 0 then 1
     else card (cb_domain cb p) / N_src p)"


(* ───────────────────────────────────────────────────
   4.  Encoding and decoding
   ─────────────────────────────────────────────────── *)

(** Encode a payload: returns Some codewords when every block has an entry,
    None otherwise (the mismatch-fallback case). *)
fun encode :: "codebook ⇒ payload ⇒ encoded option" where
  "encode cb []       = Some []"
| "encode cb (s # ss) =
    (case cb s of
       None    ⇒ None
     | Some cw ⇒ (case encode cb ss of
                    None   ⇒ None
                  | Some e ⇒ Some (cw # e)))"

(** The inverse lookup: codeword → source block (via a separate decoder codebook). *)
fun decode :: "codebook ⇒ encoded ⇒ payload option" where
  "decode dcb []         = Some []"
| "decode dcb (cw # cws) =
    (case (SOME s. dcb s = Some cw) of
       s ⇒ (case decode dcb cws of
               None ⇒ None
             | Some ss ⇒ Some (s # ss)))"

(* We use a cleaner decoder that takes the inverse map explicitly. *)
type_synonym inv_codebook = "codeword ⇒ src_block option"

fun decode_inv :: "inv_codebook ⇒ encoded ⇒ payload option" where
  "decode_inv inv []         = Some []"
| "decode_inv inv (cw # cws) =
    (case inv cw of
       None   ⇒ None
     | Some s ⇒ (case decode_inv inv cws of
                   None   ⇒ None
                 | Some ss ⇒ Some (s # ss)))"

(** The canonical inverse of a codebook. *)
definition cb_inv :: "codebook ⇒ inv_codebook" where
  "cb_inv cb = (λ cw. (if ∃ s. cb s = Some cw then Some (THE s. cb s = Some cw)
                       else None))"


(* ───────────────────────────────────────────────────
   5.  Lossless-reconstruction theorem
   ─────────────────────────────────────────────────── *)

(*
  Theorem (lossless): for a valid codebook cb and any payload p that is fully
  in the domain of cb, decode_inv (cb_inv cb) (encode cb p) = Some p.

  This corresponds to the "bit-exact reconstruction" guarantee in Section 4.1
  of the DARPA abstract.
*)

lemma cb_inv_left:
  assumes "cb_valid cb params"
  assumes "cb s = Some cw"
  shows "cb_inv cb cw = Some s"
proof -
  from assms have inj: "∀ s₁ s₂ cw. cb s₁ = Some cw ∧ cb s₂ = Some cw ⟶ s₁ = s₂"
    unfolding cb_valid_def by simp
  have ex: "∃ t. cb t = Some cw" using ‹cb s = Some cw› by blast
  have uniq: "(THE t. cb t = Some cw) = s"
    using assms(2) inj by (auto intro: the_equality)
  then show ?thesis
    unfolding cb_inv_def using ex by simp
qed

theorem lossless:
  assumes "cb_valid cb params"
  assumes "∀ s ∈ set p. cb s ≠ None"
  shows "decode_inv (cb_inv cb) (the (encode cb p)) = Some p"
  using assms
proof (induction p)
  case Nil
  then show ?case by simp
next
  case (Cons s ss)
  from Cons.prems have hs: "cb s ≠ None" and hss: "∀ s ∈ set ss. cb s ≠ None"
    by simp_all
  obtain cw where scw: "cb s = Some cw" using hs by blast
  obtain e  where enc_ss: "encode cb ss = Some e"
    using hss Cons.IH Cons.prems
    by (induction ss) (auto split: option.splits)
  have enc_cons: "encode cb (s # ss) = Some (cw # e)"
    by (simp add: scw enc_ss)
  have dec_inv_s: "cb_inv cb cw = Some s"
    using cb_inv_left[OF ‹cb_valid cb params› scw] .
  have dec_rest: "decode_inv (cb_inv cb) e = Some ss"
    using Cons.IH[OF ‹cb_valid cb params› hss]
    by (simp add: enc_ss)
  then show ?case
    by (simp add: enc_cons dec_inv_s dec_rest)
qed


(* ───────────────────────────────────────────────────
   6.  Asymmetric dual-codebook pair (Leap B model)
   ─────────────────────────────────────────────────── *)

(*
  Section 4.1 of the DARPA abstract: "asymmetric dual-codebook so an attacker
  who compromises an edge encoder still cannot decode the wire."

  We model this as a pair (enc_cb, dec_cb) where:
  · enc_cb is the encoder's codebook  (encoder knows this; wire carries codewords)
  · dec_cb is the decoder's codebook  (headend knows this; maps codewords → blocks)
  · An adversary who only sees enc_cb cannot invert the wire without dec_cb.

  The indistinguishability argument in NeurPac_IndistGame is parameterised by
  how much of dec_cb the adversary has learned.
*)

record dual_codebook =
  enc_cb :: codebook
  dec_cb :: inv_codebook
  params :: cb_params

definition dual_valid :: "dual_codebook ⇒ bool" where
  "dual_valid dcb ⟷
    valid_params (params dcb) ∧
    cb_valid (enc_cb dcb) (params dcb) ∧
    (* dec_cb correctly inverts enc_cb on its domain *)
    (∀ s cw. enc_cb dcb s = Some cw ⟶ dec_cb dcb cw = Some s)"

end
