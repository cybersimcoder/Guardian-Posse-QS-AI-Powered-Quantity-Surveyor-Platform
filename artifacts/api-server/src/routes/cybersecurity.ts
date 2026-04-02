import { Router } from "express";
import { db } from "@workspace/db";
import { cyberFindingTable, complianceCheckTable } from "@workspace/db/schema";
import { eq, and } from "drizzle-orm";

const router = Router();

// ── Findings ──────────────────────────────────────────────────────────────────

router.get("/projects/:pid/cyber-findings", async (req, res) => {
  try {
    const rows = await db.select().from(cyberFindingTable)
      .where(eq(cyberFindingTable.projectId, Number(req.params.pid)));
    res.json(rows);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/projects/:pid/cyber-findings", async (req, res) => {
  try {
    const { findingRef, title, category, severity, status, affectedSystem, description, recommendation, framework, controlRef } = req.body;
    const [row] = await db.insert(cyberFindingTable).values({
      projectId: Number(req.params.pid),
      findingRef: findingRef ?? "",
      title,
      category: category ?? "network",
      severity: severity ?? "medium",
      status: status ?? "open",
      affectedSystem: affectedSystem ?? "",
      description: description ?? "",
      recommendation: recommendation ?? "",
      framework: framework ?? "",
      controlRef: controlRef ?? "",
    }).returning();
    res.json(row);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.patch("/projects/:pid/cyber-findings/:fid", async (req, res) => {
  try {
    const { findingRef, title, category, severity, status, affectedSystem, description, recommendation, framework, controlRef } = req.body;
    const [row] = await db.update(cyberFindingTable)
      .set({ findingRef, title, category, severity, status, affectedSystem, description, recommendation, framework, controlRef })
      .where(and(eq(cyberFindingTable.id, Number(req.params.fid)), eq(cyberFindingTable.projectId, Number(req.params.pid))))
      .returning();
    res.json(row);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.delete("/projects/:pid/cyber-findings/:fid", async (req, res) => {
  try {
    await db.delete(cyberFindingTable)
      .where(and(eq(cyberFindingTable.id, Number(req.params.fid)), eq(cyberFindingTable.projectId, Number(req.params.pid))));
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── Compliance Checks ─────────────────────────────────────────────────────────

router.get("/projects/:pid/compliance-checks", async (req, res) => {
  try {
    const rows = await db.select().from(complianceCheckTable)
      .where(eq(complianceCheckTable.projectId, Number(req.params.pid)));
    res.json(rows);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.put("/projects/:pid/compliance-checks", async (req, res) => {
  try {
    const { framework, controlId, status, evidence, notes } = req.body;
    const projectId = Number(req.params.pid);
    const existing = await db.select().from(complianceCheckTable)
      .where(and(eq(complianceCheckTable.projectId, projectId), eq(complianceCheckTable.framework, framework), eq(complianceCheckTable.controlId, controlId)))
      .limit(1);
    if (existing.length) {
      const [row] = await db.update(complianceCheckTable)
        .set({ status, evidence: evidence ?? "", notes: notes ?? "", assessedAt: new Date() })
        .where(eq(complianceCheckTable.id, existing[0].id))
        .returning();
      return res.json(row);
    }
    const [row] = await db.insert(complianceCheckTable).values({
      projectId, framework, controlId, status, evidence: evidence ?? "", notes: notes ?? "", assessedAt: new Date(),
    }).returning();
    res.json(row);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

export default router;
