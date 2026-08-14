/**
 * PiEnclave page — import-only smoke test
 *
 * The Pi Installer Enclave (FAM-PIE / FAM-PTP) page fires key-ceremony and SSE
 * listeners on mount that require a running API server.  We use import-only
 * smoke testing (the same pattern as api-server route files) to confirm the
 * module loads without an import-time crash and exports a callable React component.
 */
import { describe, it, expect } from "vitest";

describe("PiEnclave page — import smoke", () => {
  it("exports a default React component without import-time crash", async () => {
    const mod = await import("../PiEnclave");
    expect(typeof mod.default).toBe("function");
  });
});
