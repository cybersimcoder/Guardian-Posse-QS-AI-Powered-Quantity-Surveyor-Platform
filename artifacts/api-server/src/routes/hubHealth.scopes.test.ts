import express from "express";
import type { Server } from "node:http";
import { afterAll, describe, expect, it, vi } from "vitest";
import { createHubHealthRouter } from "./hubHealth.js";

const servers: Server[] = [];
afterAll(async () => { await Promise.all(servers.map(server =>
  new Promise<void>(resolve => server.close(() => resolve())))); });
async function fixture(dbStatus = "ok") {
  const probes = {
    postgres: vi.fn(async () => ({ status: dbStatus, latency_ms: 1 })),
    ollama: vi.fn(async () => ({ status: "error", latency_ms: -1 })),
    tcp: vi.fn(async (_host: string, _port: number) => ({ status: "error", latency_ms: -1 })),
  };
  const app = express(); app.use(createHubHealthRouter(probes));
  const server = await new Promise<Server>(resolve => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  servers.push(server);
  const address = server.address() as { port: number };
  return { probes, url: `http://127.0.0.1:${address.port}/hub/health` };
}
describe("Hub health observation scopes", () => {
  it("cloud API health never probes native services or asserts Mac acceptance", async () => {
    const f = await fixture();
    const response = await fetch(`${f.url}?scope=api-host`);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: "ok", observationScope: "api-host-services",
      services: { postgres: { status: "ok" }, nucleus_encoder: { status: "not_observed" },
        nucleus_decoder: { status: "not_observed" }, ollama: { status: "not_observed" } },
      runtime: { scope: "api-host", hostIdentityVerified: false, controlEffectsVerified: false } });
    expect(f.probes.tcp).not.toHaveBeenCalled(); expect(f.probes.ollama).not.toHaveBeenCalled();
  });
  it("preserves native preflight's default deep probes and real failures", async () => {
    const f = await fixture();
    const response = await fetch(f.url);
    expect(response.status).toBe(503);
    expect((await response.json()).observationScope).toBe("hub-service-probes");
    expect(f.probes.tcp).toHaveBeenCalledTimes(3); expect(f.probes.ollama).toHaveBeenCalledOnce();
  });
  it.each(["error", "unconfigured"])("never marks a %s database healthy in either scope", async status => {
    const f = await fixture(status);
    expect((await fetch(`${f.url}?scope=api-host`)).status).toBe(503);
    expect((await fetch(f.url)).status).toBe(503);
  });
  it("rejects arbitrary scopes and parameters before doing any work", async () => {
    const f = await fixture();
    for (const suffix of ["?scope=ready", "?scope=api-host&host=example.invalid", "?scope=api-host&scope=api-host"]) {
      expect((await fetch(`${f.url}${suffix}`)).status).toBe(400);
    }
    expect(f.probes.postgres).not.toHaveBeenCalled();
  });
});
