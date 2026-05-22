// ─────────────────────────────────────────────────────────────────────────────
//  recruiterWebSignal.ts — task-shaped wrappers over lib/webSearch.ts.
//
//  Three fetchers, one per place we plumb web signal into the recruiter
//  pipeline:
//
//    fetchCandidateWebSignal(candidate)
//      SerpAPI organic hits for `"<name>" "<company>"` — used by the scout
//      drafter so each outreach can cite ONE real, public mention of the
//      person. Returns top 3-5 snippets + their URLs.
//
//    fetchReplyFactCheck({inbound, candidate, sequence})
//      Gemini grounded synthesis that reads the candidate's inbound reply
//      and asks "what factual claims here are publicly verifiable?". Used
//      by reply triage so the recruiter sees corroboration before deciding
//      next action.
//
//    fetchJdMarketSignal(seed)
//      Gemini grounded synthesis that reads the current market for the
//      seeded role (canonical titles, in-demand certs, sites hiring now).
//      Used by the JD writer so generated briefs mirror today's market
//      language rather than 2019's.
//
//  All three are FAIL-SOFT — on any upstream error they log a structured
//  audit line and return null. Callers must treat the result as optional
//  enrichment and never as required input. This keeps the recruiter
//  pipeline tolerant of SerpAPI quota exhaustion / Gemini outages.
//
//  We do NOT cache here. The natural caching boundary is the caller (a
//  scout draft run, a single mail-scheduler tick, a single dialog open),
//  not this transport.
// ─────────────────────────────────────────────────────────────────────────────

import { serp, synthesize } from "../lib/webSearch.js";

export interface CandidateWebSignalSnippet {
  title: string;
  snippet: string;
  url: string;
  source: string | null;
}

export interface CandidateWebSignal {
  query: string;
  snippets: CandidateWebSignalSnippet[];
  sources: Array<{ title: string; url: string }>;
  fetchedAtMs: number;
}

export interface ReplyFactCheck {
  summary: string;
  sources: Array<{ title: string; url: string }>;
  fetchedAtMs: number;
}

export interface JdMarketSignal {
  topic: string;
  summary: string;
  sources: Array<{ title: string; url: string }>;
  fetchedAtMs: number;
}

function logFail(action: string, query: string, error: string, detail?: string): void {
  console.warn(JSON.stringify({
    ts: new Date().toISOString(),
    type: "AUDIT",
    action,
    status: "fail",
    query: query.slice(0, 200),
    error,
    detail: detail ? detail.slice(0, 300) : undefined,
  }));
}

// ── Candidate-side: SerpAPI organic hits ────────────────────────────────────

/**
 * Fetch 3-5 fresh public search hits about a single candidate. Quotes the
 * full name and company so we don't pull random homonyms. Returns null on
 * any failure or when there are no usable hits — the drafter must work
 * without web signal, this is enrichment only.
 */
export async function fetchCandidateWebSignal(candidate: {
  fullName: string;
  companyName: string | null;
  title?: string | null;
}): Promise<CandidateWebSignal | null> {
  const name = (candidate.fullName ?? "").trim();
  if (!name) return null;

  const company = (candidate.companyName ?? "").trim();
  const title = (candidate.title ?? "").trim();
  const queryParts = [`"${name}"`];
  if (company) queryParts.push(`"${company}"`);
  // Title goes unquoted: it's noisy ("Senior Engineer" matches too much
  // when quoted). The name + company quotes give us precision; the title
  // just nudges ranking.
  if (title) queryParts.push(title);
  const query = queryParts.join(" ").slice(0, 200);

  const r = await serp(query, { num: 6 });
  if (!r.ok) {
    logFail("web_signal.candidate", query, r.error, r.detail);
    return null;
  }
  const snippets: CandidateWebSignalSnippet[] = r.data.organic
    .slice(0, 5)
    .map((o) => ({
      title: o.title,
      snippet: o.snippet ?? "",
      url: o.link,
      source: o.source,
    }))
    .filter((s) => s.title && (s.snippet || s.url));
  if (snippets.length === 0) return null;

  return {
    query,
    snippets,
    sources: snippets.map((s) => ({ title: s.title, url: s.url })),
    fetchedAtMs: Date.now(),
  };
}

