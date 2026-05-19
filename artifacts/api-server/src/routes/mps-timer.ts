import { Router, type Request, type Response, type NextFunction } from "express";
import { db } from "@workspace/db";
import {
  mpsUsersTable,
  mpsEmployeesTable,
  mpsProjectsTable,
  mpsTimeEntriesTable,
  type MpsTimeEntry,
} from "@workspace/db";
import { eq, and, desc, gte, lte, sql } from "drizzle-orm";
import { createHash, randomBytes } from "node:crypto";
import { getAuth, clerkClient } from "@clerk/express";

// ── MPS Time Tracker API ─────────────────────────────────────────────────────
// Authentication is owned by Clerk (managed via the Auth pane). This module
// just bridges the Clerk user id → a local `mps_users` row that stores
// role + employee linkage. All routes mounted under `/api/mps/*`.

const router = Router();

// Bootstrap-admin list. The first signup matching one of these emails is
// promoted to admin during JIT provisioning. Everyone else is `employee` and
// must be promoted via SQL by an existing admin. Empty in dev unless the env
// var is set.
const ADMIN_EMAIL_ALLOWLIST = new Set(
  (process.env.MPS_ADMIN_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean),
);

// ── Helpers ──────────────────────────────────────────────────────────────────
function nano(): string {
  return randomBytes(12).toString("base64url");
}

function todayLocal(localDate?: string): string {
  if (localDate && /^\d{4}-\d{2}-\d{2}$/.test(localDate)) return localDate;
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function computeDurationSeconds(entry: { startTime: Date; endTime: Date | null; breakSeconds: number; breakStartTime: Date | null }): number {
  if (!entry.endTime) return 0;
  const baseSec = Math.floor((entry.endTime.getTime() - entry.startTime.getTime()) / 1000);
  const openBreakSec = entry.breakStartTime
    ? Math.floor((entry.endTime.getTime() - entry.breakStartTime.getTime()) / 1000)
    : 0;
  return Math.max(0, baseSec - entry.breakSeconds - openBreakSec);
}

function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

// Stable 32-bit signed hash of a string for use as a pg_advisory_lock key.
function hashTo32BitSigned(s: string): number {
  const h = createHash("sha256").update(s).digest();
  const u = h.readUInt32BE(0);
  return u > 0x7fffffff ? u - 0x100000000 : u;
}

interface MpsLocalUser { sub: string; email: string; name: string; role: "admin" | "employee" }
interface AuthedRequest extends Request { mpsUser?: MpsLocalUser }

// JIT-provision the local mirror row when we first see this Clerk user, and
// always link an mps_employees row. Returns the local user (role authoritative
// from the DB — Clerk never sees the role).
async function provisionFromClerk(clerkUserId: string): Promise<MpsLocalUser> {
  const [existing] = await db.select().from(mpsUsersTable).where(eq(mpsUsersTable.id, clerkUserId)).limit(1);
  if (existing) {
    return { sub: existing.id, email: existing.email, name: existing.name, role: existing.role as "admin" | "employee" };
  }

  // First time we see this user — fetch profile from Clerk and create the row.
  const clerkUser = await clerkClient.users.getUser(clerkUserId);
  const email = normalizeEmail(
    clerkUser.primaryEmailAddress?.emailAddress
      ?? clerkUser.emailAddresses[0]?.emailAddress
      ?? "",
  );
  if (!email) throw new Error("clerk_user_missing_email");
  const name = [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" ").trim()
    || clerkUser.username
    || email.split("@")[0];

  // SECURITY: role is decided server-side from the env allowlist. The Clerk
  // session never carries a role claim, so client-side tampering is impossible.
  const role: "admin" | "employee" = ADMIN_EMAIL_ALLOWLIST.has(email) ? "admin" : "employee";

  // If an mps_users row already exists with this email (e.g. from the legacy
  // scrypt auth before Clerk migration), adopt it by rekeying to the Clerk id.
  // mps_employees.user_id has a FK → mps_users.id with no ON UPDATE CASCADE,
  // so we cannot just `UPDATE mps_users.id`. Detach employees → delete old →
  // insert new → reattach, all in a transaction. user_id is nullable, so the
  // brief detach is safe.
  const [byEmail] = await db.select().from(mpsUsersTable).where(eq(mpsUsersTable.email, email)).limit(1);
  if (byEmail) {
    const adoptedRole = byEmail.role as "admin" | "employee";
    await db.transaction(async (tx) => {
      await tx.update(mpsEmployeesTable).set({ userId: null }).where(eq(mpsEmployeesTable.userId, byEmail.id));
      await tx.delete(mpsUsersTable).where(eq(mpsUsersTable.id, byEmail.id));
      await tx.insert(mpsUsersTable).values({ id: clerkUserId, email, name, role: adoptedRole });
      await tx.update(mpsEmployeesTable).set({ userId: clerkUserId }).where(eq(mpsEmployeesTable.email, email));
    });
    return { sub: clerkUserId, email, name, role: adoptedRole };
  }

  await db.insert(mpsUsersTable).values({ id: clerkUserId, email, name, role });
  return { sub: clerkUserId, email, name, role };
}

async function ensureEmployeeForUser(userId: string, name: string, email: string): Promise<typeof mpsEmployeesTable.$inferSelect> {
  const existing = await db.select().from(mpsEmployeesTable).where(eq(mpsEmployeesTable.userId, userId)).limit(1);
  if (existing[0]) return existing[0];
  const byEmail = await db.select().from(mpsEmployeesTable).where(eq(mpsEmployeesTable.email, email)).limit(1);
  if (byEmail[0]) {
    if (!byEmail[0].userId) {
      const [linked] = await db.update(mpsEmployeesTable).set({ userId }).where(eq(mpsEmployeesTable.id, byEmail[0].id)).returning();
      return linked;
    }
    return byEmail[0];
  }
  const [created] = await db.insert(mpsEmployeesTable).values({ id: nano(), userId, name, email }).returning();
  return created;
}

// Clerk auth gate + JIT provisioning. Sets req.mpsUser for downstream handlers.
async function requireMpsAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const auth = getAuth(req);
    const userId = auth?.userId;
    if (!userId) { res.status(401).json({ error: "auth_required" }); return; }
    const local = await provisionFromClerk(userId);
    req.mpsUser = local;
    next();
  } catch (err: any) {
    console.error("[mps-timer auth]", err?.message);
    res.status(401).json({ error: "auth_failed" });
  }
}

function requireMpsAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (req.mpsUser?.role !== "admin") { res.status(403).json({ error: "admin_required" }); return; }
  next();
}

// ── /me ──────────────────────────────────────────────────────────────────────
router.get("/mps/me", requireMpsAuth, async (req: AuthedRequest, res) => {
  const u = req.mpsUser!;
  const employee = await ensureEmployeeForUser(u.sub, u.name, u.email);
  res.json({
    user: { id: u.sub, email: u.email, name: u.name, role: u.role },
    employee: { id: employee.id, name: employee.name, email: employee.email },
  });
});

// ── Employees ────────────────────────────────────────────────────────────────
router.get("/mps/employees", requireMpsAuth, async (_req: AuthedRequest, res) => {
  const rows = await db.select().from(mpsEmployeesTable);
  res.json(rows.map(r => ({ id: r.id, name: r.name, email: r.email })));
});

// ── Projects ─────────────────────────────────────────────────────────────────
router.get("/mps/projects", requireMpsAuth, async (req: AuthedRequest, res) => {
  const includeCompleted = req.query.includeCompleted === "1" || req.mpsUser!.role === "admin";
  const rows = includeCompleted
    ? await db.select().from(mpsProjectsTable).orderBy(desc(mpsProjectsTable.createdAt))
    : await db.select().from(mpsProjectsTable).where(eq(mpsProjectsTable.completed, false)).orderBy(desc(mpsProjectsTable.createdAt));
  res.json(rows);
});

