// ─────────────────────────────────────────────────────────────────────────────
//  Talent Scout — Intelligence Layer (basic ranking model)
//
//  This module is intentionally small and pure. No DB calls, no I/O — every
//  function is deterministic. That keeps it cheap to test, easy to reason
//  about, and honest to describe in the UI: there is no "AI" inside, this
//  is straightforward keyword-weighted scoring whose weights are nudged by
//  human accept/reject feedback. No reinforcement learning, no LLMs.
// ─────────────────────────────────────────────────────────────────────────────

import { canonicalsForHaystack } from "./synonyms.js";

export type WeightMap = Record<string, number>;
export type FeedbackSignal = "accept" | "reject" | "skip" | "reply";

const STOPWORDS = new Set([
  // Core English function words
  "a","an","and","or","but","the","of","in","on","at","to","for","with","by",
  "is","are","was","were","be","been","being","this","that","these","those",
  "it","its","as","from","into","over","under","than","then","so","very","not",
  "we","you","they","i","our","your","their","my","me","us","them","he","she",
  "his","her","one","two","three","four","five","six","seven","eight","nine","ten",
  "eleven","twelve","thirteen","fourteen","fifteen","sixteen","seventeen","eighteen",
  "nineteen","twenty","thirty","forty","fifty","hundred","thousand",
  "related","relating","relates","relate","post","pre","prior","previous","former",
  "current","currently","present","upcoming","ongoing","past","future","near",
  "while","whether","whom","whose","whichever","whenever","wherever","therefore",
  "however","because","since","although","though","unless","until","across","along",
  "among","amongst","between","through","throughout","within","without","outside",
  "inside","upon","onto","off","via","per","versus","vs","plus","minus",
  "up","down","out","also","just","like","such","other","another","each","every",
  "any","all","more","less","most","least","new","good","bad","high","low","both",
  "must","should","will","would","can","could","may","might","do","does","did",
  "have","has","had","who","what","when","where","why","how","yes","no",
  // Job-description boilerplate — these flood the top of DOE/SOW-style
  // briefs and were drowning out real signal tags (evms, primavera, etc.) in
  // q_keywords. They carry zero matching value on Apollo because every JD
  // contains them.
  "position","positions","role","roles","candidate","candidates","applicant",
  "applicants","incumbent","employee","staff","team","teams","department",
  "organization","company","client","customer",
  "typically","required","requires","requirement","requirements","require","needed",
  "preferred","desired","expected","ability","able","capable","capability",
  "responsible","responsibility","responsibilities","duties","duty","tasks","task",
  "perform","performs","performing","performed","provides","provide","providing","provided",
  "supports","support","supporting","supported","supervises","supervise","supervising",
  "supervised","supervisor","supervisory","manages","manage","managing","managed",
  "prepares","prepare","preparing","preparation","reviews","review","reviewing","reviewed",
  "identifies","identify","identified","identifying","ensure","ensures","ensuring",
  "develop","develops","developing","developed","development","maintains","maintain",
  "maintaining","maintenance","monitor","monitors","monitoring","monitored",
  "coordinates","coordinate","coordinating","coordinated","assists","assist","assisted",
  "bachelor","bachelors","master","masters","degree","diploma","ged","graduate",
  "undergraduate","education","educational","major","majors","accredited",
  "year","years","minimum","maximum","entry","mid","senior","junior","level","levels",
  "experience","experienced","equivalent","combination","background","skill","skills",
  "knowledge","understanding","proficient","proficiency","familiar","familiarity",
  "course","courses","coursework","training","trained","certification","certified",
  "work","working","worked","job","jobs","career","field","fields","industry","industries",
  "discipline","disciplines","function","functions","functional","operational",
  "general","specific","various","numerous","multiple","several","significant",
  "non-routine","routine","standard","standards","applicable","appropriate",
  "essential","critical","key","primary","secondary","independent","independently",
  "effectively","efficiently","accurately","timely","direction","directions","direct",
  "directed","oversight","attention","trend","trends","activities","activity",
  "scope","scopes","aspect","aspects","item","items","matter","matters",
  // Tokens the extractor produces from punctuation-glued phrases — they're
  // never real keywords and we don't want them in q_keywords.
  "and/or","etc","incl","ie","eg",
]);

const TAG_MIN_LEN = 3;
const TAG_MAX = 64;
const DEFAULT_WEIGHT = 1.0;
const WEIGHT_MIN = -1.0;
const WEIGHT_MAX = 2.0;

const SIGNAL_DELTAS: Record<FeedbackSignal, number> = {
  accept: 0.15,
  reject: -0.10,
  skip: -0.02,
  reply: 0.25,
};

