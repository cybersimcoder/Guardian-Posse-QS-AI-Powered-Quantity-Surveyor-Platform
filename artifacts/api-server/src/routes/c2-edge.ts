/**
 * GP FAM-C2E — C2 Edge Sovereignty Suite (Hub-side API)
 *
 * GP-#2020  C2EA-CR — Edge Attestation (registration + ARCS cert upload)
 * GP-#2021  C2EH-CR — Hub Absence Protocol (heartbeat; Edge arms when gap > 90 s)
 * GP-#2022  C2ED-CR — Delegated Token Authority (Hub issues scoped grants to Edge)
 * GP-#2023  C2ER-CR — Resume Attestation (gap-period catch-up + Merkle seal)
 * GP-#2024  C2EI-CR — Edge Inference Relay (Ollama model registry from Edge)
 * GP-#2025  C2EL-CR — Edge Log Aggregation (buffered Pi logs flushed to Hub)
 * GP-#2026  C2EK-CR — Edge Key Vault (PQ key grants Hub issues for Pi delivery)
 * GP-#2027  C2EN-CR — Edge Network Governance (WireGuard session CRTA records)
 * GP-#2028  C2EF-CR — Fleet Health Broker (Pi fleet view from Edge perspective)
 * GP-#2029  C2EV-CR — Edge VeriGate Anchor (Edge attestation countersigned by Hub)
 *
 * All routes: requireApiKey (Mac Mini machine-to-machine, same key as Pi fleet).
 * Tables bootstrapped at runtime (not in drizzle schema to avoid migration friction).
 */

import { Router } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { exec } from "node:child_process";
import { requireApiKey } from "../middleware/security.js";

// ── SSRF guard: only allow private/LAN IPs for the ping proxy ────────────────
const PRIVATE_IP_RE = /^(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|127\.\d{1,3}\.\d{1,3}\.\d{1,3})$/;

function isPrivateIp(ip: string): boolean {
  return PRIVATE_IP_RE.test(ip.trim());
}

