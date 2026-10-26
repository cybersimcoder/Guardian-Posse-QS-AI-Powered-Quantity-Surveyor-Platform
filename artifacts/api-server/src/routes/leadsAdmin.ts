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
 *
 * All routes require:
 *   1. A valid Clerk session (Bearer token from useAuth().getToken())
 *   2. The caller's email to be on the admin allowlist (@workspace/admin-emails)
 *
 * The x-admin-key public routes in leads.ts are preserved for scripts/Zapier.
 */

import { Router, type Request, type Response, type NextFunction } from "express";
import { clerkClient } from "@clerk/express";
import { getCloudSession as getAuth } from "../lib/cloudSession.js";
import { isAdminEmail } from "@workspace/admin-emails";
import { db, leadsTable } from "@workspace/db";
import { crmContacts } from "@workspace/db";
import { eq, desc } from "drizzle-orm";

const router = Router();

// ── Clerk admin gate ──────────────────────────────────────────────────────────
// Validates the Clerk session JWT and verifies the caller's email is on the
// admin allowlist (@workspace/admin-emails). Any signed-in Clerk user who is
// NOT an admin receives 403 — they cannot read PII lead data or mutate records.
async function requireClerkAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  const { userId } = getAuth(req as any);
  if (!userId) {
    res.status(401).json({ error: "Authentication required. Please sign in." });
    return;
  }
  try {
    const user = await clerkClient.users.getUser(userId);
    const primaryId = user.primaryEmailAddressId;
    const primary = user.emailAddresses.find((e) => e.id === primaryId) ?? user.emailAddresses[0];
    const email = primary?.emailAddress ?? null;
    if (!isAdminEmail(email)) {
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
  const id = Number(req.params.id);
  if (!Number.isFinite(id) || id <= 0) {
    return res.status(400).json({ error: "Invalid lead id" });
  }

  try {
    const [lead] = await db
      .select()
      .from(leadsTable)
      .where(eq(leadsTable.id, id))
      .limit(1);

    if (!lead) return res.status(404).json({ error: "Lead not found" });

    // Check if a CRM contact already exists with this email
    if (lead.email) {
      const [existing] = await db
        .select()
        .from(crmContacts)
        .where(eq(crmContacts.email, lead.email))
        .limit(1);

      if (existing) {
        // Mark lead as qualified even though a CRM contact already existed
        await db
          .update(leadsTable)
          .set({ isQualified: true, followupStage: "qualified" })
          .where(eq(leadsTable.id, id));
        return res.json({ contact: existing, alreadyExisted: true });
      }
    }

    // Split name into first / last
    const nameParts = (lead.name ?? "").trim().split(/\s+/).filter(Boolean);
    const firstName = nameParts[0] || "Unknown";
    const lastName = nameParts.slice(1).join(" ") || "";

    // Build notes from available lead data
    const noteParts: string[] = [`Lead source: ${lead.source}`];
    if (lead.role)     noteParts.push(`Role: ${lead.role}`);
    if (lead.howFound) noteParts.push(`How found: ${lead.howFound}`);
    if (lead.message)  noteParts.push(`\nMessage:\n${lead.message}`);
    const notes = noteParts.join("\n");

    const [contact] = await db
      .insert(crmContacts)
      .values({
        firstName,
        lastName,
        email: lead.email ?? undefined,
        company: lead.company ?? undefined,
        stage: "prospect",
        notes,
        omegaScore: 0.5,
        tags: [],
      })
      .returning();

    // Mark lead as qualified so it stops appearing in the unqualified bucket
    await db
      .update(leadsTable)
      .set({ isQualified: true, followupStage: "qualified" })
      .where(eq(leadsTable.id, id));

    return res.status(201).json({ contact, alreadyExisted: false });
  } catch (err) {
    console.error("[leadsAdmin] promote error:", err);
    return res.status(500).json({ error: "Failed to promote lead to CRM contact" });
  }
});

export default router;
