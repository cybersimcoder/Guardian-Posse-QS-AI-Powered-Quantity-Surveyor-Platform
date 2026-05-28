// ─── Apollo structured query builder ───────────────────────────────────────
//
// Translates a scout sequence brief into Apollo's structured `mixed_people/
// api_search` payload. The current production search-apollo route uses only
// `q_keywords`, which is Apollo's weakest mode (AND-narrowing keyword soup
// over the whole profile, often returning 0 hits for niche DOE roles).
//
// This builder instead emits:
//   • person_titles        — title-variant expansion of roleTitle
//   • person_seniorities   — derived from role/brief language
//   • person_locations     — derived from DOE-site mentions in the brief
//   • q_keywords           — kept short (1–2 top technical tags) as a final
//                            relevance gate, not the primary filter
//
// All derivations are deterministic and inspectable — no LLM call — so the
// smoke test is fast, free, and reproducible. The output includes a `debug`
// block so the operator can see exactly which knobs fired and why.

export type ApolloStructuredQuery = {
  person_titles?: string[];
  person_seniorities?: string[];
  person_locations?: string[];
  q_organization_keyword_tags?: string[];
  contact_email_status?: string[];
  q_keywords?: string;
  page: number;
  per_page: number;
};

export type ApolloQueryDebug = {
  roleTitle: string;
  vertical: string | null;
  titleVariants: string[];
  seniorities: { matched: string[]; reason: string };
  locations: { sites: string[]; states: string[] };
  orgKeywords: string[];
  keywordTokens: string[];
  notes: string[];
};

export type ApolloQueryResult = {
  query: ApolloStructuredQuery;
  debug: ApolloQueryDebug;
};

// ── Title-variant expansion ────────────────────────────────────────────────
// Apollo's person_titles filter is fuzzy-OR (any variant matches), so giving
// it 3–5 well-chosen aliases is FAR better than one canonical title. Map is
// keyed by a normalized canonical phrase; values are the variant set to send.
// Curated for the nuclear vertical (the starter-nuclear-scouts seed) — easy
// to extend per-vertical as we add scouts.
const TITLE_VARIANT_MAP: Array<{ match: RegExp; variants: string[] }> = [
  {
    match: /radiation\s+control\s+technician|\brct\b/i,
    variants: [
      "Radiation Control Technician",
      "RCT",
      "Health Physics Technician",
      "Rad Tech",
      "Senior RCT",
      "Lead RCT",
    ],
  },
  {
    match: /health\s+physics/i,
    variants: ["Health Physicist", "Senior Health Physicist", "Health Physics Engineer", "HP Engineer"],
  },
  {
    match: /tru\s+waste|transuranic/i,
    variants: ["TRU Waste Certification Specialist", "Waste Certification Specialist", "Waste Operations Engineer"],
  },
  {
    match: /decommissioning|d&d\b|deactivation/i,
    variants: ["Decommissioning Engineer", "D&D Engineer", "Decommissioning Project Manager", "Deactivation Engineer"],
  },
  {
    match: /safety\s+basis|dsa|tsr|usq/i,
    variants: ["Safety Basis Engineer", "Nuclear Safety Engineer", "DSA Engineer", "Authorization Basis Engineer"],
  },
  {
    match: /project\s+controls/i,
    variants: ["Project Controls Engineer", "Project Controls Analyst", "Cost & Schedule Engineer", "Planner Scheduler"],
  },
  {
    match: /quality\s+(assurance|engineer)|nqa-1/i,
    variants: ["Quality Engineer", "Quality Assurance Engineer", "NQA-1 Engineer", "QA Specialist"],
  },
];

function expandTitleVariants(roleTitle: string): string[] {
  const cleaned = roleTitle.replace(/\(.*?\)/g, "").trim();
  const out = new Set<string>([cleaned].filter(Boolean));
  for (const entry of TITLE_VARIANT_MAP) {
    if (entry.match.test(roleTitle)) {
      for (const v of entry.variants) out.add(v);
    }
  }
  return Array.from(out).slice(0, 8);
}

