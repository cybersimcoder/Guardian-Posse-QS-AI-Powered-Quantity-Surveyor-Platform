// ─────────────────────────────────────────────────────────────────────────────
//  Talent Scout — Selection Scoring (ExPerT Tasks D, F.10, H)
//
//  Pure, deterministic helpers for the must/desired qualification gate, the
//  forced-choice qualification weighting matrix, and the final
//  interview-driven candidate score. No DB calls, no I/O — easy to test,
//  honest in the UI ("the math is right here, not hidden in an LLM").
// ─────────────────────────────────────────────────────────────────────────────

import { expandSynonyms } from "./synonyms.js";

export interface QualLite {
  id: number;
  kind: "must" | "desired" | string;
  signalPattern: string | null;
  weight: number;
}

/**
 * Parse a comma-separated signalPattern into a deduped lowercase token set.
 * Empty/null pattern → empty set (treated as "no detector" by the gate).
 */
export function parseSignalTokens(signalPattern: string | null | undefined): Set<string> {
  if (!signalPattern) return new Set();
  return new Set(
    signalPattern
      .toLowerCase()
      .split(",")
      .map((t) => t.trim())
      .filter((t) => t.length > 0),
  );
}

/**
 * Evaluate every Must qualification against a candidate's profile tags.
 *
 * A Must passes if EITHER:
 *   • it has no signalPattern (operator hasn't defined a detector — we don't
 *     auto-reject on the operator's missing setup), OR
 *   • the candidate's tag set contains AT LEAST ONE of the pattern tokens.
 *
 * Returns the IDs of Musts that FAILED. An empty array means the candidate
 * passes the gate. Desired qualifications are ignored here — they belong to
 * the post-interview scoring path, not the up-front filter.
 */
export function evaluateMustGate(
  candidateTags: string[],
  quals: QualLite[],
): { passed: boolean; missingMustIds: number[] } {
  const candidateSet = new Set(candidateTags.map((t) => t.toLowerCase()));
  const missing: number[] = [];
  for (const q of quals) {
    if (q.kind !== "must") continue;
    const tokens = parseSignalTokens(q.signalPattern);
    if (tokens.size === 0) continue; // no detector → don't fail the candidate
    let hit = false;
    for (const tok of tokens) {
      // Synonym-aware membership: the candidate satisfies the Must if
      // their tag set contains ANY equivalent surface form. Without
      // this, a Must with signalPattern="evms" would fail a resume
      // whose tags only contain "earned" / "value" / "management".
      // The candidate-side tagger (scoutScoring.extractTags) also
      // canonicalizes via the same table, so most hits resolve
      // through plain Set.has — this loop is the safety net for
      // operator-typed patterns that don't share a canonical with
      // the candidate's vocabulary.
      for (const variant of expandSynonyms(tok)) {
        if (candidateSet.has(variant)) { hit = true; break; }
      }
      if (hit) break;
    }
    if (!hit) missing.push(q.id);
  }
  return { passed: missing.length === 0, missingMustIds: missing };
}

/**
 * Forced-choice pairwise matrix → integer weights (ExPerT Task H.1).
 *
 * Input is a list of pairwise picks: for every {a,b} pair the operator chose
 * which qualification is more critical. We tally wins per qualification and
 * return weight = wins + 1, so the minimum weight is 1 (never zero) and the
 * max equals N (where N = total quals). This is the exact procedure from the
 * PDF; we don't pretend the matrix is anything other than what the operator
 * said.
 *
 * Pairs whose winner isn't in qualIds are dropped (silently — the UI
 * controls the pair set, and stale picks shouldn't crash the calc).
 */
export function computeForcedChoiceWeights(
  qualIds: number[],
  picks: { a: number; b: number; winner: number }[],
): Map<number, number> {
  const wins = new Map<number, number>();
  for (const id of qualIds) wins.set(id, 0);
  for (const p of picks) {
    if (!wins.has(p.winner)) continue;
    if (p.winner !== p.a && p.winner !== p.b) continue;
    wins.set(p.winner, (wins.get(p.winner) ?? 0) + 1);
  }
  const out = new Map<number, number>();
  for (const [id, w] of wins) out.set(id, w + 1);
  return out;
}

/**
 * Generate the complete pair list (a < b) for N qualifications, in a
 * deterministic order so the UI can resume an in-progress matrix. Returns
 * pairs of `{ a, b }`.
 */
export function enumeratePairs(qualIds: number[]): { a: number; b: number }[] {
  const sorted = [...qualIds].sort((x, y) => x - y);
  const out: { a: number; b: number }[] = [];
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      out.push({ a: sorted[i]!, b: sorted[j]! });
    }
  }
  return out;
}

/**
 * Deterministic final interview score (ExPerT Task H.3-4).
 *
 * score = Σ (qualification.weight × response.rating)  over Desired qualifications
 *
 * Ratings are clamped to [1, 5] defensively. Questions with no response are
 * skipped (NOT zeroed) so a partial interview doesn't unfairly punish the
 * candidate — the UI tells the operator how many are unanswered. The score
 * is normalized to a 0..100 scale by dividing by the theoretical max
 * (Σ weight × 5) of the questions that WERE rated.
 */
