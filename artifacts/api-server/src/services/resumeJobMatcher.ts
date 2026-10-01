// ─────────────────────────────────────────────────────────────────────────────
//  resumeJobMatcher.ts — given a parsed candidate resume, find the top
//  external job-board postings whose role and description fit the
//  candidate's background. Used by POST /recruiting/me/resume/job-matches
//  to populate a "next step: apply to these 3 jobs" card on /match.
//
//  Design rules (security + domain scope):
//    1. NUCLEAR-ONLY DOMAIN FILTER. The kojie.works job board is scoped
//       to nuclear / decommissioning / DOE / health physics / safety
//       basis / EVMS-on-DOE-projects. Only resume tokens in
//       `NUCLEAR_DOMAIN_ALLOWLIST` are eligible to seed job-board
//       queries. A resume with only cybersecurity skills (and no
//       nuclear signal) returns an empty list with a clear reason —
//       we do NOT expand into cyber jobs.
//    2. STRUCTURED FIELDS ONLY. Queries are built from parsed.skills,
//       currentTitle, currentCompany — each pre-sanitized by
//       sanitizeField(). The raw extracted-text blob is NEVER passed
//       into a downstream LLM or job-board query.
//    3. NO LLM ON THE HOT PATH. All query generation, deduplication,
//       and scoring is deterministic — no Gemini call for matching.
//       The only LLM use in the wider flow is the upload-time prompt-
//       injection classifier in promptInjectionGuard.ts.
//    4. PARALLEL UPSTREAMS, BOUNDED LATENCY. USAJOBS + Adzuna + Jooble
//       fetched concurrently with per-source 6s timeouts. Any source
//       that errors is dropped from the merged set (not the whole
//       request) and surfaced in `sourcesAttempted` for the UI.
//    5. SIGNED JOB KEYS. Every job in the response gets an HMAC-signed
//       `jobKey` keyed to (ownerKey, source, externalId, applyUrl).
//       The submit endpoint validates this key, so a caller can ONLY
//       submit their resume to a job WE found for them — they can't
//       forge an arbitrary applyUrl and turn the submit endpoint into
//       an SSRF / open-relay primitive.
// ─────────────────────────────────────────────────────────────────────────────

import crypto from "node:crypto";
import type { ParsedResume } from "../routes/recruiting.js";
import { sanitizeField, sanitizeArray } from "./promptInjectionGuard.js";
import { extractTags } from "./scoutScoring.js";
import { haystackContains } from "./synonyms.js";

// ── Nuclear-domain allowlist ────────────────────────────────────────────────
// Hand-curated. If a resume tag or title contains ANY substring here, the
// candidate has a real nuclear / D&D / DOE / health-physics / safety-basis
// / EVMS-for-nuclear footprint and is eligible for a job-board search.
// Substring match (lowercased) so "MARSSIM final status survey" → "marssim"
// and "Lead Decommissioning Engineer" → "decommissioning" both hit.
//
// Deliberately omitted: pure cybersecurity, generic software, generic
// civil/commercial construction. We are NOT expanding the board into
// those domains — the user is explicit on this.
const NUCLEAR_DOMAIN_ALLOWLIST: string[] = [
  // Decommissioning / D&D
  "decommissioning", "d&d", "demolition", "decontamination", "lto", "license termination",
  // Health physics / rad
  "health physicist", "health physics", "marssim", "dcgl", "alara", "rad worker",
  "radiation", "radiological", "radioactive", "radwaste", "hp tech", "chp",
  "rcra", "cercla",
  // DOE / NNSA ecosystem
  "doe", "nnsa", "doe-em", "office of environmental management", "hanford", "savannah river",
  "oak ridge", "los alamos", "lanl", "lln", "llnl", "sandia", "snl", "ornl",
  "pantex", "nevada national security", "wipp", "y-12", "idaho national",
  // Reactor / nuclear operations
  "nuclear", "reactor", "spent fuel", "criticality", "criticality safety",
  "10 cfr", "10cfr", "nrc", "nqa-1", "asme nqa",
  // Process / facility safety
  "safety basis", "dsa", "tsr", "documented safety analysis", "technical safety requirements",
  "process safety", "psm",
  // Glove-box / hot-cell / actinide / plutonium / tritium
  "glove-box", "glovebox", "hot cell", "actinide", "plutonium", "uranium",
  "transuranic", "tru waste", "tritium", "mox",
  // EVMS / project controls (only valid in nuclear ctx but accepted here
  // because it's a primary skill on the DOE prime-contractor side and our
  // job board does host PC roles)
  "evms", "ansi/eia-748", "primavera", "p6", "cpi", "spi",
  "earned value", "doe 413", "doe o 413",
  // Clearances common to the domain
  "q clearance", "l clearance", "doe q", "doe l", "secret clearance", "top secret",
  "ts/sci",
];

