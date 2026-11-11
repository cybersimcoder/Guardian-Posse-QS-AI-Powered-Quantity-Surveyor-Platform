import express from "express";
import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { LocalGovernorDatabase } from "../lib/local-governor.js";
import { createMacHubNetworkRouter } from "./mac-hub-network.js";
import { observeMacNetwork } from "../services/macHubNetworking.js";

vi.mock("@workspace/db", () => ({ pool: {} }));
vi.mock("../middleware/security.js", () => ({
  requirePlatformAuth: (_req: any, res: any) => res.status(401).json({ error: "fixture_requires_auth" }),
}));
const actor = "11111111-1111-4111-8111-111111111111";
let role: string | null = "admin";
const database: LocalGovernorDatabase = {
  connect: async () => ({
    query: async (text, values) => ({
      rows: text.includes("FROM platform_users") && role && values?.[0] === actor ? [{ role }] : [],
    }),
    release: () => {},
  }),
};
const observe = vi.fn(async () => observeMacNetwork(async (file, args) => {
  if (file.includes("sw_vers")) return "26.0";
  if (file.includes("/route")) return "interface: en0";
  if (args[0] === "-listnetworkserviceorder") return "(1) Wi-Fi\n(Hardware Port: Wi-Fi, Device: en0)\n(2) Test\n(Hardware Port: Ethernet, Device: en8)\n";
  return "192.0.2.53";
}, "darwin", "arm64"));
let server: Server, base: string;
const prefix = "/platform/hub-network";
beforeAll(async () => {
  const app = express(); app.use(express.json({ limit: "16kb" }));
  app.use(createMacHubNetworkRouter(database, (req: any, _res, next) => {
    req.platformUserId = req.headers["x-fixture-user"];
    req.platformRole = "admin"; // stale JWT role must not grant access
    if (req.headers["x-fixture-clerk"]) req.user = { claims: { source: "clerk", sub: actor } };
    next();
  }, observe));
  app.get("/unrelated", (_req, res) => res.json({ ok: true }));
  server = await new Promise<Server>(resolve => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  const address = server.address() as { port: number }; base = `http://127.0.0.1:${address.port}`;
});
afterAll(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
beforeEach(() => { role = "admin"; observe.mockClear(); });
const request = (path: string, body?: unknown, headers: Record<string, string> = { "x-fixture-user": actor }) =>
  fetch(`${base}${prefix}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { ...headers, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
describe("Mac networking local-admin routes", () => {
  it("does not intercept unrelated routes or expose any execution endpoint", async () => {
    expect((await fetch(`${base}/unrelated`)).status).toBe(200);
    expect((await request("/execute", {})).status).toBe(404);
    expect((await request("/approve", {})).status).toBe(404);
    expect((await request("/status")).headers.get("cache-control")).toBe("no-store");
  });
  it("requires a stable local identity, never browser cookies or Clerk claims", async () => {
    for (const headers of [{}, { "x-fixture-user": "admin@example.invalid" },
      { "x-fixture-user": actor, Cookie: "clerk=fixture" }, { "x-fixture-user": actor, "x-fixture-clerk": "1" }]) {
      expect((await request("/status", undefined, headers)).status).toBe(401);
    }
    expect(observe).not.toHaveBeenCalled();
  });
  it("checks current active role and denies stale-token admin privileges", async () => {
    for (const forbidden of ["viewer", "operator"]) {
      role = forbidden; expect((await request("/observe", {})).status).toBe(403);
    }
    role = null; expect((await request("/status")).status).toBe(401);
    role = "superAdmin"; expect((await request("/status")).status).toBe(200);
    expect(observe).not.toHaveBeenCalled();
  });
  it("status does not trigger native observation or claim pairing or enforcement", async () => {
    const status = await (await request("/status")).json();
    expect(status).toMatchObject({ state: "NOT_READY", adminOnly: true,
      executionEnabled: false, cloudAuthority: "NOT_PAIRED", regulatoryApplicability: "UNCONFIGURED" });
    expect(observe).not.toHaveBeenCalled();
  });
  it("rejects runtime overrides and arbitrary operation fields", async () => {
    expect((await request("/observe", { nativeHost: true })).status).toBe(400);
    expect((await request("/observe?platform=darwin", {})).status).toBe(400);
    expect((await request("/status?admin=true")).status).toBe(400);
    expect(observe).not.toHaveBeenCalled();
  });
  it("performs explicit reads and reobserves when creating an unsigned draft", async () => {
    const baseline = await (await request("/observe", {})).json();
    const input = { service: "Test", domain: "mint", dnsServers: ["198.51.100.53"],
      observedDigest: baseline.digest, reason: "Review isolated service configuration" };
    const response = await request("/draft", input);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ state: "DRAFT_UNAPPROVED", signed: false,
      approval: null, executionEnabled: false, applicability: { state: "UNCONFIGURED" } });
    expect(observe).toHaveBeenCalledTimes(2);
    expect((await request("/draft", { ...input, service: "Wi-Fi" })).status).toBe(409);
    expect((await request("/draft", { ...input, observedDigest: "f".repeat(64) })).status).toBe(409);
  });
});
