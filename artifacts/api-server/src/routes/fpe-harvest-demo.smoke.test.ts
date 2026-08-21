import { describe, expect, it } from "vitest";

describe("fpe-harvest-demo router", () => {
  it("loads the dedicated governed control router", async () => {
    const module = await import("./fpe-harvest-demo.js");
    expect(module.fpeHarvestDemoRouter).toBeTypeOf("function");
  });

  it("GET /fpe/harvest-demo/projects/:projectId/status requires authentication (requireAuth applied)", async () => {
    // Confirm the status endpoint has requireAuth as middleware.
    // We inspect the router stack to verify the handler count >= 2:
    // [0] = requireAuth, [1] = the async handler.
    const { fpeHarvestDemoRouter } = await import("./fpe-harvest-demo.js");
    // Express Router stores routes in (router as any).stack
    const stack: Array<{ route?: { path: string; stack: Array<{ name: string }> } }> =
      (fpeHarvestDemoRouter as unknown as { stack: typeof stack }).stack ?? [];
    const statusLayer = stack.find(
      (layer) => layer.route?.path === "/fpe/harvest-demo/projects/:projectId/status",
    );
    expect(statusLayer, "status route must be registered").toBeDefined();
    const handlerCount = statusLayer!.route!.stack.length;
    expect(handlerCount, "status route must have at least 2 handlers (requireAuth + route handler)").toBeGreaterThanOrEqual(2);
    // The first middleware should be named 'requireAuth'
    const firstHandlerName = statusLayer!.route!.stack[0]?.name;
    expect(firstHandlerName, "first handler must be requireAuth").toBe("requireAuth");
  });
});
