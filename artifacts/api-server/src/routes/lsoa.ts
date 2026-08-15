/**
 * FAM-LSOA — Local Sovereign Operator Agent
 * GP-#2250–#2259 · GP-NP-134
 *
 * Production API surface for the LSOA Desktop Agent.
 * Everything claimed on the product page is backed here.
 *
 * Architecture:
 *   The desktop agent (Electron/Tauri) runs on the user's machine.
 *   It calls this API to: register its session, seal actions before
 *   executing them locally, report results, and sync evidence to the Hub.
 *   The API is the chain authority — the desktop agent is the executor.
 *
 * Route map:
 *   GET  /api/lsoa/models              — discover local AI models (Ollama/LM Studio/GPT4All)
 *   POST /api/lsoa/session             — create or refresh an agent session
 *   GET  /api/lsoa/session/:id         — get session info
 *   POST /api/lsoa/chat                — chat with audit seal (local response passthrough or cloud proxy)
 *   POST /api/lsoa/action/seal         — create pre-execution seal record (call BEFORE executing)
 *   POST /api/lsoa/action/complete     — record result + apply control mappings (call AFTER executing)
 *   GET  /api/lsoa/audit-chain         — full chain for session (newest first)
 *   GET  /api/lsoa/audit-chain/verify  — verify chain integrity, report broken links
 *   GET  /api/lsoa/audit-chain/export  — JSON export of full chain
 *   GET  /api/lsoa/compliance/cmmc     — CMMC 2.0 L2 evidence grouped by practice
 *   GET  /api/lsoa/compliance/nist     — NIST SP 800-53 evidence grouped by control
 *   GET  /api/lsoa/compliance/export   — full compliance evidence JSON
 *   POST /api/lsoa/relay/connect       — connect session to Guardian Hub relay
 *   POST /api/lsoa/relay/disconnect    — disconnect session from relay
 *   GET  /api/lsoa/relay/status        — relay connection status for session
 *   GET  /api/lsoa/white-label/:tid    — get white-label branding config for tenant
 *   PUT  /api/lsoa/white-label/:tid    — update white-label config (admin key)
 *   POST /api/lsoa/early-access        — public early-access signup
 *   GET  /api/lsoa/early-access        — list signups (admin key)
 */

import { Router, Request, Response } from "express";
import crypto from "node:crypto";
import { pool } from "@workspace/db";
import { buildPreSeal, verifyLink, sha256 } from "./lsoa-seal.js";
import {
  CMMC_CONTROLS,
  NIST_CONTROLS,
  CMMC_LABELS,
  NIST_LABELS,
  type LsoaActionType,
} from "./lsoa-controls.js";

const router = Router();

// ── Table bootstrap ──────────────────────────────────────────────────────────
// Run once at startup. All tables use IF NOT EXISTS so it is safe to re-run.

