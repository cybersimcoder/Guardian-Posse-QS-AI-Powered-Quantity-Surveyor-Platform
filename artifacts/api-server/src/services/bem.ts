// ─────────────────────────────────────────────────────────────────────────────
//  Talent Scout — BEM Rubric Layer (Gilbert 1978)
//
//  Implements Thomas F. Gilbert's Behavior Engineering Model as a typed
//  rubric over the scout's keyword-tag bag. Every tag is classified into
//  one of six BEM cells, and candidate scoring is broken out per-cell so
//  the operator sees an explainable 6-axis breakdown instead of a single
//  opaque "match %".
//
//  Citation:
//    Gilbert, T. F. (1978/2007). Human Competence: Engineering Worthy
//    Performance. Pfeiffer/ISPI. The 2×3 Behavior Engineering Model
//    separates Environmental Supports from Individual Repertory across
//    Information, Instrumentation, and Motivation.
//
//  Honesty notes (must surface in the UI):
//    1. Gilbert's framework was built for in-role performance evaluation.
//       We are applying it to pre-hire scouting from external profile data,
//       which is a noisier signal. We expose per-cell `confidence` so the
//       operator knows when to weight a cell vs. flag it for interview.
//    2. The Environmental Information cell (`I`) cannot be reliably inferred
//       from an external profile. It is exposed but defaults to 0 weight —
//       meaning "interview required" not "doesn't matter".
//    3. The classifier is rule-based on purpose (no LLM). Deterministic,
//       auditable, and cheap. Per-cell weight learning belongs to Phase 4.
// ─────────────────────────────────────────────────────────────────────────────

import type { WeightMap } from "./scoutScoring.js";

// ── BEM cell taxonomy ───────────────────────────────────────────────────────
// Single-letter codes for compact storage; canonical labels for UI.
export const BEM_CELLS = ["K", "C", "M", "I", "T", "E"] as const;
export type BemCell = (typeof BEM_CELLS)[number];

export const BEM_CELL_META: Record<BemCell, {
  axis: "individual" | "environment";
  dimension: "information" | "instrumentation" | "motivation";
  label: string;
  oneLiner: string;
}> = {
  K: { axis: "individual",  dimension: "information",    label: "Knowledge",       oneLiner: "Skills, certifications, training the person has." },
  C: { axis: "individual",  dimension: "instrumentation", label: "Capacity",        oneLiner: "Track record of shipped accomplishments, not titles." },
  M: { axis: "individual",  dimension: "motivation",      label: "Motives",         oneLiner: "Signals of fit — portfolio, OSS, written stance." },
  I: { axis: "environment", dimension: "information",    label: "Information",     oneLiner: "Clarity of expectations & feedback at past roles (interview-only by default)." },
  T: { axis: "environment", dimension: "instrumentation", label: "Instrumentation", oneLiner: "Access to the tools, platforms, and processes the role requires." },
  E: { axis: "environment", dimension: "motivation",      label: "Environment",     oneLiner: "Past employers known to support this kind of work." },
};

// Default per-cell weights. Capacity is weighted 1.5× by default to operationalize
// Gilbert's "Worthy Performance = accomplishments, not behavior" axiom.
// `I` defaults to 0 because it cannot be honestly scored from a profile alone.
export const DEFAULT_BEM_CELL_WEIGHTS: Record<BemCell, number> = {
  K: 1.0,
  C: 1.5,
  M: 1.0,
  I: 0.0,
  T: 1.0,
  E: 1.0,
};

// ── Rule-based classifier ────────────────────────────────────────────────────
// Each cell owns a set of token patterns. A tag matches a cell if any of the
// cell's patterns are substrings of the tag (lowercased). Order of cells in
// CLASSIFIER_ORDER decides precedence on ties; we prioritise the more
// specific accomplishment/instrumentation signals over the generic knowledge
// catch-all.
const CLASSIFIER_ORDER: BemCell[] = ["C", "M", "T", "E", "K"];

