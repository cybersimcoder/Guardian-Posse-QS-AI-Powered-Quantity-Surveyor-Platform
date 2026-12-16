import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const readSource = (file: string) => fs.readFileSync(path.resolve(file), "utf8");
const moodBoards = readSource("src/pages/app/MoodBoards.tsx");
const moodBoard = readSource("src/pages/app/MoodBoard.tsx");
const exportSource = readSource("src/lib/moodboard-export.ts");
const jobs = readSource("src/pages/Jobs.tsx");

describe("Talent Scout NAICS copy contract", () => {
  it("limits company-page NAICS claims to website extraction, not registry confirmation", () => {
    for (const source of [moodBoards, moodBoard, exportSource]) {
      expect(source).toContain("not registry-confirmed");
      expect(source).not.toContain("available verified data");
      expect(source).not.toContain("or verified data");
    }
    expect(moodBoards).toContain("website-sourced");
    expect(moodBoard).toContain("Website-sourced from crawled company pages");
    expect(exportSource).toContain("Website-sourced NAICS Codes (not registry-confirmed)");
  });

  it("labels missing NAICS as a website-extraction limitation", () => {
    expect(moodBoards).toContain("Registry data is not checked.");
    expect(moodBoard).toContain("Company-page extraction only; registry data is not checked.");
    expect(exportSource).toContain("Company-page extraction only; registry data is not checked.");
  });

  it("identifies the award classification in USASpending cards", () => {
    expect(jobs).toContain("Award NAICS {r.naicsCode}");
  });
});