/**
 * Leads Admin — Clerk-authenticated routes for the Guardian CRM.
 *
 * Mounted directly on the main router (after the public x-admin-key leadsRouter).
 * The public leadsRouter calls next("router") on Bearer token requests, so Clerk
 * sessions fall through here automatically.
 *
 * Provides:
 *   GET   /api/leads                — Clerk-admin-authenticated full lead list
 *   PATCH /api/leads/:id            — update followupStage / company / isQualified / contractValue
 *   POST  /api/leads/:id/promote    — convert a lead into a CRM contact
 *   GET   /api/leads/convention-import — count Convention Tracker entries not yet in Leads
 *   POST  /api/leads/convention-import — copy them into Leads (history kept; safe to repeat)
 *
 * All routes require:
 *   1. A verified Clerk subject, from the SDK or a server-signed Clerk exchange
 *   2. Its live verified primary email on the admin allowlist (@workspace/admin-emails)
 *
 * The x-admin-key public routes in leads.ts are preserved for scripts/Zapier.
 */

import { Router, type Request, type Response, type NextFunction } from "express";
import { clerkClient } from "@clerk/express";
import { getCloudSession as getAuth } from "../lib/cloudSession.js";
import { isAdminEmail } from "@workspace/admin-emails";
import { db, leadsTable } from "@workspace/db";
import { verifyToken } from "../middleware/security.js";
import { isOfflineIdentityMode } from "../lib/offlineIdentityMode.js";
import { promoteCrmLead } from "../services/crmLeadPromotion.js";
import { importConventionLeads, previewConventionLeads } from "../services/conventionLeadImport.js";
import { CrmJourneyError, crmJourneyId } from "../services/crmJourneyRelationships.js";
import { eq, desc } from "drizzle-orm";

const router = Router();

// ── Clerk admin gate ──────────────────────────────────────────────────────────
// Validates the Clerk-bound session and verifies the live primary email is on the
// admin allowlist (@workspace/admin-emails). Any signed-in Clerk user who is
// NOT an admin receives 403 — they cannot read PII lead data or mutate records.
async function requireClerkAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (isOfflineIdentityMode()) {
    res.status(403).json({ error: "Cloud lead administration requires a verified cloud administrator." });
    return;
  }
  const bearer = req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7) : null;
  // Only source-bound, server-signed Clerk exchanges carry verifiedClerkUserId.
  // Local/platform/legacy email claims never substitute for a cloud identity.
  const exchanged = bearer ? verifyToken(bearer) : null;
  const userId = exchanged?.verifiedClerkUserId ?? getAuth(req as any).userId;
  if (!userId) {
    res.status(401).json({ error: "Authentication required. Please sign in." });
    return;
  }
  try {
    const user = await clerkClient.users.getUser(userId);
    const primaryId = user.primaryEmailAddressId;
    const primary = user.emailAddresses.find((e) => e.id === primaryId);
    const email = primary?.emailAddress ?? null;
    if (primary?.verification?.status !== "verified" || !isAdminEmail(email)) {
      res.status(403).json({ error: "Admin access required." });
      return;
    }
    (req as any).clerkUserId = userId;
    (req as any).clerkUserEmail = email;
    next();
  } catch {
    res.status(403).json({ error: "Unable to verify admin status." });
  }
}

// requireClerkAdmin is applied per-route (not globally) so that this router,
// mounted without a path prefix, does not intercept and block unrelated API
// requests that pass through before reaching their intended handlers.

// ── GET /api/leads ────────────────────────────────────────────────────────────
router.get("/leads", requireClerkAdmin, async (_req, res) => {
  try {
    const leads = await db
      .select()
      .from(leadsTable)
      .orderBy(desc(leadsTable.createdAt));
    return res.json(leads);
  } catch (err) {
    console.error("[leadsAdmin] fetch error:", err);
    return res.status(500).json({ error: "Failed to fetch leads" });
  }
});

// ── Convention Tracker → Leads ───────────────────────────────────────────────
// Registered before /leads/:id so "convention-import" is never read as an id.
router.get("/leads/convention-import", requireClerkAdmin, async (_req, res) => {
  try {
    return res.json(await previewConventionLeads());
  } catch (err) {
    console.error("[leadsAdmin] convention preview error:", err);
    return res.status(500).json({ error: "Could not read Convention Tracker entries." });
  }
});

router.post("/leads/convention-import", requireClerkAdmin, async (req, res) => {
  try {
    return res.json(await importConventionLeads((req as any).clerkUserEmail));
  } catch (err) {
    console.error("[leadsAdmin] convention import error:", err);
    return res.status(500).json({ error: "Convention leads could not be moved. Nothing was changed; please retry." });
  }
});

// ── PATCH /api/leads/:id ──────────────────────────────────────────────────────
router.patch("/leads/:id", requireClerkAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id) || id <= 0) {
    return res.status(400).json({ error: "Invalid lead id" });
  }

  const updates: Record<string, unknown> = {};
  if (typeof req.body.followupStage === "string") {
    updates.followupStage = req.body.followupStage.slice(0, 40);
  }
  if (typeof req.body.company === "string") {
    updates.company = req.body.company.slice(0, 120) || null;
  }
  if (typeof req.body.isQualified === "boolean") {
    updates.isQualified = req.body.isQualified;
  }
  if (req.body.contractValue !== undefined) {
    if (req.body.contractValue === null) {
      // Explicit null in the body = intentional clear (admin erasing the value).
      updates.contractValue = null;
    } else {
      const cv = Number(req.body.contractValue);
      if (Number.isFinite(cv) && cv > 0) {
        // Positive value — store it (rounded to nearest dollar).
        updates.contractValue = Math.round(cv);
      }
      // cv === 0 or non-finite: skip the field entirely so the existing DB
      // value is NOT overwritten.  The input field defaults to 0 when blank,
      // so treating 0 as "no change" prevents accidental erasures (#1018).
    }
  }

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ error: "No valid fields to update" });
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const [updated] = await db
      .update(leadsTable)
      .set(updates as any)
      .where(eq(leadsTable.id, id))
      .returning();

    if (!updated) return res.status(404).json({ error: "Lead not found" });
    return res.json(updated);
  } catch (err) {
    console.error("[leadsAdmin] patch error:", err);
    return res.status(500).json({ error: "Failed to update lead" });
  }
});

// ── POST /api/leads/:id/promote — lead → CRM contact ────────────────────────
router.post("/leads/:id/promote", requireClerkAdmin, async (req, res) => {
  try {
    const result = await promoteCrmLead(crmJourneyId(req.params.id), (req as any).clerkUserEmail);
    return res.status(result.status).json({ contact: result.contact, alreadyExisted: result.alreadyExisted });
  } catch (err) {
    if (err instanceof CrmJourneyError) return res.status(err.status).json({ error: err.message });
    console.error("[leadsAdmin] promote error:", err);
    return res.status(500).json({ error: "Failed to promote lead to CRM contact" });
  }
});

export default router;
