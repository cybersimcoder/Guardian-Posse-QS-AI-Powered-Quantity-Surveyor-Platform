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
 *   PKPI.1  pkpi_key_separation        — keyA and keyB differ for any root key
 *   PKPI.2  pkpi_cross_port_rejection  — a genuine Port-B tag fails a Port-A claim
 *)

(* Idealized HMAC model: its locale assumptions give fixed-key message
   injectivity and cross-key non-collision.  These are modeling assumptions,
   not a proof of properties of a concrete HMAC implementation. *)
locale pkpi_crypto =
  fixes hmac :: "string \<Rightarrow> string \<Rightarrow> string"
    and canon :: "(string \<times> nat) list \<Rightarrow> string"
  assumes hmac_fixed_key_injective: "hmac k m1 = hmac k m2 \<Longrightarrow> m1 = m2"
    and hmac_cross_key_noncollision: "hmac k1 m = hmac k2 m \<Longrightarrow> k1 = k2"
    and port_label_separated:
      "canon [(''label'', 1)] \<noteq> canon [(''label'', 0)]"
begin

(* Domain-separated port key derivation: the distinct numeric labels 1/0
   model the implementation's "PORT-A"/"PORT-B" domain labels. *)

definition derivePortKey :: "string \<Rightarrow> bool \<Rightarrow> string" where
  "derivePortKey pufKey isPortA \<equiv>
      hmac pufKey (canon [(''label'', if isPortA then 1 else 0)])"

(* ── PKPI.1 — Key separation ──────────────────────────────────────────── *)

theorem PKPI_1_key_separation:
  "derivePortKey pufKey True \<noteq> derivePortKey pufKey False"
proof
  assume eq: "derivePortKey pufKey True = derivePortKey pufKey False"
  then have "hmac pufKey (canon [(''label'', 1)])
           = hmac pufKey (canon [(''label'', 0)])"
    unfolding derivePortKey_def by simp
  then have "canon [(''label'', 1)] = canon [(''label'', 0)]"
    by (rule hmac_fixed_key_injective)
  with port_label_separated show False by contradiction
qed

(* ── Access tag under a chosen port key ──────────────────────────────── *)

definition accessTag :: "string \<Rightarrow> nat \<Rightarrow> bool \<Rightarrow> nat \<Rightarrow> string" where
  "accessTag portKey patternIndex isDecode seq \<equiv>
     hmac portKey (canon [(''patternIndex'', patternIndex),
                          (''mode'', if isDecode then 1 else 0),
                          (''sequence'', seq)])"

definition pkpiTag :: "string \<Rightarrow> nat \<Rightarrow> bool \<Rightarrow> nat \<Rightarrow> string" where
  "pkpiTag pufKey patternIndex isDecode seq \<equiv>
     accessTag (derivePortKey pufKey isDecode) patternIndex isDecode seq"

definition pkpiVerify :: "string \<Rightarrow> nat \<Rightarrow> bool \<Rightarrow> nat \<Rightarrow> bool \<Rightarrow> string \<Rightarrow> bool" where
  "pkpiVerify pufKey patternIndex isDecode seq claimedIsPortA tag \<equiv>
     (accessTag (derivePortKey pufKey claimedIsPortA) patternIndex isDecode seq = tag)"

(* ── PKPI.2 — Cross-port replay rejection ────────────────────────────────
   A tag genuinely produced for Port B (isDecode = False) cannot verify
   against a Port A claim: that would require derivePortKey pufKey True and
   derivePortKey pufKey False to collide on the same message, which
   hmac_cross_key_noncollision rules out unless the two keys are equal —
   contradicting PKPI.1. *)

theorem PKPI_2_cross_port_rejection:
  assumes "tag = pkpiTag pufKey patternIndex False seq"  (* genuine Port B tag *)
  shows "\<not> pkpiVerify pufKey patternIndex False seq True tag"
proof
  assume verify: "pkpiVerify pufKey patternIndex False seq True tag"
  from assms have tagB: "tag = accessTag (derivePortKey pufKey False) patternIndex False seq"
    unfolding pkpiTag_def by simp
  from verify have tagA: "accessTag (derivePortKey pufKey True) patternIndex False seq = tag"
    unfolding pkpiVerify_def by simp
  from tagA tagB have eqTags:
    "accessTag (derivePortKey pufKey True) patternIndex False seq
   = accessTag (derivePortKey pufKey False) patternIndex False seq" by simp
  let ?msg = "canon [(''patternIndex'', patternIndex), (''mode'', 0), (''sequence'', seq)]"
  from eqTags have "hmac (derivePortKey pufKey True) ?msg = hmac (derivePortKey pufKey False) ?msg"
    unfolding accessTag_def by simp
  then have keysEq: "derivePortKey pufKey True = derivePortKey pufKey False"
    by (rule hmac_cross_key_noncollision)
  from keysEq PKPI_1_key_separation show False by simp
qed

end

end
