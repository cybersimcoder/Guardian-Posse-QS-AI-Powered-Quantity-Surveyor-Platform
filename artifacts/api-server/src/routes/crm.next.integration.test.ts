import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";
import { db, crmContacts, crmActivities, crmMeetings, crmStrategySources, crmStrategyApplications, crmFollowUps } from "@workspace/db";
import { eq } from "drizzle-orm";
import { generateToken } from "../middleware/security.js";
import { crmRouter } from "./crm.js";
import type { CrmLeadStrategy } from "../services/crmLeadStrategy.js";

const fixture = vi.hoisted(() => ({ failAction: "" }));
vi.mock("../services/crmAuditLog.js", async original => {
  const actual = await original<typeof import("../services/crmAuditLog.js")>();
  return { ...actual, appendCrmAuditLogInTransaction: async (...args: Parameters<typeof actual.appendCrmAuditLogInTransaction>) => {
    if (args[1] === fixture.failAction) throw new Error("synthetic approval/reminder audit failure");
    return actual.appendCrmAuditLogInTransaction(...args);
  } };
});
describe.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")("reviewed strategy approval and real-anchor reminders — disposable PostgreSQL", () => {
  let server: Server, base: string, contactId: number, leadId: number, emailId: number, noteId: number, futureMeetingId: number;
  const original: CrmLeadStrategy = {
    priority: "B", priorityRationale: "Retained rationale", relationshipType: "adviser",
    engagementStrategy: "Retained engagement", followUpPlan: "Retained follow-up",
    companyCoordinationNotes: "Retained coordination", verificationFlags: ["Retained flag"], source: "Retained source",
  };
  const proposed = { ...original, priority: "A", followUpPlan: "Proposed call after outreach", source: "Synthetic source proposal" };
  const request = async (path: string, method = "GET", body?: object, token: string | null = generateToken("next-fixture@example.test", true)) => {
    const response = await fetch(`${base}${path}`, {
      method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, body: await response.json() };
  };
  const review = async () => (await request("/strategy-import-review/eteba-2026")).body;
  const approval = async (entryId: string) => {
    const data = await review(), contact = data.contacts.find((c: any) => c.id === contactId);
    return {
      idempotencyKey: randomUUID(), entryId, sourceSha256: data.sourceSha256,
      proposalVersion: data.rows.find((r: any) => r.id === entryId).proposalVersion,
      identityConfirmed: true, fields: ["priority"], contactId, expectedContactVersion: contact.strategyVersion,
    };
  };
  const plan = () => ({
    contactId, title: "Confirmed follow-up", notes: "Draft guidance does not prove outreach",
    anchorType: "activity", anchorId: emailId, anchorAt: new Date(Date.now() - 7 * 86400000).toISOString(),
    confirmed: true, delayBusinessDays: 2, timezone: "America/Chicago", localTime: "09:00", companyHold: null as object | null,
  });
  const preview = async (p = plan()) => request("/follow-ups/preview", "POST", p);
  const create = async (p = plan()) => {
    const prior = await preview(p);
    expect(prior.status).toBe(200);
    const input = { ...p, idempotencyKey: randomUUID(), previewVersion: prior.body.previewVersion };
    return { ...await request("/follow-ups", "POST", input), input };
  };
  beforeAll(async () => {
    // Only a disposable test database. Each source-owning test file cleans up
    // its fixed source key so shared-schema workers cannot contaminate another.
    await db.delete(crmStrategyApplications);
    await db.delete(crmStrategySources).where(eq(crmStrategySources.id, "eteba-2026"));
    const [contact, lead] = await db.insert(crmContacts).values([
      { firstName: "Next", lastName: "Fixture", email: "next@example.test", company: "Retained Company",
        title: "Retained Title", stage: "negotiation", notes: "Retained notes", assignedTo: "retained@example.test", leadStrategy: original },
      { firstName: "Lead", lastName: "Fixture", company: "Explicitly confirmed company alias" },
    ]).returning();
    contactId = contact.id; leadId = lead.id;
    const [email, note] = await db.insert(crmActivities).values([
      { contactId, type: "email", subject: "Recorded email", crtaReceiptHash: "fixture", govRndCoSig: "" },
      { contactId, type: "note", subject: "Draft only", crtaReceiptHash: "fixture", govRndCoSig: "" },
    ]).returning();
    emailId = email.id; noteId = note.id;
    const [future] = await db.insert(crmMeetings).values({ contactId, title: "Future booking", heldAt: new Date(Date.now() + 86400000) }).returning();
    futureMeetingId = future.id;
    await db.insert(crmStrategySources).values({
      id: "eteba-2026", sourceName: "Disposable source", sourceSha256: "a".repeat(64),
      entries: ["partial", "new", "duplicate", "stale", "rollback", "concurrent", "excluded"].map((id, index) => ({
        id, rank: index + 1, name: `Source ${id}`, company: "Source Company", title: "Source Title",
        email: null, disposition: id === "excluded" ? "excluded" : "included",
        exclusionReason: id === "excluded" ? "Campaign only" : "", proposedStrategy: proposed,
      })),
    });
    const app = express(); app.use(express.json()); app.use(crmRouter);
    server = await new Promise<Server>(resolve => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    fixture.failAction = "";
    await db.delete(crmStrategyApplications);
    await db.delete(crmStrategySources).where(eq(crmStrategySources.id, "eteba-2026"));
    server?.closeAllConnections();
    if (server) await new Promise<void>(resolve => server.close(() => resolve()));
  });
  it("denies anonymous strategy approval, queue, preview and reminder mutations", async () => {
    expect((await request("/strategy-import-review/eteba-2026/apply", "POST", {}, null)).status).toBe(401);
    expect((await request("/follow-ups", "GET", undefined, null)).status).toBe(401);
    expect((await request("/follow-ups/preview", "POST", plan(), null)).status).toBe(401);
    expect((await request("/follow-ups", "POST", {}, null)).status).toBe(401);
    expect((await request("/follow-ups/1", "PATCH", {}, null)).status).toBe(401);
  });
  it("applies only checked fields, preserves history, and safely replays lost responses", async () => {
    const input = await approval("partial");
    expect((await request("/strategy-import-review/eteba-2026/apply", "POST", { ...input, identityConfirmed: false })).status).toBe(400);
    const saved = await request("/strategy-import-review/eteba-2026/apply", "POST", input);
    expect(saved.status).toBe(200);
    expect(saved.body.contact).toMatchObject({
      stage: "negotiation", notes: "Retained notes", assignedTo: "retained@example.test",
      company: "Retained Company", title: "Retained Title", leadStrategy: { ...original, priority: "A" },
    });
    const replay = await request("/strategy-import-review/eteba-2026/apply", "POST", input);
    expect(replay.body).toMatchObject({ replayed: true, applicationId: input.idempotencyKey, contact: { id: contactId } });
    expect((await request("/strategy-import-review/eteba-2026/apply", "POST", { ...input, fields: ["source"] })).status).toBe(409);
    expect((await request("/strategy-import-review/eteba-2026/apply", "POST", input, generateToken("other@example.test", true))).status).toBe(409);
    expect((await review()).rows.find((r: any) => r.id === "partial").appliedContactId).toBe(contactId);
  });
  it("rejects stale target/source reviews and exclusions, never deleting contacts", async () => {
    const stale = await approval("stale");
    await db.update(crmContacts).set({ notes: "New operator note" }).where(eq(crmContacts.id, contactId));
    expect((await request("/strategy-import-review/eteba-2026/apply", "POST", stale)).status).toBe(409);
    const fresh = await approval("stale");
    expect((await request("/strategy-import-review/eteba-2026/apply", "POST", { ...fresh, sourceSha256: "b".repeat(64) })).status).toBe(409);
    expect((await request("/strategy-import-review/eteba-2026/apply", "POST", { ...fresh, proposalVersion: "b".repeat(64) })).status).toBe(409);
    const excluded = await approval("excluded");
    expect((await request("/strategy-import-review/eteba-2026/apply", "POST", excluded)).status).toBe(409);
    expect((await request(`/contacts/${contactId}`)).body.notes).toBe("New operator note");
  });
  it("creates only explicitly confirmed prospects, rejects duplicate email and binds one source to one target", async () => {
    const { contactId: _id, expectedContactVersion: _version, ...input } = await approval("new");
    const body = { ...input, newContact: { firstName: "Explicit", lastName: "New Fixture", email: "explicit@example.test", company: "Confirmed Company", title: "Confirmed Title" } };
    const saved = await request("/strategy-import-review/eteba-2026/apply", "POST", body);
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({ createdContact: true, contact: { stage: "prospect", assignedTo: null, notes: null } });
    expect((await request("/strategy-import-review/eteba-2026/apply", "POST", body)).body.contact.id).toBe(saved.body.contact.id);
    expect((await request("/strategy-import-review/eteba-2026/apply", "POST", { ...body, idempotencyKey: randomUUID() })).status).toBe(409);
    const { contactId: _c, expectedContactVersion: _v, ...duplicate } = await approval("duplicate");
    expect((await request("/strategy-import-review/eteba-2026/apply", "POST", { ...duplicate, newContact: { ...body.newContact, email: " NEXT@EXAMPLE.TEST " } })).status).toBe(409);
  });
  it("serializes simultaneous approvals and rolls back contact changes if audit fails", async () => {
    const input = await approval("concurrent");
    const results = await Promise.all([0, 1].map(() => request("/strategy-import-review/eteba-2026/apply", "POST", input)));
    expect(results.map(r => r.status)).toEqual([200, 200]);
    expect(results.filter(r => r.body.replayed)).toHaveLength(1);
    const failed = await approval("rollback");
    const before = (await request(`/contacts/${contactId}`)).body;
    fixture.failAction = "strategy.applied";
    expect((await request("/strategy-import-review/eteba-2026/apply", "POST", { ...failed, fields: ["followUpPlan"] })).status).toBe(500);
    fixture.failAction = "";
    expect((await request(`/contacts/${contactId}`)).body).toEqual(before);
    expect(await db.select().from(crmStrategyApplications).where(eq(crmStrategyApplications.id, failed.idempotencyKey))).toHaveLength(0);
  });
  it("does not schedule from notes, unconfirmed plans, wrong contacts or future bookings", async () => {
    expect((await preview({ ...plan(), confirmed: false })).status).toBe(400);
    expect((await preview({ ...plan(), anchorId: noteId })).status).toBe(400);
    expect((await preview({ ...plan(), contactId: leadId })).status).toBe(409);
    expect((await preview({ ...plan(), anchorType: "meeting", anchorId: futureMeetingId })).status).toBe(400);
    expect((await preview({ ...plan(), anchorType: "confirmed_start", anchorId: null, anchorAt: new Date(Date.now() + 86400000).toISOString() })).status).toBe(400);
    expect((await request("/follow-ups", "POST", plan())).status).toBe(400);
    expect((await request(`/follow-ups/anchors?contactId=${contactId}`)).body.map((a: any) => a.id)).toEqual([emailId]);
    expect(await db.select().from(crmFollowUps)).toHaveLength(0);
  });
  it("previews without writes, creates once and replays the same confirmed request", async () => {
    const p = plan(), before = await db.select().from(crmFollowUps);
    const result = await preview(p);
    expect(result.status).toBe(200); expect(result.body.calendar).toBe("weekdays_only");
    expect(await db.select().from(crmFollowUps)).toEqual(before);
    const input = { ...p, previewVersion: result.body.previewVersion, idempotencyKey: randomUUID() };
    const results = await Promise.all([0, 1].map(() => request("/follow-ups", "POST", input)));
    expect(results.map(r => r.status)).toEqual([201, 201]); expect(results[0].body.id).toBe(results[1].body.id);
    expect((await request("/follow-ups", "POST", { ...input, title: "Different intent" })).status).toBe(409);
    expect((await request(`/follow-ups?contactId=${contactId}`)).body).toEqual(expect.arrayContaining([expect.objectContaining({ id: results[0].body.id, effectiveStatus: "due" })]));
  });
  it("blocks changed sources and stale previews until an explicitly previewed replacement anchor is approved", async () => {
    const created = await create(), stalePreview = await preview(plan());
    await db.update(crmActivities).set({ subject: "Source corrected" }).where(eq(crmActivities.id, emailId));
    expect((await request("/follow-ups", "POST", { ...plan(), idempotencyKey: randomUUID(), previewVersion: stalePreview.body.previewVersion })).status).toBe(409);
    const blocked = (await request(`/follow-ups?contactId=${contactId}`)).body.find((r: any) => r.id === created.body.id);
    expect(blocked.effectiveStatus).toBe("blocked_source_changed");
    expect((await request(`/follow-ups/${blocked.id}`, "PATCH", { action: "complete", expectedVersion: blocked.version })).status).toBe(409);
    const replacement = { ...plan(), anchorType: "confirmed_start", anchorId: null };
    const replacementPreview = await preview(replacement);
    expect((await request(`/follow-ups/${blocked.id}`, "PATCH", { action: "reanchor", expectedVersion: blocked.version, plan: replacement })).status).toBe(400);
    const updated = await request(`/follow-ups/${blocked.id}`, "PATCH", {
      action: "reanchor", expectedVersion: blocked.version, plan: replacement, previewVersion: replacementPreview.body.previewVersion,
    });
    expect(updated.status).toBe(200); expect(updated.body.effectiveStatus).toBe("due");
    expect((await request(`/follow-ups/${blocked.id}`, "PATCH", { action: "cancel", expectedVersion: blocked.version })).status).toBe(409);
    expect((await request(`/follow-ups/${blocked.id}`, "PATCH", { action: "complete", expectedVersion: updated.body.version })).body.status).toBe("completed");
  });
  it("holds company follow-ups until 14 elapsed days or an explicitly confirmed reply", async () => {
    const p = { ...plan(), companyHold: { leadContactId: leadId, leadOutreachAt: new Date(Date.now() - 86400000).toISOString(), confirmed: true } };
    const held = await create(p);
    expect(held.body.effectiveStatus).toBe("held_company");
    expect((await request(`/follow-ups/${held.body.id}`, "PATCH", { action: "complete", expectedVersion: held.body.version })).status).toBe(409);
    expect((await request(`/follow-ups/${held.body.id}`, "PATCH", { action: "release_hold", expectedVersion: held.body.version, replyAt: new Date().toISOString(), replyNote: "Reply received" })).status).toBe(400);
    const released = await request(`/follow-ups/${held.body.id}`, "PATCH", {
      action: "release_hold", expectedVersion: held.body.version, replyAt: new Date().toISOString(), replyNote: "Operator confirms actual lead reply", replyConfirmed: true,
    });
    expect(released.status).toBe(200); expect(released.body.effectiveStatus).toBe("due");
    const expired = await create({ ...p, companyHold: { ...p.companyHold, leadOutreachAt: new Date(Date.now() - 15 * 86400000).toISOString() } });
    expect(expired.body.effectiveStatus).toBe("due");
  });
  it("retains cancelled history, rejects changed targets, and rolls back failed reminder audits", async () => {
    const created = await create();
    const cancelled = await request(`/follow-ups/${created.body.id}`, "PATCH", { action: "cancel", expectedVersion: created.body.version });
    expect(cancelled.body.status).toBe("cancelled");
    expect((await request(`/follow-ups/${created.body.id}`, "PATCH", { action: "complete", expectedVersion: cancelled.body.version })).status).toBe(409);
    expect((await request(`/follow-ups?contactId=${contactId}`)).body.some((r: any) => r.id === created.body.id && r.status === "cancelled")).toBe(true);
    const before = await db.select().from(crmFollowUps);
    fixture.failAction = "follow_up.created";
    expect((await create()).status).toBe(500);
    fixture.failAction = "";
    expect(await db.select().from(crmFollowUps)).toEqual(before);
  });
  it("blocks deleted anchors without erasing historical reminders and permits safe cancellation", async () => {
    const [source] = await db.insert(crmActivities).values({
      contactId, type: "call", subject: "Disposable anchor", crtaReceiptHash: "fixture", govRndCoSig: "",
    }).returning();
    const created = await create({ ...plan(), anchorId: source.id });
    await db.delete(crmActivities).where(eq(crmActivities.id, source.id));
    const blocked = (await request(`/follow-ups?contactId=${contactId}`)).body.find((r: any) => r.id === created.body.id);
    expect(blocked.effectiveStatus).toBe("blocked_source_changed");
    expect((await request(`/follow-ups/${blocked.id}`, "PATCH", {
      action: "complete", expectedVersion: blocked.version,
    })).status).toBe(409);
    expect((await request(`/follow-ups/${blocked.id}`, "PATCH", {
      action: "cancel", expectedVersion: blocked.version,
    })).body.status).toBe("cancelled");
  });
  it("blocks a deleted company lead even after its hold interval elapsed", async () => {
    const [lead] = await db.insert(crmContacts).values({ firstName: "Temporary", lastName: "Company Lead" }).returning();
    const held = await create({ ...plan(), companyHold: {
      leadContactId: lead.id, leadOutreachAt: new Date(Date.now() - 15 * 86400000).toISOString(), confirmed: true,
    } });
    expect(held.body.effectiveStatus).toBe("due");
    await db.delete(crmContacts).where(eq(crmContacts.id, lead.id));
    expect((await request(`/follow-ups?contactId=${contactId}`)).body.find((r: any) => r.id === held.body.id).effectiveStatus).toBe("blocked_source_changed");
  });
});
