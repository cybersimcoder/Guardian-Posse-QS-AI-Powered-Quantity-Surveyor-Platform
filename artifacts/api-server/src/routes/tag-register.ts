import { Router } from "express";
import { db } from "@workspace/db";
import { tagRegisterTable } from "@workspace/db/schema";
import { eq, desc } from "drizzle-orm";

const router = Router();

router.get("/projects/:projectId/tag-register", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const rows = await db.select().from(tagRegisterTable)
      .where(eq(tagRegisterTable.projectId, projectId))
      .orderBy(desc(tagRegisterTable.createdAt));
    res.json(rows);
  } catch (err: any) {
    console.error("[TagRegister GET]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/projects/:projectId/tag-register", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const { tagName, address, dataType, unit, protocol, updateRateMs, description, notes } = req.body;
    if (!tagName) return res.status(400).json({ error: "tagName required" });
    const [row] = await db.insert(tagRegisterTable).values({
      projectId, tagName, address: address ?? "", dataType: dataType ?? "REAL",
      unit: unit ?? "", protocol: protocol ?? "Modbus",
      updateRateMs: Number(updateRateMs) || 1000,
      description: description ?? "", notes: notes ?? "",
    }).returning();
    res.json({ ok: true, row });
  } catch (err: any) {
    console.error("[TagRegister POST]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.delete("/projects/:projectId/tag-register/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const projectId = Number(req.params.projectId);
    const [existing] = await db.select({ id: tagRegisterTable.id, projectId: tagRegisterTable.projectId })
      .from(tagRegisterTable).where(eq(tagRegisterTable.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: "not_found" });
    if (existing.projectId !== projectId) return res.status(403).json({ error: "forbidden" });
    await db.delete(tagRegisterTable).where(eq(tagRegisterTable.id, id));
    res.json({ ok: true });
  } catch (err: any) {
    console.error("[TagRegister DELETE]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

export default router;
