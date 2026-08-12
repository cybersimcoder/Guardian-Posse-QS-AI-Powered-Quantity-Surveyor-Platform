/**
 * Smoke test — ingest-jd-knowledge
 * Verifies the script module loads without import-time crash.
 */
import { describe, it, expect } from "vitest";

describe("ingest-jd-knowledge — module integrity", () => {
  it("loads without import-time crash", async () => {
    const mod = await import("./ingest-jd-knowledge");
    expect(mod).toBeDefined();
  });
});
