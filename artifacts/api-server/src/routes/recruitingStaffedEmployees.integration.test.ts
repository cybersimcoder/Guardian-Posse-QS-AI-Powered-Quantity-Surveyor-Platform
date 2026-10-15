import { afterAll, beforeAll, beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import { randomUUID } from "node:crypto";
import { db, recruitingContactsTable, recruitingStaffedEmployeesTable, recruitingStaffedEventsTable, recruitingResumesTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import recruitingRouter from "./recruiting.js";
import { ObjectStorageService } from "../lib/objectStorage.js";
import { deleteVaultDocument, updateVaultMetadata } from "../services/recruitingVaultManagement.js";
vi.mock("../lib/webSearch.js", async original => ({
  ...await original<any>(), webSearchCapabilities: () => ({ geminiGrounded: false }),
}));

describe.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")("staffed employee vault lifecycle", () => {
  const session = randomUUID(), foreign = randomUUID(), owner = `guest:${session}`;
  const objects = new Map<string, Buffer>();
  const input = { fullName: "Synthetic Staff Member", email: "staffed-fixture@example.test",
    clientName: "Synthetic Client", roleTitle: "Project Engineer", location: "Fixture office",
    startDate: null, endDate: null, status: "needs_review", notes: "", confirmed: true };
  let server: http.Server, base: string, id: number, contactId: number, version: number, resumeId: number;
  async function call(path = "", method = "GET", body?: unknown, actor = session) {
    const r = await fetch(`${base}/recruiting${path}`, {
      method, headers: { "Content-Type": "application/json", ...(actor ? { "X-Recruiting-Session": actor } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: r.status, body: await r.json(), cache: r.headers.get("cache-control") };
  }
  const update = (more: Record<string, unknown> = {}) => ({ ...input, version, preferredResumeId: null, ...more });
  beforeAll(async () => {
    const app = express(); app.use(express.json({ limit: "2mb" })); app.use(recruitingRouter);
    server = http.createServer(app);
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${(server.address() as any).port}`;
  });
  beforeEach(() => {
    vi.spyOn(ObjectStorageService.prototype, "storeCandidateResumeObject").mockImplementation(async (path, bytes) => { objects.set(path, Buffer.from(bytes)); });
    vi.spyOn(ObjectStorageService.prototype, "readCandidateResumeObject").mockImplementation(async path => objects.get(path)!);
    vi.spyOn(ObjectStorageService.prototype, "deleteCandidateResumeObject").mockImplementation(async path => { objects.delete(path); });
  });
  afterEach(() => vi.restoreAllMocks());
  afterAll(async () => {
    await db.delete(recruitingStaffedEventsTable).where(eq(recruitingStaffedEventsTable.ownerKey, owner));
    await db.delete(recruitingStaffedEmployeesTable).where(eq(recruitingStaffedEmployeesTable.ownerKey, owner));
    await db.delete(recruitingResumesTable).where(eq(recruitingResumesTable.ownerKey, owner));
    await db.delete(recruitingContactsTable).where(eq(recruitingContactsTable.ownerEmail, owner));
    await new Promise<void>((resolve, reject) => server.close(e => e ? reject(e) : resolve()));
  });
  it("starts empty and rejects unauthenticated reads and unconfirmed creation", async () => {
    expect((await call("/employees", "GET", undefined, "")).status).toBe(401);
    const list = await call("/employees");
    expect(list.status).toBe(200);
    expect(list.cache).toContain("no-store");
    expect(list.body.employees).toEqual([]);
    expect((await call("/employees", "POST", { ...input, confirmed: false })).status).toBe(400);
    expect((await call("/employees", "POST", { ...input, status: "hired" })).status).toBe(400);
  });
  it("creates a real person and assignment with no invented dates, resumes, pipeline or outreach", async () => {
    const r = await call("/employees", "POST", { ...input, ownerKey: `guest:${foreign}`, version: 99 });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    ({ id, contactId, version } = r.body.employee);
    expect(r.body.employee).toMatchObject({ fullName: input.fullName, status: "needs_review", startDate: null, endDate: null, preferredResumeId: null, version: 1 });
    expect((await call("/employees", "GET", undefined, foreign)).body.employees).toHaveLength(0);
    const contact = (await db.select().from(recruitingContactsTable).where(eq(recruitingContactsTable.id, contactId)))[0];
    expect(contact.ownerEmail).toBe(owner);
    expect(contact.source).toBe("staffed_employee_intake");
    expect((await db.execute(sql`SELECT COUNT(*)::int n FROM recruiting_pipeline WHERE contact_id=${contactId}`)).rows[0].n).toBe(0);
    expect((await db.execute(sql`SELECT COUNT(*)::int n FROM recruiter_sequences WHERE created_by=${owner}`)).rows[0].n).toBe(0);
  });
  it("requires explicit reuse for a matching person and then prevents duplicate assignments", async () => {
    const r = await call("/employees", "POST", input);
    expect(r.status).toBe(409);
    expect(r.body.error).toBe("candidate_confirmation_required");
    expect(r.body.candidates).toEqual([{ id: contactId, fullName: input.fullName, email: input.email }]);
    const duplicate = await call("/employees", "POST", { ...input, contactId });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body).toMatchObject({ error: "employee_assignment_exists", employeeId: id });
    expect((await db.select().from(recruitingContactsTable).where(eq(recruitingContactsTable.ownerEmail, owner)))).toHaveLength(1);
    expect((await call("/employees", "POST", { ...input, contactId }, foreign)).status).toBe(404);
  });
  it("isolates read, update and archive from other owners", async () => {
    expect((await call(`/employees/${id}`, "GET", undefined, foreign)).status).toBe(404);
    expect((await call(`/employees/${id}`, "PATCH", update(), foreign)).status).toBe(404);
    expect((await call(`/employees/${id}/archive`, "POST", { version, archived: true }, foreign)).status).toBe(404);
  });
  it("keeps status explicit, validates dates, and rejects stale updates without overwriting data", async () => {
    expect((await call(`/employees/${id}`, "PATCH", update({ status: "active", clientName: "" }))).status).toBe(400);
    expect((await call(`/employees/${id}`, "PATCH", update({ startDate: "2026-02-30" }))).status).toBe(400);
    const r = await call(`/employees/${id}`, "PATCH", update({ status: "active", notes: "Operator-confirmed current assignment." }));
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const stale = await call(`/employees/${id}`, "PATCH", update({ notes: "Must never overwrite" }));
    expect(stale.status).toBe(409);
    expect(stale.body.error).toBe("employee_version_conflict");
    version = r.body.employee.version;
    const detail = await call(`/employees/${id}`);
    expect(detail.body.employee.notes).toBe("Operator-confirmed current assignment.");
    expect(detail.body.history).toHaveLength(2);
    expect(detail.body.history[0].before.status).toBe("needs_review");
    expect(detail.body.history[0].after.status).toBe("active");
  });
  it("uploads original resume bytes into the same person without creating an applicant or replacing staffing facts", async () => {
    const text = "Synthetic Staff Member\nstaffed-fixture@example.test\nEngineering and project controls experience in regulated environments. Skills include engineering, scheduling and safety reviews.\n";
    const upload = await call("/resumes", "POST", { filename: "staffed.txt", mimeType: "text/plain", content: Buffer.from(text).toString("base64"), contactId });
    expect(upload.status, JSON.stringify(upload.body)).toBe(200);
    resumeId = upload.body.resume.id;
    expect(upload.body.contactId).toBe(contactId);
    const detail = await call(`/employees/${id}`);
    expect(detail.body.employee.preferredResumeId).toBeNull();
    expect(detail.body.employee.status).toBe("active");
    expect(detail.body.resumes).toHaveLength(1);
    expect(detail.body.resumes[0]).toMatchObject({ id: resumeId, filename: "staffed.txt", originalAvailable: true });
    expect([...objects.values()][0].toString()).toBe(text);
  });
  it("designates only a retained resume for the correct person and does not merge unrelated versions", async () => {
    const [other] = await db.insert(recruitingContactsTable).values({ ownerEmail: owner, fullName: "Other synthetic person", source: "synthetic-fixture" }).returning();
    const [wrong] = await db.insert(recruitingResumesTable).values({
      ownerKey: owner, scoutId: null, contactId: other.id, filename: "unrelated.txt",
    }).returning();
    expect((await call(`/employees/${id}`, "PATCH", update({ preferredResumeId: wrong.id }))).status).toBe(400);
    const r = await call(`/employees/${id}`, "PATCH", update({ status: "active", preferredResumeId: resumeId }));
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    version = r.body.employee.version;
    expect(r.body.employee.preferredResumeId).toBe(resumeId);
  });
  it("ends and retains an assignment, archives/restores it without deleting the employee or resume", async () => {
    const ended = await call(`/employees/${id}`, "PATCH", update({ status: "ended", preferredResumeId: resumeId, endDate: "2026-10-01" }));
    expect(ended.status).toBe(200);
    version = ended.body.employee.version;
    const archived = await call(`/employees/${id}/archive`, "POST", { version, archived: true });
    expect(archived.status).toBe(200);
    version = archived.body.employee.version;
    expect(archived.body.employee.archivedAt).not.toBeNull();
    expect((await call(`/employees/${id}`)).body.resumes).toHaveLength(1);
    const restored = await call(`/employees/${id}/archive`, "POST", { version, archived: false });
    expect(restored.status).toBe(200);
    version = restored.body.employee.version;
    expect(restored.body.employee).toMatchObject({ archivedAt: null, status: "ended", preferredResumeId: resumeId });
    const detail = await call(`/employees/${id}`);
    expect(detail.body.history.map((h: any) => h.kind)).toEqual(["restored", "archived", "updated", "updated", "updated", "created"]);
    expect((await db.select().from(recruitingContactsTable).where(eq(recruitingContactsTable.id, contactId)))).toHaveLength(1);
    expect(objects.size).toBe(1);
  });
  it("respects vault aliases and deliberate resume deletion without blocking it or retaining a dangling current version", async () => {
    await updateVaultMetadata(owner, "scout", String(resumeId), { filename: "Employee current resume.txt" });
    expect((await call(`/employees/${id}`)).body.resumes[0].filename).toBe("Employee current resume.txt");
    await deleteVaultDocument(owner, "scout", String(resumeId));
    const detail = await call(`/employees/${id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.resumes).toHaveLength(0);
    expect(detail.body.employee.preferredResumeId).toBeNull();
    expect(detail.body.history).toHaveLength(6);
    expect(detail.body.history[0].after.preferredResumeId).toBe(resumeId); // historical designation, not a retained file
    expect(objects.size).toBe(0);
  });
});
