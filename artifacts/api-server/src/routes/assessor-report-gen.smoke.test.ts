/**
 * FAM-ARG Assessor Report Generation Suite — module integrity smoke test
 * GP-#2080–#2089 · GP-NP-119
 */
import { describe, it, expect } from "vitest";

describe("assessor-report-gen route — module integrity", () => {
  it("exports a callable Router with all FAM-ARG paths", async () => {
    const mod = await import("./assessor-report-gen.js");
    expect(typeof mod.argRouter).toBe("function");
    expect(mod.argRouter.stack).toBeDefined();

    const paths: string[] = mod.argRouter.stack
      .map((layer: { route?: { path?: string } }) => layer.route?.path)
      .filter(Boolean);

    const expected = [
      "/status",
      "/report/generate",
      "/poam/generate",
      "/summary/executive",
      "/findings/table",
      "/evidence/index",
      "/risk/posture",
      "/ca/report",
      "/handoff/package",
      "/trail/export",
      "/report/quantum-seal",
    ];
    for (const p of expected) {
      expect(paths).toContain(p);
    }
  });
});
