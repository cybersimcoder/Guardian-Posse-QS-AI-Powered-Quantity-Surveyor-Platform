import { describe, expect, it } from "vitest";
import { isRecruitingDraftModelConfigured } from "./recruitingAiConfiguration.js";

describe("Talent Scout drafting configuration", () => {
  it("recognizes complete managed integrations and direct-provider credentials", () => {
    for (const env of [
      { OPENAI_API_KEY: "fixture" },
      { OPENROUTER_API_KEY: "fixture" },
      { AI_INTEGRATIONS_OPENAI_API_KEY: "fixture", AI_INTEGRATIONS_OPENAI_BASE_URL: "https://example.test" },
      { AI_INTEGRATIONS_OPENROUTER_API_KEY: "fixture", AI_INTEGRATIONS_OPENROUTER_BASE_URL: "https://example.test" },
      { AI_PROVIDER_DEFAULT: " local " },
    ]) expect(isRecruitingDraftModelConfigured(env)).toBe(true);
  });
  it("does not report missing or incomplete drafting integrations as configured", () => {
    for (const env of [
      {},
      { GEMINI_API_KEY: "fixture" },
      { AI_INTEGRATIONS_OPENAI_API_KEY: "fixture" },
      { AI_INTEGRATIONS_OPENAI_BASE_URL: "https://example.test" },
      { AI_INTEGRATIONS_OPENROUTER_API_KEY: "fixture" },
    ]) expect(isRecruitingDraftModelConfigured(env)).toBe(false);
  });
});
