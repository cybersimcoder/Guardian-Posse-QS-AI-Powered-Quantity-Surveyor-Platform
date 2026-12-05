import { describe, expect, it, vi } from "vitest";

vi.mock("@workspace/db", () => ({ pool: { query: vi.fn() } }));
import { buildActivityFeed, describeAuditEvent, describeReceipt, describeSpiderClawReceipt, type ActivityLoaders } from "./commandCenterActivity.js";

const missing = () => Object.assign(new Error("relation does not exist"), { code: "42P01" });

describe("command center activity wording", () => {
  it("describes an account calculation in plain English", () => {
    const e = describeAuditEvent({ id: 7, eventType: "calc_result", createdAt: "2026-12-01T10:00:00.000Z", method: "POST", path: null, statusCode: 200 });
    expect(e.sentence).toBe("You ran a calculation. It succeeded.");
    expect(e.actor).toBe("You");
    expect(e.approval).toBe("not-shown");
    expect(e.record).toEqual({ label: "Audit event #7", app: "qs", path: "/audit-evidence" });
  });

  it("marks agent approval requests and rejected callbacks honestly", () => {
    const req = describeAuditEvent({ id: 8, eventType: "agent_action.request", createdAt: "2026-12-01T10:00:00.000Z", method: null, path: null, statusCode: null });
    expect(req.sentence).toBe("Agent asked for approval to run an action. It was recorded.");
    expect(req.approval).toBe("requested");
    const rej = describeAuditEvent({ id: 9, eventType: "relay_callback_rejected", createdAt: "2026-12-01T10:00:00.000Z", method: null, path: null, statusCode: null });
    expect(rej.actor).toBe("System");
    expect(rej.result).toBe("rejected");
  });

  it("falls back to the stored event name instead of inventing an action", () => {
    const e = describeAuditEvent({ id: 10, eventType: "partner_careers_upsert", createdAt: "2026-12-01T10:00:00.000Z", method: null, path: null, statusCode: 500 });
    expect(e.sentence).toBe("You recorded a “partner careers upsert” event. It failed.");
  });

  it("describes receipts and SpiderClaw records with links to their source", () => {
    expect(describeReceipt({ id: 1, serial: 42, eventType: "data_access", resourceId: "r", issuedAt: "2026-12-01T10:00:00.000Z", outcome: "failure" }).sentence)
      .toBe("Your data access was receipted (receipt #42). Outcome: failure.");
    const sc = describeSpiderClawReceipt({ id: 3, platformId: "p1", platformName: "Pi 1", eventType: "heartbeat", createdAt: "2026-12-01T10:00:00.000Z" });
    expect(sc.sentence).toBe("SpiderClaw recorded a “heartbeat” receipt for Pi 1.");
    expect(sc.record.path).toBe("/spiderclaw-compliance");
  });
});

describe("command center activity feed", () => {
  it("reports missing sources as not connected and never fabricates entries", async () => {
    const loaders: ActivityLoaders = {
      audit: async () => ({ rows: [], routineCount24h: 3 }),
      receipts: async () => { throw missing(); },
      spiderclaw: async () => { throw new Error("boom"); },
    };
    const feed = await buildActivityFeed("Owner@Example.test", loaders, new Date("2026-12-05T00:00:00Z"));
    expect(feed.entries).toEqual([]);
    expect(feed.routineCount24h).toBe(3);
    const byId = Object.fromEntries(feed.sources.map(s => [s.id, s.state]));
    expect(byId).toEqual({ "account-audit": "connected", "account-receipts": "not_connected", "spiderclaw-receipts": "unavailable", "jacob-evidence": "not_connected" });
  });

  it("scopes account sources to the lower-cased owner and orders entries newest first", async () => {
    const seen: string[] = [];
    const loaders: ActivityLoaders = {
      audit: async (email) => { seen.push(email); return { rows: [{ id: 1, eventType: "calc_result", createdAt: "2026-12-01T00:00:00.000Z", method: null, path: null, statusCode: 200 }], routineCount24h: 0 }; },
      receipts: async (email) => { seen.push(email); return [{ id: 2, serial: 5, eventType: "data_access", resourceId: null, issuedAt: "2026-12-03T00:00:00.000Z", outcome: "success" }]; },
      spiderclaw: async () => [],
    };
    const feed = await buildActivityFeed("Owner@Example.test", loaders);
    expect(seen).toEqual(["owner@example.test", "owner@example.test"]);
    expect(feed.entries.map(e => e.id)).toEqual(["aur:2", "audit:1"]);
  });
});
