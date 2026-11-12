import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { db, leadsTable, crmContacts, crmActivities, crmMeetings, insertLeadSchema } from "@workspace/db";
import { eq } from "drizzle-orm";
import { generateClerkExchangeToken, generateToken } from "../middleware/security.js";
import leadAdmin from "./leadsAdmin.js";
import { crmRouter } from "./crm.js";

const fixture = vi.hoisted(() => ({
  email: "fixture-admin@example.test", verified: true, failAudit: false,
}));
vi.mock("@clerk/express", () => ({
  getAuth: (req: any) => ({ userId: req.headers["x-fixture-cloud-user"] ?? null }),
  clerkClient: { users: { getUser: async () => ({
    primaryEmailAddressId: "primary",
    emailAddresses: [{ id: "primary", emailAddress: fixture.email, verification: { status: fixture.verified ? "verified" : "unverified" } }],
  }) } },
}));
vi.mock("@workspace/admin-emails", async original => ({
  ...await original<typeof import("@workspace/admin-emails")>(),
  isAdminEmail: (email: string | null) => email === "fixture-admin@example.test",
}));
vi.mock("../services/crmAuditLog.js", async original => {
  const actual = await original<typeof import("../services/crmAuditLog.js")>();
  return { ...actual, appendCrmAuditLogInTransaction: async (...args: Parameters<typeof actual.appendCrmAuditLogInTransaction>) => {
    if (fixture.failAudit && args[1] === "lead.promoted") throw new Error("synthetic journey audit failure");
    return actual.appendCrmAuditLogInTransaction(...args);
  } };
});

