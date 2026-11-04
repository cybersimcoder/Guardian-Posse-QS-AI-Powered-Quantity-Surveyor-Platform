import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";
import { db, crmContacts, conventionTrips, conventionInteractions, conventionContactLinks } from "@workspace/db";
import { eq } from "drizzle-orm";
import { generateToken } from "../middleware/security.js";
import { crmRouter } from "./crm.js";
import conventionRouter from "./convention.js";

describe.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")("shared CRM and convention tags — disposable PostgreSQL", () => {
  let server: Server, base: string, contactId: number, interactionId: string;
  const tripId = randomUUID();
  const company = `Tag fixture ${randomUUID()}`;
  const token = () => generateToken("tag-fixture@example.test", false);
  async function request(path: string, method = "GET", data?: object, auth = true) {
    const response = await fetch(`${base}${path}`, { method,
      headers: { "Content-Type": "application/json", ...(auth ? { Authorization: `Bearer ${token()}` } : {}) },
      ...(data ? { body: JSON.stringify(data) } : {}),
    });
    return { status: response.status, data: await response.json() };
  }
  const linked = () => request(`/convention/interactions/${interactionId}/contact`);
  beforeAll(async () => {
    await db.insert(conventionTrips).values({ id: tripId, name: "Synthetic conference", venue: "Test",
      city: "Test", startDate: "2026-10-27", endDate: "2026-10-29" });
    const app = express(); app.use(express.json()); app.use("/crm", crmRouter); app.use("/convention", conventionRouter);
    server = app.listen(0, "127.0.0.1");
    await new Promise<void>(resolve => server.on("listening", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    server?.closeAllConnections();
    if (server) await new Promise<void>(resolve => server.close(() => resolve()));
  });
  it("requires authentication and validates tag inputs without touching contacts", async () => {
    expect((await request("/crm/tags", "GET", undefined, false)).status).toBe(401);
    expect((await request(`/convention/interactions/missing/contact`, "GET", undefined, false)).status).toBe(401);
    expect((await request("/crm/contacts", "POST", { firstName: "Test", lastName: "Fixture", tags: [""] })).status).toBe(400);
    expect((await request(`/convention/trips/${tripId}/interactions`, "POST", { attendeeName: "Test", tags: "not an array" })).status).toBe(400);
  });
  it("stores convention intake tags on its single shared contact without rewriting the event", async () => {
    const result = await request(`/convention/trips/${tripId}/interactions`, "POST", {
      attendeeName: "Tag Fixture", attendeeOrg: company, notes: "Retained event note",
      tags: ["  Electrical  ", "electrical", "Follow up"],
    });
    expect(result.status).toBe(200);
    contactId = result.data.crmContact.contactId; interactionId = result.data.interaction.id;
    const read = await linked();
    expect(read.data.status).toBe("linked");
    expect(read.data.contact.id).toBe(contactId);
    expect(read.data.contact.tags).toEqual(["Electrical", "Follow up"]);
    const [binding] = await db.select().from(conventionContactLinks).where(eq(conventionContactLinks.interactionId, interactionId));
    expect(binding.contactId).toBe(contactId);
    expect((await request("/crm/tags")).data).toEqual(expect.arrayContaining(["Electrical", "Follow up"]));
  });
  it("replaces and clears tags across contact, client and convention views while retaining other fields and history", async () => {
    const [before] = await db.select().from(conventionInteractions).where(eq(conventionInteractions.id, interactionId));
    const [person] = await db.select().from(crmContacts).where(eq(crmContacts.id, contactId));
    const updated = await request(`/crm/contacts/${contactId}`, "PATCH", { tags: ["Customer", "  Priority  ", "priority"] });
    expect(updated.status).toBe(200);
    expect(updated.data.tags).toEqual(["Customer", "Priority"]);
    expect(updated.data.notes).toBe(person.notes);
    expect((await linked()).data.contact.tags).toEqual(["Customer", "Priority"]);
    // Clients are the closed-won projection of the same contact, not a copy.
    await request(`/crm/contacts/${contactId}`, "PATCH", { stage: "closed_won" });
    const client = await request(`/crm/clients/${contactId}`);
    expect(client.status).toBe(200);
    expect(client.data.contact.tags).toEqual(["Customer", "Priority"]);
    expect((await request(`/crm/contacts/${contactId}`, "PATCH", { tags: [] })).data.tags).toEqual([]);
    expect((await linked()).data.contact.tags).toEqual([]);
    expect((await db.select().from(conventionInteractions).where(eq(conventionInteractions.id, interactionId)))[0]).toEqual(before);
    await request(`/convention/trips/${tripId}/sync-contacts`, "POST", {});
    expect((await linked()).data.contact.tags).toEqual([]);
  });
  it("keeps the stable relationship after contact names and source notes are edited", async () => {
    await request(`/crm/contacts/${contactId}`, "PATCH", { firstName: "Renamed", notes: "Operator edited notes", tags: ["Retained custom"] });
    expect((await linked()).data.contact.id).toBe(contactId);
    expect((await linked()).data.contact.firstName).toBe("Renamed");
    expect((await linked()).data.contact.tags).toEqual(["Retained custom"]);
  });
  it("previews an old exact match read-only and links it only after an explicit request", async () => {
    const id = randomUUID();
    const [existing] = await db.insert(crmContacts).values({ firstName: "Legacy", lastName: "Person", company, tags: ["Keep me"], notes: "Original CRM notes" }).returning();
    await db.insert(conventionInteractions).values({ id, tripId, interactionType: "contact",
      attendeeName: "Legacy Person", attendeeOrg: company, crtaReceiptHash: "historical-checksum" });
    expect((await request(`/convention/interactions/${id}/contact`)).data.status).toBe("matched");
    expect(await db.select().from(conventionContactLinks).where(eq(conventionContactLinks.interactionId, id))).toEqual([]);
    const result = await request(`/convention/interactions/${id}/contact`, "POST", {});
    expect(result.data.status).toBe("linked");
    expect(result.data.contact.id).toBe(existing.id);
    expect(result.data.contact.tags).toEqual(["Keep me"]);
  });
  it("does not merge ambiguous historical matches or silently rebind deleted contacts", async () => {
    const id = randomUUID();
    await db.insert(crmContacts).values([
      { firstName: "Ambiguous", lastName: "Person", company },
      { firstName: "Ambiguous", lastName: "Person", company },
    ]);
    await db.insert(conventionInteractions).values({ id, tripId, interactionType: "contact", attendeeName: "Ambiguous Person", attendeeOrg: company });
    expect((await request(`/convention/interactions/${id}/contact`)).data.status).toBe("needs_review");
    expect((await request(`/convention/interactions/${id}/contact`, "POST", {})).status).toBe(409);
    expect(await db.select().from(conventionContactLinks).where(eq(conventionContactLinks.interactionId, id))).toEqual([]);
    const missingId = randomUUID();
    await db.insert(conventionInteractions).values({ id: missingId, tripId, interactionType: "contact", attendeeName: "New Person" });
    await db.insert(conventionContactLinks).values({ interactionId: missingId, contactId: 2147483647 });
    expect((await request(`/convention/interactions/${missingId}/contact`)).data.status).toBe("needs_review");
  });
});
