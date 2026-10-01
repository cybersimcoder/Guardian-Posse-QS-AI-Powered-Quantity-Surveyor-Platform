import { haystackContains } from "./synonyms.js";
import { computeDepthBoost } from "./depthBoost.js";

export type MatchingResume = {
  skills: string[];
  summary?: string | null;
  currentTitle?: string | null;
  currentCompany?: string | null;
  experience: Array<{ company?: string | null; title?: string | null; bullets?: string[] }>;
  education: Array<{ school?: string | null; degree?: string | null }>;
  certifications: string[];
  totalYears?: number | null;
};

function deriveDepthFromText(text: string | null | undefined): { years: number | null; titleBlob: string; certCount: number } {
  const t = (text ?? "").trim();
  if (t.length < 40) return { years: null, titleBlob: "", certCount: 0 };
  let years: number | null = null;
  for (const re of [/(\d{1,2})\+?\s*(?:years|yrs)[^.\n]{0,40}exp/i, /exp[a-z]*[^.\n]{0,40}?(\d{1,2})\+?\s*(?:years|yrs)/i]) {
    const match = t.match(re);
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (n >= 1 && n <= 70) { years = n; break; }
    }
  }
  if (years == null) {
    const now = new Date().getFullYear();
    const ys = [...t.matchAll(/\b(19[6-9]\d|20[0-4]\d)\b/g)]
      .map((match) => Number.parseInt(match[1], 10)).filter((year) => year >= 1960 && year <= now);
    if (ys.length >= 2) {
      const span = now - Math.min(...ys);
      if (span >= 1) years = Math.min(span, 14);
    }
  }
  const certSet = new Set<string>();
  for (const match of t.matchAll(/\b(PE|PMP|CISSP|PhD|Ph\.?D|CHP|CCE|CAPM|CFA|CPA|EIT|SE|CCNA|CCNP|NQA-1|HAZWOPER|RCDD)\b/g)) {
    certSet.add(match[1].toUpperCase().replace(/\./g, ""));
  }
  return { years, titleBlob: t, certCount: certSet.size };
}

/** Canonical recruiter resume matching implementation, shared by the upload route and live scout-priority board. */
export function computeScoutResumeFit(
  parsed: MatchingResume,
  scoutTags: string[],
  rawText?: string | null,
): { score: number; baseScore: number; boost: number; signals: string[]; matched: string[]; missing: string[]; extra: string[] } {
  const tags = (scoutTags ?? []).map((tag) => String(tag).trim()).filter(Boolean);
  if (tags.length === 0) return { score: 0, baseScore: 0, boost: 0, signals: [], matched: [], missing: [], extra: parsed.skills.slice(0, 20) };
  const haystack = [
    ...parsed.skills, parsed.summary ?? "", parsed.currentTitle ?? "", parsed.currentCompany ?? "",
    ...parsed.experience.flatMap((experience) => [experience.title ?? "", experience.company ?? "", ...(experience.bullets ?? [])]),
    ...parsed.education.flatMap((education) => [education.school ?? "", education.degree ?? ""]),
    ...parsed.certifications,
  ].filter(Boolean).join(" \n ");
  const matched: string[] = [];
  const missing: string[] = [];
  for (const tag of tags) (haystackContains(haystack, tag) ? matched : missing).push(tag);
  const matchedLower = new Set(matched.map((tag) => tag.toLowerCase()));
  const extra = parsed.skills.filter((skill) => !matchedLower.has(skill.toLowerCase())).slice(0, 12);
  const baseScore = Math.round((matched.length / tags.length) * 100);
  const structuredTitleBlob = [parsed.currentTitle ?? "", ...parsed.experience.map((experience) => experience.title ?? "")].join(" ").trim();
  const wantTextFallback = parsed.totalYears == null || !structuredTitleBlob || parsed.certifications.length === 0;
  const derived = wantTextFallback ? deriveDepthFromText(rawText) : { years: null, titleBlob: "", certCount: 0 };
  const { boost, signals } = computeDepthBoost({
    matchedCount: matched.length,
    baseScorePct: baseScore,
    years: parsed.totalYears ?? derived.years,
    experienceCount: parsed.experience.length,
    titleBlob: structuredTitleBlob || derived.titleBlob,
    certCount: parsed.certifications.length || derived.certCount,
  });
  return { score: Math.min(100, baseScore + boost), baseScore, boost, signals, matched, missing, extra };
}