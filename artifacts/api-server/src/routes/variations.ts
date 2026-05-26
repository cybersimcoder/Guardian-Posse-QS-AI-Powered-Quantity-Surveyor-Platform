import { Router } from "express";
import { db } from "@workspace/db";
import {
  variationsTable,
  variationLaborTable,
  variationMaterialsTable,
  variationOtherTable,
  laborRateCardTable,
  changeLogTable,
  projectsTable,
} from "@workspace/db/schema";
import { eq, and, desc, asc, sql } from "drizzle-orm";
import { reconcileCdGate } from "./evm";

const router = Router();

// ─────────────────────────────────────────────────────────────────────────────
//  Variation Agreement Request (VAR) ingestor — Phase A
//
//  Endpoints (all under /projects/:projectId/...):
//    GET    /variations                       — list (totals on parent)
//    POST   /variations                       — create draft VAR
//    GET    /variations/:id                   — detail incl. line items
//    PATCH  /variations/:id                   — header edit (status, dates, etc.)
//    DELETE /variations/:id                   — cascades to line items
//    POST   /variations/:id/approve           — push to qs_change_log + CD-gate
//    POST   /variations/:id/labor             — append labor line
//    PATCH  /variations/:id/labor/:lineId
//    DELETE /variations/:id/labor/:lineId
//    POST   /variations/:id/materials         — append material line
//    PATCH  /variations/:id/materials/:lineId
//    DELETE /variations/:id/materials/:lineId
//    POST   /variations/:id/other             — append equipment/sub/OH/profit
//    PATCH  /variations/:id/other/:lineId
//    DELETE /variations/:id/other/:lineId
//
//    GET    /rate-card                        — list rate-card rows
//    POST   /rate-card                        — append rate-card row
//    PATCH  /rate-card/:id
//    DELETE /rate-card/:id
//
//  Every line-item mutation triggers recomputeVariationTotals() in the same
//  transaction so the parent's snapshot totals are never stale.
// ─────────────────────────────────────────────────────────────────────────────

// ── line-total helpers (pure) ──────────────────────────────────────────────
function laborLineTotal(hours: number, baseRate: number, burdenPct: number, otFactor: number): number {
  return hours * baseRate * (1 + burdenPct / 100) * otFactor;
}
function markupLineTotal(qty: number, unitCost: number, markupPct: number): number {
  return qty * unitCost * (1 + markupPct / 100);
}

// ── totals recompute (transactional) ───────────────────────────────────────
// Architect-flagged: cost-control records — line-item mutation + totals
// recompute MUST share one transaction. Callers pass the tx handle from
// db.transaction(...) so a single rollback wipes both the line change and
// the stale parent total under concurrent edits or partial failure.
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
async function recomputeVariationTotals(tx: Tx, variationId: number): Promise<void> {
  const [labor]     = await tx.select({ s: sql<number>`COALESCE(SUM(${variationLaborTable.lineTotal}), 0)` })
    .from(variationLaborTable).where(eq(variationLaborTable.variationId, variationId));
  const [materials] = await tx.select({ s: sql<number>`COALESCE(SUM(${variationMaterialsTable.lineTotal}), 0)` })
    .from(variationMaterialsTable).where(eq(variationMaterialsTable.variationId, variationId));
  const [other]     = await tx.select({ s: sql<number>`COALESCE(SUM(${variationOtherTable.lineTotal}), 0)` })
    .from(variationOtherTable).where(eq(variationOtherTable.variationId, variationId));

  const totalLabor     = Number(labor?.s     ?? 0);
  const totalMaterials = Number(materials?.s ?? 0);
  const totalOther     = Number(other?.s     ?? 0);
  const totalCost      = totalLabor + totalMaterials + totalOther;

  await tx.update(variationsTable).set({
    totalLabor, totalMaterials, totalOther, totalCost,
    updatedAt: new Date(),
  }).where(eq(variationsTable.id, variationId));
}

// Guard: caller passes :projectId in the URL; verify the variation actually
// belongs to that project before mutating. Prevents cross-project tampering
// via crafted URLs (the requireAuth middleware doesn't enforce project ACL).
async function loadVariationOr404(variationId: number, projectId: number) {
  const [v] = await db.select().from(variationsTable)
    .where(eq(variationsTable.id, variationId)).limit(1);
  if (!v) return null;
  if (v.projectId !== projectId) return "forbidden" as const;
  return v;
}

