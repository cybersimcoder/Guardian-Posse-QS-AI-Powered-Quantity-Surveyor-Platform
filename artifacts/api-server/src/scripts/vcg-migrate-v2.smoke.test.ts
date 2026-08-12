/**
 * Smoke test — vcg-migrate-v2
 * Verifies the script module loads without import-time crash.
 */
import { describe, it, expect } from "vitest";

describe("vcg-migrate-v2 — module integrity", () => {
  it("loads without import-time crash", async () => {
    const mod = await import("./vcg-migrate-v2");
    expect(mod).toBeDefined();
  });
});