const lsoaTableReady: Promise<void> = (async () => {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS lsoa_early_access (
        id         SERIAL PRIMARY KEY,
        name       TEXT NOT NULL,
        email      TEXT UNIQUE NOT NULL,
        os         TEXT NOT NULL DEFAULT 'unknown',
        uses_ollama BOOLEAN NOT NULL DEFAULT false,
        notes      TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS lsoa_sessions (
        id                    SERIAL PRIMARY KEY,
        session_id            TEXT UNIQUE NOT NULL,
        agent_version         TEXT NOT NULL DEFAULT '1.0.0',
        model_provider        TEXT NOT NULL DEFAULT 'ollama',
        model_name            TEXT NOT NULL DEFAULT 'unknown',
        model_endpoint        TEXT NOT NULL DEFAULT 'http://localhost:11434',
        relay_connected       BOOLEAN NOT NULL DEFAULT false,
        relay_hub_url         TEXT,
        relay_token_hint      TEXT,           -- last 6 chars of relay JWT, for display only
        cloud_fallback_enabled BOOLEAN NOT NULL DEFAULT false,
        tenant_id             TEXT,
        os                    TEXT,
        agent_ip              TEXT,
        qualification_hash    TEXT,           -- hash of startup qualification receipt
        created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        last_active           TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS lsoa_audit_chain (
        id              SERIAL PRIMARY KEY,
        chain_seq       BIGINT NOT NULL,      -- monotonically increasing per session
        session_id      TEXT NOT NULL REFERENCES lsoa_sessions(session_id) ON DELETE CASCADE,
        action_id       TEXT UNIQUE NOT NULL, -- UUID assigned at seal time
        action_type     TEXT NOT NULL,        -- LsoaActionType
        instruction     TEXT NOT NULL,        -- user instruction / prompt
        model_name      TEXT,
        model_provider  TEXT,
        resolved_tool   TEXT,                 -- which tool was called
        resolved_params JSONB,                -- params passed to the tool
        seal_ts         TEXT NOT NULL DEFAULT '', -- exact ISO-8601 used in HMAC; needed for verify
        pre_seal_hash   TEXT NOT NULL,        -- HMAC of identity fields
        prior_hash      TEXT,                 -- chainHash of previous record (null = genesis)
        chain_hash      TEXT NOT NULL,        -- HMAC(preSealHash | priorHash)
        status          TEXT NOT NULL DEFAULT 'pending',
            -- pending | approved | denied | executing | executed | failed
        requires_confirm BOOLEAN NOT NULL DEFAULT false,
        user_confirmed  BOOLEAN,
        result_summary  TEXT,
        result_hash     TEXT,                 -- SHA-256 of result content
        cmmc_controls   TEXT[],
        nist_controls   TEXT[],
        tenant_id       TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        executed_at     TIMESTAMPTZ
      );

      CREATE INDEX IF NOT EXISTS lsoa_audit_chain_session_idx
        ON lsoa_audit_chain(session_id, chain_seq DESC);

      CREATE TABLE IF NOT EXISTS lsoa_white_label_configs (
        id                    SERIAL PRIMARY KEY,
        tenant_id             TEXT UNIQUE NOT NULL,
        brand_name            TEXT NOT NULL DEFAULT 'LSOA Desktop Agent',
        logo_url              TEXT,
        primary_color         TEXT NOT NULL DEFAULT '#00c8a0',
        domain                TEXT,
        support_email         TEXT,
        installer_name        TEXT NOT NULL DEFAULT 'lsoa-setup',
        config_env_path       TEXT NOT NULL DEFAULT '~/.lsoa/config.env',
        cloud_fallback_allowed BOOLEAN NOT NULL DEFAULT false,
        require_local_ai      BOOLEAN NOT NULL DEFAULT true,
        allowed_action_types  TEXT[],         -- null = all allowed
        created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    // Migration: add seal_ts to existing tables that predate this column
    await pool.query(`
      ALTER TABLE lsoa_audit_chain
        ADD COLUMN IF NOT EXISTS seal_ts TEXT NOT NULL DEFAULT '';
    `);
    console.log("[LSOA] tables ready");
  } catch (err) {
    console.error("[LSOA] table bootstrap failed:", err);
  }
})();

// ── Helpers ──────────────────────────────────────────────────────────────────

function uuid(): string {
  return crypto.randomUUID();
}

function requireSession(req: Request, res: Response): string | null {
  const sid = req.headers["x-lsoa-session-id"];
  if (!sid || typeof sid !== "string" || sid.length < 10) {
    res.status(400).json({
      error: "x-lsoa-session-id header required",
      hint: "Create a session first with POST /api/lsoa/session",
    });
    return null;
  }
  return sid;
}

function adminOnly(req: Request, res: Response): boolean {
  const key = req.headers["x-admin-key"];
  if (!key || key !== process.env.ADMIN_KEY) {
    res.status(403).json({ error: "admin key required" });
    return false;
  }
  return true;
}

async function getLastChainHash(sessionId: string): Promise<{ hash: string | null; seq: number }> {
  const r = await pool.query(
    `SELECT chain_hash, chain_seq FROM lsoa_audit_chain
     WHERE session_id = $1
     ORDER BY chain_seq DESC LIMIT 1`,
    [sessionId],
  );
  if (r.rowCount === 0) return { hash: null, seq: 0 };
  return { hash: r.rows[0].chain_hash as string, seq: Number(r.rows[0].chain_seq) };
}

/** Try to reach a local AI endpoint. Returns true if reachable. */
async function probeEndpoint(url: string, timeoutMs = 1500): Promise<boolean> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    const res = await fetch(url, { signal: ctrl.signal, method: "GET" });
    clearTimeout(t);
    return res.ok || res.status < 500;
  } catch {
    return false;
  }
}

// ── GET /api/lsoa/models ─────────────────────────────────────────────────────
// Probe well-known local AI endpoints and report what is reachable.
// This is designed to be called from the LSOA desktop agent on the user's
// local machine (where the API server is also running in local-hub mode).
// In cloud deployment it will return empty — that is correct and honest.

router.get(
  "/lsoa/models",
  async (_req: Request, res: Response) => {
    const candidates = [
      {
        provider: "ollama",
        name: "Ollama",
        baseUrl: "http://localhost:11434",
        modelsEndpoint: "http://localhost:11434/api/tags",
        chatEndpoint: "http://localhost:11434/api/chat",
        description: "Run Llama 3, Mistral, Phi-4, Qwen, Gemma and more locally",
        installUrl: "https://ollama.ai",
      },
      {
        provider: "lmstudio",
        name: "LM Studio",
        baseUrl: "http://localhost:1234",
        modelsEndpoint: "http://localhost:1234/v1/models",
        chatEndpoint: "http://localhost:1234/v1/chat/completions",
        description: "Run any GGUF model from Hugging Face with a GUI",
        installUrl: "https://lmstudio.ai",
      },
      {
        provider: "gpt4all",
        name: "GPT4All",
        baseUrl: "http://localhost:4891",
        modelsEndpoint: "http://localhost:4891/v1/models",
        chatEndpoint: "http://localhost:4891/v1/chat/completions",
        description: "Falcon, MPT, Wizard and other open models",
        installUrl: "https://gpt4all.io",
      },
    ];

    const results = await Promise.all(
      candidates.map(async (c) => {
        const reachable = await probeEndpoint(c.modelsEndpoint);
        let models: string[] = [];
        if (reachable) {
          try {
            const ctrl = new AbortController();
            const t = setTimeout(() => ctrl.abort(), 2000);
            const r = await fetch(c.modelsEndpoint, { signal: ctrl.signal });
            clearTimeout(t);
            if (r.ok) {
              const data = await r.json() as Record<string, unknown>;
              // Ollama returns { models: [{ name }] }, OpenAI-compat returns { data: [{ id }] }
              if (Array.isArray(data.models)) {
                models = (data.models as { name: string }[]).map(m => m.name);
              } else if (Array.isArray(data.data)) {
                models = (data.data as { id: string }[]).map(m => m.id);
              }
            }
          } catch { /* not fatal */ }
        }
        return { ...c, reachable, models, modelsEndpoint: undefined };
      }),
    );

    const anyReachable = results.some(r => r.reachable);
    res.json({
      providers: results,
      anyReachable,
      cloudFallback: {
        available: true,
        providers: ["openai", "anthropic", "gemini"],
        note: "Cloud AI is never used by default. Enable it explicitly in your session config.",
      },
      deploymentNote: anyReachable
        ? "Local AI detected — running in local-hub mode"
        : "No local AI detected on this host. In LSOA desktop-agent mode, the agent probes your own machine, not the cloud server.",
    });
  },
);