// ── Seniority detection ────────────────────────────────────────────────────
// Apollo's `person_seniorities` enum values: owner, founder, c_suite,
// partner, vp, head, director, manager, senior, entry, intern.
type SeniorityHit = { value: string; pattern: RegExp; label: string };

const SENIORITY_RULES: SeniorityHit[] = [
  { value: "c_suite", pattern: /\b(ceo|cto|cfo|coo|chief)\b/i, label: "C-suite language" },
  { value: "vp",      pattern: /\b(vp|vice\s+president)\b/i,    label: "VP language" },
  { value: "director",pattern: /\b(director|head\s+of)\b/i,     label: "Director/Head-of language" },
  { value: "manager", pattern: /\b(manager|mgr|supervisor)\b/i, label: "Manager language" },
  { value: "senior",  pattern: /\b(senior|sr\.?|lead|principal|staff)\b/i, label: "Senior/Lead language" },
  { value: "entry",   pattern: /\b(junior|jr\.?|entry[-\s]?level|associate)\b/i, label: "Entry-level language" },
];

function detectSeniorities(roleTitle: string, brief: string): { matched: string[]; reason: string } {
  const hay = `${roleTitle} ${brief}`;
  const hits = SENIORITY_RULES.filter((r) => r.pattern.test(hay));
  if (hits.length === 0) return { matched: [], reason: "no seniority signal detected" };
  // Avoid sending both "senior" and "entry" — if multiple match, prefer the
  // most specific (first hit in the rules list above is highest precedence).
  return { matched: [hits[0].value], reason: hits[0].label };
}

// ── DOE-site → state mapping ───────────────────────────────────────────────
// Apollo's `person_locations` is OR-ish when given BARE STATE NAMES but
// AND-ish (or empirically returns 0) when given multiple full "City, State"
// strings. Verified empirically against the Lead-RCT scout 2026-05-28:
//   • ["Richland, Washington"]                            → 27 hits  (works)
//   • ["Richland, Washington", "Aiken, South Carolina"…]  → 0  hits  (broken)
//   • ["Washington","Tennessee","South Carolina",…]       → 4,916 hits (works)
// So we emit one state per site and dedupe. The `sites` array stays in the
// debug payload so the operator can see which site mentions fired.
const DOE_SITE_STATES: Array<{ site: string; pattern: RegExp; state: string }> = [
  { site: "Hanford",     pattern: /\bhanford\b/i,                state: "Washington" },
  { site: "SRS",         pattern: /\b(srs|savannah\s+river)\b/i, state: "South Carolina" },
  { site: "INL",         pattern: /\b(inl|idaho\s+national)\b/i, state: "Idaho" },
  { site: "Y-12",        pattern: /\by-?12\b/i,                  state: "Tennessee" },
  { site: "ORNL",        pattern: /\b(ornl|oak\s+ridge)\b/i,     state: "Tennessee" },
  { site: "Pantex",      pattern: /\bpantex\b/i,                 state: "Texas" },
  { site: "Portsmouth",  pattern: /\bportsmouth\b/i,             state: "Ohio" },
  { site: "Paducah",     pattern: /\bpaducah\b/i,                state: "Kentucky" },
  { site: "WIPP",        pattern: /\bwipp\b/i,                   state: "New Mexico" },
  { site: "LANL",        pattern: /\b(lanl|los\s+alamos)\b/i,    state: "New Mexico" },
  { site: "LLNL",        pattern: /\b(llnl|livermore)\b/i,       state: "California" },
  { site: "SLAC",        pattern: /\bslac\b/i,                   state: "California" },
];

