// ─────────────────────────────────────────────────────────────────────────────
//  Shared enrichment-haystack builder.
//
//  Flattens an arbitrary enrichmentRaw blob (LinkedIn/Apollo style) plus an
//  optional resume text into a single lowercase string the synonym
//  canonicalizer in scoutScoring.extractTags can scan for substring matches.
//  Structural JSON punctuation is replaced with spaces so phrase matches like
//  "earned value management system" survive object boundaries.
//
//  Extracted from recruiter-agent.ts so every profileToTags() call site —
//  including the /profile-tags inspector in recruiter-selection.ts — uses
//  identical enrichment vocabulary.
// ─────────────────────────────────────────────────────────────────────────────

export function buildEnrichmentHaystack(enrichmentRaw: unknown, resumeText?: string | null): string {
  const parts: string[] = [];
  if (enrichmentRaw && typeof enrichmentRaw === "object") {
    try {
      const flat = JSON.stringify(enrichmentRaw).replace(/[{}\[\]",:\\]+/g, " ");
      parts.push(flat);
    } catch {
      // Cyclic or non-serializable — ignore; the shallow fields passed
      // directly into profileToTags() still cover the common case.
    }
  }
  if (resumeText) parts.push(resumeText);
  return parts.join(" ");
}