// ── POST /api/lsoa/session ───────────────────────────────────────────────────
// Create or refresh an agent session. Returns the session_id.
// The desktop agent should call this at startup and persist the session_id.

router.post(
  "/lsoa/session",
  async (req: Request, res: Response) => {
    await lsoaTableReady;
    try {
      const {
        sessionId,
        agentVersion = "1.0.0",
        modelProvider = "ollama",
        modelName = "unknown",
        modelEndpoint = "http://localhost:11434",
        cloudFallbackEnabled = false,
        tenantId,
        os: agentOs,
        qualificationHash,
      } = req.body as {
        sessionId?: string;
        agentVersion?: string;
        modelProvider?: string;
        modelName?: string;
        modelEndpoint?: string;
        cloudFallbackEnabled?: boolean;
        tenantId?: string;
        os?: string;
        qualificationHash?: string;
      };

      const sid = sessionId ?? uuid();
      const agentIp = req.ip ?? null;

      await pool.query(
        `INSERT INTO lsoa_sessions
           (session_id, agent_version, model_provider, model_name, model_endpoint,
            cloud_fallback_enabled, tenant_id, os, agent_ip, qualification_hash, last_active)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NOW())
         ON CONFLICT (session_id) DO UPDATE SET
           agent_version         = EXCLUDED.agent_version,
           model_provider        = EXCLUDED.model_provider,
           model_name            = EXCLUDED.model_name,
           model_endpoint        = EXCLUDED.model_endpoint,
           cloud_fallback_enabled= EXCLUDED.cloud_fallback_enabled,
           tenant_id             = COALESCE(EXCLUDED.tenant_id, lsoa_sessions.tenant_id),
           os                    = COALESCE(EXCLUDED.os, lsoa_sessions.os),
           agent_ip              = EXCLUDED.agent_ip,
           qualification_hash    = COALESCE(EXCLUDED.qualification_hash, lsoa_sessions.qualification_hash),
           last_active           = NOW()`,
        [sid, agentVersion, modelProvider, modelName, modelEndpoint,
         cloudFallbackEnabled, tenantId ?? null, agentOs ?? null, agentIp, qualificationHash ?? null],
      );

      const r = await pool.query(
        `SELECT * FROM lsoa_sessions WHERE session_id = $1`, [sid],
      );

      res.json({ ok: true, session: r.rows[0] });
    } catch (err) {
      console.error("[LSOA] session error:", err);
      res.status(500).json({ error: "session creation failed" });
    }
  },
);

// ── GET /api/lsoa/session/:id ────────────────────────────────────────────────

router.get(
  "/lsoa/session/:id",
  async (req: Request, res: Response) => {
    await lsoaTableReady;
    try {
      const r = await pool.query(
        `SELECT s.*,
                (SELECT COUNT(*) FROM lsoa_audit_chain WHERE session_id = s.session_id) AS total_actions,
                (SELECT COUNT(*) FROM lsoa_audit_chain WHERE session_id = s.session_id AND status = 'executed') AS completed_actions
         FROM lsoa_sessions s WHERE s.session_id = $1`,
        [req.params.id],
      );
      if (r.rowCount === 0) {
        res.status(404).json({ error: "session not found" });
        return;
      }
      res.json({ session: r.rows[0] });
    } catch (err) {
      res.status(500).json({ error: "query failed" });
    }
  },
);

// ── POST /api/lsoa/chat ──────────────────────────────────────────────────────
// Seal a chat interaction.
//
// Design: the desktop agent runs inference locally and passes the result here.
// The server seals it into the audit chain. If cloud_fallback_enabled is true
// and no local response is provided, the server proxies to OpenAI.

