import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
import { Router, type Request, type Response, type NextFunction } from "express";
import crypto from "node:crypto";
import { pool } from "@workspace/db";
import { requireAuth, requireAdmin } from "../middleware/security.js";
import { resolveOpenAICompatEndpoint } from "../lib/localAiConfig.js";
import { buildInstallationReadinessReceipt } from "../lib/installationReadiness.js";
import rateLimit from "express-rate-limit";
import { ExplainOperationalLogBody, ExplainOperationalLogResponse } from "@workspace/api-zod";
import { explainOperationalLog, EXPLANATION_UNAVAILABLE, type ExplanationLog } from "../services/operationalLogExplanation.js";

// ── Public router — only endpoints that MUST be reachable without a session ──
// Currently: POST /api/log-agg/ingest (Pi devices POST receipts without a browser session)
// Everything else is on the protected router below.
export const publicLogAggRouter = Router();

// ── Protected router — requireAuth + requireAdmin applied globally ────────────
// All log aggregation read/query/export/alert/maintenance routes are admin-only.
const router = Router();
router.use(
  requireAuth as (req: Request, res: Response, next: NextFunction) => void,
  requireAdmin as (req: Request, res: Response, next: NextFunction) => void,
);

// Auth is applied per-route below.  The Pi-ingest endpoint (/ingest) is
// intentionally left without a Bearer-token requirement so that:
//   • Pi devices / curl can POST to /ingest without a browser session
//   • UI link-based downloads (GET /export/oscal) work without JS fetch
// AI-query, webhook-test, and replay carry outbound SSRF or AI-credential risk
// and are gated with requireAuth + requireAdmin individually.

// ── FAM-LAG: Log Aggregation, Search & Sift Suite ────────────────────────────
// GP-#1854–#1883 · 30 sovereign log intelligence mechanisms
// Verticals: Nuclear (NRC 10 CFR 73), OT (IEC 62443), CMMC L2, FedRAMP,
//            NERC CIP-007/CIP-008, NIST SP 800-92/800-53
//
// GP-#1854 · LGSR-CR — Log Stream Router: multi-source ingest coordinator
// GP-#1855 · LGES-CR — Log Event Schema: typed events + CRTA binding
// GP-#1856 · LGBD-CR — Log Batch Deduplicator: fingerprint-based dedup
// GP-#1857 · LGMR-CR — Log Merkle Root: tamper-evident batch Merkle chain
// GP-#1858 · LGSB-CR — Log Sovereignty Bundle: offline Pi archive + sync
// GP-#1859 · LGTF-CR — Log Timeframe Filter: exact/relative window + attestation
// GP-#1860 · LGEF-CR — Log Effect Filter: semantic effect classification
// GP-#1861 · LGPF-CR — Log Pattern Filter: regex + semantic pattern matching
// GP-#1862 · LGFS-CR — Log Full-Text Search: indexed FTS over log corpus
// GP-#1863 · LGVS-CR — Log Vector Search: semantic similarity search
// GP-#1864 · LGCX-CR — Log Cross-Correlation: causal linking across nodes
// GP-#1865 · LGSH-CR — Log Shard Handler: distributed fleet search
// GP-#1866 · LGAI-CR — Log AI Query: natural language Q&A over logs
// GP-#1867 · LGCA-CR — Log Causal Analyzer: what caused what
// GP-#1868 · LGIM-CR — Log Impact Mapper: what problems did this cause
// GP-#1869 · LGML-CR — Log ML Anomaly: unsupervised anomaly detection
// GP-#1870 · LGSP-CR — Log Signature Profile: per-node behavioral baseline
// GP-#1871 · LGRE-CR — Log Replay Engine: temporal incident reconstruction
// GP-#1872 · LGCM-CR — Log Compliance Mapper: events → regulatory citations
// GP-#1873 · LGNE-CR — Log NERC CIP Evidence: CIP-007/CIP-008 bridge
// GP-#1874 · LGNR-CR — Log NRC Evidence: 10 CFR 73.54 log bridge
// GP-#1875 · LGCL-CR — Log CMMC Evidence: AU domain log chain
// GP-#1876 · LGFR-CR — Log FedRAMP Evidence: AU-2/AU-3 log chain
// GP-#1877 · LGOT-CR — Log OT Protocol: IEC 62443 OT-specific ingest
// GP-#1878 · LGAL-CR — Log Alert Engine: threshold triggers + CRTA receipts
// GP-#1879 · LGWH-CR — Log Webhook Bridge: Slack/Teams/SIEM push
// GP-#1880 · LGSC-CR — Log SIEM Connector: Splunk/Elastic/Sentinel export
// GP-#1881 · LGEX-CR — Log OSCAL Export: AU-evidence bundle
// GP-#1882 · LGRT-CR — Log Retention Tier: hot/warm/cold + attestation
// GP-#1883 · LGDV-CR — Log Dashboard Oracle: real-time aggregation analytics
// GP-#1884 · LGCO-CR — Log Capacity Oracle: insert-rate + time-to-full estimation
// GP-#1885 · LGWA-CR — Log WORM Archive: AU-9 compliant separate-location store
//            Satisfies: NIST SP 800-92 §4.3, AU-9(2), FedRAMP AU-11, CMMC AU.L2-3.3.2

