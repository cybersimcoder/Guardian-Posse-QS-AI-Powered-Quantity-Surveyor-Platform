import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
import { LSOA_SESSION_UPGRADE_SQL, LSOA_CONNECTION_CHECK_SQL, isLsoaStorageFailure } from "../services/lsoaSessionSchema.js";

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
 *   POST /api/lsoa/receipt-intake      — idempotent metadata-only desktop receipt custody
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
 *   GET  /api/lsoa/install.sh          — download bash installer (macOS / Linux)
 *   GET  /api/lsoa/install.ps1         — download PowerShell installer (Windows)
 *   POST /api/lsoa/early-access/:email/send-installer — email installer to signup (admin key)
 */

import { Router, Request, Response } from "express";
import crypto from "node:crypto";
import { pool } from "@workspace/db";
import {
  GOVERNED_NC2_CODEC_FINGERPRINT,
  GOVERNED_NC2_CODEC_ID,
  GOVERNED_NC2_CODEC_VERSION,
  GovernedRuntimeError,
  governedNucleusRuntime,
} from "../lib/governedNucleusRuntime.js";
import type { GovernedCompressionStage } from "../lib/governedNucleusRuntime.js";
import { resolveOpenAICompatEndpoint } from "../lib/localAiConfig.js";
import { parseNativeIngress } from "../lib/lsoaNativeIngress.js";
import { buildPreSeal, verifyLink, sha256 } from "./lsoa-seal.js";
import {
  CMMC_CONTROLS,
  NIST_CONTROLS,
  CMMC_LABELS,
  NIST_LABELS,
  type LsoaActionType,
} from "./lsoa-controls.js";
import { sendMail } from "../lib/mailer.js";
import {
  appendGovernanceAction,
  findGovernanceActionByRequestId,
  hashGovernanceValue,
  validateGovernanceApproval,
} from "../lib/governance-action.js";

const router = Router();

// ── Governed local Nucleus compression ───────────────────────────────────────
// This codec path is deliberately local-only. It exists for an installed
// customer Hub / desktop agent, never the hosted web service. The same
// embedded codec is version-bound before data is transformed or exported. The
// codebook-driven Nucleus Full path is deliberately not enabled here until it
// passes a byte-for-byte round-trip acceptance gate.

function localNucleusPolicy() {
  const runtime = governedNucleusRuntime.status();
  const manifest = runtime.manifest;
  return {
    schema: "lsoa-governed-compression-policy-v2",
    localOnly: true,
    cloudFallback: false,
    approvedMode: "lossless" as const,
    codec: {
      id: GOVERNED_NC2_CODEC_ID,
      version: GOVERNED_NC2_CODEC_VERSION,
      fingerprint: GOVERNED_NC2_CODEC_FINGERPRINT,
      implementation: "Nucleus Embedded NC2-LZ77",
    },
    codebookGovernance: {
      status: manifest?.codebook.status ?? "runtime-unavailable",
      fingerprint: manifest?.codebook.sha256 ?? null,
      note: manifest?.codebook.note
        ?? "The local governed runtime could not validate its manifest. Compression remains unavailable until it is provisioned.",
    },
    gpRtos: {
      taskId: "pcm-encode",
      role: "scheduling-metadata-and-simulator-validation-only",
      validation: manifest?.rtosValidation ?? { status: "unavailable", mode: "simulator-port", onTarget: false },
      note: "The local Nucleus runtime performs the actual encode. The current GP RTOS record is a simulator validation signal, not direct Node executor control or an on-target certification claim.",
    },
    runtime: {
      ready: runtime.ready,
      eventIntegrity: runtime.eventIntegrity,
      error: runtime.error,
    },
    evidence: [
      "LSOA pre-execution chain seal",
      "codec fingerprint",
      "governance-manifest fingerprint",
      "source and compressed SHA-256 hashes",
      "hash-linked local runtime events",
      "lossless round-trip verification",
    ],
  };
}

function isLoopbackModelEndpoint(value: unknown): boolean {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "http:" && ["localhost", "127.0.0.1", "::1", "[::1]"].includes(url.hostname);
  } catch {
    return false;
  }
}

function isLoopbackRequest(req: Request): boolean {
  // Compression evidence is a local-Hub-only surface. Do not trust a proxied
  // request because a forwarded chain can be client-influenced or normalized
  // differently by deploy targets.
  if (req.headers["x-forwarded-for"] || req.headers["forwarded"]) return false;
  const remote = (req.socket.remoteAddress ?? "").replace(/^::ffff:/, "").toLowerCase();
  if (!["127.0.0.1", "::1"].includes(remote)) return false;
  return true;
}

// ── Table bootstrap ──────────────────────────────────────────────────────────
// Run once at startup. All tables use IF NOT EXISTS so it is safe to re-run.

const lsoaTableReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS lsoa_early_access (
        id               SERIAL PRIMARY KEY,
        name             TEXT NOT NULL,
        email            TEXT UNIQUE NOT NULL,
        os               TEXT NOT NULL DEFAULT 'unknown',
        uses_ollama      BOOLEAN NOT NULL DEFAULT false,
        notes            TEXT,
        installer_sent_at TIMESTAMPTZ,
        created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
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

      ${LSOA_SESSION_UPGRADE_SQL}

      CREATE TABLE IF NOT EXISTS lsoa_session_relay_credentials (
        session_id      TEXT PRIMARY KEY REFERENCES lsoa_sessions(session_id) ON DELETE CASCADE,
        credential_hash TEXT NOT NULL,
        issued_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
            -- pending | completing | executed | failed | denied | timed_out | interrupted
        completion_claim_id TEXT,
        completion_payload_hash TEXT,
        completion_claimed_at TIMESTAMPTZ,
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

      CREATE TABLE IF NOT EXISTS lsoa_receipt_intake (
        id              BIGSERIAL PRIMARY KEY,
        session_id      TEXT NOT NULL REFERENCES lsoa_sessions(session_id) ON DELETE CASCADE,
        action_id       TEXT NOT NULL,
        chain_seq       BIGINT NOT NULL,
        prior_hash      TEXT,
        chain_hash      TEXT NOT NULL,
        payload_hash    TEXT NOT NULL,
        receipt         JSONB NOT NULL,
        received_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (session_id, action_id)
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
       -- Pairing secrets are per-node and only their hashes are retained.
       -- This is deliberately separate from browser/session and platform keys.
       CREATE TABLE IF NOT EXISTS lsoa_spiderclaw_pairing_tickets (
         ticket_hash TEXT PRIMARY KEY,
         session_id TEXT NOT NULL REFERENCES lsoa_sessions(session_id) ON DELETE CASCADE,
         issued_by TEXT NOT NULL,
         expires_at TIMESTAMPTZ NOT NULL,
         used_at TIMESTAMPTZ,
         node_id TEXT
       );
       CREATE TABLE IF NOT EXISTS lsoa_spiderclaw_pairings (
         node_id TEXT PRIMARY KEY,
         session_id TEXT NOT NULL REFERENCES lsoa_sessions(session_id) ON DELETE CASCADE,
         credential_hash TEXT NOT NULL,
         paired_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
         last_seen_at TIMESTAMPTZ,
         UNIQUE (session_id, node_id)
       );
    `);
    // Migration: add seal_ts to existing tables that predate this column
    await pool.query(`
      ALTER TABLE lsoa_audit_chain
        ADD COLUMN IF NOT EXISTS seal_ts TEXT NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS completion_claim_id TEXT,
        ADD COLUMN IF NOT EXISTS completion_payload_hash TEXT,
        ADD COLUMN IF NOT EXISTS completion_claimed_at TIMESTAMPTZ;
    `);
    await pool.query(`
      ALTER TABLE lsoa_receipt_intake
        ADD COLUMN IF NOT EXISTS chain_seq BIGINT,
        ADD COLUMN IF NOT EXISTS prior_hash TEXT;
      UPDATE lsoa_receipt_intake
         SET chain_seq = NULLIF(receipt->>'seq', '')::BIGINT,
             prior_hash = NULLIF(receipt->>'priorHash', '')
       WHERE chain_seq IS NULL;
      ALTER TABLE lsoa_receipt_intake ALTER COLUMN chain_seq SET NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS lsoa_receipt_intake_session_seq_idx
        ON lsoa_receipt_intake(session_id, chain_seq);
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

async function requireKnownCompressionSession(req: Request, res: Response): Promise<string | null> {
  const sessionId = requireSession(req, res);
  if (!sessionId) return null;
  const result = await pool.query(
    `SELECT session_id FROM lsoa_sessions WHERE session_id = $1 LIMIT 1`,
    [sessionId],
  );
  if (result.rowCount === 0) {
    res.status(404).json({ error: "LSOA session not found" });
    return null;
  }
  return sessionId;
}

function adminOnly(req: Request, res: Response): boolean {
  const key = req.headers["x-admin-key"];
  if (!key || key !== process.env.ADMIN_KEY) {
    res.status(403).json({ error: "admin key required" });
    return false;
  }
  return true;
}

function bearerCredential(req: Request): string | null {
  const authorization = req.get("authorization");
  const match = authorization?.match(/^Bearer ([A-Za-z0-9_-]{32,256})$/);
  return match?.[1] ?? null;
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
// Read-only discovery: no registration, credentials, records or authority issued.
router.get("/lsoa/connection-check", async (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    await lsoaTableReady;
    await pool.query(LSOA_CONNECTION_CHECK_SQL);
    res.json({
      service: "guardian-posse-lsoa", apiBaseSuffix: "/api",
      sessionStorageAvailable: true, registrationAuthorized: false,
      deviceIdentityAttested: false, governanceAcceptance: "NOT_VERIFIED",
    });
  } catch {
    res.status(503).json({
      service: "guardian-posse-lsoa", sessionStorageAvailable: false,
      code: "LSOA_STORAGE_UNAVAILABLE",
      error: "LSOA storage is unavailable or outdated. Check Hub startup/schema logs; do not change a working port or recreate accounts.",
    });
  }
});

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

      // The bearer is returned only to the request that wins first insertion.
      // Later session refreshes can authenticate with the already-held value,
      // but never retrieve or rotate it implicitly.
      const relayCredential = crypto.randomBytes(32).toString("base64url");
      const credentialInsert = await pool.query(
        `INSERT INTO lsoa_session_relay_credentials (session_id, credential_hash)
         VALUES ($1,$2)
         ON CONFLICT (session_id) DO NOTHING
         RETURNING session_id`,
        [sid, sha256(relayCredential)],
      );
      res.json({
        ok: true,
        session: r.rows[0],
        ...(credentialInsert.rows[0] ? { relayCredential } : {}),
      });
    } catch (err) {
      console.error("[LSOA] session error:", err);
      const storage = isLsoaStorageFailure(err);
      res.status(storage ? 503 : 500).json({
        code: storage ? "LSOA_STORAGE_UNAVAILABLE" : "LSOA_SESSION_FAILED",
        error: storage
          ? "Hub LSOA storage is unavailable or outdated. Apply the supported Hub schema upgrade; do not change ports, recreate accounts or add Clerk keys."
          : "LSOA session creation failed on the Hub. Check its server log.",
      });
    }
  },
);

