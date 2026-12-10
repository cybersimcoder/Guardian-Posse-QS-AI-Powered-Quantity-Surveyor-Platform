import express from "express";
import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { isPentestPiKeyReadPath } from "../lib/pentestPiKeyReadPath.js";

const fixture = vi.hoisted(() => ({
  query: vi.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
  authorize: vi.fn().mockResolvedValue({ ok: false, reason: "campaign_not_approved" }),
  journal: vi.fn().mockResolvedValue({}),
}));
vi.mock("@workspace/db", () => ({ pool: { query: fixture.query } }));
vi.mock("../services/pentestCampaignGovernance.js", () => ({
  assertCampaignExecutionAllowed: fixture.authorize,
  getCampaign: vi.fn().mockResolvedValue(null),
}));
vi.mock("../lib/cloudPilotBootPolicy.js", () => ({ CLOUD_PILOT_BUILD: true }));
vi.mock("../services/pentestPiLifecycle.js", () => ({
  appendPiLifecycleEvent: fixture.journal,
  pentestPiRequestHash: () => "a".repeat(64),
}));

describe("SpiderClaw operational bridge", () => {
  let server: Server, base: string;
  let browserAuthCalls = 0;
  beforeAll(async () => {
    vi.stubEnv("PENTEST_API_KEY", "synthetic-bridge-key");
    await import("./pentest-pi.js");
    const { default: router } = await import("./nucleus-c2.js");
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => {
      if (isPentestPiKeyReadPath(req.method, req.originalUrl) || req.method === "POST") return next();
      browserAuthCalls++;
      res.status(500).json({ error: "browser_provider_unavailable_fixture" });
    });
    app.use("/api", router);
    server = app.listen(0, "127.0.0.1");
    await new Promise<void>(resolve => server.once("listening", resolve));
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/nucleus/c2/pentest`;
  });
  beforeEach(() => {
    fixture.query.mockReset().mockResolvedValue({ rows: [], rowCount: 0 });
    fixture.authorize.mockClear(); fixture.journal.mockClear();
    browserAuthCalls = 0;
  });
  afterAll(async () => {
    await new Promise<void>(resolve => server.close(() => resolve()));
    vi.unstubAllEnvs();
  });
  const headers = { authorization: "Bearer synthetic-bridge-key" };

  it.each(["findings", "nodes"])("rejects unauthenticated and wrong-key %s reads", async path => {
    for (const authorization of ["", "Bearer wrong-key"]) {
      expect((await fetch(`${base}/${path}`, { headers: { authorization } })).status).toBe(401);
    }
    expect(browserAuthCalls).toBe(0);
    expect(fixture.query).not.toHaveBeenCalled();
  });
  it("distinguishes missing configuration from rejected credentials", async () => {
    vi.stubEnv("PENTEST_API_KEY", "");
    vi.stubEnv("PENTEST_PI_MODE", "1");
    expect((await fetch(`${base}/nodes`, { headers })).status).toBe(503);
    vi.stubEnv("PENTEST_API_KEY", "synthetic-bridge-key");
  });
  it("registers maintained handlers without claiming a connected device", async () => {
    const response = await fetch(`${base}/findings`, { headers });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect((await response.json()).bridge).toMatchObject({
      nodeGetterRegistered: true, dispatchRegistered: true,
      status: "registered_not_device_verified",
      evidenceScope: "pentest_registry_not_sovereign_signed_fleet",
      findingsRetention: "process_memory_resets_on_restart",
    });
  });
  it("recovers the same durable assessment identity on repeated reads", async () => {
    fixture.query.mockResolvedValue({ rows: [{
      node_id: "assessment-existing", platform: "pi", hak5_devices: [],
      first_seen: new Date(), last_seen: new Date(0), pending_count: 0,
    }] });
    for (let navigation = 0; navigation < 2; navigation++) {
      const response = await fetch(`${base}/nodes`, { headers });
      expect(response.status).toBe(200);
      expect((await response.json()).nodes[0]).toMatchObject({ nodeId: "assessment-existing", online: false });
    }
    expect(fixture.query.mock.calls.every(([sql]) => String(sql).includes("FROM pentest_nodes"))).toBe(true);
  });
  it("never turns a registry outage into an empty authorized result", async () => {
    fixture.query.mockRejectedValueOnce(new Error("synthetic database outage"));
    const failed = await fetch(`${base}/nodes`, { headers });
    expect(failed.status).toBe(503);
    expect(await failed.json()).toEqual({ error: "pentest_registry_unavailable" });
    const recovered = await fetch(`${base}/nodes`, { headers });
    expect(recovered.status).toBe(200);
    expect((await recovered.json()).nodes).toEqual([]);
  });
  it.each(["0", "-1", "NaN", "101", "1.5"])("rejects invalid limit %s", async limit => {
    expect((await fetch(`${base}/findings?limit=${limit}`, { headers })).status).toBe(400);
  });
  it("uses maintained approval and journal gates, not registration as command authority", async () => {
    const response = await fetch(`${base}/dispatch`, {
      method: "POST", headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ nodeId: "assessment-existing", engagementId: "eng",
        campaignId: "not-approved", targetHostname: "host.example", command: "status_check" }),
    });
    expect(response.status).toBe(403);
    expect(fixture.authorize).toHaveBeenCalledWith("not-approved", "host.example", "status_check");
    expect(fixture.journal).toHaveBeenCalled();
  });
  it("does not exempt writes or adjacent paths from browser middleware", () => {
    expect(isPentestPiKeyReadPath("POST", "/api/nucleus/c2/pentest/dispatch")).toBe(false);
    expect(isPentestPiKeyReadPath("GET", "/api/nucleus/c2/pentest/nodes/private")).toBe(false);
  });
});
