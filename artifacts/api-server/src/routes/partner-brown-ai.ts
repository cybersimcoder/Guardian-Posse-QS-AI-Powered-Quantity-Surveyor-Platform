// ─────────────────────────────────────────────────────────────────────────────
//  Brown AI — featured partner + manual job-board entries.
//
//  Brown AI's curriculum page is a static HTML site served at a custom IP.
//  Roles are manually curated by an operator (same admin-form pattern as
//  partner-bfs so the Jobs and Scouts cards share the same view model).
//
//  Surface:
//    GET    /api/recruiting/partner-brown-ai/featured         (public)
//      Returns { partner, jobs[] } — the card metadata + every Brown AI row.
//
//    POST   /api/recruiting/partner-brown-ai/jobs             (admin)
//      Upsert one Brown AI job. Body shape mirrors partner-bfs.ts.
//
//    DELETE /api/recruiting/partner-brown-ai/jobs/:externalId (admin)
//      Idempotent remove. 200 with deleted=0 if it was already gone.
// ─────────────────────────────────────────────────────────────────────────────

import { Router, type IRouter, type Request, type Response } from "express";
import { and, desc, eq } from "drizzle-orm";
import { db, recruitingAggregatedJobsTable } from "@workspace/db";
import { requireAuth, requireAdmin } from "../middleware/security.js";

const PARTNER_SOURCE      = "partner-brown-ai";
const PARTNER_BOARD_TOKEN = "brownai";
const PARTNER_COMPANY_NAME = "Brown AI";
const PARTNER_CAREERS_URL  = "http://72.62.82.129/brown-ai/fde-training/";
const PARTNER_WEBSITE      = "http://72.62.82.129/brown-ai/";

const FEATURED = {
  source:      PARTNER_SOURCE,
  boardToken:  PARTNER_BOARD_TOKEN,
  companyName: PARTNER_COMPANY_NAME,
  website:     PARTNER_WEBSITE,
  careersUrl:  PARTNER_CAREERS_URL,
  tagline:     "AI Forward Deployed Engineering — from zero to production-ready agent.",
  description:
    "Brown AI trains and places AI Forward Deployed Engineers (FDEs) — practitioners " +
    "who embed inside client teams to design, harden, and ship production agent systems. " +
    "The 30-day curriculum covers agent architecture, prompt engineering, evals, enterprise " +
    "integration (NetSuite · Salesforce · SAP), and value documentation. Based on the " +
    "Greg Isenberg × Vas (Varick Agents) methodology.",
};

const FIELD_CAPS = {
  title: 300, department: 200, location: 300, workType: 80,
  applyUrl: 2000, description: 50_000, companyName: 300,
} as const;

const EXTERNAL_ID_RE = /^[A-Za-z0-9._:-]{1,200}$/;

function clamp(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  if (!t) return null;
  return t.length > max ? t.slice(0, max) : t;
}
function nonEmpty(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}
function parseIso(v: unknown): Date | null {
  if (typeof v !== "string") return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

const router: IRouter = Router();

// ── GET /featured — public ─────────────────────────────────────────────────
router.get("/recruiting/partner-brown-ai/featured", async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(recruitingAggregatedJobsTable)
      .where(and(
        eq(recruitingAggregatedJobsTable.source, PARTNER_SOURCE),
        eq(recruitingAggregatedJobsTable.boardToken, PARTNER_BOARD_TOKEN),
      ))
      .orderBy(desc(recruitingAggregatedJobsTable.fetchedAt))
      .limit(200);
    const jobs = rows.map((j) => ({
      id:          j.id,
      externalId:  j.externalId,
      title:       j.title,
      department:  j.department,
      location:    j.location,
      workType:    j.workType,
      applyUrl:    j.applyUrl,
      description: j.description,
      companyName: j.companyName,
      source:      j.source,
      boardToken:  j.boardToken,
      postedAt:    j.postedAt ? j.postedAt.toISOString() : null,
      fetchedAt:   j.fetchedAt.toISOString(),
    }));
    res.json({ partner: FEATURED, jobs, count: jobs.length });
  } catch (err: any) {
    console.error("[partner-brown-ai/featured] list failed:", err);
    res.status(500).json({ error: "list_failed", message: err?.message ?? "unknown" });
  }
});

