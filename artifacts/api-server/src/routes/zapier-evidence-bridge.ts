import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-ZEB — Zapier Evidence Bridge
 * GP-#2200–#2209 · GP-NP-131
 *
 * Inbound:  any Zapier app → POST /api/zapier/evidence
 *           auto-maps to CMMC / NIST-800-53 / NIST-AI-RMF / NERC-CIP / NRC
 *           CRTA-seals and stores in zap_evidence
 *
 * Outbound: sealing → push digest to ZAPIER_OUTBOUND_WEBHOOK_URL if set
 *
 * Inventions:
 *   ZEBA — Evidence Anchor (ingest webhook)
 *   ZEBC — Control Auto-Classifier
 *   ZEBR — Evidence Receipt Store
 *   ZEBS — CRTA Sealing Engine
 *   ZEBP — Promote-to-CEA Bridge
 *   ZEBG — Bridge Status Gateway
 *   ZEBH — Evidence Hub (list / filter)
 *   ZEBQ — MCP Evidence Query
 *   ZEBO — Outbound Digest Pusher
 *   ZEBX — Capstone Posture Export
 */

import { Router, Request, Response } from "express";
import { createHmac }                from "crypto";
import { db }                        from "@workspace/db";
import { sql }                       from "drizzle-orm";
import { mapToControls }             from "../services/zapierControlMapper.js";

export const router = Router();

// ── Boot ─────────────────────────────────────────────────────────────────────

async function ensureSchema() {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS zap_evidence (
      id                SERIAL PRIMARY KEY,
      source            TEXT    NOT NULL,
      event_type        TEXT    NOT NULL,
      description       TEXT    NOT NULL DEFAULT '',
      raw_payload       JSONB   NOT NULL DEFAULT '{}',
      controls_mapped   JSONB   NOT NULL DEFAULT '[]',
      primary_framework TEXT    NOT NULL DEFAULT '',
      primary_control   TEXT    NOT NULL DEFAULT '',
      mapping_method    TEXT    NOT NULL DEFAULT 'keyword',
      crta_tag          TEXT    NOT NULL DEFAULT '',
      promoted          BOOLEAN NOT NULL DEFAULT false,
      promoted_at       TIMESTAMPTZ,
      cea_link_id       INTEGER,
      status            TEXT    NOT NULL DEFAULT 'pending',
      created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS zap_evidence_framework_idx ON zap_evidence (primary_framework)
  `);
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS zap_evidence_status_idx ON zap_evidence (status)
  `);
}

export const zebTableReady: Promise<void> = CLOUD_PILOT_BUILD ? Promise.resolve() : ensureSchema().catch((e) =>
  console.error("[ZEB] schema bootstrap failed:", e),
);

async function ensureTable(res: Response): Promise<boolean> {
  try { await zebTableReady; return true; }
  catch { res.status(503).json({ error: "Evidence store not ready" }); return false; }
}

// ── Seal ─────────────────────────────────────────────────────────────────────

const SECRET = process.env["SESSION_SECRET"] ?? "zeb-dev-key";

function seal(data: object): string {
  return createHmac("sha256", SECRET).update(JSON.stringify(data)).digest("hex");
}

// ── Outbound ─────────────────────────────────────────────────────────────────

async function pushOutbound(digest: object): Promise<void> {
  const url = process.env["ZAPIER_OUTBOUND_WEBHOOK_URL"];
  if (!url) return;
  try {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(digest),
      signal: AbortSignal.timeout(5000),
    });
  } catch { /* non-blocking */ }
}

// ── ZEBA — POST /evidence ─────────────────────────────────────────────────────