// ── Scoped LSOA ↔ SpiderClaw pairing ─────────────────────────────────────────
// Installation is never an enrollment or readiness signal. An authenticated
// operator issues a short-lived ticket for one existing LSOA session; consuming
// it produces a distinct node credential whose plaintext is returned once.
router.post("/lsoa/spiderclaw/pairing/tickets", async (req: Request, res: Response) => {
  if (!adminOnly(req, res)) return;
  const sessionId = req.body?.sessionId;
  if (typeof sessionId !== "string" || sessionId.length < 10 || sessionId.length > 200) {
    res.status(400).json({ error: "valid LSOA sessionId required" });
    return;
  }
  try {
    await lsoaTableReady;
    const known = await pool.query("SELECT session_id FROM lsoa_sessions WHERE session_id=$1", [sessionId]);
    if (!known.rows[0]) {
      res.status(404).json({ error: "LSOA session not found; installation alone cannot be paired or marked ready" });
      return;
    }
    const ticket = crypto.randomBytes(32).toString("base64url");
    await pool.query(
      `INSERT INTO lsoa_spiderclaw_pairing_tickets (ticket_hash, session_id, issued_by, expires_at)
       VALUES ($1,$2,$3,NOW() + INTERVAL '15 minutes')`,
      [sha256(ticket), sessionId, "admin"],
    );
    res.status(201).json({
      ticket,
      credentialType: "single-use-pairing-ticket",
      expiresInSeconds: 900,
      readiness: { status: "NOT_READY", detail: "Pairing and live SpiderClaw readiness evidence are still required." },
    });
  } catch {
    res.status(503).json({ error: "LSOA-SpiderClaw pairing ticket storage unavailable" });
  }
});

router.post("/lsoa/spiderclaw/pairing/enroll", async (req: Request, res: Response) => {
  const ticket = bearerCredential(req);
  const nodeId = req.body?.nodeId;
  if (!ticket) {
    res.status(401).json({ error: "single-use pairing ticket required" });
    return;
  }
  if (typeof nodeId !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_.-]{2,127}$/.test(nodeId)) {
    res.status(400).json({ error: "valid SpiderClaw nodeId required" });
    return;
  }
  try {
    await lsoaTableReady;
    const credential = crypto.randomBytes(32).toString("base64url");
    const result = await pool.query<{ session_id: string | null }>(
      `WITH node_lock AS (
         SELECT pg_advisory_xact_lock(hashtextextended($1, 0))
       ), consumed AS (
         UPDATE lsoa_spiderclaw_pairing_tickets SET used_at=NOW(), node_id=$1
          FROM node_lock
          WHERE ticket_hash=$2 AND used_at IS NULL AND expires_at > NOW()
            AND NOT EXISTS (
              SELECT 1 FROM lsoa_spiderclaw_pairings WHERE node_id=$1
            )
          RETURNING session_id
       ), paired AS (
         INSERT INTO lsoa_spiderclaw_pairings (node_id, session_id, credential_hash)
         SELECT $1, session_id, $3 FROM consumed
         ON CONFLICT (node_id) DO NOTHING
         RETURNING session_id
       ) SELECT session_id FROM paired`,
      [nodeId, sha256(ticket), sha256(credential)],
    );
    if (!result.rows[0]?.session_id) {
      const conflict = await pool.query(
        "SELECT 1 FROM lsoa_spiderclaw_pairings WHERE node_id=$1",
        [nodeId],
      );
      if (conflict.rowCount) {
        res.status(409).json({ error: "SpiderClaw node is already paired" });
        return;
      }
      res.status(401).json({ error: "invalid_expired_used_or_conflicting_pairing_ticket" });
      return;
    }
    res.status(201).json({
      nodeId,
      sessionId: result.rows[0].session_id,
      credential,
      credentialType: "node-specific-bearer",
      readiness: { status: "NOT_READY", detail: "Enrollment succeeded; report and verify live SpiderClaw readiness separately." },
    });
  } catch {
    res.status(503).json({ error: "LSOA-SpiderClaw pairing unavailable" });
  }
});

router.get("/lsoa/spiderclaw/pairing/:nodeId", async (req: Request, res: Response) => {
  if (!adminOnly(req, res)) return;
  try {
    await lsoaTableReady;
    const paired = await pool.query(
      "SELECT node_id, session_id, paired_at, last_seen_at FROM lsoa_spiderclaw_pairings WHERE node_id=$1",
      [req.params.nodeId],
    );
    if (!paired.rows[0]) {
      res.status(404).json({ error: "LSOA-SpiderClaw pairing not found" });
      return;
    }
    res.json({
      pairing: paired.rows[0],
      readiness: { status: "NOT_READY", detail: "A pairing record is not live SpiderClaw service readiness evidence." },
    });
  } catch {
    res.status(503).json({ error: "LSOA-SpiderClaw pairing storage unavailable" });
  }
});

// ── Governed local compression ────────────────────────────────────────────────
// These routes intentionally reject path-routed/hosted traffic. A desktop agent
// must call its own loopback Hub, seal the action, and perform lossless Nucleus
// compression without transmitting the source payload to a cloud service.

router.get("/lsoa/compression/policy", (req: Request, res: Response) => {
  if (!isLoopbackRequest(req)) {
    res.status(403).json({
      error: "Governed compression is available only through a local loopback Hub",
      hint: "Connect the LSOA desktop agent to http://127.0.0.1 or http://localhost.",
    });
    return;
  }

  res.json({ ok: true, policy: localNucleusPolicy() });
});

router.get("/lsoa/compression/status", (req: Request, res: Response) => {
  if (!isLoopbackRequest(req)) {
    res.status(403).json({ error: "Governed compression status is available only through a local loopback Hub" });
    return;
  }
  res.json({ ok: true, runtime: governedNucleusRuntime.status(), policy: localNucleusPolicy() });
});

router.get("/lsoa/compression/runs", async (req: Request, res: Response) => {
  if (!isLoopbackRequest(req)) {
    res.status(403).json({ error: "Governed compression run history is available only through a local loopback Hub" });
    return;
  }
  const sessionId = await requireKnownCompressionSession(req, res);
  if (!sessionId) return;
  const history = governedNucleusRuntime.readEvents(undefined, 0, sessionId);
  const runs = new Map<string, {
    runId: string;
    actionId: string;
    stage: GovernedCompressionStage;
    updatedAt: string;
    eventCount: number;
    verified: boolean;
  }>();
  for (const event of history.events) {
    const current = runs.get(event.runId);
    runs.set(event.runId, {
      runId: event.runId,
      actionId: event.actionId,
      stage: event.stage,
      updatedAt: event.ts,
      eventCount: (current?.eventCount ?? 0) + 1,
      verified: event.stage === "verify_passed" || current?.verified === true,
    });
  }
  res.json({
    ok: history.valid,
    eventIntegrity: history.valid,
    runs: [...runs.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 20),
  });
});

router.get("/lsoa/compression/runs/:runId", async (req: Request, res: Response) => {
  if (!isLoopbackRequest(req)) {
    res.status(403).json({ error: "Governed compression run history is available only through a local loopback Hub" });
    return;
  }
  const sessionId = await requireKnownCompressionSession(req, res);
  if (!sessionId) return;
  const runId = Array.isArray(req.params.runId) ? req.params.runId[0] : req.params.runId;
  const events = governedNucleusRuntime.readEvents(runId, 0, sessionId);
  if (events.events.length === 0) {
    res.status(404).json({ error: "Governed compression run not found for this session" });
    return;
  }
  res.json({ ok: events.valid, runId, eventIntegrity: events.valid, events: events.events });
});

router.get("/lsoa/compression/runs/:runId/events", async (req: Request, res: Response) => {
  if (!isLoopbackRequest(req)) {
    res.status(403).json({ error: "Governed compression events are available only through a local loopback Hub" });
    return;
  }
  const sessionId = await requireKnownCompressionSession(req, res);
  if (!sessionId) return;
  const runId = Array.isArray(req.params.runId) ? req.params.runId[0] : req.params.runId;
  const lastEventId = Number(req.headers["last-event-id"] ?? "0");
  let cursor = Number.isSafeInteger(lastEventId) && lastEventId >= 0 ? lastEventId : 0;
  let closed = false;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const onEvent = (event: ReturnType<typeof governedNucleusRuntime.readEvents>["events"][number]) => write(event);
  const cleanup = () => {
    if (timeout) clearTimeout(timeout);
    governedNucleusRuntime.off("event", onEvent);
  };
  const write = (event: ReturnType<typeof governedNucleusRuntime.readEvents>["events"][number]) => {
    if (closed || event.runId !== runId || event.sessionId !== sessionId || event.seq <= cursor) return;
    cursor = event.seq;
    res.write(`id: ${event.seq}\nevent: ${event.stage}\ndata: ${JSON.stringify(event)}\n\n`);
    if (event.stage === "epoch_sealed" || event.stage === "task_failed") {
      closed = true;
      cleanup();
      res.end();
    }
  };
  const replay = governedNucleusRuntime.readEvents(runId, cursor, sessionId);
  if (replay.events.length === 0) {
    res.status(404).json({ error: "Governed compression run not found for this session" });
    return;
  }
  res.status(200);
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();
  for (const event of replay.events) write(event);
  if (closed) return;

  timeout = setTimeout(() => {
    if (!closed) {
      res.write(`event: timeout\ndata: ${JSON.stringify({ runId, lastSeq: cursor })}\n\n`);
      closed = true;
      cleanup();
      res.end();
    }
  }, 15_000);
  governedNucleusRuntime.on("event", onEvent);
  req.on("close", () => {
    if (!closed) {
      closed = true;
      cleanup();
    }
  });
});

