import { Router } from "express";
import { db } from "@workspace/db";
import {
  pmSchedulesTable,
  workOrdersTable,
  woTasksTable,
  woPartsTable,
} from "@workspace/db/schema";
import { eq, and, desc, sql } from "drizzle-orm";
import { logComplianceEvent } from "../lib/compliance-log.js";

// ─────────────────────────────────────────────────────────────────────────────
// PM Schedules — preventive maintenance templates that generate draft WOs
// when due. The generate-wo action is atomic (transaction): one PM, one
// advance of nextDueDate, one new WO + tasks + parts. A per-schedule advisory
// lock prevents two concurrent "generate" calls from creating duplicate WOs.
// ─────────────────────────────────────────────────────────────────────────────

const router = Router();

const VALID_FREQ = ["calendar", "runtime", "cycles", "condition"];
function bad(res: any, msg: string) { return res.status(400).json({ error: msg }); }

router.get("/projects/:projectId/pm-schedules", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    if (!Number.isFinite(projectId)) return bad(res, "invalid projectId");
    const rows = await db.select().from(pmSchedulesTable)
      .where(eq(pmSchedulesTable.projectId, projectId))
      .orderBy(desc(pmSchedulesTable.createdAt));
    res.json(rows);
  } catch (err: any) {
    console.error("[PMSchedules GET]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/projects/:projectId/pm-schedules", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    if (!Number.isFinite(projectId)) return bad(res, "invalid projectId");
    const b = req.body ?? {};
    if (!b.code || typeof b.code !== "string") return bad(res, "code required");
    if (!b.title || typeof b.title !== "string") return bad(res, "title required");
    if (b.frequencyType && !VALID_FREQ.includes(b.frequencyType)) return bad(res, "invalid frequencyType");
    // taskTemplate / partsTemplate must be arrays of objects if supplied.
    if (b.taskTemplate != null && !Array.isArray(b.taskTemplate)) return bad(res, "taskTemplate must be array");
    if (b.partsTemplate != null && !Array.isArray(b.partsTemplate)) return bad(res, "partsTemplate must be array");

    const [row] = await db.insert(pmSchedulesTable).values({
      projectId,
      code: b.code, title: b.title,
      assetTag: b.assetTag ?? "",
      workType: b.workType ?? "preventive",
      frequencyType: b.frequencyType ?? "calendar",
      intervalDays: b.intervalDays != null ? Number(b.intervalDays) : null,
      intervalHours: b.intervalHours != null ? Number(b.intervalHours) : null,
      intervalCycles: b.intervalCycles != null ? Number(b.intervalCycles) : null,
      nextDueDate: b.nextDueDate || null,
      leadTimeDays: b.leadTimeDays != null ? Number(b.leadTimeDays) : 7,
      taskTemplate: b.taskTemplate ?? [],
      partsTemplate: b.partsTemplate ?? [],
      criticality: b.criticality != null ? Number(b.criticality) : 3,
      active: b.active != null ? !!b.active : true,
      notes: b.notes ?? "",
    }).returning();
    res.json({ ok: true, row });
  } catch (err: any) {
    console.error("[PMSchedules POST]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.patch("/projects/:projectId/pm-schedules/:id", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const id = Number(req.params.id);
    if (!Number.isFinite(projectId) || !Number.isFinite(id)) return bad(res, "invalid id");
    const b = req.body ?? {};
    if (b.frequencyType && !VALID_FREQ.includes(b.frequencyType)) return bad(res, "invalid frequencyType");
    const patch: Record<string, any> = {};
    for (const k of ["code","title","assetTag","workType","frequencyType","nextDueDate","notes"]) {
      if (k in b) patch[k] = b[k];
    }
    for (const n of ["intervalDays","intervalHours","intervalCycles","leadTimeDays","criticality"]) {
      if (n in b) patch[n] = b[n] != null ? Number(b[n]) : null;
    }
    if ("active" in b) patch.active = !!b.active;
    if ("taskTemplate" in b) {
      if (!Array.isArray(b.taskTemplate)) return bad(res, "taskTemplate must be array");
      patch.taskTemplate = b.taskTemplate;
    }
    if ("partsTemplate" in b) {
      if (!Array.isArray(b.partsTemplate)) return bad(res, "partsTemplate must be array");
      patch.partsTemplate = b.partsTemplate;
    }
    const [row] = await db.update(pmSchedulesTable).set(patch)
      .where(and(eq(pmSchedulesTable.id, id), eq(pmSchedulesTable.projectId, projectId)))
      .returning();
    if (!row) return res.status(404).json({ error: "not_found" });
    res.json({ ok: true, row });
  } catch (err: any) {
    console.error("[PMSchedules PATCH]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.delete("/projects/:projectId/pm-schedules/:id", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const id = Number(req.params.id);
    if (!Number.isFinite(projectId) || !Number.isFinite(id)) return bad(res, "invalid id");
    const result = await db.delete(pmSchedulesTable)
      .where(and(eq(pmSchedulesTable.id, id), eq(pmSchedulesTable.projectId, projectId)))
      .returning({ id: pmSchedulesTable.id });
    if (result.length === 0) return res.status(404).json({ error: "not_found" });
    res.json({ ok: true });
  } catch (err: any) {
    console.error("[PMSchedules DELETE]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

/**
 * Generate a draft WO from this PM schedule. Atomic in a transaction with a
 * per-schedule advisory_xact_lock so two concurrent calls cannot create two
 * WOs for the same period. Advances nextDueDate by intervalDays (calendar
 * frequencies only — runtime/condition advancement requires external signal
 * and is left to a future job; we 400 on those for honesty).
 */
router.post("/projects/:projectId/pm-schedules/:id/generate-wo", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const id = Number(req.params.id);
    if (!Number.isFinite(projectId) || !Number.isFinite(id)) return bad(res, "invalid id");
    const b = req.body ?? {};
    const requestedBy = String(b.requestedBy ?? "");

    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('pm_sched_' || ${id}::text))`);
      const [pm] = await tx.select().from(pmSchedulesTable)
        .where(and(eq(pmSchedulesTable.id, id), eq(pmSchedulesTable.projectId, projectId))).limit(1);
      if (!pm) return { kind: "not_found" as const };
      if (!pm.active) return { kind: "inactive" as const };
      if (pm.frequencyType !== "calendar") return { kind: "unsupported_frequency" as const };
      if (!pm.intervalDays || pm.intervalDays <= 0) return { kind: "no_interval" as const };

      // Idempotency guard: if a WO was already generated for this schedule
      // today, refuse rather than create a semantic duplicate. The advisory
      // lock alone serializes writes but does not block "lock → A commits →
      // B reads A's new nextDueDate → B generates again" sequences. This
      // check uses the freshly-read row inside the same lock+tx.
      const todayStr = new Date().toISOString().slice(0, 10);
      if (pm.lastGeneratedDate === todayStr) {
        return { kind: "already_generated" as const, lastGeneratedDate: todayStr };
      }

      // Honest WO numbering: count + 1 within project. Race-safe enough under
      // the per-schedule lock; cross-schedule collisions are still possible in
      // bursts, and the woNumber field allows duplicates intentionally so the
      // operator can adjust.
      const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` })
        .from(workOrdersTable).where(eq(workOrdersTable.projectId, projectId));
      const woNumber = `WO-${String(Number(n) + 1).padStart(5, "0")}`;

      const [wo] = await tx.insert(workOrdersTable).values({
        projectId,
        woNumber,
        title: `${pm.code} — ${pm.title}`,
        description: `Auto-generated from PM schedule ${pm.code}.`,
        assetTag: pm.assetTag,
        workType: pm.workType,
        status: "draft",
        priority: "normal",
        criticality: pm.criticality,
        requestedBy,
        parentPmScheduleId: pm.id,
      }).returning();

      const tasks = Array.isArray(pm.taskTemplate) ? (pm.taskTemplate as any[]) : [];
      if (tasks.length > 0) {
        await tx.insert(woTasksTable).values(tasks.map((t, i) => ({
          woId: wo.id,
          seq: Number(t.seq ?? i + 1),
          instruction: String(t.instruction ?? `Step ${i + 1}`),
        })));
      }

      const parts = Array.isArray(pm.partsTemplate) ? (pm.partsTemplate as any[]) : [];
      if (parts.length > 0) {
        // Honest validation — if ANY template entry is malformed, refuse the
        // whole generation rather than silently dropping rows. The operator
        // must fix the schedule template.
        const cleaned: { partId: number; qty: number }[] = [];
        for (const p of parts) {
          const partId = Number(p?.partId);
          const qty = Number(p?.qty);
          if (!Number.isFinite(partId) || partId <= 0 || !Number.isFinite(qty) || qty <= 0) {
            return { kind: "bad_template" as const };
          }
          cleaned.push({ partId, qty });
        }
        await tx.insert(woPartsTable).values(cleaned.map(p => ({
          woId: wo.id,
          partId: p.partId,
          qtyRequested: p.qty,
          qtyIssued: 0,
        })));
      }

      // Advance the schedule. Use last next-due date (or today) as the basis
      // so missed cycles don't compound silently — the operator can see the
      // gap and catch up.
      const basis = pm.nextDueDate ? new Date(pm.nextDueDate as any) : new Date();
      const next = new Date(basis);
      next.setDate(next.getDate() + (pm.intervalDays ?? 0));
      const nextStr = next.toISOString().slice(0, 10);
      await tx.update(pmSchedulesTable).set({
        lastGeneratedDate: todayStr,
        nextDueDate: nextStr,
      }).where(eq(pmSchedulesTable.id, id));

      return { kind: "ok" as const, wo, nextDueDate: nextStr };
    });

    if (result.kind === "not_found") return res.status(404).json({ error: "not_found" });
    if (result.kind === "inactive") return res.status(409).json({ error: "schedule_inactive" });
    if (result.kind === "unsupported_frequency") return res.status(400).json({ error: "unsupported_frequency", detail: "Only calendar-based PMs can be generated automatically. Runtime/condition PMs require external trigger." });
    if (result.kind === "no_interval") return res.status(400).json({ error: "no_interval", detail: "PM has no intervalDays set." });
    if (result.kind === "already_generated") return res.status(409).json({ error: "already_generated_today", detail: `A WO was already generated from this PM on ${result.lastGeneratedDate}. Wait for the next cycle.` });
    if (result.kind === "bad_template") return res.status(400).json({ error: "bad_parts_template", detail: "PM partsTemplate contains an entry with invalid partId or qty. Fix the schedule before generating." });

    // Compliance trail — PM generation invokes Test Control (10 CFR 50 App B
    // Crit XI / NQA-1 R11) and the equipment-reliability process (INPO
    // AP-913). This is the auditable record that the PM was actioned on
    // its scheduled cycle.
    await logComplianceEvent({
      type: "compliance:pm.generate",
      projectId,
      entityKind: "pm_schedule",
      entityId: id,
      summary: `PM ${result.wo.woNumber} generated from schedule (next due ${result.nextDueDate})`,
      bundles: ["PM_GENERATE"],
      detail: {
        woNumber: result.wo.woNumber,
        woId: result.wo.id,
        nextDueDate: result.nextDueDate,
        requestedBy,
      },
      req,
    });

    res.json({ ok: true, wo: result.wo, nextDueDate: result.nextDueDate });
  } catch (err: any) {
    console.error("[PMSchedules generate-wo]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

export default router;