router.post("/mps/projects", requireMpsAuth, async (req: AuthedRequest, res) => {
  try {
    const { name, description } = req.body ?? {};
    const projectName = String(name ?? "").trim();
    if (!projectName) return res.status(400).json({ error: "missing_name" });
    const existing = await db.select().from(mpsProjectsTable).where(eq(mpsProjectsTable.name, projectName)).limit(1);
    if (existing[0]) return res.json(existing[0]);
    const [created] = await db.insert(mpsProjectsTable).values({
      name: projectName,
      description: description ? String(description) : null,
    }).returning();
    res.json(created);
  } catch (err: any) {
    console.error("[mps-timer projects POST]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/mps/projects/:id/complete", requireMpsAuth, requireMpsAdmin, async (req, res) => {
  const pid = Number(req.params.id);
  if (!Number.isFinite(pid)) return res.status(400).json({ error: "invalid_id" });
  const [updated] = await db.update(mpsProjectsTable)
    .set({ completed: true, completedAt: new Date() })
    .where(eq(mpsProjectsTable.id, pid))
    .returning();
  if (!updated) return res.status(404).json({ error: "not_found" });
  res.json(updated);
});

router.delete("/mps/projects/:id/complete", requireMpsAuth, requireMpsAdmin, async (req, res) => {
  const pid = Number(req.params.id);
  if (!Number.isFinite(pid)) return res.status(400).json({ error: "invalid_id" });
  const [updated] = await db.update(mpsProjectsTable)
    .set({ completed: false, completedAt: null })
    .where(eq(mpsProjectsTable.id, pid))
    .returning();
  if (!updated) return res.status(404).json({ error: "not_found" });
  res.json(updated);
});

router.delete("/mps/projects/:id", requireMpsAuth, requireMpsAdmin, async (req, res) => {
  const pid = Number(req.params.id);
  if (!Number.isFinite(pid)) return res.status(400).json({ error: "invalid_id" });
  await db.delete(mpsProjectsTable).where(eq(mpsProjectsTable.id, pid));
  res.json({ ok: true });
});

// ── Time Entries ─────────────────────────────────────────────────────────────
async function entryWithRefs(entry: MpsTimeEntry) {
  const [project] = await db.select().from(mpsProjectsTable).where(eq(mpsProjectsTable.id, entry.projectId)).limit(1);
  const [employee] = await db.select().from(mpsEmployeesTable).where(eq(mpsEmployeesTable.id, entry.employeeId)).limit(1);
  return { ...entry, project, employee };
}

router.get("/mps/time-entries", requireMpsAuth, async (req: AuthedRequest, res) => {
  const { from, to } = req.query as { from?: string; to?: string };
  const conds = [] as any[];
  if (req.mpsUser!.role !== "admin") {
    const employee = await ensureEmployeeForUser(req.mpsUser!.sub, req.mpsUser!.name, req.mpsUser!.email);
    conds.push(eq(mpsTimeEntriesTable.employeeId, employee.id));
  }
  if (from) conds.push(gte(mpsTimeEntriesTable.date, from));
  if (to) conds.push(lte(mpsTimeEntriesTable.date, to));

  const rows = conds.length
    ? await db.select().from(mpsTimeEntriesTable).where(and(...conds)).orderBy(desc(mpsTimeEntriesTable.startTime)).limit(500)
    : await db.select().from(mpsTimeEntriesTable).orderBy(desc(mpsTimeEntriesTable.startTime)).limit(500);

  const enriched = await Promise.all(rows.map(entryWithRefs));
  res.json(enriched);
});

router.post("/mps/time-entries", requireMpsAuth, async (req: AuthedRequest, res) => {
  try {
    const { projectId, projectName, notes, localDate } = req.body ?? {};
    const employee = await ensureEmployeeForUser(req.mpsUser!.sub, req.mpsUser!.name, req.mpsUser!.email);

    let project: typeof mpsProjectsTable.$inferSelect | undefined;
    if (projectId) {
      [project] = await db.select().from(mpsProjectsTable).where(eq(mpsProjectsTable.id, Number(projectId))).limit(1);
    } else if (projectName && String(projectName).trim()) {
      const trimmed = String(projectName).trim();
      [project] = await db.select().from(mpsProjectsTable).where(eq(mpsProjectsTable.name, trimmed)).limit(1);
      if (!project) {
        [project] = await db.insert(mpsProjectsTable).values({ name: trimmed }).returning();
      }
    }
    if (!project) return res.status(400).json({ error: "missing_project" });
    if (project.completed) return res.status(400).json({ error: "project_completed", message: `Project "${project.name}" is completed.` });
    const projectIdResolved = project.id;
    const projectName2 = project.name;

    // Single-active-timer invariant — atomic via advisory lock + partial unique index.
    const entry = await db.transaction(async (tx) => {
      const lockKey = hashTo32BitSigned(employee.id);
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${lockKey})`);

      const [active] = await tx.select().from(mpsTimeEntriesTable)
        .where(and(eq(mpsTimeEntriesTable.employeeId, employee.id), eq(mpsTimeEntriesTable.isActive, true)))
        .limit(1);
      if (active) {
        const stoppedAt = new Date();
        const openBreakSec = active.breakStartTime
          ? Math.floor((stoppedAt.getTime() - active.breakStartTime.getTime()) / 1000)
          : 0;
        const totalBreakSec = active.breakSeconds + openBreakSec;
        const baseSec = Math.floor((stoppedAt.getTime() - active.startTime.getTime()) / 1000);
        await tx.update(mpsTimeEntriesTable).set({
          endTime: stoppedAt,
          isActive: false,
          breakSeconds: totalBreakSec,
          breakStartTime: null,
          durationSeconds: Math.max(0, baseSec - totalBreakSec),
          updatedAt: stoppedAt,
        }).where(eq(mpsTimeEntriesTable.id, active.id));
      }

      const now = new Date();
      const [created] = await tx.insert(mpsTimeEntriesTable).values({
        employeeId: employee.id,
        projectId: projectIdResolved,
        startTime: now,
        breakSeconds: 0,
        isActive: true,
        notes: notes ? String(notes) : null,
        date: todayLocal(typeof localDate === "string" ? localDate : undefined),
      }).returning();
      return created;
    });

    res.json({ ...entry, project: { ...project, name: projectName2 }, employee: { id: employee.id, name: employee.name, email: employee.email } });
  } catch (err: any) {
    console.error("[mps-timer time-entries POST]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.patch("/mps/time-entries/:id", requireMpsAuth, async (req: AuthedRequest, res) => {
  try {
    const eid = Number(req.params.id);
    if (!Number.isFinite(eid)) return res.status(400).json({ error: "invalid_id" });

    const [entry] = await db.select().from(mpsTimeEntriesTable).where(eq(mpsTimeEntriesTable.id, eid)).limit(1);
    if (!entry) return res.status(404).json({ error: "not_found" });

    if (req.mpsUser!.role !== "admin") {
      const employee = await ensureEmployeeForUser(req.mpsUser!.sub, req.mpsUser!.name, req.mpsUser!.email);
      if (entry.employeeId !== employee.id) return res.status(403).json({ error: "forbidden" });
    }

    const { action, notes, startTime, endTime, breakSeconds } = req.body ?? {};
    const now = new Date();
    const patch: Partial<typeof mpsTimeEntriesTable.$inferInsert> = { updatedAt: now };

    if (action === "pause") {
      if (!entry.isActive) return res.status(400).json({ error: "not_active" });
      if (!entry.breakStartTime) patch.breakStartTime = now;
    } else if (action === "resume") {
      if (!entry.isActive) return res.status(400).json({ error: "not_active" });
      if (entry.breakStartTime) {
        const delta = Math.floor((now.getTime() - entry.breakStartTime.getTime()) / 1000);
        patch.breakSeconds = entry.breakSeconds + delta;
        patch.breakStartTime = null;
      }
    } else if (action === "stop") {
      if (!entry.isActive) return res.status(400).json({ error: "already_stopped" });
      const endAt = now;
      const openBreakSec = entry.breakStartTime
        ? Math.floor((endAt.getTime() - entry.breakStartTime.getTime()) / 1000)
        : 0;
      const totalBreakSec = entry.breakSeconds + openBreakSec;
      const baseSec = Math.floor((endAt.getTime() - entry.startTime.getTime()) / 1000);
      patch.endTime = endAt;
      patch.isActive = false;
      patch.breakStartTime = null;
      patch.breakSeconds = totalBreakSec;
      patch.durationSeconds = Math.max(0, baseSec - totalBreakSec);
      if (notes !== undefined) patch.notes = notes === null ? null : String(notes);
    } else if (action === "edit") {
      if (entry.isActive) return res.status(400).json({ error: "active_entry", message: "Stop the timer before editing." });
      const newStart = startTime ? new Date(startTime) : entry.startTime;
      const newEnd = endTime ? new Date(endTime) : entry.endTime;
      const newBreak = Number.isFinite(Number(breakSeconds)) ? Math.max(0, Math.floor(Number(breakSeconds))) : entry.breakSeconds;
      if (!newEnd) return res.status(400).json({ error: "missing_end_time" });
      if (newEnd.getTime() < newStart.getTime()) return res.status(400).json({ error: "end_before_start" });
      patch.startTime = newStart;
      patch.endTime = newEnd;
      patch.breakSeconds = newBreak;
      patch.durationSeconds = computeDurationSeconds({ startTime: newStart, endTime: newEnd, breakSeconds: newBreak, breakStartTime: null });
      if (notes !== undefined) patch.notes = notes === null ? null : String(notes);
    } else if (notes !== undefined) {
      patch.notes = notes === null ? null : String(notes);
    } else {
      return res.status(400).json({ error: "no_op" });
    }

    const [updated] = await db.update(mpsTimeEntriesTable).set(patch).where(eq(mpsTimeEntriesTable.id, eid)).returning();
    res.json(await entryWithRefs(updated));
  } catch (err: any) {
    console.error("[mps-timer time-entries PATCH]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.delete("/mps/time-entries/:id", requireMpsAuth, async (req: AuthedRequest, res) => {
  const eid = Number(req.params.id);
  if (!Number.isFinite(eid)) return res.status(400).json({ error: "invalid_id" });
  const [entry] = await db.select().from(mpsTimeEntriesTable).where(eq(mpsTimeEntriesTable.id, eid)).limit(1);
  if (!entry) return res.status(404).json({ error: "not_found" });
  if (req.mpsUser!.role !== "admin") {
    const employee = await ensureEmployeeForUser(req.mpsUser!.sub, req.mpsUser!.name, req.mpsUser!.email);
    if (entry.employeeId !== employee.id) return res.status(403).json({ error: "forbidden" });
  }
  await db.delete(mpsTimeEntriesTable).where(eq(mpsTimeEntriesTable.id, eid));
  res.json({ ok: true });
});

// ── Stats ────────────────────────────────────────────────────────────────────
router.get("/mps/stats", requireMpsAuth, async (req: AuthedRequest, res) => {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const conds = [gte(mpsTimeEntriesTable.startTime, thirtyDaysAgo)] as any[];
  if (req.mpsUser!.role !== "admin") {
    const employee = await ensureEmployeeForUser(req.mpsUser!.sub, req.mpsUser!.name, req.mpsUser!.email);
    conds.push(eq(mpsTimeEntriesTable.employeeId, employee.id));
  }
  const rows = await db.select().from(mpsTimeEntriesTable).where(and(...conds));
  const projects = await db.select().from(mpsProjectsTable);
  const projectName = new Map(projects.map(p => [p.id, p.name]));

  const byProject = new Map<string, number>();
  let totalSeconds = 0;
  let activeCount = 0;
  for (const r of rows) {
    if (r.isActive) { activeCount++; continue; }
    const sec = r.durationSeconds ?? 0;
    totalSeconds += sec;
    const name = projectName.get(r.projectId) ?? `#${r.projectId}`;
    byProject.set(name, (byProject.get(name) ?? 0) + sec);
  }
  res.json({
    totalSeconds,
    totalEntries: rows.length,
    activeCount,
    byProject: Array.from(byProject.entries())
      .map(([project, seconds]) => ({ project, seconds }))
      .sort((a, b) => b.seconds - a.seconds),
  });
});

export default router;
