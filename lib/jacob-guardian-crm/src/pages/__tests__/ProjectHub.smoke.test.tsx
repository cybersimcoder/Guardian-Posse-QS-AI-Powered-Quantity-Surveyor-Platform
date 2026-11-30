/**
 * Module-integrity smoke test — guardian-crm ProjectHub
 * Page uses fetch/useEffect/Clerk — module-integrity-only to avoid live calls.
 */
import { describe, it, expect } from "vitest";

describe("guardian-crm ProjectHub — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../ProjectHub");
    expect(typeof mod.default).toBe("function");
  });
});
