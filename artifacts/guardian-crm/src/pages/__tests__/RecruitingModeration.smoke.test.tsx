/**
 * Module-integrity smoke test — guardian-crm RecruitingModeration
 * Page uses fetch/useEffect/Clerk — module-integrity-only to avoid live calls.
 */
import { describe, it, expect } from "vitest";

describe("guardian-crm RecruitingModeration — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../RecruitingModeration");
    expect(typeof mod.default).toBe("function");
  });
});
