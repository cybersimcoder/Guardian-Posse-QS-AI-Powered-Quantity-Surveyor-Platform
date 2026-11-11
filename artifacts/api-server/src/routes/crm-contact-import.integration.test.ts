import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";
import { db, crmContacts, crmAuditLog } from "@workspace/db";
import { eq, inArray } from "drizzle-orm";
import { generateToken } from "../middleware/security.js";
import { crmContactImportRouter } from "./crm-contact-import.js";

const auditControl = vi.hoisted(() => ({ calls: 0, failAt: 0 }));
vi.mock("../services/crmAuditLog.js", async importOriginal => {
  const original = await importOriginal<typeof import("../services/crmAuditLog.js")>();
  return { ...original, appendCrmAuditLogInTransaction: async (...args: Parameters<typeof original.appendCrmAuditLogInTransaction>) => {
    auditControl.calls++;
    if (auditControl.failAt && auditControl.calls === auditControl.failAt) throw Error("disposable audit failure");
    return original.appendCrmAuditLogInTransaction(...args);
  } };
});

describe.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")("authenticated CSV import — disposable PostgreSQL", () => {
  let server: Server, base: string;
  const company = `Import Fixture ${randomUUID()}`;
  const token = () => generateToken("csv-import-fixture@example.test", false);
  const csv = (prefix: string) => `firstName,lastName,email,company,notes\n${prefix},Tester,${prefix.toLowerCase()}@example.test,${company},"Retained,\nnotes"`;
  const request = async (text: string, mode = "preview", auth = true) => {
    const r = await fetch(base, { method: "POST", headers: { "Content-Type": "application/json",
      ...(auth ? { Authorization: `Bearer ${token()}` } : {}) }, body: JSON.stringify({ csv: text, mode }) });
    return { status: r.status, body: await r.json() };
  };
  const saved = () => db.select().from(crmContacts).where(eq(crmContacts.company, company));
  beforeAll(async () => {
    const app = express(); app.use(express.json({ limit: "2mb" })); app.use("/crm", crmContactImportRouter);
    server = app.listen(0, "127.0.0.1");
    await new Promise<void>(resolve => server.on("listening", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/crm/contacts/import`;
  });
  afterAll(async () => {
    const contacts = await saved();
    if (contacts.length) {
      await db.delete(crmAuditLog).where(inArray(crmAuditLog.entityId, contacts.map(c => c.id)));
      await db.delete(crmContacts).where(eq(crmContacts.company, company));
    }
    await new Promise<void>((resolve, reject) => server.close(e => e ? reject(e) : resolve()));
  });
  it("rejects anonymous calls", async () => {
    expect((await request(csv("Anonymous"), "import", false)).status).toBe(401);
    expect(await saved()).toHaveLength(0);
  });
  it("previews without writes then persists contact, notes and authenticated audit", async () => {
    const preview = await request(csv("Alex"));
    expect(preview.body.summary).toMatchObject({ ready: 1, imported: 0 });
    expect(await saved()).toHaveLength(0);
    const imported = await request(csv("Alex"), "import");
    expect(imported.body.summary.imported).toBe(1);
    const [contact] = await saved();
    expect(contact.notes).toBe("Retained,\nnotes");
    const entries = await db.select().from(crmAuditLog).where(eq(crmAuditLog.entityId, contact.id));
    expect(entries.some(e => e.action === "contact.imported" && e.actorLabel === "csv-import-fixture@example.test")).toBe(true);
    const readback = await request(csv("Alex"));
    expect(readback.body.summary.duplicates).toBe(1);
    expect((await request(csv("Alex"), "import")).body.summary.imported).toBe(0);
    expect(await saved()).toHaveLength(1);
  });
  it("serializes concurrent retries without duplicate contacts", async () => {
    const results = await Promise.all([request(csv("Bea"), "import"), request(csv("Bea"), "import")]);
    expect(results.map(r => r.body.summary.imported).sort()).toEqual([0, 1]);
    expect((await saved()).filter(c => c.firstName === "Bea")).toHaveLength(1);
  });
  it("blocks invalid batches without saving valid rows", async () => {
    const result = await request(csv("Valid") + `\nInvalid,Tester,bad,${company},`, "import");
    expect(result.status).toBe(422);
    expect((await saved()).some(c => c.firstName === "Valid")).toBe(false);
  });
  it("rolls back the entire batch when its second audit append fails", async () => {
    auditControl.calls = 0; auditControl.failAt = 2;
    const result = await request(csv("RollbackA") + `\nRollbackB,Tester,rollbackb@example.test,${company},`, "import");
    auditControl.failAt = 0;
    expect(result.status).toBe(500);
    expect((await saved()).some(c => c.firstName.startsWith("Rollback"))).toBe(false);
  });
});
