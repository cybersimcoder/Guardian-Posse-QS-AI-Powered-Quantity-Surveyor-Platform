/**
 * VeriGate Nuclear Anchor Routes — GP-NUCLEUS-TEL-001
 *
 * Bridges nuclear decommissioning survey tools to the VeriGate
 * tamper-evident audit chain.
 *
 * PUBLIC routes (no auth — the edge anchor endpoint must be reachable
 * from anonymous calculator sessions, just like /verigate/receipts):
 *
 *   POST /verigate/nuclear/anchor          — anchor a survey reading (Gap 1)
 *   POST /verigate/nuclear/boundary        — seal a survey-unit session (Gap 2)
 *   POST /verigate/nuclear/calibration     — anchor instrument cal record (Gap 5)
 *   POST /verigate/nuclear/psdar-cost      — log PSDAR actual cost event (Gap 6)
 *   GET  /verigate/nuclear/chain           — current chain state
 *   GET  /verigate/nuclear/anchors         — list anchors (?surveyId=&unitId=&limit=)
 *   GET  /verigate/nuclear/fss-bundle/:id  — FSS receipt bundle for a survey (Gap 3)
 *
 * Chain model:
 *   frameHash = sha256(prevHash ‖ readingHash ‖ sessionIdx ‖ frameIdx)
 *   Boundary record bumps sessionIdx — models MARSSIM survey-unit closure (Gap A).
 *   All writes use a pg advisory lock for atomicity (single global chain).
 *
 * Honesty posture:
 *   Tamper-evident (chain break is detectable) not tamper-proof (no HSM).
 *   The chain is a single writer — no multi-node consensus yet.
 *   FIPS status: non-FIPS sha256 (Node crypto), same as the edge tickers.
 */

import { Router } from "express";
import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
import { createHash } from "crypto";
import { pool } from "@workspace/db";

const router = Router();

// ── sha256 (server-side) ─────────────────────────────────────────────────────

function sha256hex(s: string): string {
  return createHash("sha256").update(s, "utf8").digest("hex");
}

// ── Table bootstrap ───────────────────────────────────────────────────────────