// Patterns are intentionally compact and conservative. Add to them over time
// as you observe miscategorisations; do NOT replace with an LLM without an
// auditable side-by-side eval.
//
// Type is `Partial<Record<...>>` on purpose: the `I` (Environmental
// Information) cell is INTENTIONALLY non-inferable from a profile. It
// has no pattern set, the classifier never emits `I`, and the UI surfaces
// it as "interview-only". This makes the honesty constraint a type-level
// invariant rather than a runtime convention.
const CELL_PATTERNS: Partial<Record<BemCell, readonly string[]>> = {
  // Capacity — accomplishment verbs / output nouns. The "did" of Worthy
  // Performance. If a tag carries one of these, it almost certainly describes
  // an output not an activity, regardless of the surrounding noun.
  C: [
    "shipped", "launched", "led", "managed", "built", "architected",
    "scaled", "reduced", "improved", "grew", "delivered", "authored",
    "founded", "co-founded", "patent", "published", "spoke", "keynote",
    "presented", "owned", "drove", "directed", "rebuilt", "rewrote",
    "rescued", "turned-around", "exited", "acquired", "ipo",
    "principal", "staff", "lead", "head", "vp", "cto", "ceo", "cpo",
    "director",
  ],
  // Motives — signals of intrinsic fit. Things a person does because they
  // want to, not because they're paid to.
  M: [
    "open-source", "opensource", "oss", "portfolio", "blog", "writer",
    "writing", "newsletter", "side-project", "sideproject", "indiehacker",
    "indie-hacker", "contributor", "maintainer", "volunteer", "mentor",
    "teacher", "speaker", "advocate", "evangelist", "researcher",
    "phd-candidate", "self-taught",
  ],
  // Instrumentation — tools/platforms/methods. Tech catch-all. Includes
  // nuclear-decom domain tooling so the rubric speaks the customer's language.
  T: [
    // generic platforms
    "aws", "gcp", "azure", "docker", "kubernetes", "k8s", "terraform",
    "linux", "git", "github", "gitlab", "ci/cd", "cicd", "jenkins",
    // generic langs/frameworks
    "react", "vue", "angular", "svelte", "python", "typescript",
    "javascript", "java", "kotlin", "swift", "rust", "golang", "go",
    "ruby", "rails", "django", "fastapi", "node", "express", "sql",
    "postgres", "mysql", "mongodb", "redis", "kafka", "spark",
    // nuclear-decom domain
    "marssim", "dcgl", "alara", "nuregg", "nureg", "rcra", "cercla",
    "rad-con", "radcon", "hpgea", "hpge", "naica", "lsc", "gamma-spec",
    "multivista", "procore", "primavera", "p6", "navisworks", "revit",
    "autocad", "etap", "ramcap", "fmea", "hazop", "lopa",
    // biomed / medical-device adjacent
    "iso-13485", "iso13485", "fda-510k", "510k", "iec-62304", "iec62304",
    "labview", "matlab", "simulink",
  ],
  // Environment — employer/program signals. Companies/agencies whose
  // presence on a profile suggests the candidate has worked in an
  // environment that supports the kind of work being scouted.
  E: [
    // nuclear / fed / defense
    "nrc", "doe", "epa", "nnsa", "savannah-river", "oak-ridge", "hanford",
    "los-alamos", "lawrence-livermore", "argonne", "idaho-national",
    "fermilab", "brookhaven", "iaea", "westinghouse", "framatome",
    "rolls-royce-nuclear", "edf-energy", "exelon", "constellation",
    "bechtel", "fluor", "amentum", "jacobs", "aecom",
    // biomed
    "fda", "nih", "cdc", "medtronic", "abbott", "boston-scientific",
    "stryker", "intuitive-surgical", "j&j-medtech",
    // tech tier signal
    "google", "meta", "facebook", "apple", "amazon", "microsoft",
    "openai", "anthropic", "deepmind", "stripe", "netflix", "spacex",
    "tesla", "palantir",
  ],
  // Knowledge — credentials, education, formal training. Catch-all for tags
  // that don't match the other cells (deliberate — most pure-noun skill tags
  // like "thermodynamics" land here, which is the right Gilbert reading:
  // knowledge of a thing, no signal yet that it's been applied).
  K: [
    "cert", "certified", "certification", "degree", "phd", "doctorate",
    "msc", "bsc", "mba", "diploma", "licensed", "license", "trained",
    "education", "university", "college", "bootcamp", "fellow",
    "professional-engineer", "p.e.", "pe-license",
  ],
};

/**
 * Classify a single tag into a BEM cell. Returns the cell and a confidence
 * value in [0,1]:
 *   1.0 — direct pattern hit
 *   0.5 — no hit; fell through to the K (Knowledge) catch-all
 *
 * Lowercase + trim is the caller's responsibility — we don't normalise here
 * because the upstream `extractTags` already lowercases.
 */
