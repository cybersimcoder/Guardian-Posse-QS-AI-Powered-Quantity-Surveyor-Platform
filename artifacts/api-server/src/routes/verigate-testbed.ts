/**
 * VeriGate Pi Testbed API
 * Two simulated Raspberry Pi field agents → Cloud Hub
 * Scenarios: clean | drift | replay
 * Persists all receipts to DB; supports JSON + CSV export.
 */
import { Router, type Request, type Response } from "express";
import { pool } from "@workspace/db";
import crypto from "crypto";

const router = Router();

// ── DB bootstrap ──────────────────────────────────────────────────────────────
async function ensureTables(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS verigate_testbed_runs (
      id           SERIAL PRIMARY KEY,
      run_id       TEXT NOT NULL UNIQUE,
      scenario     TEXT NOT NULL,
      node_ids     TEXT[] NOT NULL DEFAULT '{}',
      frame_count  INT NOT NULL DEFAULT 0,
      summary      JSONB NOT NULL DEFAULT '{}',
      started_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      completed_at TIMESTAMPTZ
    );
    CREATE TABLE IF NOT EXISTS verigate_testbed_receipts (
      id          SERIAL PRIMARY KEY,
      run_id      TEXT NOT NULL,
      node_id     TEXT NOT NULL,
      seq         INT NOT NULL,
      verdict     TEXT NOT NULL,
      confidence  FLOAT NOT NULL,
      crta_tag    TEXT NOT NULL,
      prev_tag    TEXT NOT NULL,
      payload     JSONB NOT NULL DEFAULT '{}',
      checks_run  JSONB NOT NULL DEFAULT '[]',
      received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_vtr_run_id ON verigate_testbed_receipts(run_id);
    CREATE INDEX IF NOT EXISTS idx_vtrun_started ON verigate_testbed_runs(started_at DESC);
  `);
}

// ── CRTA tag derivation ───────────────────────────────────────────────────────
function crtaTag(nodeId: string, seq: number, payloadHash: string, prevTag: string): string {
  return crypto
    .createHash("sha256")
    .update(`${nodeId}:${seq}:${payloadHash}:${prevTag}`)
    .digest("hex")
    .slice(0, 32);
}

// ── Scenario check-set types ──────────────────────────────────────────────────
type CheckVerdict = "PASS" | "FAIL" | "WARN" | "SKIP";
interface Check { name: string; verdict: CheckVerdict; note?: string }
type Verdict = "VERIFIED" | "CAVEATED" | "REJECTED";

interface FrameReceipt {
  run_id: string;
  node_id: string;
  seq: number;
  verdict: Verdict;
  confidence: number;
  crta_tag: string;
  prev_tag: string;
  payload: Record<string, unknown>;
  checks_run: Check[];
}

// ── Scenario simulator ────────────────────────────────────────────────────────
function simulateScenario(scenario: "clean" | "drift" | "replay"): FrameReceipt[] {
  const NODES = [
    { id: "pi-alpha", sensor: "temp/pressure" },
    { id: "pi-beta",  sensor: "vibration/rpm"  },
  ];

  const frameCount = scenario === "clean" ? 10 : 12;
  const receipts: FrameReceipt[] = [];
  const prevTags: Record<string, string> = { "pi-alpha": "GENESIS", "pi-beta": "GENESIS" };
  const lastSeqs:  Record<string, number> = { "pi-alpha": -1, "pi-beta": -1 };

  let codebookVersion = "v2.1.0";

  for (let frame = 0; frame < frameCount; frame++) {
    // Drift: codebook rotates at frame 8
    if (scenario === "drift" && frame === 8) codebookVersion = "v2.2.0";
    const cbAtFrameStart = codebookVersion;          // snapshot before this frame

    for (const node of NODES) {
      // Replay: Pi-Beta re-sends seq 3 at frame 6
      const isReplay = scenario === "replay" && node.id === "pi-beta" && frame === 6;
      const seq = isReplay ? 3 : frame;

      // Sensor payload
      const basePayload: Record<string, unknown> = {
        nodeId: node.id,
        seq,
        codebookVersion: cbAtFrameStart,
        sensor: node.sensor,
        ts: new Date(Date.now() + frame * 100).toISOString(),
      };
      if (node.id === "pi-alpha") {
        basePayload.temp_c       = +(22.5 + Math.sin(frame * 0.5) * 2).toFixed(3);
        basePayload.pressure_kpa = +(101.3 + Math.cos(frame * 0.3)).toFixed(3);
      } else {
        basePayload.vibration_g = +(0.02 + Math.sin(frame * 0.7) * 0.01).toFixed(4);
        basePayload.rpm         = 1450 + Math.floor(Math.sin(frame * 0.4) * 50);
      }

      const payloadHash = crypto
        .createHash("sha256")
        .update(JSON.stringify(basePayload))
        .digest("hex")
        .slice(0, 16);

      const prevTag = prevTags[node.id];
      const tag = crtaTag(node.id, seq, payloadHash, prevTag);

      // Determine verdict and checks
      let verdict: Verdict;
      let confidence: number;
      const checks: Check[] = [];

      if (isReplay) {
        verdict    = "REJECTED";
        confidence = 0.0;
        checks.push(
          { name: "sequence_monotone", verdict: "FAIL",
            note: `seq ${seq} ≤ last_seen ${lastSeqs[node.id]}` },
          { name: "crta_chain",        verdict: "SKIP" },
          { name: "codebook_version",  verdict: "SKIP" },
          { name: "payload_integrity", verdict: "SKIP" },
        );
      } else if (scenario === "drift" && frame === 8) {
        verdict    = "CAVEATED";
        confidence = 0.68;
        checks.push(
          { name: "sequence_monotone", verdict: "PASS" },
          { name: "crta_chain",        verdict: "PASS" },
          { name: "codebook_version",  verdict: "WARN",
            note: `codebook rotated v2.1.0 → v2.2.0` },
          { name: "payload_integrity", verdict: "PASS" },
        );
      } else {
        verdict    = "VERIFIED";
        confidence = +(0.94 + (Math.sin(frame * 1.7 + node.id.length) * 0.025 + 0.025)).toFixed(4);
        checks.push(
          { name: "sequence_monotone", verdict: "PASS" },
          { name: "crta_chain",        verdict: "PASS" },
          { name: "codebook_version",  verdict: "PASS", note: cbAtFrameStart },
          { name: "payload_integrity", verdict: "PASS" },
        );
      }

      // Update state
      prevTags[node.id] = tag;
      if (!isReplay) lastSeqs[node.id] = seq;

      receipts.push({
        run_id: "",   // filled by caller
        node_id: node.id,
        seq,
        verdict,
        confidence,
        crta_tag:  tag,
        prev_tag:  prevTag,
        payload:   basePayload,
        checks_run: checks,
      });
    }
  }

  return receipts;
}

// ── POST /api/verigate/testbed/run ────────────────────────────────────────────
router.post("/verigate/testbed/run", async (req: Request, res: Response) => {
  const { scenario = "clean" } = req.body as { scenario?: string };

  if (!["clean", "drift", "replay"].includes(scenario)) {
    res.status(400).json({ error: "scenario must be one of: clean | drift | replay" });
    return;
  }

  try {
    await ensureTables();

    const runId  = `run-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const now    = new Date();
    const receipts = simulateScenario(scenario as "clean" | "drift" | "replay");
    receipts.forEach(r => (r.run_id = runId));

    const summary = {
      total:    receipts.length,
      verified: receipts.filter(r => r.verdict === "VERIFIED").length,
      caveated: receipts.filter(r => r.verdict === "CAVEATED").length,
      rejected: receipts.filter(r => r.verdict === "REJECTED").length,
      nodes:    ["pi-alpha", "pi-beta"],
      scenario,
    };

    // Persist run header
    await pool.query(
      `INSERT INTO verigate_testbed_runs
         (run_id, scenario, node_ids, frame_count, summary, started_at, completed_at)
       VALUES ($1,$2,$3,$4,$5,$6,NOW())`,
      [runId, scenario, ["pi-alpha", "pi-beta"], receipts.length, JSON.stringify(summary), now]
    );

    // Persist receipts (sequential to preserve order)
    for (const r of receipts) {
      await pool.query(
        `INSERT INTO verigate_testbed_receipts
           (run_id, node_id, seq, verdict, confidence, crta_tag, prev_tag, payload, checks_run)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [
          r.run_id, r.node_id, r.seq, r.verdict, r.confidence,
          r.crta_tag, r.prev_tag,
          JSON.stringify(r.payload), JSON.stringify(r.checks_run),
        ]
      );
    }

    res.json({ ok: true, runId, scenario, summary, receipts });
  } catch (err) {
    console.error("[verigate-testbed] run error:", err);
    res.status(500).json({ error: "Scenario run failed" });
  }
});

// ── GET /api/verigate/testbed/runs ────────────────────────────────────────────
router.get("/verigate/testbed/runs", async (_req: Request, res: Response) => {
  try {
    await ensureTables();
    type RunRow = {
      id: number; run_id: string; scenario: string;
      frame_count: number; summary: Record<string, unknown>;
      started_at: string; completed_at: string | null;
    };
    const { rows } = await pool.query<RunRow>(
      `SELECT id, run_id, scenario, frame_count, summary, started_at, completed_at
       FROM verigate_testbed_runs ORDER BY started_at DESC LIMIT 20`
    );
    res.json({ runs: rows });
  } catch (err) {
    console.error("[verigate-testbed] list error:", err);
    res.status(500).json({ error: "Failed to list runs" });
  }
});

// ── GET /api/verigate/testbed/runs/:runId/receipts ────────────────────────────
router.get("/verigate/testbed/runs/:runId/receipts", async (req: Request, res: Response) => {
  const { runId } = req.params;
  try {
    await ensureTables();
    type ReceiptRow = {
      id: number; node_id: string; seq: number; verdict: string;
      confidence: number; crta_tag: string; prev_tag: string;
      payload: Record<string, unknown>; checks_run: Check[];
      received_at: string;
    };
    const { rows } = await pool.query<ReceiptRow>(
      `SELECT id, node_id, seq, verdict, confidence, crta_tag, prev_tag,
              payload, checks_run, received_at
       FROM verigate_testbed_receipts WHERE run_id = $1 ORDER BY id`,
      [runId]
    );
    res.json({ runId, receipts: rows });
  } catch (err) {
    console.error("[verigate-testbed] receipts error:", err);
    res.status(500).json({ error: "Failed" });
  }
});

// ── GET /api/verigate/testbed/export/:runId  (JSON audit package) ─────────────
router.get("/verigate/testbed/export/:runId", async (req: Request, res: Response) => {
  const { runId } = req.params;
  try {
    await ensureTables();
    type RunRow = { run_id: string; scenario: string; summary: Record<string, unknown>; started_at: string; completed_at: string | null };
    type ReceiptRow = { id: number; node_id: string; seq: number; verdict: string; confidence: number; crta_tag: string; prev_tag: string; payload: Record<string, unknown>; checks_run: unknown; received_at: string };
    const [runRes, receiptsRes] = await Promise.all([
      pool.query<RunRow>(`SELECT * FROM verigate_testbed_runs WHERE run_id = $1`, [runId]),
      pool.query<ReceiptRow>(`SELECT * FROM verigate_testbed_receipts WHERE run_id = $1 ORDER BY id`, [runId]),
    ]);
    if (!runRes.rows.length) {
      res.status(404).json({ error: "Run not found" });
      return;
    }
    const pkg = {
      format:      "verigate-testbed-audit-v1",
      run:         runRes.rows[0],
      receipts:    receiptsRes.rows,
      exported_at: new Date().toISOString(),
      note:        "All receipts are CRTA-attested. Chain-of-custody is re-derivable from prev_tag + payload.",
    };
    res.setHeader("Content-Disposition", `attachment; filename="verigate-testbed-${runId}.json"`);
    res.setHeader("Content-Type", "application/json");
    res.json(pkg);
  } catch (err) {
    console.error("[verigate-testbed] export error:", err);
    res.status(500).json({ error: "Export failed" });
  }
});

// ── GET /api/verigate/testbed/export/:runId/csv ───────────────────────────────
router.get("/verigate/testbed/export/:runId/csv", async (req: Request, res: Response) => {
  const { runId } = req.params;
  try {
    await ensureTables();
    type Row = { node_id: string; seq: number; verdict: string; confidence: number; crta_tag: string; prev_tag: string; received_at: string };
    const { rows } = await pool.query<Row>(
      `SELECT node_id, seq, verdict, confidence, crta_tag, prev_tag, received_at
       FROM verigate_testbed_receipts WHERE run_id = $1 ORDER BY id`,
      [runId]
    );
    if (!rows.length) { res.status(404).json({ error: "Run not found" }); return; }
    const header  = "node_id,seq,verdict,confidence,crta_tag,prev_tag,received_at\n";
    const csvBody = (rows as Array<{ node_id: string; seq: number; verdict: string; confidence: string | number; crta_tag: string; prev_tag: string; received_at: string }>)
      .map(r =>
        `${r.node_id},${r.seq},${r.verdict},${(+r.confidence).toFixed(4)},${r.crta_tag},${r.prev_tag},${r.received_at}`
      )
      .join("\n");
    res.setHeader("Content-Disposition", `attachment; filename="verigate-testbed-${runId}.csv"`);
    res.setHeader("Content-Type", "text/csv");
    res.send(header + csvBody);
  } catch (err) {
    console.error("[verigate-testbed] csv error:", err);
    res.status(500).json({ error: "CSV export failed" });
  }
});

export default router;