// ─────────────────────────────────────────────────────────────────────────────
//  VAR parent — list / detail / create / patch / delete
// ─────────────────────────────────────────────────────────────────────────────
router.get("/projects/:projectId/variations", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const rows = await db.select().from(variationsTable)
      .where(eq(variationsTable.projectId, projectId))
      .orderBy(desc(variationsTable.createdAt));
    res.json(rows);
  } catch (err: any) {
    console.error("[Variations GET list]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.get("/projects/:projectId/variations/:id", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const id = Number(req.params.id);
    const v = await loadVariationOr404(id, projectId);
    if (!v) return res.status(404).json({ error: "not_found" });
    if (v === "forbidden") return res.status(403).json({ error: "forbidden" });

    const [labor, materials, other] = await Promise.all([
      db.select().from(variationLaborTable)
        .where(eq(variationLaborTable.variationId, id))
        .orderBy(asc(variationLaborTable.id)),
      db.select().from(variationMaterialsTable)
        .where(eq(variationMaterialsTable.variationId, id))
        .orderBy(asc(variationMaterialsTable.id)),
      db.select().from(variationOtherTable)
        .where(eq(variationOtherTable.variationId, id))
        .orderBy(asc(variationOtherTable.id)),
    ]);

    res.json({ variation: v, labor, materials, other });
  } catch (err: any) {
    console.error("[Variations GET detail]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/projects/:projectId/variations", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const {
      varRef, title, description, contractorRef, submittedBy,
      basisOfClaim, status, scheduleImpactDays, dateSubmitted, notes,
    } = req.body ?? {};
    if (!varRef || !title) {
      return res.status(400).json({ error: "varRef and title required" });
    }
    const [row] = await db.insert(variationsTable).values({
      projectId,
      varRef:             String(varRef).trim(),
      title:              String(title).trim(),
      description:        description ?? "",
      contractorRef:      contractorRef ?? "",
      submittedBy:        submittedBy ?? "",
      basisOfClaim:       basisOfClaim ?? "",
      status:             status ?? "draft",
      scheduleImpactDays: scheduleImpactDays != null ? Number(scheduleImpactDays) : 0,
      dateSubmitted:      dateSubmitted || null,
      notes:              notes ?? "",
    }).returning();
    res.json({ ok: true, row });
  } catch (err: any) {
    if (err?.code === "23505") {
      return res.status(409).json({ error: "duplicate_var_ref" });
    }
    console.error("[Variations POST]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.patch("/projects/:projectId/variations/:id", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const id = Number(req.params.id);
    const v = await loadVariationOr404(id, projectId);
    if (!v) return res.status(404).json({ error: "not_found" });
    if (v === "forbidden") return res.status(403).json({ error: "forbidden" });

    const allowed: (keyof typeof variationsTable.$inferInsert)[] = [
      "varRef", "title", "description", "contractorRef", "submittedBy",
      "basisOfClaim", "status", "scheduleImpactDays", "dateSubmitted",
      "dateDecided", "decidedBy", "notes",
    ];
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    for (const k of allowed) {
      if (k in req.body) patch[k] = (req.body as any)[k];
    }
    if ("scheduleImpactDays" in patch && patch.scheduleImpactDays != null) {
      patch.scheduleImpactDays = Number(patch.scheduleImpactDays);
    }
    const [row] = await db.update(variationsTable).set(patch)
      .where(eq(variationsTable.id, id)).returning();
    res.json({ ok: true, row });
  } catch (err: any) {
    if (err?.code === "23505") return res.status(409).json({ error: "duplicate_var_ref" });
    console.error("[Variations PATCH]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.delete("/projects/:projectId/variations/:id", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const id = Number(req.params.id);
    const v = await loadVariationOr404(id, projectId);
    if (!v) return res.status(404).json({ error: "not_found" });
    if (v === "forbidden") return res.status(403).json({ error: "forbidden" });
    await db.delete(variationsTable).where(eq(variationsTable.id, id));
    res.json({ ok: true });
  } catch (err: any) {
    console.error("[Variations DELETE]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
//  Approval — pushes the priced VAR into qs_change_log and re-runs the
//  DOE 413.3B CD-gate reconciliation. Idempotent on repeat calls: if a
//  linked_change_log_id already exists we update that row instead of
//  inserting a duplicate.
// ─────────────────────────────────────────────────────────────────────────────
router.post("/projects/:projectId/variations/:id/approve", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const id = Number(req.params.id);
    const v = await loadVariationOr404(id, projectId);
    if (!v) return res.status(404).json({ error: "not_found" });
    if (v === "forbidden") return res.status(403).json({ error: "forbidden" });

    const decidedBy   = (req.body?.decidedBy ?? v.submittedBy ?? "system") as string;
    const dateDecided = (req.body?.dateDecided ?? new Date().toISOString().slice(0, 10)) as string;
    const changeRef   = `PCO-${v.varRef}`;

    // Architect-flagged: transactional + idempotent. We key the upsert on
    // (project_id, change_ref) — guarded by qs_change_log_project_change_ref_uniq
    // — so concurrent /approve calls converge to one row, and re-approvals
    // (or partial-failure retries) update in place rather than minting
    // duplicate PCOs that would double-count in EVM reconciliation.
    const { linkedId, freshTotalCost } = await db.transaction(async (tx) => {
      await recomputeVariationTotals(tx, id);
      const [fresh] = await tx.select().from(variationsTable).where(eq(variationsTable.id, id)).limit(1);

      const [cl] = await tx.insert(changeLogTable).values({
        projectId,
        changeRef,
        title:                fresh.title,
        description:          fresh.description || `Auto-generated from ${fresh.varRef}.`,
        requestedBy:          fresh.submittedBy || decidedBy,
        status:               "approved",
        costImpact:           fresh.totalCost,
        scheduleImpactDays:   fresh.scheduleImpactDays,
        dateSubmitted:        fresh.dateSubmitted ?? dateDecided,
        dateDecided,
        notes:                `Linked from VAR ${fresh.varRef}. ${fresh.notes ?? ""}`.trim(),
        designBasisImpact:    "unknown",
        licensingImpact:      "unknown",
        safetyClassification: "unknown",
        screeningStatus:      "not-required",
      })
        .onConflictDoUpdate({
          target: [changeLogTable.projectId, changeLogTable.changeRef],
          set: {
            title:              fresh.title,
            description:        fresh.description || `Auto-generated from ${fresh.varRef}.`,
            requestedBy:        fresh.submittedBy || decidedBy,
            status:             "approved",
            costImpact:         fresh.totalCost,
            scheduleImpactDays: fresh.scheduleImpactDays,
            dateDecided,
          },
        })
        .returning();

      await tx.update(variationsTable).set({
        status:            "approved",
        decidedBy,
        dateDecided,
        linkedChangeLogId: cl.id,
        updatedAt:         new Date(),
      }).where(eq(variationsTable.id, id));

      return { linkedId: cl.id, freshTotalCost: fresh.totalCost };
    });

    // CD-gate reconciliation reads the now-committed change-log delta. Kept
    // outside the tx because it issues its own writes (rebaseline marker)
    // that should survive even if a separate concurrent /approve aborts.
    const cdStatus = await reconcileCdGate(projectId, decidedBy);

    const [refreshed] = await db.select().from(variationsTable).where(eq(variationsTable.id, id));
    res.json({ ok: true, variation: refreshed, linkedChangeLogId: linkedId, cdStatus, totalCost: freshTotalCost });
  } catch (err: any) {
    console.error("[Variations approve]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
//  Labor lines
// ─────────────────────────────────────────────────────────────────────────────
function readLaborPayload(body: any) {
  const craft      = String(body?.craft ?? "").trim();
  const rateType   = String(body?.rateType ?? "merit");
  const rateCardId = body?.rateCardId != null ? Number(body.rateCardId) : null;
  const hours      = Number(body?.hours      ?? 0);
  const baseRate   = Number(body?.baseRate   ?? 0);
  const burdenPct  = Number(body?.burdenPct  ?? 0);
  const otFactor   = Number(body?.otFactor   ?? 1);
  const notes      = String(body?.notes      ?? "");
  if (!craft) throw new Error("craft required");
  if (!["merit", "davis_bacon"].includes(rateType)) throw new Error("rateType must be merit|davis_bacon");
  return {
    craft, rateType, rateCardId, hours, baseRate, burdenPct, otFactor, notes,
    lineTotal: laborLineTotal(hours, baseRate, burdenPct, otFactor),
  };
}

router.post("/projects/:projectId/variations/:id/labor", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const variationId = Number(req.params.id);
    const v = await loadVariationOr404(variationId, projectId);
    if (!v) return res.status(404).json({ error: "not_found" });
    if (v === "forbidden") return res.status(403).json({ error: "forbidden" });

    const payload = readLaborPayload(req.body);
    const row = await db.transaction(async (tx) => {
      const [r] = await tx.insert(variationLaborTable).values({ variationId, ...payload }).returning();
      await recomputeVariationTotals(tx, variationId);
      return r;
    });
    res.json({ ok: true, row });
  } catch (err: any) {
    console.error("[Variations labor POST]", err?.message);
    res.status(400).json({ error: err?.message || "bad_request" });
  }
});

router.patch("/projects/:projectId/variations/:id/labor/:lineId", async (req, res) => {
  try {
    const projectId   = Number(req.params.projectId);
    const variationId = Number(req.params.id);
    const lineId      = Number(req.params.lineId);
    const v = await loadVariationOr404(variationId, projectId);
    if (!v) return res.status(404).json({ error: "not_found" });
    if (v === "forbidden") return res.status(403).json({ error: "forbidden" });

    const [existing] = await db.select().from(variationLaborTable)
      .where(and(eq(variationLaborTable.id, lineId), eq(variationLaborTable.variationId, variationId)))
      .limit(1);
    if (!existing) return res.status(404).json({ error: "line_not_found" });

    const merged = { ...existing, ...req.body };
    const payload = readLaborPayload(merged);
    const row = await db.transaction(async (tx) => {
      const [r] = await tx.update(variationLaborTable).set(payload)
        .where(eq(variationLaborTable.id, lineId)).returning();
      await recomputeVariationTotals(tx, variationId);
      return r;
    });
    res.json({ ok: true, row });
  } catch (err: any) {
    console.error("[Variations labor PATCH]", err?.message);
    res.status(400).json({ error: err?.message || "bad_request" });
  }
});

router.delete("/projects/:projectId/variations/:id/labor/:lineId", async (req, res) => {
  try {
    const projectId   = Number(req.params.projectId);
    const variationId = Number(req.params.id);
    const lineId      = Number(req.params.lineId);
    const v = await loadVariationOr404(variationId, projectId);
    if (!v) return res.status(404).json({ error: "not_found" });
    if (v === "forbidden") return res.status(403).json({ error: "forbidden" });
    await db.transaction(async (tx) => {
      await tx.delete(variationLaborTable)
        .where(and(eq(variationLaborTable.id, lineId), eq(variationLaborTable.variationId, variationId)));
      await recomputeVariationTotals(tx, variationId);
    });
    res.json({ ok: true });
  } catch (err: any) {
    console.error("[Variations labor DELETE]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
//  Materials lines
// ─────────────────────────────────────────────────────────────────────────────
function readMaterialsPayload(body: any) {
  const description = String(body?.description ?? "").trim();
  const qty         = Number(body?.qty       ?? 0);
  const unit        = String(body?.unit      ?? "ea");
  const unitCost    = Number(body?.unitCost  ?? 0);
  const markupPct   = Number(body?.markupPct ?? 0);
  const notes       = String(body?.notes     ?? "");
  if (!description) throw new Error("description required");
  return {
    description, qty, unit, unitCost, markupPct, notes,
    lineTotal: markupLineTotal(qty, unitCost, markupPct),
  };
}

router.post("/projects/:projectId/variations/:id/materials", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const variationId = Number(req.params.id);
    const v = await loadVariationOr404(variationId, projectId);
    if (!v) return res.status(404).json({ error: "not_found" });
    if (v === "forbidden") return res.status(403).json({ error: "forbidden" });
    const payload = readMaterialsPayload(req.body);
    const row = await db.transaction(async (tx) => {
      const [r] = await tx.insert(variationMaterialsTable).values({ variationId, ...payload }).returning();
      await recomputeVariationTotals(tx, variationId);
      return r;
    });
    res.json({ ok: true, row });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || "bad_request" });
  }
});

router.patch("/projects/:projectId/variations/:id/materials/:lineId", async (req, res) => {
  try {
    const projectId   = Number(req.params.projectId);
    const variationId = Number(req.params.id);
    const lineId      = Number(req.params.lineId);
    const v = await loadVariationOr404(variationId, projectId);
    if (!v) return res.status(404).json({ error: "not_found" });
    if (v === "forbidden") return res.status(403).json({ error: "forbidden" });
    const [existing] = await db.select().from(variationMaterialsTable)
      .where(and(eq(variationMaterialsTable.id, lineId), eq(variationMaterialsTable.variationId, variationId)))
      .limit(1);
    if (!existing) return res.status(404).json({ error: "line_not_found" });
    const payload = readMaterialsPayload({ ...existing, ...req.body });
    const row = await db.transaction(async (tx) => {
      const [r] = await tx.update(variationMaterialsTable).set(payload)
        .where(eq(variationMaterialsTable.id, lineId)).returning();
      await recomputeVariationTotals(tx, variationId);
      return r;
    });
    res.json({ ok: true, row });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || "bad_request" });
  }
});

router.delete("/projects/:projectId/variations/:id/materials/:lineId", async (req, res) => {
  try {
    const projectId   = Number(req.params.projectId);
    const variationId = Number(req.params.id);
    const lineId      = Number(req.params.lineId);
    const v = await loadVariationOr404(variationId, projectId);
    if (!v) return res.status(404).json({ error: "not_found" });
    if (v === "forbidden") return res.status(403).json({ error: "forbidden" });
    await db.transaction(async (tx) => {
      await tx.delete(variationMaterialsTable)
        .where(and(eq(variationMaterialsTable.id, lineId), eq(variationMaterialsTable.variationId, variationId)));
      await recomputeVariationTotals(tx, variationId);
    });
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: "internal_error" });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
//  Other lines (equipment / subcontract / overhead / profit / other)
// ─────────────────────────────────────────────────────────────────────────────
const OTHER_KINDS = ["equipment", "subcontract", "overhead", "profit", "other"] as const;
function readOtherPayload(body: any) {
  const kind        = String(body?.kind ?? "other");
  const description = String(body?.description ?? "").trim();
  const qty         = Number(body?.qty       ?? 1);
  const unit        = String(body?.unit      ?? "ls");
  const unitCost    = Number(body?.unitCost  ?? 0);
  const markupPct   = Number(body?.markupPct ?? 0);
  const notes       = String(body?.notes     ?? "");
  if (!OTHER_KINDS.includes(kind as any)) throw new Error("kind must be equipment|subcontract|overhead|profit|other");
  if (!description) throw new Error("description required");
  return {
    kind, description, qty, unit, unitCost, markupPct, notes,
    lineTotal: markupLineTotal(qty, unitCost, markupPct),
  };
}

router.post("/projects/:projectId/variations/:id/other", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const variationId = Number(req.params.id);
    const v = await loadVariationOr404(variationId, projectId);
    if (!v) return res.status(404).json({ error: "not_found" });
    if (v === "forbidden") return res.status(403).json({ error: "forbidden" });
    const payload = readOtherPayload(req.body);
    const row = await db.transaction(async (tx) => {
      const [r] = await tx.insert(variationOtherTable).values({ variationId, ...payload }).returning();
      await recomputeVariationTotals(tx, variationId);
      return r;
    });
    res.json({ ok: true, row });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || "bad_request" });
  }
});

router.patch("/projects/:projectId/variations/:id/other/:lineId", async (req, res) => {
  try {
    const projectId   = Number(req.params.projectId);
    const variationId = Number(req.params.id);
    const lineId      = Number(req.params.lineId);
    const v = await loadVariationOr404(variationId, projectId);
    if (!v) return res.status(404).json({ error: "not_found" });
    if (v === "forbidden") return res.status(403).json({ error: "forbidden" });
    const [existing] = await db.select().from(variationOtherTable)
      .where(and(eq(variationOtherTable.id, lineId), eq(variationOtherTable.variationId, variationId)))
      .limit(1);
    if (!existing) return res.status(404).json({ error: "line_not_found" });
    const payload = readOtherPayload({ ...existing, ...req.body });
    const row = await db.transaction(async (tx) => {
      const [r] = await tx.update(variationOtherTable).set(payload)
        .where(eq(variationOtherTable.id, lineId)).returning();
      await recomputeVariationTotals(tx, variationId);
      return r;
    });
    res.json({ ok: true, row });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || "bad_request" });
  }
});