function detectLocations(brief: string, requirements: string | null): { sites: string[]; states: string[] } {
  const hay = `${brief} ${requirements ?? ""}`;
  const sites: string[] = [];
  const states = new Set<string>();
  for (const entry of DOE_SITE_STATES) {
    if (entry.pattern.test(hay)) {
      sites.push(entry.site);
      states.add(entry.state);
    }
  }
  return { sites, states: Array.from(states) };
}

// ── Vertical → org-keyword mapping ─────────────────────────────────────────
// Apollo's `q_organization_keyword_tags` matches against the candidate's
// employer description. Adding "nuclear" for the nuclear vertical gives a
// 134× narrowing of broad RCT searches (50,539 → 375) WITHOUT discarding
// the right candidates. Verified empirically 2026-05-28.
const VERTICAL_ORG_KEYWORDS: Record<string, string[]> = {
  nuclear: ["nuclear"],
  medical: ["hospital", "medical center", "health system"],
  legal:   ["law firm"],
};

function detectOrgKeywords(vertical: string | null | undefined): string[] {
  if (!vertical) return [];
  return VERTICAL_ORG_KEYWORDS[vertical.toLowerCase()] ?? [];
}

// ── q_keywords (kept tiny) ─────────────────────────────────────────────────
// With person_titles + seniority doing the precision work, q_keywords becomes
// just a final relevance nudge: 1–2 short technical tokens. Same stop-word
// list as buildApolloKeywordLadder so we don't regress on "sourcing" et al.
const KEYWORD_STOP = new Set([
  "sourcing", "owns", "drives", "leads", "performs", "implements", "manages",
  "integrates", "develops", "designs", "modifies", "supports", "authoring",
  "estimating", "generates", "participation", "oversight", "responsible",
  "building", "mentors", "translates", "documents", "executes",
  "site", "program", "programs", "facility", "facilities", "operations",
  "environments", "projects", "evolutions", "activities",
  "yrs", "plus", "later", "earlier", "across",
]);

function pickKeywordTokens(tags: string[]): string[] {
  const clean = tags.filter((t) => t && !KEYWORD_STOP.has(t.toLowerCase()));
  return clean.slice(0, 2);
}

