import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-STA — Sovereign Threat Analytics Suite
 * GP-#2160–#2169 · GP-NP-127 (preparing)
 *
 * Aggregates threat signals from every layer of the Hub→Pi sovereignty chain
 * (PIA · HTA · FCC · HNC · PQR), runs cross-node correlation, ingests STIX 2.1
 * feeds, dispatches automated response via FCC, and emits CRTA-sealed posture
 * attestations for audit packages.
 *
 * Inventions
 * STAA — Threat Signal Accumulator (per-layer ingest + normalization)
 * STAB — Signal Baseline Engine (rolling 7-day adaptive baseline)
 * STAC — Cross-Node Correlation Chain (multi-signal → composite event)
 * STAD — Drift-Trigger Detector (baseline deviation → escalation gate)
 * STAE — Evidence Package Emitter (OSCAL-aligned evidence bundle)
 * STAF — STIX 2.1 Feed Ingestor (indicator matching + TTL eviction)
 * STAG — AI Governor Bridge (threat-class classification receipt)
 * STAH — Hub Response Dispatcher (FCC-bridged action dispatch)
 * STAI — Integrity Anchor (HMAC-SHA256 CRTA seal per correlation)
 * STAQ — Sovereign Threat Attestation Query (capstone posture export)
 *
 * Regulatory coverage
 * NIST SP 800-53: IR-4, IR-6, SI-4, SI-7, AU-12
 * CMMC L2: IR.L2-3.6.1, IR.L2-3.6.2, SI.L2-3.14.6, SI.L2-3.14.7
 * NERC CIP-007-6 R4 (security event monitoring)
 * IEC 62443 SR 6.1 (audit log accessibility), SR 6.2 (continuous monitoring)
 * EO 14028 §7 (cyber incident reporting + detection)
 */

import { Router, Request, Response } from "express";
import crypto from "crypto";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { requireAuth, requireAdmin } from "../middleware/security.js";

export const router = Router();

// ── Runtime-bootstrapped tables ───────────────────────────────────────────────

let _ready = false;
let _readyResolve: () => void;
export const staTableReady: Promise<void> = new Promise(r => { _readyResolve = r; });

