import { z } from "zod";

export const websiteBriefSchema = z.object({
  version: z.literal(1),
  retrievedAt: z.string().datetime(),
  homepageUrl: z.string().url().nullable(),
  pagesReviewed: z.number().int().nonnegative(),
  sections: z.array(z.object({
    key: z.enum(["who", "what", "when", "where", "why", "how"]),
    title: z.string(),
    status: z.enum(["website_stated", "not_stated"]),
    findings: z.array(z.object({
      excerpt: z.string().max(600),
      sourceUrl: z.string().url(),
      sourcePath: z.string(),
      retrievedAt: z.string().datetime(),
      publishedAt: z.string().nullable(),
    })).max(4),
  })).length(6),
});
export type WebsiteBrief = z.infer<typeof websiteBriefSchema>;
type Signal = { text: string; kind: string; publishedAt?: string | null };
type Page = {
  url: string; path: string; title: string | null; description: string | null;
  headings: string[]; paragraphs: string[]; briefSignals?: Signal[];
};

function plainText(value: string): string {
  return value.replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ").replace(/&(?:amp|quot|apos|lt|gt|nbsp);/gi, entity =>
      ({ "&amp;": "&", "&quot;": '"', "&apos;": "'", "&lt;": "<", "&gt;": ">", "&nbsp;": " " })[entity.toLowerCase()] ?? entity)
    .replace(/\s+/g, " ").trim();
}

/** Additional website claims only. No external JSON-LD URLs are fetched or trusted. */
export function extractBriefSignals(html: string): Signal[] {
  const signals: Signal[] = [];
  function add(value: unknown, kind: string, publishedAt: string | null = null) {
    if (typeof value !== "string") return;
    const text = plainText(value).slice(0, 600);
    if (text && !signals.some(signal => signal.text === text && signal.kind === kind)) {
      signals.push({ text, kind, publishedAt });
    }
  }
  const cleaned = html.replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, " ");
  for (const match of cleaned.matchAll(/<(address|time|dt|dd|th|td|h[1-6])\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    if (signals.length >= 48) break;
    add(match[2], match[1] === "address" ? "address" : match[1] === "time" ? "date" : /^h/i.test(match[1]) ? "heading" : "visible_text");
    if (match[1] === "time") {
      const date = match[0].match(/\bdatetime=["']([^"']+)["']/i)?.[1];
      if (date && Number.isFinite(Date.parse(date))) add(date, "date");
    }
  }
  let visited = 0;
  function walk(value: unknown, depth = 0) {
    if (depth > 4 || visited++ >= 60 || !value || typeof value !== "object") return;
    if (Array.isArray(value)) { value.slice(0, 20).forEach(item => walk(item, depth + 1)); return; }
    const node = value as Record<string, unknown>;
    const type = String(node["@type"] ?? "");
    const published = typeof node.datePublished === "string" && Number.isFinite(Date.parse(node.datePublished))
      ? node.datePublished : null;
    const kind = /Person|Organization/i.test(type) ? "who" : /PostalAddress|Place/i.test(type) ? "address" : "what";
    for (const key of ["name", "legalName", "jobTitle", "title", "description", "slogan"]) add(node[key], key === "jobTitle" ? "who" : kind, published);
    for (const key of ["streetAddress", "addressLocality", "addressRegion", "postalCode", "addressCountry", "areaServed"]) add(node[key], "address");
    for (const key of ["foundingDate", "datePublished", "datePosted", "validThrough", "startDate", "endDate"]) {
      if (typeof node[key] === "string" && Number.isFinite(Date.parse(node[key] as string))) add(`${key}: ${node[key]}`, "date", published);
    }
    for (const key of ["@graph", "address", "location", "jobLocation", "hiringOrganization", "founder", "employee", "department", "mainEntity"]) walk(node[key], depth + 1);
  }
  let scripts = 0;
  for (const match of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    if (++scripts > 8) break;
    if (match[1].length > 25_000) continue;
    try { walk(JSON.parse(match[1])); } catch { /* Malformed structured data is not evidence. */ }
  }
  return signals.slice(0, 96);
}