/**
 * Extracts a deduped, lowercased keyword set from the brief and requirements.
 * Keeps multi-character tokens, drops stopwords, caps at TAG_MAX entries to
 * avoid blowing up the weights map. Order is insertion order (deterministic).
 */
export function extractTags(brief: string, requirements?: string | null): string[] {
  const text = [brief, requirements ?? ""].join(" ").toLowerCase();
  const seen = new Set<string>();
  const out: string[] = [];
  // Words OR multi-word phrases up to 3 tokens are not extracted yet — keep
  // it to single tokens. This is a foundation; richer phrase extraction is a
  // future iteration.
  //
  // We keep `+`, `#`, and `-` *inside* tokens because they carry real
  // signal: `sec+`, `c#`, `iso-27001`, `osha-510`. We DO split on `.` and `/`
  // because briefs constantly produce punctuation-glued compounds like
  // `expected.support`, `and/or`, `planning/scheduling`, `analysis/control`
  // — every one of those is a tokenizer artifact, not a real keyword, and
  // splitting them lets the individual halves either survive (if they're
  // signal: `planning`, `scheduling`) or get caught by STOPWORDS.
  const tokens = text.split(/[^a-z0-9+#-]+/);
  for (const raw of tokens) {
    const t = raw.replace(/^[-]+|[-]+$/g, "");
    if (t.length < TAG_MIN_LEN) continue;
    if (STOPWORDS.has(t)) continue;
    if (seen.has(t)) continue;
    seen.add(t);
    out.push(t);
    if (out.length >= TAG_MAX) break;
  }
  // Synonym canonicalization. A brief that says "Earned Value Management
  // System" and "Primavera P6" emits canonical tags `evms` / `p6` /
  // `primavera`, so a candidate whose tags came from a literal `EVMS` or
  // `P6` resume mention still matches via plain set intersection — and
  // vice versa. We *append* (not replace) so the original tokens are
  // preserved for ML/audit. Out can grow past TAG_MAX here; that's
  // intentional — these are high-precision additions and the per-row
  // cost downstream is still O(n).
  for (const canon of canonicalsForHaystack(text)) {
    if (canon.length < TAG_MIN_LEN) continue;
    if (STOPWORDS.has(canon)) continue;
    if (seen.has(canon)) continue;
    seen.add(canon);
    out.push(canon);
  }
  return out;
}

/**
 * Pulls the same keyword shape out of a candidate profile. The profile is a
 * loose object — we just stringify the values we care about and reuse
 * extractTags so candidate tags and brief tags share a vocabulary.
 */
export function profileToTags(profile: {
  title?: string | null;
  headline?: string | null;
  skills?: string[] | null;
  summary?: string | null;
  companyName?: string | null;
  /** Optional extra free-text haystack (e.g. JSON.stringify(enrichmentRaw)
   *  plus resume body, employment-history descriptions, certifications).
   *  Used for synonym canonicalization so vocabulary buried in the body
   *  of an Apollo enrichment payload or attached resume reaches the
   *  tokenizer. Without this, `summary` is often a one-sentence blurb
   *  and high-signal terms like "EVMS", "DOE O 413.3B", "Primavera P6"
   *  never enter the candidate tag set. */
  extraText?: string | null;
}): string[] {
  const parts = [
    profile.title ?? "",
    profile.headline ?? "",
    profile.summary ?? "",
    profile.companyName ?? "",
    (profile.skills ?? []).join(" "),
    profile.extraText ?? "",
  ];
  return extractTags(parts.join(" "));
}

/**
 * Score = sum over (sequence_tags ∩ candidate_tags) of weight(tag).
 * Tags with no learned weight default to DEFAULT_WEIGHT (so a fresh scout
 * with no feedback still ranks candidates by raw overlap).
 *
 * Returns a real number; callers may multiply by 100 for integer storage.
 */
export function scoreCandidate(
  candidateTags: string[],
  sequenceTags: string[],
  weights: WeightMap,
): number {
  const seqSet = new Set(sequenceTags);
  let score = 0;
  for (const tag of candidateTags) {
    if (!seqSet.has(tag)) continue;
    const w = weights[tag];
    score += typeof w === "number" ? w : DEFAULT_WEIGHT;
  }
  return Math.round(score * 100) / 100;
}

/**
 * Apply a feedback signal to the weights map, returning the NEW weights
 * AND the per-tag delta that was applied (for audit logging).
 *
 * Only tags present on the candidate are touched. Weights are clamped to
 * [WEIGHT_MIN, WEIGHT_MAX] so a runaway feedback loop can't blow up.
 */
export function applyFeedback(
  currentWeights: WeightMap,
  signal: FeedbackSignal,
  candidateTags: string[],
): { weights: WeightMap; delta: WeightMap } {
  const delta: WeightMap = {};
  const next: WeightMap = { ...currentWeights };
  const step = SIGNAL_DELTAS[signal];
  for (const tag of candidateTags) {
    const before = typeof next[tag] === "number" ? next[tag]! : DEFAULT_WEIGHT;
    const after = Math.max(WEIGHT_MIN, Math.min(WEIGHT_MAX, before + step));
    next[tag] = Math.round(after * 1000) / 1000;
    delta[tag] = Math.round((next[tag]! - before) * 1000) / 1000;
  }
  return { weights: next, delta };
}

// ─────────────────────────────────────────────────────────────────────────────
//  BEM cell-weight feedback bridge.
//
//  Tag-level applyFeedback above nudges *flat* weights. The BEM rubric in
//  services/bem.ts then aggregates those tags into Gilbert's six cells with
//  STATIC cellWeights. That makes BEM a fixed prior — accept/reject signal
//  never reaches it. This helper closes the loop: given the per-tag delta
//  and the tag→cell classification already cached on the scout, EMA-nudge
//  each cell's weight in the direction the dominant accepted/rejected tags
//  point. Net effect: a scout whose successful hires keep coming from the
//  Capacity (C) cell slowly down-weights Knowledge-heavy candidates.
//
//  Why EMA, not a Bayesian update: the population sizes here (10–100
//  feedback events per scout) are too small for a meaningful posterior,
//  and the system already exposes a flat "accept/reject" signal not a
//  probability. An exponential moving average is the right complexity
//  match — one tuning knob (α), bounded behaviour, no false precision.
// ─────────────────────────────────────────────────────────────────────────────

/** EMA smoothing factor for cell-weight updates. Small on purpose: tuned so
 *  it takes roughly a dozen consistent signals to meaningfully shift a
 *  cell. */
export const BEM_CELL_EMA_ALPHA = 0.05;

/** Hard cap on the magnitude of a single feedback event's net cell delta,
 *  applied *before* the EMA factor. Without this, a 64-tag (TAG_MAX)
 *  candidate where every tag lands in the same cell with signal=reply
 *  could push α·Σ = 0.05 · 64 · 0.25 = 0.80 in one event — overwhelming
 *  the [0,2] cell range. With the cap, max single-event cell delta is
 *  α · BEM_CELL_PER_EVENT_DELTA_CAP = 0.05 · 1.0 = 0.05. Architect-
 *  flagged 2026-05. */
export const BEM_CELL_PER_EVENT_DELTA_CAP = 1.0;

/** Bounds for cell weights. Matches DEFAULT_BEM_CELL_WEIGHTS range in
 *  bem.ts (0..2) — keep these in sync if the rubric defaults move. */
const CELL_WEIGHT_MIN = 0;
const CELL_WEIGHT_MAX = 2;

/** Given the tag delta from applyFeedback() and a tag→cell map (already
 *  cached on recruiter_sequences.bemClassificationJson), return the new
 *  cellWeights and the per-cell delta. Cells with no represented tag in
 *  the feedback event are returned unchanged.
 *
 *  Net cell delta = α × (Σ tagDelta over tags in that cell). Positive when
 *  accepted candidates carry tags in that cell, negative when rejected. */
export function applyCellFeedback(
  currentCellWeights: Record<string, number>,
  tagDelta: WeightMap,
  tagToCell: Record<string, string>,
): { cellWeights: Record<string, number>; cellDelta: Record<string, number> } {
  // Sum the tag deltas into per-cell totals.
  const perCellSum: Record<string, number> = {};
  for (const [tag, d] of Object.entries(tagDelta)) {
    const cell = tagToCell[tag];
    if (!cell) continue;
    perCellSum[cell] = (perCellSum[cell] ?? 0) + d;
  }
  const nextCellWeights: Record<string, number> = { ...currentCellWeights };
  const cellDelta: Record<string, number> = {};
  for (const [cell, sumRaw] of Object.entries(perCellSum)) {
    // Cap the raw driver magnitude so a single high-tag candidate cannot
    // dominate the cell's history (see BEM_CELL_PER_EVENT_DELTA_CAP).
    const sum = Math.max(-BEM_CELL_PER_EVENT_DELTA_CAP, Math.min(BEM_CELL_PER_EVENT_DELTA_CAP, sumRaw));
    const before = typeof nextCellWeights[cell] === "number" ? nextCellWeights[cell]! : 1;
    const proposed = before + BEM_CELL_EMA_ALPHA * sum;
    const after = Math.max(CELL_WEIGHT_MIN, Math.min(CELL_WEIGHT_MAX, proposed));
    nextCellWeights[cell] = Math.round(after * 1000) / 1000;
    cellDelta[cell] = Math.round((nextCellWeights[cell]! - before) * 1000) / 1000;
  }
  return { cellWeights: nextCellWeights, cellDelta };
}
