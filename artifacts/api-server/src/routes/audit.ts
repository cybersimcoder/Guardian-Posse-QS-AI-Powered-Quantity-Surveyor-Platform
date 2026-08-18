import { Router } from "express";
import { db } from "@workspace/db";
import { auditLogsTable } from "@workspace/db";
import { desc, eq, and, gte, lte, count as drizzleCount } from "drizzle-orm";
import { getUserEmail, requirePlatformAuth, requirePlatformAdmin } from "../middleware/security.js";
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

// ── Public export router — mounted BEFORE protectedRouter in routes/index.ts ──
// These two endpoints are gated by X-Admin-Key or platform JWT inside the
// handler; they must bypass protectedRouter's requireAuth (Clerk) gate.
export const auditExportRouter = Router();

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
  const conditions: ReturnType<typeof eq>[] = [];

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

// ─── Audit log export — date range, readable text or CSV ─────────────────────
// Auth: platform JWT (requirePlatformAdmin) OR legacy X-Admin-Key header.
// Accepts: from, to (ISO date strings), type (event type filter), format (txt|csv)
// Returns: attachment download — Content-Disposition: attachment; filename=...
// NOTE: registered on auditExportRouter (mounted before protectedRouter in index.ts)
auditExportRouter.get("/audit/export", async (req, res, next) => {
  // Accept either platform JWT (admin+) or legacy X-Admin-Key
  const adminKey = req.headers["x-admin-key"] as string | undefined;
  const platformAuth = req.headers["authorization"]?.toString().startsWith("Bearer ");

  if (platformAuth) {
    // Validate via platform middleware chain
    return requirePlatformAuth(req, res, () =>
      requirePlatformAdmin(req, res, () => handleExport(req, res))
    );
  }
  if (adminKey && ADMIN_KEY && adminKey === ADMIN_KEY) {
    return handleExport(req, res);
  }
  return res.status(403).json({ error: "forbidden", message: "Provide a valid platform admin token or X-Admin-Key." });
});

async function handleExport(req: import("express").Request, res: import("express").Response) {
  const { from, to, type, format = "txt" } = req.query as Record<string, string | undefined>;

  const fromDate = from ? new Date(from) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const toDate   = to   ? new Date(new Date(to).setHours(23, 59, 59, 999)) : new Date();

  if (isNaN(fromDate.getTime()) || isNaN(toDate.getTime())) {
    return res.status(400).json({ error: "invalid_dates" });
  }

  const conditions = [
    gte(auditLogsTable.createdAt, fromDate),
    lte(auditLogsTable.createdAt, toDate),
  ];
  if (type && type !== "all") conditions.push(eq(auditLogsTable.eventType, type));

  const logs = await db
    .select()
    .from(auditLogsTable)
    .where(and(...conditions))
    .orderBy(desc(auditLogsTable.createdAt))
    .limit(5000);

  const deploymentName = process.env.DEPLOYMENT_NAME ?? "Guardian Posse Hub";
  const exportedAt = new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC";
  const fromStr = fromDate.toISOString().slice(0, 10);
  const toStr   = toDate.toISOString().slice(0, 10);
  const filename = `gp-audit-log-${fromStr}-to-${toStr}.${format === "csv" ? "csv" : "txt"}`;

  if (format === "csv") {
    const rows = [
      "id,timestamp,event_type,user_email,ip_address,method,path,status_code,latency_ms",
      ...logs.map(r => [
        r.id,
        r.createdAt.toISOString(),
        r.eventType,
        r.userEmail ?? "",
        r.ipAddress ?? "",
        r.method ?? "",
        `"${(r.path ?? "").replace(/"/g, '""')}"`,
        r.statusCode ?? "",
        r.latencyMs ?? "",
      ].join(",")),
    ];
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    return res.send("\uFEFF" + rows.join("\r\n")); // UTF-8 BOM for Excel
  }

  // ── Plain text (default) ─────────────────────────────────────────────────
  const hr  = "═".repeat(80);
  const sep = "─".repeat(80);

  const typeFilter = (type && type !== "all") ? type : "all event types";

  const header = [
    hr,
    `  ${deploymentName.toUpperCase()} — VERIFICATION AUDIT LOG`,
    hr,
    `  Date Range  : ${fromStr}  →  ${toStr}`,
    `  Exported    : ${exportedAt}`,
    `  Total Events: ${logs.length}${logs.length === 5000 ? " (capped at 5,000 — narrow date range for full set)" : ""}`,
    `  Filter      : ${typeFilter}`,
    `  Chain Auth  : HMAC-SHA-256 (AU-3.3 keyed integrity — per-record authenticated origin)`,
    hr,
    "",
  ].join("\n");

  const col = (s: string | null | undefined, w: number) => {
    const v = (s ?? "—").replace(/[\r\n\t]/g, " ").slice(0, w);
    return v.padEnd(w);
  };

  const colHead = [
    "TIMESTAMP (UTC)      ",
    "EVENT TYPE       ",
    "USER                          ",
    "MTH   ",
    "PATH                                    ",
    "STS ",
    "LAT",
  ].join("  ");

  const lines = [
    colHead,
    sep,
    ...logs.map(r => {
      const ts  = r.createdAt.toISOString().replace("T", " ").slice(0, 19);
      const evt = col(r.eventType, 16);
      const usr = col(r.userEmail ?? "anon", 29);
      const mth = col(r.method, 5);
      const pth = col(r.path, 39);
      const sts = col(String(r.statusCode ?? ""), 3);
      const lat = r.latencyMs != null ? `${r.latencyMs}ms` : "—";
      return `${ts}  ${evt}  ${usr}  ${mth}  ${pth}  ${sts}  ${lat}`;
    }),
    "",
    sep,
    `  END OF LOG — ${logs.length} event${logs.length !== 1 ? "s" : ""} — ${deploymentName} — Exported ${exportedAt}`,
    sep,
  ].join("\n");

  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  return res.send(header + lines);
}

// ─── Audit log count — for the export modal preview ──────────────────────────
auditExportRouter.get("/audit/export/count", async (req, res) => {
  const adminKey = req.headers["x-admin-key"] as string | undefined;
  const platformAuth = req.headers["authorization"]?.toString().startsWith("Bearer ");
  if (!platformAuth && !(adminKey && ADMIN_KEY && adminKey === ADMIN_KEY)) {
    return res.status(403).json({ error: "forbidden" });
  }

  const doCount = async () => {
    const { from, to, type } = req.query as Record<string, string | undefined>;
    const fromDate = from ? new Date(from) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const toDate   = to   ? new Date(new Date(to).setHours(23, 59, 59, 999)) : new Date();
    const conditions = [
      gte(auditLogsTable.createdAt, fromDate),
      lte(auditLogsTable.createdAt, toDate),
    ];
    if (type && type !== "all") conditions.push(eq(auditLogsTable.eventType, type));
    const [row] = await db.select({ n: drizzleCount() }).from(auditLogsTable).where(and(...conditions));
    const n = Number(row?.n ?? 0);
    return res.json({ count: n >= 5000 ? "5000+" : n });
  };

  if (platformAuth) {
    return requirePlatformAuth(req, res, () => requirePlatformAdmin(req, res, () => doCount()));
  }
  return doCount();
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
