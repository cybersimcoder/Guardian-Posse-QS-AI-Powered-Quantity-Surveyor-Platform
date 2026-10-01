/**
 * Module-integrity smoke test — resumeJobMatcher
 *
 * Confirms the module loads without import-time crashes.
 * Full behavioural tests live in the route smoke tests that call these services.
 */
import { describe, it, expect } from "vitest";

describe("resumeJobMatcher — module integrity", () => {
  it("exports at least one symbol without throwing", async () => {
    const mod = await import("./resumeJobMatcher.js");
    expect(typeof mod).toBe("object");
    expect(Object.keys(mod).length).toBeGreaterThan(0);
  });
});

describe("resumeJobMatcher — shared posting scorer", () => {
  it("scores open-posting suggestions from actual title/description overlap and exposes the reason", async () => {
    const { scoreResumeAgainstJob } = await import("./resumeJobMatcher.js");
    const parsed = {
      currentTitle: "Nuclear Project Engineer",
      currentCompany: null,
      summary: null,
      skills: ["decommissioning", "radiological controls"],
      certifications: [],
      experience: [],
    } as any;

    const fit = scoreResumeAgainstJob(
      parsed,
      "Nuclear Engineer",
      "Decommissioning and radwaste operations",
      "Nuclear decommissioning professional with radiological controls experience.",
    );

    expect(fit.score).toBeGreaterThan(0);
    expect(fit.score).toBeLessThanOrEqual(100);
    expect(fit.matched).toContain("nuclear");
    expect(fit.matched).toContain("decommissioning");
    expect(fit.missing).toContain("radwaste");
  });
});
