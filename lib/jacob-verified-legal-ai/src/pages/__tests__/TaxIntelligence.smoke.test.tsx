/**
 * TaxIntelligence page — import-only smoke test
 *
 * Confirms the page module loads without an import-time crash and exports a
 * callable React component.  We use import-only (not render) because the page
 * fires a loadHistory() fetch inside useEffect on mount; a full render test
 * would require a fetch mock, whereas import-only catches the more common
 * failure mode (broken import, missing module, top-level side-effect error).
 */

import { describe, it, expect } from "vitest";

describe("TaxIntelligence page — import smoke", () => {
  it("exports a default React component without import-time crash", async () => {
    const mod = await import("../TaxIntelligence");
    expect(typeof mod.default).toBe("function");
  });
});
