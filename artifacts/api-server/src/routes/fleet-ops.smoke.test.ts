/**
 * FAM-FSO Fleet Sovereign Operations — module integrity smoke test
 * GP-#2040–#2049 · GP-NP-115
 */
import { describe, it, expect } from "vitest";

describe("fleet-ops route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./fleet-ops.js");
    expect(typeof mod.fleetOpsRouter).toBe("function");
    expect(mod.fleetOpsRouter.stack).toBeDefined();
    // Confirm all 10 FAM-FSO paths are registered
    const paths: string[] = mod.fleetOpsRouter.stack
      .map((layer: { route?: { path?: string } }) => layer.route?.path)
      .filter(Boolean);
    const expected = [
      "/status",
      "/health-attest",
      "/delta-deploy",
      "/mission-broadcast",
      "/compliance-quorum",
      "/rollback",
      "/pq-key-rotate",
      "/firmware-attest",
      "/governance-gate",
      "/egress-control",
      "/quantum-seal",
    ];
    for (const p of expected) {
      expect(paths).toContain(p);
    }
  });
});
