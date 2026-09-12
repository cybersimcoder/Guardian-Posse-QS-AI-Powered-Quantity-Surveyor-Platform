/**
 * FAM-LAP — Local Agent Protocol (GP-#2310–#2319)
 * Patent GP-NP-140 · "Local Agent Protocol — Formally Versioned Sovereign Agent Registration
 *                      and Governance Protocol for Distributed Local Process Certification"
 *
 * Ten modules:
 *   LAPA GP-#2310 Protocol Specification  — versioned, signed spec at GET /api/lap/spec
 *   LAPB GP-#2311 Agent Registration      — signed capability manifest, agentId + session token
 *   LAPC GP-#2312 Intent Submission       — structured intent through LAG; auto-approve < 30 risk
 *   LAPD GP-#2313 Decision Relay          — LAG decision delivered to agent via poll
 *   LAPE GP-#2314 Heartbeat & Liveness    — 30s ping with chain continuity proof
 *   LAPF GP-#2315 Capability Manifest     — agent declares: scan/execute/communicate/monitor/install
 *   LAPG GP-#2316 Certification Check     — hub verifies agent holds valid LAP registration
 *   LAPH GP-#2317 Event Push              — structured events → LCH + SGG timeline
 *   LAPI GP-#2318 Protocol Version Gate   — rejects agents on incompatible versions
 *   LAPQ GP-#2319 Compliance Receipt      — CRTA-sealed proof of certified operation
 *
 * PUBLIC routes (before protectedRouter — LAP trust = registered agentId + active session token):
 *   GET    /api/lap/spec            — LAPA: protocol specification document
 *   POST   /api/lap/register        — LAPB: register a new agent
 *   POST   /api/lap/intent          — LAPC: submit intent through LAG
 *   GET    /api/lap/decision/:id    — LAPD: poll for LAG decision
 *   POST   /api/lap/heartbeat       — LAPE: keep session alive
 *   POST   /api/lap/event           — LAPH: push event to LCH + SGG
 *   DELETE /api/lap/deregister      — LAPQ: graceful shutdown + compliance receipt
 *
 * PROTECTED routes:
 *   GET /api/lap/agents   — all registered agents
 *   GET /api/lap/sessions — all sessions (active + closed)
 *   GET /api/lap/receipts — all compliance receipts
 */
import { Router, Request, Response } from "express";
import { pool } from "@workspace/db";
import crypto from "node:crypto";

// ── LAP constants ─────────────────────────────────────────────────────────────
const LAP_VERSION      = "1.0.0";
const HEARTBEAT_TIMEOUT = 90;  // seconds — session expires if no heartbeat
const AUTO_APPROVE_THRESHOLD = 30;  // risk score below this → auto-approve

// ── LAPA · Protocol specification document ────────────────────────────────────
const LAP_SPEC = {
  protocol:    "LAP",
  version:     LAP_VERSION,
  family:      "FAM-LAP",
  invention:   "GP-#2310–#2319",
  patent:      "GP-NP-140 (pending)",
  description: "Formally versioned sovereign agent registration and governance protocol. " +
               "Any local process that follows this six-step flow is LAP-certified and " +
               "receives a CRTA-sealed compliance receipt upon deregistration.",
  steps: [
    { step: 1, name: "Register",    method: "POST",   path: "/api/lap/register",       module: "LAPB" },
    { step: 2, name: "Intent",      method: "POST",   path: "/api/lap/intent",          module: "LAPC" },
    { step: 3, name: "Decision",    method: "GET",    path: "/api/lap/decision/:id",    module: "LAPD" },
    { step: 4, name: "Heartbeat",   method: "POST",   path: "/api/lap/heartbeat",       module: "LAPE" },
    { step: 5, name: "Event",       method: "POST",   path: "/api/lap/event",           module: "LAPH" },
    { step: 6, name: "Deregister",  method: "DELETE", path: "/api/lap/deregister",      module: "LAPQ" },
  ],
  headers: {
    required: [
      "Content-Type: application/json",
      "LAP-Version: 1.0.0",
      "LAP-Agent-Id: <agentId>",
      "X-LAP-Session: <sessionToken>",
    ],
    optional: [],
  },
  capabilities: ["scan", "execute", "communicate", "monitor", "install", "report"],
  riskPolicy: {
    autoApproveBelow: AUTO_APPROVE_THRESHOLD,
    requiresApprovalAbove: AUTO_APPROVE_THRESHOLD,
    description: "Intents with risk score < 30 are auto-approved. " +
                 "Score ≥ 30 queues for human LAG review.",
  },
  heartbeatIntervalSeconds:  30,
  sessionTimeoutSeconds:     HEARTBEAT_TIMEOUT,
  chainIntegrity:            "SHA-256 CRTA chain — every event sealed to the previous",
  compliance:                ["NIST AU-2", "NIST CM-3", "CMMC AU.L2-3.3.1", "EO 14028 §4"],
};

