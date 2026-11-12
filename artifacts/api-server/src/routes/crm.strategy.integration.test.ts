import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { db, crmContacts, crmStrategySources } from "@workspace/db";
import { eq } from "drizzle-orm";
import { generateToken } from "../middleware/security.js";
import { crmRouter } from "./crm.js";
import { crmLeadStrategyInput, type CrmLeadStrategy } from "../services/crmLeadStrategy.js";

const fixture = vi.hoisted(() => ({ failAudit: false }));
vi.mock("../services/crmAuditLog.js", async original => {
  const actual = await original<typeof import("../services/crmAuditLog.js")>();
  return { ...actual, appendCrmAuditLogInTransaction: async (...args: Parameters<typeof actual.appendCrmAuditLogInTransaction>) => {
    if (fixture.failAudit) throw new Error("synthetic strategy audit failure");
    return actual.appendCrmAuditLogInTransaction(...args);
  } };
});

describe.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")("contact strategy and read-only preparation — disposable PostgreSQL", () => {
  let server: Server, base: string, contactId: number;
  const strategy: CrmLeadStrategy = {
    priority: "A", priorityRationale: "Operator-reviewed conversation", relationshipType: "channel_partner",
    engagementStrategy: "Explore a referral path", followUpPlan: "Call three business days after an actual sent email",
    companyCoordinationNotes: "Coordinate with the lead contact", verificationFlags: ["Confirm phone"],
    source: "Operator note; fixture only",
  };
  const request = async (path: string, method = "GET", body?: object, token: string | null = generateToken("strategy-fixture@example.test", true)) => {
    const response = await fetch(`${base}${path}`, {
      method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, body: await response.json() };
  };
  beforeAll(async () => {
    const app = express(); app.use(express.json()); app.use(crmRouter);
    server = await new Promise<Server>(resolve => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const [contact] = await db.insert(crmContacts).values({
      firstName: "Strategy", lastName: "Fixture", email: "clear@example.test",
      stage: "negotiation", company: "Retained Company", notes: "Retained notes",
      assignedTo: "retained@example.test", omegaScore: 0.77,
    }).returning();
    contactId = contact.id;
  });
  afterAll(async () => {
    fixture.failAudit = false; server?.closeAllConnections();
    if (server) await new Promise<void>(resolve => server.close(() => resolve()));
  });
  it("protects source proposals and edits behind the existing CRM authentication", async () => {
    expect((await request("/strategy-import-review/eteba-2026", "GET", undefined, null)).status).toBe(401);
    expect((await request(`/contacts/${contactId}`, "PATCH", { leadStrategy: strategy }, null)).status).toBe(401);
    expect((await request("/strategy-import-review/eteba-2026", "GET", undefined, "invalid")).status).toBe(401);
  });
  it("returns a clear unavailable state when this environment has no source", async () => {
    expect((await request("/strategy-import-review/eteba-2026")).status).toBe(404);
  });
  it("saves and reloads priority without changing qualification, notes, assignment or scoring", async () => {
    const saved = await request(`/contacts/${contactId}`, "PATCH", { leadStrategy: strategy });
    expect(saved.status).toBe(200);
    expect((await request(`/contacts/${contactId}`)).body).toMatchObject({
      leadStrategy: strategy, stage: "negotiation", notes: "Retained notes",
      assignedTo: "retained@example.test", company: "Retained Company", omegaScore: 0.77,
    });
    expect((await request("/contacts")).body).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: contactId, leadStrategy: strategy }),
    ]));
  });
  it("rejects invalid priority, unknown fields, claimed completion and oversized values", async () => {
    for (const invalid of [
      { ...strategy, priority: "D" }, { ...strategy, completed: true },
      { ...strategy, source: "x".repeat(3001) },
      { ...strategy, relationshipType: "verified_buyer" },
      { ...strategy, verificationFlags: ["x".repeat(2001)] },
    ]) {
      expect((await request(`/contacts/${contactId}`, "PATCH", { leadStrategy: invalid })).status).toBe(400);
    }
    expect(crmLeadStrategyInput.safeParse({ ...strategy, sentAt: "2026-11-03" }).success).toBe(false);
    expect((await request(`/contacts/${contactId}`)).body.leadStrategy).toEqual(strategy);
  });
  it("retains omitted strategy, allows unrated and clears only with explicit null", async () => {
    expect((await request(`/contacts/${contactId}`, "PATCH", { notes: "Edited note" })).body.leadStrategy).toEqual(strategy);
    expect((await request(`/contacts/${contactId}`, "PATCH", { leadStrategy: { ...strategy, priority: "unrated" } })).body.leadStrategy.priority).toBe("unrated");
    expect((await request(`/contacts/${contactId}`, "PATCH", { leadStrategy: null })).body.leadStrategy).toBeNull();
    expect((await request(`/contacts/${contactId}`)).body).toMatchObject({ notes: "Edited note", stage: "negotiation" });
  });
  it("rolls back metadata with its audit when audit persistence fails", async () => {
    fixture.failAudit = true;
    expect((await request(`/contacts/${contactId}`, "PATCH", { leadStrategy: strategy })).status).toBe(500);
    fixture.failAudit = false;
    expect((await request(`/contacts/${contactId}`)).body.leadStrategy).toBeNull();
  });
  it("returns live suggestions, ambiguity, exclusions and current metadata without writing contacts", async () => {
    await db.insert(crmContacts).values([
      { firstName: "Ambiguous", lastName: "One", email: "duplicate@example.test" },
      { firstName: "Ambiguous", lastName: "Two", email: " DUPLICATE@example.test " },
    ]);
    const entry = (id: string, name: string, email: string | null) => ({
      id, rank: 1, name, company: "Source Company", title: "Source title", email,
      disposition: "included", exclusionReason: "", proposedStrategy: strategy,
    });
    await db.insert(crmStrategySources).values({
      id: "eteba-2026", sourceName: "Disposable source fixture", sourceSha256: "a".repeat(64),
      entries: [
        entry("exact", "Source alias", " CLEAR@example.test ".trim()),
        entry("name-only", "Strategy Fixture", null),
        entry("ambiguous", "Ambiguous One", "duplicate@example.test"),
        { ...entry("excluded", "Excluded Fixture", null), rank: null, disposition: "excluded",
          exclusionReason: "Campaign only; do not delete", proposedStrategy: { ...strategy, priority: "unrated" } },
        entry("unmatched", "Unknown Fixture", null),
      ],
    });
    const before = await db.select().from(crmContacts);
    const review = await request("/strategy-import-review/eteba-2026");
    expect(review.status).toBe(200);
    expect(review.body).toMatchObject({ mode: "review_only", summary: { total: 5, matched: 1, suggested: 1, ambiguous: 1, unmatched: 2, excluded: 1 } });
    expect(review.body.rows[0]).toMatchObject({ matchStatus: "matched", candidates: [{ id: contactId, leadStrategy: null, stage: "negotiation" }] });
    expect(review.body.rows[1]).toMatchObject({ matchStatus: "suggested" });
    expect(review.body.rows[2].candidates).toHaveLength(2);
    expect(review.body.rows[3]).toMatchObject({ disposition: "excluded", exclusionReason: "Campaign only; do not delete" });
    expect((await request("/strategy-import-review/eteba-2026")).status).toBe(200);
    expect(await db.select().from(crmContacts)).toEqual(before);
    expect((await db.select().from(crmContacts).where(eq(crmContacts.id, contactId)))[0].stage).toBe("negotiation");
  });
  it("accepts strategy on explicit contact creation but does not infer a qualified buyer", async () => {
    const response = await request("/contacts", "POST", {
      firstName: "New", lastName: "Fixture", leadStrategy: strategy,
    });
    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ leadStrategy: strategy, stage: "prospect", assignedTo: null });
    expect((await request("/contacts", "POST", {
      firstName: "Invalid", lastName: "Fixture", leadStrategy: { priority: "D" },
    })).status).toBe(400);
  });
});
