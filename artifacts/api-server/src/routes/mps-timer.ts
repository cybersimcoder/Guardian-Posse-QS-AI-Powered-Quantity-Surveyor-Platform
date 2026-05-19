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
import jwt from "jsonwebtoken";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

// ── MPS Time Tracker API ─────────────────────────────────────────────────────
// Standalone auth (email + password) using the platform SESSION_SECRET.
// All routes mounted under `/api/mps/*`. Tokens carry `{mps: true, sub, role}`
// so they cannot be confused with kojie-platform JWTs.

const router = Router();
const JWT_SECRET = process.env.SESSION_SECRET ?? null;
const TOKEN_EXPIRY = "30d";

// Bootstrap-admin list. Only emails in this allowlist may sign up with
// role=admin; everyone else is forced to `employee` regardless of what the
// client sends. Without this guard, any anonymous user could mint an admin
// account and reach admin-only endpoints.
const ADMIN_EMAIL_ALLOWLIST = new Set(
  (process.env.MPS_ADMIN_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean),
);

if (!JWT_SECRET) {
  console.error("[mps-timer] CRITICAL: SESSION_SECRET not set — auth will not work.");
}

// ── Password hashing (scrypt, no extra dependency) ──────────────────────────
function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  try {
    const [salt, hash] = stored.split(":");
    if (!salt || !hash) return false;
    const expected = Buffer.from(hash, "hex");
    const actual = scryptSync(password, salt, 64);
    if (expected.length !== actual.length) return false;
    return timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

interface MpsTokenPayload { mps: true; sub: string; email: string; role: "admin" | "employee" }

function signToken(payload: { id: string; email: string; role: "admin" | "employee" }): string {
  if (!JWT_SECRET) throw new Error("SESSION_SECRET not configured");
  return jwt.sign(
    { mps: true, sub: payload.id, email: payload.email, role: payload.role } satisfies MpsTokenPayload,
    JWT_SECRET,
    { expiresIn: TOKEN_EXPIRY }
  );
}

function verifyMpsToken(token: string): MpsTokenPayload | null {
  if (!JWT_SECRET) return null;
  try {
    const p = jwt.verify(token, JWT_SECRET) as MpsTokenPayload;
    if (!p || p.mps !== true || !p.sub) return null;
    return p;
  } catch {
    return null;
  }
}

interface AuthedRequest extends Request { mpsUser?: MpsTokenPayload }

function requireMpsAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const h = req.headers["authorization"] as string | undefined;
  if (!h?.startsWith("Bearer ")) { res.status(401).json({ error: "auth_required" }); return; }
  const payload = verifyMpsToken(h.slice(7));
  if (!payload) { res.status(401).json({ error: "session_expired" }); return; }
  req.mpsUser = payload;
  next();
}

function requireMpsAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (req.mpsUser?.role !== "admin") { res.status(403).json({ error: "admin_required" }); return; }
  next();
}

// ── Helpers ──────────────────────────────────────────────────────────────────
function id(): string {
  return randomBytes(12).toString("base64url");
}

