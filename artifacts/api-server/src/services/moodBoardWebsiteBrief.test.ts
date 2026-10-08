import { describe, expect, it } from "vitest";
import { buildWebsiteBrief, extractBriefSignals, selectBriefCrawlTargets, storedWebsiteBrief, websiteBriefSchema } from "./moodBoardWebsiteBrief.js";

const retrievedAt = "2026-10-05T12:00:00.000Z";
const page = (paragraphs: string[] = []) => ({
  url: "https://example.com/about", path: "/about", title: "Acme Engineering",
  description: null, headings: [] as string[], paragraphs,
});
describe("website-backed six-question company brief", () => {
  it("covers all six questions with actual excerpts and source bindings", () => {
    const brief = buildWebsiteBrief([page([
      "Our founder Jane Example leads our engineering team.",
      "We provide engineering services and water treatment products.",
      "Founded in 2016; our next project launches in November 2026.",
      "Our headquarters and offices are located in Ohio.",
      "Our mission is to help customers reduce water waste.",
      "Our delivery process uses digital twin technology and a partner network.",
    ])], retrievedAt, "https://example.com");
    expect(brief.sections.map(s => s.key)).toEqual(["who", "what", "when", "where", "why", "how"]);
    expect(brief.sections.every(s => s.status === "website_stated")).toBe(true);
    expect(websiteBriefSchema.safeParse(brief).success).toBe(true);
    for (const section of brief.sections) for (const finding of section.findings) {
      expect(finding.sourceUrl).toBe("https://example.com/about");
      expect(finding.sourcePath).toBe("/about");
      expect(finding.retrievedAt).toBe(retrievedAt);
      expect(finding.publishedAt).toBeNull();
      expect(page([
        "Our founder Jane Example leads our engineering team.",
        "We provide engineering services and water treatment products.",
        "Founded in 2016; our next project launches in November 2026.",
        "Our headquarters and offices are located in Ohio.",
        "Our mission is to help customers reduce water waste.",
        "Our delivery process uses digital twin technology and a partner network.",
      ]).paragraphs).toContain(finding.excerpt);
    }
  });
  it("retains honest missing sections and never uses retrieval time as a company milestone", () => {
    const brief = buildWebsiteBrief([], retrievedAt, null);
    expect(brief.pagesReviewed).toBe(0);
    expect(brief.sections.every(s => s.status === "not_stated" && s.findings.length === 0)).toBe(true);
    const unrelated = buildWebsiteBrief([{ ...page(["Copyright 2026. All rights reserved."]), path: "/", title: null }], retrievedAt, null);
    expect(unrelated.sections.find(s => s.key === "when")?.findings).toEqual([]);
  });
  it("extracts structured organizations, job locations and publication dates without executing scripts", () => {
    const html = `<script>alert("not evidence")</script><script type="application/ld+json">{
      "@type":"JobPosting","title":"Water Engineer","description":"Engineering role delivering water treatment solutions.",
      "datePosted":"2026-09-30","datePublished":"2026-09-30","validThrough":"2026-11-01",
      "hiringOrganization":{"@type":"Organization","name":"Acme Engineering"},
      "jobLocation":{"@type":"Place","address":{"@type":"PostalAddress","addressLocality":"Columbus","addressRegion":"Ohio"}}
    }</script><address>123 Example Street, Columbus, Ohio</address><time datetime="2026-09-30">September 30, 2026</time>`;
    const briefSignals = extractBriefSignals(html);
    expect(briefSignals.some(s => s.text.includes("alert"))).toBe(false);
    const brief = buildWebsiteBrief([{ ...page(), path: "/jobs/water-engineer", briefSignals }], retrievedAt, "https://example.com");
    expect(brief.sections.find(s => s.key === "who")?.findings.some(f => f.excerpt === "Acme Engineering")).toBe(true);
    expect(brief.sections.find(s => s.key === "where")?.findings.some(f => f.excerpt === "Columbus")).toBe(true);
    const published = brief.sections.flatMap(s => s.findings).find(f => f.publishedAt === "2026-09-30");
    expect(published?.retrievedAt).toBe(retrievedAt);
  });
  it("ignores malformed and oversized JSON-LD, strips executable HTML and rejects short navigation-only findings", () => {
    const signals = extractBriefSignals(`<h2>Services</h2><script type="application/ld+json">{broken</script>
      <script type="application/ld+json">"${"x".repeat(30_000)}"</script><p>hello</p>`);
    const brief = buildWebsiteBrief([{ ...page(), path: "/", briefSignals: signals }], retrievedAt, null);
    expect(brief.sections.find(s => s.key === "what")?.findings).toEqual([]);
  });
  it("bounds and deduplicates evidence per question", () => {
    const pages = Array.from({ length: 20 }, (_, i) => page([`Our engineering services deliver project ${i}.`, "Our engineering services deliver project 0."]));
    const brief = buildWebsiteBrief(pages, retrievedAt, "https://example.com");
    expect(brief.sections.every(s => s.findings.length <= 4)).toBe(true);
    const what = brief.sections.find(s => s.key === "what")!;
    expect(what.findings).toHaveLength(4);
    expect(new Set(what.findings.map(f => f.excerpt)).size).toBe(4);
  });
  it("survives serialization and returns null for legacy or invalid persisted briefs", () => {
    const brief = buildWebsiteBrief([page(["Our mission is to help customers."])], retrievedAt, "https://example.com");
    expect(storedWebsiteBrief(JSON.parse(JSON.stringify({ websiteBrief: brief })))).toEqual(brief);
    for (const raw of [null, {}, { websiteBrief: {} }]) expect(storedWebsiteBrief(raw)).toBeNull();
  });
  it("reserves careers, news and contact coverage instead of spending the whole budget on capabilities", () => {
    const queue = [
      ...Array.from({ length: 20 }, (_, i) => ({ url: `https://example.com/capabilities/${i}`, text: "Capabilities", score: 50 - i })),
      ...["about", "careers", "news", "contact", "approach"].map(path => ({ url: `https://example.com/${path}`, text: path, score: 5 })),
    ];
    const targets = selectBriefCrawlTargets(queue);
    expect(targets).toHaveLength(12);
    expect(new Set(targets.map(t => t.url)).size).toBe(12);
    for (const path of ["about", "careers", "news", "contact", "approach"]) {
      expect(targets.some(t => t.url === `https://example.com/${path}`)).toBe(true);
    }
    expect(selectBriefCrawlTargets(queue, 3)).toHaveLength(3);
  });
});
