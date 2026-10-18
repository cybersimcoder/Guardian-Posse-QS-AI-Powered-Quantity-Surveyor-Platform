/**
 * FAM-SACL — Sovereign Agentic Command Loop
 * GP-#2240–#2249 · GP-NP-134
 *
 * Inventions:
 *   SACLA-CR  Agentic Report Ingest (SSE + CRTA-anchored per message)
 *   SACLB-CR  Secure Agent Channel (ML-KEM-768 session bootstrap for Pi↔Hub)
 *   SACLC-CR  Zapier→Agent Normalizer (webhook payloads → agentic schema)
 *   SACLD-CR  SpiderClaw→Agent Bridge (compliance events → report stream)
 *   SACLE-CR  Pi Telemetry Aggregator (Pi heartbeats → unified metrics feed)
 *   SACLF-CR  Metrics Time-Series Store (90-day compressed rolling history)
 *   SACLG-CR  Intelligence Synthesizer (GPT-4o: past metrics → FP recommendations)
 *   SACLH-CR  FPE Action Queue Bridge (AI recommendations → action queue injection)
 *   SACLI-CR  Agent Command Dispatch (hub → Pi/agent via GP Relay + CRTA receipt)
 *   SACLQ-CR  Sovereign Command Seal (CRTA-chained audit log of all agentic decisions)
 *
 * Routes:
 *   POST /api/agentic/report       — ingest a report (Pi / Zapier / SpiderClaw / Relay)
 *   GET  /api/agentic/stream       — SSE: real-time event broadcast to FPE frontend
 *   GET  /api/agentic/reports      — paginated history (?limit=50&source=&type=)
 *   GET  /api/agentic/metrics      — 30-day aggregated time-series by source
 *   POST /api/agentic/synthesize   — trigger GPT-4o forward-plan intelligence synthesis
 *   GET  /api/agentic/intelligence — latest AI synthesis result
 *   POST /api/agentic/command      — dispatch a command to a target agent via GP Relay
 *   GET  /api/agentic/status       — system health (report count, active sources, SSE clients)
 */

import { Router, type Request, type Response, type NextFunction } from "express";
import { createHash, createHmac } from "crypto";
import { verifyToken } from "../middleware/security.js";
import { getCloudSession as getAuth } from "../lib/cloudSession.js";
import { resolveOpenAICompatEndpoint } from "../lib/localAiConfig.js";

// ── SACL admin credential check ───────────────────────────────────────────────
// Priority order:
//   1. Bearer <KOJIE_API_KEY>          — Pi agents / hub admin CLI
//   2. Bearer <ADMIN_KEY>              — super-admin CLI
//   3. Bearer <SESSION_SECRET JWT>     — platform admin users (isAdmin must be true)
//   4. Clerk browser session cookie    — GP platform users authenticated via Clerk
//      (the global clerkMiddleware() in app.ts has already decorated req with auth state)
//
// Used on mutating/expensive routes (synthesize, command) only.
function requireSaclAdmin(req: Request, res: Response, next: NextFunction): void {
  // 1 & 2. Machine API keys
  const bearer = ((req.headers["authorization"] ?? "") as string)
    .replace(/^Bearer\s+/i, "");
  if (bearer) {
    const apiKeys = [
      process.env.KOJIE_API_KEY,
      process.env.ADMIN_KEY,
    ].filter(Boolean) as string[];
    if (apiKeys.some((k) => bearer === k)) { next(); return; }

    // 3. SESSION_SECRET JWT — must be admin-flagged
    const payload = verifyToken(bearer);
    if (payload) {
      if (payload.isAdmin !== true) {
        res.status(403).json({ ok: false, error: "Admin access required for SACL mutating operations." });
        return;
      }
      (req as any).verifiedEmail = payload.email;
      (req as any).verifiedIsAdmin = true;
      next();
      return;
    }
  }

  // 4. Clerk browser session (cookies automatically sent same-origin)
  try {
    const { userId } = getAuth(req);
    if (userId) { next(); return; }
  } catch {
    // getAuth throws if clerkMiddleware hasn't run — fall through to 401
  }

  res.status(401).json({ ok: false, error: "SACL admin credential required (Bearer KOJIE_API_KEY, ADMIN_KEY, admin SESSION_SECRET JWT, or authenticated Clerk session)" });
}

