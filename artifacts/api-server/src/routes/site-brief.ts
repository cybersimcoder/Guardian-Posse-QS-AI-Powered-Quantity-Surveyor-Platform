import { Router } from "express";
import { db } from "@workspace/db";
import { siteBriefTable } from "@workspace/db/schema";
import { desc } from "drizzle-orm";

const router = Router();

// ── GET /api/site-brief — fetch latest saved brief ──────────────────────────
router.get("/site-brief", async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(siteBriefTable)
      .orderBy(desc(siteBriefTable.updatedAt))
      .limit(1);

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
router.post("/site-brief", async (req, res) => {
  try {
    const {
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

    // Check if a row already exists
    const existing = await db
      .select({ id: siteBriefTable.id })
      .from(siteBriefTable)
      .limit(1);

    const payload = {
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