export function classifyTag(tag: string): { cell: BemCell; confidence: number } {
  for (const cell of CLASSIFIER_ORDER) {
    const patterns = CELL_PATTERNS[cell];
    if (!patterns) continue; // `I` has no patterns by design (interview-only).
    for (const pat of patterns) {
      // Substring match is intentional — "kubernetes-admin" hits "kubernetes",
      // "co-founded-fintech" hits "co-founded". Cheap and good enough.
      if (tag.includes(pat)) {
        return { cell, confidence: 1.0 };
      }
    }
  }
  // Fell through — assume Knowledge with low confidence so the UI can dim it.
  return { cell: "K", confidence: 0.5 };
}

/**
 * True iff the cached tag→cell map covers every tag in `tags`. Used by route
 * handlers to decide whether to trust the cached classification or recompute
 * after the brief's extracted-tag set has drifted.
 */
export function isClassificationFresh(
  tags: readonly string[],
  cached: Record<string, BemCell>,
): boolean {
  if (tags.length === 0) return true;
  for (const t of tags) {
    if (!(t in cached)) return false;
  }
  return true;
}

/**
 * Build a tag→cell classification map for a list of tags. Returns both
 * the map and a per-cell confidence average so the UI can show which
 * cells are well-supported and which need an interview.
 */
export function classifyTags(tags: readonly string[]): {
  tagToCell: Record<string, BemCell>;
  perCellConfidence: Record<BemCell, number>;
  perCellTagCount: Record<BemCell, number>;
} {
  const tagToCell: Record<string, BemCell> = {};
  const confSum: Record<BemCell, number> = { K: 0, C: 0, M: 0, I: 0, T: 0, E: 0 };
  const counts: Record<BemCell, number> = { K: 0, C: 0, M: 0, I: 0, T: 0, E: 0 };
  for (const tag of tags) {
    const { cell, confidence } = classifyTag(tag);
    tagToCell[tag] = cell;
    confSum[cell] += confidence;
    counts[cell] += 1;
  }
  const perCellConfidence: Record<BemCell, number> = { K: 0, C: 0, M: 0, I: 0, T: 0, E: 0 };
  for (const cell of BEM_CELLS) {
    perCellConfidence[cell] = counts[cell] > 0
      ? Math.round((confSum[cell] / counts[cell]) * 100) / 100
      : 0;
  }
  return { tagToCell, perCellConfidence, perCellTagCount: counts };
}

/**
 * Normalise an arbitrary record into the full 6-cell shape, filling
 * missing cells from defaults. Defensive against partial JSONB blobs
 * coming back from the DB.
 */
export function asBemCellWeights(
  raw: unknown,
): Record<BemCell, number> {
  const out: Record<BemCell, number> = { ...DEFAULT_BEM_CELL_WEIGHTS };
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const r = raw as Record<string, unknown>;
    for (const cell of BEM_CELLS) {
      const v = r[cell];
      if (typeof v === "number" && Number.isFinite(v)) {
        // Clamp to [0, 3] so a bad write can't blow up scoring.
        out[cell] = Math.max(0, Math.min(3, v));
      }
    }
  }
  return out;
}

/**
 * Defensive coerce for the tag→cell classification map. Drops malformed
 * entries silently — the route layer will recompute on next update.
 */
export function asTagClassification(raw: unknown): Record<string, BemCell> {
  const out: Record<string, BemCell> = {};
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (typeof v === "string" && (BEM_CELLS as readonly string[]).includes(v)) {
        out[k] = v as BemCell;
      }
    }
  }
  return out;
}

// ── BEM-aware scoring ────────────────────────────────────────────────────────

export interface BemScoreBreakdown {
  /** Weighted total across all cells. Compatible scale with scoreCandidate. */
  total: number;
  /** Raw (unweighted) tag-overlap score per cell. */
  perCellRaw: Record<BemCell, number>;
  /** Weighted score per cell. */
  perCellWeighted: Record<BemCell, number>;
  /** Number of overlapping tags in each cell. */
  perCellMatches: Record<BemCell, number>;
  /** Confidence of the classification driving each cell (0–1). */
  perCellConfidence: Record<BemCell, number>;
  /** The active per-cell weights used for this score. */
  cellWeights: Record<BemCell, number>;
  /** Set when scoring short-circuited (e.g. unreachable email). */
  disqualifiedReason?: "no_reachable_email";
}

