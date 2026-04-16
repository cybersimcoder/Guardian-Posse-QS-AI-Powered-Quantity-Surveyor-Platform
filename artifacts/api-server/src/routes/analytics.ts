import { Router } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

const router = Router();

const ADMIN_KEY = process.env.ADMIN_KEY ?? null;
if (!ADMIN_KEY) {
  console.error("[analytics] CRITICAL: ADMIN_KEY env var not set — analytics routes will return 403.");
}

function requireAdmin(req: any, res: any): boolean {
  const key = req.headers["x-admin-key"] as string | undefined;
  if (!ADMIN_KEY || key !== ADMIN_KEY) {
    res.status(403).json({ error: "Forbidden" });
    return false;
  }
  return true;
}

/* ─── GET /admin/analytics/summary ──────────────────────────────────────────
 * Returns:
 *  - totalEvents: total calc_result events
 *  - uniqueTools: number of distinct tools used
 *  - uniqueVisitors: number of distinct IP addresses
 *  - last24h: events in last 24 hours
 *  - topTools: top 50 tools by event count (all time)
 *  - daily: daily event counts for last 30 days
 *  - byCategory: events grouped by category metadata field
 *  - recentActivity: last 20 events (tool + timestamp)
 * ──────────────────────────────────────────────────────────────────────────── */
router.get("/admin/analytics/summary", async (req, res) => {
  if (!requireAdmin(req, res)) return;

  try {
    // KPI totals
    const totalsResult = await db.execute(sql`
      SELECT
        COUNT(*)                                                     AS total_events,
        COUNT(DISTINCT metadata->>'tool')                            AS unique_tools,
        COUNT(DISTINCT ip_address)                                   AS unique_visitors,
        COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '24h') AS last_24h,
        COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '7d')  AS last_7d,
        COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '30d') AS last_30d
      FROM qs_audit_logs
      WHERE event_type = 'calc_result'
    `);
    const totals = (totalsResult as any).rows?.[0] ?? totalsResult[0] ?? {};

    // Top 50 tools by total usage
    const topToolsResult = await db.execute(sql`
      SELECT
        metadata->>'tool'    AS tool,
        metadata->>'category' AS category,
        COUNT(*)              AS count,
        COUNT(DISTINCT ip_address) AS unique_visitors,
        MAX(created_at)       AS last_seen
      FROM qs_audit_logs
      WHERE event_type = 'calc_result'
        AND metadata->>'tool' IS NOT NULL
      GROUP BY metadata->>'tool', metadata->>'category'
      ORDER BY count DESC
      LIMIT 50
    `);
    const topTools = (topToolsResult as any).rows ?? topToolsResult ?? [];

    // Daily counts for last 30 days
    const dailyResult = await db.execute(sql`
      SELECT
        DATE(created_at AT TIME ZONE 'UTC') AS day,
        COUNT(*)                             AS count,
        COUNT(DISTINCT ip_address)           AS visitors
      FROM qs_audit_logs
      WHERE event_type = 'calc_result'
        AND created_at > NOW() - INTERVAL '30 days'
      GROUP BY DATE(created_at AT TIME ZONE 'UTC')
      ORDER BY day ASC
    `);
    const daily = (dailyResult as any).rows ?? dailyResult ?? [];

    // Category breakdown
    const categoryResult = await db.execute(sql`
      SELECT
        COALESCE(metadata->>'category', 'uncategorized') AS category,
        COUNT(*)                                          AS count
      FROM qs_audit_logs
      WHERE event_type = 'calc_result'
      GROUP BY COALESCE(metadata->>'category', 'uncategorized')
      ORDER BY count DESC
    `);
    const byCategory = (categoryResult as any).rows ?? categoryResult ?? [];

    // Recent activity (last 20 events)
    const recentResult = await db.execute(sql`
      SELECT
        metadata->>'tool'  AS tool,
        ip_address,
        created_at
      FROM qs_audit_logs
      WHERE event_type = 'calc_result'
      ORDER BY created_at DESC
      LIMIT 20
    `);
    const recentActivity = (recentResult as any).rows ?? recentResult ?? [];

    // Hourly distribution (UTC hour 0–23)
    const hourlyResult = await db.execute(sql`
      SELECT
        EXTRACT(HOUR FROM created_at AT TIME ZONE 'UTC')::int AS hour,
        COUNT(*) AS count
      FROM qs_audit_logs
      WHERE event_type = 'calc_result'
        AND created_at > NOW() - INTERVAL '30 days'
      GROUP BY EXTRACT(HOUR FROM created_at AT TIME ZONE 'UTC')
      ORDER BY hour ASC
    `);
    const hourly = (hourlyResult as any).rows ?? hourlyResult ?? [];

    res.json({
      totals: {
        totalEvents:    Number(totals.total_events   ?? 0),
        uniqueTools:    Number(totals.unique_tools   ?? 0),
        uniqueVisitors: Number(totals.unique_visitors ?? 0),
        last24h:        Number(totals.last_24h        ?? 0),
        last7d:         Number(totals.last_7d         ?? 0),
        last30d:        Number(totals.last_30d        ?? 0),
      },
      topTools: topTools.map((r: any) => ({
        tool:           r.tool,
        category:       r.category ?? null,
        count:          Number(r.count),
        uniqueVisitors: Number(r.unique_visitors),
        lastSeen:       r.last_seen,
      })),
      daily: daily.map((r: any) => ({
        day:      r.day instanceof Date ? r.day.toISOString().split("T")[0] : String(r.day),
        count:    Number(r.count),
        visitors: Number(r.visitors),
      })),
      byCategory: byCategory.map((r: any) => ({
        category: r.category,
        count:    Number(r.count),
      })),
      recentActivity: recentActivity.map((r: any) => ({
        tool:      r.tool,
        ip:        r.ip_address ? (r.ip_address as string).replace(/\d+$/, "***") : null, // mask last octet
        createdAt: r.created_at,
      })),
      hourly: hourly.map((r: any) => ({
        hour:  Number(r.hour),
        count: Number(r.count),
      })),
    });
  } catch (err: any) {
    console.error("[analytics] summary error:", err?.message);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
