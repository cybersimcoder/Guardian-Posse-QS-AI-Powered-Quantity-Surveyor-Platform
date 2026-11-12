import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express, { type Request, type Response, type NextFunction } from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";

const mocks = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("../services/verigateNativeEvidence.js", () => ({ readVerigateNativeEvidence: mocks.read }));
vi.mock("./pi-telemetry.js", () => ({
  requirePiTelemetryOwner: (req: Request, res: Response, next: NextFunction) => {
    if (!req.headers.authorization) return res.status(401).json({ error: "sign_in_required" });
    if (req.headers.authorization === "Bearer email-only") return res.status(403).json({ error: "stable_owner_required" });
    (req as Request & { piTelemetryOwnerId: string }).piTelemetryOwnerId = "platform:verified-owner";
    next();
  },
}));
import router from "./verigate-native-evidence.js";
let server: http.Server, base: string;
beforeAll(async () => {
  const app = express(); app.use(router);
  server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); });
beforeEach(() => {
  mocks.read.mockReset().mockResolvedValue({
    schema: "gp.verigate.native-evidence.v1", scope: "authenticated_owner",
    capturedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 60_000).toISOString(),
    sources: ["pi_telemetry", "nucleus_field"].map(source => ({ source, state: "available", receipts: [] })),
    productionAccepted: false, boundary: "No hardware acceptance inferred.",
  });
});
const read = (token?: string) => fetch(`${base}/verigate/native-evidence?ownerId=platform:attacker`, {
  headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), "x-owner-id": "platform:attacker" },
});
describe("native VeriGate readback route", () => {
  it("denies anonymous and email-only sessions before source access", async () => {
    expect((await read()).status).toBe(401);
    expect((await read("email-only")).status).toBe(403);
    expect(mocks.read).not.toHaveBeenCalled();
  });
  it("uses only the authenticated owner and disables shared caching", async () => {
    const response = await read("verified");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("vary")).toContain("Authorization");
    expect(mocks.read).toHaveBeenCalledWith("platform:verified-owner");
    expect((await response.json()).productionAccepted).toBe(false);
  });
  it("rejects a malformed positive and reports source failure explicitly", async () => {
    mocks.read.mockResolvedValueOnce({ productionAccepted: true });
    expect((await read("verified")).status).toBe(503);
    mocks.read.mockRejectedValueOnce(new Error("internal details"));
    const response = await read("verified");
    expect(response.status).toBe(503);
    expect(JSON.stringify(await response.json())).not.toContain("internal details");
  });
  it("uses 503 only when both sources are unavailable", async () => {
    const snapshot = await mocks.read();
    snapshot.sources[0].state = "unavailable";
    mocks.read.mockResolvedValue(snapshot);
    expect((await read("verified")).status).toBe(200);
    snapshot.sources[1].state = "unavailable";
    expect((await read("verified")).status).toBe(503);
  });
});