router.post("/lsoa/compression/encode", async (req: Request, res: Response) => {
  await lsoaTableReady;
  if (!isLoopbackRequest(req)) {
    res.status(403).json({
      error: "Governed compression is available only through a local loopback Hub",
      hint: "This endpoint never accepts source data through the hosted Guardian QS service.",
    });
    return;
  }

  const sessionId = requireSession(req, res);
  if (!sessionId) return;

  const { data, codecFingerprint, mode = "lossless", sourceLabel = "local-data" } = req.body as {
    data?: string;
    codecFingerprint?: string;
    mode?: string;
    sourceLabel?: string;
  };

  if (typeof data !== "string" || !data.length) {
    res.status(400).json({ error: "data must be a non-empty UTF-8 string" });
    return;
  }
  if (Buffer.byteLength(data, "utf8") > 256 * 1024) {
    res.status(413).json({ error: "data exceeds the 256 KiB governed compression limit" });
    return;
  }
  if (mode !== "lossless") {
    res.status(422).json({
      error: "Only lossless compression is approved for this LSOA workflow",
      hint: "Use a separately reviewed process before allowing near-lossless or lossy processing.",
    });
    return;
  }

  let nativeIngress;
  try {
    nativeIngress = parseNativeIngress(req.body.nativeIngress, data);
  } catch {
    res.status(400).json({ error: "Native ingress must bind a fresh source approval and exact source bytes." });
    return;
  }
  if (nativeIngress) {
    const credential = bearerCredential(req);
    if (!credential) {
      res.status(401).json({ error: "Native ingress requires the dedicated opaque local session credential." });
      return;
    }
    const authenticated = await pool.query(
      `SELECT c.session_id FROM lsoa_session_relay_credentials c
       JOIN lsoa_sessions s ON s.session_id=c.session_id
       WHERE c.session_id=$1 AND c.credential_hash=$2`,
      [sessionId, sha256(credential)],
    );
    if (authenticated.rowCount !== 1) {
      res.status(401).json({ error: "Native ingress session is unknown or its credential does not match." });
      return;
    }
  }

  const policy = localNucleusPolicy();
  if (!policy.runtime.ready) {
    res.status(503).json({
      error: "The governed local compression runtime is not ready",
      policy,
    });
    return;
  }
  if (codecFingerprint !== policy.codec.fingerprint) {
    res.status(409).json({
      error: "The supplied codec fingerprint is not the currently approved local codec",
      policy,
    });
    return;
  }

  try {
    const sessionResult = await pool.query(
      `SELECT session_id, cloud_fallback_enabled, model_endpoint
       FROM lsoa_sessions WHERE session_id = $1`,
      [sessionId],
    );
    if (sessionResult.rowCount === 0) {
      res.status(404).json({ error: "session not found — call POST /api/lsoa/session first" });
      return;
    }
    const session = sessionResult.rows[0] as {
      cloud_fallback_enabled: boolean;
      model_endpoint: string;
    };
    if (session.cloud_fallback_enabled || !isLoopbackModelEndpoint(session.model_endpoint)) {
      res.status(422).json({
        error: "The LSOA session does not meet the local-only compression policy",
        hint: "Disable cloud fallback and configure a loopback local-model endpoint before compressing data.",
      });
      return;
    }

    const source = Buffer.from(data, "utf8");
    const sourceHash = sha256(data);
    // Native approval IDs are unique durable action claims: a repeated request
    // conflicts on action_id BEFORE compression executes, never auto-replays.
    const actionId = nativeIngress?.sourceId ?? uuid();
    const sealedAt = new Date().toISOString();
    const { hash: priorHash, seq } = await getLastChainHash(sessionId);
    const instruction = nativeIngress
      ? `Compress approved ${nativeIngress.sourceKind} ${nativeIngress.sourceId} sha256:${sourceHash} (${source.byteLength} bytes) with codec ${policy.codec.fingerprint}`
      : `Losslessly compress ${sourceLabel.slice(0, 120)} with the approved local Nucleus codec`;
    const { preSealHash, chainHash } = buildPreSeal({
      actionId,
      sessionId,
      actionType: "other",
      instruction,
      timestamp: sealedAt,
      priorHash,
    });

    const sealedParams = {
      sourceLabel: sourceLabel.slice(0, 120),
      sourceBytes: source.byteLength,
      sourceHash,
      codec: policy.codec,
      codebookGovernance: policy.codebookGovernance.status,
      mode: policy.approvedMode,
      gpRtosTask: policy.gpRtos.taskId,
      ...(nativeIngress ? { nativeIngress, sessionAuthority: "opaque-session-token" } : {}),
    };
    await pool.query(
      `INSERT INTO lsoa_audit_chain
       (chain_seq, session_id, action_id, action_type, instruction,
        resolved_tool, resolved_params, seal_ts, pre_seal_hash, prior_hash, chain_hash,
        status, requires_confirm)
       VALUES ($1,$2,$3,'other',$4,'nucleus-local-lossless',$5,$6,$7,$8,$9,'executing',false)`,
      [
        seq + 1,
        sessionId,
        actionId,
        instruction,
        JSON.stringify(sealedParams),
        sealedAt,
        preSealHash,
        priorHash,
        chainHash,
      ],
    );

    const result = governedNucleusRuntime.execute({
      data,
      sessionId,
      actionId,
      sourceHash,
      sourceLabel,
    });
    const compressed = result.compressed;
    const compressionFactor = result.compressionFactor;
    const resultSummary = `Local lossless Nucleus compression completed: ${result.originalBytes} B → ${result.compressedBytes} B; round-trip verified.`;
    const resultContent = JSON.stringify({
      compressedHash: result.compressedHash,
      originalBytes: result.originalBytes,
      packedBytes: result.compressedBytes,
      compressionFactor,
      codec: policy.codec,
      manifest: {
        codebookStatus: result.manifest.codebook.status,
        codebookFingerprint: result.manifest.codebook.sha256,
        rtosValidation: result.manifest.rtosValidation,
      },
      runId: result.runId,
      roundTripVerified: true,
    });
    await pool.query(
      `UPDATE lsoa_audit_chain
       SET status = 'executed', result_summary = $1, result_hash = $2,
           cmmc_controls = $3, nist_controls = $4, executed_at = NOW()
       WHERE action_id = $5 AND session_id = $6`,
      [
        resultSummary,
        sha256(resultContent),
        CMMC_CONTROLS.other ?? [],
        NIST_CONTROLS.other ?? [],
        actionId,
        sessionId,
      ],
    );

    res.json({
      ok: true,
      compressed,
      format: "nucleus-embedded-nc2",
      runId: result.runId,
      originalBytes: result.originalBytes,
      packedBytes: result.compressedBytes,
      compressionFactor,
      roundTripVerified: true,
      policy,
      ...(nativeIngress ? { nativeIngress: { ...nativeIngress, sessionAuthority: "opaque-session-token",
        receiverAccepted: false, productionReady: false } } : {}),
      audit: {
        actionId,
        chainHash,
        chainSeq: seq + 1,
        preSealHash,
        sealedAt,
        sourceHash,
        compressedHash: result.compressedHash,
      },
    });
  } catch (err) {
    if (nativeIngress && (err as { code?: string }).code === "23505") {
      res.status(409).json({ error: "This native approval ID was already claimed. Inspect its Hub receipt; do not replay it." });
      return;
    }
    if (err instanceof GovernedRuntimeError) {
      console.error("[LSOA] governed compression runtime failed:", err.message);
      res.status(500).json({
        error: "Governed local compression failed; compressed output was not released",
        runId: err.runId,
      });
      return;
    }
    console.error("[LSOA] governed compression failed:", err);
    res.status(500).json({ error: "governed local compression failed" });
  }
});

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

