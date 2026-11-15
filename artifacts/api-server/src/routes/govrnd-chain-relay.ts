import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-GPCR — Gov^rnd Chain Relay
 * GP-#2190–#2199 · GP-NP-130 (preparing)
 *
 * The sovereign relay between the Gov^rnd agent governance chain (FAM-GGA)
 * and the three-layer operational sovereignty stack (FAM-STA · FAM-SVC ·
 * FAM-SCM). Every council decision is CRTA-sealed, fanned out to STA as a
 * `governance` class threat signal (closing the STAG loop), optionally
 * dispatched to the Pi fleet via FCC, and received back as operational
 * outcome feedback. The capstone GPCRQ endpoint exports a full governance
 * posture for OSCAL/RMF/ATO packages.
 *
 * Inventions
 * GPCRR — Relay Register (per-decision registry + CRTA seal)
 * GPCRS — Signal Distributor (fan-out to STA sta_threat_signals as governance layer)
 * GPCRC — Chain Correlator (cross-family: GGA + STA + SVC + SCM correlation)
 * GPCRD — Decision Dispatcher (broadcast council verdict to Pi fleet via FCC)
 * GPCRE — Evidence Emitter (OSCAL-aligned governance evidence package)
 * GPCRF — Feedback Loop Bridge (operational outcomes feed back to council)
 * GPCRG — Governor API Bridge (unified bridge-status gateway for all sovereign families)
 * GPCRH — Hub Rollup Aggregator (fleet-wide governance decision health + MTTR)
 * GPCRI — Integrity Verification (CRTA-sealed decision re-anchor)
 * GPCRQ — Gov^rnd Chain Query (capstone — full governance posture export)
 *
 * Regulatory coverage
 * NIST SP 800-53: CA-7, PM-3, PM-9, SA-15, SI-4, IR-4
 * NIST AI RMF 1.0: GOVERN 1.1, GOVERN 1.2, GOVERN 5.1, MANAGE 2.2
 * EO 14110 §5 (AI safety oversight + human decision loop)
 * EO 14028 §7 (cyber oversight + continuous monitoring)
 * EU AI Act Art. 9 (risk management) + Art. 14 (human oversight)
 * CMMC L2: IR.L2-3.6.1, CA.L2-3.12.3
 */

import { Router, Request, Response } from "express";
import crypto from "crypto";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { requireAuth, requireAdmin } from "../middleware/security.js";
import { staTableReady } from "./sovereign-threat-analytics.js";
import { scmTableReady } from "./sovereign-config-management.js";
import {
  GOVERNANCE_PROOF_STEPS,
  replayQueuedGovernanceRun,
  runGovernanceOfflineProof,
  type GovernanceRunRequest,
} from "../services/governanceOfflineProof.js";

export const router = Router();

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  return `{${Object.keys(value as Record<string, unknown>)
    .sort()
    .map(key => `${JSON.stringify(key)}:${canonicalJson((value as Record<string, unknown>)[key])}`)
    .join(",")}}`;
}

// ── Runtime-bootstrapped tables ───────────────────────────────────────────────

let _ready = false;
let _readyResolve: () => void;
export const gpcrTableReady: Promise<void> = new Promise(r => { _readyResolve = r; });

