/**
 * FAM-MOC Mac Hub Mission Operations Center — module integrity smoke test
 * GP-#2060–#2069 · GP-NP-117
 */
import { describe, it, expect } from "vitest";

describe("mac-hub-mission-ops route — module integrity", () => {
  it("exports a callable Router with all FAM-MOC paths", async () => {
    const mod = await import("./mac-hub-mission-ops.js");
    expect(typeof mod.macHubMocRouter).toBe("function");
    expect(mod.macHubMocRouter.stack).toBeDefined();

    const paths: string[] = mod.macHubMocRouter.stack
      .map((layer: { route?: { path?: string } }) => layer.route?.path)
      .filter(Boolean);

    const expected = [
      "/status",
      "/mission/start",
      "/sitrep",
      "/evidence/harvest",
      "/incident/respond",
      "/posture/reassess",
      "/mission/aar",
      "/operator/handoff",
      "/hub/downgrade-check",
      "/mission/abort",
      "/mission/quantum-seal",
    ];
    for (const p of expected) {
      expect(paths).toContain(p);
    }
  });
});
