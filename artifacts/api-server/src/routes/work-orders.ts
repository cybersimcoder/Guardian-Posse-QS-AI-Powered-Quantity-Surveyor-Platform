import { Router } from "express";
import { db } from "@workspace/db";
import {
  workOrdersTable,
  woTasksTable,
  woLaborTable,
  woPartsTable,
  partsCatalogTable,
  partsInventoryTable,
  partsTransactionsTable,
} from "@workspace/db/schema";
import { eq, and, desc, sql } from "drizzle-orm";
import { logComplianceEvent } from "../lib/compliance-log.js";

// ─────────────────────────────────────────────────────────────────────────────
// Work Orders router — corrective + preventive + outage work tracking.
// Mirrors the established motor-assets pattern: project-scoped routes,
// honest 4xx on bad input, 500 on uncaught errors. Stock-affecting actions
// (issuing parts) run inside a transaction with conditional UPDATE so two
// concurrent issues cannot drive on_hand negative.
// ─────────────────────────────────────────────────────────────────────────────

const router = Router();

const VALID_STATUS = ["draft", "approved", "scheduled", "in-progress", "on-hold", "completed", "cancelled"];
const VALID_WORK_TYPE = ["corrective", "preventive", "predictive", "outage", "safety"];
const VALID_PRIORITY = ["low", "normal", "high", "urgent", "emergency"];

function bad(res: any, msg: string) { return res.status(400).json({ error: msg }); }

// ── Strict parsers — reject ambiguous input rather than coercing silently. ──
// `!!value` would turn the string "false" into true; Number(""+) into 0, etc.
// These helpers return { ok, value } | { error } so callers can 400 honestly.
function parseStrictBool(v: unknown): { ok: true; value: boolean } | { error: string } {
  if (typeof v === "boolean") return { ok: true, value: v };
  return { error: "must be true or false" };
}
function parseStrictNumber(v: unknown, opts: { min?: number; max?: number; allowNull?: boolean } = {}): { ok: true; value: number | null } | { error: string } {
  if (v === null || v === undefined || v === "") {
    if (opts.allowNull) return { ok: true, value: null };
    return { error: "required number" };
  }
  const n = typeof v === "number" ? v : (typeof v === "string" && v.trim() !== "" ? Number(v) : NaN);
  if (!Number.isFinite(n)) return { error: "must be a finite number" };
  if (opts.min !== undefined && n < opts.min) return { error: `must be >= ${opts.min}` };
  if (opts.max !== undefined && n > opts.max) return { error: `must be <= ${opts.max}` };
  return { ok: true, value: n };
}

