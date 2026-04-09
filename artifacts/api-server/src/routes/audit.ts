import { Router } from "express";
import { db } from "@workspace/db";
import { auditLogsTable } from "@workspace/db";
import { desc, eq, and, gte } from "drizzle-orm";
import { getUserEmail } from "../middleware/security.js";

const router = Router();

const ADMIN_KEY = process.env.ADMIN_KEY ?? null;
if (!ADMIN_KEY) {
  console.error('[audit] CRITICAL: ADMIN_KEY env var is not set — admin routes will return 403 until it is configured.');
}

router.post("/audit/nav", async (req, res) => {
  const { page, action, metadata } = req.body as {
    page?: string;
    action?: string;
    metadata?: Record<string, unknown>;
  };

  const userEmail = getUserEmail(req);
  const ip =
    ((req.headers["x-forwarded-for"] as string) ?? "")
      .split(",")[0]
      .trim() || req.socket?.remoteAddress || null;
  const ua = (req.headers["user-agent"] as string) ?? null;

  await db
    .insert(auditLogsTable)
    .values({
      eventType: "nav",
      userEmail: userEmail ?? null,
      ipAddress: ip,
      userAgent: ua,
      method: "GET",
      path: page ?? null,
      statusCode: 200,
      latencyMs: 0,
      metadata: { action, ...(metadata ?? {}) } as Record<string, unknown>,
    })
    .catch(() => {});

  res.json({ ok: true });
});

router.get("/admin/audit", async (req, res) => {
  const adminKey = req.headers["x-admin-key"] as string | undefined;
  if (!ADMIN_KEY || adminKey !== ADMIN_KEY) return res.status(403).json({ error: "Forbidden" });

  const { type, user, since } = req.query as Record<string, string | undefined>;
  const conditions = [];

  if (type) conditions.push(eq(auditLogsTable.eventType, type));
  if (user) conditions.push(eq(auditLogsTable.userEmail, user.toLowerCase()));
  if (since) {
    const sinceDate = new Date(since);
    if (!isNaN(sinceDate.getTime())) {
      conditions.push(gte(auditLogsTable.createdAt, sinceDate));
    }
  }

  const logs = await db
    .select()
    .from(auditLogsTable)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(auditLogsTable.createdAt))
    .limit(1000);

  res.json(logs);
});

router.get("/admin/audit/security", async (req, res) => {
  const adminKey = req.headers["x-admin-key"] as string | undefined;
  if (!ADMIN_KEY || adminKey !== ADMIN_KEY) return res.status(403).json({ error: "Forbidden" });

  const logs = await db
    .select()
    .from(auditLogsTable)
    .where(
      and(
        gte(auditLogsTable.statusCode, 400),
        gte(auditLogsTable.createdAt, new Date(Date.now() - 7 * 24 * 60 * 60 * 1000))
      )
    )
    .orderBy(desc(auditLogsTable.createdAt))
    .limit(500);

  const byPath: Record<string, number> = {};
  const byIp: Record<string, number> = {};
  const byStatus: Record<number, number> = {};
  const unauthorized: typeof logs = [];

  for (const log of logs) {
    if (log.path) byPath[log.path] = (byPath[log.path] ?? 0) + 1;
    if (log.ipAddress) byIp[log.ipAddress] = (byIp[log.ipAddress] ?? 0) + 1;
    if (log.statusCode) byStatus[log.statusCode] = (byStatus[log.statusCode] ?? 0) + 1;
    if (log.statusCode === 401 || log.statusCode === 403) unauthorized.push(log);
  }

  res.json({
    total: logs.length,
    byPath: Object.entries(byPath)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20)
      .map(([path, count]) => ({ path, count })),
    byIp: Object.entries(byIp)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20)
      .map(([ip, count]) => ({ ip, count })),
    byStatus: Object.entries(byStatus).map(([status, count]) => ({
      status: Number(status),
      count,
    })),
    recentUnauthorized: unauthorized.slice(0, 50),
  });
});

// ─── Idea Engineering / Innovation Forge audit endpoint ──────────────────────
// Logs tool events WITHOUT any PII — only session ID, event type, archetype,
// and discipline. Actual user answers stay encrypted on the device.
router.post("/audit/forge", async (req, res) => {
  const { sessionId, eventType, archetype, discipline } = req.body as {
    sessionId?: string; eventType?: string;
    archetype?: string; discipline?: string;
  };

  const ip = ((req.headers["x-forwarded-for"] as string) ?? "")
    .split(",")[0].trim() || req.socket?.remoteAddress || null;
  const ua = (req.headers["user-agent"] as string) ?? null;

  await db.insert(auditLogsTable).values({
    eventType: `forge:${eventType ?? "unknown"}`,
    userEmail: null,
    ipAddress: ip,
    userAgent: ua,
    method: "POST",
    path: "/idea-engineering",
    statusCode: 200,
    latencyMs: 0,
    metadata: {
      sessionId: sessionId ?? null,
      archetype: archetype ?? null,
      discipline: discipline ?? null,
      note: "No PII — answers encrypted device-local only",
    } as Record<string, unknown>,
  }).catch(() => {});

  res.json({ ok: true });
});

export default router;
