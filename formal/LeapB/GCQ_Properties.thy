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

definition hamming_dist :: "bitvec \<Rightarrow> bitvec \<Rightarrow> nat" where
  "hamming_dist a b = length (filter id (map2 (\<lambda>x y. x \<noteq> y) a b))"

lemma hamming_dist_Nil [simp]: "hamming_dist [] [] = 0"
  by (simp add: hamming_dist_def)

lemma hamming_dist_Cons [simp]:
  "hamming_dist (x # xs) (y # ys) = (if x \<noteq> y then 1 else 0) + hamming_dist xs ys"
  by (simp add: hamming_dist_def)

(* Bitwise majority: bit i of c* = 1 iff strictly more than half of xs have
   bit i set (deterministic tiebreak toward 0/False). *)
definition majority_bit :: "bool list \<Rightarrow> bool" where
  "majority_bit bs = (2 * length (filter id bs) > length bs)"

(* Column-by-column recursion, fuelled by the (common) vector width n so that
   `fun` termination is immediate structural recursion on the nat argument. *)
fun bitwise_majority_aux :: "nat \<Rightarrow> bitvec list \<Rightarrow> bitvec" where
  "bitwise_majority_aux 0 xs = []"
| "bitwise_majority_aux (Suc n) xs =
     majority_bit (map hd xs) # bitwise_majority_aux n (map tl xs)"

definition bitwise_majority :: "bitvec list \<Rightarrow> bitvec" where
  "bitwise_majority xs = (case xs of [] \<Rightarrow> [] | (x # _) \<Rightarrow> bitwise_majority_aux (length x) xs)"

definition cluster_cost :: "bitvec list \<Rightarrow> bitvec \<Rightarrow> nat" where
  "cluster_cost xs c = (\<Sum>x\<leftarrow>xs. hamming_dist x c)"

(* ── GCQ.1: Bitwise majority is the Hamming L1-median on {0,1}^n ──────── *)

(*
 * Lemma: for a single bit position, the majority vote minimises disagreements
 * against ANY constant challenger bit c.
 *)
lemma majority_bit_optimal:
  fixes bs :: "bool list"
  shows "length (filter id (map (\<lambda>b. b \<noteq> majority_bit bs) bs))
       \<le> length (filter id (map (\<lambda>b. b \<noteq> c) bs))"
proof -
  let ?t = "length (filter id bs)"
  let ?f = "length (filter Not bs)"
  have partition: "length bs = ?t + ?f"
    by (induction bs) auto
  show ?thesis
  proof (cases "majority_bit bs")
    case majority_true: True
    show ?thesis
    proof (cases c)
      case True
      then show ?thesis using majority_true by simp
    next
      case False
      have "2 * ?t > length bs" using majority_true by (simp add: majority_bit_def)
      with partition have "?f \<le> ?t" by linarith
      with False majority_true show ?thesis by simp
    qed
  next
    case majority_false: False
    show ?thesis
    proof (cases c)
      case False
      then show ?thesis using majority_false by simp
    next
      case True
      have "2 * ?t \<le> length bs" using majority_false by (simp add: majority_bit_def)
      with partition have "?t \<le> ?f" by linarith
      with True majority_false show ?thesis by simp
    qed
  qed
qed

(* Bridge lemma: "count of mismatches" (filter/length form used above) equals
   the additive nat-sum form used by cluster_cost/hamming_dist. Proved from
   scratch by structural induction — no dependence on a specific library
   lemma name. *)
lemma filter_id_map_length_eq_sum:
  "length (filter id (map P xs)) = (\<Sum>x\<leftarrow>xs. if P x then 1 else (0::nat))"
  by (induction xs) auto

lemma sum_list_cong_on_set:
  fixes f g :: "'a \<Rightarrow> nat"
  assumes "\<forall>x \<in> set xs. f x = g x"
  shows "(\<Sum>x\<leftarrow>xs. f x) = (\<Sum>x\<leftarrow>xs. g x)"
  using assms by (induction xs) auto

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
  assumes "\<forall>x \<in> set xs. length x = n" and "length c = n"
  shows "cluster_cost xs (bitwise_majority_aux n xs) \<le> cluster_cost xs c"
  using assms
