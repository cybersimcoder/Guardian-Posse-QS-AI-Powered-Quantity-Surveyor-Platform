/**
 * PiEnclave page — import-only smoke test
 *
 * The Pi Installer Enclave (FAM-PIE / FAM-PTP) page fires key-ceremony and SSE
 * listeners on mount that require a running API server.  We use import-only
 * smoke testing (the same pattern as api-server route files) to confirm the
 * module loads without an import-time crash and exports a callable React component.
 */
import { describe, it, expect } from "vitest";
import { readFile } from "node:fs/promises";
import path from "node:path";

describe("PiEnclave page — import smoke", () => {
  it("exports a default React component without import-time crash", async () => {
    const mod = await import("../PiEnclave");
    expect(typeof mod.default).toBe("function");
  });

  it("keeps Pi2 read-only and does not claim a session seal proves execution", async () => {
    const source = await readFile(path.resolve(process.cwd(), "src/components/Pi2ReadinessPanel.tsx"), "utf8");
    expect(source).toContain("/api/pi2-enclave/operational-readiness");
    expect(source).toContain("/api/pi2-enclave/decision-room");
    expect(source).toContain("/api/pi2-enclave/ask");
    expect(source).toContain("AI-generated synthesis");
    expect(source).toContain("They do not authorize operations");
    expect(source).toContain("session seals do not satisfy this requirement");
    expect(source).not.toContain("browser-initiated");
    expect(source).not.toContain("/api/pi2-enclave/key-ceremony");
    expect(source).not.toContain("/api/pi2-enclave/announce");
    expect(source).not.toContain("/api/pi2-enclave/run-step");
    expect(source).not.toContain("/api/pi2-enclave/seal");
  });
});
