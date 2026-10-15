import { Router, type Request, type Response } from "express";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import {
  db, recruitingContactsTable as people, recruitingStaffedEmployeesTable as employees,
  recruitingStaffedEventsTable as events, recruitingResumesTable as resumes,
} from "@workspace/db";
import {
  CreateStaffedEmployeeBody, UpdateStaffedEmployeeBody, ArchiveStaffedEmployeeBody,
  CreateStaffedEmployeeResponse, UpdateStaffedEmployeeResponse, ArchiveStaffedEmployeeResponse,
  ReadStaffedEmployeeResponse, ListStaffedEmployeesResponse,
} from "@workspace/api-zod";
import { assignmentFields, assignmentSnapshot, employeeResponse, StaffingError } from "../services/staffedEmployees.js";
import { resumeStorageReady } from "../services/resumeStorageReadiness.js";
import { vaultDocumentVisible } from "../services/recruitingVaultManagement.js";

type Connection = Pick<typeof db, "select" | "execute">;
async function person(connection: Connection, id: number, owner: string) {
  const [row] = await connection.select().from(people).where(and(eq(people.id, id), eq(people.ownerEmail, owner))).limit(1);
  if (!row) throw new StaffingError("candidate_not_found", 404, "The selected person is not available in your workspace.");
  return row;
}
async function lockOwner(connection: Connection, owner: string) {
  await connection.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`staffed-employees:${owner}`},0))`);
}
async function ownedEmployee(connection: Connection, id: number, owner: string) {
  const [row] = await connection.select().from(employees).where(and(eq(employees.id, id), eq(employees.ownerKey, owner))).limit(1);
  if (!row) throw new StaffingError("employee_not_found", 404, "Staffing record not found.");
  return { row, contact: await person(connection, row.contactId, owner) };
}
async function checkDuplicate(connection: Connection, owner: string, contactId: number, input: ReturnType<typeof assignmentFields>, exceptId?: number) {
  const [existing] = await connection.select({ id: employees.id }).from(employees).where(and(
    eq(employees.ownerKey, owner), eq(employees.contactId, contactId), isNull(employees.archivedAt),
    sql`lower(${employees.clientName}) = lower(${input.clientName})`,
    sql`lower(${employees.roleTitle}) = lower(${input.roleTitle})`,
    sql`${employees.startDate} IS NOT DISTINCT FROM ${input.startDate}::date`,
    exceptId === undefined ? undefined : sql`${employees.id} <> ${exceptId}`,
  )).limit(1);
  if (existing) throw new StaffingError("employee_assignment_exists", 409, "This person already has this assignment. Open the existing record instead.", { employeeId: existing.id });
}
function idOf(req: Request) {
  const id = Number(req.params.employeeId);
  if (!Number.isSafeInteger(id) || id < 1) throw new StaffingError("invalid_employee_id", 400, "Invalid staffing record.");
  return id;
}
function versionMatches(actual: number, expected: number) {
  if (actual !== expected) throw new StaffingError("employee_version_conflict", 409, "This record changed in another session. Refresh and review it before saving again.");
}
function fail(res: Response, error: unknown) {
  if (error instanceof StaffingError) { res.status(error.status).json({ error: error.code, detail: error.message, ...error.extra }); return; }
  res.status(503).json({ error: "employee_storage_unavailable", detail: "Staffing storage is unavailable or the operation could not be confirmed. Refresh before retrying." });
}

export function createStaffedEmployeesRouter(ownerOf: (req: Request) => string) {
  const router = Router(), base = "/recruiting/employees";
  router.use(base, async (req, res, next) => {
    res.setHeader("Cache-Control", "private, no-store");
    const owner = ownerOf(req);
    if (!owner) { res.status(401).json({ error: "auth_required" }); return; }
    try {
      const ready = await db.execute(sql`SELECT to_regclass('public.recruiting_staffed_employees') IS NOT NULL
        AND to_regclass('public.recruiting_staffed_events') IS NOT NULL AS ready`);
      if (ready.rows[0]?.ready !== true) {
        res.status(503).json({ error: "employee_schema_unavailable", detail: "Publish the pending staffing database schema before using the employee vault." }); return;
      }
      res.locals.staffingOwner = owner; next();
    } catch (e) { fail(res, e); }
  });
  router.get(base, async (_req, res) => {
    try {
      const owner = res.locals.staffingOwner as string;
      const rows = await db.select({ employee: employees, contact: { fullName: people.fullName, email: people.email } })
        .from(employees).innerJoin(people, and(eq(people.id, employees.contactId), eq(people.ownerEmail, owner)))
        .where(eq(employees.ownerKey, owner)).orderBy(desc(employees.updatedAt));
      res.json(ListStaffedEmployeesResponse.parse({ employees: rows.map(r => employeeResponse(r.employee, r.contact)) }));
    } catch (e) { fail(res, e); }
  });
  router.post(base, async (req, res) => {
    const body = CreateStaffedEmployeeBody.safeParse(req.body);
    if (!body.success) { res.status(400).json({ error: "invalid_employee_input", detail: "Enter the staffing details and confirm their accuracy." }); return; }
    try {
      const owner = res.locals.staffingOwner as string;
      const fields = assignmentFields(body.data);
      const result = await db.transaction(async tx => {
        await lockOwner(tx, owner);
        let contact;
        if (body.data.contactId !== undefined) {
          contact = await person(tx, body.data.contactId, owner);
        } else {
          const fullName = body.data.fullName?.trim();
          const email = body.data.email?.trim().toLowerCase() || null;
          if (!fullName) throw new StaffingError("employee_name_required", 400, "Enter the employee's name or select an existing person.");
          if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
            throw new StaffingError("invalid_employee_email", 400, "Enter a valid email address or leave it blank.");
          const candidates = await tx.select({ id: people.id, fullName: people.fullName, email: people.email }).from(people)
            .where(and(eq(people.ownerEmail, owner), email
              ? sql`lower(${people.email}) = ${email}`
              : sql`lower(trim(${people.fullName})) = lower(${fullName})`));
          if (candidates.length) throw new StaffingError("candidate_confirmation_required", 409,
            "An existing person may match. Confirm that profile or review the identity details; no records were merged.", { candidates });
          if (!await resumeStorageReady(tx))
            throw new StaffingError("candidate_history_unavailable", 503, "Candidate history storage needs its pending schema update. No employee was created.");
          [contact] = await tx.insert(people).values({
            ownerEmail: owner, fullName, email, source: "staffed_employee_intake",
          }).returning();
        }
        await checkDuplicate(tx, owner, contact.id, fields);
        const [row] = await tx.insert(employees).values({ ownerKey: owner, contactId: contact.id, ...fields }).returning();
        await tx.insert(events).values({ employeeId: row.id, ownerKey: owner, kind: "created", before: null, after: assignmentSnapshot(row) });
        return employeeResponse(row, contact);
      });
      res.json(CreateStaffedEmployeeResponse.parse({ employee: result }));
    } catch (e) { fail(res, e); }
  });
  router.get(`${base}/:employeeId`, async (req, res) => {
    try {
      const owner = res.locals.staffingOwner as string;
      const { row, contact } = await ownedEmployee(db, idOf(req), owner);
      const versions = await db.select({
        id: resumes.id,
        filename: sql<string>`COALESCE((SELECT vm.filename FROM recruiting_vault_metadata vm WHERE
          vm.owner_key=${owner} AND vm.source='scout' AND vm.source_id=${resumes.id}::text AND vm.deleted_at IS NULL),${resumes.filename})`,
        createdAt: resumes.createdAt, parsed: resumes.parsed,
        originalAvailable: sql<boolean>`${resumes.objectPath} IS NOT NULL AND ${resumes.objectSha256} IS NOT NULL`,
      }).from(resumes).where(and(eq(resumes.ownerKey, owner), eq(resumes.contactId, row.contactId),
        vaultDocumentVisible(owner, "scout", resumes.id))).orderBy(desc(resumes.createdAt));
      const history = await db.select().from(events).where(and(eq(events.ownerKey, owner), eq(events.employeeId, row.id))).orderBy(desc(events.id));
      res.json(ReadStaffedEmployeeResponse.parse({
        employee: employeeResponse(row, contact),
        resumes: versions.map(v => ({ ...v, createdAt: v.createdAt.toISOString() })),
        history: history.map(h => ({ id: h.id, kind: h.kind, before: h.before, after: h.after, recordedAt: h.recordedAt.toISOString() })),
      }));
    } catch (e) { fail(res, e); }
  });
  router.patch(`${base}/:employeeId`, async (req, res) => {
    const body = UpdateStaffedEmployeeBody.safeParse(req.body);
    if (!body.success) { res.status(400).json({ error: "invalid_employee_input", detail: "Review the complete assignment and confirm the update." }); return; }
    try {
      const owner = res.locals.staffingOwner as string, id = idOf(req), input = body.data;
      const fields = assignmentFields(input);
      const result = await db.transaction(async tx => {
        await lockOwner(tx, owner);
        const { row, contact } = await ownedEmployee(tx, id, owner);
        versionMatches(row.version, input.version);
        if (!row.archivedAt) await checkDuplicate(tx, owner, row.contactId, fields, id);
        if (input.preferredResumeId !== null) {
          const [version] = await tx.select({ id: resumes.id }).from(resumes).where(and(
            eq(resumes.id, input.preferredResumeId), eq(resumes.ownerKey, owner), eq(resumes.contactId, row.contactId),
            sql`NOT EXISTS (SELECT 1 FROM recruiting_vault_metadata m WHERE m.owner_key=${owner}
              AND m.source='scout' AND m.source_id=${input.preferredResumeId}::text AND m.deleted_at IS NOT NULL)`,
          )).limit(1);
          if (!version) throw new StaffingError("employee_resume_mismatch", 400, "Select a retained resume belonging to this employee in your workspace.");
        }
        const [updated] = await tx.update(employees).set({
          ...fields, preferredResumeId: input.preferredResumeId, version: row.version + 1, updatedAt: new Date(),
        }).where(and(eq(employees.id, id), eq(employees.version, input.version))).returning();
        if (!updated) throw new StaffingError("employee_version_conflict", 409, "Record changed. Refresh before saving.");
        await tx.insert(events).values({ employeeId: id, ownerKey: owner, kind: "updated", before: assignmentSnapshot(row), after: assignmentSnapshot(updated) });
        return employeeResponse(updated, contact);
      });
      res.json(UpdateStaffedEmployeeResponse.parse({ employee: result }));
    } catch (e) { fail(res, e); }
  });
  router.post(`${base}/:employeeId/archive`, async (req, res) => {
    const body = ArchiveStaffedEmployeeBody.safeParse(req.body);
    if (!body.success) { res.status(400).json({ error: "invalid_archive_input" }); return; }
    try {
      const owner = res.locals.staffingOwner as string, id = idOf(req), input = body.data;
      const result = await db.transaction(async tx => {
        await lockOwner(tx, owner);
        const { row, contact } = await ownedEmployee(tx, id, owner);
        versionMatches(row.version, input.version);
        if (Boolean(row.archivedAt) === input.archived) return employeeResponse(row, contact);
        if (!input.archived) await checkDuplicate(tx, owner, row.contactId, assignmentFields(row), id);
        const [updated] = await tx.update(employees).set({
          archivedAt: input.archived ? new Date() : null, version: row.version + 1, updatedAt: new Date(),
        }).where(and(eq(employees.id, id), eq(employees.version, input.version))).returning();
        if (!updated) throw new StaffingError("employee_version_conflict", 409, "Record changed. Refresh before saving.");
        await tx.insert(events).values({
          employeeId: id, ownerKey: owner, kind: input.archived ? "archived" : "restored",
          before: assignmentSnapshot(row), after: assignmentSnapshot(updated),
        });
        return employeeResponse(updated, contact);
      });
      res.json(ArchiveStaffedEmployeeResponse.parse({ employee: result }));
    } catch (e) { fail(res, e); }
  });
  return router;
}
