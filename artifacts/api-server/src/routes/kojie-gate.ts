/**
 * Kojie Tools — public access gate.
 *
 * The kojie-tools free calculators are gated by a (username, email) combination.
 * - First time a combo is claimed → welcome email sent to that email addressed
 *   to that username, and a row inserted into `leads` for the admin pipeline.
 * - Same email + different username → treated as a NEW combo, gets its own
 *   welcome email, becomes its own access credential. (Per product spec.)
 * - Same combo again → idempotent; updates last_seen_at only, no extra email.
 *
 * Verify is stateless: the client stores {username, email} in localStorage and
 * calls /verify on mount to re-confirm the pair exists in the DB before lifting
 * the gate. This means revoking access is as simple as deleting the pair row.
 *
 * Mounted on the PUBLIC router (no auth required) since the whole point is to
 * be the front door for anonymous visitors.
 */

import { Router } from "express";
import { db, kojieGatePairsTable, leadsTable } from "@workspace/db";
import { and, eq, sql } from "drizzle-orm";
import crypto from "node:crypto";
import { sendWelcomeEmail } from "../emailService";

const router = Router();

// Permissive but real validation. Usernames are display names — allow most
// printable chars but block obvious abuse and cap length.
const USERNAME_RE = /^[\p{L}\p{N}._\- ]{2,40}$/u;
const EMAIL_RE    = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function norm(s: string): string {
  return s.normalize("NFKC").trim();
}

function hashIp(ip: string | undefined): string | null {
  if (!ip) return null;
  return crypto.createHash("sha256").update(ip).digest("hex").slice(0, 32);
}

// POST /api/kojie-gate/claim — body: { username, email, utmSource?, referrer? }
router.post("/kojie-gate/claim", async (req, res) => {
  const usernameRaw = norm(String(req.body?.username ?? ""));
  const emailRaw    = norm(String(req.body?.email    ?? ""));

  if (!USERNAME_RE.test(usernameRaw)) {
    return res.status(400).json({ error: "invalid_username", message: "Username must be 2–40 characters." });
  }
  if (!EMAIL_RE.test(emailRaw) || emailRaw.length > 254) {
    return res.status(400).json({ error: "invalid_email", message: "Please provide a valid email address." });
  }

  const usernameLower = usernameRaw.toLowerCase();
  const emailLower    = emailRaw.toLowerCase();
  const ipHash        = hashIp(
    String(req.headers["x-forwarded-for"] ?? "").split(",")[0]?.trim() || req.ip,
  );
  const userAgent     = String(req.headers["user-agent"] ?? "").slice(0, 500) || null;
  const referrer      = req.body?.referrer ? String(req.body.referrer).slice(0, 500) : null;
  const utmSource     = req.body?.utmSource ? String(req.body.utmSource).slice(0, 80) : null;

  try {
    // Atomically insert the combo; if it already exists, do nothing.
    const [inserted] = await db
      .insert(kojieGatePairsTable)
      .values({
        usernameLower,
        emailLower,
        usernameDisplay: usernameRaw,
        emailDisplay: emailRaw,
        ipHash,
        userAgent,
        referrer,
        utmSource,
      })
      .onConflictDoNothing({
        target: [kojieGatePairsTable.usernameLower, kojieGatePairsTable.emailLower],
      })
      .returning();

    const firstTime = !!inserted;

    if (!firstTime) {
      // Combo already existed — just bump last_seen_at. No email, no lead row.
      await db
        .update(kojieGatePairsTable)
        .set({ lastSeenAt: new Date() })
        .where(and(
          eq(kojieGatePairsTable.usernameLower, usernameLower),
          eq(kojieGatePairsTable.emailLower, emailLower),
        ));
      return res.json({ ok: true, firstTime: false });
    }

    // ── First time for this combo ─────────────────────────────────────────
    // 1. Upsert into leads pipeline so it appears in /leads admin view.
    //    leadsTable has app-level email uniqueness; if this email already
    //    exists we update the name + source so the latest username is shown.
    await db
      .insert(leadsTable)
      .values({
        email: emailLower,
        name: usernameRaw,
        source: "kojie-tools-gate",
        utmSource: utmSource ?? undefined,
        referrer: referrer ?? undefined,
        followupStage: "new",
      })
      .onConflictDoUpdate({
        target: leadsTable.email,
        set: {
          name: usernameRaw,
          source: sql`COALESCE(${leadsTable.source}, 'kojie-tools-gate')`,
        },
      });

    // 2. Send welcome email. Don't block the response — fire and forget,
    //    record outcome on the pair row.
    sendWelcomeEmail(emailLower, usernameRaw)
      .then(async () => {
        await db
          .update(kojieGatePairsTable)
          .set({ welcomeSentAt: new Date(), welcomeError: null })
          .where(and(
            eq(kojieGatePairsTable.usernameLower, usernameLower),
            eq(kojieGatePairsTable.emailLower, emailLower),
          ));
      })
      .catch(async (err) => {
        // Be honest: if email failed, persist the error so admin can see it.
        // Access is still granted — the welcome email is a courtesy, not auth.
        await db
          .update(kojieGatePairsTable)
          .set({ welcomeError: String(err?.message ?? err).slice(0, 500) })
          .where(and(
            eq(kojieGatePairsTable.usernameLower, usernameLower),
            eq(kojieGatePairsTable.emailLower, emailLower),
          ));
        console.warn("[kojie-gate] welcome email failed:", err?.message);
      });

    return res.status(201).json({ ok: true, firstTime: true });
  } catch (err: any) {
    console.error("[kojie-gate] claim error:", err?.message);
    return res.status(500).json({ error: "internal_error" });
  }
});

// GET /api/kojie-gate/verify?username=&email= — confirms a stored combo is
// still valid. Used by the frontend on app load to restore the gate state.
router.get("/kojie-gate/verify", async (req, res) => {
  const usernameRaw = norm(String(req.query.username ?? ""));
  const emailRaw    = norm(String(req.query.email    ?? ""));
  if (!USERNAME_RE.test(usernameRaw) || !EMAIL_RE.test(emailRaw)) {
    return res.json({ ok: false });
  }
  const usernameLower = usernameRaw.toLowerCase();
  const emailLower    = emailRaw.toLowerCase();

  const [row] = await db
    .select({ id: kojieGatePairsTable.id })
    .from(kojieGatePairsTable)
    .where(and(
      eq(kojieGatePairsTable.usernameLower, usernameLower),
      eq(kojieGatePairsTable.emailLower, emailLower),
    ));

  if (!row) return res.json({ ok: false });

  // Touch last_seen — useful for the "real-time active visitors" admin view.
  await db
    .update(kojieGatePairsTable)
    .set({ lastSeenAt: new Date() })
    .where(eq(kojieGatePairsTable.id, row.id));

  return res.json({ ok: true });
});

export default router;