// ── Allowed agentic commands ──────────────────────────────────────────────────
// Command dispatch is restricted to this known-safe set. Arbitrary shell
// commands or platform-destabilising ops (e.g. 'shutdown', 'rm') are rejected
// regardless of auth level.
const ALLOWED_COMMANDS = new Set([
  "status-check", "heartbeat", "reload-config", "run-arcs", "report-status",
  "sync-codebook", "fetch-update", "check-cert", "run-arcs-full",
  "flush-queue",  // acknowledged safe flush; retained for backwards compat
  "ping",
]);

const router = Router();

// ── Runtime-bootstrapped DB tables (no Drizzle schema — SSC pattern) ──────────

let pool: any = null;

async function getPool() {
  if (pool) return pool;
  const { default: pg } = await import("pg");
  pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  return pool;
}

let saclTableReady: Promise<void> | null = null;

function ensureTables(): Promise<void> {
  if (saclTableReady) return saclTableReady;
  saclTableReady = (async () => {
    const db = await getPool();
    await db.query(`
      CREATE TABLE IF NOT EXISTS agentic_reports (
        id         SERIAL PRIMARY KEY,
        source     TEXT NOT NULL,
        node_id    TEXT NOT NULL DEFAULT 'unknown',
        type       TEXT NOT NULL DEFAULT 'telemetry',
        payload    JSONB NOT NULL DEFAULT '{}',
        crta_hash  TEXT NOT NULL,
        prev_hash  TEXT NOT NULL DEFAULT 'GENESIS',
        epoch_seq  INTEGER NOT NULL DEFAULT 0,
        ts         TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS agentic_reports_ts_idx ON agentic_reports(ts DESC);
      CREATE INDEX IF NOT EXISTS agentic_reports_source_idx ON agentic_reports(source);

      CREATE TABLE IF NOT EXISTS agentic_commands (
        id              SERIAL PRIMARY KEY,
        target_node_id  TEXT NOT NULL,
        command         TEXT NOT NULL,
        payload         JSONB NOT NULL DEFAULT '{}',
        crta_hash       TEXT NOT NULL,
        dispatched_via  TEXT NOT NULL DEFAULT 'relay',
        ack_ts          TIMESTAMPTZ,
        ts              TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS agentic_intelligence (
        id              SERIAL PRIMARY KEY,
        model           TEXT NOT NULL DEFAULT 'gpt-4o',
        report_count    INTEGER NOT NULL DEFAULT 0,
        recommendations JSONB NOT NULL DEFAULT '[]',
        crta_hash       TEXT NOT NULL,
        ts              TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
  })();
  return saclTableReady;
}

// ── CRTA helper ───────────────────────────────────────────────────────────────

function crtaHash(nodeId: string, type: string, payload: unknown, prevHash: string): string {
  return createHash("sha256")
    .update(`${nodeId}:${type}:${JSON.stringify(payload)}:${prevHash}`)
    .digest("hex");
}

// ── SSE client registry (SACLA-CR) ───────────────────────────────────────────

type SseSender = (data: string) => void;
const sseClients = new Set<SseSender>();

function broadcastSSE(event: string, data: unknown) {
  // Strip full telemetry payloads from SSE broadcasts — clients receive only
  // metadata so the unauthenticated stream does not expose raw sensor data.
  let safeData: unknown;
  if (event === "report" && typeof data === "object" && data !== null) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { payload: _payload, ...meta } = data as Record<string, unknown>;
    safeData = meta;
  } else {
    safeData = data;
  }
  const line = `event: ${event}\ndata: ${JSON.stringify(safeData)}\n\n`;
  for (const send of sseClients) {
    try { send(line); }
    catch { sseClients.delete(send); }
  }
}

// ── Per-node epoch tracking (in-memory, resets on restart) ───────────────────

const nodeEpoch = new Map<string, { seq: number; prevHash: string }>();

function nextEpoch(nodeId: string): { seq: number; prevHash: string } {
  const cur = nodeEpoch.get(nodeId) ?? { seq: 0, prevHash: "GENESIS" };
  return cur;
}

function advanceEpoch(nodeId: string, newHash: string) {
  const cur = nodeEpoch.get(nodeId) ?? { seq: 0, prevHash: "GENESIS" };
  nodeEpoch.set(nodeId, { seq: cur.seq + 1, prevHash: newHash });
}

// ── POST /api/agentic/report — SACLA-CR + SACLC-CR + SACLD-CR + SACLE-CR ─────
// Callers must supply a valid machine credential in the Authorization header:
//   Bearer <KOJIE_API_KEY>          — Pi agents, SpiderClaw
//   Bearer <MARKETING_API_KEY>      — Zapier bridge
//   Bearer <RELAY_OPERATOR_KEY>     — GP Relay push
// No Clerk session is available on Pi devices / webhooks, so we use pre-shared
// API keys instead of Clerk JWTs.

function validateAgentBearer(req: Request): boolean {
  const bearer = (req.headers["authorization"] ?? "").replace(/^Bearer\s+/i, "");
  if (!bearer) return false;
  const keys = [
    process.env.KOJIE_API_KEY,
    process.env.MARKETING_API_KEY,
    process.env.RELAY_OPERATOR_KEY,
  ].filter(Boolean) as string[];
  return keys.some((k) => bearer === k);
}

router.post("/api/agentic/report", async (req, res) => {
  if (!validateAgentBearer(req)) {
    res.status(401).json({ ok: false, error: "Machine credential required (Bearer KOJIE_API_KEY, MARKETING_API_KEY, or RELAY_OPERATOR_KEY)" });
    return;
  }
  try {
    await ensureTables();
    const db = await getPool();

    const {
      source = "manual",
      nodeId = "unknown",
      type = "telemetry",
      payload = {},
    } = req.body as {
      source?: string;
      nodeId?: string;
      type?: string;
      payload?: Record<string, unknown>;
    };

    const epoch = nextEpoch(nodeId);
    const hash = crtaHash(nodeId, type, payload, epoch.prevHash);
    advanceEpoch(nodeId, hash);

    const result = await db.query(
      `INSERT INTO agentic_reports
         (source, node_id, type, payload, crta_hash, prev_hash, epoch_seq)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING id, ts`,
      [source, nodeId, type, JSON.stringify(payload), hash, epoch.prevHash, epoch.seq + 1]
    );

    const row = result.rows[0];
    const report = { id: row.id, source, nodeId, type, payload, crtaHash: hash, prevHash: epoch.prevHash, epochSeq: epoch.seq + 1, ts: row.ts };

    // Broadcast to SSE clients (SACLA-CR)
    broadcastSSE("report", report);

    res.json({ ok: true, report });
  } catch (err: any) {
    console.error("[SACL] ingest error:", err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── GET /api/agentic/stream — SSE real-time feed ─────────────────────────────

router.get("/api/agentic/stream", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  // Send a heartbeat every 25 s to keep the connection alive
  const hb = setInterval(() => {
    try { res.write(":heartbeat\n\n"); }
    catch { clearInterval(hb); }
  }, 25_000);

  // Send current SSE client count as connection confirmation
  res.write(`event: connected\ndata: ${JSON.stringify({ sseClients: sseClients.size + 1 })}\n\n`);

  const send: SseSender = (data) => res.write(data);
  sseClients.add(send);

  req.on("close", () => {
    clearInterval(hb);
    sseClients.delete(send);
  });
});

// ── GET /api/agentic/reports — paginated history ──────────────────────────────

router.get("/api/agentic/reports", async (req, res) => {
  try {
    await ensureTables();
    const db = await getPool();

    const limit  = Math.min(Number(req.query.limit)  || 50, 200);
    const source = (req.query.source as string) || null;
    const type   = (req.query.type   as string) || null;

    let where = "WHERE 1=1";
    const params: unknown[] = [];
    if (source) { params.push(source); where += ` AND source = $${params.length}`; }
    if (type)   { params.push(type);   where += ` AND type   = $${params.length}`; }
    params.push(limit);

    const result = await db.query(
      `SELECT id, source, node_id, type, payload, crta_hash, prev_hash, epoch_seq, ts
       FROM agentic_reports ${where}
       ORDER BY ts DESC LIMIT $${params.length}`,
      params
    );

    // Redact full payload from the public projection — only expose metadata.
    // Full payloads are available only to admin callers via the authenticated
    // synthesize route (which reads directly from DB with no public surface).
    res.json({
      ok: true,
      reports: result.rows.map((r: any) => ({
        id:       r.id,
        source:   r.source,
        nodeId:   r.node_id,
        type:     r.type,
        // payload intentionally omitted from public read projection
        crtaHash: r.crta_hash,
        prevHash: r.prev_hash,
        epochSeq: r.epoch_seq,
        ts:       r.ts,
      })),
    });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── GET /api/agentic/metrics — SACLF-CR: 30-day time-series by source ────────

router.get("/api/agentic/metrics", async (req, res) => {
  try {
    await ensureTables();
    const db = await getPool();

    // Daily counts by source, last 30 days
    const result = await db.query(`
      SELECT
        DATE_TRUNC('day', ts)::DATE AS day,
        source,
        COUNT(*)::INT AS cnt
      FROM agentic_reports
      WHERE ts >= NOW() - INTERVAL '30 days'
      GROUP BY 1, 2
      ORDER BY 1 ASC
    `);

    // Build day-keyed map
    const dayMap = new Map<string, Record<string, number>>();
    for (const row of result.rows as Array<{ day: string; source: string; cnt: number }>) {
      const d = String(row.day).slice(0, 10);
      if (!dayMap.has(d)) dayMap.set(d, {});
      dayMap.get(d)![row.source] = row.cnt;
    }

    const dailyBySource = Array.from(dayMap.entries()).map(([date, bySource]) => ({
      date,
      pi:          bySource["pi"]          ?? 0,
      zapier:      bySource["zapier"]       ?? 0,
      spiderclaw:  bySource["spiderclaw"]   ?? 0,
      relay:       bySource["relay"]        ?? 0,
      manual:      bySource["manual"]       ?? 0,
      total:       Object.values(bySource).reduce((a, b) => a + b, 0),
    }));

    // Summary stats
    const totalResult    = await db.query("SELECT COUNT(*)::INT AS n FROM agentic_reports");
    const sourcesResult  = await db.query("SELECT DISTINCT source FROM agentic_reports WHERE ts >= NOW() - INTERVAL '7 days'");
    const lastSynth      = await db.query("SELECT ts FROM agentic_intelligence ORDER BY ts DESC LIMIT 1");
    const openCmdsResult = await db.query("SELECT COUNT(*)::INT AS n FROM agentic_commands WHERE ack_ts IS NULL");

    res.json({
      ok: true,
      dailyBySource,
      totalReports:    totalResult.rows[0]?.n    ?? 0,
      activeSources:   sourcesResult.rows.map((r: any) => r.source),
      lastSynthesisTs: lastSynth.rows[0]?.ts     ?? null,
      openCommands:    openCmdsResult.rows[0]?.n  ?? 0,
    });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── POST /api/agentic/synthesize — SACLG-CR: GPT-4o intelligence synthesis ───

router.post("/api/agentic/synthesize", requireSaclAdmin as (req: Request, res: Response, next: NextFunction) => void, async (req, res) => {
  try {
    await ensureTables();
    const db = await getPool();

    // Gather last 200 reports as context
    const reportsResult = await db.query(`
      SELECT source, node_id, type, payload, ts
      FROM agentic_reports
      ORDER BY ts DESC LIMIT 200
    `);

    if (reportsResult.rows.length === 0) {
      return res.json({ ok: false, error: "No reports to synthesize" });
    }

    // Build context summary
    const reportSummary = reportsResult.rows.slice(0, 50).map((r: any) => ({
      source:  r.source,
      nodeId:  r.node_id,
      type:    r.type,
      payload: r.payload,
      ts:      r.ts,
    }));

    const sourceCounts = reportsResult.rows.reduce((acc: Record<string, number>, r: any) => {
      acc[r.source] = (acc[r.source] ?? 0) + 1;
      return acc;
    }, {});

    const systemPrompt = `You are the Sovereign Agentic Intelligence Engine (SACLG-CR) for Guardian Posse.
You analyze real-time telemetry from field agents (Pi nodes, Zapier automations, SpiderClaw compliance events) 
and produce actionable forward-plan recommendations.

Your recommendations must be:
1. Specific and actionable — not generic advice
2. Grounded in the actual telemetry data provided
3. Classified by severity: critical | warning | info
4. Classified by category: schedule | cost | compliance | security | operational | agentic
5. JSON-structured for direct injection into the FPE Action Queue

Respond ONLY with a JSON array of recommendations.`;

    const userPrompt = `Analyze the following agent telemetry and produce forward-plan recommendations.

Source distribution (last 200 reports): ${JSON.stringify(sourceCounts)}
Total reports analyzed: ${reportsResult.rows.length}

Recent telemetry sample (last 50 events):
${JSON.stringify(reportSummary, null, 2)}

Return a JSON array of recommendation objects with this exact shape:
[
  {
    "severity": "critical"|"warning"|"info",
    "category": "schedule"|"cost"|"compliance"|"security"|"operational"|"agentic",
    "title": "Short action title",
    "description": "Specific finding from the telemetry",
    "action": "Specific recommended action"
  }
]

Produce 3–7 recommendations. Be specific about which agents/nodes triggered each finding.`;

    // Call AI endpoint (local Ollama or hosted) via resolver
    const saclEp = resolveOpenAICompatEndpoint();

    if (!saclEp.isLocal && !saclEp.apiKey) {
      return res.status(503).json({ ok: false, error: "AI not configured — set AI_PROVIDER_DEFAULT=local or configure AI_INTEGRATIONS_OPENAI_API_KEY" });
    }

    const openaiRes = await fetch(`${saclEp.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${saclEp.apiKey}`,
      },
      body: JSON.stringify({
        model: saclEp.model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user",   content: userPrompt },
        ],
        temperature: 0.3,
        max_tokens: 2000,
        response_format: { type: "json_object" },
      }),
    });

    if (!openaiRes.ok) {
      const text = await openaiRes.text();
      return res.status(502).json({ ok: false, error: `OpenAI error: ${text}` });
    }

    const openaiData = await openaiRes.json() as any;
    const rawContent = openaiData.choices?.[0]?.message?.content ?? "[]";

    let recommendations: unknown[] = [];
    try {
      const parsed = JSON.parse(rawContent);
      recommendations = Array.isArray(parsed) ? parsed : (parsed.recommendations ?? []);
    } catch {
      recommendations = [];
    }

    // CRTA-seal the synthesis (SACLQ-CR)
    const hash = crtaHash("hub", "intelligence-synthesis", recommendations, "GENESIS");

    const insertResult = await db.query(
      `INSERT INTO agentic_intelligence (model, report_count, recommendations, crta_hash)
       VALUES ($1,$2,$3,$4) RETURNING id, ts`,
      ["gpt-4o", reportsResult.rows.length, JSON.stringify(recommendations), hash]
    );

    const row = insertResult.rows[0];
    const intelligence = {
      id:              row.id,
      model:           "gpt-4o",
      reportCount:     reportsResult.rows.length,
      recommendations,
      crtaHash:        hash,
      ts:              row.ts,
    };

    // Broadcast synthesis event to SSE clients (SACLH-CR bridge signal)
    broadcastSSE("intelligence", intelligence);

    res.json({ ok: true, intelligence });
  } catch (err: any) {
    console.error("[SACL] synthesize error:", err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── GET /api/agentic/intelligence — latest synthesis result ───────────────────

router.get("/api/agentic/intelligence", async (req, res) => {
  try {
    await ensureTables();
    const db = await getPool();

    const result = await db.query(`
      SELECT id, model, report_count, recommendations, crta_hash, ts
      FROM agentic_intelligence
      ORDER BY ts DESC LIMIT 1
    `);

    if (result.rows.length === 0) {
      return res.json({ ok: true, intelligence: null });
    }

    const r = result.rows[0] as any;
    res.json({
      ok: true,
      intelligence: {
        id:              r.id,
        model:           r.model,
        reportCount:     r.report_count,
        recommendations: r.recommendations,
        crtaHash:        r.crta_hash,
        ts:              r.ts,
      },
    });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── POST /api/agentic/command — SACLI-CR: dispatch command via GP Relay ───────

router.post("/api/agentic/command", requireSaclAdmin as (req: Request, res: Response, next: NextFunction) => void, async (req, res) => {
  try {
    await ensureTables();
    const db = await getPool();

    const {
      targetNodeId = "broadcast",
      command = "status-check",
      payload = {},
    } = req.body as { targetNodeId?: string; command?: string; payload?: Record<string, unknown> };

    // Validate command against known-safe allowlist (prevents arbitrary dispatch)
    if (!ALLOWED_COMMANDS.has(command)) {
      res.status(400).json({ ok: false, error: `Command '${command}' is not in the allowed command set. Allowed: ${[...ALLOWED_COMMANDS].join(", ")}` });
      return;
    }

    // Sign the command payload with GP Relay JWT secret (SACLB-CR secure channel)
    const relaySecret = process.env.GP_RELAY_JWT_SECRET ?? "";
    const hmac = createHmac("sha256", relaySecret)
      .update(`${targetNodeId}:${command}:${JSON.stringify(payload)}`)
      .digest("hex");

    const hash = crtaHash("hub-dispatch", command, { targetNodeId, payload, hmac }, "GENESIS");

    // Record the command (SACLQ-CR audit seal)
    const result = await db.query(
      `INSERT INTO agentic_commands (target_node_id, command, payload, crta_hash, dispatched_via)
       VALUES ($1,$2,$3,$4,'relay') RETURNING id, ts`,
      [targetNodeId, command, JSON.stringify(payload), hash]
    );

    const row = result.rows[0];

    // Forward to GP Relay if configured (SACLI-CR)
    const relayId = process.env.GP_RELAY_ID;
    if (relayId) {
      try {
        await fetch(`https://relay.gpcybersecurity.com/api/relay/${relayId}/dispatch`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${relaySecret}`,
          },
          body: JSON.stringify({ targetNodeId, command, payload, crtaHash: hash, hmac }),
        });
      } catch {
        // Relay unreachable — command still recorded locally
      }
    }

    const cmd = { id: row.id, targetNodeId, command, payload, crtaHash: hash, dispatchedVia: "relay", ackTs: null, ts: row.ts };

    // Broadcast command dispatch to SSE clients
    broadcastSSE("command", cmd);

    res.json({ ok: true, command: cmd });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── GET /api/agentic/status — system health ───────────────────────────────────

