import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("Forward Plan Engine commercial branding", () => {
  it("uses Guardian Posse identity without a zero-dollar offer or compliance guarantee", () => {
    const html = readFileSync("index.html", "utf8");
    expect(html).toContain("<title>Guardian Posse — Forward Plan Engine</title>");
    expect(html).toContain('"isAccessibleForFree": false');
    expect(html).not.toMatch(/"price"\s*:\s*"0"/);
    expect(html).not.toContain("MARSSIM-compliant");
    for (const [, json] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g))
      expect(() => JSON.parse(json)).not.toThrow();
  });
});
