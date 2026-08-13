/**
 * FAM-CEA Compliance Evidence & Audit Package Suite — module integrity smoke test
 * GP-#2070–#2079 · GP-NP-118
 */
import { describe, it, expect } from "vitest";

describe("compliance-evidence-audit route — module integrity", () => {
  it("exports a callable Router with all FAM-CEA paths", async () => {
    const mod = await import("./compliance-evidence-audit.js");
    expect(typeof mod.ceaRouter).toBe("function");
    expect(mod.ceaRouter.stack).toBeDefined();

    const paths: string[] = mod.ceaRouter.stack
      .map((layer: { route?: { path?: string } }) => layer.route?.path)
      .filter(Boolean);

    const expected = [
      "/status",
      "/evidence/map",
      "/remarks/generate",
      "/chain/validate",
      "/coverage/matrix",
      "/pack/assemble",
      "/gaps/analyze",
      "/oscal/generate",
      "/monitor/report",
      "/crosswalk",
      "/pack/quantum-seal",
    ];
    for (const p of expected) {
      expect(paths).toContain(p);
    }
  });
});