/**
 * BEM-aware candidate score.
 *
 * Algorithm (deterministic, no LLM):
 *   1. Classify each sequence tag and each candidate tag into a BEM cell.
 *   2. For each cell, sum the tag-weights of overlapping tags → perCellRaw.
 *   3. Multiply each cell's raw score by the operator's per-cell weight
 *      → perCellWeighted. Sum → total.
 *
 * Notes:
 *   - We use the SAME `weights` map as the legacy `scoreCandidate` so per-tag
 *     feedback learning (Phase 4) keeps applying. Per-cell weights are an
 *     orthogonal multiplier the operator (not the system) controls — for now.
 *   - `I` (Environmental Information) is included for completeness but the
 *     default cell weight is 0; operators who really want to score it from
 *     profile text can crank the weight up, knowing the signal is weak.
 */
/**
 * Optional candidate reachability context. When provided, an unreachable
 * candidate (no email at all, or email_status in invalid_syntax /
 * invalid_domain / low_confidence) short-circuits to total=0 with the
 * `disqualifiedReason='no_reachable_email'` flag set on the breakdown.
 * This is the Capacity-cell hard floor required by Phase 1 compliance:
 * unreachable people don't deserve LLM token spend, regardless of how
 * well their tags match the brief.
 *
 * `unknown` is intentionally allowed through — that status means we
 * haven't validated yet (e.g. resume-uploaded contact pre-ingestion),
 * not that the address is bad. The ingestion gate in recruiter-agent.ts
 * upgrades it to `valid` before BEM ever sees it on the Apollo path.
 */
export interface CandidateReachability {
  email: string | null;
  emailStatus?: string | null;
}

export function scoreCandidateBEM(
  candidateTags: readonly string[],
  sequenceTags: readonly string[],
  tagWeights: WeightMap,
  cellWeights: Record<BemCell, number> = DEFAULT_BEM_CELL_WEIGHTS,
  precomputedSequenceClassification?: Record<string, BemCell>,
  candidate?: CandidateReachability,
): BemScoreBreakdown {
  if (candidate) {
    const hasEmail = !!(candidate.email && candidate.email.trim());
    const status = candidate.emailStatus ?? "unknown";
    // Strict reachability: only 'valid' counts. 'unknown' (pre-T005
    // legacy rows) is unreachable until the recruiter re-validates.
    const reachable = hasEmail && status === "valid";
    if (!reachable) {
      const zero: Record<BemCell, number> = { K: 0, C: 0, M: 0, I: 0, T: 0, E: 0 };
      const { perCellConfidence } = classifyTags(sequenceTags);
      return {
        total: 0,
        perCellRaw: { ...zero },
        perCellWeighted: { ...zero },
        perCellMatches: { ...zero },
        perCellConfidence,
        cellWeights,
        disqualifiedReason: "no_reachable_email",
      };
    }
  }
  const seqClass = precomputedSequenceClassification
    ?? classifyTags(sequenceTags).tagToCell;
  const seqSet = new Set(sequenceTags);

  const perCellRaw: Record<BemCell, number> = { K: 0, C: 0, M: 0, I: 0, T: 0, E: 0 };
  const perCellMatches: Record<BemCell, number> = { K: 0, C: 0, M: 0, I: 0, T: 0, E: 0 };

  for (const tag of candidateTags) {
    if (!seqSet.has(tag)) continue;
    const cell = seqClass[tag] ?? classifyTag(tag).cell;
    const w = typeof tagWeights[tag] === "number" ? tagWeights[tag]! : 1.0;
    perCellRaw[cell] += w;
    perCellMatches[cell] += 1;
  }

  const perCellWeighted: Record<BemCell, number> = { K: 0, C: 0, M: 0, I: 0, T: 0, E: 0 };
  let total = 0;
  for (const cell of BEM_CELLS) {
    const weighted = perCellRaw[cell] * cellWeights[cell];
    perCellWeighted[cell] = Math.round(weighted * 100) / 100;
    perCellRaw[cell] = Math.round(perCellRaw[cell] * 100) / 100;
    total += weighted;
  }

  const { perCellConfidence } = classifyTags(sequenceTags);

  return {
    total: Math.round(total * 100) / 100,
    perCellRaw,
    perCellWeighted,
    perCellMatches,
    perCellConfidence,
    cellWeights,
  };
}
