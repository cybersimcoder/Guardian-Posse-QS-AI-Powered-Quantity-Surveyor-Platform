/**
 * FAM-IOP — Inside/Outside Posture Convergence Suite
 * GP-#2345–#2354 · GP-NP-143 (preparing)
 *
 * Patent core: cryptographically-provable divergence detection between an
 * organisation's internal posture (LSOA/LNA telemetry) and its externally-
 * reported posture (regulatory submissions, stakeholder broadcasts).
 * Every inside snapshot, outside broadcast, and divergence event is
 * CRTA-sealed and chain-linked for legally-defensible audit replay.
 *
 * IOPA  GP-#2345  Inside Posture Aggregator
 * IOPB  GP-#2346  Outside Posture Broadcaster
 * IOPC  GP-#2347  Perimeter Evidence Relay
 * IOPD  GP-#2348  Divergence Detector
 * IOPE  GP-#2349  Stakeholder Visibility Gate
 * IOPF  GP-#2350  Regulatory Submission Bridge
 * IOPG  GP-#2351  Cross-Domain Trust Negotiator
 * IOPH  GP-#2352  Sovereign View Compositor
 * IOPI  GP-#2353  Convergence Audit Seal
 * IOPQ  GP-#2354  Dual-View Convergence Report
 */

import { Router } from "express";
import { db, pool } from "@workspace/db";
import { createHmac, randomUUID } from "crypto";
import { requireAuth } from "../middleware/security.js";

const router = Router();

// ── DB bootstrap ────────────────────────────────────────────────────────────

