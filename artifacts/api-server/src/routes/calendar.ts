import { Router } from "express";
import { db } from "@workspace/db";
import {
  calendarEventsTable,
  progressClaimsTable,
  ncrEventsTable,
  photoSetsTable,
  marssimSurveysTable,
  projectsTable,
} from "@workspace/db";
import { eq, and, gte, lte, sql, inArray } from "drizzle-orm";

const router = Router();

// ── Aggregated calendar events for a month ─────────────────────────────────────
// Returns stored events + auto-derived events from existing tables.
// Pass ?year=2026&month=3 (1-indexed). Omit to get the current month.
// Pass ?projectId=1 to filter to a single project (omit for all projects).
router.get("/calendar/events", async (req, res) => {
  try {
    const today = new Date();
    const year = parseInt(req.query.year as string) || today.getFullYear();
    const month = parseInt(req.query.month as string) || today.getMonth() + 1;
    const projectIdFilter = req.query.projectId ? parseInt(req.query.projectId as string) : null;

    // Build date range for the month (padded ±1 week for multi-day events bleeding in)
    const rangeStart = new Date(year, month - 2, 22); // ~1 week before month start
    const rangeEnd = new Date(year, month, 7);         // ~1 week after month end
    const rangeStartStr = rangeStart.toISOString().split("T")[0];
    const rangeEndStr = rangeEnd.toISOString().split("T")[0];

    // Load all projects for labels
    const projects = await db.select({ id: projectsTable.id, name: projectsTable.name }).from(projectsTable);
    const projectMap = Object.fromEntries(projects.map(p => [p.id, p.name]));

    const pFilter = projectIdFilter;

    // 1. Stored calendar events (document-extracted + manual)
    const storedEvents = await db.select().from(calendarEventsTable).where(
      and(
        gte(calendarEventsTable.date, rangeStartStr),
        lte(calendarEventsTable.date, rangeEndStr),
        ...(pFilter ? [eq(calendarEventsTable.projectId, pFilter)] : []),
      )
    );

    // 2. Auto-derive from progress claims
    const claimsQ = db.select().from(progressClaimsTable).where(
      and(
        gte(progressClaimsTable.periodEnd, rangeStartStr),
        lte(progressClaimsTable.periodStart, rangeEndStr),
        ...(pFilter ? [eq(progressClaimsTable.projectId, pFilter)] : []),
      )
    );

    // 3. Auto-derive from NCR events — filter by date range in SQL
    const ncrQ = db.select().from(ncrEventsTable).where(
      and(
        gte(sql`${ncrEventsTable.createdAt}::date`, rangeStartStr),
        lte(sql`${ncrEventsTable.createdAt}::date`, rangeEndStr),
        ...(pFilter ? [eq(ncrEventsTable.projectId, pFilter)] : []),
      )
    );

    // 4. Auto-derive from photo sessions
    const photoQ = db.select().from(photoSetsTable).where(
      and(
        gte(photoSetsTable.captureDate, rangeStartStr),
        lte(photoSetsTable.captureDate, rangeEndStr),
        ...(pFilter ? [eq(photoSetsTable.projectId, pFilter)] : []),
      )
    );

    // 5. Auto-derive from MARSSIM surveys — filter by date range in SQL
    const surveysQ = db.select().from(marssimSurveysTable).where(
      and(
        gte(sql`${marssimSurveysTable.createdAt}::date`, rangeStartStr),
        lte(sql`${marssimSurveysTable.createdAt}::date`, rangeEndStr),
        ...(pFilter ? [eq(marssimSurveysTable.projectId, pFilter)] : []),
      )
    );

    const [claims, ncr, photos, surveys] = await Promise.all([claimsQ, ncrQ, photoQ, surveysQ]);

    interface CalendarEventOut {
      id: string;
      type: string;
      date: string;
      endDate?: string | null;
      title: string;
      projectId?: number | null;
      projectName?: string;
      notes?: string | null;
      sourceDocument?: string | null;
      status?: string;
      value?: number;
      stored: boolean;
    }

    const events: CalendarEventOut[] = [];

    // Stored events
    for (const e of storedEvents) {
      events.push({
        id: `stored-${e.id}`,
        type: e.type,
        date: e.date,
        endDate: e.endDate,
        title: e.title,
        projectId: e.projectId,
        projectName: e.projectId ? projectMap[e.projectId] : undefined,
        notes: e.notes,
        sourceDocument: e.sourceDocument,
        stored: true,
      });
    }

    // Claims → two events: period-start and period-end
    for (const c of claims) {
      const proj = projectMap[c.projectId] ?? `Project ${c.projectId}`;
      events.push({
        id: `claim-start-${c.id}`,
        type: "claim",
        date: c.periodStart,
        endDate: c.periodEnd,
        title: `Claim #${c.claimNumber} starts — ${proj}`,
        projectId: c.projectId,
        projectName: proj,
        status: c.status,
        value: c.totalValue,
        stored: false,
      });
      events.push({
        id: `claim-end-${c.id}`,
        type: "claim-end",
        date: c.periodEnd,
        title: `Claim #${c.claimNumber} due (${c.status}) — ${proj}`,
        projectId: c.projectId,
        projectName: proj,
        status: c.status,
        value: c.totalValue,
        stored: false,
      });
    }

    // NCR events — filter to range
    for (const n of ncr) {
      const d = n.createdAt.toISOString().split("T")[0];
      if (d < rangeStartStr || d > rangeEndStr) continue;
      const proj = projectMap[n.projectId] ?? `Project ${n.projectId}`;
      events.push({
        id: `ncr-${n.id}`,
        type: "ncr",
        date: d,
        title: `NCR — ${n.unitName} (${n.status}) — ${proj}`,
        projectId: n.projectId,
        projectName: proj,
        status: n.status,
        stored: false,
      });
    }

    // Photo sessions
    for (const p of photos) {
      if (!p.captureDate) continue;
      const proj = projectMap[p.projectId] ?? `Project ${p.projectId}`;
      events.push({
        id: `photo-${p.id}`,
        type: "photo",
        date: p.captureDate,
        title: `Photo session — ${p.photoCount} photos${p.floor ? ` · Fl ${p.floor}` : ""} — ${proj}`,
        projectId: p.projectId,
        projectName: proj,
        stored: false,
      });
    }

    // MARSSIM survey created/updated dates
    for (const s of surveys) {
      const d = s.createdAt.toISOString().split("T")[0];
      if (d < rangeStartStr || d > rangeEndStr) continue;
      const proj = projectMap[s.projectId] ?? `Project ${s.projectId}`;
      events.push({
        id: `survey-${s.id}`,
        type: "survey",
        date: d,
        title: `Survey created: ${s.surveyName} — ${proj}`,
        projectId: s.projectId,
        projectName: proj,
        status: s.status,
        stored: false,
      });
    }

    // Sort by date
    events.sort((a, b) => a.date.localeCompare(b.date));

    return res.json({ year, month, projectId: projectIdFilter, events });
  } catch (err) {
    console.error("[Calendar]", err);
    return res.status(500).json({ error: "Failed to load calendar events" });
  }
});

