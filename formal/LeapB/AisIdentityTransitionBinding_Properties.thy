theory AisIdentityTransitionBinding_Properties
  imports Main
begin

(*
 * AisIdentityTransitionBinding_Properties.thy — AITB (Invention #49)
 *
 * Sibling of RotorCRTA_Properties.thy: extends CRTA (Invention #01) by
 * binding an AIS vessel identity pair (mmsi, navStatus) explicitly into
 * every HMAC tag link, closing an identity-substitution gap analogous to
 * the rotation-substitution gap Rotor CRTA (#37) closes.
 *
 *   tau_n = HMAC(key, canon({mmsi, navStatus, payloadHash, sequence
 *                             [, prevTag]}))
 *
 * Properties proved here:
 *   AITB.1  aitb_identity_binding   — distinct (mmsi, navStatus) pairs → distinct tags
 *   AITB.2  aitb_gap_closure        — standard CRTA is blind to identity substitution; AITB is not
 *   AITB.3  aitb_null_guard_sound   — the null-MMSI sentinel (0) is a sound, uniquely-identified guard
 *)

type_synonym Identity = "nat \<times> string"   (* (mmsi, navStatus) *)

locale AITB_Crypto =
  fixes aitb_prf :: "string \<Rightarrow> string \<Rightarrow> string"
    and aitb_canon :: "(string \<times> string) list \<Rightarrow> string"
    and aitb_nat_to_string :: "nat \<Rightarrow> string"
  assumes aitb_prf_fixed_key_injective:
      "aitb_prf k m1 = aitb_prf k m2 \<Longrightarrow> m1 = m2"
    and aitb_canon_injective:
      "aitb_canon fs1 = aitb_canon fs2 \<Longrightarrow> fs1 = fs2"
    and aitb_nat_to_string_injective:
      "aitb_nat_to_string n1 = aitb_nat_to_string n2 \<Longrightarrow> n1 = n2"
begin

(* These assumptions have consistent models: use an injective natural-number
   encoding, a countable injective list encoding, and identity on PRF messages. *)

definition crta_tag :: "string \<Rightarrow> string \<Rightarrow> string \<Rightarrow> nat \<Rightarrow> string option \<Rightarrow> string" where
  "crta_tag key codebookId bits seq prevTag =
     aitb_prf key (aitb_canon ([(''codebookId'', codebookId),
                      (''bits'', bits),
                       (''sequence'', aitb_nat_to_string seq)]
                     @ (case prevTag of None \<Rightarrow> [] | Some t \<Rightarrow> [(''prevTag'', t)])))"

definition crta_tag_for_identity ::
  "string \<Rightarrow> Identity \<Rightarrow> string \<Rightarrow> string \<Rightarrow> nat \<Rightarrow> string option \<Rightarrow> string" where
  "crta_tag_for_identity key ident codebookId bits seq prev =
     crta_tag key codebookId bits seq prev"

definition aitb_tag :: "string \<Rightarrow> Identity \<Rightarrow> string \<Rightarrow> nat \<Rightarrow> string option \<Rightarrow> string" where
  "aitb_tag key ident payloadHash seq prevTag =
      aitb_prf key (aitb_canon ([(''mmsi'', aitb_nat_to_string (fst ident)),
                      (''navStatus'', snd ident),
                      (''payloadHash'', payloadHash),
                       (''sequence'', aitb_nat_to_string seq)]
                     @ (case prevTag of None \<Rightarrow> [] | Some t \<Rightarrow> [(''prevTag'', t)])))"

(* ── AITB.1 — Identity-state binding ─────────────────────────────────────
   For fixed (payloadHash, seq, key, prevTag), distinct identities yield
   distinct tags, assuming the stated injective encodings. *)

theorem aitb_identity_binding:
  assumes "ident \<noteq> ident'"
  shows "aitb_tag key ident h seq prev \<noteq> aitb_tag key ident' h seq prev"
proof
  assume eq: "aitb_tag key ident h seq prev = aitb_tag key ident' h seq prev"
  from eq have
    "aitb_prf key (aitb_canon ([(''mmsi'', aitb_nat_to_string (fst ident)), (''navStatus'', snd ident),
                       (''payloadHash'', h), (''sequence'', aitb_nat_to_string seq)]
                       @ (case prev of None \<Rightarrow> [] | Some t \<Rightarrow> [(''prevTag'', t)])))
    = aitb_prf key (aitb_canon ([(''mmsi'', aitb_nat_to_string (fst ident')), (''navStatus'', snd ident'),
                       (''payloadHash'', h), (''sequence'', aitb_nat_to_string seq)]
                       @ (case prev of None \<Rightarrow> [] | Some t \<Rightarrow> [(''prevTag'', t)])))"
    by (simp add: aitb_tag_def)
  then have
     "aitb_canon ([(''mmsi'', aitb_nat_to_string (fst ident)), (''navStatus'', snd ident),
              (''payloadHash'', h), (''sequence'', aitb_nat_to_string seq)]
              @ (case prev of None \<Rightarrow> [] | Some t \<Rightarrow> [(''prevTag'', t)]))
    = aitb_canon ([(''mmsi'', aitb_nat_to_string (fst ident')), (''navStatus'', snd ident'),
              (''payloadHash'', h), (''sequence'', aitb_nat_to_string seq)]
              @ (case prev of None \<Rightarrow> [] | Some t \<Rightarrow> [(''prevTag'', t)]))"
     by (rule aitb_prf_fixed_key_injective)
  then have full_eq:
    "([(''mmsi'', aitb_nat_to_string (fst ident)), (''navStatus'', snd ident),
       (''payloadHash'', h), (''sequence'', aitb_nat_to_string seq)]
       @ (case prev of None \<Rightarrow> [] | Some t \<Rightarrow> [(''prevTag'', t)]))
     = ([(''mmsi'', aitb_nat_to_string (fst ident')), (''navStatus'', snd ident'),
        (''payloadHash'', h), (''sequence'', aitb_nat_to_string seq)]
       @ (case prev of None \<Rightarrow> [] | Some t \<Rightarrow> [(''prevTag'', t)]))"
    by (rule aitb_canon_injective)
  then have
     "[(''mmsi'', aitb_nat_to_string (fst ident)), (''navStatus'', snd ident)]
    = [(''mmsi'', aitb_nat_to_string (fst ident')), (''navStatus'', snd ident')]"
    using full_eq by (simp add: append_eq_append_conv)
  then have "fst ident = fst ident' \<and> snd ident = snd ident'"
    using aitb_nat_to_string_injective by auto
  then have "ident = ident'" by (cases ident; cases ident'; auto)
  with \<open>ident \<noteq> ident'\<close> show False by contradiction
qed

(* ── AITB.2 — Gap closure ────────────────────────────────────────────────
   Standard CRTA does not bind identity; when the encoded bits are equal
   under two different identities (an identity-invariant codec), standard
   CRTA cannot distinguish them, while AITB.1 shows AITB always can. *)

theorem aitb_gap_closure:
  assumes "ident \<noteq> ident'"
  shows "crta_tag_for_identity key ident codebookId bits seq prev =
         crta_tag_for_identity key ident' codebookId bits seq prev"
    and "aitb_tag key ident h seq prev \<noteq> aitb_tag key ident' h seq prev"
proof -
  show "crta_tag_for_identity key ident codebookId bits seq prev =
        crta_tag_for_identity key ident' codebookId bits seq prev"
    unfolding crta_tag_for_identity_def by simp
next
  show "aitb_tag key ident h seq prev \<noteq> aitb_tag key ident' h seq prev"
    using aitb_identity_binding assms by blast
qed

(* ── AITB.3 — Null-MMSI sentinel soundness ──────────────────────────────
   0 is not a valid 9-digit MMSI; the sentinel identifies exactly the pairs
   whose mmsi component is 0, so a caller cannot accidentally construct a
   "populated" identity that collides with the reserved guard value. *)

definition isNullMmsi :: "Identity \<Rightarrow> bool" where
  "isNullMmsi ident \<equiv> fst ident = 0"

theorem aitb_null_guard_sound:
  assumes "isNullMmsi ident" and "isNullMmsi ident'"
      and "snd ident = snd ident'"
  shows "ident = ident'"
  using assms unfolding isNullMmsi_def by (cases ident; cases ident'; auto)

end

end
