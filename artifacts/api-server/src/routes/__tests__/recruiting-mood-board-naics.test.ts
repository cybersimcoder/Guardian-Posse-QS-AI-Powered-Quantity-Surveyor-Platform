import { describe, expect, it } from "vitest";
import { extractMoodBoardNaicsCodes, type CrawledPage } from "../recruiting.js";

function page(overrides: Partial<CrawledPage> = {}): CrawledPage {
  return {
    url: "https://example.com/capabilities",
    path: "/capabilities",
    title: "Capabilities",
    description: null,
    ogImage: null,
    headings: [],
    paragraphs: [],
    ...overrides,
  };
}

describe("mood-board NAICS extraction", () => {
  it("captures exact six-digit codes explicitly labeled as NAICS with page-level provenance", () => {
    const results = extractMoodBoardNaicsCodes([
      page({ paragraphs: ["NAICS Codes: 541330, 541690 — engineering and technical services."] }),
    ]);

    expect(results).toEqual([
      {
        code: "541330",
        sourceType: "company_website",
        sourceUrl: "https://example.com/capabilities",
        sourcePath: "/capabilities",
        excerpt: "NAICS Codes: 541330, 541690 — engineering and technical services",
      },
      {
        code: "541690",
        sourceType: "company_website",
        sourceUrl: "https://example.com/capabilities",
        sourcePath: "/capabilities",
        excerpt: "NAICS Codes: 541330, 541690 — engineering and technical services",
      },
    ]);
  });

  it("accepts the inverse explicit form, deduplicates a page/code pair, and ignores unrelated numbers", () => {
    const results = extractMoodBoardNaicsCodes([
      page({
        headings: ["541330 (NAICS)"],
        paragraphs: [
          "The company was founded in 2012 and has 123456 employees.",
          "541330 (NAICS) — also shown here.",
          "PSC 541330 and 6-digit identifier 123456; NAICS not stated.",
        ],
      }),
    ]);

    expect(results.map(({ code }) => code)).toEqual(["541330"]);
    expect(results[0].sourcePath).toBe("/capabilities");
  });

  it("returns no guessed codes when site copy has no explicit NAICS attribution", () => {
    expect(extractMoodBoardNaicsCodes([
      page({ paragraphs: ["We provide engineering services in 541330 and have 123456 employees."] }),
    ])).toEqual([]);
  });
});