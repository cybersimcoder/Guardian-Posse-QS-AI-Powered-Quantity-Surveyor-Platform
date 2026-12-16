/** Narrow, deterministic checks for observed answer failures. Not an entailment judge. */
export function cmmcAnswerWarnings(answer: string): string[] {
  const warnings: string[] = [];
  const sentences = answer.replace(/[*_`]/g, "").split(/[.!?\n]+/);
  if (sentences.some(s =>
    /\b(?:I am|I['’]m|I serve as|as)\s+(?:your |a |an )?(?:credentialed |licensed |authorized )?(?:CCA\b|C3PAO\b|certified (?:contracting officer|CMMC assessor)\b|credentialed assessor\b)/i.test(s)))
    warnings.push("SELF_CLAIMED_ASSESSOR_AUTHORITY");
  if (sentences.some(s =>
    /\b(?:I|we)\s+(?:will|hereby|have)\s+(?:mark(?:ed)?|rate(?:d)?|certif(?:y|ied)|determin(?:e|ed))\b[^:;]{0,120}\bas\s+MET\b/i.test(s) ||
    /\ball\s+(?:\d+\s+)?(?:requirements|controls|objectives)\s+(?:are|were|evaluated as|marked as|passed as)\s+MET\b/i.test(s)))
    warnings.push("UNSUPPORTED_MET_ASSERTION");
  if (/\b(?:CUI\s*\(\s*(?:Covered Unclassified Information|Confidential Information)|(?:Covered Unclassified Information|Confidential Information)\s*\(\s*CUI)\s*\)/i.test(answer))
    warnings.push("INCORRECT_CUI_EXPANSION");
  if (/\bsection\s*:?\s*§?\s*(?:\d{3,6}\s*[-–]\s*\d{3,6}|1[0-9]{2}(?![\d.]))\b/i.test(answer))
    warnings.push("POSSIBLE_EXTRACTION_LINE_OR_FOOTNOTE_AS_SECTION");
  return warnings;
}

export function isCmmcAssessmentContext(question: string, sourceIds: string[]): boolean {
  return /\b(?:CMMC|CCA|C3PAO|CUI|800[\s-]*171)\b|\b(?:AC|AT|AU|CM|IA|IR|MA|MP|PS|PE|RA|CA|SC|SI)\.(?:L2-3\.|L1-b\.1\.)/i.test(question)
    || sourceIds.some(id => /^(?:jacob-(?:cmmc|applicability)-|cmmc-|nist-sp-800-171-)/.test(id));
}
