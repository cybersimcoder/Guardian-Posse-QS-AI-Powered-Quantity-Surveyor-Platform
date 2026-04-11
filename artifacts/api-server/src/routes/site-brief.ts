import { Router } from "express";
import { db } from "@workspace/db";
import { siteBriefTable } from "@workspace/db/schema";
import { desc, eq, isNull } from "drizzle-orm";

const router = Router();

// ── GET /api/site-brief ───────────────────────────────────────────────────────
router.get("/site-brief", async (req, res) => {
  try {
    const rawId = req.query.projectId;
    const projectId = rawId != null && rawId !== "" ? Number(rawId) : null;

    let rows;
    if (projectId != null && !isNaN(projectId)) {
      rows = await db.select().from(siteBriefTable)
        .where(eq(siteBriefTable.projectId, projectId))
        .orderBy(desc(siteBriefTable.updatedAt)).limit(1);
      if (rows.length === 0) {
        rows = await db.select().from(siteBriefTable)
          .where(isNull(siteBriefTable.projectId))
          .orderBy(desc(siteBriefTable.updatedAt)).limit(1);
      }
    } else {
      rows = await db.select().from(siteBriefTable)
        .where(isNull(siteBriefTable.projectId))
        .orderBy(desc(siteBriefTable.updatedAt)).limit(1);
    }

    if (rows.length === 0) return res.json({ exists: false, brief: null });
    return res.json({ exists: true, brief: rows[0] });
  } catch (err: any) {
    console.error("site-brief GET error:", err);
    return res.status(500).json({ error: "fetch_failed", message: err?.message });
  }
});

// ── POST /api/site-brief — upsert ─────────────────────────────────────────────
router.post("/site-brief", async (req, res) => {
  try {
    const {
      projectId: rawProjectId,
      // Core identifiers
      facilityName, licenseNumber, docketNumber, licenseeName,
      address, state, nrcRegion, reactorType, shutdownDate,
      // Radiological
      isotopes, dcglValues, dcglUnits, dcglMethodology, backgroundLevel,
      // Decommissioning program
      phase, decommAlternative, projectedTerminationDate, dsarStatus,
      // Financial
      totalCostEstimate, contingencyPct, trustFundBalance,
      // Waste
      disposalFacility, wasteVolumeEstimate, primaryWasteClass,
      // Facility details
      hotRooms, sqft, floors,
      // Personnel
      rpsName, rpManager, rpSupervisor, rso, siteVP, contactEmail,
      // Organizations
      clientOrg, consultantOrg,
      // Metadata
      ncrCount, answers, documentSources,
    } = req.body;

    const projectId = rawProjectId != null && rawProjectId !== "" ? Number(rawProjectId) : null;

    const whereClause = projectId != null && !isNaN(projectId)
      ? eq(siteBriefTable.projectId, projectId)
      : isNull(siteBriefTable.projectId);

    const existing = await db.select({ id: siteBriefTable.id })
      .from(siteBriefTable).where(whereClause).limit(1);

    const payload = {
      projectId: (projectId != null && !isNaN(projectId)) ? projectId : null,
      facilityName: facilityName ?? null,
      licenseNumber: licenseNumber ?? null,
      docketNumber: docketNumber ?? null,
      licenseeName: licenseeName ?? null,
      address: address ?? null,
      state: state ?? null,
      nrcRegion: nrcRegion ?? null,
      reactorType: reactorType ?? null,
      shutdownDate: shutdownDate ?? null,
      isotopes: isotopes ?? null,
      dcglValues: dcglValues ?? null,
      dcglUnits: dcglUnits ?? null,
      dcglMethodology: dcglMethodology ?? null,
      backgroundLevel: backgroundLevel ?? null,
      phase: phase ?? null,
      decommAlternative: decommAlternative ?? null,
      projectedTerminationDate: projectedTerminationDate ?? null,
      dsarStatus: dsarStatus ?? null,
      totalCostEstimate: totalCostEstimate ?? null,
      contingencyPct: contingencyPct ?? null,
      trustFundBalance: trustFundBalance ?? null,
      disposalFacility: disposalFacility ?? null,
      wasteVolumeEstimate: wasteVolumeEstimate ?? null,
      primaryWasteClass: primaryWasteClass ?? null,
      hotRooms: hotRooms ?? null,
      sqft: sqft ?? null,
      floors: floors ?? null,
      rpsName: rpsName ?? null,
      rpManager: rpManager ?? null,
      rpSupervisor: rpSupervisor ?? null,
      rso: rso ?? null,
      siteVP: siteVP ?? null,
      contactEmail: contactEmail ?? null,
      clientOrg: clientOrg ?? null,
      consultantOrg: consultantOrg ?? null,
      ncrCount: ncrCount ?? 0,
      answers: answers ?? null,
      documentSources: documentSources ?? null,
      updatedAt: new Date(),
    };

    let saved;
    if (existing.length > 0) {
      const rows = await db.update(siteBriefTable).set(payload).where(whereClause).returning();
      saved = rows[0];
    } else {
      const rows = await db.insert(siteBriefTable).values({ ...payload, savedAt: new Date() }).returning();
      saved = rows[0];
    }

    return res.json({ success: true, brief: saved });
  } catch (err: any) {
    console.error("site-brief POST error:", err);
    return res.status(500).json({ error: "save_failed", message: err?.message });
  }
});

export default router;