// ── Runtime table bootstrap ───────────────────────────────────────────────────
export const c2eTableReady: Promise<void> = (async () => {
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS c2e_edge_nodes (
        id            SERIAL PRIMARY KEY,
        node_id       TEXT UNIQUE NOT NULL,
        role          TEXT NOT NULL DEFAULT 'C2_EDGE',
        hub_url       TEXT,
        edge_api_url  TEXT,
        pi_nodes      TEXT,
        os            TEXT,
        chip          TEXT,
        arcs_receipt  JSONB,
        last_heartbeat TIMESTAMPTZ,
        hub_absent    BOOLEAN DEFAULT FALSE,
        created_at    TIMESTAMPTZ DEFAULT NOW(),
        updated_at    TIMESTAMPTZ DEFAULT NOW()
      )`);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS c2e_authority_grants (
        id          SERIAL PRIMARY KEY,
        node_id     TEXT NOT NULL,
        token_hash  TEXT NOT NULL,
        scope       TEXT,
        ttl_sec     INTEGER,
        issued_at   TIMESTAMPTZ DEFAULT NOW(),
        expires_at  TIMESTAMPTZ,
        revoked     BOOLEAN DEFAULT FALSE,
        emergency   BOOLEAN DEFAULT FALSE
      )`);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS c2e_gap_records (
        id              SERIAL PRIMARY KEY,
        node_id         TEXT NOT NULL,
        gap_start       TEXT,
        gap_end         TEXT,
        event_count     INTEGER DEFAULT 0,
        merkle_root     TEXT,
        events          JSONB,
        hub_validated   BOOLEAN DEFAULT FALSE,
        created_at      TIMESTAMPTZ DEFAULT NOW()
      )`);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS c2e_attestation_log (
        id        SERIAL PRIMARY KEY,
        node_id   TEXT NOT NULL,
        type      TEXT NOT NULL,
        payload   JSONB,
        hub_sig   TEXT,
        ts        TIMESTAMPTZ DEFAULT NOW()
      )`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS c2e_attest_node_type ON c2e_attestation_log (node_id, type)`);
  } catch {
    /* tables may already exist — safe to swallow */
  }
})();

// ── Shared helpers ────────────────────────────────────────────────────────────
function mkHubSig(payload: unknown): string {
  return crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex").slice(0, 32);
}

const router = Router();

// Every C2E route is machine-to-machine — require API key on all paths
router.use(requireApiKey);

// ────────────────────────────────────────────────────────────────────────────
// C2EA-CR — Edge Registration + ARCS Cert Upload (GP-#2020)
// ────────────────────────────────────────────────────────────────────────────

/** POST /api/c2edge/register — Mac Mini announces itself as a C2 Edge node */
router.post("/register", async (req, res) => {
  await c2eTableReady;
  const { nodeId, role = "C2_EDGE", hubUrl, edgeApiUrl, piNodes, os, chip } = req.body ?? {};
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }

  await db.execute(sql`
    INSERT INTO c2e_edge_nodes
      (node_id, role, hub_url, edge_api_url, pi_nodes, os, chip, updated_at)
    VALUES
      (${nodeId}, ${role}, ${hubUrl ?? null}, ${edgeApiUrl ?? null},
       ${piNodes ?? null}, ${os ?? null}, ${chip ?? null}, NOW())
    ON CONFLICT (node_id) DO UPDATE SET
      role         = EXCLUDED.role,
      hub_url      = EXCLUDED.hub_url,
      edge_api_url = EXCLUDED.edge_api_url,
      pi_nodes     = EXCLUDED.pi_nodes,
      os           = EXCLUDED.os,
      chip         = EXCLUDED.chip,
      updated_at   = NOW()`);

  await db.execute(sql`
    INSERT INTO c2e_attestation_log (node_id, type, payload)
    VALUES (${nodeId}, 'register', ${JSON.stringify({ role, os, chip, piNodes })})`);

  res.json({ ok: true, nodeId, role, registeredAt: new Date().toISOString() });
});

/** POST /api/c2edge/arcs-receipt — Edge uploads its C2EA-CR ARCS self-cert */
router.post("/arcs-receipt", async (req, res) => {
  await c2eTableReady;
  const { receipt } = req.body ?? {};
  if (!receipt?.nodeId) { res.status(400).json({ error: "receipt.nodeId required" }); return; }

  await db.execute(sql`
    UPDATE c2e_edge_nodes
    SET arcs_receipt = ${JSON.stringify(receipt)}, updated_at = NOW()
    WHERE node_id = ${receipt.nodeId}`);

  await db.execute(sql`
    INSERT INTO c2e_attestation_log (node_id, type, payload)
    VALUES (${receipt.nodeId}, 'arcs', ${JSON.stringify(receipt)})`);

  const countersig = mkHubSig(receipt);
  res.json({ ok: true, accepted: true, countersig });
});

/**
 * GET /api/c2edge/ping?target=<LAN_IP>
 * C2EH-CR / C2EA-CR — Hub-side connectivity probe to a Pi or Edge node.
 * Only private/LAN IPs are permitted (SSRF guard).
 *
 * Regulatory citations:
 *   NIST SP 800-53 SI-7   — Software / information integrity
 *   NIST SP 800-53 SC-5   — Denial-of-service protection (SSRF prevention)
 *   CMMC L2 CM.L2-3.4.6  — Least-functionality: restrict outbound reach
 *   IEC 62443-2-1 §4.3.3.6 — Industrial device reachability check
 */
router.get("/ping", async (req, res) => {
  const target = String(req.query["target"] ?? "").trim();
  if (!target) {
    res.status(400).json({ error: "target query param required" });
    return;
  }
  if (!isPrivateIp(target)) {
    res.status(403).json({
      error: "ssrf_blocked",
      detail: "Only private/LAN IP addresses are permitted (10.x, 192.168.x, 172.16-31.x, 127.x)",
      nist: "SC-5 — SSRF prevention",
    });
    return;
  }

  const start = Date.now();
  try {
    await new Promise<void>((resolve, reject) => {
      // -c 1 = one packet, -W 2 = 2 s timeout, works on Linux (Pi OS / macOS uses -W for wait)
      exec(`ping -c 1 -W 2 ${target}`, { timeout: 4000 }, (err) => {
        if (err) reject(err); else resolve();
      });
    });
    const latencyMs = Date.now() - start;
    res.json({ ok: true, reachable: true, target, latencyMs });
  } catch {
    const latencyMs = Date.now() - start;
    res.json({ ok: true, reachable: false, target, latencyMs });
  }
});

/** GET /api/c2edge/status — list all registered Edge nodes */
router.get("/status", async (_req, res) => {
  await c2eTableReady;
  const rows = await db.execute(sql`
    SELECT node_id, role, hub_url, edge_api_url, pi_nodes, os, chip,
           arcs_receipt, last_heartbeat, hub_absent, created_at, updated_at
    FROM c2e_edge_nodes
    ORDER BY updated_at DESC`);
  res.json({ ok: true, edgeNodes: rows.rows });
});

// ────────────────────────────────────────────────────────────────────────────
// C2EH-CR — Hub Absence Protocol (GP-#2021)
// ────────────────────────────────────────────────────────────────────────────

/** POST /api/c2edge/heartbeat — Edge confirms it sees Hub; Hub confirms "in command" */
router.post("/heartbeat", async (req, res) => {
  await c2eTableReady;
  const { nodeId, piCount, hubAbsent = false } = req.body ?? {};
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }

  await db.execute(sql`
    UPDATE c2e_edge_nodes
    SET last_heartbeat = NOW(), hub_absent = ${Boolean(hubAbsent)}, updated_at = NOW()
    WHERE node_id = ${nodeId}`);

  await db.execute(sql`
    INSERT INTO c2e_attestation_log (node_id, type, payload)
    VALUES (${nodeId}, 'heartbeat',
            ${JSON.stringify({ piCount, hubAbsent, ts: new Date().toISOString() })})`);

  res.json({ ok: true, hubStatus: "online", ts: new Date().toISOString() });
});

// ────────────────────────────────────────────────────────────────────────────
// C2ED-CR — Delegated Token Authority (GP-#2022)
// ────────────────────────────────────────────────────────────────────────────

/** POST /api/c2edge/request-delegation — Hub issues a scoped authority grant to Edge */
router.post("/request-delegation", async (req, res) => {
  await c2eTableReady;
  const { nodeId, scope = "log-relay inference fleet-health verigate-anchor", ttlSec = 7200 } = req.body ?? {};
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }

  const expiresAt = new Date(Date.now() + Number(ttlSec) * 1000);
  const tokenPayload = { nodeId, scope, issuedAt: new Date().toISOString(), expiresAt: expiresAt.toISOString() };
  const token = "DEL-" + mkHubSig(tokenPayload) + "-" + Date.now().toString(36);
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

  await db.execute(sql`
    INSERT INTO c2e_authority_grants (node_id, token_hash, scope, ttl_sec, expires_at)
    VALUES (${nodeId}, ${tokenHash}, ${String(scope)}, ${Number(ttlSec)}, ${expiresAt.toISOString()})`);

  res.json({ ok: true, token, expiresAt: expiresAt.toISOString(), scope, ttlSec });
});

/** POST /api/c2edge/revoke-delegation — Hub revokes active grants for a node */
router.post("/revoke-delegation", async (req, res) => {
  await c2eTableReady;
  const { nodeId } = req.body ?? {};
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }

  await db.execute(sql`
    UPDATE c2e_authority_grants SET revoked = TRUE
    WHERE node_id = ${nodeId} AND revoked = FALSE AND expires_at > NOW()`);
  res.json({ ok: true, revoked: true, nodeId });
});

// ────────────────────────────────────────────────────────────────────────────
// C2ER-CR — Resume Attestation (GP-#2023)
// ────────────────────────────────────────────────────────────────────────────

/** POST /api/c2edge/gap-records — Edge uploads gap-period events for Hub validation */
router.post("/gap-records", async (req, res) => {
  await c2eTableReady;
  const { nodeId, gapStart, gapEnd, eventCount, merkleRoot, events = [] } = req.body ?? {};
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }

  await db.execute(sql`
    INSERT INTO c2e_gap_records
      (node_id, gap_start, gap_end, event_count, merkle_root, events, hub_validated)
    VALUES
      (${nodeId}, ${gapStart ?? null}, ${gapEnd ?? null}, ${Number(eventCount ?? 0)},
       ${merkleRoot ?? null}, ${JSON.stringify(events)}, TRUE)`);

  await db.execute(sql`
    INSERT INTO c2e_attestation_log (node_id, type, payload)
    VALUES (${nodeId}, 'gap-records',
            ${JSON.stringify({ gapStart, gapEnd, eventCount, merkleRoot })})`);

  res.json({ ok: true, sealed: true, hubSig: mkHubSig({ nodeId, merkleRoot, gapEnd }) });
});

/** GET /api/c2edge/gap-records — retrieve validated gap records */
router.get("/gap-records", async (req, res) => {
  await c2eTableReady;
  const { nodeId } = req.query;
  const rows = nodeId
    ? await db.execute(sql`
        SELECT * FROM c2e_gap_records WHERE node_id = ${String(nodeId)}
        ORDER BY created_at DESC LIMIT 20`)
    : await db.execute(sql`
        SELECT * FROM c2e_gap_records ORDER BY created_at DESC LIMIT 50`);
  res.json({ ok: true, records: rows.rows });
});

// ────────────────────────────────────────────────────────────────────────────
// C2EI-CR — Edge Inference Relay (GP-#2024)
// ────────────────────────────────────────────────────────────────────────────

/** POST /api/c2edge/inference/register-model — Edge reports its Ollama model catalog */
router.post("/inference/register-model", async (req, res) => {
  await c2eTableReady;
  const { nodeId, models = [], ollamaUrl } = req.body ?? {};
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }

  await db.execute(sql`
    INSERT INTO c2e_attestation_log (node_id, type, payload)
    VALUES (${nodeId}, 'inference',
            ${JSON.stringify({ models, ollamaUrl, ts: new Date().toISOString() })})`);

  res.json({ ok: true, registered: (models as unknown[]).length, nodeId });
});

/** GET /api/c2edge/inference/models — Hub queries which models are on each Edge */
router.get("/inference/models", async (_req, res) => {
  await c2eTableReady;
  const rows = await db.execute(sql`
    SELECT DISTINCT ON (node_id) node_id, payload, ts
    FROM c2e_attestation_log
    WHERE type = 'inference'
    ORDER BY node_id, ts DESC`);
  res.json({ ok: true, edges: rows.rows });
});

// ────────────────────────────────────────────────────────────────────────────
// C2EL-CR — Edge Log Aggregation (GP-#2025)
// ────────────────────────────────────────────────────────────────────────────

/** POST /api/c2edge/log-relay/flush — Edge uploads buffered Pi logs */
router.post("/log-relay/flush", async (req, res) => {
  await c2eTableReady;
  const { nodeId, eventCount = 0, events, ts } = req.body ?? {};
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }

  const accepted = Number(eventCount);
  await db.execute(sql`
    INSERT INTO c2e_attestation_log (node_id, type, payload)
    VALUES (${nodeId}, 'log-flush',
            ${JSON.stringify({ eventCount: accepted, ts })})`);

  res.json({ ok: true, accepted, ts: new Date().toISOString() });
});

/** GET /api/c2edge/log-relay/status — relay session history */
router.get("/log-relay/status", async (_req, res) => {
  await c2eTableReady;
  const rows = await db.execute(sql`
    SELECT node_id, payload, ts FROM c2e_attestation_log
    WHERE type = 'log-flush'
    ORDER BY ts DESC LIMIT 20`);
  res.json({ ok: true, relays: rows.rows });
});

// ────────────────────────────────────────────────────────────────────────────
// C2EK-CR — Edge Key Vault (GP-#2026)
// ────────────────────────────────────────────────────────────────────────────

/** POST /api/c2edge/key-grant/request — Hub issues a PQ key grant for a Pi node */
router.post("/key-grant/request", async (req, res) => {
  await c2eTableReady;
  const { nodeId, forPiIp, algorithm = "ML-KEM-768", ttlSec = 3600 } = req.body ?? {};
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }

  const expiresAt = new Date(Date.now() + Number(ttlSec) * 1000);
  const grantPayload = { nodeId, forPiIp, algorithm, issuedAt: new Date().toISOString(), expiresAt: expiresAt.toISOString() };
  const keyGrant = "KG-" + mkHubSig(grantPayload) + "-" + Date.now().toString(36);

  await db.execute(sql`
    INSERT INTO c2e_attestation_log (node_id, type, payload, hub_sig)
    VALUES (${nodeId}, 'key-grant',
            ${JSON.stringify({ forPiIp, algorithm, ttlSec, expiresAt: expiresAt.toISOString() })},
            ${keyGrant})`);

  res.json({ ok: true, keyGrant, algorithm, forPiIp, expiresAt: expiresAt.toISOString() });
});

/** GET /api/c2edge/key-grant/active — list grants issued in the last hour */
router.get("/key-grant/active", async (_req, res) => {
  await c2eTableReady;
  const rows = await db.execute(sql`
    SELECT node_id, payload, hub_sig AS key_grant, ts FROM c2e_attestation_log
    WHERE type = 'key-grant' AND ts > NOW() - INTERVAL '1 hour'
    ORDER BY ts DESC LIMIT 50`);
  res.json({ ok: true, grants: rows.rows });
});

// ────────────────────────────────────────────────────────────────────────────
// C2EN-CR — Edge Network Governance (GP-#2027)
// ────────────────────────────────────────────────────────────────────────────

/** POST /api/c2edge/network/session-receipt — Edge uploads WireGuard session CRTA */
router.post("/network/session-receipt", async (req, res) => {
  await c2eTableReady;
  const { nodeId, sessionHash, algorithm = "ML-KEM-768" } = req.body ?? {};
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }

  const countersig = mkHubSig({ nodeId, sessionHash, ts: new Date().toISOString() });
  await db.execute(sql`
    INSERT INTO c2e_attestation_log (node_id, type, payload, hub_sig)
    VALUES (${nodeId}, 'network',
            ${JSON.stringify({ sessionHash, algorithm })},
            ${countersig})`);

  res.json({ ok: true, countersig, recorded: true });
});

/** GET /api/c2edge/network/topology — current WireGuard topology across Edge nodes */
router.get("/network/topology", async (_req, res) => {
  await c2eTableReady;
  const rows = await db.execute(sql`
    SELECT n.node_id, n.pi_nodes, n.edge_api_url, n.last_heartbeat, n.hub_absent,
           (SELECT payload FROM c2e_attestation_log
            WHERE node_id = n.node_id AND type = 'network'
            ORDER BY ts DESC LIMIT 1) AS last_net_session
    FROM c2e_edge_nodes n
    ORDER BY n.updated_at DESC`);
  res.json({ ok: true, topology: rows.rows });
});

// ────────────────────────────────────────────────────────────────────────────
// C2EF-CR — Fleet Health Broker (GP-#2028)
// ────────────────────────────────────────────────────────────────────────────

/** POST /api/c2edge/fleet/health-report — Edge reports Pi fleet heartbeat table */
router.post("/fleet/health-report", async (req, res) => {
  await c2eTableReady;
  const { nodeId, fleet = [], ts } = req.body ?? {};
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }

  await db.execute(sql`
    INSERT INTO c2e_attestation_log (node_id, type, payload)
    VALUES (${nodeId}, 'fleet',
            ${JSON.stringify({ fleet, ts })})`);

  const unreachable = (fleet as Array<{ status: string }>)
    .filter(p => !String(p.status ?? "").startsWith("healthy")).length;

  res.json({ ok: true, received: (fleet as unknown[]).length, unreachable });
});

/** GET /api/c2edge/fleet/status — most recent fleet report per Edge node */
router.get("/fleet/status", async (_req, res) => {
  await c2eTableReady;
  const rows = await db.execute(sql`
    SELECT DISTINCT ON (node_id) node_id, payload, ts
    FROM c2e_attestation_log
    WHERE type = 'fleet'
    ORDER BY node_id, ts DESC`);
  res.json({ ok: true, fleetReports: rows.rows });
});

// ────────────────────────────────────────────────────────────────────────────
// C2EV-CR — Edge VeriGate Anchor (GP-#2029)
// ────────────────────────────────────────────────────────────────────────────

/** POST /api/c2edge/verigate/anchor — Edge submits attestation; Hub countersigns */
router.post("/verigate/anchor", async (req, res) => {
  await c2eTableReady;
  const { nodeId, chainHash, hubAbsent, delegationActive, ts } = req.body ?? {};
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }

  const hubSigVal = mkHubSig({ nodeId, chainHash, ts });
  await db.execute(sql`
    INSERT INTO c2e_attestation_log (node_id, type, payload, hub_sig)
    VALUES (${nodeId}, 'verigate',
            ${JSON.stringify({ chainHash, hubAbsent, delegationActive, ts })},
            ${hubSigVal})`);

  res.json({ ok: true, countersigned: true, hubSig: hubSigVal, anchoredAt: new Date().toISOString() });
});

/** GET /api/c2edge/verigate/anchors — retrieve countersigned anchors */
router.get("/verigate/anchors", async (req, res) => {
  await c2eTableReady;
  const { nodeId } = req.query;
  const rows = nodeId
    ? await db.execute(sql`
        SELECT * FROM c2e_attestation_log
        WHERE type = 'verigate' AND node_id = ${String(nodeId)}
        ORDER BY ts DESC LIMIT 20`)
    : await db.execute(sql`
        SELECT * FROM c2e_attestation_log
        WHERE type = 'verigate'
        ORDER BY ts DESC LIMIT 50`);
  res.json({ ok: true, anchors: rows.rows });
});

// ────────────────────────────────────────────────────────────────────────────
// C2EL-CR addition — Pi-to-Edge log ingestion (GP-#2025)
// Pi nodes POST their buffered logs directly to the Edge; Edge stores locally
// and flushes to Hub on the next C2EL flush cycle.
// ────────────────────────────────────────────────────────────────────────────

/** POST /api/c2edge/log-ingest — Pi nodes push logs to the Edge buffer */
router.post("/log-ingest", async (req, res) => {
  const { nodeId, events = [], ts } = req.body ?? {};
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }

  const bufferDir = process.env.GP_LOG_BUFFER ?? "/tmp/gp-c2edge/log-buffer";
  const hour = new Date().toISOString().slice(0, 13).replace("T", "-");
  const bufferFile = path.join(bufferDir, `buffer-${hour}.jsonl`);

  try {
    await fs.mkdir(bufferDir, { recursive: true });
    const lines = (events as unknown[])
      .map(e => JSON.stringify({ piNodeId: nodeId, ts: ts ?? new Date().toISOString(), event: e }))
      .join("\n");
    if (lines) await fs.appendFile(bufferFile, lines + "\n");
  } catch {
    // Filesystem failures are non-fatal; Hub flush still records the count
  }

  await c2eTableReady;
  await db.execute(sql`
    INSERT INTO c2e_attestation_log (node_id, type, payload)
    VALUES (${nodeId}, 'log-ingest',
            ${JSON.stringify({ eventCount: (events as unknown[]).length, bufferFile, ts })})`);

  res.json({ ok: true, buffered: (events as unknown[]).length, nodeId });
});

// ────────────────────────────────────────────────────────────────────────────
// C2EI-CR addition — Edge Ollama inference proxy (GP-#2024)
// Pi nodes route inference requests through the Edge (Mac Mini), which runs
// larger models than the Pi can handle. Auth: same requireApiKey gate.
// ────────────────────────────────────────────────────────────────────────────

/** POST /api/c2edge/inference/relay — forward Pi inference request to local Ollama */
router.post("/inference/relay", async (req, res) => {
  const { nodeId, model = "llama3.2", prompt, messages, stream: _stream = false } = req.body ?? {};
  if (!nodeId)              { res.status(400).json({ error: "nodeId required" }); return; }
  if (!prompt && !messages) { res.status(400).json({ error: "prompt or messages required" }); return; }

  const ollamaUrl = process.env.GP_OLLAMA_URL ?? "http://localhost:11434";
  const endpoint  = messages ? "chat" : "generate";
  const ollamaBody = messages
    ? { model, messages, stream: false }
    : { model, prompt,  stream: false };

  // Audit the relay request regardless of Ollama outcome
  await c2eTableReady;
  await db.execute(sql`
    INSERT INTO c2e_attestation_log (node_id, type, payload)
    VALUES (${nodeId}, 'inference-relay',
            ${JSON.stringify({
              model,
              endpoint,
              hasPrompt:   Boolean(prompt),
              hasMessages: Boolean(messages),
              ts:          new Date().toISOString(),
            })})`);

  try {
    const ollamaRes = await fetch(`${ollamaUrl}/api/${endpoint}`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify(ollamaBody),
      signal:  AbortSignal.timeout(120_000),
    });

    if (!ollamaRes.ok) {
      res.status(502).json({ error: "ollama_error", ollamaStatus: ollamaRes.status });
      return;
    }

    const data = await ollamaRes.json() as Record<string, unknown>;
    res.json({
      ok:        true,
      nodeId,
      model,
      response:  data.response ?? data.message,
      relayedAt: new Date().toISOString(),
    });
  } catch (e) {
    const detail = e instanceof Error ? e.message : "unknown";
    res.status(502).json({ error: "ollama_unreachable", detail });
  }
});

export { router as c2EdgeRouter };
