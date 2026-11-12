import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";
import { db, crmContacts, crmAuditLog } from "@workspace/db";
import { eq, inArray } from "drizzle-orm";
import { generateToken } from "../middleware/security.js";
import { crmRouter } from "./crm.js";

const audit = vi.hoisted(() => ({ fail: false }));
vi.mock("../services/crmAuditLog.js", async original => {
  const actual = await original<typeof import("../services/crmAuditLog.js")>();
  return { ...actual, appendCrmAuditLogInTransaction: async (...args: Parameters<typeof actual.appendCrmAuditLogInTransaction>) => {
    if (audit.fail) throw new Error("synthetic audit failure");
    return actual.appendCrmAuditLogInTransaction(...args);
  } };
});

describe.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")("contact editing and combined filters — isolated PostgreSQL", () => {
  let server: Server, base: string, id: number;
  const company = `Editable Fixture ${randomUUID()}`;
  const token = () => generateToken("crm-editor-fixture@example.test", false);
  const request = async (path: string, data?: object, auth = true) => {
    const r = await fetch(`${base}${path}`, {
      method: data ? "PATCH" : "GET",
      headers: { "Content-Type": "application/json", ...(auth ? { Authorization: `Bearer ${token()}` } : {}) },
      ...(data ? { body: JSON.stringify(data) } : {}),
    });
    return { status: r.status, data: await r.json() };
  };
  beforeAll(async () => {
    const [contact] = await db.insert(crmContacts).values({
      firstName: "Alice", lastName: "Example", company, email: "alice@example.test",
      phone: "555-0100", title: "Engineer", tags: ["Convention contact", "Review, carefully"],
      stage: "prospect", cmmcPosture: "none", notes: "Retained convention provenance",
    }).returning();
    id = contact.id;
    await db.insert(crmContacts).values({ firstName: "Bob", lastName: "Example", company, stage: "qualified", cmmcPosture: "l1", tags: ["Different tag"] });
    const app = express(); app.use(express.json()); app.use("/crm", crmRouter);
    server = await new Promise<Server>(resolve => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/crm`;
  });
  afterAll(async () => {
    audit.fail = false;
    server?.closeAllConnections();
    if (server) await new Promise<void>(resolve => server.close(() => resolve()));
  });
  it("rejects unauthenticated edits and filtered reads", async () => {
    expect((await request(`/contacts/${id}`, { phone: "unauthorized" }, false)).status).toBe(401);
    expect((await request("/contacts?stage=qualified", undefined, false)).status).toBe(401);
  });
  it("persists edits and authenticated audit; omitted notes/tags and identity stay intact", async () => {
    const result = await request(`/contacts/${id}`, { firstName: "Alicia", phone: "555-0199", stage: "qualified", cmmcPosture: "l2" });
    expect(result.status).toBe(200);
    expect(result.data).toMatchObject({ id, firstName: "Alicia", phone: "555-0199", stage: "qualified", cmmcPosture: "l2",
      notes: "Retained convention provenance", tags: ["Convention contact", "Review, carefully"] });
    expect((await request(`/contacts/${id}`)).data.phone).toBe("555-0199");
    const rows = await db.select().from(crmAuditLog).where(eq(crmAuditLog.entityId, id));
    expect(rows).toEqual(expect.arrayContaining([expect.objectContaining({ action: "contact.updated", actorLabel: "crm-editor-fixture@example.test" })]));
  });
  it("clears optional strings and tags explicitly rather than leaving old values", async () => {
    const result = await request(`/contacts/${id}`, { email: "", title: "", tags: [], notes: "" });
    expect(result.status).toBe(200);
    expect(result.data).toMatchObject({ email: null, title: null, tags: [], notes: null });
    expect((await request(`/contacts/${id}`)).data.email).toBeNull();
    await request(`/contacts/${id}`, { tags: ["Convention contact", "Review, carefully"], notes: "Edited note", email: "alicia@example.test" });
  });
  it("does not recalculate a stored score when only contact details change", async () => {
    await db.update(crmContacts).set({ omegaScore: 0.8123 }).where(eq(crmContacts.id, id));
    expect((await request(`/contacts/${id}`, { phone: "555-0199" })).data.omegaScore).toBe(0.8123);
  });
  it("rejects invalid and server-owned fields without altering records", async () => {
    for (const data of [{ firstName: "" }, { email: "not-email" }, { stage: "invalid" }, { omegaScore: 999 }, { id: 999 },
      { crtaReceiptHash: "forged" }, { tags: "not-array" }, {}]) {
      expect((await request(`/contacts/${id}`, data)).status).toBe(400);
    }
    expect((await request(`/contacts/${id}`)).data.firstName).toBe("Alicia");
    expect((await request("/contacts/123abc", { phone: "bad" })).status).toBe(400);
    expect((await request("/contacts/2147483000", { phone: "missing" })).status).toBe(404);
  });
  it("combines filters with full-name, phone, title and tag search", async () => {
    const query = new URLSearchParams({ company, stage: "qualified", cmmcPosture: "l2", tag: "Convention", search: "Alicia Example" });
    const result = await request(`/contacts?${query}`);
    expect(result.status).toBe(200);
    expect(result.data.map((c: any) => c.id)).toEqual([id]);
    expect((await request(`/contacts?company=${encodeURIComponent(company)}&search=555-0199`)).data.map((c: any) => c.id)).toEqual([id]);
    expect((await request(`/contacts?company=${encodeURIComponent(company)}&tag=Different`)).data).toHaveLength(1);
    expect((await request(`/contacts?company=${encodeURIComponent(company)}&search=Review%2C`)).data.map((c: any) => c.id)).toEqual([id]);
    expect((await request(`/contacts?${query}&stage=prospect`)).status).toBe(400); // repeated parameters are invalid
  });
  it("treats wildcard input literally and distinguishes zero matches from bad filters", async () => {
    expect((await request(`/contacts?company=${encodeURIComponent(company)}&search=%25`)).data).toEqual([]);
    expect((await request("/contacts?cmmcPosture=invalid")).status).toBe(400);
    expect((await request(`/contacts?company=${encodeURIComponent(company)}&stage=closed_lost`)).data).toEqual([]);
  });
  it("rolls back failed audited edits and preserves linked records", async () => {
    const before = (await request(`/contacts/${id}`)).data;
    audit.fail = true;
    expect((await request(`/contacts/${id}`, { phone: "must-rollback" })).status).toBe(500);
    audit.fail = false;
    expect((await request(`/contacts/${id}`)).data).toEqual(before);
    expect(await db.select().from(crmContacts).where(inArray(crmContacts.id, [id]))).toHaveLength(1);
  });
});