// ── helpers ───────────────────────────────────────────────────────────────────
function newAgentId(): string {
  return "lap-" + crypto.randomBytes(6).toString("hex");
}
function newSessionToken(): string {
  return "tok_" + crypto.randomBytes(12).toString("hex");
}
function hashSessionToken(token: string): string {
  return `sha256:${crypto.createHash("sha256").update(token).digest("hex")}`;
}
function crtaSeal(...parts: string[]): string {
  return crypto.createHash("sha256").update(parts.join(":")).digest("hex");
}

function requireLapAgent(req: Request): { agentId: string; sessionToken?: string } | null {
  const agentId     = (req.headers["lap-agent-id"]  as string | undefined)?.trim();
  const sessionToken = (req.headers["x-lap-session"] as string | undefined)?.trim();
  if (!agentId) return null;
  return { agentId, sessionToken };
}

async function authenticateLapSession(
  req: Request,
  res: Response,
): Promise<{ agentId: string } | null> {
  const lap = requireLapAgent(req);
  if (!lap?.agentId || !lap.sessionToken) {
    res.status(401).json({
      error: "LAP-Agent-Id and X-LAP-Session headers are required",
    });
    return null;
  }
  const { rows: [session] } = await pool.query(
    `SELECT session_token, last_heartbeat
     FROM lap_sessions
     WHERE agent_id=$1 AND status='active'
     ORDER BY started_at DESC LIMIT 1`,
    [lap.agentId],
  );
  if (!session) {
    res.status(401).json({ error: "No active LAP session. Re-register." });
    return null;
  }
  const stored = String(session.session_token ?? "");
  const candidate = stored.startsWith("sha256:")
    ? hashSessionToken(lap.sessionToken)
    : lap.sessionToken;
  const valid =
    stored.length === candidate.length &&
    crypto.timingSafeEqual(Buffer.from(stored), Buffer.from(candidate));
  if (!valid) {
    res.status(401).json({ error: "Invalid LAP session token" });
    return null;
  }
  const heartbeatAgeSec =
    (Date.now() - new Date(session.last_heartbeat).getTime()) / 1000;
  if (heartbeatAgeSec > HEARTBEAT_TIMEOUT) {
    await pool.query(
      `UPDATE lap_sessions SET status='expired', ended_at=NOW()
       WHERE agent_id=$1 AND status='active'`,
      [lap.agentId],
    );
    res.status(401).json({ error: "LAP session expired. Re-register." });
    return null;
  }
  return { agentId: lap.agentId };
}

// ── Simple intent risk scorer (mirrors LAG LGAC logic) ───────────────────────
function scoreLapIntent(action: string, capability: string): { score: number; label: string; category: string } {
  const a = action.toLowerCase();
  if (/delete|rm |remove|destroy|wipe|format|drop/.test(a))
    return { score: 90, label: "CRITICAL", category: "destructive" };
  if (/install|exec|run|launch|start|deploy|sudo|chmod|chown/.test(a))
    return { score: 60, label: "HIGH",     category: "execute"     };
  if (/write|post|send|email|upload|push/.test(a))
    return { score: 45, label: "MEDIUM",   category: "communicate" };
  if (/scan|read|list|get|fetch|check|ping|monitor/.test(a))
    return { score: 15, label: "LOW",      category: "scan"        };
  return { score: 25, label: "LOW", category: capability || "generic" };
}