describe.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")("CRM lead-to-closed-deal continuity — disposable PostgreSQL", () => {
  let server: Server, base: string, token: string, contactId: number, dealId: number, meetingId: number;
  const request = async (path: string, method = "GET", body?: object, overrideToken?: string, extraHeaders: Record<string, string> = {}) => {
    const response = await fetch(`${base}${path}`, { method,
      headers: { Authorization: `Bearer ${overrideToken ?? token}`, "Content-Type": "application/json", ...extraHeaders },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, body: await response.json() };
  };
  const lead = async (email: string) => (await db.insert(leadsTable).values({
    email, name: "Continuity Fixture", source: "fixture", company: "Test Utility", message: "Retained source history",
  }).returning())[0];
  beforeAll(async () => {
    token = generateClerkExchangeToken("fixture-admin@example.test", true, "user_crmfixture");
    const app = express(); app.use(express.json()); app.use(leadAdmin); app.use("/crm", crmRouter);
    server = await new Promise<Server>(resolve => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    fixture.failAudit = false; server?.closeAllConnections();
    if (server) await new Promise<void>(resolve => server.close(() => resolve()));
  });
  it("accepts the canonical CRM exchange and still checks the live verified admin identity", async () => {
    expect((await request("/leads")).status).toBe(200);
    expect((await request("/leads", "GET", undefined, "raw-clerk-fixture", { "x-fixture-cloud-user": "user_crmfixture" })).status).toBe(200);
    fixture.email = "not-an-admin@example.test";
    expect((await request("/leads")).status).toBe(403);
    fixture.email = "fixture-admin@example.test"; fixture.verified = false;
    expect((await request("/leads")).status).toBe(403);
    fixture.verified = true;
  });
  it("does not elevate a legacy email/admin claim or malformed bearer into cloud lead authority", async () => {
    expect((await request("/leads", "GET", undefined, generateToken("fixture-admin@example.test", true))).status).toBe(401);
    expect((await request("/leads", "GET", undefined, "invalid-bearer")).status).toBe(401);
  });
  it("keeps the contact link server-owned in public lead input", () => {
    const parsed = insertLeadSchema.parse({ email: "input@example.test", crmContactId: 123 });
    expect(parsed).not.toHaveProperty("crmContactId");
  });
  it("converts once, persists the link, qualifies the contact and retains source history", async () => {
    const source = await lead("continuity@example.test");
    const created = await request(`/leads/${source.id}/promote`, "POST");
    expect(created.status).toBe(201);
    contactId = created.body.contact.id;
    expect(created.body.contact).toMatchObject({ stage: "qualified", company: "Test Utility" });
    expect(created.body.contact.notes).toContain("Retained source history");
    const retried = await request(`/leads/${source.id}/promote`, "POST");
    expect(retried.status).toBe(200);
    expect(retried.body).toMatchObject({ contact: { id: contactId }, alreadyExisted: true });
    const listing = await request("/leads");
    expect(listing.body).toEqual(expect.arrayContaining([expect.objectContaining({
      id: source.id, crmContactId: contactId, isQualified: true, message: "Retained source history",
    })]));
    const activities = await db.select().from(crmActivities).where(eq(crmActivities.contactId, contactId));
    expect(activities).toHaveLength(1);
    expect(activities[0].govRndCoSig).toBe("");
  });
  it("shares one contact for concurrent normalized-email conversions without overwriting saved details", async () => {
    const [saved] = await db.insert(crmContacts).values({
      firstName: "Saved", lastName: "Person", email: " MixedCase@Example.Test ", company: "Retained Company",
      notes: "Retained notes", stage: "proposal", assignedTo: "retained-assignment@example.test",
    }).returning();
    const sources = await Promise.all([lead("mixedcase@example.test"), lead("MIXEDCASE@example.test")]);
    const results = await Promise.all(sources.map(source => request(`/leads/${source.id}/promote`, "POST")));
    expect(results.map(result => result.status)).toEqual([200, 200]);
    for (const result of results) expect(result.body.contact).toMatchObject({
      id: saved.id, firstName: "Saved", company: "Retained Company", notes: "Retained notes",
      stage: "proposal", assignedTo: "retained-assignment@example.test",
    });
    expect(await db.select().from(crmContacts).where(eq(crmContacts.id, saved.id))).toHaveLength(1);
  });
  it("rejects ambiguous contact matching rather than silently merging identities", async () => {
    await db.insert(crmContacts).values([
      { firstName: "A", lastName: "Fixture", email: "ambiguous@example.test" },
      { firstName: "B", lastName: "Fixture", email: "ambiguous@example.test" },
    ]);
    const source = await lead("ambiguous@example.test");
    expect((await request(`/leads/${source.id}/promote`, "POST")).status).toBe(409);
    expect((await db.select().from(leadsTable).where(eq(leadsTable.id, source.id)))[0].crmContactId).toBeNull();
  });
  it("rolls back conversion, qualification, link and activity when the audit append fails", async () => {
    const source = await lead("rollback-journey@example.test");
    fixture.failAudit = true;
    expect((await request(`/leads/${source.id}/promote`, "POST")).status).toBe(500);
    fixture.failAudit = false;
    expect(await db.select().from(crmContacts).where(eq(crmContacts.email, source.email))).toHaveLength(0);
    expect((await db.select().from(leadsTable).where(eq(leadsTable.id, source.id)))[0]).toMatchObject({ crmContactId: null, isQualified: false });
  });
  it("links the qualified contact to an opportunity and a meeting through the actual APIs", async () => {
    const opportunity = await request(`/crm/contacts/${contactId}/opportunities`, "POST", {
      title: "Continuity opportunity", value: 12000, probability: 40, closeDate: "2026-12-31",
    });
    expect(opportunity.status).toBe(201); dealId = opportunity.body.id;
    const meeting = await request("/crm/meetings", "POST", {
      title: "Opportunity review", heldAt: "2026-11-03T15:00:00.000Z", contactId, dealId, notes: "Retained meeting notes",
    });
    expect(meeting.status).toBe(201); meetingId = meeting.body.id;
    expect(meeting.body).toMatchObject({ contactId, dealId, notes: "Retained meeting notes" });
    expect((await request(`/crm/meetings?contactId=${contactId}&dealId=${dealId}`)).body)
      .toEqual(expect.arrayContaining([expect.objectContaining({ id: meetingId })]));
  });
  it("derives a missing meeting contact from its opportunity and rejects mismatched or invalid relationships", async () => {
    const [other] = await db.insert(crmContacts).values({ firstName: "Other", lastName: "Fixture" }).returning();
    const payload = { title: "Pair check", heldAt: "2026-11-03T16:00:00Z", dealId };
    expect((await request("/crm/meetings", "POST", { ...payload, contactId: other.id })).status).toBe(409);
    expect((await request("/crm/meetings", "POST", { ...payload, dealId: 2147483000 })).status).toBe(404);
    expect((await request("/crm/meetings", "POST", { ...payload, contactId: -1 })).status).toBe(400);
    const inferred = await request("/crm/meetings", "POST", payload);
    expect(inferred.status).toBe(201);
    expect(inferred.body).toMatchObject({ contactId, dealId });
    expect((await request(`/crm/meetings?contactId=${other.id}`)).body).toEqual([]);
    expect((await request("/crm/meetings?contactId=invalid")).status).toBe(400);
    expect(await db.select().from(crmMeetings).where(eq(crmMeetings.contactId, other.id))).toHaveLength(0);
  });
  it("keeps the same IDs and history when an authorized opportunity is finalized", async () => {
    expect((await request(`/crm/deals/${dealId}`, "PATCH", { stage: "closed_won" })).status).toBe(200);
    expect((await request(`/crm/deals?contactId=${contactId}`)).body)
      .toEqual(expect.arrayContaining([expect.objectContaining({ id: dealId, contactId, stage: "closed_won" })]));
    expect((await request(`/crm/meetings/${meetingId}`)).body)
      .toMatchObject({ id: meetingId, contactId, dealId, notes: "Retained meeting notes" });
    expect((await request(`/crm/contacts/${contactId}`)).body.notes).toContain("Retained source history");
  });
});