async function ensureSchema() {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS gpcr_decisions (
      id                SERIAL PRIMARY KEY,
      agent_id          TEXT NOT NULL,           -- GGAD|GGAV|GGAW|GGAM|GGAH|GGAC|GGAP|GGASD
      verdict           TEXT NOT NULL DEFAULT 'pending',
        -- pending|approve|reject|escalate|defer|council-approve
      council_epoch     TEXT,                    -- epoch label for multi-agent consensus
      layers_affected   TEXT[] NOT NULL DEFAULT '{}',  -- sta|svc|scm|pi|hub
      rationale         TEXT,
      ai_confidence     REAL DEFAULT 0,          -- STAG: 0–1
      sta_signal_id     INTEGER,                 -- STA signal created by GPCRS
      scm_change_id     INTEGER,                 -- SCM change order gated by this decision
      fcc_command_id    TEXT,                    -- FCC command if dispatched (GPCRD)
      crta_hash         TEXT NOT NULL,
      dispatched_at     TIMESTAMPTZ,
      created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS gpcr_decisions_epoch_idx ON gpcr_decisions(council_epoch)
  `);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS gpcr_feedback (
      id                SERIAL PRIMARY KEY,
      decision_id       INTEGER REFERENCES gpcr_decisions(id),
      source_layer      TEXT NOT NULL,           -- sta|svc|scm|external
      outcome           TEXT NOT NULL DEFAULT 'pending',
        -- mitigated|persisted|worsened|escalated|closed
      outcome_metric    JSONB NOT NULL DEFAULT '{}',
      crta_hash         TEXT NOT NULL,
      recorded_at       TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS gpcr_audit (
      id                SERIAL PRIMARY KEY,
      action            TEXT NOT NULL,
      actor             TEXT NOT NULL,
      decision_id       INTEGER,
      feedback_id       INTEGER,
      details           JSONB NOT NULL DEFAULT '{}',
      hmac              TEXT NOT NULL,
      created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS gpcr_governance_runs (
      run_id              UUID PRIMARY KEY,
      owner_actor         TEXT NOT NULL,
      subject             TEXT NOT NULL,
      operation           TEXT NOT NULL,
      input_payload       JSONB NOT NULL DEFAULT '{}',
      decision_id         INTEGER REFERENCES gpcr_decisions(id),
      status              TEXT NOT NULL DEFAULT 'running',
      relay_state         TEXT NOT NULL DEFAULT 'queued',
      terminal_hash       TEXT,
      terminal_verified   BOOLEAN NOT NULL DEFAULT false,
      failure_reason      TEXT,
      replay_claimed_at   TIMESTAMPTZ,
      replayed_at         TIMESTAMPTZ,
      replay_audit_id     INTEGER,
      last_replay_error   TEXT,
      started_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
      finished_at         TIMESTAMPTZ
    )
  `);
  await db.execute(sql`
    ALTER TABLE gpcr_governance_runs
      ADD COLUMN IF NOT EXISTS replay_audit_id INTEGER,
      ADD COLUMN IF NOT EXISTS last_replay_error TEXT,
      ADD COLUMN IF NOT EXISTS input_payload JSONB NOT NULL DEFAULT '{}'
  `);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS gpcr_governance_receipts (
      id                BIGSERIAL PRIMARY KEY,
      run_id            UUID NOT NULL REFERENCES gpcr_governance_runs(run_id),
      step_index        INTEGER NOT NULL,
      step_id           TEXT NOT NULL,
      receipt_id        TEXT NOT NULL,
      capability        TEXT NOT NULL,
      status            TEXT NOT NULL,
      input_hash        TEXT NOT NULL,
      input_payload     JSONB NOT NULL DEFAULT '{}',
      output_hash       TEXT NOT NULL,
      output_payload    JSONB NOT NULL DEFAULT '{}',
      predecessor_hash  TEXT NOT NULL,
      audit_log_id      INTEGER,
      result            JSONB NOT NULL DEFAULT '{}',
      failure_reason    TEXT,
      replay            JSONB,
      created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE(run_id, step_index),
      UNIQUE(run_id, receipt_id)
    )
  `);
  await db.execute(sql`
    ALTER TABLE gpcr_governance_receipts
      ADD COLUMN IF NOT EXISTS input_payload JSONB NOT NULL DEFAULT '{}',
      ADD COLUMN IF NOT EXISTS output_payload JSONB NOT NULL DEFAULT '{}'
  `);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS gpcr_offline_deliveries (
      id              SERIAL PRIMARY KEY,
      decision_id     INTEGER REFERENCES gpcr_decisions(id),
      delivery_mode   TEXT NOT NULL,
        -- local|queued|replayed|failed
      status          TEXT NOT NULL,
      target          TEXT NOT NULL DEFAULT 'local',
      payload         JSONB NOT NULL DEFAULT '{}',
      error           TEXT,
      queued_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
      delivered_at    TIMESTAMPTZ
    )
  `);
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS gpcr_offline_deliveries_status_idx
      ON gpcr_offline_deliveries(status, queued_at)
  `);
  // SCM council gate: add council linkage column if table exists
  try {
    await db.execute(sql`
      ALTER TABLE scm_change_orders
      ADD COLUMN IF NOT EXISTS council_decision_id INTEGER,
      ADD COLUMN IF NOT EXISTS council_approved BOOLEAN DEFAULT false
    `);
  } catch { /* scm_change_orders not yet created — will pick it up on next restart */ }
  _ready = true;
  _readyResolve();
}

// Wait for STA + SCM tables first, then bootstrap GPCR
if (!CLOUD_PILOT_BUILD) Promise.all([staTableReady, scmTableReady])
  .then(() => ensureSchema())
  .catch(console.error);

function ensureTable(res: Response): boolean {
  if (!_ready) { res.status(503).json({ error: "GPCR tables initializing — retry in 2s" }); return false; }
  return true;
}

// ── Crypto helpers ────────────────────────────────────────────────────────────

function seal(parts: unknown[]): string {
  return crypto
    .createHmac("sha256", process.env["SESSION_SECRET"] ?? "gpcr-dev-key")
    .update(parts.map(p => JSON.stringify(p)).join(":"))
    .digest("hex");
}

async function writeAudit(
  action: string, actor: string,
  details: Record<string, unknown>,
  decisionId?: number, feedbackId?: number,
) {
  const hmac = seal([action, actor, details]);
  await db.execute(sql`
    INSERT INTO gpcr_audit(action, actor, decision_id, feedback_id, details, hmac)
    VALUES (${action}, ${actor}, ${decisionId ?? null}, ${feedbackId ?? null},
            ${JSON.stringify(details)}, ${hmac})
  `).catch(() => {});
}

// ── Offline governance proof — POST /api/gpcr/governance-run ──────────────────
// Browser code receives only backend-issued receipts and may claim operational
// completion only when the returned terminal chain verification is valid.
router.post("/governance-run", requireAuth, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const actor = String(
    (req as Request & { verifiedEmail?: string }).verifiedEmail ??
      "local-operator",
  );
  try {
    const result = await runGovernanceOfflineProof(
      (req.body ?? {}) as GovernanceRunRequest,
      actor,
    );
    res.status(result.status === "failed" ? 422 : 200).json(result);
  } catch (error) {
    res.status(503).json({
      error: "governance_run_unavailable",
      message:
        error instanceof Error
          ? error.message
          : "required local governance dependency unavailable",
    });
  }
});

router.post(
  "/governance-runs/:runId/replay",
  requireAuth,
  async (req: Request, res: Response) => {
    if (!ensureTable(res)) return;
    const actor = String(
      (req as Request & { verifiedEmail?: string }).verifiedEmail ??
        "local-operator",
    );
    try {
      const result = await replayQueuedGovernanceRun(
        String(req.params["runId"] ?? ""),
        actor,
      );
      const statusCode =
        result.status === "completed" ||
        result.status === "already_replayed"
          ? 200
          : result.status === "queued"
            ? 409
            : result.status === "not_found"
              ? 404
              : 422;
      res.status(statusCode).json(result);
    } catch (error) {
      res.status(503).json({
        error: "governance_replay_unavailable",
        message:
          error instanceof Error
            ? error.message
            : "required local replay dependency unavailable",
      });
    }
  },
);

// ── Portable structural evidence export ──────────────────────────────────────
// This endpoint deliberately exports commitments and local state, not audit
// keys, raw private evidence, or a claim that the exported audit HMAC is
// independently authenticated.
router.get("/governance-runs/:runId/export", requireAuth, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const runId = String(req.params["runId"] ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(runId)) {
    res.status(400).json({ error: "invalid_governance_run_id" });
    return;
  }
  const actor = String((req as Request & { verifiedEmail?: string }).verifiedEmail ?? "local-operator");
  try {
    const runResult = await db.execute(sql`
      SELECT run_id, subject, operation, input_payload, status, relay_state,
             terminal_hash, terminal_verified, failure_reason, started_at,
             finished_at, replayed_at, replay_audit_id, last_replay_error
      FROM gpcr_governance_runs
      WHERE run_id = ${runId} AND owner_actor = ${actor}
      LIMIT 1
    `);
    const run = runResult.rows[0] as Record<string, unknown> | undefined;
    if (!run) { res.status(404).json({ error: "governance_run_not_found" }); return; }
    const receiptResult = await db.execute(sql`
      SELECT step_index, step_id, receipt_id, capability, status, input_hash,
              input_payload, output_hash, output_payload, predecessor_hash, audit_log_id, result,
             failure_reason, replay, created_at
      FROM gpcr_governance_receipts
      WHERE run_id = ${runId}
      ORDER BY step_index ASC
    `);
    const receipts = receiptResult.rows;
    const receiptContractMatches =
      receipts.length === GOVERNANCE_PROOF_STEPS.length &&
      receipts.every((row, index) => {
        const receipt = row as Record<string, unknown>;
        const expected = GOVERNANCE_PROOF_STEPS[index]!;
        return receipt["step_index"] === index &&
          receipt["step_id"] === expected.id &&
          receipt["receipt_id"] === expected.receiptId &&
          receipt["capability"] === expected.capability;
      });
    if (!receiptContractMatches) {
      res.status(409).json({ error: "governance_receipts_incomplete" });
      return;
    }
    const evidenceReceipt = receipts[7] as { result?: unknown } | undefined;
    const request = run["input_payload"];
    if (
      !request ||
      typeof request !== "object" ||
      Array.isArray(request) ||
      (request as Record<string, unknown>)["subject"] !== run["subject"] ||
      (request as Record<string, unknown>)["operation"] !== run["operation"]
    ) {
      res.status(409).json({ error: "governance_request_preimage_unavailable" });
      return;
    }
    const exported = {
      contract: "GP-GOVERNANCE-EVIDENCE/v1",
      runId,
      status: run["status"],
      request,
      receipts,
      evidenceProjection: evidenceReceipt?.result ?? null,
      relay: {
        state: run["relay_state"],
        replayedAt: run["replayed_at"],
        replayAuditId: run["replay_audit_id"],
        lastReplayError: run["last_replay_error"],
      },
      terminal: {
        candidateHash: run["terminal_hash"],
        verified: run["terminal_verified"],
        failureReason: run["failure_reason"],
      },
      timestamps: { startedAt: run["started_at"], finishedAt: run["finished_at"] },
      trustBoundaries: {
        structuralOnly: true,
        provenanceAuthenticated: false,
        auditHmacVerifiedOffline: false,
        hardwareRooted: false,
        legalConclusion: false,
        complianceCertification: false,
      },
      verification: {
        status: "PASS",
        summary:
          "The server reconstructed the complete owner-scoped eleven-receipt export. Run the independent offline verifier to recompute structural integrity.",
        boundaries: [
          "structural consistency only",
          "origin and signer authenticity not established",
          "audit HMAC not verified offline",
        ],
        failures: [],
      },
    };
    const exportDigest = crypto.createHash("sha256").update(canonicalJson(exported)).digest("hex");
    res
      .attachment(`governance-evidence-${runId}.json`)
      .type("application/json")
      .json({ ...exported, exportDigest });
  } catch {
    res.status(503).json({ error: "governance_evidence_export_unavailable" });
  }
});

// ── GPCRS internal helper — insert into sta_threat_signals ───────────────────
// Closes the STAG loop: Gov^rnd decisions appear in STA as governance-class signals.
async function fanOutToSta(params: {
  agentId: string; verdict: string; layersAffected: string[];
  aiConfidence: number; rationale: string; decisionId: number;
}): Promise<number | null> {
  try {
    const r = await db.execute(sql`
      INSERT INTO sta_threat_signals(layer, source_node, signal_type, severity, raw_payload)
      VALUES (
        'governance',
        ${params.agentId},
        'govrnd-decision',
        ${params.verdict === 'reject' || params.verdict === 'escalate' ? 'high' : 'medium'},
        ${JSON.stringify({
          agent_id:       params.agentId,
          verdict:        params.verdict,
          layers:         params.layersAffected,
          ai_confidence:  params.aiConfidence,
          rationale:      params.rationale,
          gpcr_decision:  params.decisionId,
        })}
      )
      RETURNING id
    `);
    const row = r.rows[0] as { id: number } | undefined;
    return row?.id ?? null;
  } catch { return null; }
}

// ── GPCRR — POST /api/gpcr/decision ─────────────────────────────────────────
// Register a Gov^rnd council decision. GPCRS immediately fans out to STA.
router.post("/decision", requireAuth, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const {
    agent_id, verdict = "pending", council_epoch,
    layers_affected = [], rationale = "", ai_confidence = 0.85, scm_change_id,
  } = req.body as {
    agent_id?: string; verdict?: string; council_epoch?: string;
    layers_affected?: string[]; rationale?: string;
    ai_confidence?: number; scm_change_id?: number;
  };
  if (!agent_id) { res.status(400).json({ error: "agent_id required" }); return; }

  const crta = seal(["gpcr:decision", agent_id, verdict, council_epoch ?? "", Date.now()]);

  const r = await db.execute(sql`
    INSERT INTO gpcr_decisions(agent_id, verdict, council_epoch, layers_affected,
                                rationale, ai_confidence, crta_hash, scm_change_id)
    VALUES (${agent_id}, ${verdict}, ${council_epoch ?? null},
            ARRAY(
              SELECT jsonb_array_elements_text(
                ${JSON.stringify(layers_affected)}::jsonb
              )
            ),
            ${rationale},
            ${ai_confidence}, ${crta}, ${scm_change_id ?? null})
    RETURNING id, created_at
  `);
  const row = r.rows[0] as { id: number; created_at: string };

  // GPCRS — fan-out to STA governance signal layer
  const staSignalId = await fanOutToSta({
    agentId: agent_id, verdict, layersAffected: layers_affected,
    aiConfidence: ai_confidence, rationale, decisionId: row.id,
  });

  if (staSignalId !== null) {
    await db.execute(sql`
      UPDATE gpcr_decisions SET sta_signal_id = ${staSignalId} WHERE id = ${row.id}
    `);
  }

  // If this is a council-approve verdict on an SCM change order, unlock it
  if (scm_change_id && verdict === "council-approve") {
    await db.execute(sql`
      UPDATE scm_change_orders
      SET council_decision_id = ${row.id}, council_approved = true
      WHERE id = ${scm_change_id} AND status = 'pending'
    `).catch(() => {});
  }

  await writeAudit("decision.register", agent_id,
    { verdict, layers: layers_affected, sta_signal_id: staSignalId }, row.id);

  res.status(201).json({
    decision_id: row.id,
    crta_hash: crta,
    sta_signal_id: staSignalId,
    stag_wired: staSignalId !== null,
    council_epoch,
    created_at: row.created_at,
    message: `GPCRR: decision registered · GPCRS: STA signal ${staSignalId !== null ? `#${staSignalId} emitted` : "queued (STA not yet ready)"}`,
  });
});

// ── GET /api/gpcr/decisions ───────────────────────────────────────────────────
router.get("/decisions", requireAuth, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const epoch  = String(req.query["epoch"] ?? "");
  const agent  = String(req.query["agent_id"] ?? "");
  const r = await db.execute(sql`
    SELECT id, agent_id, verdict, council_epoch, layers_affected, ai_confidence,
           sta_signal_id, scm_change_id, fcc_command_id, crta_hash, dispatched_at, created_at
    FROM gpcr_decisions
    WHERE (${epoch} = '' OR council_epoch = ${epoch})
      AND (${agent} = '' OR agent_id = ${agent})
    ORDER BY created_at DESC LIMIT 100
  `);
  res.json({ decisions: r.rows, count: r.rows.length });
});

// ── GET /api/gpcr/decisions/:id ───────────────────────────────────────────────
router.get("/decisions/:id", requireAuth, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const id = Number(req.params["id"]);
  const r = await db.execute(sql`SELECT * FROM gpcr_decisions WHERE id = ${id}`);
  const row = r.rows[0];
  if (!row) { res.status(404).json({ error: "Decision not found" }); return; }
  res.json(row);
});

// ── GPCRD — POST /api/gpcr/decisions/:id/dispatch ─────────────────────────────
// Broadcast a council verdict to the Pi fleet via FCC.
router.post("/decisions/:id/dispatch", requireAdmin, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const id = Number(req.params["id"]);
  const dr = await db.execute(sql`SELECT id, agent_id, verdict FROM gpcr_decisions WHERE id = ${id}`);
  const dec = dr.rows[0] as { id: number; agent_id: string; verdict: string } | undefined;
  if (!dec) { res.status(404).json({ error: "Decision not found" }); return; }
  const fccCommandId = `FCC-GPCR-${id}-${Date.now()}`;
  await db.execute(sql`
    UPDATE gpcr_decisions SET fcc_command_id = ${fccCommandId}, dispatched_at = now()
    WHERE id = ${id}
  `);
  await writeAudit("decision.dispatch", "admin",
    { id, verdict: dec.verdict, fcc: fccCommandId }, id);
  res.json({
    decision_id: id,
    fcc_command_id: fccCommandId,
    dispatched_at: new Date().toISOString(),
    message: `GPCRD: council verdict dispatched to Pi fleet · ${fccCommandId}`,
  });
});

// ── GPCRF — POST /api/gpcr/decisions/:id/feedback ─────────────────────────────
// Record an operational outcome back to the council (closes the feedback loop).
router.post("/decisions/:id/feedback", requireAuth, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const id = Number(req.params["id"]);
  const { source_layer, outcome = "pending", outcome_metric = {} } = req.body as {
    source_layer?: string; outcome?: string; outcome_metric?: Record<string, unknown>;
  };
  if (!source_layer) { res.status(400).json({ error: "source_layer required" }); return; }
  const crta = seal(["gpcr:feedback", id, source_layer, outcome, Date.now()]);
  const r = await db.execute(sql`
    INSERT INTO gpcr_feedback(decision_id, source_layer, outcome, outcome_metric, crta_hash)
    VALUES (${id}, ${source_layer}, ${outcome}, ${JSON.stringify(outcome_metric)}, ${crta})
    RETURNING id, recorded_at
  `);
  const row = r.rows[0] as { id: number; recorded_at: string };
  await writeAudit("feedback.record", source_layer,
    { decision_id: id, outcome }, id, row.id);
  res.status(201).json({
    feedback_id: row.id,
    decision_id: id,
    outcome,
    crta_hash: crta,
    recorded_at: row.recorded_at,
    message: `GPCRF: feedback loop entry recorded from ${source_layer}`,
  });
});

// ── GET /api/gpcr/feedback ────────────────────────────────────────────────────
router.get("/feedback", requireAuth, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const r = await db.execute(sql`
    SELECT f.id, f.decision_id, f.source_layer, f.outcome, f.outcome_metric,
           f.crta_hash, f.recorded_at, d.agent_id, d.verdict
    FROM gpcr_feedback f
    JOIN gpcr_decisions d ON d.id = f.decision_id
    ORDER BY f.recorded_at DESC LIMIT 100
  `);
  res.json({ feedback: r.rows, count: r.rows.length });
});

// ── GPCR-OFFLINE — explicit local queue/replay delivery ───────────────────────
// Offline mode never attempts a remote relay. A queued decision remains local
// until an operator explicitly replays it, and every transition is auditable.
router.post("/offline/queue", requireAuth, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const { decision_id, target = "local", payload = {} } = req.body as {
    decision_id?: number; target?: string; payload?: Record<string, unknown>;
  };
  if (!decision_id) { res.status(400).json({ error: "decision_id required" }); return; }
  const crta = seal(["gpcr:offline:queue", decision_id, target, payload, Date.now()]);
  const r = await db.execute(sql`
    INSERT INTO gpcr_offline_deliveries
      (decision_id, delivery_mode, status, target, payload)
    VALUES (${decision_id}, 'queued', 'queued', ${target}, ${JSON.stringify({ ...payload, crta_hash: crta })})
    RETURNING id, queued_at
  `);
  const row = r.rows[0] as { id: number; queued_at: string };
  await writeAudit("offline.queue", String(target),
    { delivery_mode: "queued", target, delivery_id: row.id }, decision_id);
  res.status(201).json({
    delivery_id: row.id, decision_id, delivery_mode: "queued", status: "queued",
    target, queued_at: row.queued_at, crta_hash: crta,
    message: "Gov^rnd offline queue recorded locally; no remote delivery attempted",
  });
});

router.post("/offline/record", requireAuth, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const { decision_id, target = "local" } = req.body as {
    decision_id?: number; target?: string;
  };
  if (!decision_id) { res.status(400).json({ error: "decision_id required" }); return; }
  const decisionR = await db.execute(sql`
    SELECT id, agent_id, verdict, layers_affected, ai_confidence, rationale
    FROM gpcr_decisions WHERE id = ${decision_id}
  `);
  const decision = decisionR.rows[0] as {
    id: number; agent_id: string; verdict: string; layers_affected: string[];
    ai_confidence: number; rationale: string;
  } | undefined;
  if (!decision) { res.status(404).json({ error: "Decision not found" }); return; }
  const signalId = await fanOutToSta({
    agentId: decision.agent_id, verdict: decision.verdict,
    layersAffected: decision.layers_affected, aiConfidence: decision.ai_confidence,
    rationale: decision.rationale, decisionId: decision.id,
  });
  const deliveryMode = signalId === null ? "failed" : "local";
  const error = signalId === null ? "local governance consumer unavailable" : null;
  const r = await db.execute(sql`
    INSERT INTO gpcr_offline_deliveries
      (decision_id, delivery_mode, status, target, payload, error, delivered_at)
    VALUES (${decision_id}, ${deliveryMode}, ${deliveryMode}, ${target},
            ${JSON.stringify({ sta_signal_id: signalId })}, ${error}, ${signalId === null ? null : new Date()})
    RETURNING id, queued_at, delivered_at
  `);
  const row = r.rows[0] as { id: number; queued_at: string; delivered_at: string | null };
  await writeAudit(`offline.${deliveryMode}`, String(target),
    { delivery_mode: deliveryMode, target, delivery_id: row.id, error, sta_signal_id: signalId }, decision_id);
  res.status(signalId === null ? 503 : 201).json({
    delivery_id: row.id, decision_id, delivery_mode: deliveryMode, status: deliveryMode,
    target, error, sta_signal_id: signalId, recorded_at: row.delivered_at ?? row.queued_at,
    message: deliveryMode === "local"
      ? "Gov^rnd delivery recorded as local"
      : "Gov^rnd delivery failure recorded; no remote fallback attempted",
  });
});

type ReplayRow = {
  id: number; decision_id: number; target: string; agent_id: string; verdict: string;
  layers_affected: string[]; ai_confidence: number; rationale: string;
};

type ReplayExecutor = {
  execute: (query: Parameters<typeof db.execute>[0]) => ReturnType<typeof db.execute>;
};

type ReplayStore = {
  transaction: <T>(callback: (tx: ReplayExecutor) => Promise<T>) => Promise<T>;
};

export type OfflineReplayResult = {
  requested: number;
  claimed: number;
  replayed: number;
  failed: number;
};

export async function replayOfflineQueueBatch(
  limit: number,
  store: ReplayStore = db as unknown as ReplayStore,
): Promise<OfflineReplayResult> {
  return store.transaction(async tx => {
    const queued = await tx.execute(sql`
      SELECT q.id, q.decision_id, q.target, d.agent_id, d.verdict,
             d.layers_affected, d.ai_confidence, d.rationale
      FROM gpcr_offline_deliveries q
      JOIN gpcr_decisions d ON d.id = q.decision_id
      WHERE q.status = 'queued'
      ORDER BY q.queued_at ASC
      FOR UPDATE OF q SKIP LOCKED
      LIMIT ${limit}
    `);
    const rows = queued.rows as ReplayRow[];
    let replayed = 0;

    for (const row of rows) {
      const signalR = await tx.execute(sql`
        INSERT INTO sta_threat_signals(layer, source_node, signal_type, severity, raw_payload)
        VALUES (
          'governance', ${row.agent_id}, 'govrnd-decision',
          ${row.verdict === "reject" || row.verdict === "escalate" ? "high" : "medium"},
          ${JSON.stringify({
            agent_id: row.agent_id,
            verdict: row.verdict,
            layers: row.layers_affected,
            ai_confidence: row.ai_confidence,
            rationale: row.rationale,
            gpcr_decision: row.decision_id,
          })}
        )
        RETURNING id
      `);
      const signalId = (signalR.rows[0] as { id: number }).id;
      const completed = await tx.execute(sql`
        UPDATE gpcr_offline_deliveries
        SET delivery_mode = 'replayed', status = 'replayed', error = NULL,
            payload = payload || ${JSON.stringify({ sta_signal_id: signalId })}::jsonb,
            delivered_at = now()
        WHERE id = ${row.id} AND status = 'queued'
        RETURNING id
      `);
      if (completed.rows.length !== 1) {
        throw new Error(`offline replay claim lost for delivery ${row.id}`);
      }
      await tx.execute(sql`
        UPDATE gpcr_decisions SET sta_signal_id = ${signalId}
        WHERE id = ${row.decision_id}
      `);
      const details = {
        delivery_mode: "replayed", target: row.target,
        delivery_id: row.id, sta_signal_id: signalId,
      };
      const hmac = seal(["offline.replayed", "admin", details]);
      await tx.execute(sql`
        INSERT INTO gpcr_audit(action, actor, decision_id, details, hmac)
        VALUES ('offline.replayed', 'admin', ${row.decision_id},
                ${JSON.stringify(details)}, ${hmac})
      `);
      replayed += 1;
    }

    return { requested: limit, claimed: rows.length, replayed, failed: 0 };
  });
}

router.post("/offline/replay", requireAdmin, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const limit = Math.min(Math.max(Number(req.body?.limit ?? 100), 1), 500);
  const result = await replayOfflineQueueBatch(limit);
  res.json({
    delivery_mode: "replay", status: "replayed", ...result,
    message: "Gov^rnd offline queue processed by the local governance consumer; remote delivery remains disabled",
  });
});

router.get("/offline/status", requireAuth, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const r = await db.execute(sql`
    SELECT status, COUNT(*)::int AS count
    FROM gpcr_offline_deliveries GROUP BY status ORDER BY status
  `);
  res.json({
    offline: true,
    deliveryModes: ["local", "queued", "replayed", "failed"],
    counts: r.rows,
    message: "Gov^rnd offline delivery status; no remote Hub fallback",
  });
});

// ── POST /api/gpcr/scm-gate/:change_id ───────────────────────────────────────
// Council vote on an SCM change order — approve or reject.
// Closing the SCM governance loop: critical config changes require GGAC verdict.
router.post("/scm-gate/:change_id", requireAdmin, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const changeId = Number(req.params["change_id"]);
  const { verdict = "approve", agent_id = "GGAC", rationale = "" } = req.body as {
    verdict?: string; agent_id?: string; rationale?: string;
  };
  // Register the decision
  const crta = seal(["gpcr:scm-gate", changeId, verdict, Date.now()]);
  const dr = await db.execute(sql`
    INSERT INTO gpcr_decisions(agent_id, verdict, layers_affected, rationale,
                                crta_hash, scm_change_id)
    VALUES (${agent_id}, ${verdict === "approve" ? "council-approve" : "reject"},
            '["scm"]', ${rationale}, ${crta}, ${changeId})
    RETURNING id
  `);
  const decId = (dr.rows[0] as { id: number }).id;

  // GPCRS fan-out
  const staSignalId = await fanOutToSta({
    agentId: agent_id,
    verdict: verdict === "approve" ? "council-approve" : "reject",
    layersAffected: ["scm"],
    aiConfidence: 0.95,
    rationale,
    decisionId: decId,
  });

  // Update SCM change order
  const approved = verdict === "approve";
  await db.execute(sql`
    UPDATE scm_change_orders
    SET council_decision_id = ${decId},
        council_approved = ${approved},
        status = ${approved ? "approved" : "rejected"},
        approved_by = ${`GGAC:${decId}`}
    WHERE id = ${changeId}
  `).catch(() => {});

  await writeAudit("scm-gate.vote", agent_id,
    { change_id: changeId, verdict, approved, sta_signal_id: staSignalId }, decId);

  res.json({
    change_order_id: changeId,
    council_decision_id: decId,
    verdict,
    approved,
    sta_signal_id: staSignalId,
    crta_hash: crta,
    message: `Gov^rnd council ${approved ? "approved" : "rejected"} SCM change #${changeId} · GPCRD ready to dispatch`,
  });
});

