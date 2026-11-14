import express from "express";
import type { Server } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ overview: vi.fn(), list: vi.fn(), create: vi.fn(), read: vi.fn() }));
const live = vi.hoisted(() => ({ activity: vi.fn(), receipts: vi.fn(), chains: vi.fn(), verify: vi.fn(), clock: vi.fn(), retain: vi.fn() }));
const demo = vi.hoisted(() => ({ create: vi.fn(), list: vi.fn(), read: vi.fn() }));
const native = vi.hoisted(() => ({ state: vi.fn(), approve: vi.fn(), collect: vi.fn() }));
vi.mock("../services/nativeHubLogEvidence.js", () => ({
  nativeLogState: native.state, setNativeLogApproval: native.approve, collectNativeLogs: native.collect,
}));
vi.mock("../services/radiologicalEvidence.js", () => ({
  createRadiologicalEvidenceRun: demo.create, listRadiologicalEvidenceRuns: demo.list, readRadiologicalEvidenceRun: demo.read,
}));
vi.mock("../services/auditEvidenceLive.js", () => ({
  listOwnerAuditActivity: live.activity, listOwnerAuditReceipts: live.receipts, listOwnerAuditChains: live.chains, verifyOwnerAuditChain: live.verify,
}));
vi.mock("../services/auditClockEvidence.js", () => ({ auditClockState: live.clock, retainAuditClock: live.retain }));
vi.mock("../middleware/security.js", () => ({
  requirePlatformAuth: (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (!req.headers["x-test-native"]) { res.status(403).json({ error: "native only" }); return; }
    (req as any).macOwner = req.headers["x-test-native"] === "device"; next();
  },
  requirePlatformAdmin: (_req: express.Request, _res: express.Response, next: express.NextFunction) => next(),
  getUserEmail: (req: express.Request) => req.headers["x-test-actor"] === "owner" ? "owner@example.test" : null,
  requireAuth: (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.headers["x-test-actor"] !== "owner") { res.status(401).json({ error: "Unauthorized" }); return; } next();
  },
}));
vi.mock("../services/auditEvidenceArchives.js", () => ({
  AuditArchiveError: class extends Error {},
  auditEvidenceOverview: mocks.overview, listAuditArchives: mocks.list, createAuditArchive: mocks.create, readOwnedAuditArchive: mocks.read,
}));
import router from "./audit-evidence.js";
let server: Server, base: string;
const id = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa", headers = { "x-test-actor": "owner" };
beforeEach(async () => {
  vi.clearAllMocks();
  mocks.list.mockResolvedValue({ archives: [], truncated: false });
  mocks.read.mockResolvedValue({ record: {}, bytes: Buffer.from("{}") });
  native.state.mockResolvedValue({ collectionAvailable: true, installationId: "synthetic", directory: "/synthetic/logs",
    quotaUsed: 0, quotaLimit: 100, sources: [], batches: [], truncated: false, latestCollection: null, gaps: ["Pi files not collected"] });
  native.approve.mockResolvedValue(undefined); native.collect.mockResolvedValue({ results: [] });
  live.activity.mockResolvedValue({ events: [], nextBeforeId: null, scope: "authenticated-account" });
  live.receipts.mockResolvedValue({ receipts: [], nextBeforeId: null, limitation: "not verified" });
  live.chains.mockResolvedValue({ chains: [], truncated: false });
  const app = express(); app.use(express.json()); app.use("/api", router);
  app.get("/api/unrelated", (_req, res) => res.json({ ok: true }));
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api`;
});
afterEach(async () => { await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); });
describe("owner-bound audit archive endpoints", () => {
  it("requires verified identity to read native coverage and device-owner authority for writes", async () => {
    expect((await fetch(`${base}/audit-evidence/native-logs`)).status).toBe(401);
    expect((await fetch(`${base}/audit-evidence/native-logs`, { headers })).status).toBe(200);
    for (const authority of [undefined, "local-human"]) {
      const h = { ...headers, "Content-Type": "application/json", ...(authority ? { "x-test-native": authority } : {}) };
      expect((await fetch(`${base}/audit-evidence/native-logs/approval`, { method: "POST", headers: h,
        body: JSON.stringify({ source: "api-server", approved: true }) })).status).toBe(403);
    }
    expect(native.approve).not.toHaveBeenCalled();
  });
  it("rejects arbitrary paths, submitted owners and collector assertions, and uses server owner scope", async () => {
    const h = { ...headers, "Content-Type": "application/json", "x-test-native": "device" };
    for (const body of [{ source: "../../secrets", approved: true }, { source: "api-server", approved: true, owner: "other@example.test" }])
      expect((await fetch(`${base}/audit-evidence/native-logs/approval`, { method: "POST", headers: h, body: JSON.stringify(body) })).status).toBe(400);
    expect((await fetch(`${base}/audit-evidence/native-logs/approval`, { method: "POST", headers: h,
      body: JSON.stringify({ source: "api-server", approved: true }) })).status).toBe(200);
    expect(native.approve).toHaveBeenCalledWith("owner@example.test", "api-server", true);
    expect((await fetch(`${base}/audit-evidence/native-logs/collect`, { method: "POST", headers: h, body: '{"path":"/tmp/arbitrary"}' })).status).toBe(400);
    expect((await fetch(`${base}/audit-evidence/native-logs/collect`, { method: "POST", headers: h, body: '{}' })).status).toBe(200);
    expect(native.collect).toHaveBeenCalledWith("owner@example.test");
  });
  it("denies anonymous inventory, capture, history, download and verification", async () => {
    for (const [route, method] of [["", "GET"], ["/archives", "GET"], ["/archives", "POST"], [`/archives/${id}/download`, "GET"], [`/archives/${id}/verify`, "GET"],
      ["/activity", "GET"], ["/receipts", "GET"], ["/chains", "GET"], ["/chains/verify?stream=other", "GET"], ["/clock", "GET"], ["/clock/observations", "POST"]]) {
      expect((await fetch(`${base}/audit-evidence${route}`, { method })).status).toBe(401);
    }
    expect(mocks.read).not.toHaveBeenCalled(); expect(mocks.create).not.toHaveBeenCalled();
    expect((await fetch(`${base}/audit-evidence/radiological-demo`, { method: "POST" })).status).toBe(401);
    expect((await fetch(`${base}/audit-evidence/radiological-demo`, { method: "GET" })).status).toBe(401);
    expect(demo.create).not.toHaveBeenCalled();
  });
  it("rejects invalid radiological input and actor injection before any calculation or persistence", async () => {
    const input = { grossCounts: 2400, backgroundCounts: 400, sampleMinutes: 10, backgroundMinutes: 10, efficiency: .25, areaCm2: 100 };
    for (const body of [{ ...input, efficiency: 0 }, { ...input, owner: "other" }, { ...input, grossCounts: -1 }, { ...input, sampleMinutes: 0 }]) {
      const response = await fetch(`${base}/audit-evidence/radiological-demo`, { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(body) });
      expect(response.status).toBe(400);
    }
    expect(demo.create).not.toHaveBeenCalled();
  });
  it("protects live logs/receipts/chain browsing with server-derived ownership and bounded cursors", async () => {
    expect((await fetch(`${base}/audit-evidence/activity?beforeId=77`, { headers })).status).toBe(200);
    expect(live.activity).toHaveBeenCalledWith("owner@example.test", 77);
    expect((await fetch(`${base}/audit-evidence/receipts`, { headers })).status).toBe(200);
    expect(live.receipts).toHaveBeenCalledWith("owner@example.test", undefined);
    expect((await fetch(`${base}/audit-evidence/chains`, { headers })).status).toBe(200);
    expect(live.chains).toHaveBeenCalledWith("owner@example.test");
    expect((await fetch(`${base}/audit-evidence/activity?beforeId=-1`, { headers })).status).toBe(400);
    expect((await fetch(`${base}/audit-evidence/chains/verify`, { headers })).status).toBe(400);
  });
  it("rejects caller-supplied synchronization reports and time-setting commands", async () => {
    const response = await fetch(`${base}/audit-evidence/clock/observations`, { method: "POST",
      headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ synchronized: true, server: "arbitrary", setTime: true }) });
    expect(response.status).toBe(400); expect(live.retain).not.toHaveBeenCalled();
  });
  it("derives account scope from verified session, sets no-store and leaves unrelated APIs alone", async () => {
    const result = await fetch(`${base}/audit-evidence/archives`, { headers });
    expect(result.status).toBe(200); expect(result.headers.get("cache-control")).toBe("private, no-store");
    expect(mocks.list).toHaveBeenCalledWith("owner@example.test");
    expect((await fetch(`${base}/unrelated`)).status).toBe(200);
  });
  it("refuses caller-selected owners, arbitrary file paths and injected archive payloads", async () => {
    const result = await fetch(`${base}/audit-evidence/archives`, { method: "POST",
      headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ owner: "other", path: "/etc/passwd" }) });
    expect(result.status).toBe(400); expect(mocks.create).not.toHaveBeenCalled();
  });
  it("reports checksum verification without promoting it to a signature or receipt-chain verification", async () => {
    const response = await fetch(`${base}/audit-evidence/archives/${id}/verify`, { headers });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ checksumVerified: true, signatureVerified: false, receiptChainsVerified: false });
    expect(mocks.read).toHaveBeenCalledWith("owner@example.test", id);
  });
  it("validates references before storage read and returns exact JSON downloads", async () => {
    expect((await fetch(`${base}/audit-evidence/archives/invalid/download`, { headers })).status).toBe(400);
    expect(mocks.read).not.toHaveBeenCalled();
    const response = await fetch(`${base}/audit-evidence/archives/${id}/download`, { headers });
    expect(response.headers.get("content-disposition")).toContain(id); expect(await response.text()).toBe("{}");
  });
});
