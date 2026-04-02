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

router.post("/projects/:projectId/oee-records", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const {
      lineName, recordDate, shift, plannedTimeMin,
      availabilityPct, performancePct, qualityPct, oeePct,
      goodParts, rejectParts, notes,
    } = req.body;
    if (!lineName || !recordDate || plannedTimeMin == null) {
      return res.status(400).json({ error: "lineName, recordDate, plannedTimeMin required" });
    }
    const [row] = await db.insert(oeeRecordTable).values({
      projectId, lineName, recordDate,
      shift: shift ?? "Day",
      plannedTimeMin: Number(plannedTimeMin),
      availabilityPct: Number(availabilityPct) || 0,
      performancePct: Number(performancePct) || 0,
      qualityPct: Number(qualityPct) || 0,
      oeePct: Number(oeePct) || 0,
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