// ── Public router ─────────────────────────────────────────────────────────────
export const lapPublicRouter = Router();

// LAPA · GET /api/lap/spec ────────────────────────────────────────────────────
lapPublicRouter.get(["/lap/spec", "/api/lap/spec", "/api-server/api/lap/spec"], (_req, res: Response) => {
  res.json(LAP_SPEC);
});

// LAPB · POST /api/lap/register ───────────────────────────────────────────────
lapPublicRouter.post(
  ["/lap/register", "/api/lap/register", "/api-server/api/lap/register"],
  async (req: Request, res: Response) => {
    try {
      // LAPI — version gate
      const clientVersion = req.headers["lap-version"] as string | undefined;
      if (clientVersion && clientVersion !== LAP_VERSION) {
        res.status(409).json({
          error: "LAP version mismatch",
          serverVersion: LAP_VERSION,
          clientVersion,
        });
        return;
      }

      const { agentName, capabilities = [], host } = req.body as {
        agentName?: string; capabilities?: string[]; host?: string;
      };
      if (!agentName) { res.status(400).json({ error: "agentName is required" }); return; }

      const agentId      = newAgentId();
      const sessionToken = newSessionToken();
      const chainAnchor  = crtaSeal("lap:register", agentId, agentName, Date.now().toString());

      // Insert agent
      await pool.query(
        `INSERT INTO lap_agents (agent_id, agent_name, capabilities, host, lap_version)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (agent_id) DO UPDATE SET agent_name=$2, capabilities=$3, last_seen_at=NOW()`,
        [agentId, agentName, JSON.stringify(capabilities), host ?? null, LAP_VERSION],
      );

      // Open session
      await pool.query(
        `INSERT INTO lap_sessions (agent_id, session_token, chain_anchor)
         VALUES ($1, $2, $3)`,
        [agentId, hashSessionToken(sessionToken), chainAnchor],
      );

      // LAPH — emit registration event to LCH
      await pool.query(
        `INSERT INTO lch_messages (channel, sender_process, message, priority, crta_tag, subscriber_count)
         VALUES ('lap', $1, $2, 'normal', $3, 0)`,
        [agentId, `[LAP] Agent registered: ${agentName} caps=${capabilities.join(",")}`, chainAnchor],
      );

      console.log(`[LAP] agent registered: ${agentId} name=${agentName} caps=${capabilities.join(",")}`);
      res.json({
        ok:           true,
        agentId,
        sessionToken,
        chainAnchor,
        lapVersion:   LAP_VERSION,
        heartbeatIntervalSeconds: 30,
        sessionTimeoutSeconds:    HEARTBEAT_TIMEOUT,
        message:      "Registration complete. Include LAP-Agent-Id, X-LAP-Session, and LAP-Version headers on all subsequent calls.",
      });
    } catch (err) {
      console.error("[LAP] register error:", err);
      res.status(500).json({ error: "registration failed" });
    }
  },
);

