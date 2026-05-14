// Regulation watch — pulls recent NRC (and optionally other agencies) entries
// from the public Federal Register JSON API. No API key needed. Cached in
// memory for 1 hour so a busy CM page doesn't hammer the upstream.
//
// Honesty rule: if the upstream is unreachable we return 503 with the upstream
// error rather than synthesising fake entries.
import { Router } from "express";

const router = Router();

const FR_BASE = "https://www.federalregister.gov/api/v1/articles.json";
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

type FrArticle = {
  document_number: string;
  title: string;
  abstract: string | null;
  publication_date: string;
  effective_on: string | null;
  type: string;            // "Rule" | "Proposed Rule" | "Notice" | "Presidential Document"
  html_url: string;
  pdf_url: string | null;
  agencies: { name: string; raw_name?: string }[];
  cfr_references: { title: number; part: number; chapter?: string }[];
  topics: string[];
};

type CachedFeed = {
  fetchedAt: number;
  windowDays: number;
  articles: FrArticle[];
  totalCount: number | null;
  pageSize: number;
};
const cache = new Map<string, CachedFeed>();

// In-flight de-duplication: if two requests for the same key arrive while
// the upstream call is still running, share the same promise so we don't
// hammer Federal Register with parallel duplicates.
const inflight = new Map<string, Promise<{ articles: FrArticle[]; totalCount: number | null; pageSize: number }>>();

// Public abuse guard for refresh=1: only allow a forced refresh once per
// minute per cache key, regardless of caller.
const lastForceRefresh = new Map<string, number>();
const FORCE_REFRESH_COOLDOWN_MS = 60 * 1000;

const PAGE_SIZE = 50;
const UPSTREAM_TIMEOUT_MS = 10_000;

function cacheKey(agencySlug: string, windowDays: number) {
  return `${agencySlug}:${windowDays}`;
}

async function fetchFederalRegister(agencySlug: string, windowDays: number): Promise<{ articles: FrArticle[]; totalCount: number | null; pageSize: number }> {
  const since = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const url = new URL(FR_BASE);
  url.searchParams.set("conditions[agencies][]", agencySlug);
  url.searchParams.set("conditions[publication_date][gte]", since);
  url.searchParams.set("per_page", String(PAGE_SIZE));
  url.searchParams.set("order", "newest");
  url.searchParams.set("fields[]", "document_number");
  url.searchParams.append("fields[]", "title");
  url.searchParams.append("fields[]", "abstract");
  url.searchParams.append("fields[]", "publication_date");
  url.searchParams.append("fields[]", "effective_on");
  url.searchParams.append("fields[]", "type");
  url.searchParams.append("fields[]", "html_url");
  url.searchParams.append("fields[]", "pdf_url");
  url.searchParams.append("fields[]", "agencies");
  url.searchParams.append("fields[]", "cfr_references");
  url.searchParams.append("fields[]", "topics");

  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const r = await fetch(url.toString(), {
      headers: { "User-Agent": "kojie.works regwatch (CM compliance)" },
      signal: ac.signal,
    });
    if (!r.ok) {
      throw new Error(`Federal Register API ${r.status}: ${r.statusText}`);
    }
    const j = await r.json() as { results?: FrArticle[]; count?: number; total_pages?: number };
    const articles = Array.isArray(j.results) ? j.results : [];
    const totalCount = typeof j.count === "number" ? j.count : null;
    return { articles, totalCount, pageSize: PAGE_SIZE };
  } catch (err: any) {
    if (err?.name === "AbortError") {
      throw new Error(`Federal Register API timed out after ${UPSTREAM_TIMEOUT_MS}ms`);
    }
    throw err;
  } finally {
    clearTimeout(t);
  }
}

function buildResponse(key: string, agencySlug: string, windowDays: number, hit: CachedFeed, cached: boolean) {
  return {
    source: "Federal Register API",
    agency: "Nuclear Regulatory Commission",
    windowDays,
    cached,
    fetchedAt: new Date(hit.fetchedAt).toISOString(),
    cacheAgeMs: Date.now() - hit.fetchedAt,
    pageSize: hit.pageSize,
    returnedCount: hit.articles.length,
    totalCount: hit.totalCount,
    truncated: hit.totalCount !== null && hit.totalCount > hit.articles.length,
    articles: hit.articles,
  };
}

router.get("/regwatch/nrc", async (req, res) => {
  const windowDays = Math.min(365, Math.max(7, Number(req.query.windowDays) || 90));
  const agencySlug = "nuclear-regulatory-commission";
  const key = cacheKey(agencySlug, windowDays);

  // Refresh policy: query asks for refresh, but we throttle to one per minute
  // per key so a public endpoint can't be used to spam upstream.
  let force = req.query.refresh === "1";
  if (force) {
    const last = lastForceRefresh.get(key) ?? 0;
    if (Date.now() - last < FORCE_REFRESH_COOLDOWN_MS) {
      force = false; // silently fall back to cached read; cache header below tells the truth
    } else {
      lastForceRefresh.set(key, Date.now());
    }
  }

  const hit = cache.get(key);
  if (!force && hit && Date.now() - hit.fetchedAt < CACHE_TTL_MS) {
    return res.json(buildResponse(key, agencySlug, windowDays, hit, true));
  }

  try {
    // De-duplicate concurrent upstream calls for the same key.
    let pending = inflight.get(key);
    if (!pending) {
      pending = fetchFederalRegister(agencySlug, windowDays).finally(() => inflight.delete(key));
      inflight.set(key, pending);
    }
    const { articles, totalCount, pageSize } = await pending;
    const fresh: CachedFeed = { fetchedAt: Date.now(), windowDays, articles, totalCount, pageSize };
    cache.set(key, fresh);
    return res.json(buildResponse(key, agencySlug, windowDays, fresh, false));
  } catch (err: any) {
    return res.status(503).json({
      error: "regwatch_unavailable",
      detail: err?.message || String(err),
      hint: "Federal Register API is currently unreachable. No cached data is being substituted to avoid showing stale or fabricated regulatory updates.",
    });
  }
});

export default router;
