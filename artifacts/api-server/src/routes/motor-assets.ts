import { Router } from "express";
import { db } from "@workspace/db";
import { motorAssetTable } from "@workspace/db/schema";
import { eq, desc } from "drizzle-orm";

const router = Router();

router.get("/projects/:projectId/motor-assets", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const rows = await db.select().from(motorAssetTable)
      .where(eq(motorAssetTable.projectId, projectId))
      .orderBy(desc(motorAssetTable.createdAt));
    res.json(rows);
  } catch (err: any) {
    console.error("[MotorAssets GET]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/projects/:projectId/motor-assets", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const {
      assetTag, description, motorHp, voltage, frame, fla,
      ratedRpm, vfdMake, vfdModel, vfdKva, starterType, location, status, notes,
    } = req.body;
    if (!assetTag) return res.status(400).json({ error: "assetTag required" });
    const [row] = await db.insert(motorAssetTable).values({
      projectId, assetTag,
      description: description ?? "",
      motorHp: motorHp != null ? Number(motorHp) : null,
      voltage: voltage ?? "", frame: frame ?? "",
      fla: fla != null ? Number(fla) : null,
      ratedRpm: ratedRpm != null ? Number(ratedRpm) : null,
      vfdMake: vfdMake ?? "", vfdModel: vfdModel ?? "",
      vfdKva: vfdKva != null ? Number(vfdKva) : null,
      starterType: starterType ?? "VFD",
      location: location ?? "",
      status: status ?? "active",
      notes: notes ?? "",
    }).returning();
    res.json({ ok: true, row });
  } catch (err: any) {
    console.error("[MotorAssets POST]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.delete("/projects/:projectId/motor-assets/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const projectId = Number(req.params.projectId);
    const [existing] = await db.select({ id: motorAssetTable.id, projectId: motorAssetTable.projectId })
      .from(motorAssetTable).where(eq(motorAssetTable.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: "not_found" });
    if (existing.projectId !== projectId) return res.status(403).json({ error: "forbidden" });
    await db.delete(motorAssetTable).where(eq(motorAssetTable.id, id));
    res.json({ ok: true });
  } catch (err: any) {
    console.error("[MotorAssets DELETE]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

export default router;
