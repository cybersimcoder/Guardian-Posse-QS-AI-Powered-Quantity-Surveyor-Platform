import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { PgDialect } from "drizzle-orm/pg-core";
import { db } from "@workspace/db";
import { generateToken } from "../../middleware/security.js";
import router from "../recruiting-daily-brief.js";

vi.mock("@workspace/db", () => ({ db: { execute: vi.fn() } }));

const app = express();
app.use("/api", router);
let server: http.Server;
const ready = new Promise<string>((resolve) => {
  server = app.listen(0, "127.0.0.1", () => {
    resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  });
});

afterAll(async () => {
  await ready;
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

beforeEach(() => { vi.mocked(db.execute).mockReset(); });

describe("Talent Scout daily brief", () => {
  it("rejects anonymous and invalid tokens before querying any recruiting data", async () => {
    const base = await ready;
    for (const headers of [{}, { Authorization: "Bearer invalid" }]) {
      const response = await fetch(`${base}/api/recruiting/agent/daily-brief`, { headers });
      expect(response.status).toBe(401);
    }
    expect(db.execute).not.toHaveBeenCalled();
  });

  it("reads only the authenticated owner's contacts and drafts without sending", async () => {
    const owner = "recruiter@example.com";
    const dialect = new PgDialect();
    const queries: Array<{ text: string; params: unknown[] }> = [];
    vi.mocked(db.execute).mockImplementation(async (query) => {
      const { sql: text, params } = dialect.sqlToQuery(query);
      queries.push({ text, params });
      if (queries.length === 1) {
        return { rows: [{
          id: 7, contact_id: 9, candidate_name: "Candidate A", role_title: "Engineer",
          stage: "new", last_activity_at: "2026-09-22T13:00:00Z", latest_message_status: null,
        }] } as any;
      }
      return { rows: [{
        id: 41, contact_id: 9, candidate_name: "Candidate A", role_title: "Engineer",
        created_at: "2026-09-22T14:00:00Z",
      }] } as any;
    });
    const response = await fetch(`${await ready}/api/recruiting/agent/daily-brief`, {
      headers: { Authorization: `Bearer ${generateToken(owner, true)}` },
    });
    expect(response.status).toBe(200);
    const brief = await response.json();
    expect(brief.counts).toEqual({ tracked: 1, overdue: 1, replies: 0, drafts: 1 });
    expect(brief.proposals).toEqual([expect.objectContaining({
      id: "draft-41", kind: "draft", contactId: 9, draftMessageId: 41,
    })]);
    expect(JSON.stringify(brief)).not.toContain("bodyMd");
    expect(queries).toHaveLength(2);
    expect(queries[0].text).toContain("p.owner_email");
    expect(queries[0].text).toContain("c.owner_email");
    expect(queries[0].params).toEqual([owner, owner, true, owner]);
    expect(queries[1].text).toContain("m.status = 'draft'");
    expect(queries[1].text).toContain("c.owner_email");
    expect(queries[1].params).toEqual([owner, owner, true]);
  });

  it("does not request agent-loop draft metadata for a non-admin user", async () => {
    const owner = "staff@example.com";
    const dialect = new PgDialect();
    const queries: Array<{ text: string; params: unknown[] }> = [];
    vi.mocked(db.execute).mockImplementation(async (query) => {
      const { sql: text, params } = dialect.sqlToQuery(query);
      queries.push({ text, params });
      return { rows: [] } as any;
    });
    const response = await fetch(`${await ready}/api/recruiting/agent/daily-brief`, {
      headers: { Authorization: `Bearer ${generateToken(owner, false)}` },
    });
    expect(response.status).toBe(200);
    expect((await response.json()).counts.drafts).toBe(0);
    expect(queries).toHaveLength(2);
    expect(queries[0].params).toEqual([owner, owner, false, owner]);
    expect(queries[1].params).toEqual([owner, owner, false]);
    expect(queries[1].text).toContain("s.created_by");
  });
});