// ── POST /api/lsoa/receipt-intake ────────────────────────────────────────────
// Durable, idempotent custody intake for the desktop's already-created local
// chat receipt. The bearer authenticates possession of this session only; the
// accepted metadata is not an independently device-signed proof. Receipt body
// never accepts prompts, response text, model output, or credentials.
router.post("/lsoa/receipt-intake", async (req: Request, res: Response) => {
  await lsoaTableReady;
  const sessionId = requireSession(req, res);
  if (!sessionId) return;
  const body = req.body as Record<string, unknown> | null;
  const allowed = [
    "schema", "actionId", "sessionId", "seq", "actionType", "timestamp",
    "modelProvider", "modelName", "resultHash", "priorHash", "preSealHash",
    "chainHash", "keyFingerprint", "regulationPackVersion", "regulationPackHash",
  ];
  if (!body || typeof body !== "object" || Array.isArray(body)
    || Object.keys(body).length !== allowed.length
    || Object.keys(body).some((key) => !allowed.includes(key))) {
    res.status(400).json({ error: "receipt-only metadata envelope required" });
    return;
  }
  const hash = (value: unknown) => typeof value === "string" && /^[a-f0-9]{64}$/i.test(value);
  const boundedText = (value: unknown, max = 200) => typeof value === "string" && value.length > 0 && value.length <= max;
  if (body.schema !== "lsoa-governance-receipt-v1"
    || body.sessionId !== sessionId
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(body.actionId ?? ""))
    || !Number.isSafeInteger(body.seq) || Number(body.seq) < 1
    || body.actionType !== "chat" || !boundedText(body.timestamp, 40)
    || !Number.isFinite(Date.parse(body.timestamp as string))
    || body.modelProvider !== "ollama" || !boundedText(body.modelName)
    || !hash(body.resultHash) || !(body.priorHash === null || hash(body.priorHash))
    || !hash(body.preSealHash) || !hash(body.chainHash) || !hash(body.keyFingerprint)
    || !(body.regulationPackVersion === null || boundedText(body.regulationPackVersion))
    || !(body.regulationPackHash === null || hash(body.regulationPackHash))) {
    res.status(400).json({ error: "invalid receipt-only metadata" });
    return;
  }
  const relayCredential = bearerCredential(req);
  if (!relayCredential) {
    res.status(401).json({ error: "session receipt relay credential required" });
    return;
  }
  let client: Awaited<ReturnType<typeof pool.connect>> | undefined;
  let transactionOpen = false;
  try {
    client = await pool.connect();
    await client.query("BEGIN");
    transactionOpen = true;
    const authorized = await client.query(
      `SELECT 1 FROM lsoa_session_relay_credentials
       WHERE session_id=$1 AND credential_hash=$2`,
      [sessionId, sha256(relayCredential)],
    );
    if (!authorized.rows[0]) {
      await client.query("ROLLBACK");
      transactionOpen = false;
      res.status(401).json({ error: "invalid session receipt relay credential" });
      return;
    }
    // Serialize all receipt sequence decisions per session.
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [sessionId]);
    // Canonical property order is fixed for stable idempotency hashing.
    const receipt = Object.fromEntries(allowed.map((key) => [key, body[key]]));
    const payloadHash = sha256(JSON.stringify(receipt));
    const duplicateOrConflict = await client.query(
      `SELECT action_id, chain_seq, payload_hash
         FROM lsoa_receipt_intake
        WHERE session_id=$1 AND (action_id=$2 OR chain_seq=$3)
        LIMIT 2`,
      [sessionId, body.actionId, body.seq],
    );
    if (duplicateOrConflict.rows.length > 0) {
      const existing = duplicateOrConflict.rows[0];
      const isExactDuplicate = duplicateOrConflict.rows.length === 1
        && existing.action_id === body.actionId
        && Number(existing.chain_seq) === body.seq
        && existing.payload_hash === payloadHash;
      await client.query(isExactDuplicate ? "COMMIT" : "ROLLBACK");
      transactionOpen = false;
      if (!isExactDuplicate) {
        res.status(409).json({ error: "receipt replay or conflicting action/sequence" });
        return;
      }
      res.status(200).json({
        accepted: true,
        duplicate: true,
        actionId: body.actionId,
        sessionId,
        chainHash: body.chainHash,
        receiptOnly: true,
      });
      return;
    }

    const prior = await client.query(
      `SELECT chain_seq, chain_hash FROM lsoa_receipt_intake
        WHERE session_id=$1 ORDER BY chain_seq DESC LIMIT 1`,
      [sessionId],
    );
    const previous = prior.rows[0];
    const expectedSeq = previous ? Number(previous.chain_seq) + 1 : 1;
    const expectedPriorHash = previous ? previous.chain_hash : null;
    if (body.seq !== expectedSeq || body.priorHash !== expectedPriorHash) {
      await client.query("ROLLBACK");
      transactionOpen = false;
      res.status(409).json({
        error: "receipt chain discontinuity",
        expectedSeq,
        expectedPriorHash,
      });
      return;
    }
    await client.query(
      `INSERT INTO lsoa_receipt_intake
         (session_id, action_id, chain_seq, prior_hash, chain_hash, payload_hash, receipt)
       VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb)`,
      [sessionId, body.actionId, body.seq, body.priorHash, body.chainHash, payloadHash, JSON.stringify(receipt)],
    );
    await client.query("UPDATE lsoa_sessions SET last_active=NOW() WHERE session_id=$1", [sessionId]);
    await client.query("COMMIT");
    transactionOpen = false;
    res.status(201).json({
      accepted: true,
      duplicate: false,
      actionId: body.actionId,
      sessionId,
      chainHash: body.chainHash,
      receiptOnly: true,
    });
  } catch {
    if (client && transactionOpen) await client.query("ROLLBACK").catch(() => {});
    res.status(503).json({ error: "receipt intake storage unavailable; receipt remains queued" });
  } finally {
    client?.release();
  }
});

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

        // Cloud/local proxy via AI endpoint resolver
        try {
          const ep = resolveOpenAICompatEndpoint();
          const completion = await fetch(`${ep.baseUrl}/chat/completions`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${ep.apiKey}`,
            },
            body: JSON.stringify({
              model: ep.model,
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
          const ep2 = resolveOpenAICompatEndpoint();
          usedProvider = ep2.isLocal ? "local" : "openai";
          usedModel = data.model ?? ep2.model;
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
        idempotencyKey,
      } = req.body as {
        actionType?: string;
        instruction?: string;
        resolvedTool?: string;
        resolvedParams?: Record<string, unknown>;
        tenantId?: string;
        idempotencyKey?: string;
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

      if (cleanType === "zap") {
        const params = resolvedParams as Record<string, unknown> | undefined;
        if (
          resolvedTool !== "zapier.dry_run"
          || params?.mode !== "dry_run"
          || typeof params.app !== "string"
          || params.app.trim().length < 1
          || params.app.length > 120
          || typeof params.event !== "string"
          || params.event.trim().length < 1
          || params.event.length > 160
          || typeof params.dataSummary !== "string"
          || params.dataSummary.trim().length < 1
          || params.dataSummary.length > 1000
        ) {
          res.status(422).json({
            error: "zapier_dry_run_contract_required",
            message: "LSOA currently permits only a bounded Zapier dry-run plan. No live Zapier execution route is enabled.",
          });
          return;
        }
      }

      // Verify session
      const sessR = await pool.query(
        `SELECT session_id FROM lsoa_sessions WHERE session_id = $1`, [sessionId],
      );
      if (sessR.rowCount === 0) {
        res.status(404).json({ error: "session not found" });
        return;
      }

      const requestKey = `lsoa:seal:${sessionId}:${typeof idempotencyKey === "string" && idempotencyKey.trim()
        ? hashGovernanceValue(idempotencyKey.trim())
        : hashGovernanceValue({ sessionId, actionType: cleanType, instruction, resolvedTool, resolvedParams })}`;
      const replay = await findGovernanceActionByRequestId(requestKey);
      if (replay) {
        const specialized = await pool.query(
          `SELECT status FROM lsoa_audit_chain WHERE action_id = $1 AND session_id = $2`,
          [replay.envelope.actionId, sessionId],
        );
        if (specialized.rowCount === 0) {
          res.status(409).json({
            ok: false,
            error: "incomplete_original_action",
            originalActionId: replay.envelope.actionId,
            governanceReceiptId: replay.rowId,
            status: "incomplete",
            message: "The canonical request exists, but the specialized LSOA seal did not commit. No execution is authorized.",
          });
          return;
        }
        res.json({
          ok: true,
          replayed: true,
          originalActionId: replay.envelope.actionId,
          governanceReceiptId: replay.rowId,
          status: replay.envelope.outcome,
          message: "Duplicate submission linked to the original governance action; no second action was created.",
        });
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
      const governance = await appendGovernanceAction({
        actionId,
        requestId: requestKey,
        agent: "lsoa",
        actor: `lsoa-session:${sessionId}`,
        actionType: cleanType,
        target: cleanType,
        phase: "request",
        decision: requiresConfirm ? "pending" : "allowed",
        outcome: requiresConfirm ? "requested" : "allowed",
        requestedAt: now,
        decidedAt: requiresConfirm ? null : now,
        approvalRequired: requiresConfirm,
        approvalSatisfied: false,
        payloadHashes: {
          instruction: hashGovernanceValue(instruction),
          resolvedParams: hashGovernanceValue(resolvedParams ?? null),
        },
        evidenceHashes: [preSealHash, chainHash],
        receiptIds: [actionId],
      });
      if (!governance.rowId) {
        res.status(503).json({
          error: "governance_record_unavailable",
          message: "The action was not sealed because its canonical governance record could not be written.",
        });
        return;
      }
      if (governance.replayed) {
        res.status(202).json({
          ok: false,
          replayed: true,
          originalActionId: governance.envelope.actionId,
          governanceReceiptId: governance.rowId,
          status: "in_progress",
          message: "The original seal owns this idempotency request. No second LSOA action was created.",
        });
        return;
      }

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
        governanceReceiptId: governance.rowId,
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
        idempotencyKey,
        approvalReference,
      } = req.body as {
        actionId?: string;
        status?: string;
        resultSummary?: string;
        resultContent?: string;
        userConfirmed?: boolean;
        modelName?: string;
        modelProvider?: string;
        idempotencyKey?: string;
        approvalReference?: string;
      };

      if (!actionId) {
        res.status(400).json({ error: "actionId is required" });
        return;
      }

      const validStatuses = ["executed", "failed", "denied", "timed_out", "interrupted"] as const;
      const cleanStatus = validStatuses.includes(status as typeof validStatuses[number])
        ? status as typeof validStatuses[number]
        : "executed";
      const completionRequestId = `lsoa:complete:${actionId}:${typeof idempotencyKey === "string" && idempotencyKey.trim()
        ? hashGovernanceValue(idempotencyKey.trim())
        : "default"}`;

      const existing = await pool.query(
        `SELECT action_id, action_type, requires_confirm, status, pre_seal_hash, chain_hash,
                completion_claim_id, completion_payload_hash
         FROM lsoa_audit_chain
         WHERE action_id = $1 AND session_id = $2`,
        [actionId, sessionId],
      );
      if (existing.rowCount === 0) {
        res.status(404).json({ error: "action not found in this session" });
        return;
      }
      const rec = existing.rows[0];
      if (rec.status !== "pending" && rec.status !== "completing") {
        const original = rec.completion_claim_id
          ? await findGovernanceActionByRequestId(rec.completion_claim_id)
          : null;
        res.json({
          ok: true,
          replayed: true,
          originalActionId: actionId,
          governanceReceiptId: original?.rowId ?? null,
          status: rec.status,
          message: "Duplicate completion linked to the original action; no second execution record was created.",
        });
        return;
      }
      let approvedBy: string | null = null;
      if (rec.requires_confirm && cleanStatus !== "denied") {
        if (typeof approvalReference !== "string" || !approvalReference.trim()) {
          res.status(422).json({
            error: "operator_approval_required",
            message: "An authenticated admin must approve this action in Governance Operations before completion.",
          });
          return;
        }
        const approval = await validateGovernanceApproval(actionId, approvalReference.trim());
        if (!approval) {
          res.status(403).json({
            error: "invalid_operator_approval",
            message: "The approval reference was not issued by an authenticated admin for this action.",
          });
          return;
        }
        approvedBy = approval.envelope.approvalBoundary.approver;
      }

      const actionType = rec.action_type as LsoaActionType;
      const cmmcControls = CMMC_CONTROLS[actionType] ?? CMMC_CONTROLS["other"];
      const nistControls = NIST_CONTROLS[actionType] ?? NIST_CONTROLS["other"];
      const resultHash = resultContent ? sha256(resultContent) : null;
      const completedAt = new Date().toISOString();
      const completionPayloadHash = hashGovernanceValue({
        status: cleanStatus,
        resultHash,
        resultSummary: hashGovernanceValue(resultSummary ?? null),
        userConfirmed: userConfirmed ?? false,
        modelName: modelName ?? null,
        modelProvider: modelProvider ?? null,
        approvalReference: approvalReference ?? null,
      });

      if (rec.status === "completing") {
        if (
          rec.completion_claim_id !== completionRequestId
          || rec.completion_payload_hash !== completionPayloadHash
        ) {
          res.status(409).json({
            error: "completion_already_claimed",
            actionId,
            status: "in_progress",
            message: "Another completion owns this action. No conflicting terminal receipt was created.",
          });
          return;
        }
      } else {
        const claimed = await pool.query(
          `UPDATE lsoa_audit_chain SET
             status                  = 'completing',
             completion_claim_id     = $1,
             completion_payload_hash = $2,
             completion_claimed_at   = NOW(),
             result_summary          = $3,
             result_hash             = $4,
             user_confirmed          = $5,
             model_name              = COALESCE($6, model_name),
             model_provider          = COALESCE($7, model_provider),
             cmmc_controls           = $8,
             nist_controls           = $9
           WHERE action_id = $10
             AND session_id = $11
             AND status = 'pending'
           RETURNING action_id`,
          [
            completionRequestId,
            completionPayloadHash,
            resultSummary ? resultSummary.slice(0, 2000) : null,
            resultHash,
            userConfirmed ?? false,
            modelName ?? null,
            modelProvider ?? null,
            cmmcControls,
            nistControls,
            actionId,
            sessionId,
          ],
        );
        if (claimed.rowCount === 0) {
          res.status(409).json({
            error: "completion_already_claimed",
            actionId,
            status: "in_progress",
            message: "Another completion claimed this action first. No conflicting terminal receipt was created.",
          });
          return;
        }
      }

      let governance: Awaited<ReturnType<typeof appendGovernanceAction>>;
      try {
        governance = await appendGovernanceAction({
          actionId,
          requestId: completionRequestId,
          replayOf: actionId,
          replayReferences: approvalReference ? [approvalReference] : [],
          agent: "lsoa",
          actor: `lsoa-session:${sessionId}`,
          actionType,
          target: actionType,
          phase: "execution",
          decision: cleanStatus === "denied" ? "denied" : "allowed",
          outcome: cleanStatus,
          requestedAt: completedAt,
          decidedAt: completedAt,
          startedAt: completedAt,
          completedAt,
          approvalRequired: rec.requires_confirm === true,
          approvalSatisfied: rec.requires_confirm !== true || approvedBy !== null,
          approver: approvedBy,
          payloadHashes: {
            resultContent: resultHash ?? hashGovernanceValue(null),
            resultSummary: hashGovernanceValue(resultSummary ?? null),
          },
          evidenceHashes: [rec.pre_seal_hash, rec.chain_hash, ...(resultHash ? [resultHash] : [])],
          receiptIds: [actionId, ...(approvalReference ? [approvalReference] : [])],
        });
      } catch (error) {
        console.error("[LSOA] canonical completion append failed:", error);
        res.status(503).json({
          error: "governance_record_unavailable",
          actionId,
          status: "completing",
          retryReference: completionRequestId,
          message: "The result is reserved but not complete because its canonical receipt could not be written. Retry with the same idempotency key.",
        });
        return;
      }
      if (!governance.rowId) {
        res.status(503).json({
          error: "governance_record_unavailable",
          actionId,
          status: "completing",
          retryReference: completionRequestId,
          message: "The result is reserved but not complete because its canonical receipt could not be written. Retry with the same idempotency key.",
        });
        return;
      }

      const canonicalStatus = governance.envelope.outcome;
      const transitioned = await pool.query(
        `UPDATE lsoa_audit_chain SET
           status      = $1,
           executed_at = NOW()
          WHERE action_id = $2
            AND session_id = $3
            AND status = 'completing'
            AND completion_claim_id = $4
        RETURNING action_id`,
        [
          canonicalStatus,
          actionId,
          sessionId,
          completionRequestId,
        ],
      );
      if (transitioned.rowCount === 0) {
        res.status(409).json({
          error: "specialized_state_conflict",
          actionId,
          governanceReceiptId: governance.rowId,
          status: "incomplete",
          message: "The canonical completion exists, but its reserved LSOA transition could not be finalized. Retry with the same idempotency key to reconcile it.",
        });
        return;
      }

      res.json({
        ok: canonicalStatus === "executed",
        replayed: governance.replayed,
        actionId,
        status: canonicalStatus,
        cmmcControls,
        nistControls,
        resultHash,
        completedAt,
        governanceReceiptId: governance.rowId,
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

// ── Install script helpers ────────────────────────────────────────────────────

function getInstallScriptBash(): string {
  // REPLIT_DOMAINS is set in both dev and deployment; the API server lives at
  // /api-server sub-path in all Replit multi-artifact deployments.
  const apiBase = process.env.REPLIT_DOMAINS
    ? `https://${process.env.REPLIT_DOMAINS.split(",")[0]}/api-server`
    : "https://kojie.works/api-server";
  return `#!/usr/bin/env bash
# Guardian Posse LSOA — Local Sovereign Operator Agent
# Public Bootstrap Installer v1.0.0
# https://guardianposse.com/lsoa
#
# Usage:
#   bash install.sh
#   LSOA_KEY=your-hub-key bash install.sh   # register with Hub at install time
#   LSOA_DIR=/custom/path bash install.sh   # override install directory

set -euo pipefail

LSOA_VERSION="1.0.0-bootstrap"
LSOA_DIR="\${LSOA_DIR:-$HOME/.lsoa}"
GP_HUB_EXPLICIT="\${GP_HUB:-}"
GP_HUB="\${GP_HUB:-${apiBase}}"
HUB_AUTO_CONNECT=false
if [ "\${GP_HUB_AUTO_CONNECT:-0}" = "1" ]; then
  [ -n "\$GP_HUB_EXPLICIT" ] || { echo "GP_HUB_AUTO_CONNECT requires an explicit GP_HUB; refusing implicit enrollment" >&2; exit 1; }
  HUB_AUTO_CONNECT=true
fi
HUB_NATIVE_URL="\${GP_HUB%/}"
case "\$HUB_NATIVE_URL" in */api|*/api-server/api) ;; *) HUB_NATIVE_URL="\$HUB_NATIVE_URL/api" ;; esac

# ── Colours ──────────────────────────────────────────────────────────────────
C_RESET="\\033[0m"
C_GREEN="\\033[32m"
C_CYAN="\\033[36m"
C_YELLOW="\\033[33m"
C_RED="\\033[31m"
C_BOLD="\\033[1m"

ok()   { echo -e "  \${C_GREEN}✓\${C_RESET} \$1"; }
info() { echo -e "  \${C_CYAN}→\${C_RESET} \$1"; }
warn() { echo -e "  \${C_YELLOW}!\${C_RESET} \$1"; }
err()  { echo -e "  \${C_RED}✗\${C_RESET} \$1"; exit 1; }

echo ""
echo -e "  \${C_BOLD}\${C_CYAN}╔══════════════════════════════════════════════════════╗\${C_RESET}"
echo -e "  \${C_BOLD}\${C_CYAN}║  Guardian Posse — LSOA Local Sovereign Operator    ║\${C_RESET}"
echo -e "  \${C_BOLD}\${C_CYAN}║  Public Bootstrap Installer · v\${LSOA_VERSION}     ║\${C_RESET}"
echo -e "  \${C_BOLD}\${C_CYAN}╚══════════════════════════════════════════════════════╝\${C_RESET}"
echo ""

# ── Detect OS / architecture ─────────────────────────────────────────────────
OS_RAW="\$(uname -s)"
ARCH_RAW="\$(uname -m)"
case "\$OS_RAW" in
  Darwin) OS_LABEL="macOS" ;;
  Linux)  OS_LABEL="Linux" ;;
  *)      warn "Unsupported OS: \$OS_RAW — continuing anyway"; OS_LABEL="\$OS_RAW" ;;
esac
info "Platform: \${OS_LABEL} (\${ARCH_RAW})"

# ── Check required tools ──────────────────────────────────────────────────────
for dep in curl bash; do
  command -v "\$dep" >/dev/null 2>&1 || err "\$dep is required but not found. Install it and retry."
done

# ── Create directory layout ───────────────────────────────────────────────────
info "Creating LSOA home at \${LSOA_DIR}…"
mkdir -p "\${LSOA_DIR}"/{sessions,evidence,logs,keys,bin}
ok "Directory structure created"

# ── Install and prepare Ollama ────────────────────────────────────────────────
OLLAMA_MODEL="\${LSOA_MODEL:-llama3.2}"
if command -v ollama >/dev/null 2>&1; then
  ok "Ollama detected — local AI ready"
else
  info "Ollama not found — attempting official installation…"
  case "\$OS_RAW" in
    Linux)
      if curl -fsSL https://ollama.com/install.sh | sh; then
        ok "Ollama installed"
      else
        warn "Automatic Ollama installation failed. Install from: https://ollama.com/download/linux"
      fi
      ;;
    Darwin)
      if command -v brew >/dev/null 2>&1; then
        if brew install --cask ollama --quiet; then
          ok "Ollama installed via Homebrew"
          command -v open >/dev/null 2>&1 && open -a Ollama >/dev/null 2>&1 || true
        else
          warn "Homebrew could not install Ollama. Download the official app: https://ollama.com/download/mac"
        fi
      else
        warn "Automatic macOS installation requires Homebrew."
        warn "Install the official Ollama app: https://ollama.com/download/mac"
      fi
      ;;
    *)
      warn "Install Ollama from: https://ollama.com/download"
      ;;
  esac
fi

if command -v ollama >/dev/null 2>&1; then
  if ! curl -fsS --max-time 3 http://localhost:11434/api/tags >/dev/null 2>&1; then
    info "Starting the local Ollama service…"
    nohup ollama serve >"\${LSOA_DIR}/logs/ollama.log" 2>&1 &
    sleep 2
  fi
  if curl -fsS --max-time 5 http://localhost:11434/api/tags >/dev/null 2>&1; then
    if ollama list 2>/dev/null | awk 'NR > 1 {print $1}' | grep -Fxq "\$OLLAMA_MODEL"; then
      ok "Ollama model ready: \$OLLAMA_MODEL"
    elif ollama pull "\$OLLAMA_MODEL"; then
      ok "Ollama model downloaded: \$OLLAMA_MODEL"
    else
      warn "Could not download \$OLLAMA_MODEL. Retry later with: ollama pull \$OLLAMA_MODEL"
    fi
  else
    warn "Ollama is installed but not responding on http://localhost:11434."
    warn "Start it with: ollama serve"
  fi
else
  warn "Ollama is not installed. The local model will not be available until installation completes."
fi

# ── Write default config ──────────────────────────────────────────────────────
CONFIG="\${LSOA_DIR}/config.env"
if [ -f "\$CONFIG" ]; then
  warn "Config already exists at \$CONFIG — skipping (delete to regenerate)"
else
  cat > "\$CONFIG" << LSOA_CFG
# Guardian Posse LSOA Configuration
# Generated: \$(date -u '+%Y-%m-%d %H:%M:%S UTC')
# Docs: https://guardianposse.com/lsoa

LSOA_VERSION=\${LSOA_VERSION}
GP_HUB_URL=\${HUB_NATIVE_URL}
GP_HUB_ENABLED=\${HUB_AUTO_CONNECT}
LSOA_LOCAL_AI_URL=http://localhost:11434
LSOA_LOCAL_AI_MODEL=\${OLLAMA_MODEL}
LSOA_EVIDENCE_DIR=\${LSOA_DIR}/evidence
LSOA_LOG_DIR=\${LSOA_DIR}/logs
LSOA_SESSION_DIR=\${LSOA_DIR}/sessions
LSOA_OFFLINE_MODE=false
LSOA_EVIDENCE_SEAL=sha256+crta
LSOA_CMMC_MAPPING=true
LSOA_LOG_LEVEL=info
LSOA_CFG
  ok "Config written to: \$CONFIG"
fi

# ── Write model customization and fine-tuning guide ───────────────────────────
TRAINING_GUIDE="\${LSOA_DIR}/MODEL-TRAINING.md"
if [ ! -f "\$TRAINING_GUIDE" ]; then
  cat > "\$TRAINING_GUIDE" <<LSOA_TRAINING
# LSOA local model guide

## 1. Download and run the base model

  ollama pull \${OLLAMA_MODEL}
  ollama run \${OLLAMA_MODEL}

## 2. Customize behavior with a Modelfile

Create \${LSOA_DIR}/Modelfile:

  FROM \${OLLAMA_MODEL}
  SYSTEM You are a careful local operator assistant. State uncertainty and preserve an auditable action trail.
  PARAMETER temperature 0.2

Build and run the customized model:

  ollama create lsoa-local -f \${LSOA_DIR}/Modelfile
  ollama run lsoa-local

## 3. Fine-tune only when you have training data

ollama pull downloads a base model; it does not train one. For actual fine-tuning,
prepare a reviewed instruction dataset, train a LoRA or QLoRA adapter with a
separate training tool, merge or export the resulting model to GGUF, and import
that artifact with a Modelfile. Keep the dataset, adapter, base-model digest,
training parameters, and evaluation results with the LSOA evidence package.

Never put credentials, customer records, or regulated data in an unapproved
training dataset.
LSOA_TRAINING
  ok "Model guide written to: \$TRAINING_GUIDE"
fi

# ── Register with Guardian Hub (optional) ─────────────────────────────────────
if [ -n "\${LSOA_KEY:-}" ]; then
  info "Registering with Guardian Hub…"
  REG="\$(curl -sf --max-time 10 -X POST "\${HUB_NATIVE_URL}/lsoa/session" \\
    -H "Content-Type: application/json" \\
    -H "Authorization: Bearer \${LSOA_KEY}" \\
    -d "{\\"agent\\":\\"lsoa-desktop\\",\\"os\\":\\"\${OS_LABEL}\\",\\"arch\\":\\"\${ARCH_RAW}\\",\\"version\\":\\"\${LSOA_VERSION}\\"}" \\
    2>/dev/null || echo 'error')"
  if echo "\$REG" | grep -q '"sessionId"'; then
    SID="\$(echo "\$REG" | grep -o '"sessionId":"[^"]*"' | cut -d'"' -f4)"
    echo "LSOA_SESSION_ID=\${SID}" >> "\$CONFIG"
    ok "Hub registration successful — session: \${SID}"
  else
    warn "Hub registration skipped. Set LSOA_KEY env var to register."
  fi
else
  info "Skipping Hub registration — set LSOA_KEY to register automatically."
fi

# ── Shell profile ─────────────────────────────────────────────────────────────
PROFILE=""
[ -f "\$HOME/.zshrc" ]   && PROFILE="\$HOME/.zshrc"
[ -f "\$HOME/.bashrc" ]  && [ -z "\$PROFILE" ] && PROFILE="\$HOME/.bashrc"
[ -f "\$HOME/.profile" ] && [ -z "\$PROFILE" ] && PROFILE="\$HOME/.profile"

if [ -n "\$PROFILE" ] && ! grep -q "LSOA_DIR" "\$PROFILE" 2>/dev/null; then
  {
    echo ""
    echo "# Guardian Posse LSOA"
    echo "export LSOA_DIR=\\"\${LSOA_DIR}\\""
    echo "export PATH=\\"\${LSOA_DIR}/bin:\$PATH\\""
  } >> "\$PROFILE"
  ok "Shell profile updated: \$PROFILE (restart shell or run: source \$PROFILE)"
fi

# ── Summary ───────────────────────────────────────────────────────────────────
echo ""
echo -e "  \${C_BOLD}\${C_GREEN}✓ LSOA installed successfully\${C_RESET}"
echo ""
echo "  Next steps:"
echo -e "  \${C_CYAN}1.\${C_RESET} Model ready:        \$OLLAMA_MODEL (run: ollama run \$OLLAMA_MODEL)"
echo -e "  \${C_CYAN}2.\${C_RESET} Edit your config: \$CONFIG"
echo -e "  \${C_CYAN}3.\${C_RESET} Agent executable: not included in this bootstrap"
echo    "     Request the signed desktop build: kojie@guardianposse.com"
echo -e "  \${C_CYAN}4.\${C_RESET} Model guide:      \$TRAINING_GUIDE"
echo -e "  \${C_CYAN}5.\${C_RESET} Product page:     https://guardianposse.com/lsoa"
echo ""
echo "  Config:   \$CONFIG"
echo "  Evidence: \${LSOA_DIR}/evidence"
echo "  Model guide: \$TRAINING_GUIDE"
echo ""
echo -e "  \${C_CYAN}Guardian Posse · Provable AI Governance · guardianposse.com\${C_RESET}"
echo ""
`;
}

function getInstallScriptPowershell(): string {
  const apiBase = process.env.REPLIT_DOMAINS
    ? `https://${process.env.REPLIT_DOMAINS.split(",")[0]}/api-server`
    : "https://kojie.works/api-server";
  return `# Guardian Posse LSOA — Windows Installer
# Public Bootstrap Installer v1.0.0  |  https://guardianposse.com/lsoa
#
# Usage:
#   Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
#   .\\install.ps1
#   $env:LSOA_KEY = "your-hub-key"; .\\install.ps1

#Requires -Version 5.1
$ErrorActionPreference = "Stop"

$LsoaVersion = "1.0.0-bootstrap"
$LsoaDir     = if ($env:LSOA_DIR) { $env:LSOA_DIR } else { Join-Path $env:USERPROFILE ".lsoa" }
$GpHub       = if ($env:GP_HUB)   { $env:GP_HUB   } else { "${apiBase}" }
$HubAutoConnect = "false"
if ($env:GP_HUB_AUTO_CONNECT -eq "1") {
  if (-not $env:GP_HUB) { throw "GP_HUB_AUTO_CONNECT requires an explicit GP_HUB; refusing implicit enrollment" }
  $HubAutoConnect = "true"
}
$HubNativeUrl = $GpHub.TrimEnd('/')
if (-not ($HubNativeUrl.EndsWith('/api') -or $HubNativeUrl.EndsWith('/api-server/api'))) { $HubNativeUrl += "/api" }
$OllamaModel = if ($env:LSOA_MODEL) { $env:LSOA_MODEL } else { "llama3.2" }

function Write-Ok   { param($m) Write-Host "  [OK] $m" -ForegroundColor Green }
function Write-Info { param($m) Write-Host "  [->] $m" -ForegroundColor Cyan }
function Write-Warn { param($m) Write-Host "  [!]  $m" -ForegroundColor Yellow }

Write-Host ""
Write-Host "  +===================================================+" -ForegroundColor Cyan
Write-Host "  |  Guardian Posse LSOA - Local Sovereign Agent     |" -ForegroundColor Cyan
Write-Host "  |  Windows Installer v$LsoaVersion                 |" -ForegroundColor Cyan
Write-Host "  +===================================================+" -ForegroundColor Cyan
Write-Host ""

# Detect architecture
$Arch = if ([System.Environment]::Is64BitOperatingSystem) { "x64" } else { "x86" }
$WinVer = [System.Environment]::OSVersion.Version.ToString()
Write-Info "Platform: Windows $Arch (build $WinVer)"

# Create directory structure
Write-Info "Creating LSOA home at: $LsoaDir"
foreach ($Sub in @("sessions", "evidence", "logs", "keys", "bin")) {
  $D = Join-Path $LsoaDir $Sub
  if (-not (Test-Path $D)) { New-Item -ItemType Directory -Force -Path $D | Out-Null }
}
Write-Ok "Directory structure created"

# Install and prepare Ollama
$OllamaCmd = Get-Command ollama -ErrorAction SilentlyContinue
if ($null -eq $OllamaCmd) {
  Write-Info "Ollama not found - attempting the official Windows installation..."
  try {
    irm https://ollama.com/install.ps1 | iex
    $OllamaCmd = Get-Command ollama -ErrorAction SilentlyContinue
    if ($null -ne $OllamaCmd) { Write-Ok "Ollama installed" }
  } catch {
    Write-Warn "Automatic Ollama installation failed: $($_.Exception.Message)"
    Write-Warn "Install the official app: https://ollama.com/download/windows"
  }
}

if ($null -ne $OllamaCmd) {
  Write-Ok "Ollama detected at: $($OllamaCmd.Source)"
  $OllamaReady = $false
  try {
    Invoke-WebRequest -Uri "http://localhost:11434/api/tags" -UseBasicParsing -TimeoutSec 5 | Out-Null
    $OllamaReady = $true
  } catch {
    Write-Info "Starting the local Ollama service..."
    try {
      Start-Process -FilePath $OllamaCmd.Source -ArgumentList "serve" -WindowStyle Hidden
      Start-Sleep -Seconds 2
      Invoke-WebRequest -Uri "http://localhost:11434/api/tags" -UseBasicParsing -TimeoutSec 5 | Out-Null
      $OllamaReady = $true
    } catch {
      Write-Warn "Ollama is installed but not responding on http://localhost:11434."
      Write-Warn "Start it with: ollama serve"
    }
  }
  if ($OllamaReady) {
    try {
      $Models = (& ollama list 2>$null | Out-String)
      if ($Models -match "(?m)^$([regex]::Escape($OllamaModel))(\\s|$)") {
        Write-Ok "Ollama model ready: $OllamaModel"
      } else {
        & ollama pull $OllamaModel
        if ($LASTEXITCODE -eq 0) {
          Write-Ok "Ollama model downloaded: $OllamaModel"
        } else {
          Write-Warn "Could not download $OllamaModel. Retry later with: ollama pull $OllamaModel"
        }
      }
    } catch {
      Write-Warn "Could not prepare Ollama model $OllamaModel: $($_.Exception.Message)"
    }
  }
} else {
  Write-Warn "Ollama is not installed. The local model will not be available until installation completes."
}

# Write default config
$Config = Join-Path $LsoaDir "config.env"
if (Test-Path $Config) {
  Write-Warn "Config already exists at $Config - skipping (delete to regenerate)"
} else {
  $Ts = (Get-Date).ToUniversalTime().ToString("yyyy-MM-dd HH:mm:ss UTC")
  @"
# Guardian Posse LSOA Configuration
# Generated: $Ts
# Docs: https://guardianposse.com/lsoa

LSOA_VERSION=$LsoaVersion
GP_HUB_URL=$HubNativeUrl
GP_HUB_ENABLED=$HubAutoConnect
LSOA_LOCAL_AI_URL=http://localhost:11434
LSOA_LOCAL_AI_MODEL=$OllamaModel
LSOA_EVIDENCE_DIR=$LsoaDir\\evidence
LSOA_LOG_DIR=$LsoaDir\\logs
LSOA_SESSION_DIR=$LsoaDir\\sessions
LSOA_OFFLINE_MODE=false
LSOA_EVIDENCE_SEAL=sha256+crta
LSOA_CMMC_MAPPING=true
LSOA_LOG_LEVEL=info
"@ | Set-Content -Path $Config -Encoding UTF8
  Write-Ok "Config written to: $Config"
}

# Write model customization and fine-tuning guide
$TrainingGuide = Join-Path $LsoaDir "MODEL-TRAINING.md"
if (-not (Test-Path $TrainingGuide)) {
@"
# LSOA local model guide

## 1. Download and run the base model

  ollama pull $OllamaModel
  ollama run $OllamaModel

## 2. Customize behavior with a Modelfile

Create $LsoaDir\Modelfile:

  FROM $OllamaModel
  SYSTEM You are a careful local operator assistant. State uncertainty and preserve an auditable action trail.
  PARAMETER temperature 0.2

Build and run the customized model:

  ollama create lsoa-local -f $LsoaDir\Modelfile
  ollama run lsoa-local

## 3. Fine-tune only when you have training data

ollama pull downloads a base model; it does not train one. For actual fine-tuning,
prepare a reviewed instruction dataset, train a LoRA or QLoRA adapter with a
separate training tool, merge or export the resulting model to GGUF, and import
that artifact with a Modelfile. Keep the dataset, adapter, base-model digest,
training parameters, and evaluation results with the LSOA evidence package.

Never put credentials, customer records, or regulated data in an unapproved
training dataset.
"@ | Set-Content -Path $TrainingGuide -Encoding UTF8
  Write-Ok "Model guide written to: $TrainingGuide"
}

# Register with Guardian Hub (optional)
$LsoaKey = $env:LSOA_KEY
if ($null -ne $LsoaKey -and $LsoaKey.Length -gt 0) {
  Write-Info "Registering with Guardian Hub..."
  try {
    $Body = @{ agent = "lsoa-desktop"; os = "windows"; arch = $Arch; version = $LsoaVersion } | ConvertTo-Json
    $Result = Invoke-RestMethod -Method Post \\
      -Uri "$HubNativeUrl/lsoa/session" \\
      -Headers @{ "Content-Type" = "application/json"; "Authorization" = "Bearer $LsoaKey" } \\
      -Body $Body -ErrorAction Stop
    if ($null -ne $Result.sessionId) {
      "LSOA_SESSION_ID=$($Result.sessionId)" | Add-Content -Path $Config
      Write-Ok "Hub registration successful - session: $($Result.sessionId)"
    }
  } catch {
    Write-Warn "Hub registration skipped: $($_.Exception.Message)"
  }
} else {
  Write-Info "Skipping Hub registration - set LSOA_KEY env var to register automatically."
}

# Add to user PATH
$LsoaBin = Join-Path $LsoaDir "bin"
$UserPath = [System.Environment]::GetEnvironmentVariable("PATH", "User")
if ($null -eq $UserPath -or -not $UserPath.Contains($LsoaBin)) {
  [System.Environment]::SetEnvironmentVariable("PATH", "$UserPath;$LsoaBin", "User")
  Write-Ok "Added $LsoaBin to user PATH (restart shell to take effect)"
}

Write-Host ""
Write-Host "  [OK] LSOA installed successfully" -ForegroundColor Green
Write-Host ""
Write-Host "  Next steps:" -ForegroundColor Cyan
Write-Host "  1. Model ready:        $OllamaModel (run: ollama run $OllamaModel)"
Write-Host "  2. Edit your config: notepad \`"$Config\`""
Write-Host "  3. Agent executable: not included in this bootstrap"
Write-Host "     Request the signed desktop build: kojie@guardianposse.com"
Write-Host "  4. Model guide:      $TrainingGuide"
Write-Host "  5. Product page:     https://guardianposse.com/lsoa"
Write-Host ""
Write-Host "  Config:   $Config" -ForegroundColor Gray
Write-Host "  Evidence: $(Join-Path $LsoaDir 'evidence')" -ForegroundColor Gray
Write-Host "  Model guide: $TrainingGuide" -ForegroundColor Gray
Write-Host ""
Write-Host "  Guardian Posse - Provable AI Governance - guardianposse.com" -ForegroundColor Cyan
Write-Host ""
`;
}

// ── POST /api/lsoa/early-access (legacy enrollment / Hub-request endpoint) ──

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
      const cleanName  = resolvedName.trim();
      const cleanEmail = resolvedEmail.trim().toLowerCase();

      await pool.query(
        `INSERT INTO lsoa_early_access (name, email, os, uses_ollama, notes)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (email) DO UPDATE SET
           name        = EXCLUDED.name,
           os          = CASE WHEN EXCLUDED.os = 'unknown' THEN lsoa_early_access.os ELSE EXCLUDED.os END,
           uses_ollama = EXCLUDED.uses_ollama,
           notes       = COALESCE(EXCLUDED.notes, lsoa_early_access.notes),
           updated_at  = NOW()`,
        [cleanName, cleanEmail, cleanOs, cleanOllama, cleanNotes],
      );

      console.log(`[LSOA] public-bootstrap contact: ${cleanEmail} os=${cleanOs}`);

      // ── Fire-and-forget email notifications ─────────────────────────────
      const adminTo = process.env.GMAIL_EMAIL ?? "";
      if (adminTo) {
        // Admin notification
        sendMail({
          to: adminTo,
          subject: `[LSOA] New signup: ${cleanName} (${cleanOs})`,
          text: `New LSOA public-bootstrap contact:\n\nName: ${cleanName}\nEmail: ${cleanEmail}\nOS: ${cleanOs}\nOllama: ${cleanOllama}\nNotes: ${cleanNotes ?? "—"}\n\nTime: ${new Date().toISOString()}\n\nView all contacts: ${process.env.REPLIT_DOMAINS ? "https://" + process.env.REPLIT_DOMAINS.split(",")[0] + "/lsoa-desktop-agent/admin" : "admin page"}`,
          html: `<div style="font-family:monospace;max-width:500px;background:#0f172a;color:#e2e8f0;padding:24px;border-radius:8px;">
<h2 style="color:#34d399;margin:0 0 16px">New LSOA Public-Bootstrap Contact</h2>
<table style="width:100%;border-collapse:collapse;">
<tr><td style="padding:6px 0;color:#94a3b8;width:120px">Name</td><td style="padding:6px 0;font-weight:bold">${cleanName}</td></tr>
<tr><td style="padding:6px 0;color:#94a3b8">Email</td><td style="padding:6px 0"><a href="mailto:${cleanEmail}" style="color:#60a5fa">${cleanEmail}</a></td></tr>
<tr><td style="padding:6px 0;color:#94a3b8">OS</td><td style="padding:6px 0">${cleanOs}</td></tr>
<tr><td style="padding:6px 0;color:#94a3b8">Ollama</td><td style="padding:6px 0">${cleanOllama ? "Yes" : "No"}</td></tr>
<tr><td style="padding:6px 0;color:#94a3b8">Notes</td><td style="padding:6px 0">${cleanNotes ?? "—"}</td></tr>
<tr><td style="padding:6px 0;color:#94a3b8">Time</td><td style="padding:6px 0;font-size:12px;color:#64748b">${new Date().toISOString()}</td></tr>
</table>
</div>`,
        }).catch(() => {});
      }

      // Confirmation to the submitter
      sendMail({
        to: cleanEmail,
        subject: "Your LSOA public bootstrap is ready — Guardian Posse",
        text: `Hi ${cleanName},\n\nThe LSOA public bootstrap installers are available now. Download the Bash installer for macOS/Linux/Raspberry Pi or the PowerShell installer for Windows from the LSOA product page.\n\nThe bootstrap prepares your local LSOA configuration, Ollama, the default local model, and a model customization guide. It does not include a signed native desktop binary.\n\n• Product and download page: https://guardianposse.com/lsoa\n• Questions: kojie@guardianposse.com\n\nYour details:\n  OS: ${cleanOs}\n  Email: ${cleanEmail}\n\nGuardian Posse — Provable AI Governance\nguardianposse.com`,
        html: `<!DOCTYPE html><html><head><meta charset="UTF-8"/><title>LSOA Public Bootstrap</title></head>
<body style="margin:0;padding:0;background:#070a0d;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
<div style="max-width:520px;margin:0 auto;background:#070a0d;color:#e2e8f0;">
  <div style="padding:36px 40px 28px;border-bottom:1px solid #1e293b;text-align:center;">
    <p style="font-size:22px;font-weight:900;color:#fff;letter-spacing:2px;margin:0">GUARDIAN POSSE</p>
    <p style="color:#34d399;font-size:12px;font-family:monospace;text-transform:uppercase;letter-spacing:2px;margin:8px 0 0">LSOA · Local Sovereign Operator Agent</p>
  </div>
  <div style="padding:40px;">
    <h2 style="color:#34d399;font-size:20px;margin:0 0 12px">Your LSOA public bootstrap is ready, ${cleanName}.</h2>
    <p style="color:#94a3b8;font-size:14px;line-height:1.7;margin:0 0 24px">Download the public bootstrap installer from the LSOA product page. It prepares the local environment and model setup; it is not a signed native desktop binary.</p>
    <div style="background:#0f172a;border:1px solid #1e293b;border-radius:8px;padding:20px;margin-bottom:24px;">
      <p style="font-size:12px;font-weight:700;color:#64748b;font-family:monospace;text-transform:uppercase;letter-spacing:2px;margin:0 0 12px">Next steps</p>
      <p style="font-size:13px;color:#cbd5e1;margin:0 0 8px">• <strong style="color:#e2e8f0">Install Ollama</strong> — the local AI runtime LSOA uses: <a href="https://ollama.ai" style="color:#60a5fa">ollama.ai</a></p>
      <p style="font-size:13px;color:#cbd5e1;margin:0 0 8px">• Run: <code style="background:#1e293b;padding:2px 6px;border-radius:4px;color:#34d399">ollama pull llama3.2</code></p>
      <p style="font-size:13px;color:#cbd5e1;margin:0">• Product page: <a href="https://guardianposse.com/lsoa" style="color:#60a5fa">guardianposse.com/lsoa</a></p>
    </div>
    <p style="font-size:12px;color:#475569;margin:0">Questions? <a href="mailto:kojie@guardianposse.com" style="color:#60a5fa">kojie@guardianposse.com</a></p>
  </div>
  <div style="padding:20px 40px;border-top:1px solid #1e293b;text-align:center;">
    <p style="font-size:11px;color:#334155;margin:0">Guardian Posse, LLC · Provable AI Governance · guardianposse.com</p>
  </div>
</div>
</body></html>`,
      }).catch(() => {});

      res.json({ ok: true });
    } catch (err) {
      console.error("[LSOA] early-access insert error:", err);
      res.status(500).json({ error: "failed to save signup" });
    }
  },
);