router.delete("/projects/:projectId/variations/:id/other/:lineId", async (req, res) => {
  try {
    const projectId   = Number(req.params.projectId);
    const variationId = Number(req.params.id);
    const lineId      = Number(req.params.lineId);
    const v = await loadVariationOr404(variationId, projectId);
    if (!v) return res.status(404).json({ error: "not_found" });
    if (v === "forbidden") return res.status(403).json({ error: "forbidden" });
    await db.transaction(async (tx) => {
      await tx.delete(variationOtherTable)
        .where(and(eq(variationOtherTable.id, lineId), eq(variationOtherTable.variationId, variationId)));
      await recomputeVariationTotals(tx, variationId);
    });
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: "internal_error" });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
//  Labor rate card (per-project)
// ─────────────────────────────────────────────────────────────────────────────
router.get("/projects/:projectId/rate-card", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const rows = await db.select().from(laborRateCardTable)
      .where(eq(laborRateCardTable.projectId, projectId))
      .orderBy(asc(laborRateCardTable.craft), asc(laborRateCardTable.rateType));
    res.json(rows);
  } catch (err: any) {
    res.status(500).json({ error: "internal_error" });
  }
});

function readRateCardPayload(body: any) {
  const craft           = String(body?.craft ?? "").trim();
  const rateType        = String(body?.rateType ?? "merit");
  const baseRate        = Number(body?.baseRate ?? 0);
  const burdenPct       = Number(body?.burdenPct ?? 0);
  const fringePct       = Number(body?.fringePct ?? 0);
  const effectiveDate   = String(body?.effectiveDate ?? new Date().toISOString().slice(0, 10));
  const wageDecisionRef = String(body?.wageDecisionRef ?? "");
  const county          = String(body?.county ?? "");
  const notes           = String(body?.notes ?? "");
  if (!craft) throw new Error("craft required");
  if (!["merit", "davis_bacon"].includes(rateType)) throw new Error("rateType must be merit|davis_bacon");
  return { craft, rateType, baseRate, burdenPct, fringePct, effectiveDate, wageDecisionRef, county, notes };
}

