import { Router } from "express";
import { db } from "@workspace/db";
import { cyberFindingTable, complianceCheckTable, intelNotesTable } from "@workspace/db/schema";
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
    const pid = Number(req.params.pid);
    const [row] = await db.insert(cyberFindingTable).values({
      projectId: pid,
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

    // Auto-post Intel Note for critical and high severity findings
    const sev = (severity ?? "medium").toLowerCase();
    if (sev === "critical" || sev === "high") {
      const isCritical = sev === "critical";
      const noteTitle = `[${sev.toUpperCase()}] Cyber Finding: ${title ?? "Untitled"}`;
      const noteBody = [
        `Ref: ${findingRef ?? "N/A"} | Framework: ${framework ?? "N/A"} ${controlRef ?? ""}`.trim(),
        `Affected System: ${affectedSystem ?? "Not specified"} | Category: ${category ?? "general"}`,
        `Status: ${status ?? "open"}`,
        "",
        `Finding: ${description ?? "No description provided."}`,
        "",
        `Recommendation: ${recommendation ?? "No recommendation provided."}`,
        "",
        isCritical
          ? "CRITICAL — Immediate action required. This finding presents a significant security risk to the project. Do not defer remediation."
          : "HIGH — Remediation required within the current sprint or assessment period.",
        "",
        isCritical
          ? "What to do: Assign a responsible party immediately, document the remediation plan in this notebook, update the finding status as work progresses, and request formal approval if required by your security policy."
          : "What to do: Review the affected system, implement the recommendation above, update the cyber finding status to 'in-progress', and close when resolved.",
      ].join("\n");

      try {
        await db.insert(intelNotesTable).values({
          projectId: pid,
          title: noteTitle.slice(0, 200),
          body: noteBody.slice(0, 20_000),
          noteType: isCritical ? "risk" : "action",
          industry: "cybersecurity",
          tags: ["cyber-finding", "auto-generated", ...(framework ? [framework.toLowerCase().replace(/\s+/g, "-")] : [])],
          linkedVendors: [],
          linkedDocs: [],
          isPrivate: false,
          rationale: `${sev.toUpperCase()} severity cybersecurity finding logged to the vulnerability register. This note ensures the finding appears in the intelligence layer for agent task tracking and report generation.`,
          confidence: isCritical ? "high" : "medium",
          predictedImpact: isCritical
            ? "Unresolved critical findings can lead to system compromise, regulatory non-compliance, and audit failures."
            : "Unresolved high-severity findings increase attack surface and may escalate to critical over time.",
          dataSource: `Cybersecurity vulnerability register — ref ${findingRef ?? row.id}`,
        });
      } catch (noteErr: any) {
        console.warn(`[Cyber] Intel note creation failed (non-blocking): ${noteErr?.message}`);
      }
    }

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