const definitions = [
  { key: "who", title: "Who", signal: /\b(team|leadership|founder|president|director|chief|ceo|partner|customer|client|people)\b/i, path: /\/(team|leadership|our-team|who-we-are|about(?:-us)?)(?:\/|$)/i, kind: "who" },
  { key: "what", title: "What", signal: /\b(services?|products?|solutions?|specializ\w*|projects?|engineering|hiring|vacanc\w*|positions?|roles?)\b/i, path: /\/(services|solutions|capabilities|products|projects|careers|jobs)(?:\/|$)/i, kind: "what" },
  { key: "when", title: "When", signal: /\b(?:19|20)\d{2}\b|\b(founded|established|since|deadline|closing date|announced|launch\w*|datePosted|validThrough|datePublished)\b/i, path: /$^/, kind: "date" },
  { key: "where", title: "Where", signal: /\b(located|headquarters|offices?|locations?|regions?|territor\w*|nationwide|worldwide|remote|hybrid|based in|serving|address)\b/i, path: /\/(locations|offices|where-we-work)(?:\/|$)/i, kind: "address" },
  { key: "why", title: "Why", signal: /\b(mission|purpose|vision|why|solve|help\w*|commit\w*|dedicat\w*|our goal|our aim|because|to address)\b/i, path: /\/(mission|purpose|why-us)(?:\/|$)/i, kind: "why" },
  { key: "how", title: "How", signal: /\b(process|approach|method\w*|technolog\w*|platform|deliver\w*|contract vehicles?|apply|application|workflow|implementation|partner\w*|certif\w*|standards?)\b/i, path: /\/(process|approach|how-we-work|contracts|technologies)(?:\/|$)/i, kind: "how" },
] as const;

export function buildWebsiteBrief(pages: Page[], retrievedAt: string, homepageUrl: string | null): WebsiteBrief {
  const sections = definitions.map(def => {
    const findings: WebsiteBrief["sections"][number]["findings"] = [];
    const seen = new Set<string>();
    for (const page of pages) {
      const candidates: Signal[] = [
        ...(page.briefSignals ?? []),
        ...page.paragraphs.map(text => ({ text, kind: "prose" })),
        ...page.headings.map(text => ({ text, kind: "heading" })),
        ...(page.description ? [{ text: page.description, kind: "prose" }] : []),
        ...(def.key === "who" && page.path === "/" && page.title ? [{ text: page.title, kind: "who" }] : []),
      ];
      for (const candidate of candidates) {
        const excerpt = plainText(candidate.text).slice(0, 600);
        if (!excerpt || seen.has(excerpt.toLowerCase()) || /\bcopyright\b|all rights reserved|cookie preferences/i.test(excerpt)) continue;
        const matches = candidate.kind === def.kind || def.signal.test(excerpt)
          || (candidate.kind === "prose" && def.path.test(page.path));
        // Navigation headings alone must not turn into substantive findings.
        if (!matches || (candidate.kind === "heading" && excerpt.length < 30) || excerpt.length < 3) continue;
        findings.push({ excerpt, sourceUrl: page.url, sourcePath: page.path, retrievedAt, publishedAt: candidate.publishedAt ?? null });
        seen.add(excerpt.toLowerCase());
        if (findings.length === 4) break;
      }
      if (findings.length === 4) break;
    }
    return { key: def.key, title: def.title, status: findings.length ? "website_stated" as const : "not_stated" as const, findings };
  });
  return { version: 1, retrievedAt, homepageUrl, pagesReviewed: pages.length, sections };
}

export function storedWebsiteBrief(raw: unknown): WebsiteBrief | null {
  if (!raw || typeof raw !== "object") return null;
  const parsed = websiteBriefSchema.safeParse((raw as Record<string, unknown>).websiteBrief);
  return parsed.success ? parsed.data : null;
}

/** Reserve discovery coverage before using remaining slots for capability pages. */
export function selectBriefCrawlTargets<T extends { url: string; text: string; score: number }>(queue: T[], limit = 12): T[] {
  const groups = [
    /team|leadership|about|who-we-are/i,
    /services|products|capabilit|solutions/i,
    /careers|jobs|hiring|vacanc/i,
    /news|press|events|announc|blog/i,
    /contact|locations|offices|where-we-work/i,
    /mission|purpose|why-us|approach|process|how-we-work/i,
  ];
  const sorted = [...queue].sort((a, b) => b.score - a.score);
  const selected: T[] = [];
  for (const pattern of groups) {
    const candidate = sorted.find(item => !selected.includes(item) && pattern.test(`${new URL(item.url).pathname} ${item.text}`));
    if (candidate && selected.length < limit) selected.push(candidate);
  }
  for (const candidate of sorted) {
    if (selected.length >= limit) break;
    if (!selected.includes(candidate)) selected.push(candidate);
  }
  return selected;
}
