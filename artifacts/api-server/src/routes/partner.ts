/**
 * Partner integration — gpcybersecurity.com careers bridge.
 *
 * Mounted at /api/partner and /api-server/api/partner.
 * Gated by `requireParentOrigin` + `requireApiKey` at mount time (same
 * posture as /api/agents — every endpoint below assumes both have passed).
 *
 * Surface:
 *   GET    /api/partner/health
 *     Lightweight "your key works" ping. No DB read.
 *
 *   GET    /api/partner/careers
 *     Returns Kojie's own job postings (recruiting_jobs) that are open AND
 *     admin-approved, in the canonical partner shape. Optional ?location=
 *     filter against the curated RECRUITING_LOCATIONS whitelist
 *     (recruiting-public.ts) so the parent platform can render per-region
 *     pages without duplicating that list.
 *
 *   POST   /api/partner/careers
 *     Push a single job from gpcybersecurity.com into Kojie's aggregated
 *     job feed. Upserts by (source='partner-gpcs', boardToken='gpcybersecurity',
 *     externalId) so re-pushing an existing job updates it in place.
 *
 *   DELETE /api/partner/careers/:externalId
 *     Retract a previously-pushed job. Idempotent — 404 if it wasn't there.
 *
 * Why a dedicated router (rather than reusing /api/recruiting/careers/public):
 *   • Auth: this surface is api-key gated; public/careers is anonymous.
 *   • Shape: this returns full description + requirements; public/careers
 *     omits them (the public page renders apply-links only).
 *   • Direction: this supports PUSH; public/careers is read-only.
 *   • Stability: this is a versioned partner contract — changes to the
 *     internal public/careers shape can't break the parent platform.
 */

import { Router, type IRouter, type Request, type Response } from "express";
import { and, desc, eq, or } from "drizzle-orm";
import {
  db,
  auditLogsTable,
  recruitingJobsTable,
  recruitingAggregatedJobsTable,
} from "@workspace/db";
import { RECRUITING_LOCATIONS } from "./recruiting-public.js";

// ── Audit helpers (mirror routes/agents.ts) ────────────────────────────────
// Generic auditMiddleware records the request envelope, but partner mutations
// need structured metadata (externalId, source token, before/after outcome,
// caller identity) so we can replay a partner's push/delete history.

function callerIdentity(req: Request) {
  return {
    ip: req.ip ?? req.socket?.remoteAddress ?? null,
    forwardedRaw: (req.headers["x-forwarded-for"] as string) ?? null,
    origin: (req.headers["origin"] as string) ?? null,
    ua: (req.headers["user-agent"] as string)?.slice(0, 200) ?? null,
  };
}

async function auditPartnerEvent(
  eventType: string,
  req: Request,
  statusCode: number,
  metadata: Record<string, unknown>,
): Promise<void> {
  try {
    await db.insert(auditLogsTable).values({
      eventType,
      userEmail: null,
      ipAddress: callerIdentity(req).ip,
      userAgent: (req.headers["user-agent"] as string) ?? null,
      method: req.method,
      path: req.path,
      statusCode,
      latencyMs: null,
      metadata: metadata as any,
    });
  } catch {
    /* never throw from audit */
  }
}

const router: IRouter = Router();

// Stable source tokens. The unique index on
// recruiting_aggregated_jobs(source, board_token, external_id) means these
// values are part of the partner contract — changing them would orphan
// every previously-pushed job. If we ever add a second partner (Linear,
// Sovereign144, etc.) it gets its own pair of tokens, not new values here.
const PARTNER_SOURCE = "partner-gpcs";
const PARTNER_BOARD_TOKEN = "gpcybersecurity";

// Soft caps so a misbehaving partner can't blow up our DB row size.
const FIELD_CAPS = {
  externalId:  200,
  title:       300,
  location:    300,
  department:  200,
  workType:    80,
  applyUrl:    2000,
  description: 50_000,
  companyName: 300,
} as const;

// ── Validators (plain — avoids dragging zod into a single-file route) ──────

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

function clampString(v: unknown, max: number): string | null {
  if (v == null) return null;
  if (typeof v !== "string") return null;
  const t = v.trim();
  if (!t) return null;
  return t.length > max ? t.slice(0, max) : t;
}

