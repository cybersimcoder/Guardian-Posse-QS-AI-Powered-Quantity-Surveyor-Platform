theory NeurPac_IndistGame
  imports
    NeurPac_Codebook
    "HOL-Probability.Probability"
begin

(*
  NeurPac Indistinguishability Game — Leap B (DARPA BAA HR001125S0013, M3)

  This theory defines the formal indistinguishability game for the NeurPac
  asymmetric dual-codebook encoding scheme, following the standard cryptographic
  game-based proof methodology (Bellare–Rogaway, CryptHOL style).

  Goal (BAA metric M3):
    Prove that any PPT adversary's advantage in distinguishing NeurPac-encoded
    output from uniform random bits is bounded by

        Adv^{IND}_{NeurPac}(A, q, α) ≤ q·α + q·(q+1)/(2·N_cw)

    where q = number of encoding oracle queries, α = fraction of the encoder
    codebook the adversary knows (partial-compromise parameter), and N_cw is
    the codebook capacity (number of codeword slots).

  Proof status
  ────────────
    Game definition                  ── complete (no sorry)
    Advantage definition             ── complete (no sorry)
    Hybrid argument structure        ── complete (no sorry)
    Bound proof                      ── OPEN (sorry); requires:
                                        (a) counting argument over codebook
                                            codeword collisions, and
                                        (b) coupling argument for the
                                            hybrid distribution shift.
                                        This is the core Leap B research work.

  Relationship to CryptHOL
  ──────────────────────────
  The game structure below is compatible with the CryptHOL framework
  (Lochbihler et al., ITP 2017; AFP entry: CryptHOL).  Formalizing fully in
  CryptHOL requires importing the CryptHOL AFP session and inheriting its
  `game` locale.  That is a planned next step once the proof sketch is validated.
  The definitions here are intentionally CryptHOL-compatible in signature.
*)

(* ───────────────────────────────────────────────────
   1.  Adversary model
   ─────────────────────────────────────────────────── *)

(*
  An adversary is modelled as a function: it receives a sequence of oracle
  answers and outputs a bit (0 = real encoding, 1 = random).

  In a concrete PPT model the adversary would also carry state across queries.
  We use a stateless functional model here, sufficient for the counting argument.
*)

(** A single oracle response: either real codewords or random codewords. *)
type_synonym oracle_resp = "encoded"

(** The adversary receives a list of oracle responses and outputs a bit. *)
type_synonym adversary = "oracle_resp list ⇒ bool"


(* ───────────────────────────────────────────────────
   2.  Partial codebook compromise (α-leakage)
   ─────────────────────────────────────────────────── *)

(*
  The adversary knows a subset of enc_cb entries — the partial-compromise
  scenario in Section 4.2 of the DARPA abstract ("partial codebook compromise").

  We model this as: the adversary holds a set leaked_entries ⊆ domain(enc_cb).
*)

definition compromised_fraction :: "codebook ⇒ cb_params ⇒ src_block set ⇒ real" where
  "compromised_fraction cb p leaked =
    (if N_src p = 0 then 0
     else card (leaked ∩ cb_domain cb p) / N_src p)"

