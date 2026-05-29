// ─────────────────────────────────────────────────────────────────────────────
//  Shared depth / seniority boost.
//
//  Pure-keyword overlap punishes seasoned generalists whose profiles pre-date
//  current buzzwords (e.g. a 45-yr veteran whose CV says "instrumentation" not
//  "IoT"). When a candidate has substantive overlap with a scout's tags, we
//  layer a small, capped boost so deep experience can lift a borderline match
//  into the review band.
//
//  Extracted from recruiting.ts computeFit() so BOTH scoring paths apply the
//  identical boost: resume-uploaded candidates (computeFit) AND sourced
//  candidates (recruiter-agent.ts). This is the single source of truth for the
//  depth-boost rubric — change it once and every candidate is scored the same.
//
//  Scale contract: `baseScorePct` is a 0-100 relevance figure. The boost is
//  expressed in the same 0-100 points so callers add it directly to their
//  base score and clamp the total to 100.
// ─────────────────────────────────────────────────────────────────────────────

export interface DepthBoostInput {
  /** Number of scout tags the candidate matched (relevance gate). */
  matchedCount: number;
  /** 0-100 base relevance. Boost is suppressed below BOOST_RELEVANCE_FLOOR so a
   *  single accidental keyword hit + long tenure can't fabricate a score in a
   *  domain the candidate has no real overlap with. */
  baseScorePct: number;
  /** Total years of professional experience, when known. */
  years?: number | null;
  /** Count of distinct prior roles (rich career arc signal). */
  experienceCount?: number;
  /** Concatenated current + prior titles/headlines (senior-title signal). */
  titleBlob?: string;
  /** Count of professional certifications (credentialed-specialist signal). */
  certCount?: number;
}

export interface DepthBoostResult {
  /** Additive boost in 0-100 points, capped at BOOST_CEILING. */
  boost: number;
  /** Human-readable reasons the boost fired (for UI / audit). */
  signals: string[];
}

/** Below this base relevance, no boost fires. */
export const BOOST_RELEVANCE_FLOOR = 15;
/** Hard ceiling so the boosted number stays defensible to recruiters. */
export const BOOST_CEILING = 22;

export function computeDepthBoost(input: DepthBoostInput): DepthBoostResult {
  const signals: string[] = [];
  let boost = 0;
  const matchedCount = input.matchedCount ?? 0;
  const baseScorePct = input.baseScorePct ?? 0;

  if (matchedCount >= 1 && baseScorePct >= BOOST_RELEVANCE_FLOOR) {
    const years = input.years;
    if (typeof years === "number") {
      if (years >= 25) { boost += 18; signals.push(`Veteran (${years}+ yrs)`); }
      else if (years >= 15) { boost += 12; signals.push(`Senior (${years} yrs)`); }
      else if (years >= 8) { boost += 6; signals.push(`${years} yrs experience`); }
      else if (years >= 4) { boost += 2; signals.push(`${years} yrs experience`); }
    }
    // Rich career arc — additive even when years is null (some parses miss it).
    const experienceCount = input.experienceCount ?? 0;
    if (experienceCount >= 5 && boost < 6) {
      boost += 4; signals.push(`${experienceCount} prior roles`);
    }
    // Senior title signal — independent of years (e.g. fast-track Principal).
    const titleBlob = input.titleBlob ?? "";
    if (/\b(principal|chief|director|vp|head of|fellow|architect|sr\.?\s+|senior\s+|lead\s+)/i.test(titleBlob)) {
      boost += 4; signals.push("Senior-level titles");
    }
    // Credentialed specialists (PE, PhD, CISSP, PMP, etc.) — long tail of expertise.
    const certCount = input.certCount ?? 0;
    if (certCount >= 3) {
      boost += 3; signals.push(`${certCount} certifications`);
    }
  }

  boost = Math.min(boost, BOOST_CEILING);
  return { boost, signals };
}