router.post("/evidence", async (req: Request, res: Response) => {
  if (!(await ensureTable(res))) return;

  const { source, event_type, description = "", raw_payload = {} } = req.body ?? {};
  if (!source || !event_type) {
    res.status(400).json({ error: "source and event_type are required" });
    return;
  }

  const mapping = await mapToControls(String(source), String(event_type), String(description));
  const crtaInput = { source, event_type, description, controls: mapping.controls, ts: mapping.classifiedAt };
  const crtaTag   = `ZEB-${String(source).slice(0, 8).toUpperCase()}-${Date.now()}-${seal(crtaInput).slice(0, 12)}`;

  const rawStr   = JSON.stringify(raw_payload);
  const ctrlsStr = JSON.stringify(mapping.controls);

  const inserted = await db.execute(sql`
    INSERT INTO zap_evidence
      (source, event_type, description, raw_payload,
       controls_mapped, primary_framework, primary_control,
       mapping_method, crta_tag, status)
    VALUES (
      ${String(source)}, ${String(event_type)}, ${String(description)},
      ${rawStr}::jsonb,  ${ctrlsStr}::jsonb,
      ${mapping.primaryFramework}, ${mapping.primaryControl},
      ${mapping.method}, ${crtaTag}, 'pending'
    )
    RETURNING id
  `);

  const evidenceId = (inserted.rows[0] as { id: number }).id;

  void pushOutbound({
    evidence_id: evidenceId, source, event_type,
    primary_framework: mapping.primaryFramework,
    primary_control:   mapping.primaryControl,
    controls_count:    mapping.controls.length,
    crta_tag:          crtaTag,
    sealed_at:         mapping.classifiedAt,
  });

  res.status(201).json({
    ok:                true,
    evidence_id:       evidenceId,
    crta_tag:          crtaTag,
    controls_mapped:   mapping.controls,
    primary_framework: mapping.primaryFramework,
    primary_control:   mapping.primaryControl,
    mapping_method:    mapping.method,
    invention:         "ZEBA-CR",
    regulation:        "CMMC CA.L2-3.12.3 · NIST AU-2 · NIST AI RMF GOVERN 1.1",
  });
});

// ── ZEBH — GET /evidence ──────────────────────────────────────────────────────

router.get("/evidence", async (req: Request, res: Response) => {
  if (!(await ensureTable(res))) return;
  const { framework, status, source, limit = "50", offset = "0" } = req.query as Record<string, string>;
  const lim = Math.min(parseInt(limit, 10) || 50, 200);
  const off = parseInt(offset, 10) || 0;

  // Build filtered query — use separate branches to avoid dynamic sql building
  let rows: Record<string, unknown>[];
  let total: number;

  if (framework && status) {
    const r = await db.execute(sql`
      SELECT id,source,event_type,description,controls_mapped,primary_framework,
             primary_control,mapping_method,crta_tag,promoted,status,created_at
      FROM zap_evidence
      WHERE primary_framework=${framework} AND status=${status}
      ORDER BY created_at DESC LIMIT ${lim} OFFSET ${off}
    `);
    rows = r.rows as Record<string, unknown>[];
    const c = await db.execute(sql`SELECT COUNT(*) AS n FROM zap_evidence WHERE primary_framework=${framework} AND status=${status}`);
    total = parseInt(String((c.rows[0] as { n: string }).n), 10);
  } else if (framework) {
    const r = await db.execute(sql`
      SELECT id,source,event_type,description,controls_mapped,primary_framework,
             primary_control,mapping_method,crta_tag,promoted,status,created_at
      FROM zap_evidence WHERE primary_framework=${framework}
      ORDER BY created_at DESC LIMIT ${lim} OFFSET ${off}
    `);
    rows = r.rows as Record<string, unknown>[];
    const c = await db.execute(sql`SELECT COUNT(*) AS n FROM zap_evidence WHERE primary_framework=${framework}`);
    total = parseInt(String((c.rows[0] as { n: string }).n), 10);
  } else if (source) {
    const pat = `%${source}%`;
    const r = await db.execute(sql`
      SELECT id,source,event_type,description,controls_mapped,primary_framework,
             primary_control,mapping_method,crta_tag,promoted,status,created_at
      FROM zap_evidence WHERE source ILIKE ${pat}
      ORDER BY created_at DESC LIMIT ${lim} OFFSET ${off}
    `);
    rows = r.rows as Record<string, unknown>[];
    const c = await db.execute(sql`SELECT COUNT(*) AS n FROM zap_evidence WHERE source ILIKE ${pat}`);
    total = parseInt(String((c.rows[0] as { n: string }).n), 10);
  } else {
    const r = await db.execute(sql`
      SELECT id,source,event_type,description,controls_mapped,primary_framework,
             primary_control,mapping_method,crta_tag,promoted,status,created_at
      FROM zap_evidence ORDER BY created_at DESC LIMIT ${lim} OFFSET ${off}
    `);
    rows = r.rows as Record<string, unknown>[];
    const c = await db.execute(sql`SELECT COUNT(*) AS n FROM zap_evidence`);
    total = parseInt(String((c.rows[0] as { n: string }).n), 10);
  }

  res.json({ ok: true, records: rows, total, invention: "ZEBH-CR" });
});

