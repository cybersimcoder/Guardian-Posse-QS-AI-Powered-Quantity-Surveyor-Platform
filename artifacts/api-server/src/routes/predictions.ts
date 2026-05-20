/**
 * Predictive Signals — REST routes mounted under the protected (auth required) router.
 *
 *   POST   /projects/:id/predictions/run        — run all three agents now
 *   GET    /projects/:id/predictions            — list signals (?status=active|all)
 *   POST   /projects/:id/predictions/:pid/promote — convert a signal into an Intel Note
 *   POST   /projects/:id/predictions/:pid/dismiss — mark a signal dismissed
 *   DELETE /projects/:id/predictions/:pid        — hard-delete a signal
 */

import { Router, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { predictiveSignalsTable, intelNotesTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";
import { runPredictionEngine } from "../lib/predictionEngine.js";

const router = Router();

function parseProjectId(req: Request): number | null {
  const n = Number(req.params.id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

// POST /projects/:id/predictions/run
router.post("/projects/:id/predictions/run", async (req: Request, res: Response) => {
  const projectId = parseProjectId(req);
  if (projectId === null) return res.status(400).json({ error: "invalid_project_id" });
  // verifiedEmail is set by requireAuth upstream (see authMiddleware).
  const userEmail = (req as any).verifiedEmail as string | undefined;

  try {
    const signals = await runPredictionEngine({ projectId, userEmail });
    res.json({ ok: true, count: signals.length, signals });
  } catch (err: any) {
    console.error("[predictions/run]", err);
    res.status(500).json({ error: "run_failed", message: err?.message ?? "Prediction run failed" });
  }
});

// GET /projects/:id/predictions
router.get("/projects/:id/predictions", async (req: Request, res: Response) => {
  const projectId = parseProjectId(req);
  if (projectId === null) return res.status(400).json({ error: "invalid_project_id" });
  const status = (req.query.status as string) || "active";
  try {
    const where = status === "all"
      ? eq(predictiveSignalsTable.projectId, projectId)
      : and(eq(predictiveSignalsTable.projectId, projectId), eq(predictiveSignalsTable.status, status));
    const rows = await db.select().from(predictiveSignalsTable).where(where).orderBy(desc(predictiveSignalsTable.createdAt));
    res.json({ signals: rows });
  } catch (err: any) {
    console.error("[predictions/list]", err);
    res.status(500).json({ error: "list_failed", message: err?.message ?? "List failed" });
  }
});

// POST /projects/:id/predictions/:pid/promote → create an Intel Note
router.post("/projects/:id/predictions/:pid/promote", async (req: Request, res: Response) => {
  const projectId = parseProjectId(req);
  const pid = Number(req.params.pid);
  if (projectId === null || !Number.isInteger(pid)) return res.status(400).json({ error: "invalid_id" });
  const userEmail = ((req as any).verifiedEmail as string | undefined) ?? "system";

  try {
    const rows = await db.select().from(predictiveSignalsTable)
      .where(and(eq(predictiveSignalsTable.id, pid), eq(predictiveSignalsTable.projectId, projectId)))
      .limit(1);
    const signal = rows[0];
    if (!signal) return res.status(404).json({ error: "not_found" });
    if (signal.status === "promoted" && signal.promotedIntelNoteId) {
      return res.json({ ok: true, alreadyPromoted: true, intelNoteId: signal.promotedIntelNoteId });
    }

    // Map kind → intel-note type.
    const noteType = signal.kind === "risk_crystallization" ? "risk"
                    : signal.kind === "schedule_slip"       ? "observation"
                    : "recommendation";

    const noteBody = [
      `**Signal (${signal.agentName} agent — ${signal.severity.toUpperCase()} severity, ${signal.confidence} confidence)**`,
      signal.signal,
      "",
      `**How the agent reached this conclusion**`,
      signal.rationale,
      "",
      `**Predicted impact**`,
      signal.predictedImpact,
      "",
      signal.recommendedAction ? `**Recommended action**\n${signal.recommendedAction}` : "",
      "",
      `_Source: ${signal.dataSource}_`,
    ].filter(Boolean).join("\n");

    const inserted = await db.insert(intelNotesTable).values({
      projectId,
      userEmail,
      noteType,
      industry:        "nuclear-dd",  // matches project default; user can edit later
      title:           signal.title,
      body:            noteBody,
      tags:            ["predictive-signal", signal.kind, `severity-${signal.severity}`],
      rationale:       signal.rationale,
      confidence:      signal.confidence,
      predictedImpact: signal.predictedImpact,
      dataSource:      signal.dataSource,
      pinned:          signal.severity === "high",
    } as any).returning();

    const noteId = inserted[0]?.id;
    if (!noteId) throw new Error("intel note insert returned no id");

    await db.update(predictiveSignalsTable)
      .set({ status: "promoted", promotedIntelNoteId: noteId, updatedAt: new Date() })
      .where(eq(predictiveSignalsTable.id, pid));

    res.json({ ok: true, intelNoteId: noteId });
  } catch (err: any) {
    console.error("[predictions/promote]", err);
    res.status(500).json({ error: "promote_failed", message: err?.message ?? "Promote failed" });
  }
});

// POST /projects/:id/predictions/:pid/dismiss
router.post("/projects/:id/predictions/:pid/dismiss", async (req: Request, res: Response) => {
  const projectId = parseProjectId(req);
  const pid = Number(req.params.pid);
  if (projectId === null || !Number.isInteger(pid)) return res.status(400).json({ error: "invalid_id" });
  try {
    await db.update(predictiveSignalsTable)
      .set({ status: "dismissed", updatedAt: new Date() })
      .where(and(eq(predictiveSignalsTable.id, pid), eq(predictiveSignalsTable.projectId, projectId)));
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: "dismiss_failed", message: err?.message });
  }
});

// DELETE /projects/:id/predictions/:pid
router.delete("/projects/:id/predictions/:pid", async (req: Request, res: Response) => {
  const projectId = parseProjectId(req);
  const pid = Number(req.params.pid);
  if (projectId === null || !Number.isInteger(pid)) return res.status(400).json({ error: "invalid_id" });
  try {
    await db.delete(predictiveSignalsTable)
      .where(and(eq(predictiveSignalsTable.id, pid), eq(predictiveSignalsTable.projectId, projectId)));
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: "delete_failed", message: err?.message });
  }
});

export default router;
