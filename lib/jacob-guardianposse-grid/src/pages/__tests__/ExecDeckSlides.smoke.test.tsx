/**
 * Smoke test — guardianposse-grid ExecDeckSlides
 * Page exports a non-function default (likely a PDF/slides embed), so we only
 * verify the module loads without crashing at import time.
 */
import { describe, it, expect } from "vitest";

describe("guardianposse-grid ExecDeckSlides — smoke", () => {
  it("module loads without import-time crash", async () => {
    // ExecDeckSlides uses HTMLCanvasElement which jsdom does not implement.
    // The module-level export may not be a plain React function component;
    // we verify the module can be imported without throwing.
    let threw = false;
    try {
      await import("../ExecDeckSlides");
    } catch {
      threw = true;
    }
    expect(threw).toBe(false);
  });
});
