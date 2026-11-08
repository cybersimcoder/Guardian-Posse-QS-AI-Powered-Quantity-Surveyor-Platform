import { describe, it, expect, vi } from "vitest";
import express from "express";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";

describe("early public boundary observations", () => {
  it("observes real early refusals once under both API prefixes without exposing paths or counting polling", async () => {
    vi.resetModules();
    const { publicTelemetryBoundary } = await import("./publicTelemetryBoundary.js");
    const { landingTelemetrySnapshot } = await import("../services/landingTelemetry.js");
    const app = express(); app.use(publicTelemetryBoundary);
    app.use((_req, res) => { res.sendStatus(401); });
    const server = createServer(app);
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    try {
      for (const prefix of ["/api", "/api-server/api"])
        expect((await fetch(base + prefix + "/guardian-governor/private-resource?token=private")).status).toBe(401);
      await fetch(base + "/api/public/landing-telemetry");
      await fetch(base + "/api/desktop/agent/health");
      const result = landingTelemetrySnapshot();
      expect(result.runtime.observedEvents).toBe(2);
      expect(result.sources[0].count).toBe(2);
      expect(JSON.stringify(result)).not.toMatch(/private-resource|token=|private"/);
    } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
  });
  it("mounts before global auth and removes duplicate late recording", () => {
    const app = readFileSync(new URL("../app.ts", import.meta.url), "utf8");
    expect(app.indexOf("app.use(publicTelemetryBoundary)")).toBeLessThan(app.indexOf("app.use(CLERK_PROXY_PATH"));
    const security = readFileSync(new URL("./security.ts", import.meta.url), "utf8");
    expect(security).not.toContain("observePublicBoundary(");
  });
});