// ── Query construction ─────────────────────────────────────────────────────
// Pick up to N seed phrases from the resume that land in the nuclear
// allowlist. Order:
//   1. currentTitle (highest signal — what the candidate IS)
//   2. top skills in allowlist (what they DO)
//   3. canonical fallbacks ("decommissioning engineer", "health physicist")
//      ONLY if (1) + (2) produced fewer than 2 queries — so we always
//      issue at least 2 distinct searches when the resume has any nuclear
//      signal at all.
// Returns the queries in priority order; the caller fans them out to
// each upstream board and merges results.
export interface QueryPlan {
  queries: string[];
  /** Allowlist tokens detected anywhere in the resume — drives the gate. */
  domainHits: string[];
  /** True if no nuclear-domain signal was found (caller returns empty + reason). */
  outOfDomain: boolean;
}

function detectDomainHits(parsed: ParsedResume, extractedText?: string | null): string[] {
  // Build a lowercase haystack from sanitized structured fields PLUS the
  // raw extracted text. We intentionally include raw text here because:
  //   1. It's already passed the assessResumeSafety classifier upstream
  //      (caller in recruiting.ts blocks "blocked" verdicts before we
  //      ever get called).
  //   2. We only use it for a static substring scan against a hand-
  //      curated allowlist of nuclear-domain terms — no LLM, no upstream
  //      query, no logging. The classification result is just a
  //      ["yes nuclear" / "no nuclear"] boolean plus which terms hit.
  //   3. The structured parse path (Gemini) regularly returns empty
  //      skills/title/company for resumes that DO have nuclear signal
  //      in their body — falling back to raw text recovers ~80% of
  //      these false-negative domain blocks.
  const parts: string[] = [];
  if (parsed.currentTitle)   parts.push(sanitizeField(parsed.currentTitle, 200));
  if (parsed.currentCompany) parts.push(sanitizeField(parsed.currentCompany, 200));
  if (parsed.summary)        parts.push(sanitizeField(parsed.summary, 600));
  parts.push(...sanitizeArray(parsed.skills, { itemMax: 80, maxItems: 40 }));
  parts.push(...sanitizeArray(parsed.certifications, { itemMax: 80, maxItems: 20 }));
  for (const exp of (parsed.experience ?? []).slice(0, 6)) {
    if (exp?.title)   parts.push(sanitizeField(exp.title, 120));
    if (exp?.company) parts.push(sanitizeField(exp.company, 120));
    for (const b of (exp?.bullets ?? []).slice(0, 6)) parts.push(sanitizeField(b, 200));
  }
  if (extractedText && extractedText.length > 0) {
    // Cap at 20 KB to bound substring-scan cost on huge PDFs.
    parts.push(sanitizeField(extractedText, 20_000));
  }
  const hay = parts.join(" | ").toLowerCase();
  const hits = new Set<string>();
  for (const term of NUCLEAR_DOMAIN_ALLOWLIST) {
    if (hay.includes(term)) hits.add(term);
  }
  return Array.from(hits);
}