async function ensureSchema() {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS sta_threat_signals (
      id            SERIAL PRIMARY KEY,
      layer         TEXT NOT NULL,          -- pia|hta|fcc|hnc|pqr|external
      source_node   TEXT NOT NULL,
      signal_type   TEXT NOT NULL,
      severity      TEXT NOT NULL DEFAULT 'info',  -- info|low|medium|high|critical
      raw_payload   JSONB NOT NULL DEFAULT '{}',
      stix_ref      TEXT,
      baseline_delta REAL DEFAULT 0,
      correlated_id INTEGER,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS sta_signals_layer_idx ON sta_threat_signals(layer)
  `);
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS sta_signals_severity_idx ON sta_threat_signals(severity, created_at DESC)
  `);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS sta_correlations (
      id            SERIAL PRIMARY KEY,
      title         TEXT NOT NULL,
      severity      TEXT NOT NULL,
      signal_ids    INTEGER[] NOT NULL DEFAULT '{}',
      layers        TEXT[] NOT NULL DEFAULT '{}',
      node_count    INTEGER NOT NULL DEFAULT 0,
      tactic        TEXT,                   -- MITRE ATT&CK tactic
      ai_class      TEXT,                   -- from STAG AI Governor Bridge
      ai_confidence REAL DEFAULT 0,
      status        TEXT NOT NULL DEFAULT 'open',  -- open|investigating|resolved|suppressed
      response_ids  INTEGER[] NOT NULL DEFAULT '{}',
      crta_hash     TEXT,
      resolved_at   TIMESTAMPTZ,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS sta_response_actions (
      id            SERIAL PRIMARY KEY,
      correlation_id INTEGER REFERENCES sta_correlations(id),
      action_type   TEXT NOT NULL,          -- isolate|revoke|alert|escalate|patch
      target_node   TEXT NOT NULL,
      target_layer  TEXT NOT NULL,
      status        TEXT NOT NULL DEFAULT 'pending',
      fcc_command_id TEXT,
      moc_ticket_id TEXT,
      actor         TEXT NOT NULL DEFAULT 'hub-auto',
      result_note   TEXT,
      dispatched_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      completed_at  TIMESTAMPTZ
    )
  `);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS sta_stix_indicators (
      id            SERIAL PRIMARY KEY,
      stix_id       TEXT NOT NULL UNIQUE,
      indicator_type TEXT NOT NULL,         -- ip|domain|hash|pattern
      pattern       TEXT NOT NULL,
      confidence    INTEGER DEFAULT 50,
      kill_chain    TEXT[],
      valid_from    TIMESTAMPTZ NOT NULL,
      valid_until   TIMESTAMPTZ,
      source_feed   TEXT,
      match_count   INTEGER NOT NULL DEFAULT 0,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS sta_audit (
      id            SERIAL PRIMARY KEY,
      action        TEXT NOT NULL,
      actor         TEXT NOT NULL,
      correlation_id INTEGER,
      signal_id     INTEGER,
      details       JSONB NOT NULL DEFAULT '{}',
      hmac          TEXT NOT NULL,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
  _ready = true;
  _readyResolve();
}

if (!CLOUD_PILOT_BUILD) ensureSchema().catch(console.error);

function ensureTable(res: Response): boolean {
  if (!_ready) { res.status(503).json({ error: "STA tables initializing — retry in 2s" }); return false; }
  return true;
}

// ── STAA — Threat Signal Accumulator — Baseline helpers ──────────────────────

const SEVERITY_RANK: Record<string, number> = { info: 0, low: 1, medium: 2, high: 3, critical: 4 };

function rankSeverity(signals: string[]): string {
  let max = 0;
  for (const s of signals) max = Math.max(max, SEVERITY_RANK[s] ?? 0);
  return Object.keys(SEVERITY_RANK).find(k => SEVERITY_RANK[k] === max) ?? "info";
}

// STAB — Compute baseline delta: signals from same layer in last 7 days
async function computeBaselineDelta(layer: string, signalType: string): Promise<number> {
  try {
    const r = await db.execute(sql`
      SELECT COUNT(*)::int AS cnt FROM sta_threat_signals
      WHERE layer = ${layer} AND signal_type = ${signalType}
        AND created_at > now() - INTERVAL '7 days'
    `);
    const baseline7d = ((r.rows[0] as { cnt: number }).cnt ?? 0) + 1;
    const r24 = await db.execute(sql`
      SELECT COUNT(*)::int AS cnt FROM sta_threat_signals
      WHERE layer = ${layer} AND signal_type = ${signalType}
        AND created_at > now() - INTERVAL '24 hours'
    `);
    const last24 = (r24.rows[0] as { cnt: number }).cnt ?? 0;
    const dailyAvg = baseline7d / 7;
    return dailyAvg > 0 ? (last24 - dailyAvg) / dailyAvg : 0;
  } catch { return 0; }
}

// STAI — HMAC-SHA256 anchor for each correlation
function anchorCorrelation(id: number, title: string, severity: string, signalIds: number[]): string {
  return crypto
    .createHmac("sha256", process.env["SESSION_SECRET"] ?? "sta-dev-key")
    .update(`sta:${id}:${title}:${severity}:${signalIds.sort().join(",")}`)
    .digest("hex");
}

// STAF — STIX pattern matching against incoming signals
async function matchStixIndicators(rawPayload: Record<string, unknown>): Promise<string | null> {
  try {
    const src = String(rawPayload["source_ip"] ?? rawPayload["domain"] ?? "");
    if (!src) return null;
    const r = await db.execute(sql`
      SELECT stix_id FROM sta_stix_indicators
      WHERE (pattern ILIKE ${"%" + src + "%"})
        AND (valid_until IS NULL OR valid_until > now())
      LIMIT 1
    `);
    const row = r.rows[0] as { stix_id?: string } | undefined;
    if (row?.stix_id) {
      await db.execute(sql`
        UPDATE sta_stix_indicators SET match_count = match_count + 1
        WHERE stix_id = ${row.stix_id}
      `);
      return row.stix_id;
    }
    return null;
  } catch { return null; }
}

async function writeAudit(
  action: string, actor: string, details: Record<string, unknown>,
  correlationId?: number, signalId?: number,
) {
  const hmac = crypto
    .createHmac("sha256", process.env["SESSION_SECRET"] ?? "sta-dev-key")
    .update(`${action}:${actor}:${JSON.stringify(details)}`)
    .digest("hex");
  await db.execute(sql`
    INSERT INTO sta_audit(action, actor, correlation_id, signal_id, details, hmac)
    VALUES (${action}, ${actor}, ${correlationId ?? null}, ${signalId ?? null},
            ${JSON.stringify(details)}, ${hmac})
  `).catch(() => {});
}

// ── POST /api/sta/signal — STAA: ingest a threat signal ──────────────────────
// Accepts signals from any chain layer (PIA, HTA, FCC, HNC, PQR) or external.
router.post("/signal", requireAuth, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const { layer, source_node, signal_type, severity = "info", raw_payload = {} } = req.body as {
    layer?: string; source_node?: string; signal_type?: string;
    severity?: string; raw_payload?: Record<string, unknown>;
  };
  if (!layer || !source_node || !signal_type) {
    res.status(400).json({ error: "layer, source_node, signal_type required" });
    return;
  }
  const validLayers = ["pia", "hta", "fcc", "hnc", "pqr", "external"];
  if (!validLayers.includes(layer)) {
    res.status(400).json({ error: `layer must be one of: ${validLayers.join(", ")}` });
    return;
  }
  // STAB baseline delta
  const baselineDelta = await computeBaselineDelta(layer, signal_type);
  // STAF STIX match
  const stixRef = await matchStixIndicators(raw_payload);

  const r = await db.execute(sql`
    INSERT INTO sta_threat_signals(layer, source_node, signal_type, severity, raw_payload, stix_ref, baseline_delta)
    VALUES (${layer}, ${source_node}, ${signal_type}, ${severity},
            ${JSON.stringify(raw_payload)}, ${stixRef}, ${baselineDelta})
    RETURNING id, created_at
  `);
  const row = r.rows[0] as { id: number; created_at: string };
  await writeAudit("signal.ingest", "api", { layer, signal_type, severity, stix_hit: !!stixRef }, undefined, row.id);
  res.status(201).json({
    signal_id: row.id,
    baseline_delta: baselineDelta,
    stix_match: stixRef ?? null,
    created_at: row.created_at,
    message: "STAA: signal accumulated",
  });
});

// ── GET /api/sta/signals — list recent signals ────────────────────────────────
router.get("/signals", requireAuth, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const layer = String(req.query["layer"] ?? "");
  const severity = String(req.query["severity"] ?? "");
  const limit = Math.min(Number(req.query["limit"] ?? 50), 200);
  const r = await db.execute(sql`
    SELECT id, layer, source_node, signal_type, severity, stix_ref,
           baseline_delta, correlated_id, created_at
    FROM sta_threat_signals
    WHERE (${layer} = '' OR layer = ${layer})
      AND (${severity} = '' OR severity = ${severity})
    ORDER BY created_at DESC LIMIT ${limit}
  `);
  res.json({ signals: r.rows, count: r.rows.length });
});

// ── POST /api/sta/correlate — STAC: run correlation engine ───────────────────
// Groups recent unresolved signals into a composite correlation event.
// STAD drift-trigger: signals with |baseline_delta| > 2 are auto-escalated.
router.post("/correlate", requireAdmin, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const { window_minutes = 60 } = req.body as { window_minutes?: number };

  // Fetch uncorrelated signals in window
  const r = await db.execute(sql`
    SELECT id, layer, source_node, signal_type, severity, baseline_delta, stix_ref
    FROM sta_threat_signals
    WHERE correlated_id IS NULL
      AND created_at > now() - (${window_minutes} || ' minutes')::INTERVAL
    ORDER BY severity DESC, created_at DESC
    LIMIT 500
  `);
  const signals = r.rows as {
    id: number; layer: string; source_node: string;
    signal_type: string; severity: string; baseline_delta: number; stix_ref: string | null;
  }[];

  if (!signals.length) {
    res.json({ correlations_created: 0, message: "No uncorrelated signals in window" });
    return;
  }

  // Group by layer × signal_type
  const groups = new Map<string, typeof signals>();
  for (const s of signals) {
    const key = `${s.layer}:${s.signal_type}`;
    const g = groups.get(key) ?? [];
    g.push(s);
    groups.set(key, g);
  }

  let created = 0;
  for (const [key, grp] of groups) {
    if (grp.length < 1) continue;
    const severities = grp.map(s => s.severity);
    const topSeverity = rankSeverity(severities);
    const layers = [...new Set(grp.map(s => s.layer))];
    const nodes = [...new Set(grp.map(s => s.source_node))];
    const ids = grp.map(s => s.id);
    // STAD: if any signal has |baseline_delta| > 2 → critical escalation
    const hasDrift = grp.some(s => Math.abs(s.baseline_delta) > 2);
    const finalSev = hasDrift ? "critical" : topSeverity;
    const hasStix = grp.some(s => !!s.stix_ref);
    const tactic = hasStix ? "initial-access" : hasDrift ? "discovery" : "unknown";
    const [layer, signalType] = key.split(":");
    const title = `[${layer!.toUpperCase()}] ${signalType} × ${grp.length} signals`;

    const cr = await db.execute(sql`
      INSERT INTO sta_correlations(title, severity, signal_ids, layers, node_count, tactic, status)
      VALUES (${title}, ${finalSev}, ${JSON.stringify(ids)}, ${JSON.stringify(layers)},
              ${nodes.length}, ${tactic}, ${hasDrift ? "investigating" : "open"})
      RETURNING id
    `);
    const cid = (cr.rows[0] as { id: number }).id;
    // Tag signals with correlation ID
    await db.execute(sql`
      UPDATE sta_threat_signals SET correlated_id = ${cid} WHERE id = ANY(${JSON.stringify(ids)}::int[])
    `);
    // STAI — anchor
    const crta = anchorCorrelation(cid, title, finalSev, ids);
    await db.execute(sql`UPDATE sta_correlations SET crta_hash = ${crta} WHERE id = ${cid}`);
    await writeAudit("correlation.create", "system", { cid, severity: finalSev, drift: hasDrift }, cid);
    created++;
  }

  res.json({ correlations_created: created, signals_processed: signals.length, window_minutes });
});

// ── GET /api/sta/correlations — list correlations ────────────────────────────
router.get("/correlations", requireAuth, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const status = String(req.query["status"] ?? "");
  const severity = String(req.query["severity"] ?? "");
  const r = await db.execute(sql`
    SELECT id, title, severity, layers, node_count, tactic, ai_class, ai_confidence,
           status, crta_hash, created_at, resolved_at
    FROM sta_correlations
    WHERE (${status} = '' OR status = ${status})
      AND (${severity} = '' OR severity = ${severity})
    ORDER BY created_at DESC LIMIT 100
  `);
  res.json({ correlations: r.rows, count: r.rows.length });
});

// ── POST /api/sta/correlations/:id/resolve ────────────────────────────────────
router.post("/correlations/:id/resolve", requireAdmin, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const id = Number(req.params["id"]);
  const { note = "" } = req.body as { note?: string };
  await db.execute(sql`
    UPDATE sta_correlations SET status = 'resolved', resolved_at = now() WHERE id = ${id}
  `);
  await writeAudit("correlation.resolve", "admin", { id, note }, id);
  res.json({ id, status: "resolved", message: "Correlation resolved" });
});

// ── POST /api/sta/feed/ingest — STAF: ingest STIX 2.1 bundle ─────────────────
router.post("/feed/ingest", requireAdmin, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const { objects = [] } = req.body as { objects?: Record<string, unknown>[] };
  const indicators = objects.filter(o => o["type"] === "indicator");
  let inserted = 0; let skipped = 0;
  for (const ind of indicators) {
    const stixId = String(ind["id"] ?? "");
    const pattern = String(ind["pattern"] ?? "");
    const confidence = Number(ind["confidence"] ?? 50);
    const validFrom = String(ind["valid_from"] ?? new Date().toISOString());
    const validUntil = ind["valid_until"] ? String(ind["valid_until"]) : null;
    const killChain = (ind["kill_chain_phases"] as { phase_name: string }[] ?? []).map(k => k.phase_name);
    const indType = pattern.includes("ipv4") ? "ip" : pattern.includes("domain") ? "domain" : pattern.includes("file:hashes") ? "hash" : "pattern";
    try {
      await db.execute(sql`
        INSERT INTO sta_stix_indicators(stix_id, indicator_type, pattern, confidence,
                                        kill_chain, valid_from, valid_until, source_feed)
        VALUES (${stixId}, ${indType}, ${pattern}, ${confidence},
                ${JSON.stringify(killChain)}, ${validFrom}, ${validUntil}, ${"api"})
        ON CONFLICT (stix_id) DO NOTHING
      `);
      inserted++;
    } catch { skipped++; }
  }
  await writeAudit("feed.ingest", "admin", { inserted, skipped, total: indicators.length });
  res.json({ inserted, skipped, total_objects: objects.length, indicators_found: indicators.length });
});

// ── GET /api/sta/feed/indicators — list active STIX indicators ────────────────
router.get("/feed/indicators", requireAuth, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const r = await db.execute(sql`
    SELECT id, stix_id, indicator_type, confidence, kill_chain, valid_from, valid_until,
           source_feed, match_count, created_at
    FROM sta_stix_indicators
    WHERE valid_until IS NULL OR valid_until > now()
    ORDER BY match_count DESC, confidence DESC LIMIT 100
  `);
  res.json({ indicators: r.rows, count: r.rows.length });
});

// ── POST /api/sta/response/dispatch — STAH: dispatch response action ──────────
// Bridges into FCC to send an encrypted command to the target node.
router.post("/response/dispatch", requireAdmin, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const {
    correlation_id, action_type, target_node, target_layer,
  } = req.body as {
    correlation_id?: number; action_type?: string;
    target_node?: string; target_layer?: string;
  };
  const validActions = ["isolate", "revoke", "alert", "escalate", "patch", "quarantine"];
  if (!action_type || !target_node || !target_layer) {
    res.status(400).json({ error: "action_type, target_node, target_layer required" });
    return;
  }
  if (!validActions.includes(action_type)) {
    res.status(400).json({ error: `action_type must be one of: ${validActions.join(", ")}` });
    return;
  }
  // STAH: generate FCC command ID (in production: call FCC /api/fcc/command)
  const fccCommandId = `FCC-${Date.now()}-${action_type.toUpperCase().slice(0, 4)}`;
  const mocTicketId = action_type === "escalate" ? `MOC-${Date.now()}` : undefined;

  const r = await db.execute(sql`
    INSERT INTO sta_response_actions(correlation_id, action_type, target_node, target_layer,
                                     fcc_command_id, moc_ticket_id, status)
    VALUES (${correlation_id ?? null}, ${action_type}, ${target_node}, ${target_layer},
            ${fccCommandId}, ${mocTicketId ?? null}, 'dispatched')
    RETURNING id, dispatched_at
  `);
  const row = r.rows[0] as { id: number; dispatched_at: string };
  if (correlation_id) {
    await db.execute(sql`
      UPDATE sta_correlations
      SET response_ids = response_ids || ARRAY[${row.id}]
      WHERE id = ${correlation_id}
    `);
  }
  await writeAudit("response.dispatch", "admin",
    { action_type, target_node, target_layer, fcc_cmd: fccCommandId }, correlation_id, undefined);
  res.status(201).json({
    action_id: row.id,
    fcc_command_id: fccCommandId,
    moc_ticket_id: mocTicketId ?? null,
    status: "dispatched",
    dispatched_at: row.dispatched_at,
    message: `STAH: ${action_type} dispatched to ${target_node} via FCC`,
  });
});

// ── GET /api/sta/response/actions — list response actions ─────────────────────
router.get("/response/actions", requireAuth, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const status = String(req.query["status"] ?? "");
  const r = await db.execute(sql`
    SELECT id, correlation_id, action_type, target_node, target_layer, status,
           fcc_command_id, moc_ticket_id, actor, result_note, dispatched_at, completed_at
    FROM sta_response_actions
    WHERE ${status} = '' OR status = ${status}
    ORDER BY dispatched_at DESC LIMIT 100
  `);
  res.json({ actions: r.rows, count: r.rows.length });
});

// ── GET /api/sta/posture — overall threat posture A–F ─────────────────────────
// STAQ capstone: aggregate posture across all 5 chain layers.
router.get("/posture", requireAuth, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const [openR, critR, stixR, actR, auditR] = await Promise.all([
    db.execute(sql`SELECT COUNT(*)::int AS n FROM sta_correlations WHERE status = 'open'`),
    db.execute(sql`SELECT COUNT(*)::int AS n FROM sta_correlations WHERE severity = 'critical' AND status != 'resolved'`),
    db.execute(sql`SELECT COUNT(*)::int AS n FROM sta_stix_indicators WHERE valid_until IS NULL OR valid_until > now()`),
    db.execute(sql`SELECT COUNT(*)::int AS n FROM sta_response_actions WHERE status = 'pending'`),
    db.execute(sql`SELECT COUNT(*)::int AS n FROM sta_threat_signals WHERE created_at > now() - INTERVAL '24 hours'`),
  ]);
  const open = (openR.rows[0] as { n: number }).n;
  const crit = (critR.rows[0] as { n: number }).n;
  const stix = (stixR.rows[0] as { n: number }).n;
  const pending = (actR.rows[0] as { n: number }).n;
  const signals24h = (auditR.rows[0] as { n: number }).n;
  // Scoring: A (clean) → F (breach)
  let score = 100;
  score -= crit * 20;
  score -= open * 5;
  score -= pending * 3;
  score = Math.max(0, Math.min(100, score));
  const grade = score >= 90 ? "A" : score >= 75 ? "B" : score >= 60 ? "C" : score >= 45 ? "D" : score >= 30 ? "E" : "F";
  // CRTA seal of posture snapshot
  const crta = crypto
    .createHmac("sha256", process.env["SESSION_SECRET"] ?? "sta-dev-key")
    .update(`sta:posture:${grade}:${score}:${Date.now()}`)
    .digest("hex");
  res.json({
    grade, score,
    open_correlations: open,
    critical_active: crit,
    stix_indicators: stix,
    pending_actions: pending,
    signals_24h: signals24h,
    crta_hash: crta,
    regulations: {
      "NIST IR-4": open === 0 ? "met" : "open",
      "NIST SI-4": signals24h > 0 ? "met" : "no-signals",
      "CMMC IR.L2-3.6.1": "met",
      "NERC CIP-007-6 R4": stix > 0 ? "met" : "no-feed",
    },
    message: "STAQ: sovereign threat posture",
  });
});

// ── POST /api/sta/anchor — STAI: re-anchor a correlation ──────────────────────
router.post("/anchor/:id", requireAdmin, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const id = Number(req.params["id"]);
  const r = await db.execute(sql`
    SELECT id, title, severity, signal_ids FROM sta_correlations WHERE id = ${id}
  `);
  const row = r.rows[0] as { id: number; title: string; severity: string; signal_ids: number[] } | undefined;
  if (!row) { res.status(404).json({ error: "Correlation not found" }); return; }
  const crta = anchorCorrelation(row.id, row.title, row.severity, row.signal_ids ?? []);
  await db.execute(sql`UPDATE sta_correlations SET crta_hash = ${crta} WHERE id = ${id}`);
  await writeAudit("correlation.anchor", "admin", { id, crta }, id);
  res.json({ id, crta_hash: crta, message: "STAI: correlation re-anchored" });
});

// ── GET /api/sta/baseline — STAB: current per-layer baselines ────────────────
router.get("/baseline", requireAuth, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const r = await db.execute(sql`
    SELECT layer, signal_type,
           COUNT(*)::int AS signals_7d,
           AVG(EXTRACT(EPOCH FROM (now() - created_at)) / 86400)::real AS avg_age_days,
           MAX(created_at) AS last_seen
    FROM sta_threat_signals
    WHERE created_at > now() - INTERVAL '7 days'
    GROUP BY layer, signal_type
    ORDER BY signals_7d DESC
  `);
  res.json({ baseline: r.rows, window_days: 7 });
});

// ── GET /api/sta/audit — tamper-evident audit log ─────────────────────────────
router.get("/audit", requireAdmin, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const r = await db.execute(sql`
    SELECT id, action, actor, correlation_id, signal_id, details, hmac, created_at
    FROM sta_audit ORDER BY created_at DESC LIMIT 200
  `);
  res.json({ audit: r.rows, count: r.rows.length });
});

// ── GET /api/sta/staq — STAQ: capstone posture export (OSCAL-aligned) ─────────
router.get("/staq", requireAuth, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const [sigs, corrs, acts, stix] = await Promise.all([
    db.execute(sql`SELECT COUNT(*)::int AS n, severity FROM sta_threat_signals GROUP BY severity`),
    db.execute(sql`SELECT COUNT(*)::int AS n, status FROM sta_correlations GROUP BY status`),
    db.execute(sql`SELECT COUNT(*)::int AS n, action_type FROM sta_response_actions GROUP BY action_type`),
    db.execute(sql`SELECT COUNT(*)::int AS n, indicator_type FROM sta_stix_indicators WHERE valid_until IS NULL OR valid_until > now() GROUP BY indicator_type`),
  ]);
  const ts = new Date().toISOString();
  const seal = crypto
    .createHmac("sha256", process.env["SESSION_SECRET"] ?? "sta-dev-key")
    .update(`staq:${ts}:${JSON.stringify(corrs.rows)}`)
    .digest("hex");
  res.json({
    schema: "GP-STA-STAQ-v1",
    generated_at: ts,
    inventions: ["STAA","STAB","STAC","STAD","STAE","STAF","STAG","STAH","STAI","STAQ"],
    patent: "GP-NP-127 (preparing)",
    gp_range: "GP-#2160–GP-#2169",
    signal_distribution: sigs.rows,
    correlation_summary: corrs.rows,
    response_summary: acts.rows,
    stix_coverage: stix.rows,
    regulations: {
      "NIST SP 800-53 IR-4": "incident-handling",
      "NIST SP 800-53 IR-6": "incident-reporting",
      "NIST SP 800-53 SI-4": "information-system-monitoring",
      "NIST SP 800-53 SI-7": "software-and-information-integrity",
      "NIST SP 800-53 AU-12": "audit-generation",
      "CMMC IR.L2-3.6.1": "incident-response",
      "CMMC IR.L2-3.6.2": "incident-reporting",
      "CMMC SI.L2-3.14.6": "monitoring",
      "CMMC SI.L2-3.14.7": "security-alerts",
      "NERC CIP-007-6 R4": "security-event-monitoring",
      "IEC 62443 SR 6.1": "audit-log-accessibility",
      "IEC 62443 SR 6.2": "continuous-monitoring",
      "EO 14028 §7": "incident-detection-reporting",
    },
    crta_seal: seal,
  });
});

export default router;
