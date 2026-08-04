/**
 * Leads Admin — Clerk-protected routes for the Guardian CRM.
 *
 * Mounted on the protectedRouter (requireAuth already applied upstream).
 * Provides:
 *   GET   /api/leads                — same list as the admin-key route but
 *                                     authenticated via Clerk session token
 *   PATCH /api/leads/:id            — update followupStage / company / isQualified
 *   POST  /api/leads/:id/promote    — convert a lead into a CRM contact
 *
 * The CRM frontend sends its Clerk session JWT as `Authorization: Bearer <token>`,
 * which requireAuth validates before these handlers run. The hardcoded x-admin-key
 * on the public router is preserved for direct API access (scripts, Zapier, etc.).
 */

import { Router } from "express";
import { db, leadsTable } from "@workspace/db";
import { crmContacts } from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import { requireAdmin } from "../middleware/security.js";

const router = Router();

// ── GET /api/leads — Clerk-authenticated + admin-only list ───────────────────
// Mounted on protectedRouter (requireAuth already applied upstream).
// requireAdmin additionally ensures only admin-flagged JWTs reach this handler.
router.get("/leads", requireAdmin, async (_req, res) => {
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

// ── PATCH /api/leads/:id — update stage / company / isQualified ──────────────
router.patch("/leads/:id", requireAdmin, async (req, res) => {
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
router.post("/leads/:id/promote", requireAdmin, async (req, res) => {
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
