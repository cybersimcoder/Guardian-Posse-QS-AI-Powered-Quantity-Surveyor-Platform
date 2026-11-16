import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-CTP — Continuous Threat Protection  GP-#2575–#2584 · GP-NP-164
 * ─────────────────────────────────────────────────────────────────────────────
 * Endpoint-level and network-level continuous threat protection: endpoint
 * telemetry ingestion, behavioral anomaly detector, threat hunting workbench,
 * IoC correlation engine, threat intel feed aggregator, alert deduplication
 * and suppression engine, auto-containment action log, forensic artifact
 * collector, attacker dwell-time tracker, CRTA-sealed threat protection
 * evidence bundle.
 *
 * Inventions:
 *   CTPA (GP-#2575) Endpoint Telemetry Ingestor      — process/network/file events
 *   CTPB (GP-#2576) Behavioral Anomaly Detector      — 10 behavioral signal patterns
 *   CTPC (GP-#2577) Threat Hunting Workbench         — saved hunts, query execution log
 *   CTPD (GP-#2578) IoC Correlation Engine           — match events against IoC registry
 *   CTPE (GP-#2579) Threat Intel Feed Aggregator     — multi-source intel feed log
 *   CTPF (GP-#2580) Alert Deduplication Engine       — fingerprint-based dedup + suppression
 *   CTPG (GP-#2581) Auto-Containment Action Log      — automated isolation/block actions
 *   CTPH (GP-#2582) Forensic Artifact Collector      — hash-verified artifact registry
 *   CTPI (GP-#2583) Attacker Dwell-Time Tracker      — first-seen→detected gap analysis
 *   CTPJ (GP-#2584) Threat Protection Evidence Bundle — CRTA-sealed full CTP audit pack
 *   CTPQ-CR         CRTA-sealed CTP receipt
 *
 * Regulatory: NIST SP 800-53 SI-3/SI-4/SI-7/IR-4, CMMC L2 IR.2.092/SI.1.210/SI.2.214,
 *   CISA EDR guidance, PCI DSS 10.2/10.7, NIST SP 800-137 (ISCM),
 *   NIST SP 800-184 (Cybersecurity Event Recovery).
 *
 * Patent: GP-NP-164 (preparing). TOTAL_INVENTIONS = 1,289+ (adding 10).
 */

import { Router, type Request, type Response } from "express";
import crypto from "node:crypto";
import { pool } from "@workspace/db";

const router = Router();

function sha256(s: string): string {
  return crypto.createHash("sha256").update(s).digest("hex");
}
function buildCrta(data: object): string {
  const payload = JSON.stringify({ ...data, ts: new Date().toISOString() });
  return `CTP-CRTA-${sha256(payload).slice(0, 32).toUpperCase()}`;
}

// ── CTPB: behavioral anomaly signal patterns ──────────────────────────────────
const BEHAVIORAL_PATTERNS: { id: string; name: string; severity: string; indicators: string[] }[] = [
  { id: "BP01", name: "Lateral movement via PsExec",         severity: "critical", indicators: ["psexec","ADMIN$","remote shell"] },
  { id: "BP02", name: "Credential dumping (LSASS access)",   severity: "critical", indicators: ["lsass","mimikatz","sekurlsa","procdump"] },
  { id: "BP03", name: "Living-off-the-land binaries (LOLBAS)", severity: "high", indicators: ["certutil","mshta","regsvr32","wmic","bitsadmin"] },
  { id: "BP04", name: "Unusual outbound beacon (C2)",        severity: "high", indicators: ["periodic","beacon","low-vol","unusual port"] },
  { id: "BP05", name: "Ransomware encryption sweep",         severity: "critical", indicators: ["mass file encrypt","shadow copy delete","vssadmin"] },
  { id: "BP06", name: "Privilege escalation attempt",        severity: "high", indicators: ["runas","sudo","token impersonation","UAC bypass"] },
  { id: "BP07", name: "Suspicious script execution",         severity: "medium", indicators: ["powershell -enc","wscript","cscript","cmd /c"] },
  { id: "BP08", name: "New persistence mechanism",           severity: "high", indicators: ["registry run key","scheduled task","startup folder","service create"] },
  { id: "BP09", name: "Data staging and exfiltration",       severity: "high", indicators: ["archive creation","large upload","unusual destination"] },
  { id: "BP10", name: "Defensive evasion (log clearing)",    severity: "high", indicators: ["event log clear","wevtutil cl","audit log delete"] },
];

// ── Table bootstrap ───────────────────────────────────────────────────────────
export const ctpTableReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS ctp_events (
        id              SERIAL PRIMARY KEY,
        event_id        TEXT NOT NULL UNIQUE,
        endpoint_id     TEXT NOT NULL,
        hostname        TEXT,
        event_type      TEXT NOT NULL DEFAULT 'process',  -- process|network|file|registry|login|dns
        raw_data        JSONB,
        behavioral_match TEXT,  -- matching BP pattern id
        severity        TEXT NOT NULL DEFAULT 'low',
        ioc_matches     TEXT[] DEFAULT '{}',
        is_alert        BOOLEAN NOT NULL DEFAULT FALSE,
        suppressed      BOOLEAN NOT NULL DEFAULT FALSE,
        fingerprint     TEXT,
        received_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS ctp_iocs (
        id              SERIAL PRIMARY KEY,
        ioc_id          TEXT NOT NULL UNIQUE,
        ioc_type        TEXT NOT NULL,  -- ip|domain|hash|url|email|process
        value           TEXT NOT NULL,
        threat_name     TEXT,
        severity        TEXT NOT NULL DEFAULT 'medium',
        source          TEXT,
        expires_at      TIMESTAMPTZ,
        hit_count       INTEGER NOT NULL DEFAULT 0,
        is_active       BOOLEAN NOT NULL DEFAULT TRUE,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (ioc_type, value)
      );
      CREATE TABLE IF NOT EXISTS ctp_hunts (
        id              SERIAL PRIMARY KEY,
        hunt_id         TEXT NOT NULL UNIQUE,
        name            TEXT NOT NULL,
        hypothesis      TEXT,
        tactic          TEXT,  -- MITRE ATT&CK tactic
        query           TEXT,
        status          TEXT NOT NULL DEFAULT 'active',  -- active|completed|cancelled
        findings        INTEGER NOT NULL DEFAULT 0,
        analyst         TEXT,
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS ctp_intel_feeds (
        id              SERIAL PRIMARY KEY,
        feed_id         TEXT NOT NULL UNIQUE,
        source          TEXT NOT NULL,
        feed_type       TEXT NOT NULL DEFAULT 'ioc',  -- ioc|ttp|vulnerability|actor
        indicator_count INTEGER NOT NULL DEFAULT 0,
        last_ingested   TIMESTAMPTZ,
        status          TEXT NOT NULL DEFAULT 'active',
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS ctp_containment_actions (
        id              SERIAL PRIMARY KEY,
        action_id       TEXT NOT NULL UNIQUE,
        endpoint_id     TEXT NOT NULL,
        hostname        TEXT,
        action_type     TEXT NOT NULL,  -- isolate|block_ip|kill_process|quarantine_file|disable_account
        trigger_event   TEXT,
        trigger_ioc     TEXT,
        status          TEXT NOT NULL DEFAULT 'executed',  -- executed|failed|reversed
        receipt_crta    TEXT,
        executed_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS ctp_artifacts (
        id              SERIAL PRIMARY KEY,
        artifact_id     TEXT NOT NULL UNIQUE,
        endpoint_id     TEXT NOT NULL,
        artifact_type   TEXT NOT NULL,  -- memory_dump|pcap|disk_image|log_bundle|malware_sample
        filename        TEXT NOT NULL,
        sha256          TEXT NOT NULL,
        size_bytes      BIGINT,
        chain_of_custody TEXT,
        receipt_crta    TEXT,
        collected_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS ctp_dwell_records (
        id              SERIAL PRIMARY KEY,
        dwell_id        TEXT NOT NULL UNIQUE,
        endpoint_id     TEXT NOT NULL,
        hostname        TEXT,
        first_seen_at   TIMESTAMPTZ NOT NULL,
        detected_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        dwell_hours     NUMERIC(10,1),
        threat_name     TEXT,
        severity        TEXT NOT NULL DEFAULT 'medium',
        receipt_crta    TEXT
      );
      CREATE INDEX IF NOT EXISTS ctp_events_endpoint_idx    ON ctp_events (endpoint_id);
      CREATE INDEX IF NOT EXISTS ctp_events_alert_idx       ON ctp_events (is_alert);
      CREATE INDEX IF NOT EXISTS ctp_events_behavioral_idx  ON ctp_events (behavioral_match);
      CREATE INDEX IF NOT EXISTS ctp_iocs_type_idx          ON ctp_iocs (ioc_type);
      CREATE INDEX IF NOT EXISTS ctp_iocs_value_idx         ON ctp_iocs (value);
      CREATE INDEX IF NOT EXISTS ctp_containment_endpoint_idx ON ctp_containment_actions (endpoint_id);
    `);
    console.log("[CTP] tables ready");
  } catch (err) {
    console.error("[CTP] table bootstrap error:", err);
  }
})();

// ── Routes ────────────────────────────────────────────────────────────────────

router.get("/ctp/spec", (_req, res) => {
  res.json({
    family: "FAM-CTP", name: "Continuous Threat Protection", patent: "GP-NP-164 (preparing)",
    inventions: [
      { id: "CTPA", gp: "GP-#2575", name: "Endpoint Telemetry Ingestor",      route: "POST /ctp/events" },
      { id: "CTPB", gp: "GP-#2576", name: "Behavioral Anomaly Detector",      route: "GET /ctp/behavioral-patterns + POST /ctp/analyze" },
      { id: "CTPC", gp: "GP-#2577", name: "Threat Hunting Workbench",         route: "GET/POST /ctp/hunts" },
      { id: "CTPD", gp: "GP-#2578", name: "IoC Correlation Engine",           route: "GET/POST /ctp/iocs + POST /ctp/correlate" },
      { id: "CTPE", gp: "GP-#2579", name: "Threat Intel Feed Aggregator",     route: "GET/POST /ctp/intel-feeds" },
      { id: "CTPF", gp: "GP-#2580", name: "Alert Deduplication Engine",       route: "GET /ctp/alerts + POST /ctp/suppress" },
      { id: "CTPG", gp: "GP-#2581", name: "Auto-Containment Action Log",      route: "GET/POST /ctp/containment" },
      { id: "CTPH", gp: "GP-#2582", name: "Forensic Artifact Collector",      route: "GET/POST /ctp/artifacts" },
      { id: "CTPI", gp: "GP-#2583", name: "Attacker Dwell-Time Tracker",      route: "GET/POST /ctp/dwell" },
      { id: "CTPJ", gp: "GP-#2584", name: "Threat Protection Evidence Bundle",route: "GET /ctp/evidence/:endpointId" },
    ],
    behavioral_patterns: BEHAVIORAL_PATTERNS.length,
    regulatory: ["NIST SP 800-53 SI-3/SI-4/SI-7","CMMC IR.2.092/SI.1.210","CISA EDR Guidance","PCI DSS 10.2/10.7"],
  });
});

// CTPA: telemetry ingestor
router.post("/ctp/events", async (req: Request, res: Response) => {
  await ctpTableReady;
  const { endpoint_id, hostname, event_type = "process", raw_data = {} } = req.body as {
    endpoint_id?: string; hostname?: string; event_type?: string; raw_data?: Record<string, unknown>;
  };
  if (!endpoint_id) return void res.status(400).json({ error: "endpoint_id required" });

  // CTPB: behavioral pattern matching
  const rawStr = JSON.stringify(raw_data).toLowerCase();
  const matched = BEHAVIORAL_PATTERNS.find(bp => bp.indicators.some(ind => rawStr.includes(ind.toLowerCase())));

  const eventId     = `EVT-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const severity    = matched?.severity ?? "info";
  const fingerprint = sha256(endpoint_id + event_type + JSON.stringify(raw_data)).slice(0, 16);
  const isAlert     = !!matched;
  const crta        = buildCrta({ eventId, endpointId: endpoint_id, behavioral: matched?.id });

  try {
    // Dedup: check fingerprint in last 5 min
    const existing = await pool.query<{ cnt: string }>(
      `SELECT COUNT(*) AS cnt FROM ctp_events WHERE fingerprint=$1 AND received_at > NOW() - INTERVAL '5 minutes'`, [fingerprint]
    );
    const suppressed = Number(existing.rows[0]?.cnt ?? 0) > 0;

    await pool.query(`
      INSERT INTO ctp_events (event_id, endpoint_id, hostname, event_type, raw_data, behavioral_match, severity, is_alert, suppressed, fingerprint)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [eventId, endpoint_id, hostname ?? null, event_type, JSON.stringify(raw_data),
       matched?.id ?? null, severity, isAlert, suppressed, fingerprint]
    );
    res.json({
      event_id: eventId, endpoint_id, event_type, severity,
      behavioral_match: matched ? { id: matched.id, name: matched.name } : null,
      is_alert: isAlert, suppressed, receipt_crta: crta,
    });
  } catch { res.status(500).json({ error: "event ingestion failed" }); }
});

// CTPB: behavioral patterns
router.get("/ctp/behavioral-patterns", (_req, res) => {
  res.json({ patterns: BEHAVIORAL_PATTERNS, count: BEHAVIORAL_PATTERNS.length, nist_ref: "SP 800-53 SI-4 (System Monitoring)" });
});

router.post("/ctp/analyze", (req: Request, res: Response) => {
  const { data } = req.body as { data?: string };
  if (!data) return void res.status(400).json({ error: "data required" });
  const lower = data.toLowerCase();
  const matches = BEHAVIORAL_PATTERNS.filter(bp => bp.indicators.some(ind => lower.includes(ind.toLowerCase())));
  const maxSev = matches.some(m => m.severity === "critical") ? "critical"
    : matches.some(m => m.severity === "high") ? "high"
    : matches.some(m => m.severity === "medium") ? "medium" : "info";
  const crta = buildCrta({ type: "CTPB", matchCount: matches.length, maxSev });
  res.json({ match_count: matches.length, max_severity: maxSev, matches, receipt_crta: crta });
});

// CTPD: IoC management
router.post("/ctp/iocs", async (req: Request, res: Response) => {
  await ctpTableReady;
  const { ioc_type, value, threat_name, severity = "medium", source, ttl_days } = req.body as {
    ioc_type?: string; value?: string; threat_name?: string; severity?: string; source?: string; ttl_days?: number;
  };
  const validTypes = ["ip","domain","hash","url","email","process"];
  if (!ioc_type || !value) return void res.status(400).json({ error: "ioc_type and value required" });
  if (!validTypes.includes(ioc_type)) return void res.status(400).json({ error: `ioc_type must be: ${validTypes.join("|")}` });

  const iocId    = `IOC-${sha256(ioc_type + value).slice(0,10).toUpperCase()}`;
  const expiresAt = ttl_days ? new Date(Date.now() + Number(ttl_days) * 86_400_000).toISOString() : null;
  try {
    await pool.query(`
      INSERT INTO ctp_iocs (ioc_id, ioc_type, value, threat_name, severity, source, expires_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (ioc_type, value) DO UPDATE SET hit_count=ctp_iocs.hit_count, expires_at=EXCLUDED.expires_at`,
      [iocId, ioc_type, value, threat_name ?? null, severity, source ?? null, expiresAt]
    );
    res.json({ ioc_id: iocId, ioc_type, value, severity, expires_at: expiresAt });
  } catch { res.status(500).json({ error: "IoC creation failed" }); }
});

router.get("/ctp/iocs", async (req: Request, res: Response) => {
  await ctpTableReady;
  const ioc_type = req.query.type as string | undefined;
  const limit    = Math.min(50, Number(req.query.limit ?? 20));
  try {
    const r = await pool.query(
      `SELECT * FROM ctp_iocs WHERE is_active=TRUE ${ioc_type ? "AND ioc_type=$1" : ""} ORDER BY severity DESC, hit_count DESC LIMIT ${ioc_type ? "$2" : "$1"}`,
      ioc_type ? [ioc_type, limit] : [limit]
    );
    res.json({ iocs: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

router.post("/ctp/correlate", async (req: Request, res: Response) => {
  await ctpTableReady;
  const { value, endpoint_id } = req.body as { value?: string; endpoint_id?: string };
  if (!value) return void res.status(400).json({ error: "value required" });
  try {
    const r = await pool.query(`SELECT * FROM ctp_iocs WHERE value ILIKE $1 AND is_active=TRUE LIMIT 5`, [`%${value}%`]);
    if (r.rows.length) {
      await pool.query(`UPDATE ctp_iocs SET hit_count=hit_count+1 WHERE value ILIKE $1`, [`%${value}%`]);
    }
    const crta = buildCrta({ type: "CTPD", value: value.slice(0,40), matches: r.rowCount, endpoint_id });
    res.json({ value, matches: r.rows, match_count: r.rowCount, receipt_crta: crta });
  } catch { res.status(500).json({ error: "correlation failed" }); }
});

// CTPC: threat hunting workbench
router.post("/ctp/hunts", async (req: Request, res: Response) => {
  await ctpTableReady;
  const { name, hypothesis, tactic, query, analyst } = req.body as {
    name?: string; hypothesis?: string; tactic?: string; query?: string; analyst?: string;
  };
  if (!name) return void res.status(400).json({ error: "name required" });
  const huntId = `HNT-${Date.now()}`;
  const crta   = buildCrta({ huntId, name, tactic });
  try {
    await pool.query(`
      INSERT INTO ctp_hunts (hunt_id, name, hypothesis, tactic, query, analyst, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [huntId, name, hypothesis ?? null, tactic ?? null, query ?? null, analyst ?? null, crta]
    );
    res.json({ hunt_id: huntId, name, tactic, receipt_crta: crta });
  } catch { res.status(500).json({ error: "hunt creation failed" }); }
});

router.patch("/ctp/hunts/:id", async (req: Request, res: Response) => {
  await ctpTableReady;
  const { status, findings } = req.body as { status?: string; findings?: number };
  try {
    await pool.query(
      `UPDATE ctp_hunts SET status=COALESCE($1,status), findings=COALESCE($2,findings), updated_at=NOW() WHERE hunt_id=$3`,
      [status ?? null, findings ?? null, req.params.id]
    );
    res.json({ ok: true, hunt_id: req.params.id, status, findings });
  } catch { res.status(500).json({ error: "hunt update failed" }); }
});

router.get("/ctp/hunts", async (_req: Request, res: Response) => {
  await ctpTableReady;
  try {
    const r = await pool.query(`SELECT * FROM ctp_hunts ORDER BY created_at DESC LIMIT 20`);
    res.json({ hunts: r.rows });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// CTPE: threat intel feeds
router.post("/ctp/intel-feeds", async (req: Request, res: Response) => {
  await ctpTableReady;
  const { source, feed_type = "ioc", indicator_count = 0 } = req.body as {
    source?: string; feed_type?: string; indicator_count?: number;
  };
  if (!source) return void res.status(400).json({ error: "source required" });
  const feedId = `FEED-${sha256(source).slice(0,10).toUpperCase()}`;
  try {
    await pool.query(`
      INSERT INTO ctp_intel_feeds (feed_id, source, feed_type, indicator_count, last_ingested)
      VALUES ($1,$2,$3,$4,NOW()) ON CONFLICT (feed_id) DO UPDATE SET indicator_count=EXCLUDED.indicator_count, last_ingested=NOW()`,
      [feedId, source, feed_type, indicator_count]
    );
    res.json({ feed_id: feedId, source, feed_type, indicator_count });
  } catch { res.status(500).json({ error: "feed registration failed" }); }
});

router.get("/ctp/intel-feeds", async (_req: Request, res: Response) => {
  await ctpTableReady;
  try {
    const r = await pool.query(`SELECT * FROM ctp_intel_feeds WHERE status='active' ORDER BY last_ingested DESC NULLS LAST`);
    res.json({ feeds: r.rows });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// CTPF: alerts (deduplicated view)
router.get("/ctp/alerts", async (req: Request, res: Response) => {
  await ctpTableReady;
  const limit = Math.min(50, Number(req.query.limit ?? 20));
  try {
    const r = await pool.query(
      `SELECT * FROM ctp_events WHERE is_alert=TRUE AND suppressed=FALSE ORDER BY received_at DESC LIMIT $1`, [limit]
    );
    const suppCount = await pool.query<{ cnt: string }>(`SELECT COUNT(*) AS cnt FROM ctp_events WHERE suppressed=TRUE`);
    res.json({ alerts: r.rows, total: r.rowCount, suppressed_total: Number(suppCount.rows[0]?.cnt ?? 0), nist_ref: "SP 800-53 SI-4" });
  } catch { res.status(500).json({ error: "query failed" }); }
});

router.post("/ctp/suppress", async (req: Request, res: Response) => {
  await ctpTableReady;
  const { event_id } = req.body as { event_id?: string };
  if (!event_id) return void res.status(400).json({ error: "event_id required" });
  try {
    await pool.query(`UPDATE ctp_events SET suppressed=TRUE WHERE event_id=$1`, [event_id]);
    res.json({ ok: true, event_id, suppressed: true });
  } catch { res.status(500).json({ error: "suppress failed" }); }
});

// CTPG: auto-containment
router.post("/ctp/containment", async (req: Request, res: Response) => {
  await ctpTableReady;
  const { endpoint_id, hostname, action_type, trigger_event, trigger_ioc } = req.body as {
    endpoint_id?: string; hostname?: string; action_type?: string; trigger_event?: string; trigger_ioc?: string;
  };
  const validActions = ["isolate","block_ip","kill_process","quarantine_file","disable_account"];
  if (!endpoint_id || !action_type) return void res.status(400).json({ error: "endpoint_id and action_type required" });
  if (!validActions.includes(action_type)) return void res.status(400).json({ error: `action_type must be: ${validActions.join("|")}` });
  const actionId = `ACT-${Date.now()}`;
  const crta = buildCrta({ actionId, endpointId: endpoint_id, action: action_type });
  try {
    await pool.query(`
      INSERT INTO ctp_containment_actions (action_id, endpoint_id, hostname, action_type, trigger_event, trigger_ioc, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [actionId, endpoint_id, hostname ?? null, action_type, trigger_event ?? null, trigger_ioc ?? null, crta]
    );
    res.json({ action_id: actionId, endpoint_id, action_type, status: "executed", receipt_crta: crta });
  } catch { res.status(500).json({ error: "containment action failed" }); }
});

router.get("/ctp/containment", async (req: Request, res: Response) => {
  await ctpTableReady;
  const limit = Math.min(50, Number(req.query.limit ?? 20));
  try {
    const r = await pool.query(`SELECT * FROM ctp_containment_actions ORDER BY executed_at DESC LIMIT $1`, [limit]);
    res.json({ actions: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// CTPH: forensic artifacts
router.post("/ctp/artifacts", async (req: Request, res: Response) => {
  await ctpTableReady;
  const { endpoint_id, artifact_type, filename, sha256: hash, size_bytes, chain_of_custody } = req.body as {
    endpoint_id?: string; artifact_type?: string; filename?: string; sha256?: string; size_bytes?: number; chain_of_custody?: string;
  };
  if (!endpoint_id || !filename || !hash) return void res.status(400).json({ error: "endpoint_id, filename, sha256 required" });
  const artId = `ART-${sha256(endpoint_id + filename + hash).slice(0,10).toUpperCase()}`;
  const crta  = buildCrta({ artId, endpointId: endpoint_id, filename, hash: hash.slice(0,16) });
  try {
    await pool.query(`
      INSERT INTO ctp_artifacts (artifact_id, endpoint_id, artifact_type, filename, sha256, size_bytes, chain_of_custody, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (artifact_id) DO NOTHING`,
      [artId, endpoint_id, artifact_type ?? "other", filename, hash, size_bytes ?? null, chain_of_custody ?? null, crta]
    );
    res.json({ artifact_id: artId, endpoint_id, filename, sha256: hash, receipt_crta: crta });
  } catch { res.status(500).json({ error: "artifact registration failed" }); }
});

router.get("/ctp/artifacts", async (req: Request, res: Response) => {
  await ctpTableReady;
  const endpoint_id = req.query.endpoint_id as string | undefined;
  const limit       = Math.min(50, Number(req.query.limit ?? 20));
  try {
    const r = await pool.query(
      `SELECT * FROM ctp_artifacts ${endpoint_id ? "WHERE endpoint_id=$1" : ""} ORDER BY collected_at DESC LIMIT ${endpoint_id ? "$2" : "$1"}`,
      endpoint_id ? [endpoint_id, limit] : [limit]
    );
    res.json({ artifacts: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// CTPI: dwell time
router.post("/ctp/dwell", async (req: Request, res: Response) => {
  await ctpTableReady;
  const { endpoint_id, hostname, first_seen_at, threat_name, severity = "medium" } = req.body as {
    endpoint_id?: string; hostname?: string; first_seen_at?: string; threat_name?: string; severity?: string;
  };
  if (!endpoint_id || !first_seen_at) return void res.status(400).json({ error: "endpoint_id and first_seen_at required" });
  const dwellHours = (Date.now() - new Date(first_seen_at).getTime()) / 3_600_000;
  const dwellId = `DWL-${Date.now()}`;
  const crta = buildCrta({ dwellId, endpointId: endpoint_id, dwellHours: Math.round(dwellHours) });
  try {
    await pool.query(`
      INSERT INTO ctp_dwell_records (dwell_id, endpoint_id, hostname, first_seen_at, dwell_hours, threat_name, severity, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [dwellId, endpoint_id, hostname ?? null, first_seen_at, dwellHours.toFixed(1), threat_name ?? null, severity, crta]
    );
    res.json({ dwell_id: dwellId, endpoint_id, dwell_hours: Number(dwellHours.toFixed(1)), severity, receipt_crta: crta });
  } catch { res.status(500).json({ error: "dwell record failed" }); }
});

router.get("/ctp/dwell", async (_req: Request, res: Response) => {
  await ctpTableReady;
  try {
    const r = await pool.query(`SELECT * FROM ctp_dwell_records ORDER BY dwell_hours DESC LIMIT 20`);
    const avg = r.rows.length ? Number((r.rows.reduce((s: number, row: { dwell_hours: string }) => s + Number(row.dwell_hours), 0) / r.rows.length).toFixed(1)) : 0;
    res.json({ dwell_records: r.rows, avg_dwell_hours: avg, nist_ref: "SP 800-137 (ISCM) — Detection Efficacy" });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// CTPJ: evidence bundle
router.get("/ctp/evidence/:endpointId", async (req: Request, res: Response) => {
  await ctpTableReady;
  try {
    const [events, actions, artifacts, dwell] = await Promise.all([
      pool.query(`SELECT * FROM ctp_events WHERE endpoint_id=$1 ORDER BY received_at DESC LIMIT 20`, [req.params.endpointId]),
      pool.query(`SELECT * FROM ctp_containment_actions WHERE endpoint_id=$1 ORDER BY executed_at DESC LIMIT 10`, [req.params.endpointId]),
      pool.query(`SELECT * FROM ctp_artifacts WHERE endpoint_id=$1 ORDER BY collected_at DESC`, [req.params.endpointId]),
      pool.query(`SELECT * FROM ctp_dwell_records WHERE endpoint_id=$1 ORDER BY dwell_hours DESC LIMIT 5`, [req.params.endpointId]),
    ]);
    const crta = buildCrta({ type: "CTPJ", endpointId: req.params.endpointId });
    res.json({
      bundle_id: `EVID-CTP-${req.params.endpointId}`,
      endpoint_id: req.params.endpointId,
      events: events.rows, containment_actions: actions.rows,
      forensic_artifacts: artifacts.rows, dwell_records: dwell.rows,
      behavioral_patterns_catalog: BEHAVIORAL_PATTERNS,
      nist_refs: ["SP 800-53 SI-3/SI-4/SI-7","SP 800-137 (ISCM)","SP 800-184 (Recovery)"],
      cmmc_practices: ["IR.2.092","SI.1.210","SI.2.214"],
      bundle_crta: crta, generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "evidence failed" }); }
});

// Stats
router.get("/ctp/stats", async (_req: Request, res: Response) => {
  await ctpTableReady;
  try {
    const [evts, iocs, acts, dwell] = await Promise.all([
      pool.query<{ total: string; alerts: string; critical: string }>(
        `SELECT COUNT(*) AS total, SUM(CASE WHEN is_alert AND NOT suppressed THEN 1 ELSE 0 END) AS alerts,
           SUM(CASE WHEN severity='critical' AND NOT suppressed THEN 1 ELSE 0 END) AS critical FROM ctp_events`
      ),
      pool.query<{ total: string }>(`SELECT COUNT(*) AS total FROM ctp_iocs WHERE is_active=TRUE`),
      pool.query<{ total: string }>(`SELECT COUNT(*) AS total FROM ctp_containment_actions`),
      pool.query<{ avg: string }>(`SELECT ROUND(AVG(dwell_hours),1) AS avg FROM ctp_dwell_records`),
    ]);
    res.json({
      total_events: Number(evts.rows[0]?.total ?? 0),
      active_alerts: Number(evts.rows[0]?.alerts ?? 0),
      critical_events: Number(evts.rows[0]?.critical ?? 0),
      active_iocs: Number(iocs.rows[0]?.total ?? 0),
      containment_actions: Number(acts.rows[0]?.total ?? 0),
      avg_dwell_hours: Number(dwell.rows[0]?.avg ?? 0),
    });
  } catch { res.status(500).json({ error: "stats failed" }); }
});

export default router;