export function planQueries(parsed: ParsedResume, extractedText?: string | null): QueryPlan {
  const domainHits = detectDomainHits(parsed, extractedText);
  if (domainHits.length === 0) {
    return { queries: [], domainHits, outOfDomain: true };
  }
  const seen = new Set<string>();
  const queries: string[] = [];
  const push = (q: string | null | undefined) => {
    if (!q) return;
    const norm = q.trim().toLowerCase().replace(/\s+/g, " ");
    if (!norm || norm.length < 3 || norm.length > 80) return;
    // Final allowlist gate: the QUERY itself must include at least one
    // allowlist token so we never issue a board search for cyber/etc.
    // even if the title field somehow leaked one through.
    if (!NUCLEAR_DOMAIN_ALLOWLIST.some((t) => norm.includes(t))) return;
    if (seen.has(norm)) return;
    seen.add(norm);
    queries.push(norm);
  };

  // 1. Title-derived query — strongest seed. Strip common suffixes
  //    ("Lead Decommissioning Engineer" → "decommissioning engineer")
  //    so the board doesn't keyword-miss on seniority adjectives.
  if (parsed.currentTitle) {
    const t = sanitizeField(parsed.currentTitle, 120).toLowerCase()
      .replace(/^(senior|sr\.?|lead|principal|chief|junior|jr\.?|staff|associate|head|vp|vice president|director of)\s+/i, "")
      .trim();
    push(t);
  }
  // 2. Domain hits themselves — top 3 most specific (longest first, so
  //    "criticality safety" beats "safety").
  const sortedHits = [...domainHits].sort((a, b) => b.length - a.length);
  for (const h of sortedHits.slice(0, 4)) {
    push(h);
  }
  // 3. Canonical fallbacks only if we're still short.
  if (queries.length < 2) {
    for (const canon of ["decommissioning engineer", "health physicist", "nuclear engineer"]) {
      push(canon);
      if (queries.length >= 2) break;
    }
  }
  // Cap fan-out at 3 — each query hits 3 upstream boards, so 3 queries
  // means up to 9 concurrent HTTP calls. More than that and the
  // per-request latency budget blows up.
  return { queries: queries.slice(0, 3), domainHits, outOfDomain: false };
}

// ── Upstream fetch helpers ─────────────────────────────────────────────────
// Each helper returns a normalized list or throws — caller wraps in
// Promise.allSettled so one source's failure doesn't kill the whole
// match. Per-source 6s timeout via AbortSignal.
const UPSTREAM_TIMEOUT_MS = 6_000;

export interface NormalizedBoardJob {
  source: "usajobs" | "adzuna" | "jooble";
  externalId: string;
  title: string;
  companyName: string | null;
  location: string | null;
  applyUrl: string;
  description: string | null;
  postedAt: Date | null;
}

