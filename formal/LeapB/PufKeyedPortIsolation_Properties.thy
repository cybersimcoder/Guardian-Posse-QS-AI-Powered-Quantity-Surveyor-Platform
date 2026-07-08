theory PufKeyedPortIsolation_Properties
  imports Main
begin

(*
 * PufKeyedPortIsolation_Properties.thy — PKPI (Invention #48, PCM-XXVI)
 *
 * Composes PCM-III (DualPortIsolation) and PCM-IV (PUFKeyManager). Formalises
 * that the two HMAC-derived per-port sub-keys are distinct (key separation)
 * and that a tag computed under one port's sub-key cannot verify under the
 * other's (cross-port replay rejection).
 *
 * Properties proved here:
 *   PKPI.1  pkpi_key_separation        — keyA ≠ keyB for any root key
 *   PKPI.2  pkpi_cross_port_rejection  — a genuine Port-B tag fails a Port-A claim
 *)

(* PRF model, as in the CRTA/RotorCRTA theories: HMAC-SHA256 modelled as a
   keyed function that is (a) injective in the message for a fixed key, and
   (b) does not collide across two DIFFERENT keys on the same message — the
   standard PRF non-collision assumption used throughout this portfolio. *)
axiomatization prf :: "string ⇒ string ⇒ string"
  where
    prf_fixed_key_injective: "prf k m1 = prf k m2 ⟹ m1 = m2"
  and
    prf_cross_key_noncollision: "prf k1 m = prf k2 m ⟹ k1 = k2"

axiomatization canon :: "(string × string) list ⇒ string"
  where canon_injective: "canon fs1 = canon fs2 ⟹ fs1 = fs2"

(* Domain-separated port key derivation: keyA/keyB are prf applied to the
   root key with distinct labels ("PORT-A" / "PORT-B"). *)

definition derivePortKey :: "string ⇒ bool ⇒ string" where
  "derivePortKey pufKey isPortA ≡
     prf pufKey (canon [(''label'', if isPortA then ''PORT-A'' else ''PORT-B'')])"

(* ── PKPI.1 — Key separation ──────────────────────────────────────────── *)

theorem PKPI_1_key_separation:
  "derivePortKey pufKey True ≠ derivePortKey pufKey False"
proof
  assume eq: "derivePortKey pufKey True = derivePortKey pufKey False"
  then have "prf pufKey (canon [(''label'', ''PORT-A'')])
           = prf pufKey (canon [(''label'', ''PORT-B'')])"
    unfolding derivePortKey_def by simp
  then have "canon [(''label'', ''PORT-A'')] = canon [(''label'', ''PORT-B'')]"
    by (rule prf_fixed_key_injective)
  then have "[(''label'', ''PORT-A'')] = [(''label'', ''PORT-B'')]"
    by (rule canon_injective)
  then show False by simp
qed

(* ── Access tag under a chosen port key ──────────────────────────────── *)

definition accessTag :: "string ⇒ nat ⇒ bool ⇒ nat ⇒ string" where
  "accessTag portKey patternIndex isDecode seq ≡
     prf portKey (canon [(''patternIndex'', show patternIndex),
                          (''mode'', if isDecode then ''decode'' else ''encode''),
                          (''sequence'', show seq)])"

definition pkpiTag :: "string ⇒ nat ⇒ bool ⇒ nat ⇒ string" where
  "pkpiTag pufKey patternIndex isDecode seq ≡
     accessTag (derivePortKey pufKey isDecode) patternIndex isDecode seq"

definition pkpiVerify :: "string ⇒ nat ⇒ bool ⇒ nat ⇒ bool ⇒ string ⇒ bool" where
  "pkpiVerify pufKey patternIndex isDecode seq claimedIsPortA tag ≡
     (accessTag (derivePortKey pufKey claimedIsPortA) patternIndex isDecode seq = tag)"

(* ── PKPI.2 — Cross-port replay rejection ────────────────────────────────
   A tag genuinely produced for Port B (isDecode = False) cannot verify
   against a Port A claim: that would require derivePortKey pufKey True and
   derivePortKey pufKey False to collide on the same message, which
   prf_cross_key_noncollision rules out unless the two keys are equal —
   contradicting PKPI.1. *)

theorem PKPI_2_cross_port_rejection:
  assumes "tag = pkpiTag pufKey patternIndex False seq"  (* genuine Port B tag *)
  shows "¬ pkpiVerify pufKey patternIndex False seq True tag"
proof
  assume verify: "pkpiVerify pufKey patternIndex False seq True tag"
  from assms have tagB: "tag = accessTag (derivePortKey pufKey False) patternIndex False seq"
    unfolding pkpiTag_def by simp
  from verify have tagA: "accessTag (derivePortKey pufKey True) patternIndex False seq = tag"
    unfolding pkpiVerify_def by simp
  from tagA tagB have eqTags:
    "accessTag (derivePortKey pufKey True) patternIndex False seq
   = accessTag (derivePortKey pufKey False) patternIndex False seq" by simp
  let ?msg = "canon [(''patternIndex'', show patternIndex), (''mode'', ''encode''), (''sequence'', show seq)]"
  from eqTags have "prf (derivePortKey pufKey True) ?msg = prf (derivePortKey pufKey False) ?msg"
    unfolding accessTag_def by simp
  then have keysEq: "derivePortKey pufKey True = derivePortKey pufKey False"
    by (rule prf_cross_key_noncollision)
  from keysEq PKPI_1_key_separation show False by simp
qed

end