proof (induction n arbitrary: xs c)
  case 0
  then have "\<forall>x \<in> set xs. x = []" by simp
  then have "\<forall>x \<in> set xs. hamming_dist x (bitwise_majority_aux 0 xs) = 0"
    by (auto simp: hamming_dist_def)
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
  have shape: "\<forall>x \<in> set xs. \<exists>a t. x = a # t \<and> length t = m"
  proof (intro ballI)
    fix x assume x_in: "x \<in> set xs"
    have x_len: "length x = Suc m" using Suc.prems(1) x_in by blast
    then obtain a t where x_def: "x = a # t" by (cases x) auto
    show "\<exists>a t. x = a # t \<and> length t = m"
      using x_def x_len by auto
  qed
  (* Per-vector split of the distance into "first bit" + "rest". *)
  have dist_split_new:
    "\<forall>x \<in> set xs. hamming_dist x (b # tailstar)
                = (if hd x \<noteq> b then 1 else 0) + hamming_dist (tl x) tailstar"
  proof (intro ballI)
    fix x assume x_in: "x \<in> set xs"
    obtain a t where "x = a # t" using shape x_in by blast
    then show "hamming_dist x (b # tailstar)
        = (if hd x \<noteq> b then 1 else 0) + hamming_dist (tl x) tailstar"
      by simp
  qed
  have dist_split_old:
    "\<forall>x \<in> set xs. hamming_dist x (c0 # ctail)
                = (if hd x \<noteq> c0 then 1 else 0) + hamming_dist (tl x) ctail"
  proof (intro ballI)
    fix x assume x_in: "x \<in> set xs"
    obtain a t where "x = a # t" using shape x_in by blast
    then show "hamming_dist x (c0 # ctail)
        = (if hd x \<noteq> c0 then 1 else 0) + hamming_dist (tl x) ctail"
      by simp
  qed
  (* First-bit contributions, in the filter/length form matching majority_bit_optimal. *)
  have first_bit_bound:
    "(\<Sum>x\<leftarrow>xs. if hd x \<noteq> b then 1 else (0::nat)) \<le> (\<Sum>x\<leftarrow>xs. if hd x \<noteq> c0 then 1 else (0::nat))"
  proof -
    have "(\<Sum>x\<leftarrow>xs. if hd x \<noteq> b then 1 else (0::nat))
        = length (filter id (map (\<lambda>x. hd x \<noteq> b) xs))"
      by (induction xs) auto
    also have "... = length (filter id (map (\<lambda>v. v \<noteq> majority_bit (map hd xs)) (map hd xs)))"
      by (simp add: b_def comp_def)
    also have "... \<le> length (filter id (map (\<lambda>v. v \<noteq> c0) (map hd xs)))"
      using majority_bit_optimal[where bs="map hd xs" and c=c0] by simp
    also have "... = length (filter id (map (\<lambda>x. hd x \<noteq> c0) xs))"
      by (simp add: comp_def)
    also have "... = (\<Sum>x\<leftarrow>xs. if hd x \<noteq> c0 then 1 else (0::nat))"
      by (induction xs) auto
    finally show ?thesis .
  qed
  (* Tail contributions, via the induction hypothesis on width m. *)
  have tail_widths: "\<forall>t \<in> set (map tl xs). length t = m"
    using shape by auto
  have tail_bound: "cluster_cost (map tl xs) tailstar \<le> cluster_cost (map tl xs) ctail"
    unfolding tailstar_def
    using Suc.IH[OF tail_widths c_def(2)] .
  have tail_bound':
    "(\<Sum>x\<leftarrow>xs. hamming_dist (tl x) tailstar) \<le> (\<Sum>x\<leftarrow>xs. hamming_dist (tl x) ctail)"
    using tail_bound by (simp add: cluster_cost_def comp_def)
  have dist_split_old':
    "\<forall>x \<in> set xs.
      (if hd x \<noteq> c0 then 1 else 0) + hamming_dist (tl x) ctail
      = hamming_dist x (c0 # ctail)"
    using dist_split_old by auto
  (* Combine first-bit and tail bounds. *)
  have "cluster_cost xs (b # tailstar)
      = (\<Sum>x\<leftarrow>xs. (if hd x \<noteq> b then 1 else 0) + hamming_dist (tl x) tailstar)"
    unfolding cluster_cost_def using dist_split_new by (rule sum_list_cong_on_set)
  also have "... = (\<Sum>x\<leftarrow>xs. if hd x \<noteq> b then 1 else (0::nat)) + (\<Sum>x\<leftarrow>xs. hamming_dist (tl x) tailstar)"
    by (induction xs) auto
  also have "... \<le> (\<Sum>x\<leftarrow>xs. if hd x \<noteq> c0 then 1 else (0::nat)) + (\<Sum>x\<leftarrow>xs. hamming_dist (tl x) ctail)"
    using first_bit_bound tail_bound' by simp
  also have "... = (\<Sum>x\<leftarrow>xs. (if hd x \<noteq> c0 then 1 else 0) + hamming_dist (tl x) ctail)"
    by (induction xs) auto
  also have "... = cluster_cost xs (c0 # ctail)"
    unfolding cluster_cost_def using dist_split_old' by (rule sum_list_cong_on_set)
  finally show ?case
    using step c_def by simp
qed

theorem bitvec_majority_optimal:
  assumes "\<forall>x \<in> set xs. length x = n" and "length c = n"
  shows "cluster_cost xs (bitwise_majority xs) \<le> cluster_cost xs c"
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
  fixes assign :: "bitvec \<Rightarrow> nat" and M :: nat and g :: "nat \<Rightarrow> bitvec \<Rightarrow> nat"
  assumes "\<forall>x \<in> set data. assign x < M"
  shows "(\<Sum>x\<leftarrow>data. g (assign x) x)
       = (\<Sum>j < M. \<Sum>x\<leftarrow>(filter (\<lambda>x. assign x = j) data). g j x)"
  using assms
proof (induction data)
  case Nil
  then show ?case by simp
next
  case (Cons x xs)
  have IH: "(\<Sum>x\<leftarrow>xs. g (assign x) x)
          = (\<Sum>j < M. \<Sum>x\<leftarrow>(filter (\<lambda>x. assign x = j) xs). g j x)"
    using Cons.prems by (intro Cons.IH) simp
  have split:
    "\<forall>j < M. (\<Sum>x'\<leftarrow>(filter (\<lambda>x'. assign x' = j) (x # xs)). g j x')
           = (if assign x = j then g j x else 0)
           + (\<Sum>x'\<leftarrow>(filter (\<lambda>x'. assign x' = j) xs). g j x')"
    by simp
  have "(\<Sum>j < M. \<Sum>x'\<leftarrow>(filter (\<lambda>x'. assign x' = j) (x # xs)). g j x')
      = (\<Sum>j < M. (if assign x = j then g j x else 0)
                 + (\<Sum>x'\<leftarrow>(filter (\<lambda>x'. assign x' = j) xs). g j x'))"
    using split by (intro sum.cong) auto
  also have "... = (\<Sum>j < M. if assign x = j then g j x else 0)
                 + (\<Sum>j < M. \<Sum>x'\<leftarrow>(filter (\<lambda>x'. assign x' = j) xs). g j x')"
    by (simp add: sum.distrib)
  also have "... = g (assign x) x
                 + (\<Sum>j < M. \<Sum>x'\<leftarrow>(filter (\<lambda>x'. assign x' = j) xs). g j x')"
    using Cons.prems by (simp add: sum.delta)
  also have "... = g (assign x) x + (\<Sum>x\<leftarrow>xs. g (assign x) x)"
    using IH by simp
  also have "... = (\<Sum>x\<leftarrow>(x # xs). g (assign x) x)"
    by simp
  finally show ?case by simp
qed

(* ── Nearest-codeword assignment (hand-rolled argmin over a list) ─────── *)

(* Leftmost-tiebreak argmin over a nonempty codebook, by cost function f. *)
fun argmin_idx :: "(bitvec \<Rightarrow> nat) \<Rightarrow> bitvec list \<Rightarrow> nat" where
  "argmin_idx f [] = 0"
| "argmin_idx f [c] = 0"
| "argmin_idx f (c0 # c1 # cs) =
     (if f c0 \<le> f ((c1 # cs) ! argmin_idx f (c1 # cs))
      then 0 else Suc (argmin_idx f (c1 # cs)))"

lemma argmin_idx_bound: "cb \<noteq> [] \<Longrightarrow> argmin_idx f cb < length cb"
proof (induction f cb rule: argmin_idx.induct)
  case (1 f)
  then show ?case by simp
next
  case (2 f c)
  then show ?case by simp
next
  case (3 f c0 c1 cs)
  then have IH: "argmin_idx f (c1 # cs) < length (c1 # cs)" by simp
  then show ?case by (cases "f c0 \<le> f ((c1 # cs) ! argmin_idx f (c1 # cs))") auto
qed

lemma argmin_idx_minimal:
  "cb \<noteq> [] \<Longrightarrow> \<forall>c \<in> set cb. f (cb ! argmin_idx f cb) \<le> f c"
proof (induction f cb rule: argmin_idx.induct)
  case (1 f)
  then show ?case by simp
next
  case (2 f c)
  then show ?case by simp
next
  case (3 f c0 c1 cs)
  have rest_ne: "(c1 # cs) \<noteq> []" by simp
  have rest_min: "\<forall>c \<in> set (c1 # cs). f ((c1 # cs) ! argmin_idx f (c1 # cs)) \<le> f c"
    using "3.IH" rest_ne by simp
  have rest_mem: "(c1 # cs) ! argmin_idx f (c1 # cs) \<in> set (c1 # cs)"
  proof -
    have "argmin_idx f (c1 # cs) < length (c1 # cs)"
      by (rule argmin_idx_bound) simp
    then show ?thesis by (rule nth_mem)
  qed
  show ?case
  proof (cases "f c0 \<le> f ((c1 # cs) ! argmin_idx f (c1 # cs))")
    case True
    have "\<forall>c \<in> set (c0 # c1 # cs). f c0 \<le> f c"
      using True rest_min by fastforce
    then show ?thesis using True by simp
  next
    case False
    then have le0: "f ((c1 # cs) ! argmin_idx f (c1 # cs)) \<le> f c0"
      by simp
    have "\<forall>c \<in> set (c0 # c1 # cs). f ((c1 # cs) ! argmin_idx f (c1 # cs)) \<le> f c"
      using le0 rest_min by fastforce
    then show ?thesis using False by simp
  qed
qed

definition nearest_idx :: "bitvec list \<Rightarrow> bitvec \<Rightarrow> nat" where
  "nearest_idx cb x = argmin_idx (\<lambda>c. hamming_dist x c) cb"

definition nearest_dist :: "bitvec list \<Rightarrow> bitvec \<Rightarrow> nat" where
  "nearest_dist cb x = hamming_dist x (cb ! nearest_idx cb x)"

lemma nearest_idx_bound: "cb \<noteq> [] \<Longrightarrow> nearest_idx cb x < length cb"
  by (simp add: nearest_idx_def argmin_idx_bound)

lemma nearest_dist_is_min:
  "cb \<noteq> [] \<Longrightarrow> c \<in> set cb \<Longrightarrow> nearest_dist cb x \<le> hamming_dist x c"
  using argmin_idx_minimal[of cb "\<lambda>c. hamming_dist x c"]
  by (simp add: nearest_dist_def nearest_idx_def)

lemma nearest_dist_le_nth:
  assumes "j < length cb"
  shows "nearest_dist cb x \<le> hamming_dist x (cb ! j)"
proof -
  have cb_ne: "cb \<noteq> []" using assms by auto
  have "cb ! j \<in> set cb" using assms by (simp add: nth_mem)
  then show ?thesis using nearest_dist_is_min[OF cb_ne] by simp
qed

(* ── GCQ state: distortion, one iteration, and the update definitions ── *)

definition total_distortion :: "bitvec list \<Rightarrow> bitvec list \<Rightarrow> nat" where
  "total_distortion data cb = (\<Sum>x\<leftarrow>data. nearest_dist cb x)"

definition cluster_points :: "bitvec list \<Rightarrow> bitvec list \<Rightarrow> nat \<Rightarrow> bitvec list" where
  "cluster_points data cb j = filter (\<lambda>x. nearest_idx cb x = j) data"

definition gcq_step :: "bitvec list \<Rightarrow> bitvec list \<Rightarrow> bitvec list" where
  "gcq_step data cb = map (\<lambda>j. bitwise_majority (cluster_points data cb j)) [0..<length cb]"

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
  assumes "\<forall>x \<in> set data. length x = n"
  shows "\<forall>x \<in> set (cluster_points data cb j). length x = n"
  using assms by (simp add: cluster_points_def)

(* ── GCQ.2: one full GCQ iteration never increases total distortion ──── *)

theorem gcq_distortion_nonincreasing:
  assumes cb_ne: "cb \<noteq> []"
      and data_widths: "\<forall>x \<in> set data. length x = n"
      and cb_widths: "\<forall>c \<in> set cb. length c = n"
  shows "total_distortion data (gcq_step data cb) \<le> total_distortion data cb"
proof -
  define M where "M = length cb"
  define cb' where "cb' = gcq_step data cb"
  have len_cb': "length cb' = M" by (simp add: cb'_def M_def)
  have assign_bound: "\<forall>x \<in> set data. nearest_idx cb x < M"
    using nearest_idx_bound[OF cb_ne] by (simp add: M_def)

  (* Step 1: nearest_dist under the NEW codebook is bounded by using the
     OLD assignment as a (suboptimal, but valid) witness index. *)
  have step1: "total_distortion data cb' \<le> (\<Sum>x\<leftarrow>data. hamming_dist x (cb' ! nearest_idx cb x))"
    unfolding total_distortion_def
    by (intro sum_list_mono nearest_dist_le_nth) (simp add: len_cb' assign_bound)

  (* Step 2: rewrite each term via the update-step definition of cb'. *)
  have step2: "(\<Sum>x\<leftarrow>data. hamming_dist x (cb' ! nearest_idx cb x))
             = (\<Sum>x\<leftarrow>data. hamming_dist x (bitwise_majority (cluster_points data cb (nearest_idx cb x))))"
  proof -
    have pointwise:
      "\<forall>x \<in> set data.
        hamming_dist x (cb' ! nearest_idx cb x)
        = hamming_dist x (bitwise_majority (cluster_points data cb (nearest_idx cb x)))"
      using assign_bound len_cb' by (auto simp: nth_gcq_step cb'_def M_def)
    show ?thesis using pointwise by (rule sum_list_cong_on_set)
  qed

  (* Step 3: regroup the sum by old cluster index. *)
  have step3: "(\<Sum>x\<leftarrow>data. hamming_dist x (bitwise_majority (cluster_points data cb (nearest_idx cb x))))
             = (\<Sum>j < M. \<Sum>x\<leftarrow>(cluster_points data cb j).
                          hamming_dist x (bitwise_majority (cluster_points data cb j)))"
    using sum_by_cluster
      [where assign = "nearest_idx cb" and M = M
       and g = "\<lambda>j x. hamming_dist x (bitwise_majority (cluster_points data cb j))"]
      assign_bound
    by (simp add: cluster_points_def)

  (* Step 4: GCQ.1 per cluster — the majority centroid beats the OLD codeword. *)
  have step4: "\<forall>j < M. (\<Sum>x\<leftarrow>(cluster_points data cb j). hamming_dist x (bitwise_majority (cluster_points data cb j)))
                      \<le> (\<Sum>x\<leftarrow>(cluster_points data cb j). hamming_dist x (cb ! j))"
  proof (intro allI impI)
    fix j assume j_lt: "j < M"
    have "cluster_cost (cluster_points data cb j) (bitwise_majority (cluster_points data cb j))
        \<le> cluster_cost (cluster_points data cb j) (cb ! j)"
      using bitvec_majority_optimal[OF cluster_points_widths[OF data_widths]]
            cb_widths j_lt by (simp add: M_def nth_mem)
    then show "(\<Sum>x\<leftarrow>(cluster_points data cb j). hamming_dist x (bitwise_majority (cluster_points data cb j)))
             \<le> (\<Sum>x\<leftarrow>(cluster_points data cb j). hamming_dist x (cb ! j))"
      by (simp add: cluster_cost_def)
  qed

  have step5: "(\<Sum>j < M. \<Sum>x\<leftarrow>(cluster_points data cb j).
                          hamming_dist x (bitwise_majority (cluster_points data cb j)))
             \<le> (\<Sum>j < M. \<Sum>x\<leftarrow>(cluster_points data cb j). hamming_dist x (cb ! j))"
    using step4 by (intro sum_mono) simp

  (* Step 6: ungroup back into a sum over data, using the OLD codebook. *)
  have step6: "(\<Sum>j < M. \<Sum>x\<leftarrow>(cluster_points data cb j). hamming_dist x (cb ! j))
             = (\<Sum>x\<leftarrow>data. hamming_dist x (cb ! nearest_idx cb x))"
    using sum_by_cluster
      [where assign = "nearest_idx cb" and M = M and g = "\<lambda>j x. hamming_dist x (cb ! j)"]
      assign_bound
    by (simp add: cluster_points_def)

  have step7: "(\<Sum>x\<leftarrow>data. hamming_dist x (cb ! nearest_idx cb x)) = total_distortion data cb"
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
definition assignment_cost :: "bitvec list \<Rightarrow> bitvec list \<Rightarrow> bitvec list \<Rightarrow> nat" where
  "assignment_cost data cb_ref cb =
     (\<Sum>j < length cb_ref. cluster_cost (cluster_points data cb_ref j) (cb ! j))"

lemma assignment_cost_self:
  assumes cb_ne: "cb \<noteq> []"
  shows "assignment_cost data cb cb = total_distortion data cb"
proof -
  define M where "M = length cb"
  have assign_bound: "\<forall>x \<in> set data. nearest_idx cb x < M"
    using nearest_idx_bound[OF cb_ne] by (simp add: M_def)
  have "assignment_cost data cb cb
      = (\<Sum>j < M. \<Sum>x\<leftarrow>(cluster_points data cb j). hamming_dist x (cb ! j))"
    unfolding assignment_cost_def cluster_cost_def M_def by simp
  also have "... = (\<Sum>x\<leftarrow>data. hamming_dist x (cb ! nearest_idx cb x))"
    using sum_by_cluster
      [where assign = "nearest_idx cb" and M = M and g = "\<lambda>j x. hamming_dist x (cb ! j)"]
      assign_bound
    by (simp add: cluster_points_def)
  also have "... = total_distortion data cb"
    unfolding total_distortion_def nearest_dist_def by simp
  finally show ?thesis .
qed

theorem gcq_fixedpoint_locally_optimal:
  assumes cb_ne: "C \<noteq> []"
      and fixedpoint: "gcq_step data C = C"
      and data_widths: "\<forall>x \<in> set data. length x = n"
      and cb_widths: "\<forall>c \<in> set C. length c = n"
      and j_lt: "j < length C"
      and c'_width: "length c' = n"
  shows "assignment_cost data C C \<le> assignment_cost data C (C[j := c'])"
proof -
  define M where "M = length C"
  have len_upd: "length (C[j := c']) = M" by (simp add: M_def)
  have unchanged: "\<forall>k < M. k \<noteq> j \<longrightarrow> (C[j := c']) ! k = C ! k"
    by (simp add: M_def)
  have changed: "(C[j := c']) ! j = c'"
    using j_lt by (simp add: M_def)
  (* At the fixed point, every codeword already equals the bitwise majority
     of its own (nearest-neighbour) cluster. *)
  have fp_eq: "\<forall>k < M. C ! k = bitwise_majority (cluster_points data C k)"
  proof (intro allI impI)
    fix k assume k_lt: "k < M"
    have "gcq_step data C ! k = bitwise_majority (cluster_points data C k)"
      using k_lt by (simp add: nth_gcq_step M_def)
    then show "C ! k = bitwise_majority (cluster_points data C k)"
      using fixedpoint by simp
  qed
  have term_eq: "\<forall>k < M. k \<noteq> j \<longrightarrow>
      cluster_cost (cluster_points data C k) ((C[j := c']) ! k)
    = cluster_cost (cluster_points data C k) (C ! k)"
    using unchanged by (simp add: M_def)
  have term_j_le:
    "cluster_cost (cluster_points data C j) ((C[j := c']) ! j)
   \<ge> cluster_cost (cluster_points data C j) (C ! j)"
  proof -
    have majority_bound:
      "cluster_cost (cluster_points data C j)
         (bitwise_majority (cluster_points data C j))
       \<le> cluster_cost (cluster_points data C j) c'"
      using bitvec_majority_optimal[OF cluster_points_widths[OF data_widths] c'_width] .
    have "C ! j = bitwise_majority (cluster_points data C j)"
      using fp_eq j_lt by (auto simp: M_def)
    moreover have "(C[j := c']) ! j = c'" using changed by simp
    ultimately show ?thesis using majority_bound by simp
  qed
  have "\<forall>k < M. cluster_cost (cluster_points data C k) (C ! k)
              \<le> cluster_cost (cluster_points data C k) ((C[j := c']) ! k)"
    using term_eq term_j_le by fastforce
  then have "(\<Sum>k < M. cluster_cost (cluster_points data C k) (C ! k))
           \<le> (\<Sum>k < M. cluster_cost (cluster_points data C k) ((C[j := c']) ! k))"
    by (intro sum_mono) simp
  then show ?thesis
    unfolding assignment_cost_def M_def by simp
qed

(* Immediate corollary phrased against the ordinary distortion of the fixed
   point itself (assignment_cost_self specialises the LHS). *)
corollary gcq_fixedpoint_locally_optimal':
  assumes "C \<noteq> []" and "gcq_step data C = C"
      and "\<forall>x \<in> set data. length x = n" and "\<forall>c \<in> set C. length c = n"
      and "j < length C" and "length c' = n"
  shows "total_distortion data C \<le> assignment_cost data C (C[j := c'])"
  using gcq_fixedpoint_locally_optimal[OF assms] assignment_cost_self[OF assms(1)]
  by simp

end