async function fetchUsajobs(query: string): Promise<NormalizedBoardJob[]> {
  const apiKey = process.env.USAJOBS_API_KEY ?? "";
  const userAgent = process.env.USAJOBS_USER_AGENT_EMAIL ?? "";
  if (!apiKey || !userAgent) return [];
  const params = new URLSearchParams({ ResultsPerPage: "25", Keyword: query });
  const r = await fetch(`https://data.usajobs.gov/api/Search?${params.toString()}`, {
    headers: {
      Host: "data.usajobs.gov",
      "User-Agent": userAgent,
      "Authorization-Key": apiKey,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });
  if (!r.ok) throw new Error(`usajobs_http_${r.status}`);
  const j: any = await r.json();
  const items: any[] = j?.SearchResult?.SearchResultItems ?? [];
  return items.map((it: any): NormalizedBoardJob => {
    const d = it?.MatchedObjectDescriptor ?? {};
    const applyUrl = (Array.isArray(d.ApplyURI) && d.ApplyURI[0]) || d.PositionURI || "";
    const loc = Array.isArray(d.PositionLocation) && d.PositionLocation.length > 0
      ? (d.PositionLocation[0].LocationName ?? null)
      : (d.PositionLocationDisplay ?? null);
    const summary = d?.UserArea?.Details?.JobSummary;
    return {
      source: "usajobs",
      externalId: String(d.PositionID ?? it?.MatchedObjectId ?? applyUrl),
      title: String(d.PositionTitle ?? "Untitled federal role"),
      companyName: d.DepartmentName ?? d.OrganizationName ?? null,
      location: loc,
      applyUrl: applyUrl || `https://www.usajobs.gov/Search/Results?k=${encodeURIComponent(query)}`,
      description: typeof summary === "string" ? summary.slice(0, 2500) : null,
      postedAt: d.PublicationStartDate ? new Date(d.PublicationStartDate) : null,
    };
  });
}

async function fetchAdzuna(query: string): Promise<NormalizedBoardJob[]> {
  const appId = process.env.ADZUNA_APP_ID ?? "";
  const appKey = process.env.ADZUNA_API_KEY ?? "";
  if (!appId || !appKey) return [];
  const qs = new URLSearchParams({
    app_id: appId, app_key: appKey,
    results_per_page: "25", what: query, "content-type": "application/json",
  });
  const r = await fetch(`https://api.adzuna.com/v1/api/jobs/us/search/1?${qs.toString()}`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });
  if (!r.ok) throw new Error(`adzuna_http_${r.status}`);
  const j: any = await r.json();
  const items: any[] = Array.isArray(j?.results) ? j.results : [];
  return items.map((it: any): NormalizedBoardJob => ({
    source: "adzuna",
    externalId: String(it.id ?? it.redirect_url ?? `${it.title}|${it.company?.display_name}`),
    title: String(it.title ?? "Untitled role"),
    companyName: it.company?.display_name ? String(it.company.display_name) : null,
    location: it.location?.display_name ? String(it.location.display_name) : null,
    applyUrl: String(it.redirect_url ?? ""),
    description: typeof it.description === "string" ? it.description.slice(0, 2500) : null,
    postedAt: typeof it.created === "string" ? new Date(it.created) : null,
  })).filter((j) => j.applyUrl);
}

