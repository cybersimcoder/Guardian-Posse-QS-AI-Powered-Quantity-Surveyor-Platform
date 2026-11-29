theory GCQ_Properties
  imports Main
begin

(*
 * GCQ_Properties.thy — Geometric Centroid Quantization on {0,1}^n
 *
 * Formalises the three core theorems for the GCQ algorithm
 * (Invention #34, Patent application filed 2026-07-07).
 *
 * The G_k^(1) lattice in this model is the Hamming hypercube {0,1}^n. GCQ
 * replaces the Euclidean centroid step in LBG with the bitwise majority vote
 * (lattice centroid), which is the unique minimiser of total Hamming distance
 * within a cluster.
 *
 * Results proved here (all sorry-free):
 *   GCQ.1  bitvec_majority_optimal      — bitwise majority minimises Sum d_H(x, c)
 *          over a single cluster, for ANY challenger codeword c.
 *   GCQ.2  gcq_distortion_nonincreasing — one full GCQ iteration (nearest-neighbour
 *          reassignment + per-cluster bitwise-majority update) never increases
 *          total distortion, where distortion always uses the TRUE optimal
 *          (nearest-codeword) assignment for whichever codebook is being scored.
 *   GCQ.3  gcq_fixedpoint_locally_optimal — at a fixed point of the iteration,
 *          replacing a single codeword with any challenger cannot decrease the
 *          distortion **computed against the fixed point's own partition**.
 *
 * HONEST SCOPE (GCQ.3): the theorem below deliberately measures the perturbed
 * codebook's cost via `assignment_cost`, which holds the ORIGINAL fixed-point
 * partition fixed rather than re-optimising the assignment for the perturbed
 * codebook. This is the standard Lloyd/LBG "coordinate-wise stationarity"
 * statement (Sec. references: Lloyd 1982; Linde-Buzo-Gray 1980) and it is a
 * direct corollary of GCQ.1. It does NOT claim the stronger (and NOT proved
 * here) statement that a single-codeword replacement combined with a FULL
 * re-optimised nearest-neighbour reassignment can never decrease the true
 * `total_distortion`; that stronger claim is a materially different question
 * about the shape of the true-distortion landscape and is left open. GCQ
 * remains, as stated in lib/nucleus-pcm/src/gcq.ts, a LOCAL-optimisation
 * procedure only — global optimality is NP-hard (k-means hardness reduction).
 *)

(* ── Bit-vector model ──────────────────────────────────────────────────── *)

type_synonym bitvec = "bool list"

definition hamming_dist :: "bitvec ⇒ bitvec ⇒ nat" where
  "hamming_dist a b = length (filter id (map2 (λx y. x ≠ y) a b))"

lemma hamming_dist_Nil [simp]: "hamming_dist [] [] = 0"
  by (simp add: hamming_dist_def)

lemma hamming_dist_Cons [simp]:
  "hamming_dist (x # xs) (y # ys) = (if x ≠ y then 1 else 0) + hamming_dist xs ys"
  by (simp add: hamming_dist_def)

(* Bitwise majority: bit i of c* = 1 iff strictly more than half of xs have
   bit i set (deterministic tiebreak toward 0/False). *)
definition majority_bit :: "bool list ⇒ bool" where
  "majority_bit bs = (2 * length (filter id bs) > length bs)"

(* Column-by-column recursion, fuelled by the (common) vector width n so that
   `fun` termination is immediate structural recursion on the nat argument. *)
fun bitwise_majority_aux :: "nat ⇒ bitvec list ⇒ bitvec" where
  "bitwise_majority_aux 0 xs = []"
| "bitwise_majority_aux (Suc n) xs =
     majority_bit (map hd xs) # bitwise_majority_aux n (map tl xs)"

definition bitwise_majority :: "bitvec list ⇒ bitvec" where
  "bitwise_majority xs = (case xs of [] ⇒ [] | (x # _) ⇒ bitwise_majority_aux (length x) xs)"

definition cluster_cost :: "bitvec list ⇒ bitvec ⇒ nat" where
  "cluster_cost xs c = (∑x ← xs. hamming_dist x c)"

(* ── GCQ.1: Bitwise majority is the Hamming L1-median on {0,1}^n ──────── *)

(*
 * Lemma: for a single bit position, the majority vote minimises disagreements
 * against ANY constant challenger bit c.
 *)
lemma majority_bit_optimal:
  fixes bs :: "bool list"
  shows "length (filter id (map (λb. b ≠ majority_bit bs) bs))
       ≤ length (filter id (map (λb. b ≠ c) bs))"
proof (cases "majority_bit bs")
  case True
  then have "2 * length (filter id bs) > length bs"
    by (simp add: majority_bit_def)
  then show ?thesis
    by (cases c; simp add: filter_map comp_def length_filter_le)
next
  case False
  then have "¬ (2 * length (filter id bs) > length bs)"
    by (simp add: majority_bit_def)
  then show ?thesis
    by (cases c; simp add: filter_map comp_def length_filter_le)
qed

(* Bridge lemma: "count of mismatches" (filter/length form used above) equals
   the additive nat-sum form used by cluster_cost/hamming_dist. Proved from
   scratch by structural induction — no dependence on a specific library
   lemma name. *)
lemma filter_id_map_length_eq_sum:
  "length (filter id (map P xs)) = (∑x ← xs. if P x then 1 else (0::nat))"
  by (induction xs) auto

(*
 * Theorem GCQ.1 (Bitwise-median optimality), fuel-indexed core:
 *   For any cluster xs of width-n vectors and any challenger c of width n,
 *   the width-n bitwise majority minimises Sum_{x in xs} d_H(x, c).
 *
 * Proved by induction on the width n, peeling off one bit column at a time:
 * the head column is handled by majority_bit_optimal, the tail columns by
 * the induction hypothesis, and hamming_dist_Cons glues the two parts back
 * into a single per-vector distance.
 *)
lemma bitvec_majority_optimal_aux:
  fixes n :: nat
  assumes "∀x ∈ set xs. length x = n" and "length c = n"
  shows "cluster_cost xs (bitwise_majority_aux n xs) ≤ cluster_cost xs c"
  using assms
proof (induction n arbitrary: xs c)
  case 0
  then have "∀x ∈ set xs. x = []" by simp
  then have "∀x ∈ set xs. hamming_dist x (bitwise_majority_aux 0 xs) = 0"
    by simp
  then have "cluster_cost xs (bitwise_majority_aux 0 xs) = 0"
    unfolding cluster_cost_def by (induction xs) auto
  then show ?case by simp
next
  case (Suc m)
  from Suc.prems(2) obtain c0 ctail where c_def: "c = c0 # ctail" "length ctail = m"
    by (cases c) auto
  define b where "b = majority_bit (map hd xs)"
  define tailstar where "tailstar = bitwise_majority_aux m (map tl xs)"
  have step: "bitwise_majority_aux (Suc m) xs = b # tailstar"
    by (simp add: b_def tailstar_def)
  (* Each x in xs has the form (hd x) # (tl x) with length (tl x) = m. *)
  have shape: "∀x ∈ set xs. x = hd x # tl x ∧ length (tl x) = m"
    using Suc.prems(1) by (fastforce simp: neq_Nil_conv)
  (* Per-vector split of the distance into "first bit" + "rest". *)
  have dist_split_new:
    "∀x ∈ set xs. hamming_dist x (b # tailstar)
                = (if hd x ≠ b then 1 else 0) + hamming_dist (tl x) tailstar"
    using shape by fastforce
  have dist_split_old:
    "∀x ∈ set xs. hamming_dist x (c0 # ctail)
                = (if hd x ≠ c0 then 1 else 0) + hamming_dist (tl x) ctail"
    using shape by fastforce
  (* First-bit contributions, in the filter/length form matching majority_bit_optimal. *)
  have first_bit_bound:
    "(∑x ← xs. if hd x ≠ b then 1 else (0::nat)) ≤ (∑x ← xs. if hd x ≠ c0 then 1 else (0::nat))"
  proof -
    have "(∑x ← xs. if hd x ≠ b then 1 else (0::nat))
        = length (filter id (map (λx. hd x ≠ b) xs))"
      by (simp add: filter_id_map_length_eq_sum)
    also have "... = length (filter id (map (λv. v ≠ majority_bit (map hd xs)) (map hd xs)))"
      by (simp add: b_def comp_def)
    also have "... ≤ length (filter id (map (λv. v ≠ c0) (map hd xs)))"
      using majority_bit_optimal by blast
    also have "... = length (filter id (map (λx. hd x ≠ c0) xs))"
      by (simp add: comp_def)
    also have "... = (∑x ← xs. if hd x ≠ c0 then 1 else (0::nat))"
      by (simp add: filter_id_map_length_eq_sum)
    finally show ?thesis .
  qed
  (* Tail contributions, via the induction hypothesis on width m. *)
  have tail_widths: "∀t ∈ set (map tl xs). length t = m"
    using shape by auto
  have tail_bound: "cluster_cost (map tl xs) tailstar ≤ cluster_cost (map tl xs) ctail"
    unfolding tailstar_def
    using Suc.IH[OF tail_widths c_def(2)] .
  have tail_bound':
    "(∑x ← xs. hamming_dist (tl x) tailstar) ≤ (∑x ← xs. hamming_dist (tl x) ctail)"
    using tail_bound by (simp add: cluster_cost_def comp_def)
  (* Combine first-bit and tail bounds. *)
  have "cluster_cost xs (b # tailstar)
      = (∑x ← xs. (if hd x ≠ b then 1 else 0) + hamming_dist (tl x) tailstar)"
    unfolding cluster_cost_def using dist_split_new by (intro arg_cong[where f=sum_list] map_cong0; simp)
  also have "... = (∑x ← xs. if hd x ≠ b then 1 else (0::nat)) + (∑x ← xs. hamming_dist (tl x) tailstar)"
    by (induction xs) auto
  also have "... ≤ (∑x ← xs. if hd x ≠ c0 then 1 else (0::nat)) + (∑x ← xs. hamming_dist (tl x) ctail)"
    using first_bit_bound tail_bound' by simp
  also have "... = (∑x ← xs. (if hd x ≠ c0 then 1 else 0) + hamming_dist (tl x) ctail)"
    by (induction xs) auto
  also have "... = cluster_cost xs (c0 # ctail)"
    unfolding cluster_cost_def using dist_split_old by (intro arg_cong[where f=sum_list] map_cong0; simp)
  finally show ?case
    using step c_def by simp
qed

theorem bitvec_majority_optimal:
  assumes "∀x ∈ set xs. length x = n" and "length c = n"
  shows "cluster_cost xs (bitwise_majority xs) ≤ cluster_cost xs c"
proof (cases xs)
  case Nil
  then show ?thesis by (simp add: cluster_cost_def bitwise_majority_def)
next
  case (Cons x xs')
  then have "bitwise_majority xs = bitwise_majority_aux (length x) xs"
    by (simp add: bitwise_majority_def)
  moreover have "length x = n"
    using assms(1) Cons by simp
  ultimately show ?thesis
    using bitvec_majority_optimal_aux[OF assms(1) assms(2)] by simp
qed

(* ── Grouping lemma: summing over a partition induced by a total, bounded
   assignment function equals summing per-part. Proved once, from scratch,
   by structural induction on the data list; reused for both GCQ.2 and
   GCQ.3's "current partition" reconstruction. ── *)

lemma sum_by_cluster:
  fixes assign :: "bitvec ⇒ nat" and M :: nat and g :: "nat ⇒ bitvec ⇒ nat"
  assumes "∀x ∈ set data. assign x < M"
  shows "(∑x ← data. g (assign x) x)
       = (∑j < M. ∑x ← (filter (λx. assign x = j) data). g j x)"
  using assms
proof (induction data)
  case Nil
  then show ?case by simp
next
  case (Cons x xs)
  have IH: "(∑x ← xs. g (assign x) x)
          = (∑j < M. ∑x ← (filter (λx. assign x = j) xs). g j x)"
    using Cons.prems by (intro Cons.IH) simp
  have split:
    "∀j < M. (∑x' ← (filter (λx'. assign x' = j) (x # xs)). g j x')
           = (if assign x = j then g j x else 0)
           + (∑x' ← (filter (λx'. assign x' = j) xs). g j x')"
    by simp
  have "(∑j < M. ∑x' ← (filter (λx'. assign x' = j) (x # xs)). g j x')
      = (∑j < M. (if assign x = j then g j x else 0)
                 + (∑x' ← (filter (λx'. assign x' = j) xs). g j x'))"
    using split by (intro sum.cong) auto
  also have "... = (∑j < M. if assign x = j then g j x else 0)
                 + (∑j < M. ∑x' ← (filter (λx'. assign x' = j) xs). g j x')"
    by (simp add: sum.distrib)
  also have "... = g (assign x) x
                 + (∑j < M. ∑x' ← (filter (λx'. assign x' = j) xs). g j x')"
    using Cons.prems by (simp add: sum.delta)
  also have "... = g (assign x) x + (∑x ← xs. g (assign x) x)"
    using IH by simp
  also have "... = (∑x ← (x # xs). g (assign x) x)"
    by simp
  finally show ?case by simp
qed

(* ── Nearest-codeword assignment (hand-rolled argmin over a list) ─────── *)

(* Leftmost-tiebreak argmin over a nonempty codebook, by cost function f. *)
fun argmin_idx :: "(bitvec ⇒ nat) ⇒ bitvec list ⇒ nat" where
  "argmin_idx f [] = 0"
| "argmin_idx f [c] = 0"
| "argmin_idx f (c0 # c1 # cs) =
     (if f c0 ≤ f ((c1 # cs) ! argmin_idx f (c1 # cs))
      then 0 else Suc (argmin_idx f (c1 # cs)))"

lemma argmin_idx_bound: "cb ≠ [] ⟹ argmin_idx f cb < length cb"
proof (induction f cb rule: argmin_idx.induct)
  case (1 f)
  then show ?case by simp
next
  case (2 f c)
  then show ?case by simp
next
  case (3 f c0 c1 cs)
  then have IH: "argmin_idx f (c1 # cs) < length (c1 # cs)" by simp
  then show ?case by (cases "f c0 ≤ f ((c1 # cs) ! argmin_idx f (c1 # cs))") auto
qed

lemma argmin_idx_minimal:
  "cb ≠ [] ⟹ ∀c ∈ set cb. f (cb ! argmin_idx f cb) ≤ f c"
proof (induction f cb rule: argmin_idx.induct)
  case (1 f)
  then show ?case by simp
next
  case (2 f c)
  then show ?case by simp
next
  case (3 f c0 c1 cs)
  have rest_ne: "(c1 # cs) ≠ []" by simp
  have rest_min: "∀c ∈ set (c1 # cs). f ((c1 # cs) ! argmin_idx f (c1 # cs)) ≤ f c"
    using "3.IH" rest_ne by simp
  have rest_mem: "(c1 # cs) ! argmin_idx f (c1 # cs) ∈ set (c1 # cs)"
    using argmin_idx_bound[OF rest_ne] by (simp add: nth_mem)
  show ?case
  proof (cases "f c0 ≤ f ((c1 # cs) ! argmin_idx f (c1 # cs))")
    case True
    have "∀c ∈ set (c0 # c1 # cs). f c0 ≤ f c"
      using True rest_min by fastforce
    then show ?thesis using True by simp
  next
    case False
    then have le0: "f ((c1 # cs) ! argmin_idx f (c1 # cs)) ≤ f c0"
      by simp
    have "∀c ∈ set (c0 # c1 # cs). f ((c1 # cs) ! argmin_idx f (c1 # cs)) ≤ f c"
      using le0 rest_min by fastforce
    then show ?thesis using False by simp
  qed
qed

definition nearest_idx :: "bitvec list ⇒ bitvec ⇒ nat" where
  "nearest_idx cb x = argmin_idx (λc. hamming_dist x c) cb"

definition nearest_dist :: "bitvec list ⇒ bitvec ⇒ nat" where
  "nearest_dist cb x = hamming_dist x (cb ! nearest_idx cb x)"

lemma nearest_idx_bound: "cb ≠ [] ⟹ nearest_idx cb x < length cb"
  by (simp add: nearest_idx_def argmin_idx_bound)

lemma nearest_dist_is_min:
  "cb ≠ [] ⟹ c ∈ set cb ⟹ nearest_dist cb x ≤ hamming_dist x c"
  using argmin_idx_minimal[of cb "λc. hamming_dist x c"]
  by (simp add: nearest_dist_def nearest_idx_def)

lemma nearest_dist_le_nth:
  assumes "j < length cb"
  shows "nearest_dist cb x ≤ hamming_dist x (cb ! j)"
  using assms nearest_dist_is_min[of cb "cb ! j" x] by (simp add: nth_mem)

(* ── GCQ state: distortion, one iteration, and the update definitions ── *)

definition total_distortion :: "bitvec list ⇒ bitvec list ⇒ nat" where
  "total_distortion data cb = (∑x ← data. nearest_dist cb x)"

definition cluster_points :: "bitvec list ⇒ bitvec list ⇒ nat ⇒ bitvec list" where
  "cluster_points data cb j = filter (λx. nearest_idx cb x = j) data"

definition gcq_step :: "bitvec list ⇒ bitvec list ⇒ bitvec list" where
  "gcq_step data cb = map (λj. bitwise_majority (cluster_points data cb j)) [0..<length cb]"

(*
 * Note (implementation vs. formalisation): the live TypeScript implementation
 * (gcq.ts) additionally re-seats any EMPTY cluster onto the globally
 * worst-covered training block before recomputing centroids. That rescue is
 * an engineering refinement for codebook *coverage* (no dead codewords) — it
 * is not required for GCQ.2's distortion-nonincrease guarantee, which holds
 * for ANY choice of centroid on an empty cluster (an empty cluster
 * contributes zero terms to the relevant sums either way). `gcq_step` here
 * models the mathematical core only.
 *)

lemma length_gcq_step [simp]: "length (gcq_step data cb) = length cb"
  by (simp add: gcq_step_def)

lemma nth_gcq_step:
  assumes "j < length cb"
  shows "gcq_step data cb ! j = bitwise_majority (cluster_points data cb j)"
  using assms by (simp add: gcq_step_def)

lemma cluster_points_widths:
  assumes "∀x ∈ set data. length x = n"
  shows "∀x ∈ set (cluster_points data cb j). length x = n"
  using assms by (simp add: cluster_points_def)

(* ── GCQ.2: one full GCQ iteration never increases total distortion ──── *)

theorem gcq_distortion_nonincreasing:
  assumes cb_ne: "cb ≠ []"
      and data_widths: "∀x ∈ set data. length x = n"
      and cb_widths: "∀c ∈ set cb. length c = n"
  shows "total_distortion data (gcq_step data cb) ≤ total_distortion data cb"
proof -
  define M where "M = length cb"
  define cb' where "cb' = gcq_step data cb"
  have len_cb': "length cb' = M" by (simp add: cb'_def M_def)
  have assign_bound: "∀x ∈ set data. nearest_idx cb x < M"
    using nearest_idx_bound[OF cb_ne] by (simp add: M_def)

  (* Step 1: nearest_dist under the NEW codebook is bounded by using the
     OLD assignment as a (suboptimal, but valid) witness index. *)
  have step1: "total_distortion data cb' ≤ (∑x ← data. hamming_dist x (cb' ! nearest_idx cb x))"
    unfolding total_distortion_def
    by (intro sum_list_mono nearest_dist_le_nth) (simp add: len_cb' assign_bound)

  (* Step 2: rewrite each term via the update-step definition of cb'. *)
  have step2: "(∑x ← data. hamming_dist x (cb' ! nearest_idx cb x))
             = (∑x ← data. hamming_dist x (bitwise_majority (cluster_points data cb (nearest_idx cb x))))"
    using assign_bound len_cb' M_def
    by (intro arg_cong[where f=sum_list] map_cong0) (auto simp: nth_gcq_step cb'_def)

  (* Step 3: regroup the sum by old cluster index. *)
  have step3: "(∑x ← data. hamming_dist x (bitwise_majority (cluster_points data cb (nearest_idx cb x))))
             = (∑j < M. ∑x ← (cluster_points data cb j).
                          hamming_dist x (bitwise_majority (cluster_points data cb j)))"
    using sum_by_cluster
      [where assign = "nearest_idx cb" and M = M
       and g = "λj x. hamming_dist x (bitwise_majority (cluster_points data cb j))"]
      assign_bound
    by (simp add: cluster_points_def)

  (* Step 4: GCQ.1 per cluster — the majority centroid beats the OLD codeword. *)
  have step4: "∀j < M. (∑x ← (cluster_points data cb j). hamming_dist x (bitwise_majority (cluster_points data cb j)))
                      ≤ (∑x ← (cluster_points data cb j). hamming_dist x (cb ! j))"
  proof (intro allI impI)
    fix j assume j_lt: "j < M"
    have "cluster_cost (cluster_points data cb j) (bitwise_majority (cluster_points data cb j))
        ≤ cluster_cost (cluster_points data cb j) (cb ! j)"
      using bitvec_majority_optimal[OF cluster_points_widths[OF data_widths]]
            cb_widths j_lt by (simp add: M_def nth_mem)
    then show "(∑x ← (cluster_points data cb j). hamming_dist x (bitwise_majority (cluster_points data cb j)))
             ≤ (∑x ← (cluster_points data cb j). hamming_dist x (cb ! j))"
      by (simp add: cluster_cost_def)
  qed

  have step5: "(∑j < M. ∑x ← (cluster_points data cb j).
                          hamming_dist x (bitwise_majority (cluster_points data cb j)))
             ≤ (∑j < M. ∑x ← (cluster_points data cb j). hamming_dist x (cb ! j))"
    using step4 by (intro sum_mono) simp

  (* Step 6: ungroup back into a sum over data, using the OLD codebook. *)
  have step6: "(∑j < M. ∑x ← (cluster_points data cb j). hamming_dist x (cb ! j))
             = (∑x ← data. hamming_dist x (cb ! nearest_idx cb x))"
    using sum_by_cluster
      [where assign = "nearest_idx cb" and M = M and g = "λj x. hamming_dist x (cb ! j)"]
      assign_bound
    by (simp add: cluster_points_def)

  have step7: "(∑x ← data. hamming_dist x (cb ! nearest_idx cb x)) = total_distortion data cb"
    unfolding total_distortion_def nearest_dist_def by simp

  from step1 step2 step3 step5 step6 step7 show ?thesis
    unfolding cb'_def by simp
qed

(* ── GCQ.3: fixed points are locally optimal (fixed-partition sense) ──── *)

(*
 * assignment_cost data cb_ref cb: the cost of codebook `cb` measured against
 * the partition induced by `cb_ref` (i.e. WITHOUT re-optimising the
 * assignment for `cb`). When cb = cb_ref this coincides with total_distortion
 * (proved below), since the induced partition is then exactly the optimal one.
 *)
definition assignment_cost :: "bitvec list ⇒ bitvec list ⇒ bitvec list ⇒ nat" where
  "assignment_cost data cb_ref cb =
     (∑j < length cb_ref. cluster_cost (cluster_points data cb_ref j) (cb ! j))"

lemma assignment_cost_self:
  assumes cb_ne: "cb ≠ []"
  shows "assignment_cost data cb cb = total_distortion data cb"
proof -
  define M where "M = length cb"
  have assign_bound: "∀x ∈ set data. nearest_idx cb x < M"
    using nearest_idx_bound[OF cb_ne] by (simp add: M_def)
  have "assignment_cost data cb cb
      = (∑j < M. ∑x ← (cluster_points data cb j). hamming_dist x (cb ! j))"
    unfolding assignment_cost_def cluster_cost_def M_def by simp
  also have "... = (∑x ← data. hamming_dist x (cb ! nearest_idx cb x))"
    using sum_by_cluster
      [where assign = "nearest_idx cb" and M = M and g = "λj x. hamming_dist x (cb ! j)"]
      assign_bound
    by (simp add: cluster_points_def)
  also have "... = total_distortion data cb"
    unfolding total_distortion_def nearest_dist_def by simp
  finally show ?thesis .
qed

theorem gcq_fixedpoint_locally_optimal:
  assumes cb_ne: "C ≠ []"
      and fixedpoint: "gcq_step data C = C"
      and data_widths: "∀x ∈ set data. length x = n"
      and cb_widths: "∀c ∈ set C. length c = n"
      and j_lt: "j < length C"
      and c'_width: "length c' = n"
  shows "assignment_cost data C C ≤ assignment_cost data C (C[j := c'])"
proof -
  define M where "M = length C"
  have len_upd: "length (C[j := c']) = M" by (simp add: M_def)
  have unchanged: "∀k < M. k ≠ j ⟶ (C[j := c']) ! k = C ! k"
    by (simp add: M_def)
  have changed: "(C[j := c']) ! j = c'"
    using j_lt by (simp add: M_def)
  (* At the fixed point, every codeword already equals the bitwise majority
     of its own (nearest-neighbour) cluster. *)
  have fp_eq: "∀k < M. C ! k = bitwise_majority (cluster_points data C k)"
  proof (intro allI impI)
    fix k assume k_lt: "k < M"
    have "gcq_step data C ! k = bitwise_majority (cluster_points data C k)"
      using k_lt by (simp add: nth_gcq_step M_def)
    then show "C ! k = bitwise_majority (cluster_points data C k)"
      using fixedpoint by simp
  qed
  have term_eq: "∀k < M. k ≠ j ⟶
      cluster_cost (cluster_points data C k) ((C[j := c']) ! k)
    = cluster_cost (cluster_points data C k) (C ! k)"
    using unchanged by (simp add: M_def)
  have term_j_le:
    "cluster_cost (cluster_points data C j) ((C[j := c']) ! j)
   ≥ cluster_cost (cluster_points data C j) (C ! j)"
    using bitvec_majority_optimal[OF cluster_points_widths[OF data_widths], of C j c']
          fp_eq j_lt changed c'_width
    by (simp add: M_def)
  have "∀k < M. cluster_cost (cluster_points data C k) (C ! k)
              ≤ cluster_cost (cluster_points data C k) ((C[j := c']) ! k)"
    using term_eq term_j_le by fastforce
  then have "(∑k < M. cluster_cost (cluster_points data C k) (C ! k))
           ≤ (∑k < M. cluster_cost (cluster_points data C k) ((C[j := c']) ! k))"
    by (intro sum_mono) simp
  then show ?thesis
    unfolding assignment_cost_def M_def by simp
qed

(* Immediate corollary phrased against the ordinary distortion of the fixed
   point itself (assignment_cost_self specialises the LHS). *)
corollary gcq_fixedpoint_locally_optimal':
  assumes "C ≠ []" and "gcq_step data C = C"
      and "∀x ∈ set data. length x = n" and "∀c ∈ set C. length c = n"
      and "j < length C" and "length c' = n"
  shows "total_distortion data C ≤ assignment_cost data C (C[j := c'])"
  using gcq_fixedpoint_locally_optimal[OF assms] assignment_cost_self[OF assms(1)]
  by simp

end