// ── Create a manual calendar event ─────────────────────────────────────────────
router.post("/calendar/events", async (req, res) => {
  try {
    const { projectId, title, date, endDate, type, notes } = req.body;
    if (!title || !date) return res.status(400).json({ error: "title and date are required" });

    const [created] = await db.insert(calendarEventsTable).values({
      projectId: projectId ?? null,
      title,
      date,
      endDate: endDate ?? null,
      type: type ?? "manual",
      notes: notes ?? null,
    }).returning();

    return res.json(created);
  } catch (err) {
    console.error("[Calendar] create", err);
    return res.status(500).json({ error: "Failed to create event" });
  }
});

// ── Delete a stored calendar event ─────────────────────────────────────────────
router.delete("/calendar/events/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: "Invalid ID" });
    const [deleted] = await db.delete(calendarEventsTable).where(eq(calendarEventsTable.id, id)).returning();
    if (!deleted) return res.status(404).json({ error: "Not found" });
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ error: "Failed to delete event" });
  }
});

// ── Extract dates from Document Intelligence knowledge bank ──────────────────
// The client POSTs the knowledge bank entries (from localStorage / the parse response).
// This server finds meaningful date strings with context and stores them as events.
router.post("/calendar/extract-document", async (req, res) => {
  try {
    const { entries, projectId }: {
      entries: Array<{
        id: string;
        filename: string;
        fileType: string;
        extractedText?: string;
        keyFindings?: string[];
        milestoneList?: Array<{ name: string; date: string; status: string; code: string }>;
      }>;
      projectId?: number | null;
    } = req.body;

    if (!entries || !Array.isArray(entries) || entries.length === 0) {
      return res.status(400).json({ error: "entries array required" });
    }

    // Load existing events for these source documents to prevent duplicate insertion
    const sourceDocIds = entries.map(e => e.id).filter(Boolean);
    const existingEvents = sourceDocIds.length
      ? await db.select({ sourceDocumentId: calendarEventsTable.sourceDocumentId, date: calendarEventsTable.date })
          .from(calendarEventsTable)
          .where(inArray(calendarEventsTable.sourceDocumentId, sourceDocIds))
      : [];
    const existingKey = new Set(existingEvents.map(e => `${e.sourceDocumentId}|${e.date}`));

    const created: typeof calendarEventsTable.$inferSelect[] = [];

    for (const entry of entries) {
      // XER milestones (most reliable — already structured)
      if (entry.milestoneList && entry.milestoneList.length > 0) {
        for (const m of entry.milestoneList) {
          if (!m.date) continue;
          const d = normaliseDate(m.date);
          if (!d) continue;
          // Skip if already extracted from this document
          if (existingKey.has(`${entry.id}|${d}`)) continue;
          existingKey.add(`${entry.id}|${d}`);
          const [ev] = await db.insert(calendarEventsTable).values({
            projectId: projectId ?? null,
            title: m.name || `Milestone ${m.code}`,
            date: d,
            type: "milestone",
            notes: `Status: ${m.status ?? "unknown"} · Code: ${m.code ?? ""}`,
            sourceDocument: entry.filename,
            sourceDocumentId: entry.id,
          }).returning();
          created.push(ev);
        }
        continue;
      }

      // Generic text — extract dates with nearby keyword context
      const text = entry.extractedText ?? entry.keyFindings?.join(" ") ?? "";
      if (!text) continue;

      const datePattern = /\b(\d{4}[-\/]\d{2}[-\/]\d{2}|\d{1,2}[-\/]\d{1,2}[-\/]\d{4})\b/g;
      const contextWindow = 80;

      let match;
      const seen = new Set<string>();

      while ((match = datePattern.exec(text)) !== null) {
        const rawDate = match[1];
        const d = normaliseDate(rawDate);
        if (!d || seen.has(d)) continue;
        seen.add(d);
        // Skip if already extracted from this document on this date
        if (existingKey.has(`${entry.id}|${d}`)) continue;
        existingKey.add(`${entry.id}|${d}`);

        // Only keep dates within a plausible project range (2023–2030)
        const y = parseInt(d.slice(0, 4));
        if (y < 2023 || y > 2030) continue;

        // Grab context snippet
        const start = Math.max(0, match.index - contextWindow);
        const end = Math.min(text.length, match.index + rawDate.length + contextWindow);
        const snippet = text.slice(start, end).replace(/\s+/g, " ").trim();

        // Determine event type from context
        const lower = snippet.toLowerCase();
        const type = lower.match(/submit|dsar|regulatory|nrc|kdhe|licens|terminat/) ? "regulatory"
          : lower.match(/milestone|complet|finish|handover|closeout/) ? "milestone"
          : lower.match(/survey|inspect|scan|radiation|marssim|fss/) ? "survey"
          : "document";

        // Build a clean title from the context
        const title = buildTitle(snippet, rawDate, entry.filename);

        const [ev] = await db.insert(calendarEventsTable).values({
          projectId: projectId ?? null,
          title,
          date: d,
          type,
          notes: snippet.slice(0, 300),
          sourceDocument: entry.filename,
          sourceDocumentId: entry.id,
        }).returning();
        created.push(ev);
      }
    }

    return res.json({ extracted: created.length, events: created });
  } catch (err) {
    console.error("[Calendar] extract", err);
    return res.status(500).json({ error: "Failed to extract dates" });
  }
});

