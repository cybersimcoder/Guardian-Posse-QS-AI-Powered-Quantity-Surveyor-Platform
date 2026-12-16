import express from "express";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { beforeEach, describe, expect, it, vi } from "vitest";
const { load } = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock("../services/landingTelemetryStore.js", () => ({ loadPublicTelemetryWindow: load, loadPublicResponseMetadata: async (events: unknown[]) => events }));
import { mountPublicLandingTelemetry, observeLandingHttpResponses } from "./landing-telemetry.js";
import { landingTelemetrySnapshot } from "../services/landingTelemetry.js";

beforeEach(() => { load.mockReset(); load.mockResolvedValue([]); });
async function request(method: string, path: string) {
  const app = express();
  observeLandingHttpResponses(app);
  mountPublicLandingTelemetry(app);
  app.use((_req, res) => { res.status(401).json({ error: "existing auth guard" }); });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const response = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`, { method });
    return { status: response.status, headers: response.headers, text: await response.text() };
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

describe("bounded public metadata GET, never an auth or enrollment bypass", () => {
  it.each(["/api", "/api-server/api"])("serves approved persisted metadata at %s", async prefix => {
    const response = await request("GET", `${prefix}/public/landing-telemetry`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const data = JSON.parse(response.text);
    expect(data.schemaVersion).toBe("gp.public-telemetry.v1");
    expect(data.events).toEqual([]);
    expect(data.projection.assurance).toContain("Unsigned");
  });
  it("rejects all query knobs without reading a different scope", async () => {
    const response = await request("GET", "/api/public/landing-telemetry?owner=private");
    expect(response.status).toBe(400);
    expect(load).not.toHaveBeenCalled();
  });
  it.each([
    ["POST", "/api/public/landing-telemetry"],
    ["HEAD", "/api/public/landing-telemetry"],
    ["GET", "/api/public/landing-telemetry/private"],
    ["GET", "/api/guardian-governor/private"],
  ])("preserves downstream guards for %s %s", async (method, path) => {
    expect((await request(method, path)).status).toBe(401);
    expect(load).not.toHaveBeenCalled();
  });
  it("rejects an unsigned RTOS timing publication without reading or exposing private data", async () => {
    expect((await request("POST", "/api/public/landing-telemetry/rtos-timing")).status).toBe(400);
    expect(load).not.toHaveBeenCalled();
  });
  it("reports persistence failure as unavailable rather than a fresh empty window", async () => {
    load.mockRejectedValue(new Error("private database diagnostic must not be published"));
    const response = await request("GET", "/api/public/landing-telemetry");
    expect(response.status).toBe(503);
    expect(response.text).not.toContain("private database");
  });
  it("observes an actual rejected boundary response without recording private query data", async () => {
    await request("GET", "/api/guardian-governor/private?input=secret-value");
    const snapshot = landingTelemetrySnapshot();
    expect(snapshot.events.some(event => event.kind === "cybersecurity" && event.decision === "HTTP 401")).toBe(true);
    expect(JSON.stringify(snapshot)).not.toContain("secret-value");
    expect(JSON.stringify(snapshot)).not.toContain("/guardian-governor/private");
  });
});