// ── List + create ───────────────────────────────────────────────────────────
router.get("/projects/:projectId/work-orders", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    if (!Number.isFinite(projectId)) return bad(res, "invalid projectId");
    const rows = await db.select().from(workOrdersTable)
      .where(eq(workOrdersTable.projectId, projectId))
      .orderBy(desc(workOrdersTable.createdAt));
    res.json(rows);
  } catch (err: any) {
    console.error("[WorkOrders GET]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/projects/:projectId/work-orders", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    if (!Number.isFinite(projectId)) return bad(res, "invalid projectId");
    const b = req.body ?? {};
    if (!b.woNumber || typeof b.woNumber !== "string") return bad(res, "woNumber required");
    if (!b.title || typeof b.title !== "string") return bad(res, "title required");
    if (b.status && !VALID_STATUS.includes(b.status)) return bad(res, "invalid status");
    if (b.workType && !VALID_WORK_TYPE.includes(b.workType)) return bad(res, "invalid workType");
    if (b.priority && !VALID_PRIORITY.includes(b.priority)) return bad(res, "invalid priority");

    // Strict parse the optional/typed fields. Any ambiguous value 400s.
    const crit = b.criticality !== undefined ? parseStrictNumber(b.criticality, { min: 1, max: 4 }) : { ok: true as const, value: 3 };
    if ("error" in crit) return bad(res, `criticality ${crit.error}`);
    const estHrs = parseStrictNumber(b.estimatedHours, { min: 0, allowNull: true });
    if ("error" in estHrs) return bad(res, `estimatedHours ${estHrs.error}`);
    const parentId = parseStrictNumber(b.parentPmScheduleId, { min: 1, allowNull: true });
    if ("error" in parentId) return bad(res, `parentPmScheduleId ${parentId.error}`);
    let lockout = false, twoPerson = false;
    if (b.lockoutRequired !== undefined) {
      const r = parseStrictBool(b.lockoutRequired);
      if ("error" in r) return bad(res, `lockoutRequired ${r.error}`);
      lockout = r.value;
    }
    if (b.twoPersonRule !== undefined) {
      const r = parseStrictBool(b.twoPersonRule);
      if ("error" in r) return bad(res, `twoPersonRule ${r.error}`);
      twoPerson = r.value;
    }

    const [row] = await db.insert(workOrdersTable).values({
      projectId,
      woNumber: b.woNumber,
      title: b.title,
      description: b.description ?? "",
      assetTag: b.assetTag ?? "",
      workType: b.workType ?? "corrective",
      status: b.status ?? "draft",
      priority: b.priority ?? "normal",
      criticality: crit.value ?? 3,
      safetyClass: b.safetyClass ?? "non-safety",
      lockoutRequired: lockout,
      twoPersonRule: twoPerson,
      requestedBy: b.requestedBy ?? "",
      assignedTo: b.assignedTo ?? "",
      plannedStart: b.plannedStart || null,
      plannedFinish: b.plannedFinish || null,
      estimatedHours: estHrs.value,
      parentPmScheduleId: parentId.value,
      notes: b.notes ?? "",
    }).returning();

    // Compliance trail: every new WO is a QA record (NQA-1 R17 / 10 CFR 50
    // App B Crit XVII). LOTO-required WOs additionally invoke OSHA 1910.147
    // + NFPA 70E since the LOTO procedure must be applied before work begins.
    await logComplianceEvent({
      type: "compliance:wo.create",
      projectId,
      entityKind: "work_order",
      entityId: row.id,
      summary: `Work order ${row.woNumber} created (${row.workType}, P${row.criticality})`,
      bundles: lockout ? ["WO_COMPLETE", "WO_LOTO_REQUIRED"] : ["WO_COMPLETE"],
      detail: {
        woNumber: row.woNumber,
        workType: row.workType,
        priority: row.priority,
        criticality: row.criticality,
        lockoutRequired: lockout,
        twoPersonRule: twoPerson,
        assetTag: row.assetTag || null,
      },
      req,
    });

    res.json({ ok: true, row });
  } catch (err: any) {
    console.error("[WorkOrders POST]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

// ── Single WO with sub-collections ──────────────────────────────────────────
router.get("/projects/:projectId/work-orders/:id", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const id = Number(req.params.id);
    if (!Number.isFinite(projectId) || !Number.isFinite(id)) return bad(res, "invalid id");
    const [wo] = await db.select().from(workOrdersTable)
      .where(and(eq(workOrdersTable.id, id), eq(workOrdersTable.projectId, projectId))).limit(1);
    if (!wo) return res.status(404).json({ error: "not_found" });
    const [tasks, labor, parts] = await Promise.all([
      db.select().from(woTasksTable).where(eq(woTasksTable.woId, id)).orderBy(woTasksTable.seq),
      db.select().from(woLaborTable).where(eq(woLaborTable.woId, id)).orderBy(desc(woLaborTable.laborDate)),
      db.select({
        id: woPartsTable.id, woId: woPartsTable.woId, partId: woPartsTable.partId,
        qtyRequested: woPartsTable.qtyRequested, qtyIssued: woPartsTable.qtyIssued,
        issuedBy: woPartsTable.issuedBy, issuedAt: woPartsTable.issuedAt, notes: woPartsTable.notes,
        partNumber: partsCatalogTable.partNumber, description: partsCatalogTable.description,
      }).from(woPartsTable)
        .leftJoin(partsCatalogTable, eq(woPartsTable.partId, partsCatalogTable.id))
        .where(eq(woPartsTable.woId, id)),
    ]);
    res.json({ ...wo, tasks, labor, parts });
  } catch (err: any) {
    console.error("[WorkOrders GET-one]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.patch("/projects/:projectId/work-orders/:id", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const id = Number(req.params.id);
    if (!Number.isFinite(projectId) || !Number.isFinite(id)) return bad(res, "invalid id");
    const b = req.body ?? {};
    if (b.status && !VALID_STATUS.includes(b.status)) return bad(res, "invalid status");
    if (b.workType && !VALID_WORK_TYPE.includes(b.workType)) return bad(res, "invalid workType");
    if (b.priority && !VALID_PRIORITY.includes(b.priority)) return bad(res, "invalid priority");

    // Snapshot prior state so we can detect safety-significant flag flips
    // (safetyClass, lockoutRequired, criticality) and log them as a
    // configuration change separately from cosmetic edits.
    const [before] = await db.select().from(workOrdersTable)
      .where(and(eq(workOrdersTable.id, id), eq(workOrdersTable.projectId, projectId))).limit(1);
    if (!before) return res.status(404).json({ error: "not_found" });

    const patch: Record<string, any> = { updatedAt: new Date() };
    for (const k of ["title","description","assetTag","workType","status","priority","safetyClass",
      "requestedBy","assignedTo","plannedStart","plannedFinish","notes"]) {
      if (k in b) patch[k] = b[k];
    }
    if ("criticality" in b) {
      const r = parseStrictNumber(b.criticality, { min: 1, max: 4 });
      if ("error" in r) return bad(res, `criticality ${r.error}`);
      patch.criticality = r.value;
    }
    if ("lockoutRequired" in b) {
      const r = parseStrictBool(b.lockoutRequired);
      if ("error" in r) return bad(res, `lockoutRequired ${r.error}`);
      patch.lockoutRequired = r.value;
    }
    if ("twoPersonRule" in b) {
      const r = parseStrictBool(b.twoPersonRule);
      if ("error" in r) return bad(res, `twoPersonRule ${r.error}`);
      patch.twoPersonRule = r.value;
    }
    if ("estimatedHours" in b) {
      const r = parseStrictNumber(b.estimatedHours, { min: 0, allowNull: true });
      if ("error" in r) return bad(res, `estimatedHours ${r.error}`);
      patch.estimatedHours = r.value;
    }
    // Status side-effects: stamp actualStart on first move to in-progress;
    // stamp actualFinish on first move to completed (mirrors POST /complete).
    if (b.status === "in-progress") patch.actualStart = patch.actualStart ?? new Date();
    if (b.status === "completed") patch.actualFinish = patch.actualFinish ?? new Date();

    const [row] = await db.update(workOrdersTable).set(patch)
      .where(and(eq(workOrdersTable.id, id), eq(workOrdersTable.projectId, projectId)))
      .returning();
    if (!row) return res.status(404).json({ error: "not_found" });

    // Compliance trail — if this PATCH transitioned the WO to completed,
    // emit the same closeout-evidence event as POST /complete. Otherwise
    // a client could bypass the WO_COMPLETE citation by closing via PATCH.
    // Configuration-significant change detection on the WO itself.
    // safetyClass / lockoutRequired / criticality drive procedural controls
    // (LOTO requirement, two-person rule, QA review path) — flipping them
    // mid-flight is a 50.59-class change that needs an auditable record.
    const cfgChanges: Record<string, { from: unknown; to: unknown }> = {};
    if ("safetyClass" in patch && patch.safetyClass !== before.safetyClass) {
      cfgChanges.safetyClass = { from: before.safetyClass, to: patch.safetyClass };
    }
    if ("lockoutRequired" in patch && patch.lockoutRequired !== before.lockoutRequired) {
      cfgChanges.lockoutRequired = { from: before.lockoutRequired, to: patch.lockoutRequired };
    }
    if ("criticality" in patch && patch.criticality !== before.criticality) {
      cfgChanges.criticality = { from: before.criticality, to: patch.criticality };
    }
    if (Object.keys(cfgChanges).length > 0) {
      await logComplianceEvent({
        type: "compliance:config.change",
        projectId,
        entityKind: "work_order",
        entityId: row.id,
        summary: `WO ${row.woNumber} reclassified: ${Object.entries(cfgChanges).map(([k,v]) => `${k} ${JSON.stringify(v.from)}→${JSON.stringify(v.to)}`).join(", ")}`,
        bundles: ["CONFIG_CHANGE"],
        detail: { woNumber: row.woNumber, changes: cfgChanges },
        req,
      });
    }

    if (b.status === "completed") {
      const [taskAgg] = await db.select({
        total: sql<number>`count(*)::int`,
        done: sql<number>`count(*) filter (where ${woTasksTable.completed})::int`,
      }).from(woTasksTable).where(eq(woTasksTable.woId, id));
      await logComplianceEvent({
        type: "compliance:wo.complete",
        projectId,
        entityKind: "work_order",
        entityId: row.id,
        summary: `Work order ${row.woNumber} closed out via PATCH (${taskAgg?.done ?? 0}/${taskAgg?.total ?? 0} tasks complete)`,
        bundles: ["WO_COMPLETE"],
        detail: {
          woNumber: row.woNumber,
          closedVia: "patch",
          actualHours: row.actualHours ?? null,
          tasksComplete: taskAgg?.done ?? 0,
          tasksTotal: taskAgg?.total ?? 0,
          actualFinish: row.actualFinish,
          workType: row.workType,
        },
        req,
      });
    }

    res.json({ ok: true, row });
  } catch (err: any) {
    console.error("[WorkOrders PATCH]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/projects/:projectId/work-orders/:id/complete", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const id = Number(req.params.id);
    if (!Number.isFinite(projectId) || !Number.isFinite(id)) return bad(res, "invalid id");
    // Sum labor hours into actualHours for honest reporting.
    const [{ total }] = await db.select({
      total: sql<number>`coalesce(sum(${woLaborTable.hours}), 0)`,
    }).from(woLaborTable).where(eq(woLaborTable.woId, id));
    const [row] = await db.update(workOrdersTable).set({
      status: "completed",
      actualFinish: new Date(),
      actualHours: Number(total) || 0,
      updatedAt: new Date(),
    }).where(and(eq(workOrdersTable.id, id), eq(workOrdersTable.projectId, projectId)))
      .returning();
    if (!row) return res.status(404).json({ error: "not_found" });

    // QA record creation event — closing a WO finalizes the evidence package
    // (tasks completed, labor charged, parts consumed) under NQA-1 R17 /
    // 10 CFR 50 App B Crit XVII / ISO 9001 §7.5 / INPO AP-913.
    const [taskAgg] = await db.select({
      total: sql<number>`count(*)::int`,
      done: sql<number>`count(*) filter (where ${woTasksTable.completed})::int`,
    }).from(woTasksTable).where(eq(woTasksTable.woId, id));
    await logComplianceEvent({
      type: "compliance:wo.complete",
      projectId,
      entityKind: "work_order",
      entityId: row.id,
      summary: `Work order ${row.woNumber} closed out (${Number(total).toFixed(2)} hrs labor, ${taskAgg?.done ?? 0}/${taskAgg?.total ?? 0} tasks complete)`,
      bundles: ["WO_COMPLETE"],
      detail: {
        woNumber: row.woNumber,
        actualHours: Number(total) || 0,
        tasksComplete: taskAgg?.done ?? 0,
        tasksTotal: taskAgg?.total ?? 0,
        actualFinish: row.actualFinish,
        workType: row.workType,
      },
      req,
    });

    res.json({ ok: true, row });
  } catch (err: any) {
    console.error("[WorkOrders COMPLETE]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.delete("/projects/:projectId/work-orders/:id", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const id = Number(req.params.id);
    if (!Number.isFinite(projectId) || !Number.isFinite(id)) return bad(res, "invalid id");
    const [existing] = await db.select({ id: workOrdersTable.id, projectId: workOrdersTable.projectId })
      .from(workOrdersTable).where(eq(workOrdersTable.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: "not_found" });
    if (existing.projectId !== projectId) return res.status(403).json({ error: "forbidden" });
    await db.delete(workOrdersTable).where(eq(workOrdersTable.id, id));
    res.json({ ok: true });
  } catch (err: any) {
    console.error("[WorkOrders DELETE]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

// ── Tasks ───────────────────────────────────────────────────────────────────
router.post("/work-orders/:woId/tasks", async (req, res) => {
  try {
    const woId = Number(req.params.woId);
    if (!Number.isFinite(woId)) return bad(res, "invalid woId");
    const b = req.body ?? {};
    if (!b.instruction || typeof b.instruction !== "string") return bad(res, "instruction required");
    const [row] = await db.insert(woTasksTable).values({
      woId, seq: b.seq != null ? Number(b.seq) : 1,
      instruction: b.instruction, notes: b.notes ?? "",
    }).returning();
    res.json({ ok: true, row });
  } catch (err: any) {
    console.error("[WO Tasks POST]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.patch("/wo-tasks/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return bad(res, "invalid id");
    const b = req.body ?? {};
    const patch: Record<string, any> = {};
    if ("completed" in b) {
      patch.completed = !!b.completed;
      patch.completedAt = b.completed ? new Date() : null;
      patch.completedBy = b.completed ? (b.completedBy ?? null) : null;
    }
    if ("instruction" in b) patch.instruction = String(b.instruction);
    if ("notes" in b) patch.notes = String(b.notes);
    if ("seq" in b) patch.seq = Number(b.seq);
    const [row] = await db.update(woTasksTable).set(patch).where(eq(woTasksTable.id, id)).returning();
    if (!row) return res.status(404).json({ error: "not_found" });
    res.json({ ok: true, row });
  } catch (err: any) {
    console.error("[WO Tasks PATCH]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

// ── Labor ───────────────────────────────────────────────────────────────────
router.post("/work-orders/:woId/labor", async (req, res) => {
  try {
    const woId = Number(req.params.woId);
    if (!Number.isFinite(woId)) return bad(res, "invalid woId");
    const b = req.body ?? {};
    if (b.hours == null || !Number.isFinite(Number(b.hours)) || Number(b.hours) < 0) return bad(res, "hours must be a non-negative number");
    if (!b.laborDate) return bad(res, "laborDate required");
    const [row] = await db.insert(woLaborTable).values({
      woId, craft: b.craft ?? "", technician: b.technician ?? "",
      hours: Number(b.hours), laborDate: b.laborDate, notes: b.notes ?? "",
    }).returning();
    res.json({ ok: true, row });
  } catch (err: any) {
    console.error("[WO Labor POST]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

// ── Parts on a WO — request and atomic issue ────────────────────────────────
router.post("/work-orders/:woId/parts", async (req, res) => {
  try {
    const woId = Number(req.params.woId);
    if (!Number.isFinite(woId)) return bad(res, "invalid woId");
    const b = req.body ?? {};
    const partId = Number(b.partId);
    const qty = Number(b.qtyRequested);
    if (!Number.isFinite(partId)) return bad(res, "partId required");
    if (!Number.isFinite(qty) || qty <= 0) return bad(res, "qtyRequested must be > 0");
    const [row] = await db.insert(woPartsTable).values({
      woId, partId, qtyRequested: qty, qtyIssued: 0, notes: b.notes ?? "",
    }).returning();
    res.json({ ok: true, row });
  } catch (err: any) {
    console.error("[WO Parts POST]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

/**
 * Issue parts against a WO line. ATOMIC: in a single transaction we
 *   1) conditionally UPDATE inventory (only if onHand >= qty),
 *   2) if 0 rows, abort with 409 (insufficient stock — honest, no silent zero),
 *   3) insert the parts_transactions audit row,
 *   4) bump wo_parts.qtyIssued / issuedBy / issuedAt.
 * The conditional UPDATE prevents two concurrent issues from oversubscribing.
 */
router.post("/wo-parts/:id/issue", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return bad(res, "invalid id");
    const b = req.body ?? {};
    const qty = Number(b.quantity);
    const inventoryId = Number(b.inventoryId);
    if (!Number.isFinite(qty) || qty <= 0) return bad(res, "quantity must be > 0");
    if (!Number.isFinite(inventoryId)) return bad(res, "inventoryId required");
    const issuedBy = String(b.issuedBy ?? "");
    if (!issuedBy) return bad(res, "issuedBy required");

    const result = await db.transaction(async (tx) => {
      const [woPart] = await tx.select().from(woPartsTable).where(eq(woPartsTable.id, id)).limit(1);
      if (!woPart) return { kind: "not_found" as const };
      const [inv] = await tx.select().from(partsInventoryTable).where(eq(partsInventoryTable.id, inventoryId)).limit(1);
      if (!inv) return { kind: "no_inventory" as const };
      if (inv.partId !== woPart.partId) return { kind: "wrong_part" as const };

      // Conditional UPDATE: only succeeds if on_hand >= qty. If RETURNING is
      // empty, another transaction beat us to it — surface 409.
      const dec = await tx.update(partsInventoryTable)
        .set({ onHand: sql`${partsInventoryTable.onHand} - ${qty}`, updatedAt: new Date() })
        .where(and(eq(partsInventoryTable.id, inventoryId), sql`${partsInventoryTable.onHand} >= ${qty}`))
        .returning({ onHand: partsInventoryTable.onHand });
      if (dec.length === 0) return { kind: "insufficient" as const, onHand: inv.onHand };

      await tx.insert(partsTransactionsTable).values({
        partId: woPart.partId, inventoryId, woId: woPart.woId,
        txType: "issue", quantity: -qty, performedBy: issuedBy,
        notes: b.notes ?? `Issued to WO #${woPart.woId}`,
      });

      const [updated] = await tx.update(woPartsTable).set({
        qtyIssued: sql`${woPartsTable.qtyIssued} + ${qty}`,
        issuedBy, issuedAt: new Date(),
      }).where(eq(woPartsTable.id, id)).returning();

      return { kind: "ok" as const, row: updated, onHandAfter: dec[0].onHand };
    });

    if (result.kind === "not_found") return res.status(404).json({ error: "wo_part_not_found" });
    if (result.kind === "no_inventory") return res.status(404).json({ error: "inventory_not_found" });
    if (result.kind === "wrong_part") return res.status(400).json({ error: "inventory_part_mismatch" });
    if (result.kind === "insufficient") return res.status(409).json({ error: "insufficient_stock", onHand: result.onHand });

    // Compliance trail for WO-driven part issuance — mirrors the standalone
    // /parts/:partId/transactions issue path. Safety-related/QL/hazmat parts
    // pull procurement (10 CFR 50 App B Crit VII / NQA-1 R7 / 10 CFR 21) and
    // HazCom/DOT (29 CFR 1910.1200 / 49 CFR 172). Commercial-grade issuance
    // tied to a WO is captured under INVENTORY_LEDGER (NQA-1 R17) so the
    // ledger remains complete for material-control reconciliation.
    try {
      const [meta] = await db.select({
        projectId: partsCatalogTable.projectId,
        partNumber: partsCatalogTable.partNumber,
        safetyRelated: partsCatalogTable.safetyRelated,
        qaLevel: partsCatalogTable.qaLevel,
        hazmat: partsCatalogTable.hazmat,
      }).from(partsCatalogTable)
        .innerJoin(woPartsTable, eq(woPartsTable.partId, partsCatalogTable.id))
        .where(eq(woPartsTable.id, id)).limit(1);
      if (meta) {
        const isControlled = meta.safetyRelated || (meta.qaLevel && meta.qaLevel !== "commercial");
        const isHazmat = meta.hazmat === true;
        const bundles: ("PART_SAFETY_RELATED" | "PART_HAZMAT" | "INVENTORY_LEDGER")[] = [];
        if (isControlled) bundles.push("PART_SAFETY_RELATED");
        if (isHazmat) bundles.push("PART_HAZMAT");
        if (bundles.length === 0) bundles.push("INVENTORY_LEDGER");
        await logComplianceEvent({
          type: "compliance:part.issue",
          projectId: meta.projectId,
          entityKind: "wo_part",
          entityId: id,
          summary: `Issued ${qty} of ${meta.partNumber} to WO #${result.row.woId}${isControlled ? ` (safety-related${meta.qaLevel !== "commercial" ? `/${meta.qaLevel}` : ""})` : ""}${isHazmat ? " [HAZMAT]" : ""}`,
          bundles,
          performedBy: issuedBy,
          detail: {
            partNumber: meta.partNumber,
            quantity: qty,
            woId: result.row.woId,
            inventoryId,
            onHandAfter: result.onHandAfter,
            safetyRelated: meta.safetyRelated,
            qaLevel: meta.qaLevel,
            hazmat: meta.hazmat,
          },
          req,
        });
      }
    } catch (logErr: any) {
      console.error("[WO Parts ISSUE compliance-log]", logErr?.message);
    }

    res.json({ ok: true, row: result.row, onHandAfter: result.onHandAfter });
  } catch (err: any) {
    console.error("[WO Parts ISSUE]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

export default router;