// ── Upcoming events (next 14 days) ─────────────────────────────────────────
// Pass ?projectId=1 to filter to a single project (omit for all projects).
router.get("/calendar/upcoming", async (req, res) => {
  try {
    const today = new Date();
    const in14 = new Date(today);
    in14.setDate(in14.getDate() + 14);
    const todayStr = today.toISOString().split("T")[0];
    const in14Str = in14.toISOString().split("T")[0];
    const projectIdFilter = req.query.projectId ? parseInt(req.query.projectId as string) : null;

    const storedQuery = projectIdFilter
      ? and(gte(calendarEventsTable.date, todayStr), lte(calendarEventsTable.date, in14Str), eq(calendarEventsTable.projectId, projectIdFilter))
      : and(gte(calendarEventsTable.date, todayStr), lte(calendarEventsTable.date, in14Str));

    const stored = await db.select().from(calendarEventsTable).where(storedQuery);

    const claimQuery = projectIdFilter
      ? and(gte(progressClaimsTable.periodEnd, todayStr), lte(progressClaimsTable.periodEnd, in14Str), eq(progressClaimsTable.projectId, projectIdFilter))
      : and(gte(progressClaimsTable.periodEnd, todayStr), lte(progressClaimsTable.periodEnd, in14Str));

    const claims = await db.select().from(progressClaimsTable).where(claimQuery);

    const photoQuery = projectIdFilter
      ? and(gte(photoSetsTable.captureDate, todayStr), lte(photoSetsTable.captureDate, in14Str), eq(photoSetsTable.projectId, projectIdFilter))
      : and(gte(photoSetsTable.captureDate, todayStr), lte(photoSetsTable.captureDate, in14Str));

    const photos = await db.select().from(photoSetsTable).where(photoQuery);

    const upcoming = [
      ...stored.map(e => ({ id: `stored-${e.id}`, type: e.type, date: e.date, title: e.title, projectId: e.projectId })),
      ...claims.map(c => ({ id: `claim-${c.id}`, type: "claim-end", date: c.periodEnd, title: `Claim #${c.claimNumber} due`, projectId: c.projectId })),
      ...photos.filter(p => p.captureDate).map(p => ({ id: `photo-${p.id}`, type: "photo", date: p.captureDate!, title: `Photo session — ${p.photoCount} photos`, projectId: p.projectId })),
    ].sort((a, b) => a.date.localeCompare(b.date));

    return res.json({ upcoming });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load upcoming events" });
  }
});

// ── Helpers ────────────────────────────────────────────────────────────────────
function normaliseDate(raw: string): string | null {
  const cleaned = raw.replace(/\//g, "-");
  // YYYY-MM-DD already
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) return cleaned;
  // MM-DD-YYYY or D-M-YYYY
  const parts = cleaned.split("-");
  if (parts.length === 3 && parts[2].length === 4) {
    const [m, d, y] = parts;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  return null;
}

function buildTitle(snippet: string, dateStr: string, filename: string): string {
  // Remove the date itself and trim
  const stripped = snippet.replace(dateStr, "").replace(/\s+/g, " ").trim();
  // Take the first ~60 chars as title
  const base = stripped.slice(0, 60).replace(/[^\w\s\-\.,:()]/g, "").trim();
  if (base.length > 8) return base;
  // Fallback
  const ext = filename.split(".").pop()?.toUpperCase() ?? "DOC";
  return `Date from ${ext}: ${dateStr}`;
}

export default router;
