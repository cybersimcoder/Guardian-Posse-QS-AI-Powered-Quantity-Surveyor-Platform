import { Router } from "express";
import { db } from "@workspace/db";
import { auditLogsTable } from "@workspace/db";
import { desc, eq, and, gte } from "drizzle-orm";
import { getUserEmail } from "../middleware/security.js";
import {
  verifyAuditRecord,
  type AuditIntegrity,
  type SignableAuditRecord,
} from "../lib/audit-integrity.js";
import { loadAndVerifyChain } from "../lib/audit-chain.js";
import { auditKeyAuthorityStatus } from "../lib/auditKeyAuthority.js";
import { auditKeyRingStatus } from "../lib/auditKeyRing.js";
import { auditPqcOverlayStatus } from "../lib/auditPqcOverlay.js";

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

router.get("/admin/audit/key-authority", async (req, res) => {
  const adminKey = req.headers["x-admin-key"] as string | undefined;
  if (!ADMIN_KEY || adminKey !== ADMIN_KEY) return res.status(403).json({ error: "Forbidden" });

  res.json({
    authority: auditKeyAuthorityStatus(),
    localKeyRing: auditKeyRingStatus(),
    pqcOverlay: auditPqcOverlayStatus(),
  });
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

// ─── Audit-record authenticity verification (AU-3.3) ─────────────────────────
// Re-derives the HMAC over a stored compliance record and reports whether its
// authenticated origin still holds. Admin-gated, read-only.
router.get("/admin/audit/:id/verify", async (req, res) => {
  const adminKey = req.headers["x-admin-key"] as string | undefined;
  if (!ADMIN_KEY || adminKey !== ADMIN_KEY) return res.status(403).json({ error: "Forbidden" });

  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ error: "bad_id" });

  const [row] = await db
    .select()
    .from(auditLogsTable)
    .where(eq(auditLogsTable.id, id))
    .limit(1);
  if (!row) return res.status(404).json({ error: "not_found" });

  const metadata = (row.metadata as Record<string, unknown> | null) ?? null;
  const integrity = (metadata?.integrity as AuditIntegrity | undefined) ?? null;
  const signable: SignableAuditRecord = {
    eventType: row.eventType,
    userEmail: row.userEmail,
    ipAddress: row.ipAddress,
    method: row.method,
    path: row.path,
    statusCode: row.statusCode,
    metadata,
  };
  const verification = await verifyAuditRecord(signable, integrity);

  res.json({ id, eventType: row.eventType, integrity, verification });
});

// ─── Hash-chained stream verification (AU-3.3 sequence integrity) ────────────
// Walks the WHOLE chained audit stream in append order (paginated) and reports
// whether the chain is intact — detecting deletion, reorder, splice, and replay
// that per-record verification cannot. Admin-gated, read-only. Honest scope:
// only rows written through the chained appender for this stream are part of the
// chain; `truncated` flags when a safety cap prevented a full read (then the
// verdict is forced not-valid); `scope` notes that tail truncation needs an
// external head anchor to detect.
router.get("/admin/audit/chain/:stream/verify", async (req, res) => {
  const adminKey = req.headers["x-admin-key"] as string | undefined;
  if (!ADMIN_KEY || adminKey !== ADMIN_KEY) return res.status(403).json({ error: "Forbidden" });

  const stream = String(req.params.stream).slice(0, 128);
  const result = await loadAndVerifyChain(stream);
  res.json({ stream, ...result });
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