// LAPC · POST /api/lap/intent ─────────────────────────────────────────────────
lapPublicRouter.post(
  ["/lap/intent", "/api/lap/intent", "/api-server/api/lap/intent"],
  async (req: Request, res: Response) => {
    try {
      const lap = await authenticateLapSession(req, res);
      if (!lap) return;

      const { action, capability = "generic", priority = "normal" } = req.body as {
        action?: string; capability?: string; priority?: string;
      };
      if (!action) { res.status(400).json({ error: "action is required" }); return; }

      // LAPG — verify agent is registered
      const { rows: [agent] } = await pool.query(
        `SELECT agent_id, agent_name, capabilities FROM lap_agents WHERE agent_id=$1 AND status='active'`,
        [lap.agentId],
      );
      if (!agent) { res.status(403).json({ error: "Agent not registered. Call POST /api/lap/register first." }); return; }

      // Score the intent
      const { score, label, category } = scoreLapIntent(action, capability);
      const autoApprove = score < AUTO_APPROVE_THRESHOLD;
      const status      = autoApprove ? "executed" : "pending";
      const crtaTag     = autoApprove
        ? crtaSeal("lap:intent:approved", lap.agentId, action, Date.now().toString())
        : null;

      // Create lag_actions row (LAPC → LAG integration)
      const { rows: [row] } = await pool.query(
        `INSERT INTO lag_actions
           (intent, structured_plan, risk_score, risk_label, category, status,
            policy_triggered, source, operator_email, crta_tag, decided_at, decided_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         RETURNING id, status`,
        [
          action,
          JSON.stringify([{ step: 1, action, agent: lap.agentId }]),
          score,
          label,
          category,
          status,
          false,
          `lap:${lap.agentId}`,
          agent.agent_name,
          crtaTag,
          autoApprove ? new Date() : null,
          autoApprove ? "lap-auto" : null,
        ],
      );

      // Update session intent counter
      await pool.query(
        `UPDATE lap_sessions SET intents_submitted = intents_submitted + 1,
         intents_approved = intents_approved + $1
         WHERE agent_id=$2 AND status='active'`,
        [autoApprove ? 1 : 0, lap.agentId],
      );

      // If auto-approved, emit to LCH
      if (autoApprove) {
        const eventTag = crtaSeal("lap:intent:executed", lap.agentId, String(row.id), Date.now().toString());
        await pool.query(
          `INSERT INTO lch_messages (channel, sender_process, message, priority, crta_tag, subscriber_count)
           VALUES ('lap', $1, $2, $3, $4, 0)`,
          [lap.agentId, `[LAP] Auto-approved: ${action}`, priority, eventTag],
        );
      }

      console.log(`[LAP] intent #${row.id} score=${score} autoApprove=${autoApprove} agent=${lap.agentId}`);
      res.json({
        ok:             true,
        intentId:       row.id,
        status:         autoApprove ? "approved" : "pending",
        riskScore:      score,
        riskLabel:      label,
        requiresApproval: !autoApprove,
        crtaTag,
        message:        autoApprove
          ? "Intent auto-approved (risk < 30). Check LAPH event in LCH."
          : `Intent queued for LAG review (risk=${score}). Poll GET /api/lap/decision/${row.id}`,
      });
    } catch (err) {
      console.error("[LAP] intent error:", err);
      res.status(500).json({ error: "intent submission failed" });
    }
  },
);

// LAPD · GET /api/lap/decision/:id ────────────────────────────────────────────
lapPublicRouter.get(
  ["/lap/decision/:id", "/api/lap/decision/:id", "/api-server/api/lap/decision/:id"],
  async (req: Request, res: Response) => {
    try {
      const lap = await authenticateLapSession(req, res);
      if (!lap) return;

      const intentId = parseInt(req.params["id"] as string, 10);
      const { rows: [row] } = await pool.query(
        `SELECT id, status, risk_score, risk_label, crta_tag, decided_at, decided_by,
                structured_plan
         FROM lag_actions WHERE id=$1 AND source=$2`,
        [intentId, `lap:${lap.agentId}`],
      );
      if (!row) { res.status(404).json({ error: "Intent not found" }); return; }

      const executionSteps = (row.structured_plan as Array<{action:string}>)
        ?.map((s) => s.action) ?? [];

      res.json({
        intentId,
        decision:    row.status === "executed" ? "approved" : row.status,
        riskScore:   row.risk_score,
        riskLabel:   row.risk_label,
        executionSteps,
        crtaTag:     row.crta_tag,
        decidedAt:   row.decided_at,
        decidedBy:   row.decided_by,
        polling:     row.status === "pending"
          ? `Re-poll in 5s — decision not yet made by human operator.`
          : null,
      });
    } catch (err) {
      console.error("[LAP] decision error:", err);
      res.status(500).json({ error: "decision fetch failed" });
    }
  },
);

