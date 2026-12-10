import { describe, it, expect } from "vitest";
import { isPcmNuclearRoute } from "./pcmThemeScope";

describe("PCM calculator presentation scope", () => {
  it.each([
    "/calc/alara-calculator", "/calc/air-sample-calculator",
    "/nuclear-project-tools/rwp", "/occupational-dose",
    "/projects/site-a/marssim", "/projects/site-a/marsame/review",
    "/projects/site-a/air-monitoring?day=1", "/projects/site-a/survey-plan",
  ])("brands nuclear/calculator route %s", path => {
    expect(isPcmNuclearRoute(path)).toBe(true);
  });

  it.each([
    "/dashboard", "/about", "/brown-federal-workspace",
    "/projects/site-a", "/projects/site-a/risk", "/projects/site-a/marssim-other",
    "/customer-branding", "/calculations-not-a-route",
  ])("does not broaden branding into %s", path => {
    expect(isPcmNuclearRoute(path)).toBe(false);
  });
});
