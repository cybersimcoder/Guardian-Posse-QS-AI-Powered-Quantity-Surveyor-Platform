import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { db, crmContacts, crmDeals, crmActivities } from "@workspace/db";
import { eq } from "drizzle-orm";
import { generateToken } from "../middleware/security.js";
import { crmRouter } from "./crm.js";

const audit = vi.hoisted(() => ({ failAction: "" }));
vi.mock("../services/crmAuditLog.js", async original => {
  const actual = await original<typeof import("../services/crmAuditLog.js")>();
  return { ...actual, appendCrmAuditLogInTransaction: async (...args: Parameters<typeof actual.appendCrmAuditLogInTransaction>) => {
    if (args[1] === audit.failAction) throw new Error("synthetic opportunity audit failure");
    return actual.appendCrmAuditLogInTransaction(...args);
  } };
});
describe.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")("qualified contact opportunities — disposable PostgreSQL", () => {
  let server: Server, base: string, contactId: number, prospectId: number, dealId: number;
  const input = { title: "Utility pilot", value: 25000, stage: "proposal", probability: 35, closeDate: "2026-12-31", description: "Governed utility pilot scope" };
  const request = async (path: string, method = "GET", body?: object, actor: string | null = "opportunity-operator@example.test") => {
    const response = await fetch(`${base}${path}`, { method,
      headers: { "Content-Type": "application/json",
        ...(actor ? { Authorization: `Bearer ${generateToken(actor, false)}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, body: await response.json() };
  };
  beforeAll(async () => {
    const contacts = await db.insert(crmContacts).values([
      { firstName: "Qualified", lastName: "Fixture", stage: "qualified", notes: "Retained notes" },
      { firstName: "Prospect", lastName: "Fixture", stage: "prospect" },
    ]).returning();
    [contactId, prospectId] = contacts.map(contact => contact.id);
    const app = express(); app.use(express.json()); app.use("/crm", crmRouter);
    server = await new Promise<Server>(resolve => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/crm`;
  });
  afterAll(async () => {
    audit.failAction = ""; server?.closeAllConnections();
    if (server) await new Promise<void>(resolve => server.close(() => resolve()));
  });
  it("requires authentication and server-verified contact qualification", async () => {
    expect((await request(`/contacts/${contactId}/opportunities`, "POST", input, null)).status).toBe(401);
    expect((await request(`/contacts/${prospectId}/opportunities`, "POST", input)).status).toBe(409);
    expect(await db.select().from(crmDeals).where(eq(crmDeals.contactId, prospectId))).toHaveLength(0);
  });
  it("creates a real pipeline deal and linked activity with the authenticated immutable owner", async () => {
    const response = await request(`/contacts/${contactId}/opportunities`, "POST", input);
    expect(response.status).toBe(201); dealId = response.body.id;
    expect(response.body).toMatchObject({ ...input, contactId, ownerEmail: "opportunity-operator@example.test" });
    expect((await request(`/deals/${dealId}`)).body).toMatchObject({ ...input, contactId });
    const list = await request(`/deals?contactId=${contactId}`);
    expect(list.body).toEqual(expect.arrayContaining([expect.objectContaining({ id: dealId, value: 25000 })]));
    const activity = await request(`/activities?contactId=${contactId}`);
    expect(activity.body).toEqual(expect.arrayContaining([expect.objectContaining({ dealId, subject: "Opportunity created: Utility pilot" })]));
    const [contact] = await db.select().from(crmContacts).where(eq(crmContacts.id, contactId));
    expect(contact).toMatchObject({ stage: "qualified", notes: "Retained notes" });
  });
  it("preserves existing deal mutation authorization", async () => {
    expect((await request(`/deals/${dealId}`, "PATCH", { description: "Owner revision" })).status).toBe(200);
    expect((await request(`/deals/${dealId}`, "PATCH", { description: "Unauthorized revision" }, "other-operator@example.test")).status).toBe(403);
    expect((await request(`/deals/${dealId}`)).body.description).toBe("Owner revision");
  });
  it("rejects forged ownership, invalid dates/amounts, and closing through opportunity creation", async () => {
    for (const invalid of [{ title: "" }, { value: -1 }, { probability: 100.01 }, { closeDate: "2026-02-30" },
      { ownerEmail: "forged@example.test" }, { stage: "closed_won" }, { stage: "closed_lost" }]) {
      expect((await request(`/contacts/${contactId}/opportunities`, "POST", { ...input, ...invalid })).status).toBe(400);
    }
    expect((await request("/contacts/2147483000/opportunities", "POST", input)).status).toBe(404);
    expect((await request("/contacts/not-an-id/opportunities", "POST", input)).status).toBe(400);
  });
  it("rechecks qualification at save time rather than trusting the open form", async () => {
    await db.update(crmContacts).set({ stage: "prospect" }).where(eq(crmContacts.id, contactId));
    expect((await request(`/contacts/${contactId}/opportunities`, "POST", input)).status).toBe(409);
    await db.update(crmContacts).set({ stage: "qualified" }).where(eq(crmContacts.id, contactId));
  });
  it("rolls back the deal, activity and audit together if either audit append fails", async () => {
    for (const action of ["deal.created", "activity.logged"]) {
      audit.failAction = action;
      expect((await request(`/contacts/${contactId}/opportunities`, "POST", input)).status).toBe(500);
      audit.failAction = "";
      expect(await db.select().from(crmDeals).where(eq(crmDeals.contactId, contactId))).toHaveLength(1);
      expect(await db.select().from(crmActivities).where(eq(crmActivities.contactId, contactId))).toHaveLength(1);
    }
  });
});
