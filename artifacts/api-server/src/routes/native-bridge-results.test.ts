import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";

vi.mock("@workspace/db", () => ({ pool: {} }));
vi.mock("../middleware/security.js", () => ({ requirePlatformAuth: (_req: any, res: any) => res.sendStatus(401) }));
const mocks = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("../lib/native-bridge-results.js", () => ({ nativeBridgeResults: mocks.read }));
import { createLocalGovernorRouter } from "./local-governor.js";

describe("native results exact authenticated route", () => {
  let server: http.Server, base: string;
  beforeAll(async () => {
    const app = express();
    app.use(createLocalGovernorRouter({} as any, (req: any, res, next) => {
      if (!req.headers.authorization) { res.sendStatus(401); return; }
      req.platformUserId = "00000000-0000-4000-8000-000000000001";
      if (req.headers["x-test-mixed"]) req.user = { claims: { source: "clerk", sub: "other" } };
      next();
    }));
    server = http.createServer(app);
    await new Promise<void>(r => server.listen(0, "127.0.0.1", r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/platform/hub-governor/native-results`;
  });
  afterAll(async () => { await new Promise<void>(r => server.close(() => r())); });
  it("denies missing token, cookies and mixed identity before reading any source", async () => {
    mocks.read.mockClear();
    expect((await fetch(base)).status).toBe(401);
    expect((await fetch(base, { headers: { Authorization: "fixture", Cookie: "session=fixture" } })).status).toBe(401);
    expect((await fetch(base, { headers: { Authorization: "fixture", "x-test-mixed": "1" } })).status).toBe(401);
    expect(mocks.read).not.toHaveBeenCalled();
  });
  it("rejects client project/path selectors and returns no-store owned source", async () => {
    mocks.read.mockResolvedValue({ status: "unconfigured", bridges: [] });
    expect((await fetch(`${base}?configFile=/private`, { headers: { Authorization: "fixture" } })).status).toBe(400);
    const response = await fetch(base, { headers: { Authorization: "fixture" } });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(mocks.read).toHaveBeenLastCalledWith({}, "00000000-0000-4000-8000-000000000001");
  });
  it("source outages return unavailable, not empty success", async () => {
    mocks.read.mockRejectedValue(Error("fixture storage unavailable"));
    const response = await fetch(base, { headers: { Authorization: "fixture" } });
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "local_governor_storage_unavailable" });
  });
});
