import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { db, crmContacts, crmActivities, crmAuditLog } from "@workspace/db";
import { eq } from "drizzle-orm";
import { generateToken } from "../middleware/security.js";
import { crmRouter } from "./crm.js";

const audit = vi.hoisted(() => ({ fail: false }));
vi.mock("../services/crmAuditLog.js", async original => {
  const actual = await original<typeof import("../services/crmAuditLog.js")>();
  return { ...actual, appendCrmAuditLogInTransaction: async (...args: Parameters<typeof actual.appendCrmAuditLogInTransaction>) => {
    if (audit.fail) throw new Error("synthetic event audit failure");
    return actual.appendCrmAuditLogInTransaction(...args);
  } };
});
describe.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")("persistent contact events — disposable PostgreSQL", () => {
  let server: Server, base: string, contactId: number, otherId: number, eventId: number;
  const request = async (path: string, data?: object, actor: string | null = "event-operator@example.test") => {
    const response = await fetch(`${base}${path}`, {
      method: data ? "POST" : "GET",
      headers: { "Content-Type": "application/json",
        ...(actor ? { Authorization: `Bearer ${generateToken(actor, false)}` } : {}) },
      ...(data ? { body: JSON.stringify(data) } : {}),
    });
    return { status: response.status, data: await response.json() };
  };
  const event = { type: "call", subject: "Discussed utility demo", body: "Discussed scope.\nOperator notes retained.", outcome: "Send reviewed proposal" };
  beforeAll(async () => {
    const contacts = await db.insert(crmContacts).values([
      { firstName: "Alice", lastName: "EventFixture" }, { firstName: "Bob", lastName: "EventFixture" },
    ]).returning();
    [contactId, otherId] = contacts.map(contact => contact.id);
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
  it("requires authentication for event writes and history reads", async () => {
    expect((await request("/activities", { ...event, contactId }, null)).status).toBe(401);
    expect((await request(`/activities?contactId=${contactId}`, undefined, null)).status).toBe(401);
  });
  it("persists all event fields, server timestamp, contact binding and authenticated audit", async () => {
    const response = await request("/activities", { ...event, contactId });
    expect(response.status).toBe(201);
    expect(response.data).toMatchObject({ ...event, contactId });
    expect(Date.parse(response.data.createdAt)).not.toBeNaN();
    eventId = response.data.id;
    const stored = await db.select().from(crmActivities).where(eq(crmActivities.id, eventId));
    expect(stored[0]).toMatchObject({ ...event, contactId });
    const logged = await db.select().from(crmAuditLog).where(eq(crmAuditLog.entityId, eventId));
    expect(logged).toEqual(expect.arrayContaining([expect.objectContaining({
      action: "activity.logged", actorLabel: "event-operator@example.test",
    })]));
  });
  it("retains event history on fresh reads and for another authenticated operator, isolated by contact", async () => {
    for (const actor of ["event-operator@example.test", "second-operator@example.test"]) {
      const response = await request(`/activities?contactId=${contactId}`, undefined, actor);
      expect(response.data).toEqual(expect.arrayContaining([expect.objectContaining({ id: eventId, ...event })]));
    }
    expect((await request(`/activities?contactId=${otherId}`)).data).toEqual([]);
  });
  it("rejects malformed inputs and missing contacts instead of creating unbound events", async () => {
    for (const bad of [{ ...event, subject: " " }, { ...event, type: "invalid" }, { ...event, contactId: -1 },
      { ...event, subject: "x".repeat(301) }, { ...event, createdAt: "forged" }, { ...event, body: 42 }]) {
      expect((await request("/activities", { contactId, ...bad })).status).toBe(400);
    }
    expect((await request("/activities", { ...event, contactId: 2147483000 })).status).toBe(404);
    expect((await request(`/activities?contactId=${contactId}`)).data).toHaveLength(1);
  });
  it("rolls back the event if its audit cannot be saved", async () => {
    audit.fail = true;
    expect((await request("/activities", { ...event, contactId, subject: "Must roll back" })).status).toBe(500);
    audit.fail = false;
    expect((await request(`/activities?contactId=${contactId}`)).data).toHaveLength(1);
  });
  it("paginates more than 50 retained events without overlap, including tied timestamps", async () => {
    await db.insert(crmActivities).values(Array.from({ length: 51 }, (_, index) => ({
      contactId, type: "note", subject: `Historical fixture ${index}`, body: "Disposable pagination fixture",
      crtaReceiptHash: "fixture-only", govRndCoSig: "fixture-only", createdAt: new Date("2025-01-01T00:00:00Z"),
    })));
    const recent = (await request(`/activities?contactId=${contactId}&limit=50&offset=0`)).data;
    const older = (await request(`/activities?contactId=${contactId}&limit=50&offset=50`)).data;
    expect(recent).toHaveLength(50); expect(older).toHaveLength(2);
    expect(recent[0].id).toBe(eventId);
    expect(new Set([...recent, ...older].map((row: any) => row.id)).size).toBe(52);
    expect((await request(`/activities?contactId=${otherId}&offset=50`)).data).toEqual([]);
    expect((await request("/activities?limit=0")).status).toBe(400);
    expect((await request("/activities?offset=-1")).status).toBe(400);
    expect((await request("/activities?contactId=abc")).status).toBe(400);
  });
});
