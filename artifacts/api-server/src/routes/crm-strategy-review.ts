import { Router } from "express";
import { db, crmContacts, crmStrategySources, crmStrategyApplications } from "@workspace/db";
import { eq } from "drizzle-orm";
import { z } from "zod/v4";
import { crmStrategySourceEntryInput, reviewStrategyEntries } from "../services/crmLeadStrategy.js";
import { crmReviewVersion } from "../services/crmReviewIntegrity.js";
import { applyCrmStrategy, crmStrategyApplyInput } from "../services/crmStrategyApplication.js";
import { getUserEmail } from "../middleware/security.js";
import { CrmJourneyError } from "../services/crmJourneyRelationships.js";

// Mounted behind crmRouter.requireAuth. Loading the review never applies it.
export const crmStrategyReviewRouter = Router();
crmStrategyReviewRouter.get("/strategy-import-review/eteba-2026", async (_req, res) => {
  try {
    const [source] = await db.select().from(crmStrategySources).where(eq(crmStrategySources.id, "eteba-2026"));
    if (!source) return res.status(404).json({ error: "The ETEBA strategy review has not been prepared in this environment." });
    const entries = z.array(crmStrategySourceEntryInput).max(200).parse(source.entries);
    const contacts = (await db.select().from(crmContacts)).map(c => ({ ...c, strategyVersion: crmReviewVersion(c) }));
    const applications = await db.select().from(crmStrategyApplications);
    const rows = reviewStrategyEntries(entries, contacts).map(r => ({
      ...r, proposalVersion: crmReviewVersion(entries.find(e => e.id === r.id)),
      appliedContactId: applications.find(a => a.sourceEntryKey === `${source.id}:${r.id}`)?.contactId ?? null,
    }));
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
      }, rows, contacts,
    });
  } catch {
    console.error("[CRM] Strategy review unavailable");
    return res.status(500).json({ error: "Unable to prepare the strategy review. No contacts were changed." });
  }
});

crmStrategyReviewRouter.post("/strategy-import-review/eteba-2026/apply", async (req, res) => {
  const parsed = crmStrategyApplyInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Choose a target, confirm identity and select valid strategy fields with current review versions." });
  try { return res.json(await applyCrmStrategy(parsed.data, getUserEmail(req) ?? "unknown")); }
  catch (error) {
    if (error instanceof CrmJourneyError) return res.status(error.status).json({ error: error.message });
    console.error("[CRM] strategy approval transaction failed");
    return res.status(500).json({ error: "Strategy approval failed; no partial changes were saved." });
  }
});
