/**
 * Smoke test — genAiEscapeReport
 * Verifies the script module loads without import-time crash.
 */
import { describe, it, expect } from "vitest";

describe("genAiEscapeReport — module integrity", () => {
  it("loads without import-time crash", async () => {
    const mod = await import("./genAiEscapeReport");
    expect(mod).toBeDefined();
  });
});
