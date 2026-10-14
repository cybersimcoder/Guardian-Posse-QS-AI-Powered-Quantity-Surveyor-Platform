import { afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";

vi.mock("../middleware/security.js", () => ({
  requirePlatformAuth: (req: any, res: any, next: any) => {
    if (!req.headers.authorization?.startsWith("Bearer fixture-")) { res.status(401).json({ error: "unauthorized" }); return; }
    req.platformUserId = req.headers.authorization.slice(7);
    next();
  },
}));
import { createNetworkNucleusRouter } from "./network-nucleus.js";
const servers: Server[] = [];
afterEach(async () => { for (const s of servers.splice(0)) await new Promise<void>(resolve => s.close(() => resolve())); });
const record = {
  id: "12345678-1234-4234-8234-123456789abc", observedAt: "2026-10-14T00:00:00Z",
  source: "mac-hub-operations-observation", codecProfile: "API-host NC2-LZ77 v2",
  inputBytes: 100, codecBytes: 80, retainedBytes: 112, savedBytes: 20, savingsPercent: 20,
  inputSha256: "a".repeat(64), compressedSha256: "b".repeat(64), artifactSha256: "c".repeat(64),
  exactBytesVerified: true, custody: "local", sourceSignature: "NOT_PROVIDED",
  pcmAcceptance: "NOT_ESTABLISHED", measurementScope: "payload-only",
};
async function fixture(native = true) {
  const service = {
    capture: vi.fn(async () => record), list: vi.fn(async () => [record]),
    get: vi.fn(async (owner: string, id: string) => owner === "platform:fixture-one" && id === record.id
      ? { record, report: { status: "OBSERVATION_ONLY" }, payload: Buffer.from("verified-nc2") } : null),
  };
  const app = express();
  app.use(express.json());
  app.use(createNetworkNucleusRouter(service, () => native, () => true));
  const server = app.listen(0, "127.0.0.1");
  servers.push(server);
  await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address() as { port: number };
  const request = (path = "", init: RequestInit = {}) => fetch(`http://127.0.0.1:${address.port}/platform/network-nucleus${path}`, {
    ...init, headers: { authorization: "Bearer fixture-one", "content-type": "application/json", ...init.headers },
  });
  return { service, request };
}
describe("native network data-path API", () => {
  it("requires local authentication, rejects mixed cookies, and refuses non-native capture", async () => {
    const f = await fixture(false);
    expect((await f.request("", { headers: { authorization: "" } })).status).toBe(401);
    expect((await f.request("", { headers: { cookie: "fixture=1" } })).status).toBe(401);
    expect((await f.request("", { method: "POST", body: JSON.stringify({ confirmReadOnly: true }) })).status).toBe(409);
    expect(f.service.capture).not.toHaveBeenCalled();
    expect(f.service.list).not.toHaveBeenCalled();
  });
  it("requires exact explicit confirmation and never accepts browser-supplied identities, results or destinations", async () => {
    const f = await fixture();
    for (const input of [{}, { confirmReadOnly: false }, { confirmReadOnly: true, owner: "other" },
      { confirmReadOnly: true, data: "fabricated" }, { confirmReadOnly: true, destination: "http://external" }]) {
      expect((await f.request("", { method: "POST", body: JSON.stringify(input) })).status).toBe(400);
    }
    expect(f.service.capture).not.toHaveBeenCalled();
    const response = await f.request("", { method: "POST", body: JSON.stringify({ confirmReadOnly: true }) });
    expect(response.status).toBe(200);
    expect(f.service.capture).toHaveBeenCalledWith("platform:fixture-one");
    expect((await f.request("", { method: "POST", body: JSON.stringify({ confirmReadOnly: true }) })).status).toBe(429);
  });
  it("reloads retained owner-scoped records and serves only verified private payloads", async () => {
    const f = await fixture();
    const response = await f.request();
    expect((await response.json()).records).toEqual([record]);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect((await f.request(`/${record.id}`, { headers: { authorization: "Bearer fixture-two" } })).status).toBe(404);
    const payload = await f.request(`/${record.id}/payload`);
    expect(payload.headers.get("content-type")).toContain("application/octet-stream");
    expect(payload.headers.get("content-disposition")).toContain(".nc2");
    expect(await payload.text()).toBe("verified-nc2");
  });
  it("does not report capture or retained integrity errors as success", async () => {
    const f = await fixture();
    f.service.capture.mockRejectedValueOnce(new Error("fixture_sensitive_detail"));
    const capture = await f.request("", { method: "POST", body: JSON.stringify({ confirmReadOnly: true }) });
    expect(capture.status).toBe(503);
    expect(await capture.text()).not.toContain("fixture_sensitive_detail");
    f.service.list.mockRejectedValueOnce(new Error("tampered"));
    expect((await f.request()).status).toBe(503);
    f.service.get.mockRejectedValueOnce(new Error("tampered"));
    expect((await f.request(`/${record.id}/payload`)).status).toBe(503);
  });
});
