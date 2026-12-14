/**
 * Smoke test — openaiCompat
 * Verifies the module loads and exports at least one symbol without import-time crash.
 */
import { describe, it, expect } from "vitest";

describe("openaiCompat — module integrity", () => {
  it("exports at least one symbol without import-time crash", async () => {
    const mod = await import("./openaiCompat");
    const keys = Object.keys(mod);
    expect(keys.length).toBeGreaterThan(0);
  });

  it("rewrites max_tokens and non-default temperature for gpt-6.2-sol", async () => {
    const { requiresCompletionTokens, normalizeOpenAIChatBody } = await import("./openaiCompat");
    expect(requiresCompletionTokens("gpt-6.2-sol")).toBe(true);
    const body = normalizeOpenAIChatBody({
      model: "gpt-6.2-sol",
      max_tokens: 512,
      temperature: 0.2,
      messages: [],
    });
    expect(body).toEqual({
      model: "gpt-6.2-sol",
      max_completion_tokens: 512,
      messages: [],
    });
  });
});
