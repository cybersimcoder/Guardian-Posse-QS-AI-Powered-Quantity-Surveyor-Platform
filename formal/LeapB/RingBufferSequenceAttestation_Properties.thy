theory RingBufferSequenceAttestation_Properties
  imports Main
begin

(*
 * RingBufferSequenceAttestation_Properties.thy — RBSA (Invention #47)
 *
 * Formalises the gate rule of ringBufferSequenceAttestation.ts: given a
 * producer's total (never-wrapped) write count and a consumer's total read
 * count at the moment one frame is delivered across a bounded hand-off of
 * fixed capacity C, classify the delivery as FRESH, STALE (the slot's
 * original content was necessarily overwritten before being read), or a
 * sequencing fault (gap or reorder in the consumer's own delivery order).
 *
 * Properties proved here:
 *   RBSA.1  rbsa_stale_soundness   — producer lead > capacity implies STALE
 *   RBSA.2  rbsa_fresh_iff_safe    — producer lead <= capacity (and in-order)
 *                                     iff FRESH
 *   RBSA.3  rbsa_monotonicity      — a non-unit consumerSeq delta is always
 *                                     classified as a sequencing fault,
 *                                     never silently accepted as FRESH
 *)

datatype Verdict = Fresh | StaleOverwritten | SequenceFault

(* One delivery: producer's total write count at this delivery, this
   frame's consumer sequence number, and the previous delivered consumer
   sequence number (None on the very first frame). *)

definition inOrder :: "nat option \<Rightarrow> nat \<Rightarrow> bool" where
  "inOrder prevSeq seq \<equiv> case prevSeq of None \<Rightarrow> True | Some p \<Rightarrow> seq = p + 1"

definition gate :: "nat \<Rightarrow> nat \<Rightarrow> nat option \<Rightarrow> nat \<Rightarrow> Verdict" where
  "gate producerSeq consumerSeq prevSeq capacity \<equiv>
     if \<not> inOrder prevSeq consumerSeq then SequenceFault
     else if producerSeq - consumerSeq > capacity then StaleOverwritten
     else Fresh"

(* ── RBSA.1 — Stale-overwrite soundness ──────────────────────────────────
   If delivery is in order and the producer's lead over the consumer
   exceeds capacity, the gate's decision is StaleOverwritten. This mirrors
   the physical fact: a bounded hand-off of capacity C can only ever hold
   the most recent C unread frames, so a lead beyond C means the slot the
   consumer is about to read has already been reused by the producer. *)

theorem RBSA_1_stale_soundness:
  assumes "inOrder prevSeq consumerSeq"
      and "producerSeq - consumerSeq > capacity"
  shows "gate producerSeq consumerSeq prevSeq capacity = StaleOverwritten"
  using assms unfolding gate_def by simp

(* ── RBSA.2 — Fresh iff safe and in order ─────────────────────────────── *)

theorem RBSA_2_fresh_iff_safe:
  "gate producerSeq consumerSeq prevSeq capacity = Fresh
    \<longleftrightarrow> inOrder prevSeq consumerSeq \<and> producerSeq - consumerSeq \<le> capacity"
  unfolding gate_def by (cases "inOrder prevSeq consumerSeq") auto

(* ── RBSA.3 — Monotonicity: any non-unit delta is a sequencing fault,
   regardless of how the producer/consumer lead would otherwise classify ── *)

theorem RBSA_3_monotonicity:
  assumes "\<not> inOrder prevSeq consumerSeq"
  shows "gate producerSeq consumerSeq prevSeq capacity = SequenceFault"
  using assms unfolding gate_def by simp

(* Corollary: FRESH or STALE can only be reached when delivery is in order —
   a sequencing fault is checked first and takes priority over both. *)

corollary RBSA_fresh_or_stale_implies_in_order:
  assumes "gate producerSeq consumerSeq prevSeq capacity \<noteq> SequenceFault"
  shows "inOrder prevSeq consumerSeq"
  using assms unfolding gate_def by (cases "inOrder prevSeq consumerSeq") auto

end