// ── Table bootstrap ────────────────────────────────────────────────────────────
let tablesReady = false;
async function ensureTables() {
  if (tablesReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS log_agg_events (
      id          SERIAL PRIMARY KEY,
      node_id     TEXT NOT NULL,
      source      TEXT NOT NULL,
      event_type  TEXT NOT NULL,
      severity    TEXT NOT NULL DEFAULT 'info',
      effect      TEXT[] NOT NULL DEFAULT '{}',
      message     TEXT NOT NULL,
      metadata    JSONB DEFAULT '{}',
      batch_id    TEXT,
      crta_hash   TEXT,
      prev_crta_hash TEXT,
      ts          TEXT NOT NULL,
      created_at  TIMESTAMPTZ DEFAULT NOW() NOT NULL
    );
    CREATE INDEX IF NOT EXISTS log_agg_events_node_id_idx   ON log_agg_events (node_id);
    CREATE INDEX IF NOT EXISTS log_agg_events_ts_idx         ON log_agg_events (ts);
    CREATE INDEX IF NOT EXISTS log_agg_events_created_at_idx ON log_agg_events (created_at);
    CREATE INDEX IF NOT EXISTS log_agg_events_event_type_idx ON log_agg_events (event_type);
    CREATE INDEX IF NOT EXISTS log_agg_events_severity_idx   ON log_agg_events (severity);
    CREATE INDEX IF NOT EXISTS log_agg_events_batch_id_idx   ON log_agg_events (batch_id);
    CREATE INDEX IF NOT EXISTS log_agg_events_message_fts_idx
      ON log_agg_events USING gin(to_tsvector('english', message));

    CREATE TABLE IF NOT EXISTS log_agg_alerts (
      id          SERIAL PRIMARY KEY,
      name        TEXT NOT NULL,
      event_type  TEXT,
      severity    TEXT,
      effect      TEXT,
      node_id     TEXT,
      threshold   INTEGER NOT NULL DEFAULT 1,
      window_min  INTEGER NOT NULL DEFAULT 5,
      action      TEXT NOT NULL DEFAULT 'log',
      webhook_url TEXT,
      last_fired_at TEXT,
      crta_hash   TEXT,
      created_at  TIMESTAMPTZ DEFAULT NOW() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS log_agg_baselines (
      id          SERIAL PRIMARY KEY,
      node_id     TEXT NOT NULL,
      event_type  TEXT NOT NULL,
      mean_rate   DOUBLE PRECISION NOT NULL DEFAULT 0,
      stddev_rate DOUBLE PRECISION NOT NULL DEFAULT 0,
      sample_days INTEGER NOT NULL DEFAULT 0,
      updated_at  TIMESTAMPTZ DEFAULT NOW() NOT NULL,
      UNIQUE (node_id, event_type)
    );

    CREATE TABLE IF NOT EXISTS log_agg_maintenance_windows (
      id               SERIAL PRIMARY KEY,
      node_id          TEXT NOT NULL UNIQUE,
      maintenance_until TIMESTAMPTZ NOT NULL,
      note             TEXT NOT NULL DEFAULT '',
      crta_hash        TEXT,
      opened_by        TEXT NOT NULL DEFAULT 'operator',
      created_at       TIMESTAMPTZ DEFAULT NOW() NOT NULL
    );
    CREATE INDEX IF NOT EXISTS log_agg_mw_node_id_idx ON log_agg_maintenance_windows (node_id);
    CREATE INDEX IF NOT EXISTS log_agg_mw_until_idx   ON log_agg_maintenance_windows (maintenance_until);
    -- NKSCV-CR: per-node inline (bump-in-the-wire) deployment status
    -- Updated whenever a NKSCV-CR receipt is ingested via /api/log-agg/ingest
    CREATE TABLE IF NOT EXISTS log_agg_node_inline (
      node_id       TEXT PRIMARY KEY,
      inline_mode   BOOLEAN NOT NULL DEFAULT false,
      lan_iface     TEXT,
      wan_iface     TEXT,
      nfqueue_num   INTEGER,
      nkscv_hash    TEXT,
      last_receipt_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS log_agg_node_inline_inline_idx ON log_agg_node_inline (inline_mode);

    -- ── LGWA-CR GP-#1885: Compliance WORM Archive ──────────────────────────────
    -- Separate-location store meeting NIST SP 800-92 §4.3 / AU-9(2).
    -- Only INSERTs are permitted — a trigger rejects UPDATE/DELETE at DB level.
    CREATE TABLE IF NOT EXISTS log_agg_compliance_archive (
      id            SERIAL PRIMARY KEY,
      snapshot_id   TEXT NOT NULL UNIQUE,       -- UUID
      from_ts       TEXT NOT NULL,              -- ISO window start
      to_ts         TEXT NOT NULL,              -- ISO window end
      event_count   INTEGER NOT NULL DEFAULT 0,
      receipt_type  TEXT NOT NULL DEFAULT 'all',-- pi | hub | edge | all
      crta_hash     TEXT NOT NULL,              -- CRTA seal of the bundle
      prev_crta_hash TEXT,                      -- chain linkage
      bundle_ndjson TEXT NOT NULL DEFAULT '',   -- NDJSON payload
      auto_snapshot BOOLEAN NOT NULL DEFAULT false,
      created_by    TEXT NOT NULL DEFAULT 'system',
      created_at    TIMESTAMPTZ DEFAULT NOW() NOT NULL
    );
    CREATE INDEX IF NOT EXISTS log_agg_ca_created_idx     ON log_agg_compliance_archive (created_at DESC);
    CREATE INDEX IF NOT EXISTS log_agg_ca_receipt_idx     ON log_agg_compliance_archive (receipt_type);
    CREATE INDEX IF NOT EXISTS log_agg_ca_snapshot_id_idx ON log_agg_compliance_archive (snapshot_id);

    -- Immutability trigger: compliance archive rows can never be modified after insert
    CREATE OR REPLACE FUNCTION log_agg_compliance_archive_worm()
    RETURNS TRIGGER LANGUAGE plpgsql AS $$
    BEGIN
      RAISE EXCEPTION 'LGWA-CR: compliance archive is write-once; UPDATE/DELETE not permitted (AU-9 / NIST SP 800-92 §4.3)';
    END;
    $$;
    DROP TRIGGER IF EXISTS log_agg_compliance_archive_worm_trigger ON log_agg_compliance_archive;
    CREATE TRIGGER log_agg_compliance_archive_worm_trigger
      BEFORE UPDATE OR DELETE ON log_agg_compliance_archive
      FOR EACH ROW EXECUTE FUNCTION log_agg_compliance_archive_worm();
  `);
  console.log("[log-agg] DB tables ready (FAM-LAG GP-#1854–#1885 + LGWA WORM archive + maintenance windows)");
  tablesReady = true;
}

// ── Maintenance window helper ─────────────────────────────────────────────────
// Returns true if the node has an active (non-expired) maintenance window.
async function isNodeInMaintenance(nodeId: string): Promise<boolean> {
  const { rows } = await pool.query<{ maintenance_until: string }>(
    `SELECT maintenance_until FROM log_agg_maintenance_windows
     WHERE node_id = $1 AND maintenance_until > NOW() LIMIT 1`,
    [nodeId]);
  return rows.length > 0;
}

// ─────────────────────────────────────────────────────────────────────────────
// MAINTENANCE WINDOWS — Hot-swap planned-maintenance marker
// GP-#1884 · LGMW-CR — Maintenance Window Gate
//
// GET    /api/log-agg/maintenance          — list all active windows
// POST   /api/log-agg/maintenance/:nodeId  — open/extend a window
// DELETE /api/log-agg/maintenance/:nodeId  — close a window early
// ─────────────────────────────────────────────────────────────────────────────

router.get("/maintenance",
  requireAuth as (req: Request, res: Response, next: NextFunction) => void,
  requireAdmin as (req: Request, res: Response, next: NextFunction) => void,
  async (_req: Request, res: Response) => {
  try {
    await ensureTables();
    const { rows } = await pool.query(
      `SELECT node_id, maintenance_until, note, opened_by, crta_hash, created_at
       FROM log_agg_maintenance_windows
       WHERE maintenance_until > NOW()
       ORDER BY maintenance_until ASC`
    );
    res.json({ ok: true, windows: rows });
  } catch (e) {
    res.status(500).json({ ok: false, error: (e as Error).message });
  }
});

router.post("/maintenance/:nodeId",
  requireAuth as (req: Request, res: Response, next: NextFunction) => void,
  requireAdmin as (req: Request, res: Response, next: NextFunction) => void,
  async (req: Request, res: Response) => {
  try {
    await ensureTables();
    const nodeId = String(Array.isArray(req.params.nodeId) ? req.params.nodeId[0] : req.params.nodeId);
    const { durationMin = 60, note = "", openedBy = "operator" } = req.body as {
      durationMin?: number; note?: string; openedBy?: string;
    };
    if (!nodeId?.trim()) { res.status(400).json({ ok: false, error: "nodeId is required" }); return; }
    const dur = Math.max(1, Math.min(durationMin, 1440)); // cap at 24 h
    const until = new Date(Date.now() + dur * 60_000).toISOString();
    const ts = new Date().toISOString();
    const hash = crtaHash("LGMW", nodeId, note, openedBy, String(dur), ts);

    await pool.query(
      `INSERT INTO log_agg_maintenance_windows (node_id, maintenance_until, note, opened_by, crta_hash)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (node_id) DO UPDATE
         SET maintenance_until = EXCLUDED.maintenance_until,
             note              = EXCLUDED.note,
             opened_by         = EXCLUDED.opened_by,
             crta_hash         = EXCLUDED.crta_hash,
             created_at        = NOW()`,
      [nodeId, until, note, openedBy, hash]);

    res.status(201).json({
      ok: true, nodeId, maintenanceUntil: until, durationMin: dur,
      receipt: { type: "LGMW-CR", gp: "GP-#1884", nodeId, maintenanceUntil: until, hash, ts },
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: (e as Error).message });
  }
});

router.delete("/maintenance/:nodeId",
  requireAuth as (req: Request, res: Response, next: NextFunction) => void,
  requireAdmin as (req: Request, res: Response, next: NextFunction) => void,
  async (req: Request, res: Response) => {
  try {
    await ensureTables();
    const nodeId = String(Array.isArray(req.params.nodeId) ? req.params.nodeId[0] : req.params.nodeId);
    const { rowCount } = await pool.query(
      `DELETE FROM log_agg_maintenance_windows WHERE node_id = $1`, [nodeId]);
    if (!rowCount) { res.status(404).json({ ok: false, error: "No maintenance window found for this node" }); return; }
    const ts = new Date().toISOString();
    res.json({
      ok: true, nodeId, closed: true,
      receipt: { type: "LGMW-CR", gp: "GP-#1884", action: "close", nodeId, ts,
                 hash: crtaHash("LGMW-CLOSE", nodeId, ts) },
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: (e as Error).message });
  }
});

// ── CRTA hash helper (GP-#1855 LGES-CR) ──────────────────────────────────────
function crtaHash(...parts: string[]): string {
  return crypto.createHash("sha256").update(parts.join(":")).digest("hex");
}

// ── Merkle root over a batch (GP-#1857 LGMR-CR) ──────────────────────────────
function merkleRoot(hashes: string[]): string {
  if (!hashes.length) return crtaHash("EMPTY");
  let level = [...hashes];
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left  = level[i];
      const right = level[i + 1] ?? left;
      next.push(crtaHash(left, right));
    }
    level = next;
  }
  return level[0];
}

// ── Compliance mapping table (GP-#1872–#1877) ─────────────────────────────────
const COMPLIANCE_MAP: Record<string, { reg: string; citation: string; domain: string }[]> = {
  "rejected-packet": [
    { reg: "NERC CIP", citation: "CIP-007-6 R1 (Ports and Services)", domain: "network" },
    { reg: "IEC 62443", citation: "SR 6.1 (Audit Log Accessibility)", domain: "ot" },
    { reg: "NIST SP 800-53", citation: "SI-4 (System Monitoring)", domain: "federal" },
    { reg: "FedRAMP", citation: "AU-2 (Event Logging)", domain: "federal" },
  ],
  "auth-failure": [
    { reg: "CMMC L2", citation: "AU.L2-3.3.1 (Create and Retain Audit Logs)", domain: "cmmc" },
    { reg: "CMMC L2", citation: "IA.L2-3.5.3 (Multifactor Authentication)", domain: "cmmc" },
    { reg: "NRC", citation: "10 CFR 73.54(c)(2) (Access Control)", domain: "nuclear" },
    { reg: "FedRAMP", citation: "IA-5 (Authenticator Management)", domain: "federal" },
    { reg: "NERC CIP", citation: "CIP-007-6 R5 (System Access Controls)", domain: "network" },
  ],
  "anomaly": [
    { reg: "CMMC L2", citation: "AU.L2-3.3.5 (Correlate Audit Review)", domain: "cmmc" },
    { reg: "NIST SP 800-92", citation: "§3.2 (Log Analysis)", domain: "federal" },
    { reg: "IEC 62443", citation: "SR 6.2 (Continuous Monitoring)", domain: "ot" },
    { reg: "FedRAMP", citation: "AU-6 (Audit Record Review, Analysis, Reporting)", domain: "federal" },
  ],
  "policy-violation": [
    { reg: "CMMC L2", citation: "CM.L2-3.4.2 (Configuration Settings)", domain: "cmmc" },
    { reg: "NRC", citation: "10 CFR 73.54(d) (Monitoring and Assessment)", domain: "nuclear" },
    { reg: "FedRAMP", citation: "CA-7 (Continuous Monitoring)", domain: "federal" },
  ],
  "config-change": [
    { reg: "NERC CIP", citation: "CIP-010-4 R1 (Configuration Change Management)", domain: "network" },
    { reg: "CMMC L2", citation: "CM.L2-3.4.3 (User-Installed Software)", domain: "cmmc" },
    { reg: "IEC 62443", citation: "SR 7.6 (Network and Security Configuration Settings)", domain: "ot" },
    { reg: "NRC", citation: "10 CFR 73.54(b)(3) (Change Control)", domain: "nuclear" },
  ],
  "malware-detected": [
    { reg: "CMMC L2", citation: "SI.L2-3.14.2 (Malicious Code Protection)", domain: "cmmc" },
    { reg: "NERC CIP", citation: "CIP-007-6 R3 (Security Patch Management)", domain: "network" },
    { reg: "NRC", citation: "10 CFR 73.54(c)(4) (Malicious Code Protection)", domain: "nuclear" },
    { reg: "FedRAMP", citation: "SI-3 (Malicious Code Protection)", domain: "federal" },
  ],
  "data-exfiltration": [
    { reg: "CMMC L2", citation: "MP.L2-3.8.3 (Sanitize or Destroy CUI)", domain: "cmmc" },
    { reg: "NIST SP 800-53", citation: "AU-9 (Protection of Audit Information)", domain: "federal" },
    { reg: "NRC", citation: "10 CFR 73.54(a)(2) (Protect Digital Assets)", domain: "nuclear" },
  ],
  "service-disruption": [
    { reg: "NERC CIP", citation: "CIP-008-6 R1 (Incident Response Plan)", domain: "network" },
    { reg: "CMMC L2", citation: "IR.L2-3.6.1 (Incident Response Capability)", domain: "cmmc" },
    { reg: "NRC", citation: "10 CFR 73.54(c)(5) (Incident Response)", domain: "nuclear" },
    { reg: "FedRAMP", citation: "IR-4 (Incident Handling)", domain: "federal" },
  ],
  "ot-protocol-violation": [
    { reg: "IEC 62443", citation: "SR 3.1 (Communication Integrity)", domain: "ot" },
    { reg: "NERC CIP", citation: "CIP-005-7 R1 (Electronic Security Perimeter)", domain: "network" },
    { reg: "NRC", citation: "10 CFR 73.54(c)(1) (Communication and Connectivity Controls)", domain: "nuclear" },
  ],
  "encryption-failure": [
    { reg: "CMMC L2", citation: "SC.L2-3.13.8 (Implement Cryptographic Mechanisms)", domain: "cmmc" },
    { reg: "FedRAMP", citation: "SC-8 (Transmission Confidentiality and Integrity)", domain: "federal" },
    { reg: "NIST SP 800-53", citation: "SC-13 (Cryptographic Protection)", domain: "federal" },
  ],
};

function getComplianceMappings(eventType: string) {
  return COMPLIANCE_MAP[eventType] ?? [
    { reg: "NIST SP 800-92", citation: "§3.1 (Log Management Policy)", domain: "federal" },
    { reg: "CMMC L2", citation: "AU.L2-3.3.1 (Create and Retain Audit Logs)", domain: "cmmc" },
  ];
}

// ── AI log query helper (GP-#1866 LGAI-CR) ───────────────────────────────────
async function callLogAI(systemPrompt: string, userPrompt: string): Promise<string> {
  const ep = resolveOpenAICompatEndpoint();
  if (!ep.isLocal && !ep.apiKey) return "AI unavailable — set AI_PROVIDER_DEFAULT=local or configure AI_INTEGRATIONS_OPENAI_API_KEY.";
  try {
    const res = await fetch(`${ep.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ep.apiKey}` },
      body: JSON.stringify({
        model: ep.model,
        messages: [{ role: "system", content: systemPrompt }, { role: "user", content: userPrompt }],
        max_tokens: 800,
        temperature: 0.2,
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`AI ${res.status}`);
    const j = await res.json() as { choices: { message: { content: string } }[] };
    return j.choices?.[0]?.message?.content?.trim() ?? "No response from AI.";
  } catch (e) {
    return `AI query failed: ${(e as Error).message}`;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// GP-#1854 · LGSR-CR + GP-#1855 · LGES-CR + GP-#1856 · LGBD-CR
// GP-#1857 · LGMR-CR + GP-#1858 · LGSB-CR
// POST /api/log-agg/ingest  ← Pi devices POST without a browser session
// Requires Bearer token: KOJIE_API_KEY (GP nodes) or PENTEST_API_KEY (pentest nodes)
// ─────────────────────────────────────────────────────────────────────────────

// Machine-auth gate for Pi ingest: no Clerk session, but still requires a key.
function requireIngestKey(req: Request, res: Response): boolean {
  const authHeader = req.headers.authorization ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const kojieKey   = process.env.KOJIE_API_KEY?.trim()   ?? "";
  const pentestKey = process.env.PENTEST_API_KEY?.trim() ?? "";
  const valid = (kojieKey   && token === kojieKey)
             || (pentestKey && token === pentestKey);
  if (!valid) {
    res.status(401).json({ ok: false, error: "Ingest requires a valid Bearer token (KOJIE_API_KEY or PENTEST_API_KEY)." });
    return false;
  }
  return true;
}

// Public, metadata-only readiness probe for an on-device installer and the
// post-install smoke test. It intentionally exposes neither event data nor
// configuration values, and it is kept separate from authenticated search,
// export, and maintenance endpoints below.
publicLogAggRouter.get("/install-readiness", async (_req: Request, res: Response) => {
  try {
    await ensureTables();
    const { rows } = await pool.query<{ events_table: string | null; archive_table: string | null }>(
      `SELECT
        to_regclass('public.log_agg_events')::text AS events_table,
        to_regclass('public.log_agg_compliance_archive')::text AS archive_table`
    );
    const tables = rows[0];
    const ready = Boolean(tables?.events_table && tables?.archive_table);
    const checkedAt = new Date().toISOString();
    const receipt = buildInstallationReadinessReceipt({
      releaseVersion: "governance-log-aggregation",
      bundleDigest: crypto.createHash("sha256").update("governance-log-aggregation/local-readiness/v1").digest("hex"),
      componentVersions: { "governance-log-aggregation": "local-readiness" },
      startedAt: checkedAt,
      issuedAt: checkedAt,
      completedAt: checkedAt,
      installer: "governance-log-aggregation/install-readiness",
      readiness: {
        api: { ready, detail: "The local log aggregation readiness endpoint and table bootstrap completed." },
        postgresql: { ready, detail: "PostgreSQL catalog query for local logging tables completed." },
        auditStorage: { ready, detail: "The local write-once compliance archive table is available." },
        nucleusEncoder: { required: false, ready: false, detail: "This logging-only probe does not test a Nucleus encoder." },
        nucleusDecoder: { required: false, ready: false, detail: "This logging-only probe does not test a Nucleus decoder." },
        ollama: { required: false, ready: false, detail: "This logging-only probe does not test an Ollama runtime." },
        model: { required: false, ready: false, detail: "This logging-only probe does not test a local model." },
        govRnd: { required: false, ready: false, detail: "This logging-only probe does not test Gov R&D services." },
        webSurfaces: { required: false, ready: false, detail: "This logging-only probe does not test web surfaces." },
      },
      dependencies: [
        { name: "log_agg_events", present: Boolean(tables?.events_table), detail: "Local event store table." },
        { name: "log_agg_compliance_archive", present: Boolean(tables?.archive_table), detail: "Local write-once archive table." },
      ],
    });
    res.status(ready ? 200 : 503).json({
      ok: ready,
      service: "governance-log-aggregation",
      mode: "local-readiness",
      checks: {
        eventStore: Boolean(tables?.events_table),
        writeOnceArchive: Boolean(tables?.archive_table),
      },
      checkedAt,
      note: "This confirms local logging initialization only; it is not a compliance certification.",
      ...receipt,
    });
  } catch (error) {
    const checkedAt = new Date().toISOString();
    const receipt = buildInstallationReadinessReceipt({
      releaseVersion: "governance-log-aggregation",
      bundleDigest: crypto.createHash("sha256").update("governance-log-aggregation/local-readiness/v1").digest("hex"),
      componentVersions: { "governance-log-aggregation": "local-readiness" },
      startedAt: checkedAt,
      issuedAt: checkedAt,
      completedAt: checkedAt,
      installer: "governance-log-aggregation/install-readiness",
      readiness: Object.fromEntries([
        "api", "postgresql", "nucleusEncoder", "nucleusDecoder", "ollama",
        "model", "govRnd", "auditStorage", "webSurfaces",
      ].map((domain) => [domain, { ready: false, detail: `Readiness probe failed before ${domain} could be checked.` }])),
      dependencies: [{ name: "postgresql", present: false, detail: "The readiness probe could not query PostgreSQL." }],
    });
    res.status(503).json({
      ok: false,
      service: "governance-log-aggregation",
      mode: "local-readiness",
      error: error instanceof Error ? error.message : "Logging readiness check failed.",
      checkedAt,
      ...receipt,
    });
  }
});

publicLogAggRouter.post("/ingest", async (req: Request, res: Response) => {
  if (!requireIngestKey(req, res)) return;
  try {
    await ensureTables();

    // ── NKSCV-CR inline receipt fast-path ────────────────────────────────────
    // A Pi can POST a bare NKSCV-CR JSON object (from nucleus-kiss-install.sh)
    // directly to this endpoint.  Detect by top-level receiptType field.
    const body = req.body as Record<string, unknown>;
    if (body?.receiptType === "NKSCV-CR" || body?.receiptType === "NKSIB-CR") {
      const nid      = String(body.nodeId ?? "");
      const isInline = body.inline_mode === true || body.inlineMode === true;
      if (nid) {
        await pool.query(
          `INSERT INTO log_agg_node_inline (node_id, inline_mode, lan_iface, wan_iface, nfqueue_num, nkscv_hash, last_receipt_at)
           VALUES ($1, $2, $3, $4, $5, $6, NOW())
           ON CONFLICT (node_id) DO UPDATE SET
             inline_mode = EXCLUDED.inline_mode,
             lan_iface   = EXCLUDED.lan_iface,
             wan_iface   = EXCLUDED.wan_iface,
             nfqueue_num = EXCLUDED.nfqueue_num,
             nkscv_hash  = EXCLUDED.nkscv_hash,
             last_receipt_at = NOW()`,
          [
            nid, isInline,
            isInline ? (body.lan_iface ?? null) : null,
            isInline ? (body.wan_iface ?? null) : null,
            isInline ? (body.nfqueue_num ?? null) : null,
            body.nkscvHash ?? body.receiptHash ?? null,
          ]
        );
      }
      const ts = new Date().toISOString();
      res.json({
        ok: true,
        receipt: {
          type: "NKSCV-CR",
          gp: "GP-NP-61",
          nodeId: nid,
          inline_mode: isInline,
          ts,
          hash: crtaHash("NKSCV", nid, String(isInline), ts),
        },
      });
      return;
    }

    const events: {
      nodeId: string; source: string; eventType: string; severity?: string;
      effect?: string[]; message: string; metadata?: Record<string, unknown>; ts: string;
    }[] = Array.isArray(req.body) ? req.body : req.body.events ?? [];

    if (!events.length) { res.status(400).json({ ok: false, error: "No events provided" }); return; }

    const batchId   = `LGMR-${crypto.randomUUID()}`;
    const inserted: string[] = [];
    const dupes:    string[] = [];

    // Get prev CRTA head per node for chain continuity (LGES-CR)
    const nodeIds = [...new Set(events.map(e => e.nodeId))];
    const prevMap: Record<string, string> = {};

    for (const nid of nodeIds) {
      const { rows: prev } = await pool.query<{ crta_hash: string }>(
        `SELECT crta_hash FROM log_agg_events WHERE node_id = $1 ORDER BY ts DESC LIMIT 1`, [nid]);
      prevMap[nid] = prev[0]?.crta_hash ?? "GENESIS";
    }
    const maintenanceCache: Record<string, boolean> = {};
    for (const nid of nodeIds) {
      maintenanceCache[nid] = await isNodeInMaintenance(nid);
    }

    // Only these two event types are suppressed during a maintenance window —
    // exactly the ones that generate false POAM items during a planned hot-swap.
    // All other event types (auth-failure, policy-violation, etc.) are never
    // suppressed, even when the node is inside a maintenance window.
    const MAINTENANCE_SENSITIVE_TYPES = new Set(["node-offline", "heartbeat-lapse"]);

    const batchHashes: string[] = [];
    for (const ev of events) {
      // LGBD-CR: dedup fingerprint = nodeId + eventType + message + ts
      const fingerprint = crtaHash(ev.nodeId, ev.eventType, ev.message, ev.ts);
      const existing = await pool.query(
        `SELECT id FROM log_agg_events WHERE crta_hash = $1 OR (node_id=$2 AND event_type=$3 AND message=$4 AND ts=$5) LIMIT 1`,
        [fingerprint, ev.nodeId, ev.eventType, ev.message, ev.ts]);
      if (existing.rows.length) { dupes.push(fingerprint); continue; }

      // LGMW-CR: tag planned-maintenance events so the CMMC gap analyser can
      // skip them.  Only node-offline / heartbeat-lapse event types are tagged;
      // other events (e.g. genuine policy violations) are NOT suppressed even
      // when the node is in a maintenance window.
      //
      // SECURITY: strip any inbound `planned_maintenance` field supplied by the
      // client before we apply server-controlled tagging.  This prevents a
      // caller from forcing compliance exclusion on arbitrary event types by
      // sending `planned_maintenance: true` themselves.
      const inMaintenance = maintenanceCache[ev.nodeId] ?? false;
      const isMaintenanceSensitive = MAINTENANCE_SENSITIVE_TYPES.has(ev.eventType);
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { planned_maintenance: _strip, ...sanitizedMetadata } =
        ((ev.metadata ?? {}) as Record<string, unknown>);
      const taggedMetadata: Record<string, unknown> = { ...sanitizedMetadata };
      if (inMaintenance && isMaintenanceSensitive) {
        taggedMetadata.planned_maintenance = true;
        taggedMetadata.maintenance_note = "Event occurred during a declared maintenance window";
      }

      const prevCrta = prevMap[ev.nodeId] ?? "GENESIS";
      const hash = crtaHash(ev.nodeId, ev.eventType, ev.message, ev.ts, prevCrta);
      prevMap[ev.nodeId] = hash;
      batchHashes.push(hash);

      await pool.query(
        `INSERT INTO log_agg_events (node_id, source, event_type, severity, effect, message, metadata, batch_id, crta_hash, prev_crta_hash, ts)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [ev.nodeId, ev.source ?? "manual", ev.eventType, ev.severity ?? "info",
         ev.effect ?? [], ev.message, JSON.stringify(taggedMetadata),
         batchId, hash, prevCrta, ev.ts]);
      inserted.push(hash);

      // ── NKSCV-CR inline receipt embedded in event metadata ────────────────
      // When the Pi sends a standard log event whose metadata carries a
      // NKSCV-CR receipt, upsert the per-node inline status table so the
      // fleet panel can surface the INLINE badge without a separate call.
      const meta = ev.metadata as Record<string, unknown> | undefined;
      if (
        ev.eventType === "nkscv-install" ||
        meta?.receiptType === "NKSCV-CR"
      ) {
        const isInline = meta?.inline_mode === true || meta?.inlineMode === true;
        await pool.query(
          `INSERT INTO log_agg_node_inline (node_id, inline_mode, lan_iface, wan_iface, nfqueue_num, nkscv_hash, last_receipt_at)
           VALUES ($1, $2, $3, $4, $5, $6, NOW())
           ON CONFLICT (node_id) DO UPDATE SET
             inline_mode = EXCLUDED.inline_mode,
             lan_iface   = EXCLUDED.lan_iface,
             wan_iface   = EXCLUDED.wan_iface,
             nfqueue_num = EXCLUDED.nfqueue_num,
             nkscv_hash  = EXCLUDED.nkscv_hash,
             last_receipt_at = NOW()`,
          [
            ev.nodeId, isInline,
            isInline ? (meta?.lan_iface ?? null) : null,
            isInline ? (meta?.wan_iface ?? null) : null,
            isInline ? (meta?.nfqueue_num ?? null) : null,
            meta?.nkscvHash ?? meta?.receiptHash ?? null,
          ]
        );
      }
    }

    // LGMR-CR: Merkle root over the batch
    const batchMerkleRoot = merkleRoot(batchHashes);
    const batchCrta = crtaHash("LGMR", batchId, batchMerkleRoot, new Date().toISOString());

    res.json({
      ok: true, inserted: inserted.length, duplicates: dupes.length,
      batchId, merkleRoot: batchMerkleRoot,
      receipt: { type: "LGMR-CR", gp: "GP-#1857", batchId, merkleRoot: batchMerkleRoot, batchCrta,
                 inventions: ["LGSR-CR GP-#1854", "LGES-CR GP-#1855", "LGBD-CR GP-#1856", "LGMR-CR GP-#1857"] },
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: (e as Error).message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GP-#1859 · LGTF-CR + GP-#1860 · LGEF-CR + GP-#1861 · LGPF-CR
// GP-#1862 · LGFS-CR + GP-#1863 · LGVS-CR + GP-#1865 · LGSH-CR
// GET /api/log-agg/search
// ?from=ISO&to=ISO&nodeId=&eventType=&severity=&effect=&q=&receiptType=pi|hub|edge|all&limit=100&offset=0
// ─────────────────────────────────────────────────────────────────────────────
// Receipt type classification (derived from source field — no schema change needed):
//   pi   → source starts with "pi-" OR node_id starts with "pi-"
//   hub  → source starts with "hub-" OR source IN ('hub','api-server','hub-provision','hub-watchdog')
//   edge → source starts with "edge-"
//   all  → no filter (default)
// ─────────────────────────────────────────────────────────────────────────────
router.get("/search",
  requireAdmin as (req: Request, res: Response, next: NextFunction) => void,
  requireAuth as (req: Request, res: Response, next: NextFunction) => void, async (req: Request, res: Response) => {
  try {
    await ensureTables();
    const {
      from, to, nodeId, eventType, severity, effect, q,
      receiptType, limit = "100", offset = "0",
    } = req.query as Record<string, string>;

    // ── Build WHERE clause — start with empty params array (fixes double-init bug) ──
    const params: (string | number)[] = [];
    const clauses: string[] = [];
    let p = 1;

    // Time window — LGTF-CR GP-#1859
    if (from)   { clauses.push(`ts >= $${p++}`); params.push(from); }
    if (to)     { clauses.push(`ts <= $${p++}`); params.push(to); }

    // Node filter — LGSH-CR GP-#1865
    if (nodeId) { clauses.push(`node_id = $${p++}`); params.push(nodeId); }

    // Event type exact match — LGPF-CR GP-#1861
    if (eventType?.trim()) { clauses.push(`event_type = $${p++}`); params.push(eventType.trim()); }

    // Severity filter
    if (severity?.trim()) { clauses.push(`severity = $${p++}`); params.push(severity.trim()); }

    // Effect filter — LGEF-CR GP-#1860 (checks if the effect value is in the effect[] array)
    if (effect?.trim()) { clauses.push(`$${p++} = ANY(effect)`); params.push(effect.trim()); }

    // Full-text search over message — LGFS-CR GP-#1862
    if (q?.trim()) {
      clauses.push(`to_tsvector('english', message) @@ plainto_tsquery('english', $${p++})`);
      params.push(q.trim());
    }

    // Receipt type drill-down — LGSH-CR GP-#1865 extension
    if (receiptType && receiptType !== "all") {
      if (receiptType === "pi") {
        clauses.push(`(source ILIKE 'pi-%' OR node_id ILIKE 'pi-%')`);
      } else if (receiptType === "hub") {
        clauses.push(`(source ILIKE 'hub-%' OR source IN ('hub','api-server','hub-provision','hub-watchdog','hub-api'))`);
      } else if (receiptType === "edge") {
        clauses.push(`(source ILIKE 'edge-%')`);
      }
    }

    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const lim = Math.min(parseInt(limit, 10) || 100, 1000);
    const off = parseInt(offset, 10) || 0;

    type EventRow = {
      id: number; node_id: string; source: string; event_type: string;
      severity: string; effect: string[]; message: string; metadata: unknown;
      batch_id: string; crta_hash: string; prev_crta_hash: string;
      ts: string; created_at: string;
    };
    const [rowsResult, countResult] = await Promise.all([
      pool.query<EventRow>(
        `SELECT * FROM log_agg_events ${where} ORDER BY ts DESC LIMIT $${p} OFFSET $${p+1}`,
        [...params, lim, off]),
      pool.query<{ total: string }>(
        `SELECT COUNT(*)::text AS total FROM log_agg_events ${where}`, params),
    ]);

    const rows  = rowsResult.rows;
    const total = parseInt(countResult.rows[0]?.total ?? "0", 10);
    const queryTs = new Date().toISOString();
    const receipt = {
      type: "LGSP-CR", gp: "GP-#1870",
      eventCount: rows.length, total, limit: lim, offset: off,
      filters: { from, to, nodeId, eventType, severity, effect, q, receiptType },
      ts: queryTs, hash: crtaHash("LGSP", String(rows.length), String(total), receiptType ?? "all", queryTs),
    };

    res.json({ ok: true, events: rows, total, limit: lim, offset: off, receipt });
  } catch (e) {
    res.status(500).json({ ok: false, error: (e as Error).message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GP-#1866 · LGAI-CR + GP-#1867 · LGCA-CR + GP-#1868 · LGIM-CR
// POST /api/log-agg/query
// { question: string, from?: ISO, to?: ISO, nodeId?: string, maxEvents?: number }
// Natural language Q&A over the log corpus
// ─────────────────────────────────────────────────────────────────────────────
router.post("/explain", rateLimit({ windowMs: 60_000, limit: 6, standardHeaders: true, legacyHeaders: false }), async (req: Request, res: Response): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  const input = ExplainOperationalLogBody.strict().safeParse(req.body);
  if (!input.success || Object.keys(req.query).length) {
    res.status(400).json({ error: "Choose one retained log entry to explain." }); return;
  }
  try {
    // Read only existing custody. Explanation never bootstraps or changes tables.
    const { rows } = await pool.query<ExplanationLog>(
      "SELECT id, ts, node_id, source, severity, event_type, message FROM log_agg_events WHERE id = $1 LIMIT 1",
      [input.data.eventId],
    );
    if (!rows.length) { res.status(404).json({ error: "The selected log entry is no longer available." }); return; }
    const explanation = await explainOperationalLog(rows[0]);
    res.json(ExplainOperationalLogResponse.parse(explanation));
  } catch {
    req.log.warn("Local operational-log explanation unavailable");
    res.status(503).json({ error: EXPLANATION_UNAVAILABLE });
  }
});

router.post("/query", async (req: Request, res: Response) => {
  try {
    await ensureTables();
    const { question, from, to, nodeId, maxEvents = 200, mode = "qa" } = req.body as {
      question: string; from?: string; to?: string; nodeId?: string; maxEvents?: number; mode?: string;
    };
    if (!question?.trim()) { res.status(400).json({ ok: false, error: "question is required" }); return; }

    // Fetch recent log context
    const qParams: unknown[] = [];
    const clauses: string[] = [];
    let p = 1;
    if (from)   { clauses.push(`ts >= $${p++}`); qParams.push(from); }
    if (to)     { clauses.push(`ts <= $${p++}`); qParams.push(to); }
    if (nodeId) { clauses.push(`node_id = $${p++}`); qParams.push(nodeId); }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const limit = Math.min(maxEvents, 500);

    const { rows } = await pool.query<{ id: number; ts: string; node_id: string; event_type: string; severity: string; message: string; crta_hash: string }>(
      `SELECT id, ts, node_id, event_type, severity, message, crta_hash FROM log_agg_events ${where} ORDER BY ts DESC LIMIT $${p}`,
      [...qParams, limit]);

    type AiLogRow = { ts: string; node_id: string; event_type: string; severity: string; message: string; effect: string[] };
    const logSummary = (rows as AiLogRow[]).map((r: AiLogRow) =>
      `[${r.ts}] [${r.node_id}] [${r.severity.toUpperCase()}] ${r.event_type}: ${r.message}${r.effect?.length ? ` (effects: ${r.effect.join(",")})` : ""}`
    ).join("\n");

    const systemPrompt = mode === "causal"
      ? `You are a sovereign cybersecurity log analyst for Guardian Posse™. Your role is to perform causal analysis on log events — identify what triggered each event, what chain of conditions led to the observed state, and how events relate to each other causally. Reference specific timestamps and node IDs. Be precise and cite specific log entries.`
      : mode === "impact"
      ? `You are a sovereign cybersecurity log analyst for Guardian Posse™. Your role is to assess the operational and compliance IMPACT of observed log events — what services or systems were affected, what regulations may have been violated, what data may have been exposed, and what the likely business consequence is. Reference specific timestamps and node IDs.`
      : `You are a sovereign cybersecurity log analyst for Guardian Posse™. You analyze log events across nuclear, OT/industrial, CMMC, and FedRAMP environments. Answer questions about the logs accurately, citing specific events by timestamp and node ID. If you cannot determine something from the provided logs, say so explicitly.`;

    const userPrompt = `${question}\n\n## Log Context (${rows.length} events, most recent first)\n${logSummary || "(no events in the specified window)"}`;

    const answer = await callLogAI(systemPrompt, userPrompt);
    const ts = new Date().toISOString();
    const receipt = {
      type: "LGAI-CR", gp: "GP-#1866",
      eventsAnalyzed: rows.length, mode, ts,
      hash: crtaHash("LGAI", question.slice(0, 64), String(rows.length), ts),
    };

    res.json({ ok: true, question, answer, eventsAnalyzed: rows.length, receipt });
  } catch (e) {
    res.status(500).json({ ok: false, error: (e as Error).message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GP-#1869 · LGML-CR + GP-#1870 · LGSP-CR
// GET /api/log-agg/anomalies
// ?nodeId=&from=&to=&zThreshold=2.5
// Z-score anomaly detection against per-node baselines
// ─────────────────────────────────────────────────────────────────────────────
router.get("/anomalies",
  requireAdmin as (req: Request, res: Response, next: NextFunction) => void,
  requireAuth as (req: Request, res: Response, next: NextFunction) => void, async (req: Request, res: Response) => {
  try {
    await ensureTables();
    const { nodeId, from, to, zThreshold = "2.5" } = req.query as Record<string, string>;
    const z = parseFloat(zThreshold) || 2.5;

    // Get hourly event counts per node+eventType over the window
    const params: (string | number)[] = [from, to];
    const clauses: string[] = [];
    let p = 1;
    if (from)   { clauses.push(`ts >= $${p++}`); params.push(from); }
    if (to)     { clauses.push(`ts <= $${p++}`); params.push(to); }
    if (nodeId) { clauses.push(`node_id = $${p++}`); params.push(nodeId); }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";

    // LGML-CR: compute hourly rate per node+eventType
    const { rows: counts } = await pool.query<{ node_id: string; event_type: string; hour: string; cnt: string }>(
      `SELECT node_id, event_type,
              date_trunc('hour', ts::timestamptz) AS hour,
              COUNT(*)::text AS cnt
       FROM log_agg_events ${where}
       GROUP BY node_id, event_type, hour
       ORDER BY node_id, event_type, hour`,
      params);

    // Group by node+eventType, compute Z-scores
    const groups: Record<string, { hour: string; cnt: number }[]> = {};
    for (const r of counts) {
      const key = `${r.node_id}|${r.event_type}`;
      (groups[key] ??= []).push({ hour: r.hour, cnt: parseInt(r.cnt, 10) });
    }

    const anomalies: { nodeId: string; eventType: string; hour: string; count: number; z: number; baseline: { mean: number; stddev: number } }[] = [];

    for (const [key, pts] of Object.entries(groups)) {
      const [nid, etype] = key.split("|");
      if (pts.length < 3) continue; // need at least 3 samples for Z-score
      const counts2 = pts.map(p => p.cnt);
      const mean   = counts2.reduce((a, b) => a + b, 0) / counts2.length;
      const variance = counts2.reduce((a, b) => a + (b - mean) ** 2, 0) / counts2.length;
      const stddev = Math.sqrt(variance) || 1;
      for (const pt of pts) {
        const score = Math.abs((pt.cnt - mean) / stddev);
        if (score >= z) anomalies.push({ nodeId: nid, eventType: etype, hour: pt.hour, count: pt.cnt, z: score, baseline: { mean: Math.round(mean * 100) / 100, stddev: Math.round(stddev * 100) / 100 } });
      }
    }

    anomalies.sort((a, b) => b.z - a.z);
    const ts = new Date().toISOString();
    res.json({
      ok: true, anomalies, count: anomalies.length, zThreshold: z,
      receipt: {
        type: "LGML-CR", gp: "GP-#1869", anomalyCount: anomalies.length, zThreshold: z, ts,
        hash: crtaHash("LGML", String(anomalies.length), String(z), ts),
        inventions: ["LGML-CR GP-#1869", "LGSP-CR GP-#1870"],
      },
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: (e as Error).message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GP-#1864 · LGCX-CR + GP-#1871 · LGRE-CR
// GET /api/log-agg/causal/:eventId
// Returns the causal neighborhood: preceding events on same node within a
// time window that likely contributed to the anchor event
// ─────────────────────────────────────────────────────────────────────────────
router.get("/causal/:eventId",
  requireAdmin as (req: Request, res: Response, next: NextFunction) => void,
  requireAuth as (req: Request, res: Response, next: NextFunction) => void, async (req: Request, res: Response) => {
  try {
    await ensureTables();
    const { eventId } = req.params;
    const windowMin = parseInt((req.query.window as string) ?? "15", 10);

    const { rows: anchor } = await pool.query<{ ts: string; node_id: string; event_type: string; severity: string; message: string }>(
      `SELECT * FROM log_agg_events WHERE id = $1`, [eventId]);
    if (!anchor.length) { res.status(404).json({ ok: false, error: "Event not found" }); return; }

    const ev = anchor[0];
    const windowStart = new Date(new Date(ev.ts).getTime() - windowMin * 60_000).toISOString();

    // LGCX-CR: cross-correlation — same node, preceding window
    const { rows: preceding } = await pool.query<{ id: number; ts: string; event_type: string; severity: string; message: string }>(
      `SELECT id, ts, event_type, severity, message FROM log_agg_events
       WHERE node_id = $1 AND ts >= $2 AND ts < $3 ORDER BY ts ASC`,
      [ev.node_id, windowStart, ev.ts]);

    // LGRE-CR: replay engine — events after the anchor (impact trace)
    const windowEnd = new Date(new Date(ev.ts).getTime() + windowMin * 60_000).toISOString();
    const { rows: following } = await pool.query<{ id: number; ts: string; event_type: string; severity: string; message: string }>(
      `SELECT id, ts, event_type, severity, message FROM log_agg_events
       WHERE node_id = $1 AND ts > $2 AND ts <= $3 ORDER BY ts ASC`,
      [ev.node_id, ev.ts, windowEnd]);

    const ts = new Date().toISOString();
    const eventIdStr: string = Array.isArray(eventId) ? String(eventId[0]) : String(eventId);
    res.json({
      ok: true, anchor: ev, preceding, following,
      receipt: {
        type: "LGCX-CR", gp: "GP-#1864", anchorEventId: eventIdStr, windowMin,
        precedingCount: preceding.length, followingCount: following.length, ts,
        hash: crtaHash("LGCX", eventIdStr, String(windowMin), ts),
        inventions: ["LGCX-CR GP-#1864", "LGRE-CR GP-#1871"],
      },
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: (e as Error).message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GP-#1872–#1877: LGCM/LGNE/LGNR/LGCL/LGFR/LGOT
// GET /api/log-agg/compliance
// ?from=&to=&domain=nerc|nrc|cmmc|fedramp|ot
// Maps log events to regulatory citations
// ─────────────────────────────────────────────────────────────────────────────
router.get("/compliance",
  requireAdmin as (req: Request, res: Response, next: NextFunction) => void,
  requireAuth as (req: Request, res: Response, next: NextFunction) => void, async (req: Request, res: Response) => {
  try {
    await ensureTables();
    const { from, to, domain, nodeId } = req.query as Record<string, string>;

    const params: (string | number)[] = [from, to];
    const clauses: string[] = [];
    let p = 1;
    if (from)   { clauses.push(`ts >= $${p++}`); params.push(from); }
    if (to)     { clauses.push(`ts <= $${p++}`); params.push(to); }
    if (nodeId) { clauses.push(`node_id = $${p++}`); params.push(nodeId); }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";

    // LGMW-CR: For compliance mapping, exclude events that were tagged as
    // planned_maintenance so they don't create false POAM gap entries.
    // We also collect the excluded count separately for transparency.
    // Use safe string comparison instead of ::boolean cast to avoid errors on
    // malformed or non-boolean metadata values (e.g. metadata->>'planned_maintenance'
    // set to an unexpected string would cause ::boolean to throw a 500).
    const maintenanceWhere = clauses.length
      ? `WHERE ${clauses.join(" AND ")} AND metadata->>'planned_maintenance' IS DISTINCT FROM 'true'`
      : `WHERE metadata->>'planned_maintenance' IS DISTINCT FROM 'true'`;
    const maintenanceExcludedWhere = clauses.length
      ? `WHERE ${clauses.join(" AND ")} AND metadata->>'planned_maintenance' = 'true'`
      : `WHERE metadata->>'planned_maintenance' = 'true'`;

    const [{ rows }, { rows: maintRows }] = await Promise.all([
      pool.query<{ event_type: string; cnt: string }>(
        `SELECT event_type, COUNT(*)::text AS cnt FROM log_agg_events ${maintenanceWhere} GROUP BY event_type ORDER BY cnt::int DESC`,
        params),
      pool.query<{ event_type: string; cnt: string; node_ids: string }>(
        `SELECT event_type, COUNT(*)::text AS cnt, STRING_AGG(DISTINCT node_id, ', ') AS node_ids
         FROM log_agg_events ${maintenanceExcludedWhere}
         GROUP BY event_type ORDER BY cnt::int DESC`,
        params),
    ]);

    // LGCM-CR: map each event type to compliance citations
    type CmpRow = { event_type: string; cnt: string };
    const mappings = (rows as CmpRow[]).map((r: CmpRow) => {
      const citations = getComplianceMappings(r.event_type);
      const filtered  = domain ? citations.filter(c => c.domain === domain || c.reg.toLowerCase().includes(domain)) : citations;
      return { eventType: r.event_type, count: parseInt(r.cnt, 10), citations: filtered };
    }).filter((m: { citations: unknown[] }) => m.citations.length > 0);

    // Build regulation summary
    const regSummary: Record<string, number> = {};
    for (const m of mappings) {
      for (const c of m.citations) {
        regSummary[c.reg] = (regSummary[c.reg] ?? 0) + m.count;
      }
    }

    type MaintRow = { event_type: string; cnt: string; node_ids: string };
    const maintenanceExcluded = (maintRows as MaintRow[]).map((r: MaintRow) => ({
      eventType: r.event_type,
      count: parseInt(r.cnt, 10),
      nodeIds: r.node_ids,
    }));

    const ts = new Date().toISOString();
    const receipt = {
      type: "LGCM-CR", gp: "GP-#1872",
      domain: domain ?? "all", eventTypes: rows.length, totalEvents: (rows as CmpRow[]).reduce((a: number, r: CmpRow) => a + parseInt(r.cnt, 10), 0),
      maintenanceExcludedCount: maintenanceExcluded.reduce((a, r) => a + r.count, 0),
      ts, hash: crtaHash("LGCM", domain ?? "all", String(rows.length), ts),
      inventions: ["LGCM-CR GP-#1872", "LGNE-CR GP-#1873", "LGNR-CR GP-#1874", "LGCL-CR GP-#1875", "LGFR-CR GP-#1876", "LGOT-CR GP-#1877", "LGMW-CR GP-#1884"],
    };

    res.json({ ok: true, mappings, regulationSummary: regSummary, maintenanceExcluded, receipt });
  } catch (e) {
    res.status(500).json({ ok: false, error: (e as Error).message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GP-#1883 · LGDV-CR + GP-#1882 · LGRT-CR
// GET /api/log-agg/stats
// Real-time aggregation analytics and retention posture
// ─────────────────────────────────────────────────────────────────────────────
router.get("/stats", async (req: Request, res: Response) => {
  try {
    await ensureTables();
    const { from, to, nodeId } = req.query as Record<string, string>;

    const params: (string | number)[] = [from, to];
    const clauses: string[] = [];
    let p = 1;
    if (from)   { clauses.push(`ts >= $${p++}`); params.push(from); }
    if (to)     { clauses.push(`ts <= $${p++}`); params.push(to); }
    if (nodeId) { clauses.push(`node_id = $${p++}`); params.push(nodeId); }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";

    const [totals, bySeverity, byType, byNode, byHour, retention] = await Promise.all([
      pool.query<{ total: string }>(`SELECT COUNT(*)::text AS total FROM log_agg_events ${where}`, params),
      pool.query<{ severity: string; cnt: string }>(`SELECT severity, COUNT(*)::text AS cnt FROM log_agg_events ${where} GROUP BY severity ORDER BY cnt::int DESC`, params),
      pool.query<{ event_type: string; cnt: string }>(`SELECT event_type, COUNT(*)::text AS cnt FROM log_agg_events ${where} GROUP BY event_type ORDER BY cnt::int DESC LIMIT 20`, params),
      pool.query<{ node_id: string; cnt: string }>(`SELECT node_id, COUNT(*)::text AS cnt FROM log_agg_events ${where} GROUP BY node_id ORDER BY cnt::int DESC LIMIT 20`, params),
      pool.query<{ hour: string; cnt: string }>(`SELECT date_trunc('hour', ts::timestamptz) AS hour, COUNT(*)::text AS cnt FROM log_agg_events ${where} GROUP BY hour ORDER BY hour DESC LIMIT 48`, params),
      // LGRT-CR: retention tier posture — events by age bucket
      pool.query<{ tier: string; cnt: string }>(`
        SELECT CASE
          WHEN created_at >= NOW() - INTERVAL '24 hours' THEN 'hot'
          WHEN created_at >= NOW() - INTERVAL '30 days'  THEN 'warm'
          ELSE 'cold'
        END AS tier, COUNT(*)::text AS cnt
        FROM log_agg_events GROUP BY tier`, []),
    ]);

    const ts = new Date().toISOString();
    type SevRow   = { severity: string; cnt: string };
    type TypeRow  = { event_type: string; cnt: string };
    type NodeRow  = { node_id: string; cnt: string };
    type HourRow  = { hour: string; cnt: string };
    type TierRow  = { tier: string; cnt: string };
    res.json({
      ok: true,
      total:      parseInt(totals.rows[0]?.total ?? "0", 10),
      bySeverity: (bySeverity.rows as SevRow[]).map((r: SevRow) => ({ severity: r.severity, count: parseInt(r.cnt, 10) })),
      byType:     (byType.rows as TypeRow[]).map((r: TypeRow) => ({ eventType: r.event_type, count: parseInt(r.cnt, 10) })),
      byNode:     (byNode.rows as NodeRow[]).map((r: NodeRow) => ({ nodeId: r.node_id, count: parseInt(r.cnt, 10) })),
      byHour:     (byHour.rows as HourRow[]).map((r: HourRow) => ({ hour: r.hour, count: parseInt(r.cnt, 10) })).reverse(),
      retention:  (retention.rows as TierRow[]).map((r: TierRow) => ({ tier: r.tier, count: parseInt(r.cnt, 10) })),
      receipt: {
        type: "LGDV-CR", gp: "GP-#1883", ts,
        hash: crtaHash("LGDV", totals.rows[0]?.total ?? "0", ts),
        inventions: ["LGDV-CR GP-#1883", "LGRT-CR GP-#1882"],
      },
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: (e as Error).message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GP-#1884 · LGCO-CR — Log Capacity Oracle
// GET /api/log-agg/capacity
// Returns: total events, table size, insert rate (events/day), days-to-full,
//          per-node breakdown, per-receipt-type breakdown.
// Regulatory: AU-11 (log retention planning), NIST SP 800-92 §4.3
// ─────────────────────────────────────────────────────────────────────────────
const DEFAULT_CAP = 500_000; // configurable via LOG_CAP env var

router.get("/capacity", async (_req: Request, res: Response) => {
  try {
    await ensureTables();
    const cap = parseInt(process.env["LOG_CAP"] ?? String(DEFAULT_CAP), 10);

    const [totalRes, sizeRes, rateRes, byNodeRes, byTypeRes, archiveRes] = await Promise.all([
      // Total event count
      pool.query<{ total: string }>(`SELECT COUNT(*)::text AS total FROM log_agg_events`),

      // Table + index size in bytes
      pool.query<{ size_bytes: string }>(
        `SELECT pg_total_relation_size('log_agg_events')::text AS size_bytes`),

      // Insert rate: events created in the last 7 days, averaged to events/day
      pool.query<{ rate: string }>(
        `SELECT ROUND(COUNT(*) / NULLIF(EXTRACT(EPOCH FROM (NOW() - MIN(created_at))) / 86400, 0))::text AS rate
         FROM log_agg_events WHERE created_at >= NOW() - INTERVAL '7 days'`),

      // Per-node breakdown with last-event timestamp + receipt type
      pool.query<{ node_id: string; source: string; cnt: string; last_ts: string }>(
        `SELECT node_id, source, COUNT(*)::text AS cnt, MAX(ts) AS last_ts
         FROM log_agg_events GROUP BY node_id, source ORDER BY cnt::int DESC LIMIT 50`),

      // By derived receipt type
      pool.query<{ receipt_type: string; cnt: string }>(`
        SELECT
          CASE
            WHEN source ILIKE 'pi-%' OR node_id ILIKE 'pi-%'   THEN 'pi'
            WHEN source ILIKE 'hub-%' OR source IN ('hub','api-server','hub-provision','hub-watchdog','hub-api') THEN 'hub'
            WHEN source ILIKE 'edge-%' THEN 'edge'
            ELSE 'other'
          END AS receipt_type,
          COUNT(*)::text AS cnt
        FROM log_agg_events GROUP BY receipt_type`),

      // Archive snapshot count
      pool.query<{ total: string }>(
        `SELECT COUNT(*)::text AS total FROM log_agg_compliance_archive`),
    ]);

    const total       = parseInt(totalRes.rows[0]?.total ?? "0", 10);
    const sizeBytes   = parseInt(sizeRes.rows[0]?.size_bytes ?? "0", 10);
    const eventsPerDay = Math.max(1, parseInt(rateRes.rows[0]?.rate ?? "1", 10));
    const pctFull     = Math.min(100, (total / cap) * 100);
    const remaining   = Math.max(0, cap - total);
    const daysToFull  = remaining / eventsPerDay;

    function humanTime(days: number): string {
      if (days > 365 * 2) return `~${Math.round(days / 365)} years`;
      if (days > 365)     return `~${(days / 365).toFixed(1)} years`;
      if (days > 60)      return `~${Math.round(days / 30)} months`;
      if (days > 14)      return `~${Math.round(days / 7)} weeks`;
      return `~${Math.round(days)} days`;
    }

    function classifyReceiptType(source: string, nodeId: string): string {
      if (source.toLowerCase().startsWith("pi-") || nodeId.toLowerCase().startsWith("pi-")) return "pi";
      if (source.toLowerCase().startsWith("hub-") || ["hub","api-server","hub-provision","hub-watchdog","hub-api"].includes(source.toLowerCase())) return "hub";
      if (source.toLowerCase().startsWith("edge-")) return "edge";
      return "other";
    }

    const ts = new Date().toISOString();
    res.json({
      ok: true,
      totalEvents:      total,
      tableSizeBytes:   sizeBytes,
      tableSizeMb:      Math.round((sizeBytes / 1_048_576) * 100) / 100,
      eventsPerDay,
      configuredCap:    cap,
      pctFull:          Math.round(pctFull * 10) / 10,
      remainingCapacity: remaining,
      daysToFull:       Math.round(daysToFull),
      humanTimeToFull:  total >= cap ? "FULL" : humanTime(daysToFull),
      byNode: (byNodeRes.rows as { node_id: string; source: string; cnt: string; last_ts: string }[]).map(r => ({
        nodeId:      r.node_id,
        source:      r.source,
        count:       parseInt(r.cnt, 10),
        lastEventAt: r.last_ts,
        receiptType: classifyReceiptType(r.source, r.node_id),
      })),
      byReceiptType: (byTypeRes.rows as { receipt_type: string; cnt: string }[]).map(r => ({
        receiptType: r.receipt_type,
        count:       parseInt(r.cnt, 10),
        pct:         Math.round((parseInt(r.cnt, 10) / Math.max(total, 1)) * 100 * 10) / 10,
      })),
      archiveSnapshots: parseInt(archiveRes.rows[0]?.total ?? "0", 10),
      receipt: {
        type: "LGCO-CR", gp: "GP-#1884",
        total, cap, pctFull: Math.round(pctFull * 10) / 10, ts,
        hash: crtaHash("LGCO", String(total), String(cap), ts),
      },
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: (e as Error).message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GP-#1885 · LGWA-CR — Log WORM Archive (compliance separate-location store)
// POST /api/log-agg/compliance-archive/snapshot
//   Creates a CRTA-sealed NDJSON snapshot of the current log window.
//   Body: { from?: ISO, to?: ISO, receiptType?: "pi"|"hub"|"edge"|"all", note?: string }
// GET  /api/log-agg/compliance-archive
//   Lists all snapshots (newest first).
// GET  /api/log-agg/compliance-archive/:id
//   Downloads a single snapshot as NDJSON.
//
// Regulatory basis:
//   NIST SP 800-92 §4.3 — logs must be "protected from modification and deletion"
//   AU-9(2) — store audit records in a "repository that is write-protected"
//   CMMC AU.L2-3.3.2 — protect audit information and tools from unauthorised access
//   FedRAMP AU-11 — retain audit logs for at least 90 days online / 1 year total
// ─────────────────────────────────────────────────────────────────────────────
router.post("/compliance-archive/snapshot",
  requireAdmin as (req: Request, res: Response, next: NextFunction) => void,
  requireAuth as (req: Request, res: Response, next: NextFunction) => void,
  async (req: Request, res: Response) => {
  try {
    await ensureTables();
    const {
      from, to, receiptType = "all", note,
    } = req.body as { from?: string; to?: string; receiptType?: string; note?: string };

    // Build the same WHERE logic used by /search
    const params: (string | number)[] = [];
    const clauses: string[] = [];
    let p = 1;
    if (from) { clauses.push(`ts >= $${p++}`); params.push(from); }
    if (to)   { clauses.push(`ts <= $${p++}`); params.push(to); }
    if (receiptType && receiptType !== "all") {
      if (receiptType === "pi")   clauses.push(`(source ILIKE 'pi-%' OR node_id ILIKE 'pi-%')`);
      if (receiptType === "hub")  clauses.push(`(source ILIKE 'hub-%' OR source IN ('hub','api-server','hub-provision','hub-watchdog','hub-api'))`);
      if (receiptType === "edge") clauses.push(`(source ILIKE 'edge-%')`);
    }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";

    const { rows } = await pool.query<Record<string, unknown>>(
      `SELECT id, node_id, source, event_type, severity, effect, message,
              batch_id, crta_hash, prev_crta_hash, ts, created_at, metadata
       FROM log_agg_events ${where} ORDER BY ts ASC`,
      params);

    // Serialize as NDJSON
    const ndjson = rows.map((r: Record<string, unknown>) => JSON.stringify(r)).join("\n");
    const snapshotId = crypto.randomUUID();
    const ts = new Date().toISOString();

    // Get previous archive hash for chain linkage
    const prevRes = await pool.query<{ crta_hash: string }>(
      `SELECT crta_hash FROM log_agg_compliance_archive ORDER BY created_at DESC LIMIT 1`);
    const prevHash = prevRes.rows[0]?.crta_hash ?? "";

    const hash = crtaHash("LGWA", snapshotId, String(rows.length), receiptType, ts, prevHash);

    const effectiveFrom = from ?? rows[0]?.ts ?? ts;
    const effectiveTo   = to   ?? rows[rows.length - 1]?.ts ?? ts;

    await pool.query(
      `INSERT INTO log_agg_compliance_archive
         (snapshot_id, from_ts, to_ts, event_count, receipt_type, crta_hash, prev_crta_hash,
          bundle_ndjson, auto_snapshot, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [snapshotId, effectiveFrom, effectiveTo, rows.length, receiptType,
       hash, prevHash || null, ndjson, false, "operator"]);

    res.status(201).json({
      ok: true,
      snapshotId,
      eventCount:  rows.length,
      receiptType,
      from: effectiveFrom,
      to:   effectiveTo,
      note: note ?? null,
      receipt: {
        type: "LGWA-CR", gp: "GP-#1885",
        snapshotId, eventCount: rows.length, receiptType, ts, hash,
        regulation: ["NIST SP 800-92 §4.3", "AU-9(2)", "CMMC AU.L2-3.3.2", "FedRAMP AU-11"],
      },
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: (e as Error).message });
  }
});

router.get("/compliance-archive",
  requireAdmin as (req: Request, res: Response, next: NextFunction) => void,
  requireAuth as (req: Request, res: Response, next: NextFunction) => void,
  async (_req: Request, res: Response) => {
  try {
    await ensureTables();
    const { rows } = await pool.query(
      `SELECT id, snapshot_id, from_ts, to_ts, event_count, receipt_type,
              crta_hash, prev_crta_hash, auto_snapshot, created_by, created_at
       FROM log_agg_compliance_archive ORDER BY created_at DESC LIMIT 100`);
    const ts = new Date().toISOString();
    res.json({
      ok: true,
      snapshots: rows,
      total: rows.length,
      receipt: {
        type: "LGWA-CR", gp: "GP-#1885", ts,
        hash: crtaHash("LGWA-LIST", String(rows.length), ts),
      },
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: (e as Error).message });
  }
});

router.get("/compliance-archive/:id",
  requireAdmin as (req: Request, res: Response, next: NextFunction) => void,
  requireAuth as (req: Request, res: Response, next: NextFunction) => void,
  async (req: Request, res: Response) => {
  try {
    await ensureTables();
    const snapshotId = String(req.params["id"] ?? "");
    const { rows } = await pool.query(
      `SELECT * FROM log_agg_compliance_archive WHERE snapshot_id = $1 OR id::text = $1 LIMIT 1`,
      [snapshotId]);
    const snap = rows[0];
    if (!snap) { res.status(404).json({ ok: false, error: "snapshot not found" }); return; }

    res.setHeader("Content-Type", "application/x-ndjson");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="gp-compliance-log-${snap.snapshot_id.slice(0, 8)}-${snap.receipt_type}.ndjson"`);
    res.setHeader("X-LGWA-CR-Hash",     snap.crta_hash);
    res.setHeader("X-LGWA-CR-Snapshot", snap.snapshot_id);
    res.setHeader("X-LGWA-CR-GP",       "GP-#1885");
    res.send(snap.bundle_ndjson);
  } catch (e) {
    res.status(500).json({ ok: false, error: (e as Error).message });
  }
});

// ── Auto-snapshot: runs every 24 h — satisfies FedRAMP AU-11 continuous archival ──
// Snapshots cover each receipt type separately so auditors can pull Pi/Hub/Edge in isolation.
import { backgroundInterval, backgroundTimeout } from "../lib/applicationLifecycle.js";
if (!CLOUD_PILOT_BUILD) (function scheduleAutoSnapshot() {
  const INTERVAL_MS = 24 * 60 * 60 * 1000; // 24 hours
  async function runAutoSnapshot() {
    try {
      await ensureTables();
      const ts = new Date().toISOString();
      const from24h = new Date(Date.now() - INTERVAL_MS).toISOString();
      for (const receiptType of ["pi", "hub", "edge", "all"]) {
        const params: (string | number)[] = [from24h, ts];
        const clauses: string[] = ["ts >= $1", "ts <= $2"];
        if (receiptType !== "all") {
          if (receiptType === "pi")   clauses.push(`(source ILIKE 'pi-%' OR node_id ILIKE 'pi-%')`);
          if (receiptType === "hub")  clauses.push(`(source ILIKE 'hub-%' OR source IN ('hub','api-server','hub-provision','hub-watchdog','hub-api'))`);
          if (receiptType === "edge") clauses.push(`(source ILIKE 'edge-%')`);
        }
        const where = `WHERE ${clauses.join(" AND ")}`;
        const { rows } = await pool.query<Record<string, unknown>>(
          `SELECT id, node_id, source, event_type, severity, effect, message,
                  batch_id, crta_hash, ts, created_at
           FROM log_agg_events ${where} ORDER BY ts ASC`,
          params);
        if (rows.length === 0) continue;
        const ndjson = rows.map((r: Record<string, unknown>) => JSON.stringify(r)).join("\n");
        const snapshotId = crypto.randomUUID();
        const prevRes = await pool.query<{ crta_hash: string }>(
          `SELECT crta_hash FROM log_agg_compliance_archive
           WHERE receipt_type = $1 ORDER BY created_at DESC LIMIT 1`, [receiptType]);
        const prevHash = prevRes.rows[0]?.crta_hash ?? "";
        const hash = crtaHash("LGWA-AUTO", snapshotId, String(rows.length), receiptType, ts, prevHash);
        await pool.query(
          `INSERT INTO log_agg_compliance_archive
             (snapshot_id, from_ts, to_ts, event_count, receipt_type, crta_hash, prev_crta_hash,
              bundle_ndjson, auto_snapshot, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [snapshotId, from24h, ts, rows.length, receiptType,
           hash, prevHash || null, ndjson, true, "system"]);
        console.log(`[log-agg] LGWA-CR auto-snapshot: ${receiptType} · ${rows.length} events · ${snapshotId.slice(0,8)}`);
      }
    } catch (err) {
      console.error("[log-agg] LGWA-CR auto-snapshot failed:", (err as Error).message);
    }
  }
  // First run after 5 min (give the server time to fully start), then every 24 h
  backgroundTimeout(async () => { await runAutoSnapshot(); backgroundInterval(runAutoSnapshot, INTERVAL_MS); }, 5 * 60 * 1000);
})();

// ─────────────────────────────────────────────────────────────────────────────
// GP-#1878 · LGAL-CR — Alert Engine
// GET  /api/log-agg/alerts  — list configured alert rules
// POST /api/log-agg/alerts  — create a new alert rule
// ─────────────────────────────────────────────────────────────────────────────
router.get("/alerts",
  requireAdmin as (req: Request, res: Response, next: NextFunction) => void,
  requireAuth as (req: Request, res: Response, next: NextFunction) => void,
  async (_req: Request, res: Response) => {
  try {
    await ensureTables();
    const { rows } = await pool.query(
      `SELECT id, name, event_type, severity, node_id, threshold, window_min, action, webhook_url, crta_hash, created_at
       FROM log_agg_alert_rules ORDER BY created_at DESC`
    );
    res.json({ ok: true, alerts: rows });
  } catch (e) {
    res.status(500).json({ ok: false, error: (e as Error).message });
  }
});

router.post("/alerts",
  requireAdmin as (req: Request, res: Response, next: NextFunction) => void,
  requireAuth as (req: Request, res: Response, next: NextFunction) => void, async (req: Request, res: Response) => {
  try {
    await ensureTables();
    const { name, eventType, severity, effect, nodeId, threshold = 1, windowMin = 5, action = "log", webhookUrl } = req.body as {
      name: string; eventType?: string; severity?: string; effect?: string; nodeId?: string;
      threshold?: number; windowMin?: number; action?: string; webhookUrl?: string;
    };
    if (!name?.trim()) { res.status(400).json({ ok: false, error: "name is required" }); return; }

    const ts = new Date().toISOString();
    const hash = crtaHash("LGAL", name, eventType ?? "", severity ?? "", String(threshold), ts);
    const { rows } = await pool.query<{ id: number }>(
      `INSERT INTO log_agg_alert_rules (name, event_type, severity, effect, node_id, threshold, window_min, action, webhook_url, crta_hash)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [name, eventType ?? null, severity ?? null, effect ?? null, nodeId ?? null,
       threshold, windowMin, action, webhookUrl ?? null, hash]
    );
    res.status(201).json({ ok: true, alertId: rows[0]?.id, receipt: { type: "LGAL-CR", gp: "GP-#1878", hash, ts } });
  } catch (e) {
    res.status(500).json({ ok: false, error: (e as Error).message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GP-#1879 · LGWH-CR — Webhook Bridge
// POST /api/log-agg/alerts/webhook-test
// Tests a webhook URL with a sample LGWH-CR payload
// ─────────────────────────────────────────────────────────────────────────────
router.post("/alerts/webhook-test", async (req: Request, res: Response) => {
  try {
    const { webhookUrl } = req.body as { webhookUrl: string };
    if (!webhookUrl?.startsWith("https://")) {
      res.status(400).json({ ok: false, error: "webhookUrl must start with https://" });
      return;
    }

    // Allowlist guard: constrain outbound destinations to operator-configured
    // hosts so this endpoint cannot be used as an SSRF pivot.
    const allowlistEnv = process.env.PENTEST_WEBHOOK_ALLOWLIST ?? "";
    const allowedHosts = allowlistEnv
      .split(",")
      .map(s => s.trim())
      .filter(Boolean);

    if (allowedHosts.length > 0) {
      let targetHost: string;
      try {
        targetHost = new URL(webhookUrl).hostname;
      } catch {
        res.status(400).json({ ok: false, error: "webhookUrl is not a valid URL" });
        return;
      }
      const permitted = allowedHosts.some(h => targetHost === h || targetHost.endsWith(`.${h}`));
      if (!permitted) {
        res.status(403).json({
          ok: false,
          error: `Webhook destination "${targetHost}" is not in PENTEST_WEBHOOK_ALLOWLIST. Add the hostname to proceed.`,
        });
        return;
      }
    }

    const ts = new Date().toISOString();
    const payload = {
      type: "LGWH-CR", gp: "GP-#1879", test: true, ts,
      message: "Guardian Posse™ FAM-LAG webhook test — log aggregation alert bridge is live",
      hash: crtaHash("LGWH", webhookUrl, ts),
    };
    const r = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });
    res.json({ ok: r.ok, status: r.status, receipt: payload });
  } catch (e) {
    res.status(500).json({ ok: false, error: (e as Error).message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GP-#1881 · LGEX-CR + GP-#1880 · LGSC-CR + GP-#1858 · LGSB-CR
// GET /api/log-agg/export/oscal
// ?from=&to=&nodeId=&format=oscal|splunk|elastic
// Exports log events as OSCAL AU evidence or SIEM-compatible JSON
// ─────────────────────────────────────────────────────────────────────────────
router.get("/export/oscal",
  requireAdmin as (req: Request, res: Response, next: NextFunction) => void,
  requireAuth as (req: Request, res: Response, next: NextFunction) => void, async (req: Request, res: Response) => {
  try {
    await ensureTables();
    const { from, to, nodeId, format = "oscal" } = req.query as Record<string, string>;

    const params: (string | number)[] = [from, to];
    const clauses: string[] = [];
    let p = 1;
    if (from)   { clauses.push(`ts >= $${p++}`); params.push(from); }
    if (to)     { clauses.push(`ts <= $${p++}`); params.push(to); }
    if (nodeId) { clauses.push(`node_id = $${p++}`); params.push(nodeId); }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";

    const { rows } = await pool.query<{ id: number; ts: string; node_id: string; event_type: string; severity: string; message: string; crta_hash: string }>(
      `SELECT id, ts, node_id, event_type, severity, message, crta_hash FROM log_agg_events ${where} ORDER BY ts ASC LIMIT 2000`,
      params);

    const genTs = new Date().toISOString();
    const exportHash = crtaHash("LGEX", String(rows.length), genTs);

    if (format === "oscal") {
      // LGEX-CR: OSCAL Assessment Results / AU evidence bundle
      const oscal = {
        "assessment-results": {
          uuid: crypto.randomUUID(),
          metadata: {
            title: "Guardian Posse™ FAM-LAG Log Evidence Bundle",
            "last-modified": genTs,
            version: "1.0.0",
            "oscal-version": "1.0.4",
            parties: [{ uuid: crypto.randomUUID(), type: "organization", name: "Guardian Posse™" }],
          },
          "import-ap": { href: "#" },
          results: [{
            uuid: crypto.randomUUID(),
            title: "Log Aggregation Evidence",
            description: `${rows.length} log events collected via FAM-LAG GP-#1854–#1883`,
            start: rows[0]?.ts ?? genTs,
            end: rows[rows.length - 1]?.ts ?? genTs,
            "reviewed-controls": { "control-selections": [{ "include-all": {} }] },
            observations: (rows as { id: number; ts: string; node_id: string; event_type: string; severity: string; message: string; crta_hash: string; metadata: unknown }[]).map(r => ({
              uuid: crypto.randomUUID(),
              title: `${r.event_type} on ${r.node_id}`,
              description: r.message,
              methods: ["EXAMINE"],
              types: ["log-event"],
              subjects: [{ "subject-uuid": r.node_id, type: "component" }],
              collected: r.ts,
              relevant_evidence: [{
                href: "#crta",
                description: `CRTA hash: ${r.crta_hash ?? "(pending)"}`,
              }],
            })),
            "attestations": [{
              "responsible-parties": [{ "role-id": "assessor", "party-uuids": [crypto.randomUUID()] }],
              parts: [{ name: "LGEX-CR", prose: `Export hash: ${exportHash} · GP-#1881 · FAM-LAG` }],
            }],
          }],
        },
      };
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Content-Disposition", `attachment; filename="gp-lag-oscal-${genTs.slice(0,10)}.json"`);
      res.json(oscal);
    } else {
      // LGSC-CR: SIEM-compatible export (Splunk/Elastic/Sentinel)
      type SiemRow = { ts: string; node_id: string; event_type: string; severity: string; message: string; crta_hash: string };
      const siem = (rows as SiemRow[]).map((r: SiemRow) => ({
        "@timestamp": r.ts, host: r.node_id, "event.kind": "event",
        "event.category": "authentication", "event.type": r.event_type,
        "log.level": r.severity, message: r.message,
        "guardian_posse.crta_hash": r.crta_hash,
        "guardian_posse.fam": "FAM-LAG", "guardian_posse.gp_ref": "GP-#1880",
      }));
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Content-Disposition", `attachment; filename="gp-lag-siem-${genTs.slice(0,10)}.ndjson"`);
      res.send(siem.map((e: Record<string, string>) => JSON.stringify(e)).join("\n"));
    }
  } catch (e) {
    res.status(500).json({ ok: false, error: (e as Error).message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GP-#1871 · LGRE-CR — Log Replay Engine
// POST /api/log-agg/replay
// { from: ISO, to: ISO, nodeId?: string, speedFactor?: number }
// Returns ordered events for incident reconstruction
// ─────────────────────────────────────────────────────────────────────────────
router.post("/replay", async (req: Request, res: Response) => {
  try {
    await ensureTables();
    const { from, to, nodeId, speedFactor = 1 } = req.body as { from: string; to: string; nodeId?: string; speedFactor?: number };
    if (!from || !to) { res.status(400).json({ ok: false, error: "from and to are required" }); return; }

    const params: (string | number)[] = [from, to];
    let extra = "";
    if (nodeId) { params.push(nodeId); extra = ` AND node_id = $${params.length}`; }

    const { rows } = await pool.query<{ id: number; ts: string; node_id: string; event_type: string; severity: string; message: string; crta_hash: string }>(
      `SELECT id, ts, node_id, event_type, severity, message, crta_hash FROM log_agg_events WHERE ts >= $1 AND ts <= $2${extra} ORDER BY ts ASC LIMIT 2000`,
      params);

    const genTs = new Date().toISOString();
    res.json({
      ok: true, events: rows, count: rows.length, speedFactor,
      receipt: {
        type: "LGRE-CR", gp: "GP-#1871", from, to, nodeId, eventCount: rows.length, speedFactor, ts: genTs,
        hash: crtaHash("LGRE", from, to, nodeId ?? "", String(rows.length), genTs),
      },
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: (e as Error).message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// NKSCV-CR — Fleet inline status
// GET /api/log-agg/fleet-inline
// Returns the latest inline deployment status for every node that has ever
// reported a NKSCV-CR receipt.  Used by the Fleet Deploy tab to surface the
// INLINE badge on PCM-SIGNAL-Pi nodes.
// ─────────────────────────────────────────────────────────────────────────────
router.get("/fleet-inline", async (req: Request, res: Response) => {
  try {
    await ensureTables();
    const { rows } = await pool.query<{
      node_id: string; inline_mode: boolean; lan_iface: string | null;
      wan_iface: string | null; nfqueue_num: number | null;
      nkscv_hash: string | null; last_receipt_at: string;
    }>(`SELECT node_id, inline_mode, lan_iface, wan_iface, nfqueue_num, nkscv_hash, last_receipt_at
        FROM log_agg_node_inline ORDER BY last_receipt_at DESC`);

    const ts = new Date().toISOString();
    res.json({
      ok: true,
      nodes: rows,
      inlineCount: rows.filter((r: { inline_mode: boolean }) => r.inline_mode).length,
      receipt: {
        type: "NKSCV-CR", gp: "GP-NP-61", ts,
        hash: crtaHash("NKSCV-FLEET", String(rows.length), ts),
      },
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: (e as Error).message });
  }
});

export default router;
