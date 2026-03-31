import { Router } from "express";
import { db } from "@workspace/db";
import { calcSessionsTable } from "@workspace/db/schema";
import { eq, desc } from "drizzle-orm";

const router = Router();

// POST /calc-sessions — save a calculator result linked to a project
router.post("/calc-sessions", async (req, res) => {
  try {
    const {
      projectId,
      userEmail,
      tool,
      toolLabel,
      sessionLabel,
      inputs,
      outputs,
    } = req.body ?? {};

    if (!tool) return res.status(400).json({ error: "missing_tool" });

    const hash = `S144-CS-${Date.now().toString(16).toUpperCase()}`;

    const [row] = await db
      .insert(calcSessionsTable)
      .values({
        projectId:     projectId ? Number(projectId) : null,
        userEmail:     userEmail ?? null,
        tool,
        toolLabel:     toolLabel ?? null,
        sessionLabel:  sessionLabel ?? null,
        inputs:        inputs ?? {},
        outputs:       outputs ?? {},
        sovereignHash: hash,
      })
      .returning();

    res.json({ ok: true, id: row.id, sovereignHash: hash });
  } catch (err: any) {
    console.error("[CalcSessions POST]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

// GET /calc-sessions?projectId=xxx — list saved calcs for a project
router.get("/calc-sessions", async (req, res) => {
  try {
    const { projectId } = req.query;

    if (!projectId) return res.status(400).json({ error: "missing_projectId" });

    const rows = await db
      .select()
      .from(calcSessionsTable)
      .where(eq(calcSessionsTable.projectId, Number(projectId)))
      .orderBy(desc(calcSessionsTable.createdAt))
      .limit(50);

    res.json(rows);
  } catch (err: any) {
    console.error("[CalcSessions GET]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

// DELETE /calc-sessions/:id — remove a saved calc
router.delete("/calc-sessions/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: "invalid_id" });

    await db.delete(calcSessionsTable).where(eq(calcSessionsTable.id, id));
    res.json({ ok: true });
  } catch (err: any) {
    console.error("[CalcSessions DELETE]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

export default router;
