theory PufEntropyGatedKeyAdmission_Properties
  imports HOL.Nat
begin

(* ───────────────────────────────────────────────────────────────────────────
   PCM-XXX: PUF Entropy-Gated Key Admission (PEGKA) — Invention GP-#53

   Composes two EXISTING, independently implemented primitives that never
   talk to each other in the implementation:
     - PCM-IV  PUFKeyManager  : derives a PUFDerivedKey carrying a
                                  `minEntropy` field that is computed and then
                                  never read by any downstream tag-computation
                                  site
     - (every) NormBinder / ADNB tag-computation site : takes only a hex key
                                  string, with no path to check its entropy

   Two theorems (mirroring `admitKey` / `admittedAtFloor` in
   pufEntropyGatedKeyAdmission.ts exactly):
     PEGKA.1  Admission soundness         — admitted holds iff the key's
                                              minEntropy meets or exceeds the
                                              floor; the gate never disagrees
                                              with its own stated comparison.
     PEGKA.2  Floor anti-tone monotonicity — raising the floor can only turn
                                              an admitted key into a rejected
                                              one, never the reverse.

   PEGKA.3 (non-invasive extension of an existing CRTA material string when
   no admission is supplied) is a direct structural consequence of
   `buildPegkaMaterial`'s definition — documented in the TypeScript source
   rather than given a separate Isabelle theorem, the same convention used
   for ADNB.3 and PKPI.3, since it follows immediately from the object-
   literal key set/order rather than requiring an independent numeric
   argument.
   ─────────────────────────────────────────────────────────────────────────── *)

(* ── Model ──────────────────────────────────────────────────────────────── *)

(* admitted mirrors admitKey's boolean field exactly: True iff minEntropy
   meets or exceeds floor. Both are modelled as naturals (bits of entropy),
   matching the implementation's non-negative `minEntropy` / `floor`. *)

definition admitted :: "nat \<Rightarrow> nat \<Rightarrow> bool" where
  "admitted minEntropy floor \<equiv> minEntropy \<ge> floor"

(* ── PEGKA.1 — admission soundness ─────────────────────────────────────── *)

theorem PEGKA_1_admission_soundness:
  "admitted minEntropy floor \<longleftrightarrow> minEntropy \<ge> floor"
  unfolding admitted_def by simp

corollary PEGKA_1_rejection_soundness:
  "\<not> admitted minEntropy floor \<longleftrightarrow> minEntropy < floor"
  unfolding admitted_def by (simp add: not_le)

(* ── PEGKA.2 — floor anti-tone monotonicity ───────────────────────────────
   admittedAtFloor re-checks a fixed minEntropy against a NEW floor without
   re-deriving the key; mirrors the implementation's `admittedAtFloor`. *)

definition admittedAtFloor :: "nat \<Rightarrow> nat \<Rightarrow> bool" where
  "admittedAtFloor minEntropy floor \<equiv> admitted minEntropy floor"

theorem PEGKA_2_floor_antitone:
  assumes "f1 \<le> f2" and "admittedAtFloor minEntropy f2"
  shows "admittedAtFloor minEntropy f1"
  using assms unfolding admittedAtFloor_def admitted_def
  by (blast intro: order_trans)

corollary PEGKA_2_rejection_persists:
  assumes "f1 \<le> f2" and "\<not> admittedAtFloor minEntropy f1"
  shows "\<not> admittedAtFloor minEntropy f2"
  using assms PEGKA_2_floor_antitone by blast

(* A key admitted at the strictest (highest) floor in a finite floor sweep is
   admitted at every laxer floor in that sweep — the direct corollary that
   justifies GGEV-style "sweep never regresses" test coverage. *)

corollary PEGKA_2_monotone_across_sweep:
  assumes "f1 \<le> f2" and "f2 \<le> f3" and "admittedAtFloor minEntropy f3"
  shows "admittedAtFloor minEntropy f1 \<and> admittedAtFloor minEntropy f2"
  using assms unfolding admittedAtFloor_def admitted_def
  by (auto intro: order_trans)

end