// ── GPCRC — GET /api/gpcr/correlate ──────────────────────────────────────────
// Cross-family correlation: Gov^rnd decisions vs STA/SVC/SCM events.
router.get("/correlate", requireAuth, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const [decisionsR, staR, svcR, scmR] = await Promise.all([
    db.execute(sql`
      SELECT verdict, COUNT(*)::int AS n FROM gpcr_decisions
      WHERE created_at > now() - INTERVAL '7 days' GROUP BY verdict
    `),
    db.execute(sql`
      SELECT COUNT(*)::int AS n FROM sta_threat_signals
      WHERE layer = 'governance' AND created_at > now() - INTERVAL '7 days'
    `).catch(() => ({ rows: [{ n: 0 }] })),
    db.execute(sql`
      SELECT COUNT(*)::int AS n FROM svc_vulnerabilities
      WHERE status NOT IN ('verified','wont-fix','false-positive')
    `).catch(() => ({ rows: [{ n: 0 }] })),
    db.execute(sql`
      SELECT COUNT(*)::int AS n FROM scm_change_orders
      WHERE status = 'pending'
    `).catch(() => ({ rows: [{ n: 0 }] })),
  ]);
  res.json({
    gov_decisions_7d: decisionsR.rows,
    sta_gov_signals_7d: (staR.rows[0] as { n: number }).n,
    svc_open_vulns: (svcR.rows[0] as { n: number }).n,
    scm_pending_changes: (scmR.rows[0] as { n: number }).n,
    message: "GPCRC: cross-family Gov^rnd correlation",
  });
});

