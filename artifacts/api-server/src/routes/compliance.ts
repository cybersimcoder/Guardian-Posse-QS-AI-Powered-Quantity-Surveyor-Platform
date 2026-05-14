/**
 * COMPLIANCE TRAIL ROUTES
 * ─────────────────────────────────────────────────────────────────────────────
 * Read-only views over the compliance:* events written into qs_audit_logs by
 * `compliance-log.ts`, plus a public read of the regulation registry so the
 * frontend can render full citation cards (framework, section, summary, URL)
 * without duplicating that data.
 */

import { Router } from "express";
import { db, auditLogsTable, REGULATIONS } from "@workspace/db";
import { sql, desc, gte, and } from "drizzle-orm";

const router = Router();

/**
 * GET /api/regulations
 * Public regulation registry. The audit-trail UI hydrates citation IDs into
 * full objects via this endpoint.
 */
router.get("/regulations", (_req, res) => {
  res.json(REGULATIONS);
});

/**
 * GET /api/projects/:projectId/compliance-events
 * Returns the chronological compliance trail for a project. Filterable by
 * event type prefix (e.g. ?type=compliance:wo) and a regulation id
 * (?reg=10cfr50b-xvii).
 */
router.get("/projects/:projectId/compliance-events", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    if (!Number.isFinite(projectId)) return res.status(400).json({ error: "invalid projectId" });

    const typePrefix = String(req.query.type ?? "compliance:");
    const regFilter = req.query.reg ? String(req.query.reg) : null;
    const sinceParam = req.query.since ? String(req.query.since) : null;
    const limit = Math.min(Number(req.query.limit ?? 500), 2000);

    const conds = [
      sql`${auditLogsTable.eventType} LIKE ${typePrefix + "%"}`,
      sql`${auditLogsTable.metadata}->>'projectId' = ${String(projectId)}`,
    ];
    if (regFilter) {
      conds.push(sql`${auditLogsTable.metadata}->'regulations' ? ${regFilter}`);
    }
    if (sinceParam) {
      const d = new Date(sinceParam);
      if (!isNaN(d.getTime())) conds.push(gte(auditLogsTable.createdAt, d));
    }

    const rows = await db.select({
      id: auditLogsTable.id,
      createdAt: auditLogsTable.createdAt,
      eventType: auditLogsTable.eventType,
      userEmail: auditLogsTable.userEmail,
      ipAddress: auditLogsTable.ipAddress,
      metadata: auditLogsTable.metadata,
    }).from(auditLogsTable)
      .where(and(...conds))
      .orderBy(desc(auditLogsTable.createdAt))
      .limit(limit);

    res.json(rows);
  } catch (err: any) {
    console.error("[Compliance events]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

/**
 * GET /api/projects/:projectId/compliance-events.csv
 * Same data, CSV form, for handing directly to an auditor. One row per
 * (event × cited regulation) so the citation column is single-valued.
 */
router.get("/projects/:projectId/compliance-events.csv", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    if (!Number.isFinite(projectId)) return res.status(400).send("invalid projectId");

    const rows = await db.select({
      id: auditLogsTable.id,
      createdAt: auditLogsTable.createdAt,
      eventType: auditLogsTable.eventType,
      userEmail: auditLogsTable.userEmail,
      ipAddress: auditLogsTable.ipAddress,
      metadata: auditLogsTable.metadata,
    }).from(auditLogsTable)
      .where(and(
        sql`${auditLogsTable.eventType} LIKE ${"compliance:%"}`,
        sql`${auditLogsTable.metadata}->>'projectId' = ${String(projectId)}`,
      ))
      .orderBy(desc(auditLogsTable.createdAt))
      .limit(5000);

    const esc = (v: any) => {
      const s = v == null ? "" : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = ["timestamp", "event_type", "user_email", "ip", "entity_kind", "entity_id", "summary", "regulation_id", "regulation_framework", "regulation_section", "regulation_title"].join(",");
    const lines: string[] = [header];

    for (const r of rows) {
      const m = (r.metadata ?? {}) as any;
      const regs: string[] = Array.isArray(m.regulations) ? m.regulations : [];
      const base = [
        new Date(r.createdAt).toISOString(),
        r.eventType,
        r.userEmail ?? "",
        r.ipAddress ?? "",
        m.entityKind ?? "",
        m.entityId ?? "",
        m.summary ?? "",
      ];
      if (regs.length === 0) {
        lines.push([...base, "", "", "", ""].map(esc).join(","));
      } else {
        for (const id of regs) {
          const reg = (REGULATIONS as any)[id];
          lines.push([
            ...base,
            id,
            reg?.frameworkLabel ?? "",
            reg?.section ?? "",
            reg?.title ?? "",
          ].map(esc).join(","));
        }
      }
    }

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="compliance-trail-project-${projectId}.csv"`);
    res.send(lines.join("\n"));
  } catch (err: any) {
    console.error("[Compliance CSV]", err?.message);
    res.status(500).send("internal_error");
  }
});

export default router;
