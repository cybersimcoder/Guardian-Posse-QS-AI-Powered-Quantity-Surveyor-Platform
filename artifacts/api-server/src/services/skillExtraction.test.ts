import { describe, it, expect } from "vitest";
import { deriveSkillsFromText, _curatedSkillCount } from "./skillExtraction.js";

describe("deriveSkillsFromText", () => {
  it("extracts real domain skills from a nuclear/health-physics resume", () => {
    const text = `
      Marcus T. Halloran — Senior Health Physicist, Bechtel National, Albuquerque NM
      Led MARSSIM final status surveys and DCGL derivation for a DOE decommissioning
      project. Ran the site Health Physics program: ALARA, radiation protection
      plans, and dosimetry. Experience with criticality safety and documented
      safety analysis.
    `;
    const skills = deriveSkillsFromText(text);
    expect(skills).toContain("Health Physics");
    expect(skills).toContain("MARSSIM");
    expect(skills).toContain("DCGL");
    expect(skills).toContain("ALARA");
    expect(skills).toContain("Radiation Protection");
    expect(skills).toContain("Decommissioning");
  });

  it("does NOT emit names, employers, or city names as skills (the random-words bug)", () => {
    const text = `
      Marcus Halloran lives in Albuquerque and worked at Bechtel National and
      Fluor on various projects. He is responsible, detail-oriented, and reliable.
      Strong background in Health Physics and Radiation Protection.
    `;
    const skills = deriveSkillsFromText(text).map((s) => s.toLowerCase());
    // The only recognized skills are the two real ones — nothing else.
    expect(skills).toContain("health physics");
    expect(skills).toContain("radiation protection");
    for (const noise of [
      "marcus", "halloran", "albuquerque", "bechtel", "fluor", "various",
      "responsible", "detail-oriented", "reliable", "background", "projects",
    ]) {
      expect(skills).not.toContain(noise);
    }
  });

  it("matches with word boundaries (no substring false positives)", () => {
    // "plc" must not match inside "complicated"; "git" not inside "legitimate";
    // "lean" not inside "clean".
    const text = "This was a complicated, legitimate, clean engagement.";
    expect(deriveSkillsFromText(text)).toEqual([]);
  });

  it("handles skills with special characters (c++, security+, .net, gd&t)", () => {
    const text = "Built tooling in C++ and C#/.NET. Holds Security+. Applies GD&T on drawings.";
    const skills = deriveSkillsFromText(text);
    expect(skills).toContain("C++");
    expect(skills).toContain("Security+");
    expect(skills).toContain(".NET");
    expect(skills).toContain("GD&T");
  });

  it("returns [] for an out-of-domain resume rather than inventing skills", () => {
    const text = `
      Pastry chef with 12 years running dessert service at award-winning
      restaurants. Expert in laminated doughs, plated desserts, and menu design.
    `;
    expect(deriveSkillsFromText(text)).toEqual([]);
  });

  it("orders skills by first appearance and respects the cap", () => {
    const text = "First we did Welding, later AutoCAD, then much later Python.";
    const skills = deriveSkillsFromText(text);
    expect(skills[0]).toBe("Welding");
    expect(skills.indexOf("AutoCAD")).toBeLessThan(skills.indexOf("Python"));
    expect(deriveSkillsFromText(text, 2).length).toBe(2);
  });

  it("has a non-trivial curated vocabulary", () => {
    expect(_curatedSkillCount()).toBeGreaterThan(100);
  });
});