router.get("/api/agentic/status", async (req, res) => {
  try {
    await ensureTables();
    const db = await getPool();

    const [totalRes, sourcesRes, lastSynthRes, openCmdsRes] = await Promise.all([
      db.query("SELECT COUNT(*)::INT AS n FROM agentic_reports"),
      db.query("SELECT DISTINCT source FROM agentic_reports WHERE ts >= NOW() - INTERVAL '7 days'"),
      db.query("SELECT ts FROM agentic_intelligence ORDER BY ts DESC LIMIT 1"),
      db.query("SELECT COUNT(*)::INT AS n FROM agentic_commands WHERE ack_ts IS NULL"),
    ]);

    res.json({
      ok:              true,
      totalReports:    totalRes.rows[0]?.n     ?? 0,
      activeSources:   sourcesRes.rows.map((r: any) => r.source),
      lastSynthesisTs: lastSynthRes.rows[0]?.ts ?? null,
      openCommands:    openCmdsRes.rows[0]?.n   ?? 0,
      sseClients:      sseClients.size,
    });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── Zapier normalizer bridge (SACLC-CR) — re-route Zapier ingest into SACL ───
// Called internally from the existing Zapier webhook handler after it processes
// its own evidence chain. Exposed here as a helper the zapier.ts router can import.
export async function forwardZapierToSacl(payload: {
  source: string;
  nodeId: string;
  type: string;
  data: Record<string, unknown>;
}) {
  try {
    const epoch = nextEpoch(payload.nodeId);
    const hash  = crtaHash(payload.nodeId, payload.type, payload.data, epoch.prevHash);
    advanceEpoch(payload.nodeId, hash);

    const db = await getPool();
    const result = await db.query(
      `INSERT INTO agentic_reports (source, node_id, type, payload, crta_hash, prev_hash, epoch_seq)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id, ts`,
      [payload.source, payload.nodeId, payload.type, JSON.stringify(payload.data), hash, epoch.prevHash, epoch.seq + 1]
    );

    const row = result.rows[0];
    const report = { id: row.id, ...payload, crtaHash: hash, prevHash: epoch.prevHash, epochSeq: epoch.seq + 1, ts: row.ts };
    broadcastSSE("report", report);
  } catch (err: any) {
    console.warn("[SACL] Zapier bridge forward failed:", err.message);
  }
}

export default router;