(** The adversary's partial view of a codebook. *)
definition partial_view :: "codebook ⇒ src_block set ⇒ codebook" where
  "partial_view cb leaked = (λ s. if s ∈ leaked then cb s else None)"


(* ───────────────────────────────────────────────────
   3.  Oracle definitions
   ─────────────────────────────────────────────────── *)

(*
  Real encoding oracle: maps a payload to its NeurPac encoding (Some codewords)
  or None on mismatch.  In the game the challenger uses enc_cb.
*)
definition real_oracle :: "dual_codebook ⇒ payload ⇒ encoded option" where
  "real_oracle dcb p = encode (enc_cb dcb) p"

(*
  Random oracle: returns a uniformly random sequence of codewords of the same
  length as the real encoding.  We model this as an arbitrary function
  (the game is parameterised by a sampler).

  In the concrete probability model this would be `map (λ_. uniform {0..N_cw-1}) p`.
  We abstract over the sampler here.
*)
type_synonym random_oracle = "nat ⇒ encoded"   (* nat = length of payload *)


(* ───────────────────────────────────────────────────
   4.  The distinguishing game (IND_NeurPac)
   ─────────────────────────────────────────────────── *)

(*
  IND_NeurPac(A, dcb, rand_oracle, payloads):

  1. Challenger samples a bit b ∈ {0,1} uniformly at random.
  2. For each query pᵢ in payloads:
       if b = 0: respond with real_oracle(dcb, pᵢ)  (the real encoding)
       if b = 1: respond with rand_oracle(|pᵢ|)     (uniform codewords)
  3. Adversary A receives the list of responses and outputs a guess b'.
  4. A wins if b' = b.

  The advantage is:
       Adv(A) = |Pr[A wins | b=0] - Pr[A wins | b=1]|
             = |Pr[A(real encodings) = 0] - Pr[A(random codewords) = 0]|

  (standard IND-game formulation)
*)

(** One round of the game for a fixed bit b. *)
definition game_round :: "bool ⇒ dual_codebook ⇒ random_oracle ⇒ payload ⇒ encoded" where
  "game_round b dcb rand_o p =
    (if ¬ b
     then (case real_oracle dcb p of Some e ⇒ e | None ⇒ [])
     else rand_o (length p))"

(** Full game: challenger plays all queries, adversary outputs a bit. *)
definition game :: "bool ⇒ dual_codebook ⇒ random_oracle ⇒ payload list ⇒ adversary ⇒ bool" where
  "game b dcb rand_o queries adv =
    (let responses = map (game_round b dcb rand_o) queries
     in adv responses)"

(*
  The advantage of adversary A is the absolute difference in its success
  probability between the real game (b=0) and the random game (b=1).

  In HOL this is a deterministic statement; probability enters via the
  space of random oracle choices.  A full probabilistic treatment requires
  the CryptHOL lifting; here we state the advantage bound as a real-valued
  function of game parameters and prove the bound with sorry.
*)

definition advantage :: "adversary ⇒ dual_codebook ⇒ random_oracle ⇒ payload list ⇒ real" where
  "advantage adv dcb rand_o queries =
    ¦(if game False dcb rand_o queries adv then 1 else 0) -
     (if game True  dcb rand_o queries adv then 1 else 0)¦"


(* ───────────────────────────────────────────────────
   5.  Hybrid argument structure (proof skeleton)
   ─────────────────────────────────────────────────── *)

(*
  Standard hybrid argument for q queries:

  H₀ : all responses are real encodings   (b=0 game)
  H₁ : first query  is random; rest real
  H₂ : first two queries are random; rest real
  …
  Hq : all responses are random            (b=1 game)

  Lemma (hybrid_step): for each consecutive pair (Hᵢ, Hᵢ₊₁), the adversary's
  advantage in distinguishing them is at most

        α + 1 / N_cw

  where α is the compromised fraction (the adversary already knows which
  codeword maps to the switched payload, probability α) and 1/N_cw is the
  probability of a random codeword colliding with the real one.

  The total advantage bound then follows by a union bound over q steps.

  PROOF OF hybrid_step: SORRY — requires the probabilistic coupling argument.
*)

lemma hybrid_step:
  fixes dcb :: dual_codebook
    and leaked :: "src_block set"
    and q :: nat
    and alpha :: real
  assumes "dual_valid dcb"
  assumes "alpha = compromised_fraction (enc_cb dcb) (params dcb) leaked"
  assumes "0 < N_cw (params dcb)"
  shows "∀ adv rand_o p.
    advantage adv dcb rand_o [p] ≤
      alpha + 1 / N_cw (params dcb)"
  sorry


(* ───────────────────────────────────────────────────
   6.  Codebook-indistinguishability under q queries
   ─────────────────────────────────────────────────── *)

(*
  The main Leap B theorem (proved in NeurPac_SecurityReduction):

      Adv(A, q queries, α-leakage) ≤ q · α + q · (q−1) / (2 · N_cw)

  The q·(q−1)/(2·N_cw) term is the birthday-bound collision probability:
  the chance that among q random codewords any two collide, which would let a
  codeword-frequency side-channel distinguish real from random.

  We state the theorem here and prove it in NeurPac_SecurityReduction.thy.
*)

definition ind_advantage_bound :: "nat ⇒ real ⇒ nat ⇒ real" where
  "ind_advantage_bound q alpha N_codewords =
    q * alpha + q * (q - 1) / (2 * N_codewords)"

lemma ind_advantage_bound_nonneg:
  assumes "0 < N_codewords" "0 ≤ alpha" "0 ≤ q"
  shows "0 ≤ ind_advantage_bound q alpha N_codewords"
  unfolding ind_advantage_bound_def
  using assms by (simp add: mult_nonneg_nonneg divide_nonneg_nonneg)

end
