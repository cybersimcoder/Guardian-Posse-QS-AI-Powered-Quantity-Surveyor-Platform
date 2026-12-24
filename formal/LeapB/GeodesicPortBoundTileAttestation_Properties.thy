theory GeodesicPortBoundTileAttestation_Properties
  imports Main
begin

(* ───────────────────────────────────────────────────────────────────────────
   PCM-XXIX: Geodesic Port-Bound Tile Attestation (GPBTA) — Invention GP-#52

   Composes two EXISTING, independently implemented primitives that never
   talk to each other in the implementation:
     - PCM-III  DualPortIsolation      : flat codebook split into Port A
                                          (indices < split) / Port B
                                          (indices ≥ split)
     - PCM-VIII GeodesicTileNetwork    : partitions the SAME codebook into
                                          joint tiles by geodesic proximity,
                                          with no reference to the port split

   Three theorems (mirroring `classifyTilePort` / `gateTileRoute` in
   geodesicPortBoundTileAttestation.ts exactly):
     GPBTA.1  Classification soundness — a tile's classification always
                                          correctly reflects the port
                                          membership of its own index subset.
     GPBTA.2  Mixed-tile veto soundness — a route to a mixed tile is NEVER
                                          allowed, for any declared mode.
     GPBTA.3  Non-interference          — a route to a pure tile whose sole
                                          port already matches the declared
                                          mode is ALWAYS allowed.
   ─────────────────────────────────────────────────────────────────────────── *)

(* ── Model ──────────────────────────────────────────────────────────────── *)

datatype TileClass = PureA | PureB | Mixed
datatype GpbtaDecision = Allow | Veto

(* classify mirrors classifyTilePort exactly: an empty subset is PureA by
   convention (it makes no port claim, so it can never violate one). *)

definition classify :: "nat set \<Rightarrow> nat \<Rightarrow> TileClass" where
  "classify S split \<equiv>
     if S = {} then PureA
     else if \<forall>i\<in>S. i < split then PureA
     else if \<forall>i\<in>S. i \<ge> split then PureB
     else Mixed"

(* ── GPBTA.1 — classification soundness ────────────────────────────────── *)

theorem GPBTA_1_pureA_sound:
  assumes "classify S split = PureA"
  shows "S = {} \<or> (\<forall>i\<in>S. i < split)"
  using assms unfolding classify_def
  by (metis (full_types) TileClass.distinct(1) TileClass.distinct(3))

theorem GPBTA_1_pureB_sound:
  assumes "classify S split = PureB"
  shows "S \<noteq> {} \<and> (\<forall>i\<in>S. i \<ge> split)"
proof -
  have not_empty: "S \<noteq> {}"
  proof
    assume "S = {}"
    hence "classify S split = PureA" unfolding classify_def by simp
    with assms show False by simp
  qed
  have not_all_lt: "\<not> (\<forall>i\<in>S. i < split)"
  proof
    assume "\<forall>i\<in>S. i < split"
    with not_empty have "classify S split = PureA" unfolding classify_def by simp
    with assms show False by simp
  qed
  have "\<forall>i\<in>S. i \<ge> split"
    using assms not_empty not_all_lt unfolding classify_def
    by (metis TileClass.distinct(5))
  thus ?thesis using not_empty by blast
qed

theorem GPBTA_1_mixed_sound:
  assumes "classify S split = Mixed"
  shows "(\<exists>i\<in>S. i < split) \<and> (\<exists>j\<in>S. j \<ge> split)"
proof -
  have "S \<noteq> {}"
  proof
    assume "S = {}"
    hence "classify S split = PureA" unfolding classify_def by simp
    with assms show False by simp
  qed
  have not_all_lt: "\<not> (\<forall>i\<in>S. i < split)"
  proof
    assume h: "\<forall>i\<in>S. i < split"
    with \<open>S \<noteq> {}\<close> have "classify S split = PureA" unfolding classify_def by simp
    with assms show False by simp
  qed
  have not_all_ge: "\<not> (\<forall>i\<in>S. i \<ge> split)"
  proof
    assume h: "\<forall>i\<in>S. i \<ge> split"
    with \<open>S \<noteq> {}\<close> not_all_lt have "classify S split = PureB" unfolding classify_def by simp
    with assms show False by simp
  qed
  from not_all_lt obtain i where "i \<in> S" and "\<not> i < split" by blast
  hence i_witness: "i \<in> S \<and> i \<ge> split" by simp
  from not_all_ge obtain j where "j \<in> S" and "\<not> j \<ge> split" by blast
  hence j_witness: "j \<in> S \<and> j < split" by simp
  show ?thesis using i_witness j_witness by blast
qed

theorem GPBTA_1_exhaustive_exclusive:
  "(classify S split = PureA) \<or> (classify S split = PureB) \<or> (classify S split = Mixed)"
  unfolding classify_def by (auto split: if_splits)

(* ── Gate definition — mirrors gateTileRoute's per-access rule exactly ───── *)

(* decodeMode = True models mode = "decode" (expects Port A);
   decodeMode = False models mode = "encode" (expects Port B). *)

definition gate :: "TileClass \<Rightarrow> bool \<Rightarrow> GpbtaDecision" where
  "gate cls decodeMode \<equiv>
     if cls = Mixed then Veto
     else if decodeMode then (if cls = PureA then Allow else Veto)
     else (if cls = PureB then Allow else Veto)"

(* ── GPBTA.2 — mixed-tile veto soundness ──────────────────────────────────
   A route to a Mixed tile is vetoed regardless of the declared mode. *)

theorem GPBTA_2_mixed_veto_soundness:
  "gate Mixed decodeMode = Veto"
  unfolding gate_def by simp

corollary GPBTA_2_allowed_implies_not_mixed:
  assumes "gate cls decodeMode = Allow"
  shows "cls \<noteq> Mixed"
  using assms GPBTA_2_mixed_veto_soundness by fastforce

(* ── GPBTA.3 — non-interference on matching pure tiles ────────────────────
   A PureA tile under decode mode, or a PureB tile under encode mode, is
   always allowed — the gate never second-guesses a tile whose entire index
   subset already agrees with the declared mode. *)

theorem GPBTA_3_pureA_decode_allowed:
  "gate PureA True = Allow"
  unfolding gate_def by simp

theorem GPBTA_3_pureB_encode_allowed:
  "gate PureB False = Allow"
  unfolding gate_def by simp

(* Mismatch cases: a pure tile whose port does NOT match the declared mode
   is vetoed, exactly like a mixed tile — but for a distinct, non-ambiguity
   reason (port mismatch, not port ambiguity). *)

theorem GPBTA_pureA_encode_veto:
  "gate PureA False = Veto"
  unfolding gate_def by simp

theorem GPBTA_pureB_decode_veto:
  "gate PureB True = Veto"
  unfolding gate_def by simp

end
