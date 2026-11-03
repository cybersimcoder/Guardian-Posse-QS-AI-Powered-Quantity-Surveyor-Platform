import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";
import { db } from "@workspace/db";
import { crmContacts, crmAuditLog, conventionTrips, conventionInteractions } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { generateToken } from "../middleware/security.js";
import router from "./convention.js";

const audit = vi.hoisted(() => ({ fail: false }));
vi.mock("../services/crmAuditLog.js", async original => {
  const actual = await original<typeof import("../services/crmAuditLog.js")>();
  return { ...actual, appendCrmAuditLogInTransaction: async (...args: Parameters<typeof actual.appendCrmAuditLogInTransaction>) => {
    if (audit.fail) throw new Error("synthetic audit failure");
    return actual.appendCrmAuditLogInTransaction(...args);
  } };
});

describe.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")("convention Contacts bridge — isolated PostgreSQL", () => {
  let server: Server, base: string;
  const tripId = `convention-test-${randomUUID()}`;
  const company = `Convention fixture ${randomUUID()}`;
  const token = () => generateToken("convention-fixture@example.test", false);
  const request = async (data: object, auth = true, action = "interactions") => {
    const r = await fetch(`${base}/trips/${tripId}/${action}`, { method: "POST",
      headers: { "Content-Type": "application/json", ...(auth ? { Authorization: `Bearer ${token()}` } : {}) },
      body: JSON.stringify(data) });
    return { status: r.status, data: await r.json() };
  };
  const contacts = () => db.select().from(crmContacts).where(eq(crmContacts.company, company));
  const interactions = () => db.select().from(conventionInteractions).where(eq(conventionInteractions.tripId, tripId));
  beforeAll(async () => {
    await db.insert(conventionTrips).values({ id: tripId, name: "Fixture convention", venue: "Fixture",
      city: "Fixture", startDate: "2026-10-27", endDate: "2026-10-29" });
    const app = express();
    app.use(express.json());
    app.use(router);
    server = await new Promise<Server>(resolve => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    server?.closeAllConnections();
    if (server) await new Promise<void>(resolve => server.close(() => resolve()));
    // The runner owns a disposable database; no operational CRM rows are used.
    audit.fail = false;
  });
  it("requires real authentication before either write path", async () => {
    expect((await request({ attendeeName: "No Actor" }, false)).status).toBe(401);
    expect((await request({}, false, "sync-contacts")).status).toBe(401);
    expect(await contacts()).toHaveLength(0);
  });
  it("atomically saves the interaction, shared contact, phone and audit provenance", async () => {
    const r = await request({ attendeeName: "Alice Example", attendeeOrg: company,
      attendeeRole: "Engineer", attendeePhone: " +1 865 555 0100 ", notes: "Met at booth" });
    expect(r.status).toBe(200);
    expect(r.data.crmContact.status).toBe("created");
    const [saved] = await contacts();
    expect(saved).toMatchObject({ firstName: "Alice", lastName: "Example", phone: "+1 865 555 0100", title: "Engineer" });
    expect(saved.notes).toContain(r.data.interaction.id);
    expect(await db.select().from(crmAuditLog).where(eq(crmAuditLog.entityId, saved.id))).toEqual(
      expect.arrayContaining([expect.objectContaining({ action: "contact.convention-synced" })]));
  });
  it("updates missing fields but retains existing details and does not duplicate repeated syncs", async () => {
    const r = await request({ attendeeName: " Alice  Example ", attendeeOrg: company,
      attendeeEmail: "alice@example.test", attendeePhone: "new phone", notes: "Second meeting" });
    expect(r.data.crmContact.status).toBe("updated");
    const [saved] = await contacts();
    expect(saved.email).toBe("alice@example.test");
    expect(saved.phone).toBe("+1 865 555 0100");
    expect(saved.notes).toContain("new phone");
    expect(saved.notes).toContain("Met at booth");
    expect(await contacts()).toHaveLength(1);
    expect((await request({}, true, "sync-contacts")).data.summary.unchanged).toBe(2);
    const [again] = await contacts();
    expect(again.notes).toBe(saved.notes);
  });
  it("keeps different employees separate and flags conflicting identities without merging", async () => {
    expect((await request({ attendeeName: "Bob Example", attendeeOrg: company })).data.crmContact.status).toBe("created");
    const result = await request({ attendeeName: "Someone Else", attendeeOrg: company, attendeeEmail: "alice@example.test" });
    expect(result.data.crmContact.status).toBe("needs_review");
    expect(await contacts()).toHaveLength(2);
  });
  it("retains anonymous interactions without creating empty contacts", async () => {
    expect((await request({ notes: "Anonymous demo" })).data.crmContact.status).toBe("skipped");
    expect(await contacts()).toHaveLength(2);
  });
  it("rolls back both records if the required CRM audit fails", async () => {
    const before = (await interactions()).length;
    audit.fail = true;
    const result = await request({ attendeeName: "Failure Fixture", attendeeOrg: company });
    audit.fail = false;
    expect(result.status).toBe(500);
    expect(await interactions()).toHaveLength(before);
    expect(await contacts()).toHaveLength(2);
  });
  it("backfills retained interactions once without rewriting their historical bytes", async () => {
    await db.insert(conventionInteractions).values({ id: randomUUID(), tripId, interactionType: "contact",
      attendeeName: "Historical Person", attendeeOrg: company, attendeePhone: "555-0109",
      crtaReceiptHash: "retained-history", chainPosition: 50 });
    const before = await interactions();
    const first = await request({}, true, "sync-contacts");
    expect(first.data.summary.created).toBe(1);
    expect(await contacts()).toHaveLength(3);
    expect(await interactions()).toEqual(before);
    expect((await request({}, true, "sync-contacts")).data.summary.created).toBe(0);
  });
  it("serializes concurrent matching entries and chain positions", async () => {
    const data = { attendeeName: "Concurrent Person", attendeeOrg: company };
    const results = await Promise.all([request(data), request(data)]);
    expect(results.map(r => r.status)).toEqual([200, 200]);
    expect(new Set(results.map(r => r.data.chain.position)).size).toBe(2);
    expect((await contacts()).filter(c => c.firstName === "Concurrent")).toHaveLength(1);
  });
});