// ── GET /api/lsoa/early-access (legacy contact list) ─────────────────────────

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

// ── GET /api/lsoa/install.sh ─────────────────────────────────────────────────
// Serves the macOS / Linux bash installer. Called by the one-liner on the page.

router.get("/lsoa/install.sh", (_req: Request, res: Response) => {
  res.setHeader("Content-Type", "text/x-shellscript; charset=utf-8");
  res.setHeader("Content-Disposition", "attachment; filename=\"install.sh\"");
  res.setHeader("Cache-Control", "no-cache");
  res.send(getInstallScriptBash());
});

// ── GET /api/lsoa/install.ps1 ────────────────────────────────────────────────
// Serves the Windows PowerShell installer.

router.get("/lsoa/install.ps1", (_req: Request, res: Response) => {
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Content-Disposition", "attachment; filename=\"lsoa-install.ps1\"");
  res.setHeader("Cache-Control", "no-cache");
  res.send(getInstallScriptPowershell());
});

// ── POST /api/lsoa/early-access/:email/send-installer ───────────────────────
// Admin endpoint: email public installer links to a legacy contact.

router.post(
  "/lsoa/early-access/:email/send-installer",
  async (req: Request, res: Response) => {
    if (!adminOnly(req, res)) return;
    await lsoaTableReady;

    const targetEmail = decodeURIComponent(String(req.params.email)).toLowerCase();
    try {
      const r = await pool.query(
        "SELECT name, email, os FROM lsoa_early_access WHERE email = $1",
        [targetEmail],
      );
      if (r.rowCount === 0) {
        res.status(404).json({ error: "signup not found" });
        return;
      }

      const { name, os } = r.rows[0] as { name: string; email: string; os: string };
      const baseUrl = process.env.REPLIT_DOMAINS
        ? `https://${process.env.REPLIT_DOMAINS.split(",")[0]}`
        : "https://api.guardianposse.com";

      const shUrl  = `${baseUrl}/api/lsoa/install.sh`;
      const ps1Url = `${baseUrl}/api/lsoa/install.ps1`;

      const isWindows = os === "windows";
      const isMac     = os === "macos";

      const primaryScript  = isWindows ? ps1Url : shUrl;
      const primaryCmd     = isWindows
        ? `# Download and run:\nInvoke-WebRequest -Uri "${ps1Url}" -OutFile lsoa-install.ps1\n.\\lsoa-install.ps1`
        : `# One-line install:\ncurl -fsSL "${shUrl}" | bash`;
      const primaryLabel   = isWindows ? "Windows (PowerShell)" : (isMac ? "macOS" : "Linux");

      const emailSent = await sendMail({
        to: targetEmail,
        subject: "Your LSOA public bootstrap installer — Guardian Posse",
        text: `Hi ${name},\n\nYour LSOA public bootstrap installer is ready.\n\n${primaryLabel} installer:\n${primaryCmd}\n\nAll platforms:\n• macOS / Linux: ${shUrl}\n• Windows (PowerShell): ${ps1Url}\n\nThe bootstrap prepares local LSOA directories and config, Ollama, the default local model, and a model customization guide. It does not include a signed native desktop binary.\n\nNeed help? kojie@guardianposse.com\n\nGuardian Posse — Provable AI Governance\nguardianposse.com`,
        html: `<!DOCTYPE html><html><head><meta charset="UTF-8"/></head>
<body style="margin:0;padding:0;background:#070a0d;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
<div style="max-width:560px;margin:0 auto;color:#e2e8f0;">
  <div style="padding:36px 40px 24px;border-bottom:1px solid #1e293b;text-align:center;">
    <p style="font-size:22px;font-weight:900;color:#fff;letter-spacing:2px;margin:0">GUARDIAN POSSE</p>
    <p style="color:#34d399;font-size:11px;font-family:monospace;text-transform:uppercase;letter-spacing:2px;margin:8px 0 0">LSOA Public Bootstrap · Your Installer Is Ready</p>
  </div>
  <div style="padding:36px 40px;">
    <h2 style="color:#34d399;font-size:20px;margin:0 0 8px">Hi ${name} — your public bootstrap is ready.</h2>
    <p style="color:#94a3b8;font-size:14px;line-height:1.7;margin:0 0 28px">Run the command below on your machine. It prepares the local setup and does not include a signed native desktop binary.</p>

    <div style="background:#0f172a;border:1px solid #1e293b;border-radius:8px;padding:20px;margin-bottom:20px;">
      <p style="font-size:11px;font-weight:700;color:#64748b;font-family:monospace;text-transform:uppercase;letter-spacing:2px;margin:0 0 12px">${primaryLabel} installer</p>
      <pre style="background:#000;border:1px solid #1e293b;border-radius:6px;padding:14px;font-size:13px;color:#34d399;font-family:monospace;overflow-x:auto;white-space:pre-wrap;margin:0">${primaryCmd}</pre>
    </div>

    <div style="background:#0f172a;border:1px solid #1e293b;border-radius:8px;padding:20px;margin-bottom:28px;">
      <p style="font-size:11px;font-weight:700;color:#64748b;font-family:monospace;text-transform:uppercase;letter-spacing:2px;margin:0 0 12px">All platform downloads</p>
      <p style="font-size:13px;color:#cbd5e1;margin:0 0 8px">• <a href="${shUrl}" style="color:#60a5fa">install.sh</a> — macOS &amp; Linux (bash)</p>
      <p style="font-size:13px;color:#cbd5e1;margin:0">• <a href="${ps1Url}" style="color:#60a5fa">lsoa-install.ps1</a> — Windows (PowerShell)</p>
    </div>

    <div style="background:#0f172a;border:1px solid #1e293b;border-radius:8px;padding:20px;margin-bottom:28px;">
      <p style="font-size:11px;font-weight:700;color:#64748b;font-family:monospace;text-transform:uppercase;letter-spacing:2px;margin:0 0 12px">Before you run it</p>
      <p style="font-size:13px;color:#cbd5e1;margin:0 0 8px">1. Install Ollama: <a href="https://ollama.ai" style="color:#60a5fa">ollama.ai</a></p>
      <p style="font-size:13px;color:#cbd5e1;margin:0 0 8px">&nbsp;&nbsp;&nbsp;Then: <code style="background:#1e293b;padding:2px 6px;border-radius:4px;color:#34d399">ollama pull llama3.2</code></p>
      <p style="font-size:13px;color:#cbd5e1;margin:0 0 8px">2. Run the installer above</p>
      <p style="font-size:13px;color:#cbd5e1;margin:0">3. Edit <code style="background:#1e293b;padding:2px 5px;border-radius:3px;color:#94a3b8">~/.lsoa/config.env</code> with your Hub key</p>
    </div>

    <p style="font-size:12px;color:#475569">Questions? <a href="mailto:kojie@guardianposse.com" style="color:#60a5fa">kojie@guardianposse.com</a></p>
  </div>
  <div style="padding:20px 40px;border-top:1px solid #1e293b;text-align:center;">
    <p style="font-size:11px;color:#334155;margin:0">Guardian Posse, LLC · Provable AI Governance · guardianposse.com</p>
  </div>
</div>
</body></html>`,
      });

      if (emailSent) {
        await pool.query(
          "UPDATE lsoa_early_access SET installer_sent_at = NOW() WHERE email = $1",
          [targetEmail],
        ).catch(() => {});
      }
      console.log(`[LSOA] installer emailed to ${targetEmail} — sent=${emailSent}`);
      res.json({ ok: true, sent: emailSent });
    } catch (err) {
      console.error("[LSOA] send-installer error:", err);
      res.status(500).json({ error: "failed to send installer" });
    }
  },
);

export default router;