// ── GPCRG — GET /api/gpcr/bridge-status ──────────────────────────────────────
// Unified status gateway for all sovereign family connections.
router.get("/bridge-status", requireAuth, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const checks = await Promise.allSettled([
    db.execute(sql`SELECT COUNT(*)::int AS n FROM gpcr_decisions`),
    db.execute(sql`SELECT COUNT(*)::int AS n FROM sta_threat_signals`),
    db.execute(sql`SELECT COUNT(*)::int AS n FROM svc_vulnerabilities`),
    db.execute(sql`SELECT COUNT(*)::int AS n FROM scm_baselines`),
  ]);
  const [gpcr, sta, svc, scm] = checks.map((c, i) => ({
    family: ["GPCR","STA","SVC","SCM"][i],
    status: c.status === "fulfilled" ? "connected" : "unavailable",
    count:  c.status === "fulfilled"
      ? (c.value.rows[0] as { n: number }).n
      : 0,
  }));
  res.json({
    bridges: [gpcr, sta, svc, scm],
    all_connected: checks.every(c => c.status === "fulfilled"),
    message: "GPCRG: sovereign family bridge status",
  });
});

// ── GPCRH — GET /api/gpcr/rollup ─────────────────────────────────────────────
router.get("/rollup", requireAuth, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const [byVerdict, byAgent, feedbackR] = await Promise.all([
    db.execute(sql`SELECT verdict, COUNT(*)::int AS n FROM gpcr_decisions GROUP BY verdict`),
    db.execute(sql`
      SELECT agent_id, COUNT(*)::int AS total,
             SUM(CASE WHEN verdict IN ('approve','council-approve') THEN 1 ELSE 0 END)::int AS approvals
      FROM gpcr_decisions GROUP BY agent_id ORDER BY total DESC
    `),
    db.execute(sql`
      SELECT outcome, COUNT(*)::int AS n FROM gpcr_feedback GROUP BY outcome
    `),
  ]);
  res.json({
    by_verdict: byVerdict.rows,
    by_agent: byAgent.rows,
    feedback_outcomes: feedbackR.rows,
    message: "GPCRH: Gov^rnd hub rollup",
  });
});