function parseIsoDate(v: unknown): Date | null {
  if (typeof v !== "string") return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

// externalId is a URL path segment — keep it slug-safe so DELETE routing
// can't be fooled by encoded slashes / dots / spaces.
const EXTERNAL_ID_RE = /^[A-Za-z0-9._:-]{1,200}$/;
function isValidExternalId(v: unknown): v is string {
  return typeof v === "string" && EXTERNAL_ID_RE.test(v);
}

// ── GET /health ────────────────────────────────────────────────────────────

router.get("/health", (_req: Request, res: Response) => {
  res.json({
    ok: true,
    service: "kojie-partner-bridge",
    ts: new Date().toISOString(),
    contract: "v1",
  });
});

// ── GET /careers ────────────────────────────────────────────────────────────
// Returns Kojie's published, approved postings. The parent platform calls
// this on a schedule (e.g. every 15min) to refresh their careers cache.

router.get("/careers", async (req: Request, res: Response) => {
  try {
    const requested = typeof req.query.location === "string"
      ? req.query.location.toLowerCase().trim()
      : null;
    const locationEntry = requested
      ? RECRUITING_LOCATIONS.find((l) => l.id === requested) ?? null
      : null;
    if (requested && !locationEntry) {
      return res.status(400).json({
        error: "unknown_location",
        message: `Unknown location id "${requested}".`,
        allowed: RECRUITING_LOCATIONS.map((l) => l.id),
      });
    }

    // Match the public/careers filter exactly — and crucially push the
    // status predicate into SQL BEFORE the LIMIT, otherwise a backlog of
    // approved-but-closed/draft jobs can starve open ones out of the top 500
    // (architect-flagged). Mirrors recruiting-public.ts:111-118 verbatim.
    const rows = await db
      .select()
      .from(recruitingJobsTable)
      .where(and(
        eq(recruitingJobsTable.moderationStatus, "approved"),
        or(
          eq(recruitingJobsTable.status, "open"),
          eq(recruitingJobsTable.status, "published"),
        ),
      ))
      .orderBy(desc(recruitingJobsTable.updatedAt))
      .limit(500);

    const filtered = locationEntry
      ? rows.filter((j) => {
          const loc = (j.location ?? "").toLowerCase();
          return locationEntry.tokens.some((t) => loc.includes(t));
        })
      : rows;

    const jobs = filtered.map((j) => ({
      id:           String(j.id),
      title:        j.title,
      department:   j.department,
      location:     j.location,
      workType:     j.workType,
      employmentType: j.employmentType,
      description:  j.description,
      requirements: j.requirements,
      compensation: (j.compensationMin || j.compensationMax)
        ? { min: j.compensationMin, max: j.compensationMax, currency: "USD" }
        : null,
      applyUrl:     j.applyUrl,
      postedAt:     j.createdAt.toISOString(),
      updatedAt:    j.updatedAt.toISOString(),
    }));

    return res.json({
      contract: "v1",
      generatedAt: new Date().toISOString(),
      locationFilter: locationEntry ? locationEntry.id : null,
      count: jobs.length,
      jobs,
    });
  } catch (err: any) {
    console.error("[partner/careers] list failed:", err);
    return res.status(500).json({ error: "list_failed" });
  }
});

// ── POST /careers ──────────────────────────────────────────────────────────
// Upsert a job pushed from the parent platform. The parent owns the
// externalId; we never reassign it. Body shape:
//   {
//     externalId:  string (required, slug-safe, ≤200 chars)
//     title:       string (required, ≤300)
//     applyUrl:    string (required, ≤2000)
//     location?:   string (≤300)
//     department?: string (≤200)
//     workType?:   string (≤80)   — "remote" | "onsite" | "hybrid" etc.
//     description?: string (≤50k)
//     companyName?: string (≤300) — defaults to "Guardian Posse Cybersecurity"
//     postedAt?:   ISO 8601 string
//   }

router.post("/careers", async (req: Request, res: Response) => {
  const body = req.body ?? {};

  const externalId = isValidExternalId(body.externalId) ? body.externalId : null;
  const title      = isNonEmptyString(body.title)    ? clampString(body.title,    FIELD_CAPS.title)    : null;
  const applyUrl   = isNonEmptyString(body.applyUrl) ? clampString(body.applyUrl, FIELD_CAPS.applyUrl) : null;

  const missing: string[] = [];
  if (!externalId) missing.push("externalId (slug-safe [A-Za-z0-9._:-], ≤200 chars)");
  if (!title)      missing.push("title (non-empty string)");
  if (!applyUrl)   missing.push("applyUrl (non-empty string)");
  if (missing.length > 0) {
    await auditPartnerEvent("partner_careers_upsert_rejected", req, 400, {
      reason: "missing_or_invalid_fields",
      missing,
      externalIdRaw: typeof body.externalId === "string" ? body.externalId.slice(0, 200) : null,
    });
    return res.status(400).json({ error: "missing_or_invalid_fields", missing });
  }

  // applyUrl must be http(s) — never pipe javascript:, data:, or relative
  // URLs into the public careers feed where they'd render as click targets.
  try {
    const u = new URL(applyUrl!);
    if (u.protocol !== "http:" && u.protocol !== "https:") {
      await auditPartnerEvent("partner_careers_upsert_rejected", req, 400, {
        reason: "invalid_apply_url_protocol", externalId, protocol: u.protocol,
      });
      return res.status(400).json({ error: "invalid_apply_url", message: "applyUrl must be http(s)." });
    }
  } catch {
    await auditPartnerEvent("partner_careers_upsert_rejected", req, 400, {
      reason: "invalid_apply_url_parse", externalId,
    });
    return res.status(400).json({ error: "invalid_apply_url", message: "applyUrl must be a valid absolute URL." });
  }

  const row = {
    source:      PARTNER_SOURCE,
    boardToken:  PARTNER_BOARD_TOKEN,
    externalId:  externalId!,
    title:       title!,
    department:  clampString(body.department,  FIELD_CAPS.department),
    location:    clampString(body.location,    FIELD_CAPS.location),
    workType:    clampString(body.workType,    FIELD_CAPS.workType),
    applyUrl:    applyUrl!,
    description: clampString(body.description, FIELD_CAPS.description),
    companyName: clampString(body.companyName, FIELD_CAPS.companyName) ?? "Guardian Posse Cybersecurity",
    raw:         body, // keep the original payload for audit / re-parse
    postedAt:    parseIsoDate(body.postedAt),
    fetchedAt:   new Date(),
  };

  try {
    // Upsert on the unique index. ON CONFLICT updates every mutable field;
    // we leave `fetchedAt` in the update set so the parent platform can use
    // it as a "last pushed" indicator.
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
          title:       row.title,
          department:  row.department,
          location:    row.location,
          workType:    row.workType,
          applyUrl:    row.applyUrl,
          description: row.description,
          companyName: row.companyName,
          raw:         row.raw,
          postedAt:    row.postedAt,
          fetchedAt:   row.fetchedAt,
        },
      })
      .returning({ id: recruitingAggregatedJobsTable.id });

    const id = result[0]?.id ?? null;
    await auditPartnerEvent("partner_careers_upsert", req, 200, {
      id, externalId: row.externalId, source: PARTNER_SOURCE, boardToken: PARTNER_BOARD_TOKEN,
      title: row.title, location: row.location, applyUrl: row.applyUrl,
    });
    return res.status(200).json({
      ok: true,
      id,
      externalId: row.externalId,
      source: PARTNER_SOURCE,
      boardToken: PARTNER_BOARD_TOKEN,
    });
  } catch (err: any) {
    console.error("[partner/careers] upsert failed:", err);
    await auditPartnerEvent("partner_careers_upsert_error", req, 500, {
      externalId: row.externalId, source: PARTNER_SOURCE, boardToken: PARTNER_BOARD_TOKEN,
      error: err?.message ?? String(err),
    });
    return res.status(500).json({ error: "upsert_failed", message: err?.message ?? "unknown" });
  }
});

