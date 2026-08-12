/**
 * Smoke test — migrateAipt
 * Verifies the script module loads without import-time crash.
 */
import { describe, it, expect } from "vitest";

describe("migrateAipt — module integrity", () => {
  it("loads without import-time crash", async () => {
    const mod = await import("./migrateAipt");
    expect(mod).toBeDefined();
  });
});