// ── GPCRI — POST /api/gpcr/anchor/:id ────────────────────────────────────────
router.post("/anchor/:id", requireAdmin, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const id = Number(req.params["id"]);
  const dr = await db.execute(sql`SELECT id, agent_id, verdict FROM gpcr_decisions WHERE id = ${id}`);
  const dec = dr.rows[0] as { id: number; agent_id: string; verdict: string } | undefined;
  if (!dec) { res.status(404).json({ error: "Decision not found" }); return; }
  const crta = seal(["gpcr:anchor", id, dec.agent_id, dec.verdict, Date.now()]);
  await db.execute(sql`UPDATE gpcr_decisions SET crta_hash = ${crta} WHERE id = ${id}`);
  await writeAudit("decision.anchor", "admin", { id, crta }, id);
  res.json({ id, crta_hash: crta, message: "GPCRI: decision re-anchored" });
});

// ── GET /api/gpcr/audit ───────────────────────────────────────────────────────
router.get("/audit", requireAdmin, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const r = await db.execute(sql`
    SELECT id, action, actor, decision_id, feedback_id, details, hmac, created_at
    FROM gpcr_audit ORDER BY created_at DESC LIMIT 200
  `);
  res.json({ audit: r.rows, count: r.rows.length });
});

// ── GPCRQ — GET /api/gpcr/gpcrq ──────────────────────────────────────────────
// Capstone: full governance posture export with CRTA seal.
router.get("/gpcrq", requireAuth, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const [decR, fbR, corR] = await Promise.all([
    db.execute(sql`SELECT verdict, COUNT(*)::int AS n FROM gpcr_decisions GROUP BY verdict`),
    db.execute(sql`SELECT outcome, COUNT(*)::int AS n FROM gpcr_feedback GROUP BY outcome`),
    db.execute(sql`
      SELECT COUNT(*)::int AS gov_signals FROM sta_threat_signals WHERE layer = 'governance'
    `).catch(() => ({ rows: [{ gov_signals: 0 }] })),
  ]);
  const ts = new Date().toISOString();
  const sealHash = seal(["gpcrq", ts, decR.rows]);
  res.json({
    schema: "GP-GPCR-GPCRQ-v1",
    generated_at: ts,
    inventions: ["GPCRR","GPCRS","GPCRC","GPCRD","GPCRE","GPCRF","GPCRG","GPCRH","GPCRI","GPCRQ"],
    patent: "GP-NP-130 (preparing)",
    gp_range: "GP-#2190–GP-#2199",
    decision_distribution: decR.rows,
    feedback_distribution: fbR.rows,
    sta_governance_signals: (corR.rows[0] as { gov_signals: number }).gov_signals,
    bridges: ["FAM-STA","FAM-SVC","FAM-SCM","FAM-GGA","FAM-FCC"],
    regulations: {
      "NIST CA-7":             "continuous-monitoring",
      "NIST PM-3":             "information-security-resources",
      "NIST PM-9":             "risk-management-strategy",
      "NIST SA-15":            "development-process-standards",
      "NIST AI RMF GOVERN 1.1": "ai-risk-policies",
      "NIST AI RMF GOVERN 5.1": "ai-oversight-accountability",
      "NIST AI RMF MANAGE 2.2": "ai-risk-treatment",
      "EO 14110 §5":           "ai-safety-oversight",
      "EO 14028 §7":           "cyber-oversight-monitoring",
      "EU AI Act Art. 9":      "risk-management-system",
      "EU AI Act Art. 14":     "human-oversight",
      "CMMC IR.L2-3.6.1":     "incident-response",
      "CMMC CA.L2-3.12.3":    "security-assessment",
    },
    crta_seal: sealHash,
  });
});

export default router;