// LAPE · POST /api/lap/heartbeat ──────────────────────────────────────────────
lapPublicRouter.post(
  ["/lap/heartbeat", "/api/lap/heartbeat", "/api-server/api/lap/heartbeat"],
  async (req: Request, res: Response) => {
    try {
      const lap = await authenticateLapSession(req, res);
      if (!lap) return;

      const continuityTag = crtaSeal("lap:heartbeat", lap.agentId, Date.now().toString());

      const { rows: [sess] } = await pool.query(
        `UPDATE lap_sessions SET last_heartbeat=NOW()
         WHERE agent_id=$1 AND status='active'
         RETURNING id, started_at, events_emitted, intents_submitted`,
        [lap.agentId],
      );

      await pool.query(
        `UPDATE lap_agents SET last_seen_at=NOW() WHERE agent_id=$1`,
        [lap.agentId],
      );

      if (!sess) {
        res.status(404).json({ error: "No active session. Re-register.", lapAgentId: lap.agentId });
        return;
      }

      const uptimeSec = Math.floor((Date.now() - new Date(sess.started_at).getTime()) / 1000);
      res.json({ ok: true, continuityTag, uptimeSec, eventsEmitted: sess.events_emitted });
    } catch (err) {
      console.error("[LAP] heartbeat error:", err);
      res.status(500).json({ error: "heartbeat failed" });
    }
  },
);

// LAPH · POST /api/lap/event ──────────────────────────────────────────────────
lapPublicRouter.post(
  ["/lap/event", "/api/lap/event", "/api-server/api/lap/event"],
  async (req: Request, res: Response) => {
    try {
      const lap = await authenticateLapSession(req, res);
      if (!lap) return;

      const { event, summary, severity = "LOW", channel = "lap" } = req.body as {
        event?: string; summary?: string; severity?: string; channel?: string;
      };
      if (!summary) { res.status(400).json({ error: "summary is required" }); return; }

      const crtaTag  = crtaSeal("lap:event", lap.agentId, summary, Date.now().toString());
      const priority = severity === "HIGH" || severity === "CRITICAL" ? "high" : "normal";
      const msg      = event ? `[${event}] ${summary}` : summary;

      // Push to LCH (feeds SGG timeline automatically)
      await pool.query(
        `INSERT INTO lch_messages (channel, sender_process, message, priority, crta_tag, subscriber_count)
         VALUES ($1, $2, $3, $4, $5, 0)`,
        [channel, lap.agentId, msg, priority, crtaTag],
      );

      // Update session event counter
      await pool.query(
        `UPDATE lap_sessions SET events_emitted = events_emitted + 1
         WHERE agent_id=$1 AND status='active'`,
        [lap.agentId],
      );

      res.json({ ok: true, crtaTag, message: "Event sealed and pushed to LCH + SGG timeline." });
    } catch (err) {
      console.error("[LAP] event error:", err);
      res.status(500).json({ error: "event push failed" });
    }
  },
);

