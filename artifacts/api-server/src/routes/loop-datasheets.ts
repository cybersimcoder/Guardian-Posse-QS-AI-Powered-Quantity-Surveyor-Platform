import { Router } from "express";
import { db } from "@workspace/db";
import { loopDatasheetTable } from "@workspace/db/schema";
import { eq, desc } from "drizzle-orm";

const router = Router();

router.get("/projects/:projectId/loop-datasheets", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const rows = await db.select().from(loopDatasheetTable)
      .where(eq(loopDatasheetTable.projectId, projectId))
      .orderBy(desc(loopDatasheetTable.createdAt));
    res.json(rows);
  } catch (err: any) {
    console.error("[LoopDatasheets GET]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/projects/:projectId/loop-datasheets", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const {
      instrumentTag, instrumentType, manufacturer, model,
      location, processFluid, minRange, maxRange, units,
      failState, signal, notes,
    } = req.body;
    if (!instrumentTag) return res.status(400).json({ error: "instrumentTag required" });
    const [row] = await db.insert(loopDatasheetTable).values({
      projectId, instrumentTag,
      instrumentType: instrumentType ?? "Temperature",
      manufacturer: manufacturer ?? "", model: model ?? "",
      location: location ?? "", processFluid: processFluid ?? "",
      minRange: minRange ?? "", maxRange: maxRange ?? "",
      units: units ?? "", failState: failState ?? "Fail-Safe",
      signal: signal ?? "4–20 mA", notes: notes ?? "",
    }).returning();
    res.json({ ok: true, row });
  } catch (err: any) {
    console.error("[LoopDatasheets POST]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.delete("/projects/:projectId/loop-datasheets/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const projectId = Number(req.params.projectId);
    const [existing] = await db.select({ id: loopDatasheetTable.id, projectId: loopDatasheetTable.projectId })
      .from(loopDatasheetTable).where(eq(loopDatasheetTable.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: "not_found" });
    if (existing.projectId !== projectId) return res.status(403).json({ error: "forbidden" });
    await db.delete(loopDatasheetTable).where(eq(loopDatasheetTable.id, id));
    res.json({ ok: true });
  } catch (err: any) {
    console.error("[LoopDatasheets DELETE]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

export default router;
