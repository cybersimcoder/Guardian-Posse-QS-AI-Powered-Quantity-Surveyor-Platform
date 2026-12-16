import { describe, expect, it, vi } from "vitest";

vi.mock("@workspace/db", () => ({ pool: { query: vi.fn() } }));
import {
  buildActivityFeed,
  describeAuditEvent,
  describeJacobEvidenceAnswer,
  describeNucleusReceipt,
  describePi1GovernanceEvent,
  describeReceipt,
  describeSpiderClawReceipt,
  type ActivityLoaders,
} from "./commandCenterActivity.js";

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

  it("describes receipts, SpiderClaw records and Jacob evidence answers with links to their source", () => {
    expect(describeReceipt({ id: 1, serial: 42, eventType: "data_access", resourceId: "r", issuedAt: "2026-12-01T10:00:00.000Z", outcome: "failure" }).sentence)
      .toBe("Your data access was receipted (receipt #42). Outcome: failure.");
    const sc = describeSpiderClawReceipt({ id: 3, platformId: "p1", platformName: "Pi 1", eventType: "heartbeat", createdAt: "2026-12-01T10:00:00.000Z" });
    expect(sc.sentence).toBe("SpiderClaw recorded a “heartbeat” receipt for Pi 1.");
    expect(sc.record.path).toBe("/spiderclaw-compliance");

    const j3 = describeJacobEvidenceAnswer({
      id: 14, track: "cmmc-l2", topicId: "cmmc-l2-ac", questionFingerprint: "abc123",
      sourceIds: ["l2-guide", "nist-800-171", "cmmc-rule"], reviewStatus: "needs_human_review", createdAt: "2026-12-04T10:00:00.000Z",
    });
    expect(j3.actor).toBe("Jacob");
    expect(j3.sentence).toBe("Jacob drafted an evidence answer citing 3 sources. A person still needs to review it.");
    expect(j3.record).toEqual({ label: "Jacob evidence draft #14", app: "evidence", path: "/jacob" });

    const j1 = describeJacobEvidenceAnswer({
      id: 15, track: "fedramp", topicId: "fedramp-rules", questionFingerprint: "def456",
      sourceIds: ["fedramp-rules"], reviewStatus: "needs_human_review", createdAt: "2026-12-04T11:00:00.000Z",
    });
    expect(j1.sentence).toBe("Jacob drafted an evidence answer citing 1 source. A person still needs to review it.");
  });
});

describe("command center activity feed", () => {
  it("reports missing sources as not connected and read errors as unavailable without fabricating entries", async () => {
    const loaders: ActivityLoaders = {
      audit: async () => ({ rows: [], routineCount24h: 3 }),
      receipts: async () => { throw missing(); },
      spiderclaw: async () => { throw new Error("boom"); },
      jacobEvidence: async () => { throw missing(); },
    };
    const feed = await buildActivityFeed("Owner@Example.test", loaders, new Date("2026-12-05T00:00:00Z"));
    expect(feed.entries).toEqual([]);
    expect(feed.routineCount24h).toBe(3);
    const byId = Object.fromEntries(feed.sources.map(s => [s.id, s.state]));
    expect(byId).toEqual({
      "account-audit": "connected",
      "account-receipts": "not_connected",
      "spiderclaw-receipts": "unavailable",
      "jacob-evidence": "not_connected",
    });

    const unavailableFeed = await buildActivityFeed("Owner@Example.test", {
      ...loaders,
      jacobEvidence: async () => { throw new Error("db timeout"); },
    });
    expect(unavailableFeed.sources.find(s => s.id === "jacob-evidence")?.state).toBe("unavailable");
  });

  it("scopes account sources (including Jacob evidence answers) to the lower-cased owner and orders entries newest first", async () => {
    const seen: string[] = [];
    const loaders: ActivityLoaders = {
      audit: async (email) => { seen.push(`audit:${email}`); return { rows: [{ id: 1, eventType: "calc_result", createdAt: "2026-12-01T00:00:00.000Z", method: null, path: null, statusCode: 200 }], routineCount24h: 0 }; },
      receipts: async (email) => { seen.push(`receipts:${email}`); return [{ id: 2, serial: 5, eventType: "data_access", resourceId: null, issuedAt: "2026-12-03T00:00:00.000Z", outcome: "success" }]; },
      spiderclaw: async () => [],
      jacobEvidence: async (email) => {
        seen.push(`jacob:${email}`);
        return [{
          id: 9, track: "cmmc-l2", topicId: "cmmc-l2-ac", questionFingerprint: "fp-hash",
          sourceIds: ["s1", "s2", "s3"], reviewStatus: "needs_human_review", createdAt: "2026-12-04T00:00:00.000Z",
        }];
      },
    };
    const feed = await buildActivityFeed("Owner@Example.test", loaders);
    expect(seen).toEqual(["audit:owner@example.test", "receipts:owner@example.test", "jacob:owner@example.test"]);
    expect(feed.entries.map(e => e.id)).toEqual(["jacob-evidence:9", "aur:2", "audit:1"]);
    expect(feed.sources.find(s => s.id === "jacob-evidence")?.state).toBe("connected");
    expect(feed.sources.find(s => s.id === "jacob-evidence")?.count).toBe(1);
  });

  it("wires Pi 1 governance packets, staleness incidents, and signed Nucleus field receipts into the feed", async () => {
    const loaders: ActivityLoaders = {
      audit: async () => ({ rows: [], routineCount24h: 0 }),
      receipts: async () => [],
      spiderclaw: async () => [],
      jacobEvidence: async () => [],
      pi1Governance: async () => [
        { id: "101", kind: "receipt", nodeLabel: "pi1-sovereign", status: "verified", occurredAt: "2026-12-16T12:00:00.000Z" },
        { id: "102", kind: "incident", nodeLabel: "pi1-sovereign", status: "open", occurredAt: "2026-12-16T12:05:00.000Z" },
      ],
      nucleusReceipts: async () => [
        { receiptId: "rcpt-1", nodeId: "pi1-encoder", type: "compression_batch", blockCount: 4, chainValid: true, createdAt: "2026-12-16T12:10:00.000Z" },
      ],
    };
    const feed = await buildActivityFeed("Owner@Example.test", loaders);
    expect(feed.entries.map(e => e.id)).toEqual(["nucleus:rcpt-1", "pi1-incident:102", "pi1-receipt:101"]);
    expect(describePi1GovernanceEvent({ id: "102", kind: "incident", nodeLabel: "pi1-sovereign", status: "open", occurredAt: "2026-12-16T12:05:00.000Z" }).result).toBe("failed");
    expect(describeNucleusReceipt({ receiptId: "rcpt-1", nodeId: "pi1-encoder", type: "compression_batch", blockCount: 4, chainValid: true, createdAt: "2026-12-16T12:10:00.000Z" }).record.path).toBe("/nucleus-telemetry");
    expect(feed.sources.find(s => s.id === "pi1-governance")?.state).toBe("connected");
    expect(feed.sources.find(s => s.id === "nucleus-field-receipts")?.state).toBe("connected");
  });
});
