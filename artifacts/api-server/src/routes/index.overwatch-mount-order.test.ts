import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("root route ordering for the public Overwatch catalog", () => {
  it("mounts Overwatch before unrelated catch-all guards while preserving scoped audit authentication", () => {
    const source = readFileSync(new URL("./index.ts", import.meta.url), "utf8");
    const rootRouterStart = source.indexOf("const router: IRouter = Router();");
    expect(rootRouterStart).toBeGreaterThanOrEqual(0);

    const rootRouterSource = source.slice(rootRouterStart);
    const catalogMount = rootRouterSource.match(/\nrouter\.use\("\/spiderclaw", scCommandAgentRouter\);/);
    expect(catalogMount).not.toBeNull();
    const beforeCatalog = rootRouterSource.slice(0, catalogMount!.index);
    expect(beforeCatalog).toContain('router.use("/spiderclaw", scInferenceAuditRouter);');
    const exactPathRouters = new Map([
      ["landingTelemetryRouter", "landing-telemetry.ts"],
      ["cybersecurityResponsesRouter", "cybersecurity-responses.ts"],
      ["officeGovernanceDemoRouter", "office-governance-demo.ts"],
      ["rtosTelemetryRouter", "rtos-telemetry.ts"],
      ["radiologicalDemoRouter", "radiological-demo.ts"],
      ["rtosTelemetryRouter", "rtos-telemetry.ts"],
    ]);
    for (const mount of beforeCatalog.matchAll(/\nrouter\.use\(([^)]+)\);/g)) {
      if (mount[1] === '"/spiderclaw", scInferenceAuditRouter') {
        // Audit readback must precede the command router's /agent wall, but its
        // authentication must never intercept the public /overwatch catalog.
        const child = readFileSync(new URL("./sc-inference-audit.ts", import.meta.url), "utf8");
        const guards = [...child.matchAll(/router\.use\s*\(\s*([^,\n)]+)/g)];
        expect(guards.map(guard => guard[1].trim())).toEqual(['"/agent/inference-audit"']);
        expect(child).toMatch(/router\.use\("\/agent\/inference-audit",\s*requireAuth,/);
        const endpoints = [...child.matchAll(/router\.(?:get|post|put|patch|delete|all)\s*\(\s*"([^"]+)"/g)];
        expect(endpoints.length).toBeGreaterThan(0);
        expect(guards[0].index).toBeLessThan(endpoints[0].index!);
        for (const endpoint of endpoints) {
          expect(endpoint[1] === "/agent/inference-audit" ||
            endpoint[1].startsWith("/agent/inference-audit/")).toBe(true);
        }
        expect(child).not.toMatch(/router\.route\s*\(/);
        continue;
      }
      // Only these reviewed exact-path routers may precede the catalog. Verify
      // their files have no router.use() guard that could intercept Overwatch.
      expect(exactPathRouters.has(mount[1])).toBe(true);
      const child = readFileSync(new URL(`./${exactPathRouters.get(mount[1])}`, import.meta.url), "utf8");
      expect(child).not.toMatch(/router\.use\s*\(/);
    }
    expect(rootRouterSource.indexOf("router.use(auditMiddleware)")).toBeGreaterThan(catalogMount!.index!);
  });
});
