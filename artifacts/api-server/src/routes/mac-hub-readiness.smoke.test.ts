/**
 * FAM-MOR Mac Hub Operational Readiness — module integrity smoke test
 * GP-#2050–#2059 · GP-NP-116
 */
import { describe, it, expect } from "vitest";

describe("mac-hub-readiness route — module integrity", () => {
  it("exports a callable Router with all 11 FAM-MOR paths", async () => {
    const mod = await import("./mac-hub-readiness.js");
    expect(typeof mod.macHubReadinessRouter).toBe("function");
    expect(mod.macHubReadinessRouter.stack).toBeDefined();

    const paths: string[] = mod.macHubReadinessRouter.stack
      .map((layer: { route?: { path?: string } }) => layer.route?.path)
      .filter(Boolean);

    const expected = [
      "/status",
      "/boot-attest",
      "/network-lock",
      "/fleet-beacon",
      "/key-ceremony",
      "/health",
      "/firmware-gate",
      "/governance-lock",
      "/offline-proof",
      "/mission-auth",
      "/quantum-seal",
    ];
    for (const p of expected) {
      expect(paths).toContain(p);
    }
  });
});
