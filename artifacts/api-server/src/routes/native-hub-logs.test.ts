import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
const { read, runtime } = vi.hoisted(() => ({ read: vi.fn(), runtime: { enabled: true } }));
vi.mock("../services/nativeHubLogs.js", () => ({ readNativeHubLogs: read }));
vi.mock("../middleware/security.js", () => ({
  requireAuth: (req: any, res: any, next: any) => {
    if (!req.headers.authorization) { res.status(401).end(); return; }
    req.verifiedEmail = req.headers.authorization === "Bearer admin-fixture" ? "admin@example.test" : "operator@example.test";
    next();
  },
  guardLocalOperatorToken: (_req: any, _res: any, next: any) => next(),
  isVerifiedLocalOperatorRequest: (req: any) => req.headers.authorization === "Bearer installation-fixture",
  isAdmin: (email: string) => email === "admin@example.test",
}));
vi.mock("../lib/localOperatorAccess.js", async importOriginal => ({
  ...await importOriginal<typeof import("../lib/localOperatorAccess.js")>(),
  localOperatorRuntimeEnabled: () => runtime.enabled,
}));
import router from "./native-hub-logs";
let server: Server, base: string;
beforeAll(async () => {
  const app = express();
  app.use((req: any, _res, next) => { req.log = { warn: vi.fn() }; next(); });
  app.use("/api", router);
  server = await new Promise(resolve => { const running = app.listen(0, "127.0.0.1", () => resolve(running)); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/local/hub-logs`;
});
afterAll(async () => { await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); });
beforeEach(() => {
  runtime.enabled = true; read.mockReset();
  read.mockResolvedValue({ directory: "/fixture/.nucleus/logs", files: [], selectedFile: "api-server.log",
    content: "", fileAvailable: false, truncated: false, checkedAt: "2026-11-11T12:00:00Z", limitation: "Read-only observation." });
});
const request = (query = "", headers: Record<string, string> = { Authorization: "Bearer installation-fixture" }) =>
  fetch(base + query, { headers });
describe("native log access stays on the Hub computer", () => {
  it("requires a verified session and refuses ordinary non-admin sessions before file access", async () => {
    expect((await request("", {})).status).toBe(401);
    expect((await request("", { Authorization: "Bearer unqualified-fixture" })).status).toBe(403);
    expect(read).not.toHaveBeenCalled();
  });
  it("denies hosted/non-native runtime even to an admin", async () => {
    runtime.enabled = false;
    expect((await request("", { Authorization: "Bearer admin-fixture" })).status).toBe(403);
    expect(read).not.toHaveBeenCalled();
  });
  it.each([
    { "x-forwarded-for": "127.0.0.1" }, { "x-real-ip": "127.0.0.1" },
    { origin: "https://external.example.test" }, { "sec-fetch-site": "cross-site" },
  ])("refuses forwarded or cross-site access before reading logs: %o", async extra => {
    expect((await request("", { Authorization: "Bearer installation-fixture", ...extra })).status).toBe(403);
    expect(read).not.toHaveBeenCalled();
  });
  it("allows a qualified installation operator without granting admin privileges", async () => {
    const response = await request("?file=api-server.log");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(read).toHaveBeenCalledWith("api-server.log");
  });
  it("rejects unsupported files and extra path parameters", async () => {
    expect((await request("?file=..%2F.env.offline")).status).toBe(400);
    expect((await request("?path=/etc/passwd")).status).toBe(400);
    expect(read).not.toHaveBeenCalled();
  });
  it("reports read failure without disclosing internal errors or claiming activation", async () => {
    read.mockRejectedValue(new Error("private diagnostic"));
    const response = await request();
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("private diagnostic");
  });
});
