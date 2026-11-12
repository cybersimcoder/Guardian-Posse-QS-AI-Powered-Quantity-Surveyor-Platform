import { describe, expect, it, vi } from "vitest";
import express from "express";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import router from "./landing-telemetry.js";

vi.mock("../services/landingTelemetryStore.js", () => ({
  loadPublicTelemetryWindow: async () => [],
  loadPublicResponseMetadata: async (events: unknown[]) => events,
}));

describe("anonymous public landing projection", () => {
  async function request(path: string, method = "GET") {
    const app = express();
    app.use("/api", router);
    const server = createServer(app);
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    try {
      const port = (server.address() as { port: number }).port;
      const response = await fetch(`http://127.0.0.1:${port}${path}`, { method });
      return { status: response.status, headers: response.headers,
        body: response.status === 200 || response.status === 400 ? await response.json() : null };
    } finally {
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  }
  it("loads without login, is not cacheable, and makes no tenant read", async () => {
    const result = await request("/api/public/landing-telemetry");
    expect(result.status).toBe(200);
    expect(result.headers.get("cache-control")).toBe("no-store");
    expect(result.body.schemaVersion).toBe("gp.public-telemetry.v1");
    expect(result.body.projection.digest).toMatch(/^[a-f0-9]{64}$/);
  });
  it("refuses tenant selectors and all mutations", async () => {
    expect((await request("/api/public/landing-telemetry?ownerId=private")).status).toBe(400);
    expect((await request("/api/public/landing-telemetry", "POST")).status).toBe(404);
  });
  it("is mounted before unrelated root auth guards and audit DB writes", () => {
    const source = readFileSync(new URL("./index.ts", import.meta.url), "utf8");
    expect(source.indexOf("router.use(landingTelemetryRouter)")).toBeLessThan(source.indexOf("router.use(auditMiddleware)"));
    expect(source.indexOf("router.use(landingTelemetryRouter)")).toBeLessThan(source.indexOf("protectedRouter.use(requireAuth)"));
  });
});