router.post("/projects/:projectId/rate-card", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const payload = readRateCardPayload(req.body);
    const [row] = await db.insert(laborRateCardTable).values({ projectId, ...payload }).returning();
    res.json({ ok: true, row });
  } catch (err: any) {
    if (err?.code === "23505") return res.status(409).json({ error: "duplicate_rate_row" });
    res.status(400).json({ error: err?.message || "bad_request" });
  }
});

router.patch("/projects/:projectId/rate-card/:id", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const id = Number(req.params.id);
    const [existing] = await db.select().from(laborRateCardTable)
      .where(and(eq(laborRateCardTable.id, id), eq(laborRateCardTable.projectId, projectId))).limit(1);
    if (!existing) return res.status(404).json({ error: "not_found" });
    const payload = readRateCardPayload({ ...existing, ...req.body });
    const [row] = await db.update(laborRateCardTable).set(payload)
      .where(eq(laborRateCardTable.id, id)).returning();
    res.json({ ok: true, row });
  } catch (err: any) {
    if (err?.code === "23505") return res.status(409).json({ error: "duplicate_rate_row" });
    res.status(400).json({ error: err?.message || "bad_request" });
  }
});

router.delete("/projects/:projectId/rate-card/:id", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const id = Number(req.params.id);
    const [existing] = await db.select().from(laborRateCardTable)
      .where(and(eq(laborRateCardTable.id, id), eq(laborRateCardTable.projectId, projectId))).limit(1);
    if (!existing) return res.status(404).json({ error: "not_found" });
    await db.delete(laborRateCardTable).where(eq(laborRateCardTable.id, id));
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: "internal_error" });
  }
});

export default router;
