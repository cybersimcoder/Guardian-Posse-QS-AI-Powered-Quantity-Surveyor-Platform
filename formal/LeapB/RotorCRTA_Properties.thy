theory RotorCRTA_Properties
  imports Main
begin

(*
 * RotorCRTA_Properties.thy — Rotor-bound CRTA chain on G_k^+
 *
 * Models the four serialized IEEE-754 float32 words of each rotor as natural
 * number word codes, not as unrestricted real-valued components.
 *
 * Rotor CRTA extends CRTA (Invention #01) by binding the geometric state
 * R_n ∈ G_k^+ (a unit quaternion, even-grade motor element) explicitly into
 * every HMAC tag link:
 *
 *   τ_n = HMAC(key, canon({rotorHex: ser(R_n), sourceHash: sha256(S_n),
 *                           sequence: n [, prevTag: τ_{n−1}]}))
 *
 * The locale assumes injective serialization on these word-code tuples.
 * The nat tuple is a countable abstraction of the fixed-width words; an
 * injective delimited encoding is a satisfiability witness.
 *)

(* ── PRF model ──────────────────────────────────────────────────────────── *)

(*
 * The tag and canonicalization properties are local assumptions in the
 * RotorCRTA_Crypto locale, not global axioms.
 *)
type_synonym Rotor = "nat \<times> nat \<times> nat \<times> nat"

(* IEEE-754 float32 word codes for [1.0, 0.0, 0.0, 0.0]. *)
definition R_null :: Rotor where
  "R_null = (of_nat 1065353216, 0, 0, 0)"

locale RotorCRTA_Crypto =
  fixes rotor_prf :: "string \<Rightarrow> string \<Rightarrow> string"
    and rotor_canon :: "(string \<times> string) list \<Rightarrow> string"
    and rotor_nat_to_string :: "nat \<Rightarrow> string"
    and ser :: "Rotor \<Rightarrow> string"
  assumes rotor_prf_injective:
      "rotor_prf k m1 = rotor_prf k m2 \<Longrightarrow> m1 = m2"
    and rotor_canon_injective:
      "rotor_canon fs1 = rotor_canon fs2 \<Longrightarrow> fs1 = fs2"
    and rotor_nat_to_string_injective:
      "rotor_nat_to_string n1 = rotor_nat_to_string n2 \<Longrightarrow> n1 = n2"
    and rotor_ser_injective:
      "ser r1 = ser r2 \<Longrightarrow> r1 = r2"
begin

(* These assumptions are jointly satisfiable: Rotor is countable and injects
   into strings via a delimited encoding; lists of string pairs are countable,
   rotor_prf may be identity on messages, and nat codes have decimal encoding. *)

(* ── Tag definitions ────────────────────────────────────────────────────── *)

(* Standard CRTA tag (no rotor) *)
definition crta_tag :: "string \<Rightarrow> string \<Rightarrow> string \<Rightarrow> nat \<Rightarrow> string option \<Rightarrow> string" where
  "crta_tag key codebookId bits seq prevTag =
     rotor_prf key (rotor_canon ([(''codebookId'', codebookId),
                                  (''bits'', bits),
                                  (''sequence'', rotor_nat_to_string seq)]
                                 @ (case prevTag of None \<Rightarrow> [] | Some t \<Rightarrow> [(''prevTag'', t)])))"

(* Rotor CRTA tag *)
definition rotor_crta_tag ::
  "string \<Rightarrow> Rotor \<Rightarrow> string \<Rightarrow> nat \<Rightarrow> string option \<Rightarrow> string" where
  "rotor_crta_tag key R sourceHash seq prevTag =
     rotor_prf key (rotor_canon ([(''rotorHex'', ser R),
                      (''sourceHash'', sourceHash),
                      (''sequence'', rotor_nat_to_string seq)]
                     @ (case prevTag of None \<Rightarrow> [] | Some t \<Rightarrow> [(''prevTag'', t)])))"

(* ── RotorCRTA.1: Geometric-state binding ──────────────────────────────── *)
theorem rotor_crta_geometric_binding:
  "R \<noteq> R' \<Longrightarrow>
   rotor_crta_tag key R h seq prev \<noteq> rotor_crta_tag key R' h seq prev"
proof
  assume "R \<noteq> R'"
  assume eq: "rotor_crta_tag key R h seq prev = rotor_crta_tag key R' h seq prev"
  from eq have
    "rotor_prf key (rotor_canon ([(''rotorHex'', ser R), (''sourceHash'', h),
                                  (''sequence'', rotor_nat_to_string seq)]
                                 @ (case prev of None \<Rightarrow> [] | Some t \<Rightarrow> [(''prevTag'', t)])))
     = rotor_prf key (rotor_canon ([(''rotorHex'', ser R'), (''sourceHash'', h),
                                    (''sequence'', rotor_nat_to_string seq)]
                                   @ (case prev of None \<Rightarrow> [] | Some t \<Rightarrow> [(''prevTag'', t)])))"
    unfolding rotor_crta_tag_def using rotor_prf_injective by blast
  then have
    "rotor_canon ([(''rotorHex'', ser R), (''sourceHash'', h),
                   (''sequence'', rotor_nat_to_string seq)]
                  @ (case prev of None \<Rightarrow> [] | Some t \<Rightarrow> [(''prevTag'', t)]))
     = rotor_canon ([(''rotorHex'', ser R'), (''sourceHash'', h),
                     (''sequence'', rotor_nat_to_string seq)]
                    @ (case prev of None \<Rightarrow> [] | Some t \<Rightarrow> [(''prevTag'', t)]))"
    by (rule rotor_prf_injective)
  then have
    "[(''rotorHex'', ser R), (''sourceHash'', h), (''sequence'', rotor_nat_to_string seq)]
     @ (case prev of None \<Rightarrow> [] | Some t \<Rightarrow> [(''prevTag'', t)])
     =
     [(''rotorHex'', ser R'), (''sourceHash'', h), (''sequence'', rotor_nat_to_string seq)]
     @ (case prev of None \<Rightarrow> [] | Some t \<Rightarrow> [(''prevTag'', t)])"
    by (rule rotor_canon_injective)
  then have "ser R = ser R'"
    by (simp add: append_eq_append_conv)
  then have "R = R'" by (rule rotor_ser_injective)
  with \<open>R \<noteq> R'\<close> show False by contradiction
qed

(* ── RotorCRTA.2: Gap closure ────────────────────────────────────────────
   The first conclusion is intentionally reflexive: this theory does not model
   codec outputs as functions of rotors, so it only records that standard CRTA
   receives no rotor input. The second conclusion is RotorCRTA.1. *)
theorem rotor_crta_gap_closure:
  fixes R R' :: Rotor and bits :: string
  assumes "R \<noteq> R'"
  shows "crta_tag key codebookId bits seq prev = crta_tag key codebookId bits seq prev"
    and "rotor_crta_tag key R h seq prev \<noteq> rotor_crta_tag key R' h seq prev"
proof -
  show "crta_tag key codebookId bits seq prev = crta_tag key codebookId bits seq prev"
    by simp
next
  show "rotor_crta_tag key R h seq prev \<noteq> rotor_crta_tag key R' h seq prev"
    using rotor_crta_geometric_binding assms by blast
qed

(* ── RotorCRTA.3: Null-rotor sentinel soundness ─────────────────────────── *)
theorem rotor_crta_null_guard_sound:
  "ser r = ser R_null \<Longrightarrow> r = R_null"
  using rotor_ser_injective by blast

end

end