function todayLocal(localDate?: string): string {
  if (localDate && /^\d{4}-\d{2}-\d{2}$/.test(localDate)) return localDate;
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function computeDurationSeconds(entry: { startTime: Date; endTime: Date | null; breakSeconds: number; breakStartTime: Date | null }): number {
  if (!entry.endTime) return 0;
  const baseSec = Math.floor((entry.endTime.getTime() - entry.startTime.getTime()) / 1000);
  // breakStartTime should be null when stopped — but defensively roll any
  // still-open break into the total break.
  const openBreakSec = entry.breakStartTime
    ? Math.floor((entry.endTime.getTime() - entry.breakStartTime.getTime()) / 1000)
    : 0;
  return Math.max(0, baseSec - entry.breakSeconds - openBreakSec);
}

async function ensureEmployeeForUser(userId: string, name: string, email: string): Promise<typeof mpsEmployeesTable.$inferSelect> {
  const existing = await db.select().from(mpsEmployeesTable).where(eq(mpsEmployeesTable.userId, userId)).limit(1);
  if (existing[0]) return existing[0];
  // Fall back to email match (legacy/import) before creating a duplicate
  const byEmail = await db.select().from(mpsEmployeesTable).where(eq(mpsEmployeesTable.email, email)).limit(1);
  if (byEmail[0]) {
    if (!byEmail[0].userId) {
      const [linked] = await db.update(mpsEmployeesTable).set({ userId }).where(eq(mpsEmployeesTable.id, byEmail[0].id)).returning();
      return linked;
    }
    return byEmail[0];
  }
  const [created] = await db.insert(mpsEmployeesTable).values({ id: id(), userId, name, email }).returning();
  return created;
}

function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

// ── Auth ─────────────────────────────────────────────────────────────────────
router.post("/mps/auth/signup", async (req, res) => {
  try {
    const { email, password, name, role } = req.body ?? {};
    if (!email || !password || !name) return res.status(400).json({ error: "missing_fields" });
    if (typeof password !== "string" || password.length < 6) return res.status(400).json({ error: "weak_password", message: "Password must be at least 6 characters." });
    const normEmail = normalizeEmail(String(email));
    if (!normEmail.includes("@")) return res.status(400).json({ error: "invalid_email" });
    // SECURITY: never trust client-supplied role. Admin can only be assigned
    // if the signup email is in the bootstrap allowlist (MPS_ADMIN_EMAILS env
    // var). Existing admins promote others by editing the DB directly.
    const requestedAdmin = role === "admin";
    const safeRole: "admin" | "employee" =
      requestedAdmin && ADMIN_EMAIL_ALLOWLIST.has(normEmail) ? "admin" : "employee";

    const existing = await db.select().from(mpsUsersTable).where(eq(mpsUsersTable.email, normEmail)).limit(1);
    if (existing[0]) return res.status(409).json({ error: "email_taken", message: "An account with this email already exists." });

    const userId = id();
    const [user] = await db.insert(mpsUsersTable).values({
      id: userId,
      email: normEmail,
      passwordHash: hashPassword(password),
      name: String(name).trim(),
      role: safeRole,
    }).returning();

    await ensureEmployeeForUser(user.id, user.name, user.email);
    const token = signToken({ id: user.id, email: user.email, role: user.role as "admin" | "employee" });
    res.json({ token, user: { id: user.id, email: user.email, name: user.name, role: user.role } });
  } catch (err: any) {
    console.error("[mps-timer signup]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/mps/auth/signin", async (req, res) => {
  try {
    const { email, password } = req.body ?? {};
    if (!email || !password) return res.status(400).json({ error: "missing_fields" });
    const normEmail = normalizeEmail(String(email));
    const [user] = await db.select().from(mpsUsersTable).where(eq(mpsUsersTable.email, normEmail)).limit(1);
    if (!user || !verifyPassword(String(password), user.passwordHash)) {
      return res.status(401).json({ error: "invalid_credentials", message: "Invalid email or password." });
    }
    await ensureEmployeeForUser(user.id, user.name, user.email);
    const token = signToken({ id: user.id, email: user.email, role: user.role as "admin" | "employee" });
    res.json({ token, user: { id: user.id, email: user.email, name: user.name, role: user.role } });
  } catch (err: any) {
    console.error("[mps-timer signin]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.get("/mps/me", requireMpsAuth, async (req: AuthedRequest, res) => {
  const [user] = await db.select().from(mpsUsersTable).where(eq(mpsUsersTable.id, req.mpsUser!.sub)).limit(1);
  if (!user) return res.status(404).json({ error: "not_found" });
  const employee = await ensureEmployeeForUser(user.id, user.name, user.email);
  res.json({
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
    employee: { id: employee.id, name: employee.name, email: employee.email },
  });
});

router.post("/mps/auth/change-password", requireMpsAuth, async (req: AuthedRequest, res) => {
  try {
    const { currentPassword, newPassword } = req.body ?? {};
    if (!currentPassword || !newPassword) return res.status(400).json({ error: "missing_fields" });
    if (typeof newPassword !== "string" || newPassword.length < 6) return res.status(400).json({ error: "weak_password" });
    const [user] = await db.select().from(mpsUsersTable).where(eq(mpsUsersTable.id, req.mpsUser!.sub)).limit(1);
    if (!user || !verifyPassword(String(currentPassword), user.passwordHash)) {
      return res.status(401).json({ error: "invalid_current_password" });
    }
    await db.update(mpsUsersTable).set({ passwordHash: hashPassword(String(newPassword)) }).where(eq(mpsUsersTable.id, user.id));
    res.json({ ok: true });
  } catch (err: any) {
    console.error("[mps-timer change-password]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

// ── Employees ────────────────────────────────────────────────────────────────
router.get("/mps/employees", requireMpsAuth, async (req: AuthedRequest, res) => {
  // Both roles see the roster (needed to render names on the admin entry list
  // and to power the employee picker if extended). Sensitive fields stay on
  // the user row, which is not exposed.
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
    // Idempotent: re-using an existing project name returns the existing row
    // so the client can do find-or-create without a separate GET first.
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
  // Cascades to time entries via FK.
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
    const employee = await ensureEmployeeForUser(req.mpsUser!.sub, "", req.mpsUser!.email);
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
    const employee = await ensureEmployeeForUser(req.mpsUser!.sub, "", req.mpsUser!.email);

    // Find-or-create project by id or name. Refuse to start a timer on a
    // completed project — admins can re-open it first.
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

    // Single-active-timer invariant — enforced atomically with a row-level
    // advisory lock on the employee id so concurrent start requests serialize.
    // Combined with the partial unique index `mps_time_entries_one_active`,
    // this makes it impossible to end up with two active entries.
    const entry = await db.transaction(async (tx) => {
      // 32-bit signed integer key derived from employee id — pg_advisory_xact_lock
      // takes a bigint, and the lock auto-releases on COMMIT/ROLLBACK.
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

// Stable 32-bit signed hash of a string for use as a pg_advisory_lock key.
function hashTo32BitSigned(s: string): number {
  const h = createHash("sha256").update(s).digest();
  // Read the first 4 bytes as a signed int32.
  const u = h.readUInt32BE(0);
  return u > 0x7fffffff ? u - 0x100000000 : u;
}

router.patch("/mps/time-entries/:id", requireMpsAuth, async (req: AuthedRequest, res) => {
  try {
    const eid = Number(req.params.id);
    if (!Number.isFinite(eid)) return res.status(400).json({ error: "invalid_id" });

    const [entry] = await db.select().from(mpsTimeEntriesTable).where(eq(mpsTimeEntriesTable.id, eid)).limit(1);
    if (!entry) return res.status(404).json({ error: "not_found" });

    if (req.mpsUser!.role !== "admin") {
      const employee = await ensureEmployeeForUser(req.mpsUser!.sub, "", req.mpsUser!.email);
      if (entry.employeeId !== employee.id) return res.status(403).json({ error: "forbidden" });
    }

    const { action, notes, startTime, endTime, breakSeconds } = req.body ?? {};
    const now = new Date();
    const patch: Partial<typeof mpsTimeEntriesTable.$inferInsert> = { updatedAt: now };

    if (action === "pause") {
      // Begin a break. Idempotent — already-paused timers stay paused.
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
      // Admin / owner edit of a completed entry — recompute durationSeconds
      // from whatever subset of {startTime, endTime, breakSeconds} was sent.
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
    const employee = await ensureEmployeeForUser(req.mpsUser!.sub, "", req.mpsUser!.email);
    if (entry.employeeId !== employee.id) return res.status(403).json({ error: "forbidden" });
  }
  await db.delete(mpsTimeEntriesTable).where(eq(mpsTimeEntriesTable.id, eid));
  res.json({ ok: true });
});

// ── Stats ────────────────────────────────────────────────────────────────────
router.get("/mps/stats", requireMpsAuth, async (req: AuthedRequest, res) => {
  // Lightweight dashboard summary: hours per project (last 30 days), active
  // timer count, total entries. Scoped to user unless admin.
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const conds = [gte(mpsTimeEntriesTable.startTime, thirtyDaysAgo)] as any[];
  if (req.mpsUser!.role !== "admin") {
    const employee = await ensureEmployeeForUser(req.mpsUser!.sub, "", req.mpsUser!.email);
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
