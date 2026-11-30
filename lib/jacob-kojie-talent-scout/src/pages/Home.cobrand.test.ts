import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

describe("Talent landing co-brand contract", () => {
  const src = readFileSync(resolve(__dirname, "Home.tsx"), "utf8");
  it("uses GP and the supplied BFS logo via BASE_URL", () => {
    expect(src).toContain("BASE_URL}guardian-posse-logo.png");
    expect(src).toContain("BASE_URL}brown-federal-services-logo-gold.png");
    expect(src).not.toContain("brown-federal-mark.svg");
  });
  it("ships the assets", () => {
    for (const f of ["guardian-posse-logo.png", "brown-federal-services-logo.png", "brown-federal-services-logo-gold.png"])
      expect(existsSync(resolve(__dirname, "../../public", f))).toBe(true);
  });
});
