// ─── Saved jobs — per-owner bookmarks on aggregated postings ───────────────
//
// Mounted under `optionalAuth` like the main recruiting router so the same
// owner key resolution (verified email vs `guest:<uuid>` from the
// X-Recruiting-Session header) applies. Anonymous users get a per-browser
// saved-jobs list keyed to their session UUID; signing in transparently
// re-keys to the verified email on subsequent calls.
//
// Endpoints:
//   GET    /recruiting/saved-jobs                 — list owner's saved (joined with agg job row)
//   POST   /recruiting/saved-jobs                 — { aggJobId } -> save (idempotent)
//   DELETE /recruiting/saved-jobs/:aggJobId       — unsave
//   POST   /recruiting/saved-jobs/:aggJobId/email — email this job to the owner
//
// The email endpoint requires a verified email (rejects guest sessions)
// and uses the existing gmailSend service. No scheduled alert cron yet —
// that's a follow-up; this ships the one-shot "email me this job" path
// since the gmail integration is already configured.

import { Router, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { recruitingSavedJobsTable, recruitingAggregatedJobsTable } from "@workspace/db/schema";
import { and, eq, desc } from "drizzle-orm";
import { sendGmail, isGmailSendConfigured } from "../services/gmailSend.js";

const router = Router();

// Shared owner-key resolver — must mirror routes/recruiting.ts ownerOf()
// exactly so signed-in users land on the verifiedEmail attached by
// optionalAuth (NOT req.user, which this codebase doesn't set) and
// anonymous visitors fall back to `guest:<session-uuid>` from a
// regex-validated X-Recruiting-Session header. Diverging here would
// silently treat signed-in users as guests and orphan their bookmarks
// across sessions.
function ownerOf(req: Request): string {
  const email = (req as any).verifiedEmail as string | undefined;
  if (email) return email.toLowerCase();
  const guest = req.header("x-recruiting-session");
  if (guest && /^[A-Za-z0-9_-]{8,64}$/.test(guest)) return `guest:${guest}`;
  return "";
}

function isVerifiedEmail(owner: string): boolean {
  return owner.length > 0 && !owner.startsWith("guest:") && owner.includes("@");
}

// ── GET /recruiting/saved-jobs ─────────────────────────────────────────────
router.get("/recruiting/saved-jobs", async (req: Request, res: Response) => {
  const owner = ownerOf(req);
  if (!owner) return res.status(401).json({ error: "auth_required" });
  try {
    const rows = await db
      .select({
        savedId:        recruitingSavedJobsTable.id,
        savedAt:        recruitingSavedJobsTable.savedAt,
        notes:          recruitingSavedJobsTable.notes,
        id:             recruitingAggregatedJobsTable.id,
        source:         recruitingAggregatedJobsTable.source,
        boardToken:     recruitingAggregatedJobsTable.boardToken,
        externalId:     recruitingAggregatedJobsTable.externalId,
        title:          recruitingAggregatedJobsTable.title,
        companyName:    recruitingAggregatedJobsTable.companyName,
        department:     recruitingAggregatedJobsTable.department,
        location:       recruitingAggregatedJobsTable.location,
        workType:       recruitingAggregatedJobsTable.workType,
        applyUrl:       recruitingAggregatedJobsTable.applyUrl,
        description:    recruitingAggregatedJobsTable.description,
        raw:            recruitingAggregatedJobsTable.raw,
        fetchedAt:      recruitingAggregatedJobsTable.fetchedAt,
      })
      .from(recruitingSavedJobsTable)
      .innerJoin(
        recruitingAggregatedJobsTable,
        eq(recruitingSavedJobsTable.aggJobId, recruitingAggregatedJobsTable.id),
      )
      .where(eq(recruitingSavedJobsTable.ownerKey, owner))
      .orderBy(desc(recruitingSavedJobsTable.savedAt));
    return res.json({ ok: true, count: rows.length, savedJobs: rows });
  } catch (err: any) {
    console.error("[saved-jobs] list failed:", err);
    return res.status(500).json({ error: "list_failed", message: err?.message ?? "unknown" });
  }
});

// ── POST /recruiting/saved-jobs ────────────────────────────────────────────
router.post("/recruiting/saved-jobs", async (req: Request, res: Response) => {
  const owner = ownerOf(req);
  if (!owner) return res.status(401).json({ error: "auth_required" });
  const aggJobIdRaw = (req.body ?? {}).aggJobId;
  const aggJobId = Number(aggJobIdRaw);
  if (!Number.isFinite(aggJobId) || aggJobId <= 0) {
    return res.status(400).json({ error: "invalid_agg_job_id" });
  }
  const notesRaw = (req.body ?? {}).notes;
  const notes = typeof notesRaw === "string" && notesRaw.trim().length > 0
    ? notesRaw.trim().slice(0, 2000)
    : null;
  try {
    // Confirm the aggregated job exists before bookmarking — keeps the
    // FK error surface clean (400 vs 500) and avoids silently letting a
    // stale client save a deleted row.
    const [exists] = await db
      .select({ id: recruitingAggregatedJobsTable.id })
      .from(recruitingAggregatedJobsTable)
      .where(eq(recruitingAggregatedJobsTable.id, aggJobId))
      .limit(1);
    if (!exists) return res.status(404).json({ error: "job_not_found" });
    const inserted = await db
      .insert(recruitingSavedJobsTable)
      .values({ ownerKey: owner, aggJobId, notes })
      .onConflictDoNothing({ target: [recruitingSavedJobsTable.ownerKey, recruitingSavedJobsTable.aggJobId] })
      .returning({ id: recruitingSavedJobsTable.id, savedAt: recruitingSavedJobsTable.savedAt });
    const wasNew = inserted.length > 0;
    return res.json({ ok: true, saved: true, alreadySaved: !wasNew, aggJobId });
  } catch (err: any) {
    console.error("[saved-jobs] save failed:", err);
    return res.status(500).json({ error: "save_failed", message: err?.message ?? "unknown" });
  }
});

// ── DELETE /recruiting/saved-jobs/:aggJobId ────────────────────────────────
router.delete("/recruiting/saved-jobs/:aggJobId", async (req: Request, res: Response) => {
  const owner = ownerOf(req);
  if (!owner) return res.status(401).json({ error: "auth_required" });
  const aggJobId = Number(req.params.aggJobId);
  if (!Number.isFinite(aggJobId) || aggJobId <= 0) {
    return res.status(400).json({ error: "invalid_agg_job_id" });
  }
  try {
    const result = await db
      .delete(recruitingSavedJobsTable)
      .where(and(
        eq(recruitingSavedJobsTable.ownerKey, owner),
        eq(recruitingSavedJobsTable.aggJobId, aggJobId),
      ))
      .returning({ id: recruitingSavedJobsTable.id });
    return res.json({ ok: true, deleted: result.length, aggJobId });
  } catch (err: any) {
    console.error("[saved-jobs] delete failed:", err);
    return res.status(500).json({ error: "delete_failed", message: err?.message ?? "unknown" });
  }
});

// ── POST /recruiting/saved-jobs/:aggJobId/email ────────────────────────────
// One-shot "email me this job" — sends a plain summary + apply link to the
// owner's verified email. Guests (no verified email) get 403 so we don't
// burn the Gmail outbound channel on a session UUID with no inbox.
router.post("/recruiting/saved-jobs/:aggJobId/email", async (req: Request, res: Response) => {
  const owner = ownerOf(req);
  if (!owner) return res.status(401).json({ error: "auth_required" });
  if (!isVerifiedEmail(owner)) {
    return res.status(403).json({ error: "verified_email_required", message: "Sign in with a verified email to receive job notifications." });
  }
  if (!isGmailSendConfigured()) {
    return res.status(503).json({ error: "gmail_not_configured" });
  }
  const aggJobId = Number(req.params.aggJobId);
  if (!Number.isFinite(aggJobId) || aggJobId <= 0) {
    return res.status(400).json({ error: "invalid_agg_job_id" });
  }
  try {
    const [job] = await db
      .select()
      .from(recruitingAggregatedJobsTable)
      .where(eq(recruitingAggregatedJobsTable.id, aggJobId))
      .limit(1);
    if (!job) return res.status(404).json({ error: "job_not_found" });
    const subject = `Saved job — ${job.title}${job.companyName ? ` @ ${job.companyName}` : ""}`;
    const meta = [job.companyName, job.department, job.location, job.workType].filter(Boolean).join(" · ");
    // Salary lives in the upstream `raw` blob — the GET routes normalize
    // it client-side. Pull the common fields here best-effort; absent
    // values just collapse the line.
    const rawAny: any = job.raw ?? {};
    const sMin = rawAny.salaryMin ?? rawAny.salary_min ?? null;
    const sMax = rawAny.salaryMax ?? rawAny.salary_max ?? null;
    const sCur = rawAny.salaryCurrency ?? rawAny.salary_currency ?? "USD";
    const sPer = rawAny.salaryPeriod ?? rawAny.salary_period ?? "year";
    const salary = (sMin || sMax)
      ? `Reported compensation: ${sMin ?? "?"}–${sMax ?? "?"} ${sCur}${sPer === "hour" ? "/hr" : "/yr"}`
      : "";
    const desc = String(job.description ?? "").slice(0, 1200);
    const lines = [
      job.title,
      meta,
      salary,
      "",
      job.applyUrl ? `Apply: ${job.applyUrl}` : "",
      "",
      desc ? `— Posting excerpt —\n${desc}` : "",
      "",
      `Source: ${String(job.source ?? "").toUpperCase()}${job.boardToken ? ` / ${job.boardToken}` : ""}`,
      `Saved from kojie.works/talent-scout · Worthy Lattice™`,
    ].filter(Boolean);
    const text = lines.join("\n");
    const html = `<div style="font-family:system-ui,sans-serif;line-height:1.5;color:#111">
      <h2 style="margin:0 0 4px">${escapeHtml(job.title ?? "")}</h2>
      <div style="color:#666;font-size:13px;margin-bottom:8px">${escapeHtml(meta)}</div>
      ${salary ? `<div style="font-family:ui-monospace,monospace;font-size:12px;color:#0a7;margin-bottom:8px">${escapeHtml(salary)}</div>` : ""}
      ${job.applyUrl ? `<p><a href="${escapeAttr(job.applyUrl)}" style="display:inline-block;background:#0066cc;color:#fff;padding:8px 14px;border-radius:6px;text-decoration:none">Apply</a></p>` : ""}
      ${desc ? `<pre style="white-space:pre-wrap;font-family:inherit;font-size:13px;color:#333;background:#f6f6f6;padding:12px;border-radius:6px">${escapeHtml(desc)}</pre>` : ""}
      <p style="color:#888;font-size:11px;margin-top:16px">Source: ${escapeHtml(String(job.source ?? "").toUpperCase())}${job.boardToken ? ` / ${escapeHtml(job.boardToken)}` : ""} · Saved from kojie.works/talent-scout — Worthy Lattice™</p>
    </div>`;
    const result = await sendGmail({
      to: owner,
      subject,
      text,
      html,
      fromName: "Kojie Talent Scout",
    });
    return res.json({ ok: true, sentTo: owner, messageId: result.messageId });
  } catch (err: any) {
    console.error("[saved-jobs] email failed:", err);
    return res.status(502).json({ error: "email_failed", message: err?.message ?? "unknown" });
  }
});

function escapeHtml(s: string): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
function escapeAttr(s: string): string {
  return escapeHtml(s);
}

export default router;