// ── Public entry point ─────────────────────────────────────────────────────
//
// Design rules derived from the 2026-05-28 smoke test:
//   1. `person_titles` is the primary precision lever (Apollo OR's them).
//   2. `person_seniorities` (one value) narrows beautifully without dropping
//      the right people.
//   3. `q_organization_keyword_tags` (e.g. "nuclear") is the cleanest
//      vertical filter — empirically 134× narrowing on the RCT scout with
//      0 false-negatives.
//   4. `person_locations` MUST be bare states, never "City, State", or it
//      silently zeroes the result set.
//   5. `q_keywords` MUST NOT be stacked on top of person_titles — it
//      narrows AND-style against the whole profile and routinely zeros
//      otherwise-valid title searches. Reserve it for the no-title fallback.
export function briefToApolloQuery(input: {
  roleTitle: string;
  brief: string;
  requirements: string | null;
  tags: string[];
  vertical?: string | null;
  perPage?: number;
}): ApolloQueryResult {
  const perPage = Math.min(Math.max(input.perPage ?? 10, 1), 25);

  const titleVariants = expandTitleVariants(input.roleTitle);
  const seniorities   = detectSeniorities(input.roleTitle, input.brief);
  const locations     = detectLocations(input.brief, input.requirements);
  const orgKeywords   = detectOrgKeywords(input.vertical);
  const keywordTokens = pickKeywordTokens(input.tags);
  const notes: string[] = [];

  const query: ApolloStructuredQuery = {
    page: 1,
    per_page: perPage,
  };
  if (titleVariants.length > 0)       query.person_titles                = titleVariants;
  if (seniorities.matched.length > 0) query.person_seniorities           = seniorities.matched;
  if (locations.states.length > 0)    query.person_locations             = locations.states;
  if (orgKeywords.length > 0)         query.q_organization_keyword_tags  = orgKeywords;

  // q_keywords is reserved for the no-title fallback path (rule 5 above).
  // When we have person_titles we deliberately omit it; stacking the two
  // narrowed the Lead-RCT scout from 204 hits → 0 in smoke testing.
  if (titleVariants.length === 0 && keywordTokens.length > 0) {
    query.q_keywords = keywordTokens.join(" ");
    notes.push("Using q_keywords fallback because no title variants matched the role.");
  } else if (titleVariants.length > 0 && keywordTokens.length > 0) {
    notes.push("Suppressed q_keywords to avoid AND-narrowing against person_titles.");
  }

  if (locations.sites.length > 0 && locations.states.length < locations.sites.length) {
    notes.push(`Deduped ${locations.sites.length} DOE sites to ${locations.states.length} states (Apollo OR's bare states cleanly).`);
  }

  return {
    query,
    debug: {
      roleTitle: input.roleTitle,
      vertical:  input.vertical ?? null,
      titleVariants,
      seniorities,
      locations,
      orgKeywords,
      keywordTokens,
      notes,
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
//  Signal-weighted scoring boost.
//
//  scoreCandidate() in scoutScoring.ts does flat tag-overlap with learned
//  per-tag weights. That's good for the tag vocabulary the scout has been
//  trained on, but it can't distinguish "Senior Radiation Control Technician
//  at Sandia National Laboratories" from a generic profile that happens to
//  share the same nuclear keywords. Once the structured Apollo query gave us
//  back the same three signals it filtered on (title, organization,
//  seniority), it would be wasteful not to use them at ranking time too.
//
//  This is a *boost*, not a replacement — it adds on top of scoreCandidate()
//  so the learned weights still drive most of the ranking. The boost is
//  capped at +4.5 (max one hit per signal type) and gracefully returns 0
//  for SerpAPI-sourced candidates that lack these fields.
//
//  Weights (additive):
//    • title variant hit          +2.0   (curated alias list — high precision)
//    • vertical org-keyword hit   +1.5   (e.g. "nuclear" in company name)
//    • detected seniority match   +1.0   (Senior/Lead language alignment)
// ─────────────────────────────────────────────────────────────────────────────

const SIGNAL_BOOST_TITLE_HIT     = 2.0;
const SIGNAL_BOOST_ORG_HIT       = 1.5;
const SIGNAL_BOOST_SENIORITY_HIT = 1.0;

export function scoreApolloSignals(
  candidate: {
    title?: string | null;
    organization?: { name?: string | null } | null;
    seniority?: string | null;
  },
  query: ApolloStructuredQuery,
): { boost: number; matches: string[] } {
  const matches: string[] = [];
  let boost = 0;

  if (query.person_titles?.length && candidate.title) {
    const cTitle = candidate.title.toLowerCase();
    for (const variant of query.person_titles) {
      const v = variant.toLowerCase();
      // Substring match either direction — Apollo's title filter is fuzzy
      // and the variant list is curated, so a one-sided contains is the
      // honest semantic. Stops at first hit (can't double-count one title).
      if (cTitle.includes(v) || v.includes(cTitle)) {
        boost += SIGNAL_BOOST_TITLE_HIT;
        matches.push(`title:${variant}`);
        break;
      }
    }
  }

  const orgName = candidate.organization?.name;
  if (query.q_organization_keyword_tags?.length && orgName) {
    const cOrg = orgName.toLowerCase();
    for (const kw of query.q_organization_keyword_tags) {
      if (cOrg.includes(kw.toLowerCase())) {
        boost += SIGNAL_BOOST_ORG_HIT;
        matches.push(`org:${kw}`);
        break;
      }
    }
  }

  if (query.person_seniorities?.length && candidate.seniority) {
    if (query.person_seniorities.includes(candidate.seniority)) {
      boost += SIGNAL_BOOST_SENIORITY_HIT;
      matches.push(`seniority:${candidate.seniority}`);
    }
  }

  return { boost: Math.round(boost * 100) / 100, matches };
}
