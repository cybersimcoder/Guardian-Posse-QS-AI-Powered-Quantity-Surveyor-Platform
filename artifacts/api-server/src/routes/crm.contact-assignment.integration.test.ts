import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { db, crmContacts, crmAuditLog } from "@workspace/db";
import { eq } from "drizzle-orm";
import { generateToken } from "../middleware/security.js";
import { crmRouter } from "./crm.js";

vi.mock("@workspace/admin-emails", async original => ({
  ...await original<typeof import("@workspace/admin-emails")>(),
  ADMIN_EMAILS: ["alice-admin@example.test", "bob-admin@example.test"],
  SUPER_ADMINS: ["root-admin@example.test", "alice-admin@example.test"],
}));
const audit = vi.hoisted(() => ({ fail: false }));
vi.mock("../services/crmAuditLog.js", async original => {
  const actual = await original<typeof import("../services/crmAuditLog.js")>();
  return { ...actual, appendCrmAuditLogInTransaction: async (...args: Parameters<typeof actual.appendCrmAuditLogInTransaction>) => {
    if (audit.fail) throw new Error("synthetic assignment audit failure");
    return actual.appendCrmAuditLogInTransaction(...args);
  } };
});

describe.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")("persistent contact assignment — disposable PostgreSQL", () => {
  let server: Server, base: string, contactId: number;
  const request = async (path: string, method = "GET", body?: object, auth = true) => {
    const response = await fetch(`${base}${path}`, { method,
      headers: { "Content-Type": "application/json", ...(auth ? { Authorization: `Bearer ${generateToken("assignment-operator@example.test", false)}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, body: await response.json() };
  };
  beforeAll(async () => {
    const app = express(); app.use(express.json()); app.use("/crm", crmRouter);
    server = await new Promise<Server>(resolve => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/crm`;
  });
  afterAll(async () => {
    audit.fail = false; server?.closeAllConnections();
    if (server) await new Promise<void>(resolve => server.close(() => resolve()));
  });
  it("authenticates the roster and returns every configured admin and super-admin once", async () => {
    expect((await request("/contact-assignees", "GET", undefined, false)).status).toBe(401);
    const response = await request("/contact-assignees");
    expect(response.status).toBe(200);
    expect(response.body).toEqual(["alice-admin@example.test", "bob-admin@example.test", "root-admin@example.test"]);
  });
  it("creates an assigned contact with persisted authenticated audit", async () => {
    const response = await request("/contacts", "POST", {
      firstName: "Assignment", lastName: "Fixture", notes: "Retained source notes",
      assignedTo: " Alice-Admin@Example.test ",
    });
    expect(response.status).toBe(201);
    contactId = response.body.id;
    expect(response.body.assignedTo).toBe("alice-admin@example.test");
    const [stored] = await db.select().from(crmContacts).where(eq(crmContacts.id, contactId));
    expect(stored.assignedTo).toBe("alice-admin@example.test");
    const audits = await db.select().from(crmAuditLog).where(eq(crmAuditLog.entityId, contactId));
    expect(audits).toEqual(expect.arrayContaining([expect.objectContaining({
      action: "contact.created", actorLabel: "assignment-operator@example.test",
      payload: expect.objectContaining({ assignedTo: "alice-admin@example.test" }),
    })]));
  });
  it("reassigns without changing identity, notes or shared contact visibility", async () => {
    const response = await request(`/contacts/${contactId}`, "PATCH", { assignedTo: "bob-admin@example.test" });
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ id: contactId, assignedTo: "bob-admin@example.test", notes: "Retained source notes" });
    expect((await request(`/contacts/${contactId}`)).body.assignedTo).toBe("bob-admin@example.test");
    expect((await request("/contacts")).body).toEqual(expect.arrayContaining([expect.objectContaining({ id: contactId })]));
  });
  it("retains assignment when editing other fields and clears it explicitly", async () => {
    await request(`/contacts/${contactId}`, "PATCH", { phone: "555-0110" });
    expect((await request(`/contacts/${contactId}`)).body.assignedTo).toBe("bob-admin@example.test");
    expect((await request(`/contacts/${contactId}`, "PATCH", { assignedTo: null })).body.assignedTo).toBeNull();
    expect((await request(`/contacts/${contactId}`)).body.assignedTo).toBeNull();
  });
  it("rejects non-admin assignments and anonymous changes", async () => {
    expect((await request(`/contacts/${contactId}`, "PATCH", { assignedTo: "unlisted@example.test" })).status).toBe(400);
    expect((await request("/contacts", "POST", { firstName: "Bad", lastName: "Fixture", assignedTo: "unlisted@example.test" })).status).toBe(400);
    expect((await request(`/contacts/${contactId}`, "PATCH", { assignedTo: "alice-admin@example.test" }, false)).status).toBe(401);
    expect((await request(`/contacts/${contactId}`)).body.assignedTo).toBeNull();
  });
  it("rolls back assignment if its audit write fails", async () => {
    audit.fail = true;
    expect((await request(`/contacts/${contactId}`, "PATCH", { assignedTo: "alice-admin@example.test" })).status).toBe(500);
    audit.fail = false;
    expect((await request(`/contacts/${contactId}`)).body.assignedTo).toBeNull();
  });
});
