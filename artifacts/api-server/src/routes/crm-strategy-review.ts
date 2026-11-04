import { Router } from "express";
import { db, crmContacts, crmStrategySources } from "@workspace/db";
import { eq } from "drizzle-orm";
import { z } from "zod/v4";
import { crmStrategySourceEntryInput, reviewStrategyEntries } from "../services/crmLeadStrategy.js";

// Mounted behind crmRouter.requireAuth. No apply/import mutation exists here.
export const crmStrategyReviewRouter = Router();
crmStrategyReviewRouter.get("/strategy-import-review/eteba-2026", async (_req, res) => {
  try {
    const [source] = await db.select().from(crmStrategySources).where(eq(crmStrategySources.id, "eteba-2026"));
    if (!source) return res.status(404).json({ error: "The ETEBA strategy review has not been prepared in this environment." });
    const entries = z.array(crmStrategySourceEntryInput).max(200).parse(source.entries);
    const contacts = await db.select().from(crmContacts);
    const rows = reviewStrategyEntries(entries, contacts);
    return res.json({
      sourceId: source.id, sourceName: source.sourceName, sourceSha256: source.sourceSha256,
      preparedAt: source.preparedAt.toISOString(), mode: "review_only",
      summary: {
        total: rows.length,
        A: rows.filter(r => r.disposition === "included" && r.proposedStrategy.priority === "A").length,
        B: rows.filter(r => r.disposition === "included" && r.proposedStrategy.priority === "B").length,
        C: rows.filter(r => r.disposition === "included" && r.proposedStrategy.priority === "C").length,
        excluded: rows.filter(r => r.disposition === "excluded").length,
        matched: rows.filter(r => r.matchStatus === "matched").length,
        suggested: rows.filter(r => r.matchStatus === "suggested").length,
        ambiguous: rows.filter(r => r.matchStatus === "ambiguous").length,
        unmatched: rows.filter(r => r.matchStatus === "unmatched").length,
      }, rows,
    });
  } catch {
    console.error("[CRM] Strategy review unavailable");
    return res.status(500).json({ error: "Unable to prepare the strategy review. No contacts were changed." });
  }
});