// ── POST /jobs — admin upsert ──────────────────────────────────────────────
router.post(
  "/recruiting/partner-brown-ai/jobs",
  requireAuth,
  requireAdmin,
  async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const externalId = typeof body.externalId === "string" && EXTERNAL_ID_RE.test(body.externalId)
      ? body.externalId
      : null;
    const title    = nonEmpty(body.title)    ? clamp(body.title,    FIELD_CAPS.title)    : null;
    const applyUrl = nonEmpty(body.applyUrl) ? clamp(body.applyUrl, FIELD_CAPS.applyUrl) : null;

    const missing: string[] = [];
    if (!externalId) missing.push("externalId (slug-safe [A-Za-z0-9._:-], ≤200 chars)");
    if (!title)      missing.push("title");
    if (!applyUrl)   missing.push("applyUrl");
    if (missing.length > 0) {
      return res.status(400).json({ error: "missing_or_invalid_fields", missing });
    }

    try {
      const u = new URL(applyUrl!);
      if (u.protocol !== "http:" && u.protocol !== "https:") {
        return res.status(400).json({ error: "invalid_apply_url", message: "applyUrl must be http(s)." });
      }
    } catch {
      return res.status(400).json({ error: "invalid_apply_url", message: "applyUrl must be a valid absolute URL." });
    }

    const row = {
      source:      PARTNER_SOURCE,
      boardToken:  PARTNER_BOARD_TOKEN,
      externalId:  externalId!,
      title:       title!,
      department:  clamp(body.department,  FIELD_CAPS.department),
      location:    clamp(body.location,    FIELD_CAPS.location),
      workType:    clamp(body.workType,    FIELD_CAPS.workType),
      applyUrl:    applyUrl!,
      description: clamp(body.description, FIELD_CAPS.description),
      companyName: clamp(body.companyName, FIELD_CAPS.companyName) ?? PARTNER_COMPANY_NAME,
      raw:         body,
      postedAt:    parseIso(body.postedAt),
      fetchedAt:   new Date(),
    };

    try {
      const result = await db
        .insert(recruitingAggregatedJobsTable)
        .values(row)
        .onConflictDoUpdate({
          target: [
            recruitingAggregatedJobsTable.source,
            recruitingAggregatedJobsTable.boardToken,
            recruitingAggregatedJobsTable.externalId,
          ],
          set: {
            title:       row.title,       department: row.department,
            location:    row.location,    workType:   row.workType,
            applyUrl:    row.applyUrl,    description: row.description,
            companyName: row.companyName, raw:        row.raw,
            postedAt:    row.postedAt,    fetchedAt:  row.fetchedAt,
          },
        })
        .returning({ id: recruitingAggregatedJobsTable.id });
      return res.json({
        ok: true, id: result[0]?.id ?? null, externalId: row.externalId,
        source: PARTNER_SOURCE, boardToken: PARTNER_BOARD_TOKEN,
      });
    } catch (err: any) {
      console.error("[partner-brown-ai/jobs] upsert failed:", err);
      return res.status(500).json({ error: "upsert_failed", message: err?.message ?? "unknown" });
    }
  },
);

// ── DELETE /jobs/:externalId — admin ───────────────────────────────────────
router.delete(
  "/recruiting/partner-brown-ai/jobs/:externalId",
  requireAuth,
  requireAdmin,
  async (req: Request, res: Response) => {
    const externalId = String(req.params.externalId ?? "");
    if (!EXTERNAL_ID_RE.test(externalId)) {
      return res.status(400).json({ error: "invalid_external_id" });
    }
    try {
      const result = await db
        .delete(recruitingAggregatedJobsTable)
        .where(and(
          eq(recruitingAggregatedJobsTable.source, PARTNER_SOURCE),
          eq(recruitingAggregatedJobsTable.boardToken, PARTNER_BOARD_TOKEN),
          eq(recruitingAggregatedJobsTable.externalId, externalId),
        ))
        .returning({ id: recruitingAggregatedJobsTable.id });
      return res.json({ ok: true, deleted: result.length, externalId });
    } catch (err: any) {
      console.error("[partner-brown-ai/jobs] delete failed:", err);
      return res.status(500).json({ error: "delete_failed", message: err?.message ?? "unknown" });
    }
  },
);

export default router;
