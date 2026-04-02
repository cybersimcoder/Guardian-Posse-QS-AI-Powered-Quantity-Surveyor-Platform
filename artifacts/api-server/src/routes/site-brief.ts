import { Router } from "express";
import { db } from "@workspace/db";
import { siteBriefTable } from "@workspace/db/schema";
import { desc, eq, isNull, and } from "drizzle-orm";

const router = Router();

// ── GET /api/site-brief — fetch latest saved brief ──────────────────────────
// Accepts optional ?projectId=X query param.
// Resolution order: project-specific brief → global brief (projectId IS NULL).
router.get("/site-brief", async (req, res) => {
  try {
    const rawId = req.query.projectId;
    const projectId = rawId != null && rawId !== "" ? Number(rawId) : null;

    let rows;
    if (projectId != null && !isNaN(projectId)) {
      // Try project-specific first
      rows = await db
        .select()
        .from(siteBriefTable)
        .where(eq(siteBriefTable.projectId, projectId))
        .orderBy(desc(siteBriefTable.updatedAt))
        .limit(1);

      // Fall back to global brief
      if (rows.length === 0) {
        rows = await db
          .select()
          .from(siteBriefTable)
          .where(isNull(siteBriefTable.projectId))
          .orderBy(desc(siteBriefTable.updatedAt))
          .limit(1);
      }
    } else {
      // No projectId → return global brief
      rows = await db
        .select()
        .from(siteBriefTable)
        .where(isNull(siteBriefTable.projectId))
        .orderBy(desc(siteBriefTable.updatedAt))
        .limit(1);
    }

    if (rows.length === 0) {
      return res.json({ exists: false, brief: null });
    }
    return res.json({ exists: true, brief: rows[0] });
  } catch (err: any) {
    console.error("site-brief GET error:", err);
    return res.status(500).json({ error: "fetch_failed", message: err?.message });
  }
});

// ── POST /api/site-brief — upsert the brief ──────────────────────────────────
// Accepts optional projectId in body. Upserts per (projectId) scope.
router.post("/site-brief", async (req, res) => {
  try {
    const {
      projectId: rawProjectId,
      facilityName,
      licenseNumber,
      address,
      isotopes,
      dcglValues,
      hotRooms,
      sqft,
      floors,
      rpsName,
      clientOrg,
      consultantOrg,
      phase,
      dsarStatus,
      ncrCount,
      answers,
      documentSources,
    } = req.body;

    const projectId = rawProjectId != null && rawProjectId !== "" ? Number(rawProjectId) : null;

    // Check if a row already exists for this scope (project-specific or global)
    const whereClause = projectId != null && !isNaN(projectId)
      ? eq(siteBriefTable.projectId, projectId)
      : isNull(siteBriefTable.projectId);

    const existing = await db
      .select({ id: siteBriefTable.id })
      .from(siteBriefTable)
      .where(whereClause)
      .limit(1);

    const payload = {
      projectId: (projectId != null && !isNaN(projectId)) ? projectId : null,
      facilityName: facilityName ?? null,
      licenseNumber: licenseNumber ?? null,
      address: address ?? null,
      isotopes: isotopes ?? null,
      dcglValues: dcglValues ?? null,
      hotRooms: hotRooms ?? null,
      sqft: sqft ?? null,
      floors: floors ?? null,
      rpsName: rpsName ?? null,
      clientOrg: clientOrg ?? null,
      consultantOrg: consultantOrg ?? null,
      phase: phase ?? null,
      dsarStatus: dsarStatus ?? null,
      ncrCount: ncrCount ?? 0,
      answers: answers ?? null,
      documentSources: documentSources ?? null,
      updatedAt: new Date(),
    };

    let saved;
    if (existing.length > 0) {
      const rows = await db
        .update(siteBriefTable)
        .set(payload)
        .where(whereClause)
        .returning();
      saved = rows[0];
    } else {
      const rows = await db
        .insert(siteBriefTable)
        .values({ ...payload, savedAt: new Date() })
        .returning();
      saved = rows[0];
    }

    return res.json({ success: true, brief: saved });
  } catch (err: any) {
    console.error("site-brief POST error:", err);
    return res.status(500).json({ error: "save_failed", message: err?.message });
  }
});

export default router;