// ── ZEBR — GET /evidence/:id ──────────────────────────────────────────────────

router.get("/evidence/:id", async (req: Request, res: Response) => {
  if (!(await ensureTable(res))) return;
  const id = parseInt(String(req.params["id"]), 10);
  const r = await db.execute(sql`SELECT * FROM zap_evidence WHERE id=${id}`);
  if (!r.rows.length) { res.status(404).json({ error: "Not found" }); return; }
  res.json({ ok: true, record: r.rows[0], invention: "ZEBR-CR" });
});

// ── ZEBP — POST /evidence/:id/promote ────────────────────────────────────────

router.post("/evidence/:id/promote", async (req: Request, res: Response) => {
  if (!(await ensureTable(res))) return;
  const id = parseInt(String(req.params["id"]), 10);
  const r = await db.execute(sql`SELECT * FROM zap_evidence WHERE id=${id}`);
  if (!r.rows.length) { res.status(404).json({ error: "Not found" }); return; }

  const rec = r.rows[0] as Record<string, string>;
  let ceaLinkId: number | null = null;

  try {
    const ceaRes = await db.execute(sql`
      INSERT INTO cea_controls (control_id, framework, source, crta_tag, remark, created_at)
      VALUES (
        ${rec["primary_control"] ?? "PM-9"},
        ${rec["primary_framework"] ?? "NIST-800-53"},
        ${`ZEB:${rec["source"]}/${rec["event_type"]}`},
        ${rec["crta_tag"]},
        ${`Auto-promoted from Zapier evidence #${id} — ${rec["event_type"]}`},
        NOW()
      )
      ON CONFLICT DO NOTHING RETURNING id
    `);
    ceaLinkId = ceaRes.rows[0] ? (ceaRes.rows[0] as { id: number }).id : null;
  } catch { /* CEA table may not exist in all deployments */ }

  const promoteTag = seal({ id, action: "promote", ts: Date.now() });
  await db.execute(sql`
    UPDATE zap_evidence
    SET promoted=true, promoted_at=NOW(), status='promoted', cea_link_id=${ceaLinkId}
    WHERE id=${id}
  `);

  res.json({
    ok: true, evidence_id: id, cea_link_id: ceaLinkId,
    promote_seal: promoteTag.slice(0, 16),
    invention: "ZEBP-CR",
    regulation: "CMMC CA.L2-3.12.1 · NIST CA-7",
  });
});

// ── ZEBS — POST /evidence/:id/reseal ─────────────────────────────────────────

router.post("/evidence/:id/reseal", async (req: Request, res: Response) => {
  if (!(await ensureTable(res))) return;
  const id = parseInt(String(req.params["id"]), 10);
  const r = await db.execute(sql`SELECT * FROM zap_evidence WHERE id=${id}`);
  if (!r.rows.length) { res.status(404).json({ error: "Not found" }); return; }

  const rec = r.rows[0] as Record<string, unknown>;
  const newTag = `ZEB-RESEAL-${id}-${Date.now()}-${seal({ ...rec, ts: Date.now() }).slice(0, 12)}`;
  await db.execute(sql`UPDATE zap_evidence SET crta_tag=${newTag} WHERE id=${id}`);

  res.json({ ok: true, evidence_id: id, crta_tag: newTag, invention: "ZEBS-CR" });
});

// ── ZEBG — GET /bridge-status ─────────────────────────────────────────────────

router.get("/bridge-status", async (req: Request, res: Response) => {
  if (!(await ensureTable(res))) return;

  async function checkTable(table: string) {
    try {
      const r = await db.execute(sql.raw(`SELECT COUNT(*) AS n FROM ${table}`));
      return { status: "connected", count: parseInt(String((r.rows[0] as { n: string }).n), 10) };
    } catch { return { status: "unavailable", count: 0 }; }
  }

  const [zeb, cea, gpcr, sta, svc, scm] = await Promise.all([
    checkTable("zap_evidence"),
    checkTable("cea_controls"),
    checkTable("gpcr_decisions"),
    checkTable("sta_threat_signals"),
    checkTable("svc_vulnerabilities"),
    checkTable("scm_baselines"),
  ]);

  res.json({
    ok: true,
    bridges: { zeb, cea, gpcr, sta, svc, scm },
    invention: "ZEBG-CR",
    regulation: "NIST CA-7 · CMMC CA.L2-3.12.3",
  });
});

// ── ZEBQ — POST /query ────────────────────────────────────────────────────────

router.post("/query", async (req: Request, res: Response) => {
  if (!(await ensureTable(res))) return;
  const { framework, control_id, source, days = 30 } = req.body ?? {};
  const windowDays = parseInt(String(days), 10) || 30;

  let records: Record<string, unknown>[];
  if (framework && control_id) {
    const pat = `%${String(control_id)}%`;
    const r = await db.execute(sql`
      SELECT id,source,event_type,primary_framework,primary_control,crta_tag,promoted,status,created_at
      FROM zap_evidence
      WHERE created_at > NOW() - (${windowDays} || ' days')::interval
        AND primary_framework=${String(framework)}
        AND controls_mapped::text ILIKE ${pat}
      ORDER BY created_at DESC LIMIT 100
    `);
    records = r.rows as Record<string, unknown>[];
  } else if (framework) {
    const r = await db.execute(sql`
      SELECT id,source,event_type,primary_framework,primary_control,crta_tag,promoted,status,created_at
      FROM zap_evidence
      WHERE created_at > NOW() - (${windowDays} || ' days')::interval
        AND primary_framework=${String(framework)}
      ORDER BY created_at DESC LIMIT 100
    `);
    records = r.rows as Record<string, unknown>[];
  } else if (source) {
    const pat = `%${String(source)}%`;
    const r = await db.execute(sql`
      SELECT id,source,event_type,primary_framework,primary_control,crta_tag,promoted,status,created_at
      FROM zap_evidence
      WHERE created_at > NOW() - (${windowDays} || ' days')::interval
        AND source ILIKE ${pat}
      ORDER BY created_at DESC LIMIT 100
    `);
    records = r.rows as Record<string, unknown>[];
  } else {
    const r = await db.execute(sql`
      SELECT id,source,event_type,primary_framework,primary_control,crta_tag,promoted,status,created_at
      FROM zap_evidence
      WHERE created_at > NOW() - (${windowDays} || ' days')::interval
      ORDER BY created_at DESC LIMIT 100
    `);
    records = r.rows as Record<string, unknown>[];
  }

  // CMMC gap analysis — which families have zero evidence in window?
  const covered = await db.execute(sql`
    SELECT DISTINCT LEFT(primary_control, 2) AS family
    FROM zap_evidence
    WHERE primary_framework='CMMC' AND created_at > NOW() - INTERVAL '30 days'
  `);
  const coveredSet = new Set(covered.rows.map((r: unknown) => (r as { family: string }).family));
  const allFamilies = ["AC","AU","CA","CM","IA","IR","MA","MP","PE","PS","RA","RE","RM","SC","SI","AT"];
  const gaps = allFamilies.filter((f) => !coveredSet.has(f));

  res.json({
    ok: true, records, count: records.length, cmmc_gaps: gaps,
    invention: "ZEBQ-CR",
    regulation: "CMMC CA.L2-3.12.3 · NIST PM-9",
  });
});

// ── ZEBO — GET /outbound-config ───────────────────────────────────────────────

router.get("/outbound-config", (_req: Request, res: Response) => {
  const url = process.env["ZAPIER_OUTBOUND_WEBHOOK_URL"];
  res.json({
    ok: true,
    outbound_configured: !!url,
    outbound_url_preview: url ? `${url.slice(0, 32)}…` : null,
    invention: "ZEBO-CR",
  });
});

// ── ZEBX — GET /posture ───────────────────────────────────────────────────────

router.get("/posture", async (req: Request, res: Response) => {
  if (!(await ensureTable(res))) return;
  const days = parseInt((req.query["days"] as string) ?? "30", 10) || 30;

  const [byFramework, byStatus, recent, totalRes] = await Promise.all([
    db.execute(sql`
      SELECT primary_framework AS framework,
             COUNT(*) AS events,
             COUNT(*) FILTER (WHERE promoted) AS promoted_events
      FROM zap_evidence
      WHERE created_at > NOW() - (${days} || ' days')::interval
      GROUP BY primary_framework ORDER BY events DESC
    `),
    db.execute(sql`
      SELECT status, COUNT(*) AS count FROM zap_evidence
      WHERE created_at > NOW() - (${days} || ' days')::interval
      GROUP BY status
    `),
    db.execute(sql`
      SELECT source,event_type,primary_framework,primary_control,crta_tag,created_at
      FROM zap_evidence ORDER BY created_at DESC LIMIT 5
    `),
    db.execute(sql`
      SELECT COUNT(*) AS n FROM zap_evidence
      WHERE created_at > NOW() - (${days} || ' days')::interval
    `),
  ]);

  res.json({
    ok: true,
    window_days:  days,
    total_events: parseInt(String((totalRes.rows[0] as { n: string })?.n ?? "0"), 10),
    by_framework: byFramework.rows,
    by_status:    byStatus.rows,
    recent_5:     recent.rows,
    invention:    "ZEBX-CR",
    regulation:   "NIST PM-9 · CMMC RA.L2-3.11.1 · NIST AI RMF MEASURE 2.5",
  });
});

// ── Root manifest ─────────────────────────────────────────────────────────────

router.get("/", (_req: Request, res: Response) => {
  res.json({
    family:      "FAM-ZEB — Zapier Evidence Bridge",
    gp_range:    "GP-#2200–#2209",
    patent:      "GP-NP-131",
    inventions: ["ZEBA","ZEBC","ZEBR","ZEBS","ZEBP","ZEBG","ZEBH","ZEBQ","ZEBO","ZEBX","ZEBDI","ZEBOP"],
    frameworks: ["CMMC L2","NIST SP 800-53","NIST AI RMF","NERC CIP","NRC / 10 CFR"],
    routes: [
      "POST /api/zapier/evidence",
      "GET  /api/zapier/evidence",
      "GET  /api/zapier/evidence/:id",
      "POST /api/zapier/evidence/:id/promote",
      "POST /api/zapier/evidence/:id/reseal",
      "GET  /api/zapier/bridge-status",
      "POST /api/zapier/query",
      "GET  /api/zapier/outbound-config",
      "GET  /api/zapier/posture",
      "POST /api/zapier/doc-ingest",
      "POST /api/zapier/outbound-push",
      "GET  /api/zapier/",
    ],
  });
});

// Note: POST /api/zapier/doc-ingest and POST /api/zapier/outbound-push
// are implemented in routes/mcp-intelligence.ts (mounted before protectedRouter)
// so they are reachable with an API key without requiring a user JWT.

export default router;