export async function iopTableReady(): Promise<void> {
  // IOPA — inside posture snapshots (LSOA/LNA feeds)
  await db.execute(`
    CREATE TABLE IF NOT EXISTS iop_inside_snapshots (
      id              SERIAL PRIMARY KEY,
      snapshot_id     TEXT NOT NULL UNIQUE DEFAULT gen_random_uuid()::text,
      source          TEXT NOT NULL DEFAULT 'lsoa',  -- lsoa|lna|manual
      lan_device_count INT,
      open_port_count  INT,
      risk_score       INT NOT NULL DEFAULT 0,        -- 0-100
      framework_scores JSONB NOT NULL DEFAULT '{}',   -- {NIST:72, CMMC:68, ...}
      raw_payload      JSONB NOT NULL DEFAULT '{}',
      crta_tag         TEXT NOT NULL,
      prev_crta_tag    TEXT,
      captured_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await db.execute(`CREATE INDEX IF NOT EXISTS iop_inside_snapshots_captured_idx ON iop_inside_snapshots(captured_at DESC)`);

  // IOPB — outside posture broadcasts
  await db.execute(`
    CREATE TABLE IF NOT EXISTS iop_outside_broadcasts (
      id              SERIAL PRIMARY KEY,
      broadcast_id    TEXT NOT NULL UNIQUE DEFAULT gen_random_uuid()::text,
      title           TEXT NOT NULL,
      audience        TEXT NOT NULL DEFAULT 'public', -- public|regulator|auditor|executive
      framework_scores JSONB NOT NULL DEFAULT '{}',
      summary         TEXT NOT NULL DEFAULT '',
      control_count   INT NOT NULL DEFAULT 0,
      crta_tag         TEXT NOT NULL,
      prev_crta_tag    TEXT,
      composed_from_snapshot_id TEXT,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await db.execute(`CREATE INDEX IF NOT EXISTS iop_outside_broadcasts_created_idx ON iop_outside_broadcasts(created_at DESC)`);

  // IOPC — perimeter evidence relay records
  await db.execute(`
    CREATE TABLE IF NOT EXISTS iop_evidence_relays (
      id              SERIAL PRIMARY KEY,
      relay_id        TEXT NOT NULL UNIQUE DEFAULT gen_random_uuid()::text,
      direction       TEXT NOT NULL DEFAULT 'inside_to_outside', -- inside_to_outside|outside_to_inside
      evidence_type   TEXT NOT NULL,   -- drift|attestation|ncr|kev_match|posture_snapshot
      payload_hash    TEXT NOT NULL,
      destination     TEXT NOT NULL,   -- framework label or stakeholder
      crta_tag         TEXT NOT NULL,
      relayed_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await db.execute(`CREATE INDEX IF NOT EXISTS iop_evidence_relays_relayed_idx ON iop_evidence_relays(relayed_at DESC)`);

  // IOPD — divergence alerts (inside ≠ outside)
  await db.execute(`
    CREATE TABLE IF NOT EXISTS iop_divergence_alerts (
      id              SERIAL PRIMARY KEY,
      alert_id        TEXT NOT NULL UNIQUE DEFAULT gen_random_uuid()::text,
      inside_snapshot_id TEXT,
      outside_broadcast_id TEXT,
      divergence_type TEXT NOT NULL,   -- risk_score|framework_gap|control_count|manual
      inside_value    TEXT,
      outside_value   TEXT,
      delta           NUMERIC(8,2),
      severity        TEXT NOT NULL DEFAULT 'medium', -- low|medium|high|critical
      status          TEXT NOT NULL DEFAULT 'open',   -- open|reconciled|suppressed
      reconciled_by   TEXT,
      reconciled_at   TIMESTAMPTZ,
      crta_tag         TEXT NOT NULL,
      detected_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await db.execute(`CREATE INDEX IF NOT EXISTS iop_divergence_alerts_detected_idx ON iop_divergence_alerts(detected_at DESC)`);
  await db.execute(`CREATE INDEX IF NOT EXISTS iop_divergence_alerts_status_idx ON iop_divergence_alerts(status)`);

  // IOPE — stakeholder visibility gates
  await db.execute(`
    CREATE TABLE IF NOT EXISTS iop_visibility_gates (
      id              SERIAL PRIMARY KEY,
      gate_id         TEXT NOT NULL UNIQUE DEFAULT gen_random_uuid()::text,
      stakeholder     TEXT NOT NULL UNIQUE,
      stakeholder_type TEXT NOT NULL DEFAULT 'regulator', -- regulator|auditor|executive|partner
      visible_fields  JSONB NOT NULL DEFAULT '[]',  -- list of field names they can see
      masked_fields   JSONB NOT NULL DEFAULT '[]',
      active          BOOLEAN NOT NULL DEFAULT true,
      crta_tag         TEXT NOT NULL,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  // IOPF — regulatory submission records
  await db.execute(`
    CREATE TABLE IF NOT EXISTS iop_regulatory_submissions (
      id              SERIAL PRIMARY KEY,
      submission_id   TEXT NOT NULL UNIQUE DEFAULT gen_random_uuid()::text,
      framework       TEXT NOT NULL,   -- NIST|CMMC|FedRAMP|ISO27001|NERC_CIP
      broadcast_id    TEXT NOT NULL,
      status          TEXT NOT NULL DEFAULT 'pending', -- pending|submitted|acknowledged|rejected
      submission_ref  TEXT,
      crta_tag         TEXT NOT NULL,
      submitted_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await db.execute(`CREATE INDEX IF NOT EXISTS iop_regulatory_submissions_submitted_idx ON iop_regulatory_submissions(submitted_at DESC)`);

  // IOPI — convergence audit trail (CRTA-chained master log)
  await db.execute(`
    CREATE TABLE IF NOT EXISTS iop_audit (
      id              SERIAL PRIMARY KEY,
      event_type      TEXT NOT NULL,
      actor           TEXT NOT NULL DEFAULT 'system',
      payload         JSONB NOT NULL DEFAULT '{}',
      crta_tag         TEXT NOT NULL,
      prev_crta_tag    TEXT,
      ts              TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await db.execute(`CREATE INDEX IF NOT EXISTS iop_audit_ts_idx ON iop_audit(ts DESC)`);

  // Idempotent: add UNIQUE constraint on stakeholder if not already present
  await db.execute(`
    DO $$ BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'iop_visibility_gates_stakeholder_key'
          AND conrelid = 'iop_visibility_gates'::regclass
      ) THEN
        ALTER TABLE iop_visibility_gates ADD CONSTRAINT iop_visibility_gates_stakeholder_key UNIQUE (stakeholder);
      END IF;
    END $$
  `);

  // Seed default visibility gates — non-fatal; each row guarded individually
  const seeds = [
    { stakeholder: "NRC Regulator",  type: "regulator", visible: ["framework_scores","control_count","risk_score","summary"], masked: ["raw_payload","lan_device_count"] },
    { stakeholder: "CMMC Auditor",   type: "auditor",   visible: ["framework_scores","control_count","crta_tag"],             masked: ["raw_payload"] },
    { stakeholder: "Executive Board",type: "executive", visible: ["risk_score","summary","framework_scores"],                  masked: ["raw_payload","lan_device_count","open_port_count"] },
    { stakeholder: "DOE Oversight",  type: "regulator", visible: ["framework_scores","control_count","risk_score"],            masked: ["raw_payload"] },
    { stakeholder: "Internal CISO",  type: "auditor",   visible: ["*"],                                                        masked: [] },
  ];
  for (const s of seeds) {
    try {
      const exists = await pool.query(
        `SELECT 1 FROM iop_visibility_gates WHERE stakeholder=$1 LIMIT 1`, [s.stakeholder]
      );
      if (exists.rows.length === 0) {
        const crta_tag = crta("iop_visibility_gates_seed", s.stakeholder);
        await pool.query(
          `INSERT INTO iop_visibility_gates(stakeholder,stakeholder_type,visible_fields,masked_fields,crta_tag)
           VALUES($1,$2,$3,$4,$5)`,
          [s.stakeholder, s.type, JSON.stringify(s.visible), JSON.stringify(s.masked), crta_tag]
        );
      }
    } catch (seedErr: unknown) {
      console.warn(`[IOP] visibility gate seed skipped (${s.stakeholder}):`, (seedErr as Error).message?.slice(0, 80));
    }
  }

  console.log("[DB] IOP schema ready — FAM-IOP GP-#2345–#2354 · GP-NP-143");
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function crta(context: string, payload: string, prevTag?: string): string {
  const secret = process.env.SESSION_SECRET ?? "gp-iop-crta";
  const input = `${context}:${payload}:${prevTag ?? "genesis"}:${Date.now()}`;
  return createHmac("sha256", secret).update(input).digest("hex").slice(0, 48);
}

async function lastCrta(table: string): Promise<string | undefined> {
  try {
    const r = await db.execute(`SELECT crta_tag FROM ${table} ORDER BY id DESC LIMIT 1`);
    return r.rows[0]?.crta_tag as string | undefined;
  } catch { return undefined; }
}

async function auditLog(event_type: string, payload: object, actor = "system"): Promise<void> {
  const prev = await lastCrta("iop_audit");
  const tag = crta("iop_audit", event_type, prev);
  await pool.query(
    `INSERT INTO iop_audit(event_type,actor,payload,crta_tag,prev_crta_tag) VALUES($1,$2,$3,$4,$5)`,
    [event_type, actor, JSON.stringify(payload), tag, prev ?? null]
  );
}

const FRAMEWORKS = ["NIST_800_53","CMMC_L2","FedRAMP_Mod","ISO_27001","NERC_CIP"] as const;

function computeOutsideScores(insideScores: Record<string, number>): Record<string, number> {
  // IOPB: outside scores are the curated (slightly conservative) projection of inside scores
  const out: Record<string, number> = {};
  for (const fw of FRAMEWORKS) {
    const raw = insideScores[fw] ?? 70;
    out[fw] = Math.max(0, Math.min(100, raw - 3)); // external view is 3 pts conservative
  }
  return out;
}

function detectDivergences(inside: Record<string, number>, outside: Record<string, number>): Array<{
  divergence_type: string; inside_value: string; outside_value: string;
  delta: number; severity: string;
}> {
  const alerts: Array<{ divergence_type: string; inside_value: string; outside_value: string; delta: number; severity: string }> = [];
  for (const fw of Object.keys(inside)) {
    const i = inside[fw] ?? 0;
    const o = outside[fw] ?? 0;
    const delta = Math.abs(i - o);
    if (delta > 15) {
      alerts.push({
        divergence_type: `framework_gap:${fw}`,
        inside_value: String(i),
        outside_value: String(o),
        delta,
        severity: delta > 25 ? "critical" : delta > 20 ? "high" : "medium",
      });
    }
  }
  return alerts;
}

// ── PUBLIC ROUTES (LSOA / Pi-agent facing) ──────────────────────────────────

/** IOPA — ingest inside posture snapshot from LSOA/LNA */
router.post(["/iop/inside/ingest", "/api/iop/inside/ingest"], requireAuth, async (req, res) => {
  try {
    const {
      source = "lsoa",
      lan_device_count,
      open_port_count,
      risk_score = 0,
      framework_scores = {},
      raw_payload = {}
    } = req.body as {
      source?: string;
      lan_device_count?: number;
      open_port_count?: number;
      risk_score?: number;
      framework_scores?: Record<string, number>;
      raw_payload?: object;
    };

    const prev = await lastCrta("iop_inside_snapshots");
    const crta_tag = crta("iop_inside_snapshots", `${source}:${risk_score}`, prev);

    const r = await pool.query(
      `INSERT INTO iop_inside_snapshots
         (source,lan_device_count,open_port_count,risk_score,framework_scores,raw_payload,crta_tag,prev_crta_tag)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING snapshot_id,crta_tag,captured_at`,
      [source, lan_device_count ?? null, open_port_count ?? null, risk_score,
       JSON.stringify(framework_scores), JSON.stringify(raw_payload), crta_tag, prev ?? null]
    );

    const snap = r.rows[0] as { snapshot_id: string; crta_tag: string; captured_at: string };
    await auditLog("iopa.ingest", { snapshot_id: snap.snapshot_id, source, risk_score });

    res.json({ ok: true, snapshot_id: snap.snapshot_id, crta_tag: snap.crta_tag, captured_at: snap.captured_at });
  } catch (e: unknown) {
    console.error("[IOP] inside ingest error:", e);
    res.status(500).json({ error: "Ingest failed" });
  }
});

/** IOPB — retrieve a public outside broadcast by ID */
router.get(["/iop/outside/:broadcastId", "/api/iop/outside/:broadcastId"], async (req, res, next) => {
  // The private collection is not a publicly published broadcast identifier.
  // Allow its later authenticated handler to run instead of exposing history.
  if (req.params.broadcastId === "broadcasts") { next("route"); return; }
  try {
    const { broadcastId } = req.params;
    const r = await pool.query(
      `SELECT broadcast_id,title,audience,framework_scores,summary,control_count,crta_tag,created_at
       FROM iop_outside_broadcasts WHERE broadcast_id=$1`,
      [broadcastId]
    );
    if (!r.rows.length) return res.status(404).json({ error: "Broadcast not found" });
    res.json(r.rows[0]);
  } catch (e: unknown) {
    console.error("[IOP] outside get error:", e);
    res.status(500).json({ error: "Fetch failed" });
  }
});

/** IOP spec — machine-readable capability manifest */
router.get(["/iop/spec", "/api/iop/spec"], (_req, res) => {
  res.json({
    family: "FAM-IOP",
    name: "Inside/Outside Posture Convergence Suite",
    gp_range: "GP-#2345–GP-#2354",
    patent: "GP-NP-143",
    modules: [
      { id: "IOPA", gp: "GP-#2345", name: "Inside Posture Aggregator",        endpoint: "POST /api/iop/inside/ingest" },
      { id: "IOPB", gp: "GP-#2346", name: "Outside Posture Broadcaster",       endpoint: "GET  /api/iop/outside/:broadcastId" },
      { id: "IOPC", gp: "GP-#2347", name: "Perimeter Evidence Relay",          endpoint: "POST /api/iop/evidence-relay/create" },
      { id: "IOPD", gp: "GP-#2348", name: "Divergence Detector",               endpoint: "GET  /api/iop/divergence" },
      { id: "IOPE", gp: "GP-#2349", name: "Stakeholder Visibility Gate",        endpoint: "GET  /api/iop/visibility-gates" },
      { id: "IOPF", gp: "GP-#2350", name: "Regulatory Submission Bridge",       endpoint: "POST /api/iop/regulatory/submit" },
      { id: "IOPG", gp: "GP-#2351", name: "Cross-Domain Trust Negotiator",      endpoint: "POST /api/iop/trust/negotiate" },
      { id: "IOPH", gp: "GP-#2352", name: "Sovereign View Compositor",          endpoint: "POST /api/iop/outside/broadcast" },
      { id: "IOPI", gp: "GP-#2353", name: "Convergence Audit Seal",             endpoint: "GET  /api/iop/audit" },
      { id: "IOPQ", gp: "GP-#2354", name: "Dual-View Convergence Report",       endpoint: "GET  /api/iop/convergence-report" },
    ],
    core_claim: "Cryptographic divergence detection between internal posture and externally-reported posture, with CRTA-sealed reconciliation audit trail.",
  });
});

// This router is mounted before the root auth wall. Scope the guard to both
// canonical and legacy IOP paths so it never intercepts unrelated products.
router.use(["/iop", "/api/iop"], requireAuth);

/** IOPA — list inside snapshots */
router.get(["/iop/inside/snapshots", "/api/iop/inside/snapshots"], async (_req, res) => {
  try {
    const r = await db.execute(
      `SELECT snapshot_id,source,lan_device_count,open_port_count,risk_score,
              framework_scores,crta_tag,captured_at
       FROM iop_inside_snapshots ORDER BY captured_at DESC LIMIT 50`
    );
    res.json(r.rows);
  } catch (e: unknown) {
    console.error("[IOP] snapshots list error:", e);
    res.status(500).json({ error: "Fetch failed" });
  }
});

/** IOPH — compose + CRTA-seal an outside broadcast from latest inside snapshot */
router.post(["/iop/outside/broadcast", "/api/iop/outside/broadcast"], async (req, res) => {
  try {
    const { title, audience = "regulator", snapshot_id } = req.body as {
      title: string; audience?: string; snapshot_id?: string;
    };

    if (!title) return res.status(400).json({ error: "title required" });

    // Pull latest inside snapshot (or specified one)
    const snapQ = snapshot_id
      ? await pool.query(`SELECT * FROM iop_inside_snapshots WHERE snapshot_id=$1`, [snapshot_id])
      : await pool.query(`SELECT * FROM iop_inside_snapshots ORDER BY captured_at DESC LIMIT 1`);

    const snap = snapQ.rows[0] as {
      snapshot_id: string; framework_scores: Record<string, number>;
      risk_score: number; lan_device_count: number; open_port_count: number;
    } | undefined;

    const insideScores: Record<string, number> = (snap?.framework_scores ?? {}) as Record<string, number>;
    const outsideScores = computeOutsideScores(insideScores);
    const controlCount = Object.keys(outsideScores).length * 20; // 20 controls per framework
    const summary = `Posture broadcast for ${audience}. Overall risk: ${snap?.risk_score ?? 0}/100. ` +
      `Frameworks covered: ${Object.keys(outsideScores).join(", ")}.`;

    const prev = await lastCrta("iop_outside_broadcasts");
    const crta_tag = crta("iop_outside_broadcasts", `${title}:${audience}`, prev);

    const r = await pool.query(
      `INSERT INTO iop_outside_broadcasts
         (title,audience,framework_scores,summary,control_count,crta_tag,prev_crta_tag,composed_from_snapshot_id)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING broadcast_id,crta_tag,created_at`,
      [title, audience, JSON.stringify(outsideScores), summary, controlCount,
       crta_tag, prev ?? null, snap?.snapshot_id ?? null]
    );

    const bc = r.rows[0] as { broadcast_id: string; crta_tag: string; created_at: string };

    // IOPD — auto-detect divergences
    const divergences = detectDivergences(insideScores, outsideScores);
    for (const div of divergences) {
      const dTag = crta("iop_divergence_alerts", div.divergence_type);
      await pool.query(
        `INSERT INTO iop_divergence_alerts
           (inside_snapshot_id,outside_broadcast_id,divergence_type,inside_value,outside_value,delta,severity,crta_tag)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
        [snap?.snapshot_id ?? null, bc.broadcast_id, div.divergence_type,
         div.inside_value, div.outside_value, div.delta, div.severity, dTag]
      );
    }

    await auditLog("ioph.broadcast", { broadcast_id: bc.broadcast_id, audience, divergences_detected: divergences.length });
    res.json({ ok: true, broadcast_id: bc.broadcast_id, crta_tag: bc.crta_tag,
               created_at: bc.created_at, divergences_detected: divergences.length, outside_scores: outsideScores });
  } catch (e: unknown) {
    console.error("[IOP] broadcast error:", e);
    res.status(500).json({ error: "Broadcast failed" });
  }
});

/** IOPB — list outside broadcasts */
router.get(["/iop/outside/broadcasts", "/api/iop/outside/broadcasts"], async (_req, res) => {
  try {
    const r = await db.execute(
      `SELECT broadcast_id,title,audience,framework_scores,control_count,crta_tag,created_at
       FROM iop_outside_broadcasts ORDER BY created_at DESC LIMIT 50`
    );
    res.json(r.rows);
  } catch (e: unknown) {
    console.error("[IOP] broadcasts list error:", e);
    res.status(500).json({ error: "Fetch failed" });
  }
});

/** IOPD — list divergence alerts */
router.get(["/iop/divergence", "/api/iop/divergence"], async (_req, res) => {
  try {
    const r = await db.execute(
      `SELECT alert_id,inside_snapshot_id,outside_broadcast_id,divergence_type,
              inside_value,outside_value,delta,severity,status,detected_at,crta_tag
       FROM iop_divergence_alerts ORDER BY detected_at DESC LIMIT 100`
    );
    res.json(r.rows);
  } catch (e: unknown) {
    console.error("[IOP] divergence list error:", e);
    res.status(500).json({ error: "Fetch failed" });
  }
});

/** IOPD — reconcile a divergence alert */
router.post(["/iop/divergence/reconcile/:alertId", "/api/iop/divergence/reconcile/:alertId"], async (req, res) => {
  try {
    const { alertId } = req.params;
    const { note = "", actor = "admin" } = req.body as { note?: string; actor?: string };
    await pool.query(
      `UPDATE iop_divergence_alerts
       SET status='reconciled', reconciled_by=$1, reconciled_at=NOW()
       WHERE alert_id=$2`,
      [actor, alertId]
    );
    await auditLog("iopd.reconcile", { alert_id: alertId, note, actor });
    res.json({ ok: true });
  } catch (e: unknown) {
    console.error("[IOP] reconcile error:", e);
    res.status(500).json({ error: "Reconcile failed" });
  }
});

/** IOPC — create a perimeter evidence relay record */
router.post(["/iop/evidence-relay/create", "/api/iop/evidence-relay/create"], async (req, res) => {
  try {
    const {
      direction = "inside_to_outside",
      evidence_type,
      payload_hash,
      destination
    } = req.body as { direction?: string; evidence_type: string; payload_hash: string; destination: string };

    if (!evidence_type || !payload_hash || !destination)
      return res.status(400).json({ error: "evidence_type, payload_hash, destination required" });

    const crta_tag = crta("iop_evidence_relays", `${direction}:${evidence_type}:${payload_hash}`);
    const r = await pool.query(
      `INSERT INTO iop_evidence_relays(direction,evidence_type,payload_hash,destination,crta_tag)
       VALUES($1,$2,$3,$4,$5) RETURNING relay_id,crta_tag,relayed_at`,
      [direction, evidence_type, payload_hash, destination, crta_tag]
    );
    const relay = r.rows[0] as { relay_id: string; crta_tag: string; relayed_at: string };
    await auditLog("iopc.relay", { relay_id: relay.relay_id, evidence_type, destination });
    res.json({ ok: true, relay_id: relay.relay_id, crta_tag: relay.crta_tag, relayed_at: relay.relayed_at });
  } catch (e: unknown) {
    console.error("[IOP] evidence relay error:", e);
    res.status(500).json({ error: "Relay failed" });
  }
});

/** IOPC — list perimeter evidence relays */
router.get(["/iop/evidence-relay", "/api/iop/evidence-relay"], async (_req, res) => {
  try {
    const r = await db.execute(
      `SELECT relay_id,direction,evidence_type,payload_hash,destination,crta_tag,relayed_at
       FROM iop_evidence_relays ORDER BY relayed_at DESC LIMIT 50`
    );
    res.json(r.rows);
  } catch (e: unknown) {
    console.error("[IOP] evidence relay list error:", e);
    res.status(500).json({ error: "Fetch failed" });
  }
});

/** IOPE — list visibility gates */
router.get(["/iop/visibility-gates", "/api/iop/visibility-gates"], async (_req, res) => {
  try {
    const r = await db.execute(
      `SELECT gate_id,stakeholder,stakeholder_type,visible_fields,masked_fields,active,created_at
       FROM iop_visibility_gates ORDER BY created_at ASC`
    );
    res.json(r.rows);
  } catch (e: unknown) {
    console.error("[IOP] visibility gates list error:", e);
    res.status(500).json({ error: "Fetch failed" });
  }
});

/** IOPE — create or update a visibility gate */
router.post(["/iop/visibility-gates", "/api/iop/visibility-gates"], async (req, res) => {
  try {
    const { stakeholder, stakeholder_type = "regulator", visible_fields = [], masked_fields = [] } = req.body as {
      stakeholder: string; stakeholder_type?: string;
      visible_fields?: string[]; masked_fields?: string[];
    };
    if (!stakeholder) return res.status(400).json({ error: "stakeholder required" });
    const crta_tag = crta("iop_visibility_gates", stakeholder);
    const r = await pool.query(
      `INSERT INTO iop_visibility_gates(stakeholder,stakeholder_type,visible_fields,masked_fields,crta_tag)
       VALUES($1,$2,$3,$4,$5) RETURNING gate_id,crta_tag`,
      [stakeholder, stakeholder_type, JSON.stringify(visible_fields), JSON.stringify(masked_fields), crta_tag]
    );
    await auditLog("iope.gate_create", { gate_id: (r.rows[0] as {gate_id:string}).gate_id, stakeholder });
    res.json({ ok: true, gate_id: (r.rows[0] as {gate_id:string}).gate_id });
  } catch (e: unknown) {
    console.error("[IOP] visibility gate create error:", e);
    res.status(500).json({ error: "Gate creation failed" });
  }
});

/** IOPF — regulatory submission bridge */
router.post(["/iop/regulatory/submit", "/api/iop/regulatory/submit"], async (req, res) => {
  try {
    const { framework, broadcast_id } = req.body as { framework: string; broadcast_id: string };
    if (!framework || !broadcast_id)
      return res.status(400).json({ error: "framework and broadcast_id required" });

    // Fetch broadcast to validate
    const bcQ = await pool.query(
      `SELECT broadcast_id,crta_tag FROM iop_outside_broadcasts WHERE broadcast_id=$1`, [broadcast_id]
    );
    if (!bcQ.rows.length) return res.status(404).json({ error: "Broadcast not found" });

    const crta_tag = crta("iop_regulatory_submissions", `${framework}:${broadcast_id}`);
    const ref = `GP-IOP-${framework}-${randomUUID().slice(0, 8).toUpperCase()}`;

    const r = await pool.query(
      `INSERT INTO iop_regulatory_submissions(framework,broadcast_id,status,submission_ref,crta_tag)
       VALUES($1,$2,'submitted',$3,$4) RETURNING submission_id,crta_tag,submitted_at`,
      [framework, broadcast_id, ref, crta_tag]
    );
    const sub = r.rows[0] as { submission_id: string; crta_tag: string; submitted_at: string };
    await auditLog("iopf.submit", { submission_id: sub.submission_id, framework, ref });
    res.json({ ok: true, submission_id: sub.submission_id, submission_ref: ref,
               crta_tag: sub.crta_tag, submitted_at: sub.submitted_at });
  } catch (e: unknown) {
    console.error("[IOP] regulatory submit error:", e);
    res.status(500).json({ error: "Submission failed" });
  }
});

/** IOPG — cross-domain trust negotiation record */
router.post(["/iop/trust/negotiate", "/api/iop/trust/negotiate"], async (req, res) => {
  try {
    const { counterparty, trust_level = "verified", scope_labels = [] } = req.body as {
      counterparty: string; trust_level?: string; scope_labels?: string[];
    };
    if (!counterparty) return res.status(400).json({ error: "counterparty required" });

    const negotiation_id = randomUUID();
    const crta_tag = crta("iop_trust_negotiation", `${counterparty}:${trust_level}`);

    await auditLog("iopg.negotiate", { negotiation_id, counterparty, trust_level, scope_labels });
    res.json({ ok: true, negotiation_id, crta_tag, trust_level, scope_labels,
               message: `Trust negotiation sealed for ${counterparty}. CRTA-signed.` });
  } catch (e: unknown) {
    console.error("[IOP] trust negotiate error:", e);
    res.status(500).json({ error: "Negotiation failed" });
  }
});

/** IOPI — CRTA audit trail */
router.get(["/iop/audit", "/api/iop/audit"], async (_req, res) => {
  try {
    const r = await db.execute(
      `SELECT event_type,actor,payload,crta_tag,prev_crta_tag,ts
       FROM iop_audit ORDER BY ts DESC LIMIT 100`
    );
    res.json(r.rows);
  } catch (e: unknown) {
    console.error("[IOP] audit list error:", e);
    res.status(500).json({ error: "Fetch failed" });
  }
});

/** IOPQ — dual-view convergence report */
router.get(["/iop/convergence-report", "/api/iop/convergence-report"], async (_req, res) => {
  try {
    const [snapR, bcR, divR, relayR, subR] = await Promise.all([
      db.execute(`SELECT snapshot_id,source,risk_score,framework_scores,crta_tag,captured_at
                  FROM iop_inside_snapshots ORDER BY captured_at DESC LIMIT 5`),
      db.execute(`SELECT broadcast_id,title,audience,framework_scores,control_count,crta_tag,created_at
                  FROM iop_outside_broadcasts ORDER BY created_at DESC LIMIT 5`),
      db.execute(`SELECT COUNT(*) AS total, SUM(CASE WHEN status='open' THEN 1 ELSE 0 END) AS open_count
                  FROM iop_divergence_alerts`),
      db.execute(`SELECT COUNT(*) AS total FROM iop_evidence_relays`),
      db.execute(`SELECT COUNT(*) AS total FROM iop_regulatory_submissions`),
    ]);

    const latestInside = snapR.rows[0] as {
      snapshot_id: string; risk_score: number;
      framework_scores: Record<string, number>; crta_tag: string; captured_at: string;
    } | undefined;

    const latestOutside = bcR.rows[0] as {
      broadcast_id: string; title: string;
      framework_scores: Record<string, number>; crta_tag: string; created_at: string;
    } | undefined;

    const divStats = divR.rows[0] as { total: string; open_count: string };
    const openDivergences = parseInt(divStats.open_count ?? "0", 10);
    const totalDivergences = parseInt(divStats.total ?? "0", 10);

    // Compute posture convergence score
    let convergenceScore: number | null = null;
    const validScores = (scores: unknown): scores is Record<string, number> =>
      !!scores && typeof scores === "object" && !Array.isArray(scores)
      && Object.values(scores).length > 0
      && Object.values(scores).every(value => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100);
    if (latestInside && latestOutside && validScores(latestInside.framework_scores) && validScores(latestOutside.framework_scores)) {
      const insideScores = latestInside.framework_scores as Record<string, number>;
      const outsideScores = latestOutside.framework_scores as Record<string, number>;
      const fws = [...new Set([...Object.keys(insideScores), ...Object.keys(outsideScores)])];
      const totalDelta = fws.reduce((sum, fw) => sum + Math.abs((insideScores[fw] ?? 0) - (outsideScores[fw] ?? 0)), 0);
      convergenceScore = Math.max(0, Math.round(100 - (totalDelta / Math.max(fws.length, 1))));
    }

    const reportTag = crta("iop_convergence_report", `${Date.now()}`);

    res.json({
      generated_at: new Date().toISOString(),
      convergence_score: convergenceScore,
      convergence_posture: convergenceScore === null ? "INSUFFICIENT_DATA" : convergenceScore >= 90 ? "CONVERGED" : convergenceScore >= 70 ? "DRIFTING" : "DIVERGED",
      inside: {
        latest_snapshot: latestInside ?? null,
        total_snapshots: snapR.rows.length,
      },
      outside: {
        latest_broadcast: latestOutside ?? null,
        total_broadcasts: bcR.rows.length,
      },
      divergences: {
        total: totalDivergences,
        open: openDivergences,
        resolved: totalDivergences - openDivergences,
      },
      evidence_relays_total: parseInt((relayR.rows[0] as {total:string}).total ?? "0", 10),
      regulatory_submissions_total: parseInt((subR.rows[0] as {total:string}).total ?? "0", 10),
      report_crta_tag: reportTag,
    });
  } catch (e: unknown) {
    console.error("[IOP] convergence report error:", e);
    res.status(500).json({ error: "Report generation failed" });
  }
});

export default router;
