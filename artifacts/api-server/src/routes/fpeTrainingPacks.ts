/**
 * FPE Training Pack Management — /api/fpe/training-packs
 *
 * Regulation corpus packs by domain.  Each pack is a bundle of actual
 * regulation text chunks (DOE-STD-7101, ANSI/EIA-748, NRC IP 88100, etc.)
 * stored in fpe_regulation_corpus and loaded into every governance scan.
 *
 * Routes:
 *   GET  /fpe/training-packs          — list all packs + install status
 *   POST /fpe/training-packs/:id/install   — mark installed
 *   DELETE /fpe/training-packs/:id    — uninstall (keeps corpus rows)
 *   GET  /fpe/training-packs/corpus-stats  — count of corpus entries per domain
 */

import { Router, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { fpeRegulationPacks, fpeRegulationCorpus } from "@workspace/db/schema";
import { eq, count } from "drizzle-orm";
import crypto from "crypto";
import { resolveTrainingPackBinding } from "../services/fpeTrainingPackBinding.js";
import { ensureDogfoodingSchema } from "../services/sovereignDogfoodingGate.js";

const router = Router();

function mintCrta(payload: object): string {
  const h = crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex").slice(0, 12).toUpperCase();
  return `TPAK-CR-${h}`;
}
export async function trainingPackMetadata(pack: { packId: string; version: string }) {
  const binding = await resolveTrainingPackBinding(pack.packId);
  return { trainingPackVersion: binding.packVersion, contentSha256: binding.contentSha256 };
}

// ── GET /fpe/training-packs ───────────────────────────────────────────────────
router.get("/fpe/training-packs", async (_req: Request, res: Response) => {
  try {
    const packs = await db.select().from(fpeRegulationPacks).orderBy(fpeRegulationPacks.domain);
    // Attach corpus count per pack
    const withCounts = await Promise.all(
      packs.map(async (p) => {
        const [{ count: c }] = await db
          .select({ count: count() })
          .from(fpeRegulationCorpus)
          .where(eq(fpeRegulationCorpus.packId, p.packId));
        // Backward-compatible provenance metadata.  Consumers that do not
        // participate in the release gate can ignore these additive fields.
        return { ...p, corpusCount: Number(c), ...(await trainingPackMetadata(p)) };
      })
    );
    res.json({ ok: true, packs: withCounts });
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err) });
  }
});

// ── GET /fpe/training-packs/corpus-stats ──────────────────────────────────────
router.get("/fpe/training-packs/corpus-stats", async (_req: Request, res: Response) => {
  try {
    const packs = await db.select().from(fpeRegulationPacks).where(eq(fpeRegulationPacks.isInstalled, true));
    const total = await db.select({ count: count() }).from(fpeRegulationCorpus);
    res.json({
      ok: true,
      installedPacks: packs.length,
      totalCorpusEntries: Number(total[0]?.count ?? 0),
      domains: packs.map((p) => p.domain),
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err) });
  }
});

// ── POST /fpe/training-packs/:packId/install ──────────────────────────────────
router.post("/fpe/training-packs/:packId/install", async (req: Request, res: Response) => {
  const packId = String(req.params.packId);
  try {
    await ensureDogfoodingSchema();
    const [pack] = await db
      .select()
      .from(fpeRegulationPacks)
      .where(eq(fpeRegulationPacks.packId, packId))
      .limit(1);
    if (!pack) return res.status(404).json({ ok: false, error: `Pack '${packId}' not found` });

    await db
      .update(fpeRegulationPacks)
      .set({ isInstalled: true, installedAt: new Date(), updatedAt: new Date() })
      .where(eq(fpeRegulationPacks.packId, packId));

    // Count corpus rows now available
    const [{ count: c }] = await db
      .select({ count: count() })
      .from(fpeRegulationCorpus)
      .where(eq(fpeRegulationCorpus.packId, packId));

    const receipt = mintCrta({ packId, installedAt: new Date().toISOString(), corpusCount: c });

    res.json({
      ok: true,
      packId,
      domain: pack.domain,
      corpusEntries: Number(c),
      receipt,
      message: `${pack.name} installed — ${c} regulation sections now active in AI Governer`,
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err) });
  }
});

// ── DELETE /fpe/training-packs/:packId ───────────────────────────────────────
router.delete("/fpe/training-packs/:packId", async (req: Request, res: Response) => {
  const packId = String(req.params.packId);
  try {
    await ensureDogfoodingSchema();
    const [pack] = await db
      .select()
      .from(fpeRegulationPacks)
      .where(eq(fpeRegulationPacks.packId, packId))
      .limit(1);
    if (!pack) return res.status(404).json({ ok: false, error: `Pack '${packId}' not found` });

    await db
      .update(fpeRegulationPacks)
      .set({ isInstalled: false, installedAt: null, updatedAt: new Date() })
      .where(eq(fpeRegulationPacks.packId, packId));

    res.json({ ok: true, packId, message: `${pack.name} uninstalled` });
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err) });
  }
});

export default router;