// ── DELETE /careers/:externalId ────────────────────────────────────────────
// Retract a previously-pushed job. Idempotent: 200 with deleted=0 if the
// job was already gone (so the parent platform can replay a backlog of
// deletions without special-casing 404s).

router.delete("/careers/:externalId", async (req: Request, res: Response) => {
  const externalId = req.params.externalId;
  if (!isValidExternalId(externalId)) {
    await auditPartnerEvent("partner_careers_delete_rejected", req, 400, {
      reason: "invalid_external_id",
      externalIdRaw: String(externalId ?? "").slice(0, 200),
    });
    return res.status(400).json({
      error: "invalid_external_id",
      message: "externalId must match [A-Za-z0-9._:-]{1,200}.",
    });
  }

  try {
    const result = await db
      .delete(recruitingAggregatedJobsTable)
      .where(and(
        eq(recruitingAggregatedJobsTable.source,     PARTNER_SOURCE),
        eq(recruitingAggregatedJobsTable.boardToken, PARTNER_BOARD_TOKEN),
        eq(recruitingAggregatedJobsTable.externalId, externalId),
      ))
      .returning({ id: recruitingAggregatedJobsTable.id });

    await auditPartnerEvent("partner_careers_delete", req, 200, {
      externalId, source: PARTNER_SOURCE, boardToken: PARTNER_BOARD_TOKEN,
      deleted: result.length, deletedIds: result.map((r) => r.id),
    });
    return res.status(200).json({
      ok: true,
      deleted: result.length,
      externalId,
    });
  } catch (err: any) {
    console.error("[partner/careers] delete failed:", err);
    await auditPartnerEvent("partner_careers_delete_error", req, 500, {
      externalId, source: PARTNER_SOURCE, boardToken: PARTNER_BOARD_TOKEN,
      error: err?.message ?? String(err),
    });
    return res.status(500).json({ error: "delete_failed", message: err?.message ?? "unknown" });
  }
});

export default router;
