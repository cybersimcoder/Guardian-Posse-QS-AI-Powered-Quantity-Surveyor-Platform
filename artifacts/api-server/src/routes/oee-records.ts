import { Router } from "express";
import { db } from "@workspace/db";
import { oeeRecordTable } from "@workspace/db/schema";
import { eq, desc } from "drizzle-orm";

const router = Router();

router.get("/projects/:projectId/oee-records", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const rows = await db.select().from(oeeRecordTable)
      .where(eq(oeeRecordTable.projectId, projectId))
      .orderBy(desc(oeeRecordTable.recordDate), desc(oeeRecordTable.createdAt));
    res.json(rows);
  } catch (err: any) {
    console.error("[OeeRecords GET]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

// Clamp a numeric percent input to [0, 100]. Coerces null/undefined/NaN → 0,
// negatives → 0, and anything > 100 → 100. Used to bound the three OEE
// components before the canonical OEE = (A × P × Q) / 10000 derivation.
function clampPct(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  if (n < 0) return 0;
  if (n > 100) return 100;
  return n;
}

router.post("/projects/:projectId/oee-records", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const {
      lineName, recordDate, shift, plannedTimeMin,
      availabilityPct, performancePct, qualityPct,
      goodParts, rejectParts, notes,
    } = req.body;
    if (!lineName || !recordDate || plannedTimeMin == null) {
      return res.status(400).json({ error: "lineName, recordDate, plannedTimeMin required" });
    }

    // Sweep 21 BUG #8 fix: derive oeePct server-side rather than trusting the
    // client. The textbook OEE definition is OEE = Availability × Performance ×
    // Quality (all as fractions 0-1), or equivalently (A × P × Q) / 10000 when
    // each is supplied as a percent 0-100. Previously the route accepted an
    // arbitrary `oeePct` body field with `Number(oeePct) || 0`, which would
    // silently store 0 on missing input AND allow the three components to drift
    // inconsistent with the stored composite (e.g. A=80, P=90, Q=95, oeePct=42
    // would all coexist, breaking dashboard rollups). Components are also
    // clamped to [0, 100] to reject out-of-range inputs before the multiply.
    const aPct = clampPct(availabilityPct);
    const pPct = clampPct(performancePct);
    const qPct = clampPct(qualityPct);
    const oeePct = +((aPct * pPct * qPct) / 10000).toFixed(2);

    const [row] = await db.insert(oeeRecordTable).values({
      projectId, lineName, recordDate,
      shift: shift ?? "Day",
      plannedTimeMin: Number(plannedTimeMin),
      availabilityPct: aPct,
      performancePct: pPct,
      qualityPct: qPct,
      oeePct,
      goodParts: goodParts != null ? Number(goodParts) : null,
      rejectParts: rejectParts != null ? Number(rejectParts) : null,
      notes: notes ?? "",
    }).returning();
    res.json({ ok: true, row });
  } catch (err: any) {
    console.error("[OeeRecords POST]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.delete("/projects/:projectId/oee-records/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const projectId = Number(req.params.projectId);
    const [existing] = await db.select({ id: oeeRecordTable.id, projectId: oeeRecordTable.projectId })
      .from(oeeRecordTable).where(eq(oeeRecordTable.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: "not_found" });
    if (existing.projectId !== projectId) return res.status(403).json({ error: "forbidden" });
    await db.delete(oeeRecordTable).where(eq(oeeRecordTable.id, id));
    res.json({ ok: true });
  } catch (err: any) {
    console.error("[OeeRecords DELETE]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

export default router;