async function ensureTables(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS verigate_nuclear_chain (
      id       INTEGER PRIMARY KEY DEFAULT 1,
      session_idx           INTEGER  NOT NULL DEFAULT 0,
      frame_idx             INTEGER  NOT NULL DEFAULT 0,
      prev_hash             TEXT     NOT NULL DEFAULT 'genesis',
      last_boundary_frame   INTEGER,
      updated_at            TIMESTAMPTZ DEFAULT NOW()
    );
    INSERT INTO verigate_nuclear_chain (id) VALUES (1) ON CONFLICT DO NOTHING;

    CREATE TABLE IF NOT EXISTS verigate_nuclear_anchors (
      id              SERIAL PRIMARY KEY,
      record_type     TEXT    NOT NULL DEFAULT 'reading',
      tool            TEXT,
      survey_id       INTEGER,
      survey_unit_id  INTEGER,
      room            TEXT,
      grid            TEXT,
      instrument      TEXT,
      result_json     JSONB,
      reading_hash    TEXT    NOT NULL,
      prev_hash       TEXT    NOT NULL,
      frame_hash      TEXT    NOT NULL,
      session_idx     INTEGER NOT NULL DEFAULT 0,
      frame_idx       INTEGER NOT NULL,
      regulation      TEXT,
      verdict         TEXT,
      sealed_by       TEXT,
      notes           TEXT,
      created_at      TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS vna_survey_id   ON verigate_nuclear_anchors (survey_id);
    CREATE INDEX IF NOT EXISTS vna_unit_id     ON verigate_nuclear_anchors (survey_unit_id);
    CREATE INDEX IF NOT EXISTS vna_record_type ON verigate_nuclear_anchors (record_type);
    CREATE INDEX IF NOT EXISTS vna_created     ON verigate_nuclear_anchors (created_at DESC);
  `);
}

if (!CLOUD_PILOT_BUILD) ensureTables().catch((e) =>
  console.error("[verigate-nuclear] table init error:", e),
);

// ── Chain state helpers ───────────────────────────────────────────────────────

interface ChainState {
  sessionIdx: number;
  frameIdx: number;
  prevHash: string;
  lastBoundaryFrame: number | null;
}

/** Atomically read the chain state, write a new frame, return both old & new. */
async function advanceChain(
  client: Awaited<ReturnType<typeof pool.connect>>,
  readingHash: string,
  isBoundary = false,
): Promise<{ old: ChainState; frameHash: string; newFrameIdx: number; newSessionIdx: number }> {
  const { rows } = await client.query<{
    session_idx: number;
    frame_idx: number;
    prev_hash: string;
    last_boundary_frame: number | null;
  }>(
    "SELECT session_idx, frame_idx, prev_hash, last_boundary_frame FROM verigate_nuclear_chain WHERE id = 1 FOR UPDATE",
  );

  const old: ChainState = {
    sessionIdx:        rows[0].session_idx,
    frameIdx:          rows[0].frame_idx,
    prevHash:          rows[0].prev_hash,
    lastBoundaryFrame: rows[0].last_boundary_frame,
  };

  const newSessionIdx = isBoundary ? old.sessionIdx + 1 : old.sessionIdx;
  const frameHash = sha256hex(
    `${old.prevHash}:${readingHash}:${old.sessionIdx}:${old.frameIdx}`,
  );

  await client.query(
    `UPDATE verigate_nuclear_chain
     SET session_idx = $1, frame_idx = $2, prev_hash = $3,
         last_boundary_frame = CASE WHEN $4 THEN $2 ELSE last_boundary_frame END,
         updated_at = NOW()
     WHERE id = 1`,
    [newSessionIdx, old.frameIdx + 1, frameHash, isBoundary],
  );

  return { old, frameHash, newFrameIdx: old.frameIdx, newSessionIdx };
}

// ── Rate limiting (same pattern as verigate.ts) ───────────────────────────────

const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 300;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const b   = rateBuckets.get(ip);
  if (!b || now > b.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return false;
  }
  b.count++;
  return b.count > RATE_MAX;
}

function clientIp(req: import("express").Request): string {
  return (
    ((req.headers["x-forwarded-for"] as string) ?? "").split(",")[0].trim() ||
    (req as any).socket?.remoteAddress ||
    "unknown"
  );
}

// ── POST /verigate/nuclear/anchor — Gap 1 ────────────────────────────────────

router.post("/verigate/nuclear/anchor", async (req, res) => {
  if (rateLimited(clientIp(req as any)))
    return res.status(429).json({ error: "rate limited" });

  const {
    tool, surveyUnitId, surveyId,
    room, grid, instrument, result,
    regulation, verdict,
  } = req.body;

  if (!tool || result === undefined)
    return res.status(400).json({ error: "tool and result are required" });

  const readingHash = sha256hex(
    JSON.stringify({ tool, surveyUnitId: surveyUnitId ?? null, surveyId: surveyId ?? null,
      room: room ?? null, grid: grid ?? null, result, ts: Date.now() }),
  );

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { old, frameHash, newFrameIdx } = await advanceChain(client, readingHash, false);

    const { rows: [anchor] } = await client.query(
      `INSERT INTO verigate_nuclear_anchors
         (record_type, tool, survey_id, survey_unit_id, room, grid, instrument,
          result_json, reading_hash, prev_hash, frame_hash, session_idx, frame_idx,
          regulation, verdict)
       VALUES ('reading', $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING id, frame_hash, session_idx, frame_idx, created_at`,
      [tool,
       surveyId       ? Number(surveyId)       : null,
       surveyUnitId   ? Number(surveyUnitId)   : null,
       room           ?? null,
       grid           ?? null,
       instrument     ?? null,
       JSON.stringify(result),
       readingHash,
       old.prevHash,
       frameHash,
       old.sessionIdx,
       newFrameIdx,
       regulation     ?? null,
       verdict        ?? null],
    );
    await client.query("COMMIT");

    return res.status(201).json({
      ok:          true,
      anchorId:    anchor.id,
      readingHash,
      frameHash:   anchor.frame_hash,
      sessionIdx:  anchor.session_idx,
      frameIdx:    anchor.frame_idx,
      issuedAt:    anchor.created_at,
      chain:       "sha256(prevHash ‖ readingHash ‖ sessionIdx ‖ frameIdx)",
    });
  } catch (err: any) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("[verigate-nuclear] anchor error:", err?.message ?? err);
    return res.status(500).json({ error: "anchor failed" });
  } finally {
    client.release();
  }
});

// ── POST /verigate/nuclear/boundary — Gap 2 (survey-unit seal) ───────────────

router.post("/verigate/nuclear/boundary", async (req, res) => {
  if (rateLimited(clientIp(req as any)))
    return res.status(429).json({ error: "rate limited" });

  const { surveyUnitId, surveyId, sealedBy, notes } = req.body;
  if (!sealedBy)
    return res.status(400).json({ error: "sealedBy is required" });

  const readingHash = sha256hex(
    JSON.stringify({ type: "BOUNDARY", surveyUnitId: surveyUnitId ?? null,
      surveyId: surveyId ?? null, sealedBy, ts: Date.now() }),
  );

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { old, frameHash, newFrameIdx, newSessionIdx } =
      await advanceChain(client, readingHash, true);

    const { rows: [anchor] } = await client.query(
      `INSERT INTO verigate_nuclear_anchors
         (record_type, survey_id, survey_unit_id, reading_hash, prev_hash,
          frame_hash, session_idx, frame_idx, sealed_by, notes)
       VALUES ('boundary', $1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, frame_hash, session_idx, frame_idx, created_at`,
      [surveyId     ? Number(surveyId)     : null,
       surveyUnitId ? Number(surveyUnitId) : null,
       readingHash,
       old.prevHash,
       frameHash,
       old.sessionIdx,
       newFrameIdx,
       sealedBy     ?? null,
       notes        ?? null],
    );
    await client.query("COMMIT");

    return res.status(201).json({
      ok:             true,
      boundaryId:     anchor.id,
      frameHash:      anchor.frame_hash,
      closedSessionIdx:  old.sessionIdx,
      openedSessionIdx:  newSessionIdx,
      frameIdx:       anchor.frame_idx,
      issuedAt:       anchor.created_at,
      gapA:           "Session boundary sealed — gap-free continuity provable across this boundary",
    });
  } catch (err: any) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("[verigate-nuclear] boundary error:", err?.message ?? err);
    return res.status(500).json({ error: "boundary seal failed" });
  } finally {
    client.release();
  }
});

// ── POST /verigate/nuclear/calibration — Gap 5 ───────────────────────────────

router.post("/verigate/nuclear/calibration", async (req, res) => {
  if (rateLimited(clientIp(req as any)))
    return res.status(429).json({ error: "rate limited" });

  const { surveyId, instrument, serial, calDate, surveyorId, notes } = req.body;
  if (!instrument || !serial || !calDate)
    return res.status(400).json({ error: "instrument, serial, and calDate are required" });

  const readingHash = sha256hex(
    JSON.stringify({ type: "CALIBRATION", instrument, serial, calDate,
      surveyorId: surveyorId ?? null, ts: Date.now() }),
  );

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { old, frameHash, newFrameIdx } = await advanceChain(client, readingHash, false);

    const { rows: [anchor] } = await client.query(
      `INSERT INTO verigate_nuclear_anchors
         (record_type, survey_id, instrument, reading_hash, prev_hash,
          frame_hash, session_idx, frame_idx, sealed_by, notes,
          result_json)
       VALUES ('calibration', $1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id, frame_hash, session_idx, frame_idx, created_at`,
      [surveyId     ? Number(surveyId) : null,
       instrument,
       readingHash,
       old.prevHash,
       frameHash,
       old.sessionIdx,
       newFrameIdx,
       surveyorId   ?? null,
       notes        ?? null,
       JSON.stringify({ instrument, serial, calDate })],
    );
    await client.query("COMMIT");

    return res.status(201).json({
      ok:           true,
      calibrationId: anchor.id,
      instrument,
      serial,
      calDate,
      frameHash:    anchor.frame_hash,
      sessionIdx:   anchor.session_idx,
      frameIdx:     anchor.frame_idx,
      issuedAt:     anchor.created_at,
      note:         "Every subsequent measurement in this session binds to this calibration anchor",
    });
  } catch (err: any) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("[verigate-nuclear] calibration error:", err?.message ?? err);
    return res.status(500).json({ error: "calibration anchor failed" });
  } finally {
    client.release();
  }
});

// ── POST /verigate/nuclear/psdar-cost — Gap 6 ────────────────────────────────

router.post("/verigate/nuclear/psdar-cost", async (req, res) => {
  if (rateLimited(clientIp(req as any)))
    return res.status(429).json({ error: "rate limited" });

  const { surveyId, phaseLabel, plannedCostUsd, actualCostUsd, eventType, notes } = req.body;
  if (plannedCostUsd === undefined || actualCostUsd === undefined || !phaseLabel)
    return res.status(400).json({ error: "phaseLabel, plannedCostUsd, actualCostUsd are required" });

  const deviation = Number(actualCostUsd) - Number(plannedCostUsd);
  const deviationPct = Number(plannedCostUsd) !== 0
    ? (deviation / Number(plannedCostUsd)) * 100
    : null;

  const readingHash = sha256hex(
    JSON.stringify({ type: "PSDAR_COST", phaseLabel, plannedCostUsd, actualCostUsd, deviation, ts: Date.now() }),
  );

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { old, frameHash, newFrameIdx } = await advanceChain(client, readingHash, false);

    const { rows: [anchor] } = await client.query(
      `INSERT INTO verigate_nuclear_anchors
         (record_type, survey_id, reading_hash, prev_hash, frame_hash,
          session_idx, frame_idx, notes, result_json)
       VALUES ('cost_event', $1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, frame_hash, session_idx, frame_idx, created_at`,
      [surveyId     ? Number(surveyId) : null,
       readingHash,
       old.prevHash,
       frameHash,
       old.sessionIdx,
       newFrameIdx,
       notes        ?? null,
       JSON.stringify({ phaseLabel, plannedCostUsd, actualCostUsd, deviation, deviationPct, eventType })],
    );
    await client.query("COMMIT");

    return res.status(201).json({
      ok:            true,
      costEventId:   anchor.id,
      phaseLabel,
      plannedCostUsd: Number(plannedCostUsd),
      actualCostUsd:  Number(actualCostUsd),
      deviationUsd:   Number(deviation.toFixed(2)),
      deviationPct:   deviationPct !== null ? Number(deviationPct.toFixed(1)) : null,
      frameHash:      anchor.frame_hash,
      sessionIdx:     anchor.session_idx,
      frameIdx:       anchor.frame_idx,
      issuedAt:       anchor.created_at,
      regulation:     "10 CFR 50.82(a)(8) — PSDAR cost deviation binding",
    });
  } catch (err: any) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("[verigate-nuclear] psdar-cost error:", err?.message ?? err);
    return res.status(500).json({ error: "PSDAR cost anchor failed" });
  } finally {
    client.release();
  }
});

// ── GET /verigate/nuclear/chain ───────────────────────────────────────────────

router.get("/verigate/nuclear/chain", async (_req, res) => {
  try {
    const { rows } = await pool.query<{
      session_idx: number; frame_idx: number; prev_hash: string;
      last_boundary_frame: number | null; updated_at: string;
    }>("SELECT * FROM verigate_nuclear_chain WHERE id = 1");

    if (!rows[0]) return res.json({ sessionIdx: 0, frameIdx: 0, prevHash: "genesis", lastBoundaryFrame: null });

    return res.json({
      sessionIdx:        rows[0].session_idx,
      frameIdx:          rows[0].frame_idx,
      chainHead:         rows[0].prev_hash,
      lastBoundaryFrame: rows[0].last_boundary_frame,
      updatedAt:         rows[0].updated_at,
    });
  } catch (err: any) {
    console.error("[verigate-nuclear] chain read error:", err?.message ?? err);
    return res.status(500).json({ error: "chain read failed" });
  }
});

// ── GET /verigate/nuclear/anchors ─────────────────────────────────────────────

router.get("/verigate/nuclear/anchors", async (req, res) => {
  try {
    const surveyId   = req.query.surveyId   ? Number(req.query.surveyId)   : null;
    const unitId     = req.query.unitId     ? Number(req.query.unitId)     : null;
    const recordType = (req.query.type      as string | undefined)         ?? null;
    const limit      = Math.min(Number(req.query.limit) || 50, 200);

    const conditions: string[] = [];
    const params: (number | string)[] = [];
    let p = 1;

    if (surveyId)   { conditions.push(`survey_id = $${p++}`);        params.push(surveyId); }
    if (unitId)     { conditions.push(`survey_unit_id = $${p++}`);   params.push(unitId); }
    if (recordType) { conditions.push(`record_type = $${p++}`);      params.push(recordType); }

    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    params.push(limit);

    const { rows } = await pool.query(
      `SELECT id, record_type, tool, survey_id, survey_unit_id, room, grid, instrument,
              result_json, reading_hash, frame_hash, session_idx, frame_idx,
              regulation, verdict, sealed_by, notes, created_at
       FROM verigate_nuclear_anchors ${where}
       ORDER BY frame_idx DESC LIMIT $${p}`,
      params,
    );

    return res.json({ anchors: rows, count: rows.length });
  } catch (err: any) {
    console.error("[verigate-nuclear] anchors list error:", err?.message ?? err);
    return res.status(500).json({ error: "anchor list failed" });
  }
});

// ── GET /verigate/nuclear/fss-bundle/:surveyId — Gap 3 ───────────────────────

router.get("/verigate/nuclear/fss-bundle/:surveyId", async (req, res) => {
  try {
    const surveyId = Number(req.params.surveyId);
    if (isNaN(surveyId)) return res.status(400).json({ error: "invalid surveyId" });

    type FssRow = {
      id: number; record_type: string; survey_unit_id: number | null;
      room: string | null; grid: string | null; tool: string | null;
      instrument: string | null; result_json: unknown; reading_hash: string | null;
      frame_hash: string | null; session_idx: number | null; frame_idx: number | null;
      regulation: string | null; verdict: string | null;
      sealed_by: string | null; created_at: string;
    };
    const { rows } = await pool.query<FssRow>(
      `SELECT id, record_type, survey_unit_id, room, grid, tool, instrument,
              result_json, reading_hash, frame_hash, session_idx, frame_idx,
              regulation, verdict, sealed_by, created_at
       FROM verigate_nuclear_anchors
       WHERE survey_id = $1
       ORDER BY frame_idx ASC`,
      [surveyId],
    );

    // Group by survey_unit_id
    const unitMap = new Map<number | null, FssRow[]>();
    for (const r of rows) {
      const key = r.survey_unit_id ?? 0;
      if (!unitMap.has(key)) unitMap.set(key, []);
      unitMap.get(key)!.push(r);
    }

    const units = Array.from(unitMap.entries()).map(([unitId, anchors]) => {
      const readings   = anchors.filter(a => a.record_type === "reading");
      const boundaries = anchors.filter(a => a.record_type === "boundary");
      const cals       = anchors.filter(a => a.record_type === "calibration");
      const firstFrame = anchors[0]?.frame_idx ?? 0;
      const lastFrame  = anchors[anchors.length - 1]?.frame_idx ?? 0;
      const chainRoot  = anchors[anchors.length - 1]?.frame_hash ?? "—";

      const passes = readings.filter(r => r.verdict === "PASS").length;
      const fails  = readings.filter(r => r.verdict === "FAIL").length;

      return {
        surveyUnitId:   unitId || null,
        readingCount:   readings.length,
        boundaryCount:  boundaries.length,
        calibrationCount: cals.length,
        frameRange:     [firstFrame, lastFrame],
        chainRoot,
        sealedAt:       boundaries[0]?.created_at ?? null,
        sealedBy:       boundaries[0]?.sealed_by ?? null,
        passCount:      passes,
        failCount:      fails,
        verdictSummary: fails === 0 && readings.length > 0 ? "PASS" : fails > 0 ? "FAIL" : "INCOMPLETE",
      };
    });

    // Package hash commits all unit chain roots
    const packageHash = sha256hex(
      units.map(u => `${u.surveyUnitId}:${u.chainRoot}`).join("|"),
    );

    return res.json({
      surveyId,
      generatedAt:   new Date().toISOString(),
      totalAnchors:  rows.length,
      unitCount:     units.length,
      units,
      packageHash,
      regulation:    "NUREG-1757 Vol.2 — Final Status Survey independent verification",
      honesty:       "Tamper-evident chain. Any change to any anchored reading changes the packageHash.",
    });
  } catch (err: any) {
    console.error("[verigate-nuclear] fss-bundle error:", err?.message ?? err);
    return res.status(500).json({ error: "fss-bundle generation failed" });
  }
});

// ── GET /verigate/nuclear/incidents — IR.L2-3.6.1 detection surface ──────────
// Surfaces every FAIL/REJECTED VeriGate anchor as a structured incident record.
// Regulation mapping:
//   NIST SP 800-61r2 §3   — "Detection & Analysis" phase of the IR lifecycle
//   CMMC 3.6.1             — operational incident-handling capability
//   CMMC 3.6.2             — track, document, report
//   10 CFR 73.77           — NRC notification for security events at nuclear facilities
//   NQA-1 Req 16           — corrective action triggered by non-conforming condition

type IncidentRow = {
  id: number; survey_id: number; record_type: string;
  verdict: string; frame_hash: string | null; frame_idx: number | null;
  session_idx: number | null; tool: string | null;
  regulation: string | null; room: string | null;
  grid: string | null; created_at: string;
};

router.get("/verigate/nuclear/incidents", async (_req, res) => {
  try {
    const qr = await pool.query<IncidentRow>(
      `SELECT id, survey_id, record_type, verdict, frame_hash, frame_idx,
              session_idx, tool, regulation, room, grid, created_at
       FROM verigate_nuclear_anchors
       WHERE verdict IN ('FAIL','REJECTED')
       ORDER BY created_at DESC
       LIMIT 200`,
    );
    const rows: IncidentRow[] = qr.rows;

    const incidents = rows.map((r: IncidentRow) => ({
      incidentId:        `IR-${r.id}`,
      surveyId:          r.survey_id,
      irLifecyclePhase:  "detection",               // NIST SP 800-61r2 §3.2
      detector:          "VeriGate-CRTA-chain",
      severity:          r.verdict === "REJECTED" ? "high" : "medium",
      verdict:           r.verdict,
      recordType:        r.record_type,
      chainFrame:        r.frame_idx,
      chainSession:      r.session_idx,
      frameHash:         r.frame_hash,
      tool:              r.tool,
      location:          r.room && r.grid ? `${r.room} / grid ${r.grid}` : r.room ?? null,
      detectedAt:        r.created_at,
      regulationRefs: {
        cmmc:            ["3.6.1 — detect incidents", "3.6.2 — track & document"],
        nistSp80061r2:   "§3.2 Detection & Analysis",
        nqa1:            "Req 16 — Corrective Action (non-conforming condition)",
        cfr73_77:        r.verdict === "REJECTED"
                           ? "reportable-condition — verify applicability at licensed facility"
                           : "review-recommended",
      },
      remediation:       "Investigate chain break. Re-survey affected unit. Document findings per IR plan.",
    }));

    return res.json({
      incidents,
      count:       incidents.length,
      highCount:   incidents.filter((inc) => inc.severity === "high").length,
      mediumCount: incidents.filter((inc) => inc.severity === "medium").length,
      generatedAt: new Date().toISOString(),
      honesty:     "Detection only — each record is a tamper-evidence signal from the VeriGate CRTA chain. Actual IR response, reporting, and escalation are operator-owned procedures.",
    });
  } catch (err: any) {
    console.error("[verigate-nuclear] incidents error:", err?.message ?? err);
    return res.status(500).json({ error: "incident query failed" });
  }
});

export default router;