export interface ResponseLite { questionId: number; rating: number }
export interface QuestionLite { id: number; qualificationId: number }

export function computeInterviewScore(
  desiredQuals: { id: number; weight: number }[],
  questions: QuestionLite[],
  responses: ResponseLite[],
): {
  raw: number;
  max: number;
  normalized: number;          // 0..100
  perQualification: { qualId: number; weight: number; ratingSum: number; ratingCount: number; contribution: number }[];
  unanswered: number;
} {
  const qById = new Map(desiredQuals.map((q) => [q.id, q]));
  const qIdByQuestion = new Map(questions.map((q) => [q.id, q.qualificationId]));
  const responsesByQuestion = new Map(responses.map((r) => [r.questionId, Math.max(1, Math.min(5, r.rating))]));

  const perQual = new Map<number, { ratingSum: number; ratingCount: number }>();
  let unanswered = 0;
  for (const question of questions) {
    const qualId = qIdByQuestion.get(question.id);
    if (qualId === undefined || !qById.has(qualId)) continue;
    const rating = responsesByQuestion.get(question.id);
    if (rating === undefined) { unanswered++; continue; }
    const cur = perQual.get(qualId) ?? { ratingSum: 0, ratingCount: 0 };
    cur.ratingSum += rating;
    cur.ratingCount += 1;
    perQual.set(qualId, cur);
  }

  let raw = 0;
  let max = 0;
  const perQualification: ReturnType<typeof computeInterviewScore>["perQualification"] = [];
  for (const [qualId, agg] of perQual) {
    const q = qById.get(qualId)!;
    const avg = agg.ratingCount > 0 ? agg.ratingSum / agg.ratingCount : 0;
    const contribution = q.weight * avg;
    raw += contribution;
    max += q.weight * 5;
    perQualification.push({
      qualId, weight: q.weight,
      ratingSum: agg.ratingSum, ratingCount: agg.ratingCount,
      contribution: Math.round(contribution * 100) / 100,
    });
  }

  const normalized = max > 0 ? Math.round((raw / max) * 10000) / 100 : 0;
  return {
    raw: Math.round(raw * 100) / 100,
    max: Math.round(max * 100) / 100,
    normalized,
    perQualification,
    unanswered,
  };
}

/**
 * Pre-interview "preview" score against Desired qualifications (Task: inline
 * candidate preview in Inbox). Pure signal-tag overlap — NOT a substitute for
 * the real interview score above. We report:
 *   hitWeight  — Σ weight of Desired quals whose signal tokens hit at least
 *                one candidate tag
 *   maxWeight  — Σ weight of ALL Desired quals that have a non-empty
 *                signalPattern (quals with no detector are excluded from
 *                the denominator — they can never "hit" so counting them
 *                would artificially deflate the score for every candidate)
 *   pct        — 0..100, hitWeight/maxWeight × 100; 0 when maxWeight=0
 *   hits       — qualIds that fired (UI can tooltip them)
 *   misses     — qualIds with detectors that did NOT fire
 *
 * Intentionally cheap (set-intersection per qual) so we can compute it for
 * every row in the Inbox list response without an N+1 LLM call.
 */
export function computeDesiredPreview(
  candidateTags: string[],
  quals: QualLite[],
): { hitWeight: number; maxWeight: number; pct: number; hits: number[]; misses: number[] } {
  const candidateSet = new Set(candidateTags.map((t) => t.toLowerCase()));
  let hitWeight = 0;
  let maxWeight = 0;
  const hits: number[] = [];
  const misses: number[] = [];
  for (const q of quals) {
    if (q.kind !== "desired") continue;
    const tokens = parseSignalTokens(q.signalPattern);
    if (tokens.size === 0) continue; // no detector → excluded from denominator
    const w = q.weight > 0 ? q.weight : 1;
    maxWeight += w;
    let hit = false;
    // Synonym-aware: each operator-typed signal token also matches any
    // of its equivalent surface forms in the candidate tag set. See
    // evaluateMustGate above for the rationale.
    for (const tok of tokens) {
      for (const variant of expandSynonyms(tok)) {
        if (candidateSet.has(variant)) { hit = true; break; }
      }
      if (hit) break;
    }
    if (hit) { hitWeight += w; hits.push(q.id); } else { misses.push(q.id); }
  }
  const pct = maxWeight > 0 ? Math.round((hitWeight / maxWeight) * 100) : 0;
  return { hitWeight, maxWeight, pct, hits, misses };
}

/**
 * Suggested recommendation bucket from a normalized score (0..100).
 * Operator-overridable in the UI — this is just the default the dialog
 * pre-selects so the obvious cases (clear top, clear reject) don't require
 * extra clicks.
 */
export function suggestRecommendation(normalized: number): "top" | "possible" | "reject" {
  if (normalized >= 80) return "top";
  if (normalized >= 50) return "possible";
  return "reject";
}