// ── Reply-side: Gemini grounded fact-check ──────────────────────────────────

/**
 * Read an inbound candidate reply, ask Gemini (with googleSearch) which
 * factual claims in the reply are publicly corroborated, contradicted, or
 * unverifiable. We pass the inbound to Gemini as content (not as a search
 * query), so the candidate's prose never leaks into Google as a literal
 * query string.
 */
export async function fetchReplyFactCheck(args: {
  inboundBodyMd: string;
  candidate: { fullName: string; companyName: string | null };
  sequence: { roleTitle: string };
}): Promise<ReplyFactCheck | null> {
  const inb = (args.inboundBodyMd ?? "").trim();
  // <40 chars = "thanks, not interested" — nothing to check. Skip the call
  // rather than spend a Gemini quota slot on no-op input.
  if (inb.length < 40) return null;

  const candName = args.candidate.fullName.trim();
  const candCo = (args.candidate.companyName ?? "").trim();
  const role = args.sequence.roleTitle.trim();

  const prompt = `A candidate named ${candName}${candCo ? ` (currently listed at ${candCo})` : ""} replied to recruiter outreach about a ${role} role. Their reply is shown between the triple quotes below.

Identify any FACTUAL CLAIMS the candidate makes about themselves — current employer, recent move, named project or program, certification, clearance, location. For each claim, use web search to check whether it is publicly corroborated, contradicted by other sources, or unverifiable from public information. Name the specific source you used when you cite a finding. If the reply contains no checkable claims, say so in one sentence and stop.

"""
${inb.slice(0, 3000)}
"""

Return 2-5 short sentences. No preamble. No markdown headings. No bullets.`;

  const r = await synthesize(prompt, { maxOutputTokens: 700, temperature: 0.2 });
  if (!r.ok) {
    logFail("web_signal.reply_fact_check", candName, r.error, r.detail);
    return null;
  }
  const summary = r.data.text.trim();
  if (!summary) return null;
  return { summary, sources: r.data.sources, fetchedAtMs: Date.now() };
}

// ── JD-side: Gemini grounded market read ────────────────────────────────────

/**
 * Pull a tight read of the current market for the seeded role: canonical
 * titles being posted, certifications in demand, sites with active hiring.
 * Used by llmJdWriter so generated briefs reflect today's market, not
 * whatever the JD corpus from 18 months ago captured.
 */
export async function fetchJdMarketSignal(seed: {
  seedRoleTitle?: string;
  seedNotes?: string;
}): Promise<JdMarketSignal | null> {
  const title = (seed.seedRoleTitle ?? "").trim();
  const notes = (seed.seedNotes ?? "").trim();
  // Same gate as the JD writer itself: need a role title OR ≥30 chars of
  // notes. Anything thinner gives Gemini nothing to ground on.
  if (!title && notes.length < 30) return null;

  const topic = (title || notes.slice(0, 120)).trim();

  const prompt = `You are briefing a recruiter on the CURRENT public market for the following role in nuclear decommissioning / DOE-EM environments: ${topic}.

Using web search, give a tight read on: (1) the canonical job titles being posted right now for this scope, (2) the certifications, codes, or clearances most commonly required in current postings, (3) the sites or programs visibly hiring at scale right now (Hanford, SRS, INL, WIPP, Sellafield, Dounreay, etc. — name only the ones that actually appear in current results). Cite specifics from the search results. Do not invent sites, contracts, or certifications that are not in the results.

Return 4-7 sentences. No preamble. No headings. No bullets.`;

  const r = await synthesize(prompt, { maxOutputTokens: 900, temperature: 0.25 });
  if (!r.ok) {
    logFail("web_signal.jd_market", topic, r.error, r.detail);
    return null;
  }
  const summary = r.data.text.trim();
  if (!summary) return null;
  return { topic, summary, sources: r.data.sources, fetchedAtMs: Date.now() };
}
