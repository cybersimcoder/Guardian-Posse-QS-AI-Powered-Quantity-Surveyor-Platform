// ─────────────────────────────────────────────────────────────────────────────
//  Talent Scout — Intelligence Layer (basic ranking model)
//
//  This module is intentionally small and pure. No DB calls, no I/O — every
//  function is deterministic. That keeps it cheap to test, easy to reason
//  about, and honest to describe in the UI: there is no "AI" inside, this
//  is straightforward keyword-weighted scoring whose weights are nudged by
//  human accept/reject feedback. No reinforcement learning, no LLMs.
// ─────────────────────────────────────────────────────────────────────────────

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
  // Job-description boilerplate — these flood the top of LANL/DOE/SOW-style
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
}): string[] {
  const parts = [
    profile.title ?? "",
    profile.headline ?? "",
    profile.summary ?? "",
    profile.companyName ?? "",
    (profile.skills ?? []).join(" "),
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