router.post(
  "/lsoa/chat",
  async (req: Request, res: Response) => {
    await lsoaTableReady;
    const sessionId = requireSession(req, res);
    if (!sessionId) return;

    try {
      const {
        instruction,
        localResponse,   // desktop agent provides this when running local model
        modelName,
        modelProvider,
        tenantId,
      } = req.body as {
        instruction?: string;
        localResponse?: string;
        modelName?: string;
        modelProvider?: string;
        tenantId?: string;
      };

      if (!instruction || typeof instruction !== "string" || !instruction.trim()) {
        res.status(400).json({ error: "instruction is required" });
        return;
      }

      // Verify session exists
      const sessR = await pool.query(
        `SELECT session_id, cloud_fallback_enabled, model_name, model_provider
         FROM lsoa_sessions WHERE session_id = $1`,
        [sessionId],
      );
      if (sessR.rowCount === 0) {
        res.status(404).json({ error: "session not found — call POST /api/lsoa/session first" });
        return;
      }
      const sess = sessR.rows[0];

      let response = localResponse;
      let usedProvider = modelProvider ?? sess.model_provider;
      let usedModel = modelName ?? sess.model_name;

      // If no local response provided, attempt cloud fallback if permitted
      if (!response) {
        if (!sess.cloud_fallback_enabled) {
          res.status(422).json({
            error: "No local response provided and cloud fallback is disabled for this session",
            hint: "The desktop agent should provide localResponse when running a local model. Enable cloud_fallback_enabled in the session to allow server-side cloud inference.",
          });
          return;
        }

        // Cloud proxy via OpenAI integration
        try {
          const openaiUrl = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL ?? "https://api.openai.com/v1";
          const openaiKey = process.env.AI_INTEGRATIONS_OPENAI_API_KEY ?? "";
          const completion = await fetch(`${openaiUrl}/chat/completions`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${openaiKey}`,
            },
            body: JSON.stringify({
              model: "gpt-4o-mini",
              messages: [{ role: "user", content: instruction }],
              max_tokens: 2000,
            }),
          });
          if (!completion.ok) {
            res.status(502).json({ error: "cloud AI proxy failed", status: completion.status });
            return;
          }
          const data = await completion.json() as {
            choices: { message: { content: string } }[];
            model?: string;
          };
          response = data.choices?.[0]?.message?.content ?? "";
          usedProvider = "openai";
          usedModel = data.model ?? "gpt-4o-mini";
        } catch (err) {
          res.status(502).json({ error: "cloud AI request failed" });
          return;
        }
      }

      // Build seal
      const actionId = uuid();
      const now = new Date().toISOString();
      const { hash: priorHash, seq } = await getLastChainHash(sessionId);
      const { preSealHash, chainHash } = buildPreSeal({
        actionId,
        sessionId,
        actionType: "chat",
        instruction: instruction.trim(),
        timestamp: now,
        priorHash,
      });
      const resultHash = sha256(response);
      const cmmcControls = CMMC_CONTROLS["chat"];
      const nistControls = NIST_CONTROLS["chat"];

      await pool.query(
        `INSERT INTO lsoa_audit_chain
           (chain_seq, session_id, action_id, action_type, instruction,
            model_name, model_provider, resolved_tool, resolved_params,
            seal_ts, pre_seal_hash, prior_hash, chain_hash, status,
            requires_confirm, user_confirmed, result_summary, result_hash,
            cmmc_controls, nist_controls, tenant_id, executed_at)
         VALUES ($1,$2,$3,'chat',$4,$5,$6,'chat_completion',$7,$8,$9,$10,$11,'executed',
                 false,true,$12,$13,$14,$15,$16,NOW())`,
        [
          seq + 1, sessionId, actionId, instruction.trim(),
          usedModel, usedProvider,
          JSON.stringify({ prompt: instruction.slice(0, 500) }),
          now, preSealHash, priorHash, chainHash,
          response.slice(0, 1000),
          resultHash,
          cmmcControls, nistControls,
          tenantId ?? null,
        ],
      );

      // Bump session last_active
      await pool.query(
        `UPDATE lsoa_sessions SET last_active = NOW() WHERE session_id = $1`,
        [sessionId],
      );

      res.json({
        ok: true,
        response,
        audit: {
          actionId,
          chainHash,
          chainSeq: seq + 1,
          preSealHash,
          sealedAt: now,
          modelProvider: usedProvider,
          modelName: usedModel,
          cmmcControls,
          nistControls,
        },
      });
    } catch (err) {
      console.error("[LSOA] chat error:", err);
      res.status(500).json({ error: "chat failed" });
    }
  },
);

// ── POST /api/lsoa/action/seal ───────────────────────────────────────────────
// Create a pre-execution seal record BEFORE the desktop agent executes an action.
// The client MUST call this and receive back a chainHash before proceeding.
// Destructive actions (file_write, script, email) require user confirmation.

const REQUIRES_CONFIRM: Set<string> = new Set(["file_write", "email", "script", "key_access"]);

router.post(
  "/lsoa/action/seal",
  async (req: Request, res: Response) => {
    await lsoaTableReady;
    const sessionId = requireSession(req, res);
    if (!sessionId) return;

    try {
      const {
        actionType,
        instruction,
        resolvedTool,
        resolvedParams,
        tenantId,
      } = req.body as {
        actionType?: string;
        instruction?: string;
        resolvedTool?: string;
        resolvedParams?: Record<string, unknown>;
        tenantId?: string;
      };

      if (!actionType || !instruction) {
        res.status(400).json({ error: "actionType and instruction are required" });
        return;
      }

      const validTypes: LsoaActionType[] = [
        "chat","file_read","file_write","email","script","zap","mcp",
        "pi_scan","key_access","m365_read","m365_write","network_scan","model_inference","other",
      ];
      const cleanType: LsoaActionType = validTypes.includes(actionType as LsoaActionType)
        ? (actionType as LsoaActionType)
        : "other";

      // Verify session
      const sessR = await pool.query(
        `SELECT session_id FROM lsoa_sessions WHERE session_id = $1`, [sessionId],
      );
      if (sessR.rowCount === 0) {
        res.status(404).json({ error: "session not found" });
        return;
      }

      const actionId = uuid();
      const now = new Date().toISOString();
      const { hash: priorHash, seq } = await getLastChainHash(sessionId);
      const { preSealHash, chainHash } = buildPreSeal({
        actionId,
        sessionId,
        actionType: cleanType,
        instruction: instruction.trim(),
        timestamp: now,
        priorHash,
      });

      const requiresConfirm = REQUIRES_CONFIRM.has(cleanType);

      await pool.query(
        `INSERT INTO lsoa_audit_chain
           (chain_seq, session_id, action_id, action_type, instruction,
            resolved_tool, resolved_params, seal_ts, pre_seal_hash, prior_hash, chain_hash,
            status, requires_confirm, tenant_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'pending',$12,$13)`,
        [
          seq + 1, sessionId, actionId, cleanType, instruction.trim(),
          resolvedTool ?? null,
          resolvedParams ? JSON.stringify(resolvedParams) : null,
          now, preSealHash, priorHash, chainHash,
          requiresConfirm, tenantId ?? null,
        ],
      );

      await pool.query(
        `UPDATE lsoa_sessions SET last_active = NOW() WHERE session_id = $1`, [sessionId],
      );

      res.json({
        ok: true,
        actionId,
        chainHash,
        chainSeq: seq + 1,
        sealedAt: now,
        requiresConfirm,
        status: "pending",
        message: requiresConfirm
          ? "This action requires user confirmation before executing. Call action/complete with userConfirmed=true once the user approves."
          : "Seal created. Proceed with execution, then call action/complete.",
      });
    } catch (err) {
      console.error("[LSOA] action/seal error:", err);
      res.status(500).json({ error: "seal failed" });
    }
  },
);

// ── POST /api/lsoa/action/complete ───────────────────────────────────────────
// Record the result of an action AFTER the desktop agent has executed it.
// Applies CMMC and NIST control mappings to the record.

router.post(
  "/lsoa/action/complete",
  async (req: Request, res: Response) => {
    await lsoaTableReady;
    const sessionId = requireSession(req, res);
    if (!sessionId) return;

    try {
      const {
        actionId,
        status = "executed",
        resultSummary,
        resultContent,  // raw content — hashed, not stored
        userConfirmed,
        modelName,
        modelProvider,
      } = req.body as {
        actionId?: string;
        status?: string;
        resultSummary?: string;
        resultContent?: string;
        userConfirmed?: boolean;
        modelName?: string;
        modelProvider?: string;
      };

      if (!actionId) {
        res.status(400).json({ error: "actionId is required" });
        return;
      }

      const validStatuses = ["executed", "failed", "denied"];
      const cleanStatus = validStatuses.includes(status) ? status : "executed";

      const existing = await pool.query(
        `SELECT action_id, action_type, requires_confirm, status
         FROM lsoa_audit_chain
         WHERE action_id = $1 AND session_id = $2`,
        [actionId, sessionId],
      );
      if (existing.rowCount === 0) {
        res.status(404).json({ error: "action not found in this session" });
        return;
      }
      const rec = existing.rows[0];
      if (rec.status !== "pending") {
        res.status(409).json({ error: `action already in status: ${rec.status}` });
        return;
      }
      if (rec.requires_confirm && userConfirmed !== true) {
        res.status(422).json({
          error: "This action requires user confirmation. Pass userConfirmed: true.",
        });
        return;
      }

      const actionType = rec.action_type as LsoaActionType;
      const cmmcControls = CMMC_CONTROLS[actionType] ?? CMMC_CONTROLS["other"];
      const nistControls = NIST_CONTROLS[actionType] ?? NIST_CONTROLS["other"];
      const resultHash = resultContent ? sha256(resultContent) : null;

      await pool.query(
        `UPDATE lsoa_audit_chain SET
           status          = $1,
           result_summary  = $2,
           result_hash     = $3,
           user_confirmed  = $4,
           model_name      = COALESCE($5, model_name),
           model_provider  = COALESCE($6, model_provider),
           cmmc_controls   = $7,
           nist_controls   = $8,
           executed_at     = NOW()
         WHERE action_id = $9`,
        [
          cleanStatus,
          resultSummary ? resultSummary.slice(0, 2000) : null,
          resultHash,
          userConfirmed ?? false,
          modelName ?? null,
          modelProvider ?? null,
          cmmcControls,
          nistControls,
          actionId,
        ],
      );

      res.json({
        ok: true,
        actionId,
        status: cleanStatus,
        cmmcControls,
        nistControls,
        resultHash,
        completedAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error("[LSOA] action/complete error:", err);
      res.status(500).json({ error: "complete failed" });
    }
  },
);

// ── GET /api/lsoa/audit-chain ────────────────────────────────────────────────

router.get(
  "/lsoa/audit-chain",
  async (req: Request, res: Response) => {
    await lsoaTableReady;
    const sessionId = requireSession(req, res);
    if (!sessionId) return;
    try {
      const limit = Math.min(Number(req.query.limit) || 100, 500);
      const offset = Number(req.query.offset) || 0;
      const r = await pool.query(
        `SELECT * FROM lsoa_audit_chain
         WHERE session_id = $1
         ORDER BY chain_seq DESC
         LIMIT $2 OFFSET $3`,
        [sessionId, limit, offset],
      );
      const countR = await pool.query(
        `SELECT COUNT(*) FROM lsoa_audit_chain WHERE session_id = $1`, [sessionId],
      );
      res.json({
        actions: r.rows,
        total: Number(countR.rows[0].count),
        limit,
        offset,
      });
    } catch (err) {
      res.status(500).json({ error: "query failed" });
    }
  },
);

// ── GET /api/lsoa/audit-chain/verify ────────────────────────────────────────
// Re-derive every seal in the chain and report broken links.

router.get(
  "/lsoa/audit-chain/verify",
  async (req: Request, res: Response) => {
    await lsoaTableReady;
    const sessionId = requireSession(req, res);
    if (!sessionId) return;
    try {
      const r = await pool.query(
        `SELECT action_id, action_type, instruction, seal_ts, pre_seal_hash, prior_hash,
                chain_hash, chain_seq
         FROM lsoa_audit_chain
         WHERE session_id = $1
         ORDER BY chain_seq ASC`,
        [sessionId],
      );

      const results: { seq: number; actionId: string; valid: boolean; reason?: string }[] = [];
      let prevHash: string | null = null;

      for (const row of r.rows) {
        // Use the stored seal_ts (exact ISO string used at seal time) so the HMAC re-derives
        // identically. Fallback to empty string for records created before seal_ts was added.
        const sealTs: string = (row.seal_ts as string) || "";
        const valid = verifyLink({
          actionId:          row.action_id,
          sessionId,
          actionType:        row.action_type,
          instruction:       row.instruction,
          timestamp:         sealTs,
          priorHash:         row.prior_hash,
          storedPreSealHash: row.pre_seal_hash,
          storedChainHash:   row.chain_hash,
        });
        const chainLinksCorrectly = row.prior_hash === prevHash;
        results.push({
          seq: Number(row.chain_seq),
          actionId: row.action_id,
          valid: valid && chainLinksCorrectly,
          reason: !valid
            ? "seal hash mismatch"
            : !chainLinksCorrectly
              ? "chain link broken — prior_hash mismatch"
              : undefined,
        });
        prevHash = row.chain_hash as string;
      }

      const broken = results.filter(r => !r.valid);
      res.json({
        sessionId,
        totalRecords: results.length,
        valid: broken.length === 0,
        brokenLinks: broken,
        results,
      });
    } catch (err) {
      res.status(500).json({ error: "verification failed" });
    }
  },
);

// ── GET /api/lsoa/audit-chain/export ────────────────────────────────────────

router.get(
  "/lsoa/audit-chain/export",
  async (req: Request, res: Response) => {
    await lsoaTableReady;
    const sessionId = requireSession(req, res);
    if (!sessionId) return;
    try {
      const [chainR, sessR] = await Promise.all([
        pool.query(
          `SELECT * FROM lsoa_audit_chain WHERE session_id = $1 ORDER BY chain_seq ASC`,
          [sessionId],
        ),
        pool.query(`SELECT * FROM lsoa_sessions WHERE session_id = $1`, [sessionId]),
      ]);
      const exportDoc = {
        exportedAt: new Date().toISOString(),
        exportFormat: "LSOA-CHAIN-v1",
        session: sessR.rows[0] ?? null,
        chain: chainR.rows,
        chainLength: chainR.rowCount,
        genesisMarker: "LSOA-GENESIS",
        verifyEndpoint: `/api/lsoa/audit-chain/verify`,
      };
      res.setHeader("Content-Disposition", `attachment; filename="lsoa-audit-chain-${sessionId.slice(0,8)}.json"`);
      res.json(exportDoc);
    } catch (err) {
      res.status(500).json({ error: "export failed" });
    }
  },
);

// ── GET /api/lsoa/compliance/cmmc ────────────────────────────────────────────
// Evidence grouped by CMMC 2.0 Level 2 practice.

router.get(
  "/lsoa/compliance/cmmc",
  async (req: Request, res: Response) => {
    await lsoaTableReady;
    const sessionId = requireSession(req, res);
    if (!sessionId) return;
    try {
      const r = await pool.query(
        `SELECT action_id, action_type, instruction, cmmc_controls, status,
                result_summary, chain_hash, created_at, executed_at
         FROM lsoa_audit_chain
         WHERE session_id = $1 AND status = 'executed' AND cmmc_controls IS NOT NULL
         ORDER BY chain_seq ASC`,
        [sessionId],
      );

      // Group by control
      const byControl: Record<string, {
        control: string;
        label: string;
        evidenceCount: number;
        evidence: unknown[];
      }> = {};

      for (const row of r.rows) {
        const controls = row.cmmc_controls as string[];
        for (const ctrl of controls) {
          if (!byControl[ctrl]) {
            byControl[ctrl] = {
              control: ctrl,
              label: CMMC_LABELS[ctrl] ?? ctrl,
              evidenceCount: 0,
              evidence: [],
            };
          }
          byControl[ctrl].evidenceCount++;
          byControl[ctrl].evidence.push({
            actionId: row.action_id,
            actionType: row.action_type,
            instruction: row.instruction,
            status: row.status,
            resultSummary: row.result_summary,
            chainHash: row.chain_hash,
            occurredAt: row.executed_at ?? row.created_at,
          });
        }
      }

      const practices = Object.values(byControl).sort((a, b) =>
        a.control.localeCompare(b.control),
      );

      res.json({
        sessionId,
        framework: "CMMC 2.0 Level 2",
        totalEvidenceRecords: r.rowCount,
        practicesCovered: practices.length,
        practices,
        exportedAt: new Date().toISOString(),
      });
    } catch (err) {
      res.status(500).json({ error: "compliance query failed" });
    }
  },
);

// ── GET /api/lsoa/compliance/nist ────────────────────────────────────────────

router.get(
  "/lsoa/compliance/nist",
  async (req: Request, res: Response) => {
    await lsoaTableReady;
    const sessionId = requireSession(req, res);
    if (!sessionId) return;
    try {
      const r = await pool.query(
        `SELECT action_id, action_type, instruction, nist_controls, status,
                result_summary, chain_hash, created_at, executed_at
         FROM lsoa_audit_chain
         WHERE session_id = $1 AND status = 'executed' AND nist_controls IS NOT NULL
         ORDER BY chain_seq ASC`,
        [sessionId],
      );

      const byControl: Record<string, {
        control: string;
        label: string;
        evidenceCount: number;
        evidence: unknown[];
      }> = {};

      for (const row of r.rows) {
        const controls = row.nist_controls as string[];
        for (const ctrl of controls) {
          if (!byControl[ctrl]) {
            byControl[ctrl] = {
              control: ctrl,
              label: NIST_LABELS[ctrl] ?? ctrl,
              evidenceCount: 0,
              evidence: [],
            };
          }
          byControl[ctrl].evidenceCount++;
          byControl[ctrl].evidence.push({
            actionId: row.action_id,
            actionType: row.action_type,
            instruction: row.instruction,
            status: row.status,
            resultSummary: row.result_summary,
            chainHash: row.chain_hash,
            occurredAt: row.executed_at ?? row.created_at,
          });
        }
      }

      const controls = Object.values(byControl).sort((a, b) =>
        a.control.localeCompare(b.control),
      );

      res.json({
        sessionId,
        framework: "NIST SP 800-53 Rev 5",
        totalEvidenceRecords: r.rowCount,
        controlsCovered: controls.length,
        controls,
        exportedAt: new Date().toISOString(),
      });
    } catch (err) {
      res.status(500).json({ error: "nist query failed" });
    }
  },
);

// ── GET /api/lsoa/compliance/export ─────────────────────────────────────────
// Export all evidence — both frameworks — as a single JSON package.

router.get(
  "/lsoa/compliance/export",
  async (req: Request, res: Response) => {
    await lsoaTableReady;
    const sessionId = requireSession(req, res);
    if (!sessionId) return;
    try {
      const [chainR, sessR] = await Promise.all([
        pool.query(
          `SELECT * FROM lsoa_audit_chain
           WHERE session_id = $1 AND status = 'executed'
           ORDER BY chain_seq ASC`,
          [sessionId],
        ),
        pool.query(`SELECT * FROM lsoa_sessions WHERE session_id = $1`, [sessionId]),
      ]);

      res.setHeader(
        "Content-Disposition",
        `attachment; filename="lsoa-compliance-export-${sessionId.slice(0,8)}.json"`,
      );
      res.json({
        exportedAt: new Date().toISOString(),
        exportFormat: "LSOA-COMPLIANCE-v1",
        frameworks: ["CMMC 2.0 Level 2", "NIST SP 800-53 Rev 5"],
        session: sessR.rows[0] ?? null,
        evidence: chainR.rows,
        totalRecords: chainR.rowCount,
        note: "Each evidence record includes action_id, pre_seal_hash, chain_hash, cmmc_controls, and nist_controls for verification.",
      });
    } catch (err) {
      res.status(500).json({ error: "export failed" });
    }
  },
);

// ── POST /api/lsoa/relay/connect ─────────────────────────────────────────────

router.post(
  "/lsoa/relay/connect",
  async (req: Request, res: Response) => {
    await lsoaTableReady;
    const sessionId = requireSession(req, res);
    if (!sessionId) return;
    try {
      const { hubUrl, relayToken } = req.body as {
        hubUrl?: string;
        relayToken?: string;
      };
      if (!hubUrl || !relayToken) {
        res.status(400).json({ error: "hubUrl and relayToken are required" });
        return;
      }
      const tokenHint = relayToken.slice(-6);
      await pool.query(
        `UPDATE lsoa_sessions SET
           relay_connected  = true,
           relay_hub_url    = $1,
           relay_token_hint = $2,
           last_active      = NOW()
         WHERE session_id = $3`,
        [hubUrl, tokenHint, sessionId],
      );
      console.log(`[LSOA] relay connected: session=${sessionId.slice(0,8)} hub=${hubUrl}`);
      res.json({
        ok: true,
        relayConnected: true,
        hubUrl,
        tokenHint,
        note: "Hub relay is now active. Audit evidence will be synced to your Guardian Hub dashboard.",
      });
    } catch (err) {
      res.status(500).json({ error: "relay connect failed" });
    }
  },
);

// ── POST /api/lsoa/relay/disconnect ──────────────────────────────────────────

router.post(
  "/lsoa/relay/disconnect",
  async (req: Request, res: Response) => {
    await lsoaTableReady;
    const sessionId = requireSession(req, res);
    if (!sessionId) return;
    try {
      await pool.query(
        `UPDATE lsoa_sessions SET
           relay_connected  = false,
           relay_hub_url    = NULL,
           relay_token_hint = NULL,
           last_active      = NOW()
         WHERE session_id = $1`,
        [sessionId],
      );
      res.json({ ok: true, relayConnected: false });
    } catch (err) {
      res.status(500).json({ error: "relay disconnect failed" });
    }
  },
);

// ── GET /api/lsoa/relay/status ───────────────────────────────────────────────

router.get(
  "/lsoa/relay/status",
  async (req: Request, res: Response) => {
    await lsoaTableReady;
    const sessionId = requireSession(req, res);
    if (!sessionId) return;
    try {
      const r = await pool.query(
        `SELECT relay_connected, relay_hub_url, relay_token_hint
         FROM lsoa_sessions WHERE session_id = $1`,
        [sessionId],
      );
      if (r.rowCount === 0) {
        res.status(404).json({ error: "session not found" });
        return;
      }
      const { relay_connected, relay_hub_url, relay_token_hint } = r.rows[0];
      res.json({
        relayConnected: relay_connected,
        hubUrl: relay_hub_url ?? null,
        tokenHint: relay_token_hint ?? null,
      });
    } catch (err) {
      res.status(500).json({ error: "status query failed" });
    }
  },
);

// ── GET /api/lsoa/white-label/:tenantId ─────────────────────────────────────

router.get(
  "/lsoa/white-label/:tid",
  async (req: Request, res: Response) => {
    await lsoaTableReady;
    try {
      const r = await pool.query(
        `SELECT * FROM lsoa_white_label_configs WHERE tenant_id = $1`,
        [req.params.tid],
      );
      if (r.rowCount === 0) {
        // Return defaults — white-label config is optional
        res.json({
          tenantId: req.params.tid,
          brandName: "LSOA Desktop Agent",
          logoUrl: null,
          primaryColor: "#00c8a0",
          domain: null,
          supportEmail: null,
          installerName: "lsoa-setup",
          configEnvPath: "~/.lsoa/config.env",
          cloudFallbackAllowed: false,
          requireLocalAi: true,
          allowedActionTypes: null,
          isDefault: true,
        });
        return;
      }
      res.json({ ...r.rows[0], isDefault: false });
    } catch (err) {
      res.status(500).json({ error: "query failed" });
    }
  },
);

// ── PUT /api/lsoa/white-label/:tenantId ─────────────────────────────────────

router.put(
  "/lsoa/white-label/:tid",
  async (req: Request, res: Response) => {
    await lsoaTableReady;
    if (!adminOnly(req, res)) return;
    try {
      const tid = req.params.tid;
      const {
        brandName,
        logoUrl,
        primaryColor,
        domain,
        supportEmail,
        installerName,
        configEnvPath,
        cloudFallbackAllowed,
        requireLocalAi,
        allowedActionTypes,
      } = req.body as {
        brandName?: string;
        logoUrl?: string;
        primaryColor?: string;
        domain?: string;
        supportEmail?: string;
        installerName?: string;
        configEnvPath?: string;
        cloudFallbackAllowed?: boolean;
        requireLocalAi?: boolean;
        allowedActionTypes?: string[];
      };

      await pool.query(
        `INSERT INTO lsoa_white_label_configs
           (tenant_id, brand_name, logo_url, primary_color, domain, support_email,
            installer_name, config_env_path, cloud_fallback_allowed, require_local_ai,
            allowed_action_types)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         ON CONFLICT (tenant_id) DO UPDATE SET
           brand_name            = COALESCE($2, lsoa_white_label_configs.brand_name),
           logo_url              = COALESCE($3, lsoa_white_label_configs.logo_url),
           primary_color         = COALESCE($4, lsoa_white_label_configs.primary_color),
           domain                = COALESCE($5, lsoa_white_label_configs.domain),
           support_email         = COALESCE($6, lsoa_white_label_configs.support_email),
           installer_name        = COALESCE($7, lsoa_white_label_configs.installer_name),
           config_env_path       = COALESCE($8, lsoa_white_label_configs.config_env_path),
           cloud_fallback_allowed= COALESCE($9, lsoa_white_label_configs.cloud_fallback_allowed),
           require_local_ai      = COALESCE($10, lsoa_white_label_configs.require_local_ai),
           allowed_action_types  = COALESCE($11, lsoa_white_label_configs.allowed_action_types),
           updated_at            = NOW()`,
        [
          tid,
          brandName ?? "LSOA Desktop Agent",
          logoUrl ?? null,
          primaryColor ?? "#00c8a0",
          domain ?? null,
          supportEmail ?? null,
          installerName ?? "lsoa-setup",
          configEnvPath ?? "~/.lsoa/config.env",
          cloudFallbackAllowed ?? false,
          requireLocalAi ?? true,
          allowedActionTypes ?? null,
        ],
      );

      const r = await pool.query(
        `SELECT * FROM lsoa_white_label_configs WHERE tenant_id = $1`, [tid],
      );
      res.json({ ok: true, config: r.rows[0] });
    } catch (err) {
      res.status(500).json({ error: "update failed" });
    }
  },
);

// ── POST /api/lsoa/early-access ─────────────────────────────────────────────

router.post(
  "/lsoa/early-access",
  async (req: Request, res: Response) => {
    await lsoaTableReady;
    try {
      const { name, email, os, usesOllama, notes, launchEmail } = req.body as {
        name?: unknown;
        email?: unknown;
        os?: unknown;
        usesOllama?: unknown;
        notes?: unknown;
        launchEmail?: unknown;
      };

      // Support the lightweight "launch to hub" form that only sends email
      const resolvedEmail = email ?? launchEmail;
      const resolvedName = name ?? (typeof resolvedEmail === "string" ? resolvedEmail.split("@")[0] : undefined);

      if (!resolvedName || typeof resolvedName !== "string" || resolvedName.trim().length < 1) {
        res.status(400).json({ error: "name is required" });
        return;
      }
      if (!resolvedEmail || typeof resolvedEmail !== "string" || !resolvedEmail.includes("@")) {
        res.status(400).json({ error: "valid email is required" });
        return;
      }

      const allowedOs = ["windows", "macos", "linux"];
      const cleanOs = typeof os === "string" && allowedOs.includes(os) ? os : "unknown";
      const cleanOllama = Boolean(usesOllama);
      const cleanNotes = typeof notes === "string" ? notes.slice(0, 2000) : null;

      await pool.query(
        `INSERT INTO lsoa_early_access (name, email, os, uses_ollama, notes)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (email) DO UPDATE SET
           name        = EXCLUDED.name,
           os          = CASE WHEN EXCLUDED.os = 'unknown' THEN lsoa_early_access.os ELSE EXCLUDED.os END,
           uses_ollama = EXCLUDED.uses_ollama,
           notes       = COALESCE(EXCLUDED.notes, lsoa_early_access.notes),
           updated_at  = NOW()`,
        [resolvedName.trim(), resolvedEmail.trim().toLowerCase(), cleanOs, cleanOllama, cleanNotes],
      );

      console.log(`[LSOA] early-access: ${resolvedEmail.trim().toLowerCase()} os=${cleanOs}`);
      res.json({ ok: true });
    } catch (err) {
      console.error("[LSOA] early-access insert error:", err);
      res.status(500).json({ error: "failed to save signup" });
    }
  },
);

// ── GET /api/lsoa/early-access ───────────────────────────────────────────────

router.get(
  "/lsoa/early-access",
  async (req: Request, res: Response) => {
    if (!adminOnly(req, res)) return;
    await lsoaTableReady;
    try {
      const result = await pool.query(
        `SELECT id, name, email, os, uses_ollama, notes, created_at, updated_at
         FROM lsoa_early_access ORDER BY created_at DESC LIMIT 500`,
      );
      res.json({ signups: result.rows, total: result.rowCount });
    } catch (err) {
      res.status(500).json({ error: "query failed" });
    }
  },
);

export default router;
