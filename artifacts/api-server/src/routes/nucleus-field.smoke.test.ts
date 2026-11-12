// ── Module-integrity smoke: nucleus-field route ─────────────────────────────────────
// Ensures the module loads and exports a router without crashing.
import { describe, it, expect } from "vitest";

describe("nucleus-field route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./nucleus-field.js");
    const router = mod.default ?? mod[Object.keys(mod).find(k => typeof mod[k] === "function") ?? ""];
    expect(router).toBeDefined();
    expect(typeof router).toBe("function");
  });

  it("exposes signed node posts and admin field routes", async () => {
    const mod = await import("./nucleus-field.js");
    const router = mod.default;
    const paths = router.stack
      .map((layer: { route?: { path?: string } }) => layer.route?.path)
      .filter(Boolean);

    expect(paths).toContain("/nucleus/field/heartbeat");
    expect(paths).toContain("/nucleus/field/enroll");
    expect(paths).toContain("/nucleus/field/receipt");
    expect(paths).toContain("/nucleus/field/telemetry-summary");
    expect(paths).toContain("/nucleus/field/telemetry-mine");
    expect(paths).toContain("/nucleus/field/topology");
    expect(paths).toContain("/nucleus/field/owner-candidates");
    expect(paths).toContain("/nucleus/field/enroll-mine");
    expect(paths.filter((path: string) => path.startsWith("/neurpac/"))).toEqual([
      "/neurpac/field/heartbeat", "/neurpac/field/receipt",
    ]);
    expect(paths).toHaveLength(16);
  });
});
