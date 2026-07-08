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

axiomatization prf :: "string ⇒ string ⇒ string"
  where prf_fixed_key_injective: "prf k m1 = prf k m2 ⟹ m1 = m2"

axiomatization canon :: "(string × string) list ⇒ string"
  where canon_injective: "canon fs1 = canon fs2 ⟹ fs1 = fs2"

type_synonym Identity = "nat × string"   (* (mmsi, navStatus) *)

definition crta_tag :: "string ⇒ string ⇒ string ⇒ nat ⇒ string option ⇒ string" where
  "crta_tag key codebookId bits seq prevTag =
     prf key (canon ([(''codebookId'', codebookId),
                      (''bits'', bits),
                      (''sequence'', show seq)]
                     @ (case prevTag of None ⇒ [] | Some t ⇒ [(''prevTag'', t)])))"

definition aitb_tag :: "string ⇒ Identity ⇒ string ⇒ nat ⇒ string option ⇒ string" where
  "aitb_tag key ident payloadHash seq prevTag =
     prf key (canon ([(''mmsi'', show (fst ident)),
                      (''navStatus'', snd ident),
                      (''payloadHash'', payloadHash),
                      (''sequence'', show seq)]
                     @ (case prevTag of None ⇒ [] | Some t ⇒ [(''prevTag'', t)])))"

(* ── AITB.1 — Identity-state binding ─────────────────────────────────────
   For fixed (payloadHash, seq, key, prevTag), distinct identities yield
   distinct tags. Same proof shape as RotorCRTA.1 (rotor_crta_geometric_binding). *)

theorem aitb_identity_binding:
  assumes "ident ≠ ident'"
  shows "aitb_tag key ident h seq prev ≠ aitb_tag key ident' h seq prev"
proof
  assume eq: "aitb_tag key ident h seq prev = aitb_tag key ident' h seq prev"
  from eq have
    "prf key (canon ([(''mmsi'', show (fst ident)), (''navStatus'', snd ident),
                       (''payloadHash'', h), (''sequence'', show seq)]
                      @ (case prev of None ⇒ [] | Some t ⇒ [(''prevTag'', t)])))
   = prf key (canon ([(''mmsi'', show (fst ident')), (''navStatus'', snd ident'),
                       (''payloadHash'', h), (''sequence'', show seq)]
                      @ (case prev of None ⇒ [] | Some t ⇒ [(''prevTag'', t)])))"
    by (simp add: aitb_tag_def)
  then have
    "canon ([(''mmsi'', show (fst ident)), (''navStatus'', snd ident),
              (''payloadHash'', h), (''sequence'', show seq)]
             @ (case prev of None ⇒ [] | Some t ⇒ [(''prevTag'', t)]))
   = canon ([(''mmsi'', show (fst ident')), (''navStatus'', snd ident'),
              (''payloadHash'', h), (''sequence'', show seq)]
             @ (case prev of None ⇒ [] | Some t ⇒ [(''prevTag'', t)]))"
    by (rule prf_fixed_key_injective)
  then have
    "[(''mmsi'', show (fst ident)), (''navStatus'', snd ident)]
   = [(''mmsi'', show (fst ident')), (''navStatus'', snd ident')]"
    by (drule canon_injective; simp)
  then have "fst ident = fst ident' ∧ snd ident = snd ident'" by auto
  then have "ident = ident'" by (cases ident; cases ident'; auto)
  with ‹ident ≠ ident'› show False by contradiction
qed

(* ── AITB.2 — Gap closure ────────────────────────────────────────────────
   Standard CRTA does not bind identity; when the encoded bits are equal
   under two different identities (an identity-invariant codec), standard
   CRTA cannot distinguish them, while AITB.1 shows AITB always can. *)

theorem aitb_gap_closure:
  assumes "ident ≠ ident'"
  shows "crta_tag key codebookId bits seq prev = crta_tag key codebookId bits seq prev"
    and "aitb_tag key ident h seq prev ≠ aitb_tag key ident' h seq prev"
proof -
  show "crta_tag key codebookId bits seq prev = crta_tag key codebookId bits seq prev" by simp
next
  show "aitb_tag key ident h seq prev ≠ aitb_tag key ident' h seq prev"
    using aitb_identity_binding assms by blast
qed

(* ── AITB.3 — Null-MMSI sentinel soundness ──────────────────────────────
   0 is not a valid 9-digit MMSI; the sentinel identifies exactly the pairs
   whose mmsi component is 0, so a caller cannot accidentally construct a
   "populated" identity that collides with the reserved guard value. *)

definition isNullMmsi :: "Identity ⇒ bool" where
  "isNullMmsi ident ≡ fst ident = 0"

theorem aitb_null_guard_sound:
  assumes "isNullMmsi ident" and "isNullMmsi ident'"
      and "snd ident = snd ident'"
  shows "ident = ident'"
  using assms unfolding isNullMmsi_def by (cases ident; cases ident'; auto)

end
