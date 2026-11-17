import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("root route ordering for the public Overwatch catalog", () => {
  it("mounts Overwatch before root catch-all guards while allowing exact-path public routers", () => {
    const source = readFileSync(new URL("./index.ts", import.meta.url), "utf8");
    const rootRouterStart = source.indexOf("const router: IRouter = Router();");
    expect(rootRouterStart).toBeGreaterThanOrEqual(0);

    const rootRouterSource = source.slice(rootRouterStart);
    const catalogMount = rootRouterSource.match(/\nrouter\.use\("\/spiderclaw", scCommandAgentRouter\);/);
    expect(catalogMount).not.toBeNull();
    const beforeCatalog = rootRouterSource.slice(0, catalogMount!.index);
    const exactPathRouters = new Map([
      ["landingTelemetryRouter", "landing-telemetry.ts"],
      ["cybersecurityResponsesRouter", "cybersecurity-responses.ts"],
      ["officeGovernanceDemoRouter", "office-governance-demo.ts"],
      ["rtosTelemetryRouter", "rtos-telemetry.ts"],
      ["radiologicalDemoRouter", "radiological-demo.ts"],
      ["rtosTelemetryRouter", "rtos-telemetry.ts"],
    ]);
    for (const mount of beforeCatalog.matchAll(/\nrouter\.use\(([^)]+)\);/g)) {
      // Only these reviewed exact-path routers may precede the catalog. Verify
      // their files have no router.use() guard that could intercept Overwatch.
      expect(exactPathRouters.has(mount[1])).toBe(true);
      const child = readFileSync(new URL(`./${exactPathRouters.get(mount[1])}`, import.meta.url), "utf8");
      expect(child).not.toMatch(/router\.use\s*\(/);
    }
    expect(rootRouterSource.indexOf("router.use(auditMiddleware)")).toBeGreaterThan(catalogMount!.index!);
  });
});
