import { Router } from "express";
import { db, leadsTable, insertLeadSchema } from "@workspace/db";
import { desc, eq, count } from "drizzle-orm";
import { sendWelcomeEmail, sendLeadMagnetEmail } from "../emailService";
import { sendLeadAlert } from "../lib/leadAlert.js";

const router = Router();

const ADMIN_KEY = process.env.ADMIN_KEY ?? null;
if (!ADMIN_KEY) {
  console.error('[leads] CRITICAL: ADMIN_KEY env var is not set — admin routes will return 403 until it is configured.');
}

function requireAdmin(req: any, res: any, next: any) {
  // Bearer-token requests carry a SESSION_SECRET JWT (issued via /auth/clerk-exchange).
  // Skip this x-admin-key handler and let the request fall through to protectedRouter
  // → leadsAdmin.ts, which validates the JWT via requireAuth + requireAdmin.
  const auth = req.headers["authorization"] as string | undefined;
  if (auth?.startsWith("Bearer ")) return next("router");

  const key = req.headers["x-admin-key"] as string | undefined;
  if (!ADMIN_KEY || key !== ADMIN_KEY) return res.status(403).json({ error: "Forbidden" });
  next();
}

// Public: returns total lead count only — safe for social proof counter
router.get("/leads/count", async (_req, res) => {
  try {
    const [{ value }] = await db.select({ value: count() }).from(leadsTable);
    return res.json({ count: Number(value) });
  } catch (err) {
    console.error("Lead count error:", err);
    return res.status(500).json({ error: "Failed to count leads" });
  }
});

// Protected: full lead list — admin only
router.get("/leads", requireAdmin, async (_req, res) => {
  try {
    const leads = await db.select().from(leadsTable).orderBy(desc(leadsTable.createdAt));
    return res.json(leads);
  } catch (err) {
    console.error("Leads fetch error:", err);
    return res.status(500).json({ error: "Failed to fetch leads" });
  }
});

// Public: capture a new lead (exit intent, tools page, etc.)
router.post("/leads", async (req, res) => {
  try {
    const parsed = insertLeadSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid lead data", details: parsed.error.flatten() });
    }

    const normalizedEmail = parsed.data.email.trim().toLowerCase();

    // Deduplicate — check if email already exists
    const existing = await db
      .select({ id: leadsTable.id })
      .from(leadsTable)
      .where(eq(leadsTable.email, normalizedEmail))
      .limit(1);

    if (existing.length > 0) {
      // Return the existing record silently — no duplicate, no error
      const [existingLead] = await db
        .select()
        .from(leadsTable)
        .where(eq(leadsTable.email, normalizedEmail))
        .limit(1);
      return res.status(200).json(existingLead);
    }

    const [lead] = await db
      .insert(leadsTable)
      .values({ ...parsed.data, email: normalizedEmail })
      .returning();

    // Send the right email based on what the lead grabbed
    const name = parsed.data.name?.trim() || "there";
    const magnet = parsed.data.magnetDownloaded;
    if (magnet && magnet !== "free-calculators") {
      sendLeadMagnetEmail(normalizedEmail, name, magnet).catch(err =>
        console.error("Lead magnet email failed (non-fatal):", err)
      );
    } else {
      sendWelcomeEmail(normalizedEmail, name).catch(err =>
        console.error("Lead welcome email failed (non-fatal):", err)
      );
    }

    // SMS alert to owner — fire-and-forget, never blocks the response
    sendLeadAlert({
      name: parsed.data.name,
      email: normalizedEmail,
      source: parsed.data.source,
      magnetDownloaded: parsed.data.magnetDownloaded,
    }).catch(() => {});

    return res.status(201).json(lead);
  } catch (err) {
    console.error("Lead capture error:", err);
    return res.status(500).json({ error: "Failed to save lead" });
  }
});

export default router;
