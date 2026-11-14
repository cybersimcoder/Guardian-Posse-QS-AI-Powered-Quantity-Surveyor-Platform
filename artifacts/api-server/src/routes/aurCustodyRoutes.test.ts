import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
const mocks = vi.hoisted(() => {
  process.env.SESSION_SECRET = "public-fixture-custody-route-session-secret-only";
  return { retain: vi.fn(), list: vi.fn(), read: vi.fn(), baseline: vi.fn(), state: vi.fn(), run: vi.fn(), ack: vi.fn() };
});
vi.mock("../services/aurCustody.js", () => ({ retainAurCustody: mocks.retain, listAurCustody: mocks.list,
  readOwnedAurCustody: mocks.read, ownedAurCustodyBaseline: mocks.baseline }));
vi.mock("../services/aurMonitor.js", () => ({ aurMonitorState: mocks.state, runAurMonitor: mocks.run, acknowledgeAurMonitorAlert: mocks.ack }));
import router from "./aurCustodyRoutes.js";
import { generateToken } from "../middleware/security.js";
const id = "11111111-1111-4111-8111-111111111111";
const report = { state: "unavailable", checkedAt: "2026-11-12T12:00:00Z", continuityValid: false,
  baselineCount: 0, currentCount: 0, addedCount: 0, wholeHistoryAuthenticated: false,
  issues: ["protected-baseline-not-configured"], independentCustodyVerified: false, recipientDeliveryVerified: false };
let server: Server, origin: string;
beforeAll(async () => {
  const app = express(); app.use(express.json()); app.use("/api/audittrail", router);
  server = await new Promise(resolve => { const listener = app.listen(0, "127.0.0.1", () => resolve(listener)); });
  const address = server.address(); origin = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}/api/audittrail`;
});
afterAll(() => new Promise<void>(resolve => server.close(() => resolve())));
beforeEach(() => {
  Object.values(mocks).forEach(mock => mock.mockReset());
  mocks.list.mockResolvedValue({ snapshots: [], truncated: false }); mocks.run.mockResolvedValue(report);
  mocks.state.mockResolvedValue({ enabled: false, baselineConfigured: false, freshness: "not-observed", lastRun: null,
    alerts: [], alertsTruncated: false, limitation: "Not independently qualified." });
  mocks.read.mockResolvedValue(Buffer.from('{"schema":"fixture"}'));
});
function headers(admin = true) { return { Authorization: `Bearer ${generateToken("admin@example.invalid", admin)}`, "Content-Type": "application/json" }; }
describe("custody and monitor authority boundaries", () => {
  it("requires real authenticated admin authority on every endpoint", async () => {
    for (const [url, method] of [["custody", "GET"], ["custody", "POST"], ["monitor", "GET"], ["monitor/run", "POST"],
      [`custody/${id}/bundle`, "GET"], [`custody/${id}/baseline`, "GET"], [`monitor/alerts/${id}/acknowledge`, "POST"]]) {
      for (const auth of [{}, headers(false)])
        expect([401, 403]).toContain((await fetch(`${origin}/${url}`, { method, headers: auth })).status);
    }
    Object.values(mocks).forEach(mock => expect(mock).not.toHaveBeenCalled());
  });
  it("does not accept a replacement owner or baseline in a request", async () => {
    expect((await fetch(`${origin}/custody`, { method: "POST", headers: headers(), body: JSON.stringify({ owner: "other" }) })).status).toBe(400);
    expect((await fetch(`${origin}/monitor/run`, { method: "POST", headers: headers(), body: JSON.stringify({ baseline: "infer-from-db" }) })).status).toBe(400);
    expect(mocks.retain).not.toHaveBeenCalled(); expect(mocks.run).not.toHaveBeenCalled();
  });
  it("binds downloads to the signed account rather than a claimed header", async () => {
    const response = await fetch(`${origin}/custody/${id}/bundle`, { headers: { ...headers(), "X-User-Email": "other@example.invalid" } });
    expect(response.status).toBe(200); expect(response.headers.get("cache-control")).toContain("no-store");
    expect(mocks.read).toHaveBeenCalledWith("admin@example.invalid", id);
  });
  it("returns visible unqualified monitor state instead of enabling or rebasing automatically", async () => {
    const response = await fetch(`${origin}/monitor/run`, { method: "POST", headers: headers(), body: "{}" });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ state: "unavailable", continuityValid: false, recipientDeliveryVerified: false });
  });
  it("rejects empty acknowledgements and redacts unexpected service failures", async () => {
    const denied = await fetch(`${origin}/monitor/alerts/${id}/acknowledge`, { method: "POST", headers: headers(),
      body: JSON.stringify({ note: "               " }) });
    expect(denied.status).toBe(400); expect(mocks.ack).not.toHaveBeenCalled();
    mocks.list.mockRejectedValue(new Error("private-fixture-detail"));
    const failed = await fetch(`${origin}/custody`, { headers: headers() });
    expect(failed.status).toBe(503); expect(await failed.text()).not.toContain("private-fixture-detail");
  });
});