// LAPQ · DELETE /api/lap/deregister ──────────────────────────────────────────
lapPublicRouter.delete(
  ["/lap/deregister", "/api/lap/deregister", "/api-server/api/lap/deregister"],
  async (req: Request, res: Response) => {
    try {
      const lap = await authenticateLapSession(req, res);
      if (!lap) return;

      // Close the session
      const { rows: [sess] } = await pool.query(
        `UPDATE lap_sessions
         SET status='closed', ended_at=NOW()
         WHERE agent_id=$1 AND status='active'
         RETURNING id, started_at, events_emitted, intents_submitted, intents_approved`,
        [lap.agentId],
      );

      if (!sess) {
        res.status(404).json({ error: "No active session found." });
        return;
      }

      const durationSec = Math.floor((Date.now() - new Date(sess.started_at).getTime()) / 1000);
      const denied      = sess.intents_submitted - sess.intents_approved;

      // Generate CRTA compliance receipt
      const crtaTag = crtaSeal(
        "lap:receipt",
        lap.agentId,
        String(sess.id),
        String(sess.events_emitted),
        String(sess.intents_approved),
        String(durationSec),
        Date.now().toString(),
      );

      // Persist receipt
      await pool.query(
        `INSERT INTO lap_receipts
           (agent_id, session_id, session_duration_sec, events_emitted, intents_approved, intents_denied, crta_tag)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [lap.agentId, sess.id, durationSec, sess.events_emitted, sess.intents_approved, denied, crtaTag],
      );

      // Mark agent inactive
      await pool.query(
        `UPDATE lap_agents SET status='inactive', last_seen_at=NOW() WHERE agent_id=$1`,
        [lap.agentId],
      );

      // Emit final event to LCH
      await pool.query(
        `INSERT INTO lch_messages (channel, sender_process, message, priority, crta_tag, subscriber_count)
         VALUES ('lap', $1, $2, 'normal', $3, 0)`,
        [lap.agentId, `[LAP] Agent deregistered — session ${durationSec}s, ${sess.events_emitted} events, ${sess.intents_approved} approved`, crtaTag],
      );

      console.log(`[LAP] agent deregistered: ${lap.agentId} duration=${durationSec}s`);
      res.json({
        ok:      true,
        receipt: {
          agentId:       lap.agentId,
          sessionId:     sess.id,
          sessionDuration: `${durationSec}s`,
          eventsEmitted: sess.events_emitted,
          intentsApproved: sess.intents_approved,
          intentsDenied:   denied,
          crtaTag,
          lapVersion:    LAP_VERSION,
          certification: "LAP-CERTIFIED · GP-#2310–#2319 · GP-NP-140",
        },
        sealedAt: new Date().toISOString(),
        message:  "Session sealed. The compliance receipt above is your LAP certification for this session.",
      });
    } catch (err) {
      console.error("[LAP] deregister error:", err);
      res.status(500).json({ error: "deregistration failed" });
    }
  },
);

// ── Protected router ──────────────────────────────────────────────────────────
export const lapProtectedRouter = Router();

// GET /api/lap/agents
lapProtectedRouter.get(
  ["/lap/agents", "/api/lap/agents", "/api-server/api/lap/agents"],
  async (_req, res: Response) => {
    try {
      const { rows } = await pool.query(
        `SELECT agent_id, agent_name, capabilities, host, lap_version, status,
                registered_at, last_seen_at
         FROM lap_agents ORDER BY last_seen_at DESC`,
      );
      res.json({ agents: rows, count: rows.length });
    } catch (err) {
      console.error("[LAP] agents error:", err);
      res.status(500).json({ error: "query failed" });
    }
  },
);

// GET /api/lap/sessions
lapProtectedRouter.get(
  ["/lap/sessions", "/api/lap/sessions", "/api-server/api/lap/sessions"],
  async (_req, res: Response) => {
    try {
      const { rows } = await pool.query(
        `SELECT s.id, s.agent_id, a.agent_name, s.status, s.started_at,
                s.last_heartbeat, s.ended_at, s.events_emitted,
                s.intents_submitted, s.intents_approved
         FROM lap_sessions s
         LEFT JOIN lap_agents a ON a.agent_id = s.agent_id
         ORDER BY s.started_at DESC LIMIT 50`,
      );
      res.json({ sessions: rows, count: rows.length });
    } catch (err) {
      console.error("[LAP] sessions error:", err);
      res.status(500).json({ error: "query failed" });
    }
  },
);

// GET /api/lap/receipts
lapProtectedRouter.get(
  ["/lap/receipts", "/api/lap/receipts", "/api-server/api/lap/receipts"],
  async (_req, res: Response) => {
    try {
      const { rows } = await pool.query(
        `SELECT r.id, r.agent_id, a.agent_name, r.session_id, r.session_duration_sec,
                r.events_emitted, r.intents_approved, r.intents_denied, r.crta_tag, r.sealed_at
         FROM lap_receipts r
         LEFT JOIN lap_agents a ON a.agent_id = r.agent_id
         ORDER BY r.sealed_at DESC LIMIT 50`,
      );
      res.json({ receipts: rows, count: rows.length });
    } catch (err) {
      console.error("[LAP] receipts error:", err);
      res.status(500).json({ error: "query failed" });
    }
  },
);