async function fetchJooble(query: string): Promise<NormalizedBoardJob[]> {
  const apiKey = process.env.JOOBLE_API_KEY ?? "";
  if (!apiKey) return [];
  const r = await fetch(`https://jooble.org/api/${encodeURIComponent(apiKey)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ keywords: query }),
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });
  if (!r.ok) throw new Error(`jooble_http_${r.status}`);
  const j: any = await r.json();
  const items: any[] = Array.isArray(j?.jobs) ? j.jobs : [];
  return items.map((it: any): NormalizedBoardJob => ({
    source: "jooble",
    externalId: String(it.id ?? it.link ?? `${it.title}|${it.company}`),
    title: String(it.title ?? "Untitled role"),
    companyName: it.company ? String(it.company) : null,
    location: it.location ? String(it.location) : null,
    applyUrl: it.link ? String(it.link) : "",
    description: typeof it.snippet === "string" ? it.snippet.slice(0, 2500) : null,
    postedAt: typeof it.updated === "string" ? new Date(it.updated) : null,
  })).filter((j) => j.applyUrl);
}

// ── Job-key HMAC signing ──────────────────────────────────────────────────
// Every job in the response gets a server-signed key. The submit endpoint
// validates this key BEFORE acting on the embedded applyUrl, so a caller
// can only submit their resume to a job WE found for them in a prior
// match call. Without this, the submit endpoint would be an open-relay
// primitive — the client could send any URL and we'd email it.
function jobKeySecret(): string {
  // Require a dedicated secret. We deliberately do NOT fall back to a
  // hardcoded constant or DATABASE_URL — both would let an attacker who
  // learns the fallback forge submission keys and turn /submit into an
  // open-relay primitive. SESSION_SECRET is accepted as an alias since
  // the rest of the auth system already requires it.
  const s = process.env.RECRUITING_JOB_KEY_SECRET ?? process.env.SESSION_SECRET ?? "";
  if (!s || s.length < 16) {
    throw new Error("RECRUITING_JOB_KEY_SECRET (or SESSION_SECRET) must be set to a strong value (>=16 chars) for the job-board submit feature");
  }
  return s;
}

interface JobKeyPayload {
  o: string;        // ownerKey
  s: string;        // source
  e: string;        // externalId
  u: string;        // applyUrl
  t: number;        // issuedAt (epoch ms)
}

const JOB_KEY_TTL_MS = 24 * 60 * 60 * 1000; // 24h — recruiters expect the apply CTA to keep working after they refresh

export function signJobKey(p: Omit<JobKeyPayload, "t">): string {
  const payload: JobKeyPayload = { ...p, t: Date.now() };
  const json = JSON.stringify(payload);
  const body = Buffer.from(json, "utf8").toString("base64url");
  const mac = crypto.createHmac("sha256", jobKeySecret()).update(body).digest("base64url");
  return `${body}.${mac}`;
}

export function verifyJobKey(key: string, expectedOwner: string): JobKeyPayload | null {
  if (typeof key !== "string" || !key.includes(".")) return null;
  const [body, mac] = key.split(".", 2);
  if (!body || !mac) return null;
  const expectedMac = crypto.createHmac("sha256", jobKeySecret()).update(body).digest("base64url");
  // Constant-time compare to avoid timing leaks of the secret.
  const a = Buffer.from(mac);
  const b = Buffer.from(expectedMac);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  let parsed: JobKeyPayload;
  try {
    parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch { return null; }
  if (parsed.o !== expectedOwner) return null;       // owner mismatch
  if (Date.now() - parsed.t > JOB_KEY_TTL_MS) return null; // expired
  return parsed;
}

// ── Main orchestrator ─────────────────────────────────────────────────────
export interface ScoredBoardJob extends NormalizedBoardJob {
  jobKey: string;
  fit: { score: number; matched: string[]; missing: string[]; extra: string[] };
}

export interface JobMatchResult {
  outOfDomain: boolean;
  outOfDomainReason: string | null;
  domainHits: string[];
  queries: string[];
  sourcesAttempted: { source: string; ok: boolean; count: number; error?: string }[];
  totalFetched: number;
  matches: ScoredBoardJob[];
}

// Re-score one job against the candidate using the same engine the rest
// of the matching system uses. We build a "pseudo-scout" by running
// extractTags() on title+description, then haystackContains() the
// candidate's skills/title/etc against each tag — symmetric with how
// /me/resume/match-scouts already works. Range 0..100.
export function scoreResumeAgainstJob(
  parsed: ParsedResume,
  title: string,
  description?: string | null,
  extractedText?: string | null,
): ScoredBoardJob["fit"] {
  const jobTags = extractTags(title, description ?? "");
  // Build candidate haystack from sanitized structured fields + raw text
  // (same rationale as detectDomainHits — the structured parse misses
  // skills that are clearly present in the resume body).
  const hayParts: string[] = [];
  if (parsed.currentTitle) hayParts.push(sanitizeField(parsed.currentTitle, 200));
  if (parsed.currentCompany) hayParts.push(sanitizeField(parsed.currentCompany, 200));
  if (parsed.summary) hayParts.push(sanitizeField(parsed.summary, 600));
  hayParts.push(...sanitizeArray(parsed.skills, { itemMax: 80, maxItems: 40 }));
  hayParts.push(...sanitizeArray(parsed.certifications, { itemMax: 80, maxItems: 20 }));
  for (const exp of (parsed.experience ?? []).slice(0, 6)) {
    if (exp?.title) hayParts.push(sanitizeField(exp.title, 120));
    if (exp?.company) hayParts.push(sanitizeField(exp.company, 120));
    for (const b of (exp?.bullets ?? []).slice(0, 5)) hayParts.push(sanitizeField(b, 200));
  }
  if (extractedText) hayParts.push(sanitizeField(extractedText, 20_000));
  const haystack = hayParts.join(" | ").toLowerCase();
  const matched: string[] = [];
  const missing: string[] = [];
  for (const tag of jobTags) {
    if (haystackContains(haystack, tag)) matched.push(tag);
    else missing.push(tag);
  }
  const denom = matched.length + missing.length || 1;
  const score = Math.round((matched.length / denom) * 100);
  return { score, matched, missing, extra: [] };
}

function scoreJobAgainstResume(job: NormalizedBoardJob, parsed: ParsedResume, extractedText?: string | null): ScoredBoardJob["fit"] {
  return scoreResumeAgainstJob(parsed, job.title, job.description, extractedText);
}

export async function findTopJobMatches(parsed: ParsedResume, ownerKey: string, opts: { limit?: number; extractedText?: string | null } = {}): Promise<JobMatchResult> {
  const limit = opts.limit ?? 3;
  const plan = planQueries(parsed, opts.extractedText);
  if (plan.outOfDomain) {
    return {
      outOfDomain: true,
      outOfDomainReason:
        "No nuclear, decommissioning, health-physics, DOE, or safety-basis " +
        "signal detected in this resume. Our job board is scoped to nuclear " +
        "and D&D roles — we don't surface jobs in other domains.",
      domainHits: [],
      queries: [],
      sourcesAttempted: [],
      totalFetched: 0,
      matches: [],
    };
  }

  // Fan out: every (query × source) pair runs in parallel via allSettled
  // so one slow/dead upstream never blocks the others.
  type Task = { source: NormalizedBoardJob["source"]; query: string; p: Promise<NormalizedBoardJob[]> };
  const tasks: Task[] = [];
  for (const q of plan.queries) {
    tasks.push({ source: "usajobs", query: q, p: fetchUsajobs(q) });
    tasks.push({ source: "adzuna",  query: q, p: fetchAdzuna(q) });
    tasks.push({ source: "jooble",  query: q, p: fetchJooble(q) });
  }
  const settled = await Promise.allSettled(tasks.map((t) => t.p));

  // Aggregate per-source stats and collect raw jobs.
  const perSource = new Map<string, { ok: boolean; count: number; error?: string }>();
  const raw: NormalizedBoardJob[] = [];
  settled.forEach((s, i) => {
    const t = tasks[i];
    const prev = perSource.get(t.source) ?? { ok: true, count: 0 };
    if (s.status === "fulfilled") {
      prev.count += s.value.length;
      raw.push(...s.value);
    } else {
      prev.ok = false;
      prev.error = String(s.reason?.message ?? s.reason).slice(0, 120);
    }
    perSource.set(t.source, prev);
  });

  // Dedup by (source, externalId) first, then fold near-duplicates by
  // (normalized title + companyName). The board ecosystem aggressively
  // syndicates the same posting across multiple sources, and the same
  // posting often gets re-listed under slightly different titles by the
  // same company. Without this fold the top-3 ends up being the same
  // job 3 times.
  const seenExt = new Set<string>();
  const dedupExt = raw.filter((j) => {
    const k = `${j.source}|${j.externalId}`;
    if (seenExt.has(k)) return false;
    seenExt.add(k);
    return true;
  });
  const seenTitleCo = new Set<string>();
  const folded = dedupExt.filter((j) => {
    const tk = `${(j.companyName ?? "").toLowerCase().trim()}|${j.title.toLowerCase().replace(/\s+/g, " ").trim()}`;
    if (seenTitleCo.has(tk)) return false;
    seenTitleCo.add(tk);
    return true;
  });

  // Score every survivor and rank.
  const scored: ScoredBoardJob[] = folded.map((j) => {
    const fit = scoreJobAgainstResume(j, parsed, opts.extractedText);
    return {
      ...j,
      jobKey: signJobKey({ o: ownerKey, s: j.source, e: j.externalId, u: j.applyUrl }),
      fit,
    };
  });
  scored.sort((a, b) => {
    if (b.fit.score !== a.fit.score) return b.fit.score - a.fit.score;
    return b.fit.matched.length - a.fit.matched.length;
  });

  return {
    outOfDomain: false,
    outOfDomainReason: null,
    domainHits: plan.domainHits,
    queries: plan.queries,
    sourcesAttempted: Array.from(perSource.entries()).map(([source, v]) => ({ source, ...v })),
    totalFetched: raw.length,
    matches: scored.slice(0, limit),
  };
}
