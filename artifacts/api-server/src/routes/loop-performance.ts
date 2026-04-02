import { Router } from "express";
import { db } from "@workspace/db";
import { loopPerformanceTable } from "@workspace/db/schema";
import { eq, desc } from "drizzle-orm";

const router = Router();

router.get("/projects/:projectId/loop-performance", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const rows = await db.select().from(loopPerformanceTable)
      .where(eq(loopPerformanceTable.projectId, projectId))
      .orderBy(desc(loopPerformanceTable.createdAt));
    res.json(rows);
  } catch (err: any) {
    console.error("[LoopPerf GET]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/projects/:projectId/loop-performance", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const {
      loopTag, controllerType, kp, ki, kd,
      overshootPct, settleTimeSec, setpoint, processVar,
      tuningMethod, status, notes, tuneDate,
    } = req.body;
    if (!loopTag) return res.status(400).json({ error: "loopTag required" });
    const [row] = await db.insert(loopPerformanceTable).values({
      projectId, loopTag,
      controllerType: controllerType ?? "PID",
      kp: Number(kp) || 0, ki: Number(ki) || 0, kd: Number(kd) || 0,
      overshootPct: overshootPct != null ? Number(overshootPct) : null,
      settleTimeSec: settleTimeSec != null ? Number(settleTimeSec) : null,
      setpoint: setpoint != null ? Number(setpoint) : null,
      processVar: processVar != null ? Number(processVar) : null,
      tuningMethod: tuningMethod ?? "Manual",
      status: status ?? "active",
      notes: notes ?? "",
      tuneDate: tuneDate ?? "",
    }).returning();
    res.json({ ok: true, row });
  } catch (err: any) {
    console.error("[LoopPerf POST]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.delete("/projects/:projectId/loop-performance/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const projectId = Number(req.params.projectId);
    const [existing] = await db.select({ id: loopPerformanceTable.id, projectId: loopPerformanceTable.projectId })
      .from(loopPerformanceTable).where(eq(loopPerformanceTable.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: "not_found" });
    if (existing.projectId !== projectId) return res.status(403).json({ error: "forbidden" });
    await db.delete(loopPerformanceTable).where(eq(loopPerformanceTable.id, id));
    res.json({ ok: true });
  } catch (err: any) {
    console.error("[LoopPerf DELETE]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

export default router;
