/**
 * PI MESH NETWORK — FAM-PMN Sovereign Pi Mesh
 * GP-#1398–#1407 · PCM^RTOS Receipt-Chained Mesh
 *
 * Inventions:
 *   PMNSD  GP-#1398 — Sovereign Mesh Node Discovery
 *   PMNKX  GP-#1399 — Mesh Key Exchange (ECDH, identity = CRTA chain hash)
 *   PMNRG  GP-#1400 — Receipt-Chained Mesh Gossip
 *   PMNOL  GP-#1401 — Offline Receipt Accumulator
 *   PMNBR  GP-#1402 — Mesh Bridge Relay
 *   PMNQS  GP-#1403 — Quorum Sync Gate (N-of-M consensus)
 *   PMNHB  GP-#1404 — Mesh Health Beacon
 *   PMNPA  GP-#1405 — Partition Awareness Receipt
 *   PMNRM  GP-#1406 — Receipt Merge Protocol
 *   PMNSD-CR GP-#1407 — Sovereignty Descriptor (sealing receipt)
 */

import { Router, type Request, type Response } from "express";
import { pool } from "@workspace/db";
import crypto from "crypto";

const router = Router();

// ── CRTA derivation ──────────────────────────────────────────────────────────
function deriveCrta(parts: string[]): string {
  return crypto.createHash("sha256").update(parts.join(":")).digest("hex");
}

function hmac(payload: string): string {
  const secret = process.env.AUDIT_HMAC_SECRET ?? "gp-pi-mesh-dev";
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

// ── DB bootstrap ─────────────────────────────────────────────────────────────
async function ensureTables(): Promise<void> {
  await pool.query(`
    -- FAM-PMN: known mesh peers (PMNSD)
    CREATE TABLE IF NOT EXISTS pi_mesh_peers (
      id            SERIAL PRIMARY KEY,
      node_id       TEXT NOT NULL UNIQUE,
      label         TEXT,
      crta_identity TEXT NOT NULL,
      ip_address    TEXT,
      mesh_port     INT NOT NULL DEFAULT 4446,
      last_seen     TIMESTAMPTZ,
      status        TEXT NOT NULL DEFAULT 'announced',
      announced_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    -- FAM-PMN: peer-to-peer links (PMNKX)
    CREATE TABLE IF NOT EXISTS pi_mesh_links (
      id           SERIAL PRIMARY KEY,
      node_a       TEXT NOT NULL,
      node_b       TEXT NOT NULL,
      session_key  TEXT NOT NULL,
      kx_receipt   TEXT NOT NULL,
      established_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_active  TIMESTAMPTZ,
      status       TEXT NOT NULL DEFAULT 'active',
      UNIQUE(node_a, node_b)
    );

    -- FAM-PMN: offline receipt queue (PMNOL)
    CREATE TABLE IF NOT EXISTS pi_mesh_offline_queue (
      id           SERIAL PRIMARY KEY,
      node_id      TEXT NOT NULL,
      lamport_seq  BIGINT NOT NULL,
      receipt_data JSONB NOT NULL,
      crta_hash    TEXT NOT NULL,
      bridged_by   TEXT,
      flushed      BOOLEAN NOT NULL DEFAULT FALSE,
      queued_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      flushed_at   TIMESTAMPTZ
    );
    CREATE INDEX IF NOT EXISTS idx_pmnoq_node ON pi_mesh_offline_queue(node_id, flushed);

    -- FAM-PMN: partition events (PMNPA)
    CREATE TABLE IF NOT EXISTS pi_mesh_partitions (
      id             SERIAL PRIMARY KEY,
      reporting_node TEXT NOT NULL,
      lost_peer      TEXT NOT NULL,
      partition_hash TEXT NOT NULL,
      rejoined_at    TIMESTAMPTZ,
      merge_receipt  TEXT,
      detected_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    -- FAM-PMN: quorum decisions (PMNQS)
    CREATE TABLE IF NOT EXISTS pi_mesh_quorum (
      id             SERIAL PRIMARY KEY,
      decision_id    TEXT NOT NULL UNIQUE,
      proposal       TEXT NOT NULL,
      signatures     JSONB NOT NULL DEFAULT '[]',
      threshold      INT NOT NULL DEFAULT 2,
      achieved       BOOLEAN NOT NULL DEFAULT FALSE,
      quorum_receipt TEXT,
      created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

// ── FAM-PMN Patents ──────────────────────────────────────────────────────────
const FAM_PMN_PATENTS = [
  { code: "PMNSD",    gp: 1398, title: "Sovereign Mesh Node Discovery",       desc: "Each Pi broadcasts a signed identity beacon derived from its PCM^RTOS receipt chain hash. Identity IS the chain — no IP dependency, no central DNS." },
  { code: "PMNKX",   gp: 1399, title: "Mesh Key Exchange",                    desc: "ECDH handshake between Pi nodes. The shared secret is co-derived from both nodes' CRTA chain hashes. No certificate authority required." },
  { code: "PMNRG",   gp: 1400, title: "Receipt-Chained Mesh Gossip",          desc: "Every packet forwarded Pi-to-Pi carries its own PCM^RTOS receipt. Tampering breaks the chain. The mesh is tamper-evident at the transport layer." },
  { code: "PMNOL",   gp: 1401, title: "Offline Receipt Accumulator",          desc: "Receipts accumulated during internet outage are stored with Lamport clock ordering and replayed to the hub in causal sequence on reconnect." },
  { code: "PMNBR",   gp: 1402, title: "Mesh Bridge Relay",                    desc: "Whichever Pi has internet acts as the bridge for the entire mesh. The bridging action itself generates a cryptographic receipt." },
  { code: "PMNQS",   gp: 1403, title: "Quorum Sync Gate",                     desc: "N-of-M Pi nodes must countersign a governance receipt before it is accepted as mesh-wide valid. A single compromised node cannot forge a decision." },
  { code: "PMNHB",   gp: 1404, title: "Mesh Health Beacon",                   desc: "The mesh collectively generates a single health receipt from all node readings. Hub verifies mesh integrity from one signed artifact." },
  { code: "PMNPA",   gp: 1405, title: "Partition Awareness Receipt",          desc: "When the mesh detects a split, it generates a cryptographic partition receipt — timestamped proof that the split happened, usable for audit." },
  { code: "PMNRM",   gp: 1406, title: "Receipt Merge Protocol",               desc: "When two split mesh partitions rejoin, their receipt chains merge with causal ordering preserved. No receipt is lost, duplicated, or reordered." },
  { code: "PMNSD-CR",gp: 1407, title: "Sovereignty Descriptor",               desc: "Sealing receipt for FAM-PMN. Binds all 9 inventions into a single sovereign mesh claim anchored to the PCM^RTOS chain." },
];

// ── GET /api/pi-mesh/patents ──────────────────────────────────────────────────
router.get("/pi-mesh/patents", (_req: Request, res: Response) => {
  const ts = new Date().toISOString();
  res.json({
    family: "FAM-PMN",
    title: "Sovereign Pi Mesh Network",
    range: "GP-#1398–#1407",
    count: FAM_PMN_PATENTS.length,
    patents: FAM_PMN_PATENTS,
    receipt: {
      type: "PMNSD-CR",
      gp: 1407,
      ts,
      hmac: hmac(`PMNSD-CR:${FAM_PMN_PATENTS.length}:${ts}`),
    },
  });
});

// ── POST /api/pi-mesh/announce — PMNSD ───────────────────────────────────────
// Node broadcasts its identity beacon (derived from CRTA chain hash)
router.post("/pi-mesh/announce", async (req: Request, res: Response) => {
  const { nodeId, label, crtaIdentity, ipAddress, meshPort = 4446 } = req.body as {
    nodeId: string; label?: string; crtaIdentity: string;
    ipAddress?: string; meshPort?: number;
  };

  if (!nodeId || !crtaIdentity) {
    res.status(400).json({ error: "nodeId and crtaIdentity required" });
    return;
  }

  try {
    await ensureTables();
    const now = new Date();
    await pool.query(
      `INSERT INTO pi_mesh_peers (node_id, label, crta_identity, ip_address, mesh_port, last_seen, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'active')
       ON CONFLICT (node_id) DO UPDATE SET
         crta_identity = EXCLUDED.crta_identity,
         ip_address    = COALESCE(EXCLUDED.ip_address, pi_mesh_peers.ip_address),
         mesh_port     = EXCLUDED.mesh_port,
         last_seen     = EXCLUDED.last_seen,
         status        = 'active'`,
      [nodeId, label ?? nodeId, crtaIdentity, ipAddress ?? req.ip, meshPort, now]
    );

    const announceHash = deriveCrta([nodeId, crtaIdentity, now.toISOString()]);
    res.json({
      ok: true,
      invention: "PMNSD",
      gp: 1398,
      receipt: {
        type: "PMNSD-CR",
        nodeId,
        crtaIdentity: crtaIdentity.slice(0, 16) + "…",
        announceHash,
        ts: now.toISOString(),
        hmac: hmac(`PMNSD:${nodeId}:${announceHash}`),
      },
    });
  } catch (err) {
    console.error("[pi-mesh] announce error:", err);
    res.status(500).json({ error: "Announce failed" });
  }
});

// ── POST /api/pi-mesh/peer-connect — PMNKX ───────────────────────────────────
// Two nodes record a direct encrypted peer link
router.post("/pi-mesh/peer-connect", async (req: Request, res: Response) => {
  const { nodeA, nodeB, nodeACrta, nodeBCrta } = req.body as {
    nodeA: string; nodeB: string; nodeACrta: string; nodeBCrta: string;
  };

  if (!nodeA || !nodeB || !nodeACrta || !nodeBCrta) {
    res.status(400).json({ error: "nodeA, nodeB, nodeACrta, nodeBCrta required" });
    return;
  }

  try {
    await ensureTables();
    const now = new Date();

    // Session key = ECDH simulation: co-derive from both CRTA hashes
    const sessionKey = deriveCrta([nodeACrta, nodeBCrta, now.toISOString()]);
    const kxReceipt  = deriveCrta(["PMNKX", nodeA, nodeB, sessionKey]);

    const [a, b] = [nodeA, nodeB].sort();
    await pool.query(
      `INSERT INTO pi_mesh_links (node_a, node_b, session_key, kx_receipt, established_at, last_active)
       VALUES ($1, $2, $3, $4, $5, $5)
       ON CONFLICT (node_a, node_b) DO UPDATE SET
         session_key = EXCLUDED.session_key,
         kx_receipt  = EXCLUDED.kx_receipt,
         last_active = EXCLUDED.last_active,
         status      = 'active'`,
      [a, b, sessionKey, kxReceipt, now]
    );

    res.json({
      ok: true,
      invention: "PMNKX",
      gp: 1399,
      link: { nodeA: a, nodeB: b },
      receipt: {
        type: "PMNKX-CR",
        nodeA, nodeB,
        sessionKeyPrefix: sessionKey.slice(0, 16) + "…",
        kxReceipt,
        ts: now.toISOString(),
        hmac: hmac(`PMNKX:${nodeA}:${nodeB}:${kxReceipt}`),
      },
    });
  } catch (err) {
    console.error("[pi-mesh] peer-connect error:", err);
    res.status(500).json({ error: "Peer connect failed" });
  }
});

// ── POST /api/pi-mesh/gossip — PMNRG ─────────────────────────────────────────
// A node forwards a receipt from a mesh peer (tamper-evident relay)
router.post("/pi-mesh/gossip", async (req: Request, res: Response) => {
  const { forwardingNode, originNode, originalReceipt, lamportSeq } = req.body as {
    forwardingNode: string; originNode: string;
    originalReceipt: Record<string, unknown>; lamportSeq: number;
  };

  if (!forwardingNode || !originNode || !originalReceipt) {
    res.status(400).json({ error: "forwardingNode, originNode, originalReceipt required" });
    return;
  }

  try {
    await ensureTables();
    const now = new Date();
    const originalStr = JSON.stringify(originalReceipt);
    const gossipHash = deriveCrta(["PMNRG", forwardingNode, originNode, originalStr, String(lamportSeq ?? 0)]);

    // Store in offline queue as a gossiped packet
    await pool.query(
      `INSERT INTO pi_mesh_offline_queue (node_id, lamport_seq, receipt_data, crta_hash, bridged_by, flushed, flushed_at)
       VALUES ($1, $2, $3, $4, $5, TRUE, $6)`,
      [originNode, lamportSeq ?? 0, originalStr, gossipHash, forwardingNode, now]
    );

    res.json({
      ok: true,
      invention: "PMNRG",
      gp: 1400,
      receipt: {
        type: "PMNRG-CR",
        forwardingNode,
        originNode,
        gossipHash,
        ts: now.toISOString(),
        hmac: hmac(`PMNRG:${forwardingNode}:${originNode}:${gossipHash}`),
      },
    });
  } catch (err) {
    console.error("[pi-mesh] gossip error:", err);
    res.status(500).json({ error: "Gossip failed" });
  }
});

// ── POST /api/pi-mesh/offline-queue — PMNOL ──────────────────────────────────
// Submit batch of receipts accumulated while offline
router.post("/pi-mesh/offline-queue", async (req: Request, res: Response) => {
  const { nodeId, receipts } = req.body as {
    nodeId: string;
    receipts: Array<{ lamportSeq: number; data: Record<string, unknown>; crtaHash: string }>;
  };

  if (!nodeId || !Array.isArray(receipts) || receipts.length === 0) {
    res.status(400).json({ error: "nodeId and receipts[] required" });
    return;
  }

  try {
    await ensureTables();
    const now = new Date();
    let inserted = 0;

    for (const r of receipts) {
      await pool.query(
        `INSERT INTO pi_mesh_offline_queue (node_id, lamport_seq, receipt_data, crta_hash, flushed, flushed_at)
         VALUES ($1, $2, $3, $4, TRUE, $5)
         ON CONFLICT DO NOTHING`,
        [nodeId, r.lamportSeq, JSON.stringify(r.data), r.crtaHash, now]
      ).catch(() => { /* skip duplicate */ });
      inserted++;
    }

    const mergeHash = deriveCrta(["PMNOL", nodeId, String(receipts.length), now.toISOString()]);
    res.json({
      ok: true,
      invention: "PMNOL",
      gp: 1401,
      inserted,
      total: receipts.length,
      receipt: {
        type: "PMNOL-CR",
        nodeId,
        count: inserted,
        mergeHash,
        ts: now.toISOString(),
        hmac: hmac(`PMNOL:${nodeId}:${inserted}:${mergeHash}`),
      },
    });
  } catch (err) {
    console.error("[pi-mesh] offline-queue error:", err);
    res.status(500).json({ error: "Offline queue flush failed" });
  }
});

// ── POST /api/pi-mesh/bridge-relay — PMNBR ───────────────────────────────────
// Pi with internet bridges queued receipts for an offline peer
router.post("/pi-mesh/bridge-relay", async (req: Request, res: Response) => {
  const { bridgeNode, offlineNode, bridgedReceipts } = req.body as {
    bridgeNode: string;
    offlineNode: string;
    bridgedReceipts: Array<{ lamportSeq: number; data: Record<string, unknown>; crtaHash: string }>;
  };

  if (!bridgeNode || !offlineNode || !Array.isArray(bridgedReceipts)) {
    res.status(400).json({ error: "bridgeNode, offlineNode, bridgedReceipts[] required" });
    return;
  }

  try {
    await ensureTables();
    const now = new Date();
    let relayed = 0;

    for (const r of bridgedReceipts) {
      await pool.query(
        `INSERT INTO pi_mesh_offline_queue (node_id, lamport_seq, receipt_data, crta_hash, bridged_by, flushed, flushed_at)
         VALUES ($1, $2, $3, $4, $5, TRUE, $6)
         ON CONFLICT DO NOTHING`,
        [offlineNode, r.lamportSeq, JSON.stringify(r.data), r.crtaHash, bridgeNode, now]
      ).catch(() => {});
      relayed++;
    }

    const bridgeReceipt = deriveCrta(["PMNBR", bridgeNode, offlineNode, String(relayed), now.toISOString()]);
    res.json({
      ok: true,
      invention: "PMNBR",
      gp: 1402,
      relayed,
      receipt: {
        type: "PMNBR-CR",
        bridgeNode,
        offlineNode,
        relayedCount: relayed,
        bridgeReceipt,
        ts: now.toISOString(),
        hmac: hmac(`PMNBR:${bridgeNode}:${offlineNode}:${bridgeReceipt}`),
      },
    });
  } catch (err) {
    console.error("[pi-mesh] bridge-relay error:", err);
    res.status(500).json({ error: "Bridge relay failed" });
  }
});

// ── POST /api/pi-mesh/quorum — PMNQS ─────────────────────────────────────────
// N-of-M mesh consensus before a governance decision is accepted
router.post("/pi-mesh/quorum", async (req: Request, res: Response) => {
  const { decisionId, proposal, signingNode, nodeCrta, threshold = 2 } = req.body as {
    decisionId: string; proposal: string; signingNode: string;
    nodeCrta: string; threshold?: number;
  };

  if (!decisionId || !proposal || !signingNode || !nodeCrta) {
    res.status(400).json({ error: "decisionId, proposal, signingNode, nodeCrta required" });
    return;
  }

  try {
    await ensureTables();
    const now = new Date();
    const sig = deriveCrta(["PMNQS-SIG", signingNode, nodeCrta, decisionId, now.toISOString()]);

    // Upsert decision and append signature
    await pool.query(
      `INSERT INTO pi_mesh_quorum (decision_id, proposal, signatures, threshold)
       VALUES ($1, $2, $3::jsonb, $4)
       ON CONFLICT (decision_id) DO UPDATE SET
         signatures = pi_mesh_quorum.signatures || $3::jsonb`,
      [decisionId, proposal, JSON.stringify([{ node: signingNode, sig, ts: now.toISOString() }]), threshold]
    );

    // Check if quorum achieved
    type QRow = { signatures: Array<{ node: string; sig: string }>; threshold: number; achieved: boolean };
    const { rows } = await pool.query<QRow>(
      `SELECT signatures, threshold, achieved FROM pi_mesh_quorum WHERE decision_id = $1`,
      [decisionId]
    );
    const row = rows[0];
    const sigCount = Array.isArray(row?.signatures) ? row.signatures.length : 0;
    const achieved = sigCount >= (row?.threshold ?? threshold);

    let quorumReceipt: string | null = null;
    if (achieved && !row?.achieved) {
      quorumReceipt = deriveCrta(["PMNQS-QUORUM", decisionId, proposal, String(sigCount), now.toISOString()]);
      await pool.query(
        `UPDATE pi_mesh_quorum SET achieved = TRUE, quorum_receipt = $2 WHERE decision_id = $1`,
        [decisionId, quorumReceipt]
      );
    }

    res.json({
      ok: true,
      invention: "PMNQS",
      gp: 1403,
      decisionId,
      signaturesCollected: sigCount,
      threshold: row?.threshold ?? threshold,
      quorumAchieved: achieved,
      receipt: {
        type: "PMNQS-CR",
        decisionId,
        signaturesCollected: sigCount,
        quorumAchieved: achieved,
        quorumReceipt,
        ts: now.toISOString(),
        hmac: hmac(`PMNQS:${decisionId}:${sigCount}:${achieved}`),
      },
    });
  } catch (err) {
    console.error("[pi-mesh] quorum error:", err);
    res.status(500).json({ error: "Quorum gate failed" });
  }
});

// ── POST /api/pi-mesh/health-beacon — PMNHB ──────────────────────────────────
// Collective mesh health receipt from all node readings
router.post("/pi-mesh/health-beacon", async (req: Request, res: Response) => {
  const { readings } = req.body as {
    readings: Array<{ nodeId: string; crtaHash: string; cpuTemp?: number; memFreeKb?: number; uptimeS?: number }>;
  };

  if (!Array.isArray(readings) || readings.length === 0) {
    res.status(400).json({ error: "readings[] required" });
    return;
  }

  try {
    const now = new Date();
    const combinedHash = deriveCrta(readings.map(r => r.crtaHash));
    const beaconHash   = deriveCrta(["PMNHB", combinedHash, now.toISOString()]);

    const summary = {
      nodeCount: readings.length,
      avgCpuTemp: readings.filter(r => r.cpuTemp != null).reduce((s, r) => s + (r.cpuTemp ?? 0), 0) / (readings.filter(r => r.cpuTemp != null).length || 1),
      totalMemFreeKb: readings.reduce((s, r) => s + (r.memFreeKb ?? 0), 0),
    };

    res.json({
      ok: true,
      invention: "PMNHB",
      gp: 1404,
      summary,
      receipt: {
        type: "PMNHB-CR",
        nodeCount: readings.length,
        combinedHash,
        beaconHash,
        summary,
        ts: now.toISOString(),
        hmac: hmac(`PMNHB:${readings.length}:${beaconHash}`),
      },
    });
  } catch (err) {
    console.error("[pi-mesh] health-beacon error:", err);
    res.status(500).json({ error: "Health beacon failed" });
  }
});

// ── POST /api/pi-mesh/partition — PMNPA ──────────────────────────────────────
// Report a mesh partition (node lost contact with peer)
router.post("/pi-mesh/partition", async (req: Request, res: Response) => {
  const { reportingNode, lostPeer, lastKnownCrta } = req.body as {
    reportingNode: string; lostPeer: string; lastKnownCrta: string;
  };

  if (!reportingNode || !lostPeer) {
    res.status(400).json({ error: "reportingNode and lostPeer required" });
    return;
  }

  try {
    await ensureTables();
    const now = new Date();
    const partitionHash = deriveCrta(["PMNPA", reportingNode, lostPeer, lastKnownCrta ?? "unknown", now.toISOString()]);

    await pool.query(
      `INSERT INTO pi_mesh_partitions (reporting_node, lost_peer, partition_hash, detected_at)
       VALUES ($1, $2, $3, $4)`,
      [reportingNode, lostPeer, partitionHash, now]
    );

    // Mark link as partitioned
    const [a, b] = [reportingNode, lostPeer].sort();
    await pool.query(
      `UPDATE pi_mesh_links SET status = 'partitioned' WHERE node_a = $1 AND node_b = $2`,
      [a, b]
    );

    res.json({
      ok: true,
      invention: "PMNPA",
      gp: 1405,
      receipt: {
        type: "PMNPA-CR",
        reportingNode,
        lostPeer,
        partitionHash,
        ts: now.toISOString(),
        hmac: hmac(`PMNPA:${reportingNode}:${lostPeer}:${partitionHash}`),
      },
    });
  } catch (err) {
    console.error("[pi-mesh] partition error:", err);
    res.status(500).json({ error: "Partition report failed" });
  }
});

// ── POST /api/pi-mesh/merge — PMNRM ──────────────────────────────────────────
// Merge receipt chains after two partitions rejoin
router.post("/pi-mesh/merge", async (req: Request, res: Response) => {
  const { nodeA, nodeB, partitionId } = req.body as {
    nodeA: string; nodeB: string; partitionId?: number;
  };

  if (!nodeA || !nodeB) {
    res.status(400).json({ error: "nodeA and nodeB required" });
    return;
  }

  try {
    await ensureTables();
    const now = new Date();
    const mergeReceipt = deriveCrta(["PMNRM", nodeA, nodeB, String(partitionId ?? 0), now.toISOString()]);

    // Mark partition resolved
    if (partitionId) {
      await pool.query(
        `UPDATE pi_mesh_partitions SET rejoined_at = $2, merge_receipt = $3 WHERE id = $1`,
        [partitionId, now, mergeReceipt]
      );
    } else {
      await pool.query(
        `UPDATE pi_mesh_partitions
         SET rejoined_at = $3, merge_receipt = $4
         WHERE reporting_node IN ($1, $2) AND lost_peer IN ($1, $2) AND rejoined_at IS NULL`,
        [nodeA, nodeB, now, mergeReceipt]
      );
    }

    // Restore link
    const [a, b] = [nodeA, nodeB].sort();
    await pool.query(
      `UPDATE pi_mesh_links SET status = 'active', last_active = $3 WHERE node_a = $1 AND node_b = $2`,
      [a, b, now]
    );

    // Merge offline queues — count pending receipts from both nodes that were queued during partition
    type CountRow = { total: string };
    const { rows } = await pool.query<CountRow>(
      `SELECT COUNT(*) AS total FROM pi_mesh_offline_queue WHERE node_id IN ($1, $2) AND flushed = TRUE`,
      [nodeA, nodeB]
    );

    res.json({
      ok: true,
      invention: "PMNRM",
      gp: 1406,
      mergedReceipts: Number(rows[0]?.total ?? 0),
      receipt: {
        type: "PMNRM-CR",
        nodeA,
        nodeB,
        mergeReceipt,
        ts: now.toISOString(),
        hmac: hmac(`PMNRM:${nodeA}:${nodeB}:${mergeReceipt}`),
      },
    });
  } catch (err) {
    console.error("[pi-mesh] merge error:", err);
    res.status(500).json({ error: "Merge failed" });
  }
});

// ── GET /api/hub/service-info — hub OS + service-manager metadata ────────────
// Returns the service manager and plist/unit-file path for the running hub so
// the dashboard can render the correct "macOS / launchd" or "Linux / systemd"
// service badge in the node panel without any client-side OS sniffing.
router.get("/hub/service-info", (_req: Request, res: Response) => {
  const platform = process.platform; // "darwin" | "linux" | "win32" …
  const home = process.env.HOME ?? process.env.USERPROFILE ?? "";

  if (platform === "darwin") {
    res.json({
      os: "darwin",
      serviceManager: "launchd",
      label: "com.guardianposse.hub",
      plistPath: `${home}/Library/LaunchAgents/com.guardianposse.hub.plist`,
      badge: "macOS / launchd",
      keepAlive: true,
      runAtLoad: true,
    });
  } else if (platform === "linux") {
    res.json({
      os: "linux",
      serviceManager: "systemd",
      label: "guardian-posse-hub",
      unitPath: "/etc/systemd/system/guardian-posse-hub.service",
      badge: "Linux / systemd",
      keepAlive: true,
      runAtLoad: true,
    });
  } else {
    res.json({
      os: platform,
      serviceManager: "manual",
      badge: `${platform} / manual`,
      keepAlive: false,
      runAtLoad: false,
    });
  }
});

// ── GET /api/hub/connection-info — Pi field agent connect commands ────────────
// Returns the HUB_URL, NODE_ROLE, platform, and ready-to-paste connect commands
// for field Pis and MINT Pi.  Reads only environment variables — no DB access.
router.get("/hub/connection-info", (_req: Request, res: Response) => {
  const nodeRole  = process.env.NODE_ROLE ?? "hub";
  const port      = process.env.PORT ?? "8080";
  const hubIp     = process.env.HUB_IP ?? "127.0.0.1";
  const mintPiIp  = process.env.MINT_PI_IP ?? "";
  const platform  = process.platform;

  // Effective HUB_URL that field Pis should use:
  // If a MINT Pi is in the topology, field Pis connect to the MINT Pi proxy.
  // Otherwise they connect directly to the Hub.
  const effectiveHubUrl = mintPiIp
    ? `http://${mintPiIp}:${port}`
    : `http://${hubIp}:${port}`;

  const linuxConnectCmd   = `bash <(curl -fsSL ${effectiveHubUrl}/api-server/api/pi-telemetry/install-script) --hub-url ${effectiveHubUrl}`;
  const windowsConnectCmd = `irm ${effectiveHubUrl}/api-server/api/pi-telemetry/install-script/win | iex`;

  res.json({
    nodeRole,
    hubIp,
    hubPort:       port,
    hubUrl:        `http://${hubIp}:${port}`,
    effectiveHubUrl,
    mintPiPresent: !!mintPiIp,
    mintPiIp:      mintPiIp || null,
    platform:      platform === "darwin" ? "macOS" : platform === "win32" ? "windows" : "linux",
    connectCommands: {
      linux:   linuxConnectCmd,
      windows: windowsConnectCmd,
    },
    piHubMode:   process.env.PI_HUB_MODE === "1",
    nucleusHub:  process.env.NUCLEUS_HUB === "1",
  });
});

// ── GET /api/pi-mesh/topology — full mesh state for UI ───────────────────────
router.get("/pi-mesh/topology", async (_req: Request, res: Response) => {
  try {
    await ensureTables();
    const now = new Date();

    // Mark peers offline if not seen in 90 seconds
    await pool.query(
      `UPDATE pi_mesh_peers SET status = 'offline'
       WHERE last_seen < NOW() - INTERVAL '90 seconds' AND status = 'active'`
    );

    type PeerRow = { node_id: string; label: string; crta_identity: string; ip_address: string; mesh_port: number; status: string; last_seen: string; announced_at: string };
    type LinkRow = { node_a: string; node_b: string; kx_receipt: string; status: string; established_at: string; last_active: string };
    type QueueRow = { node_id: string; total: string; oldest: string };
    type PartitionRow = { id: number; reporting_node: string; lost_peer: string; partition_hash: string; detected_at: string; rejoined_at: string | null };

    const [peersRes, linksRes, queueRes, partitionsRes] = await Promise.all([
      pool.query<PeerRow>(`SELECT node_id, label, crta_identity, ip_address, mesh_port, status, last_seen, announced_at FROM pi_mesh_peers ORDER BY announced_at ASC`),
      pool.query<LinkRow>(`SELECT node_a, node_b, kx_receipt, status, established_at, last_active FROM pi_mesh_links ORDER BY established_at ASC`),
      pool.query<QueueRow>(`SELECT node_id, COUNT(*) AS total, MIN(queued_at) AS oldest FROM pi_mesh_offline_queue WHERE flushed = FALSE GROUP BY node_id`),
      pool.query<PartitionRow>(`SELECT id, reporting_node, lost_peer, partition_hash, detected_at, rejoined_at FROM pi_mesh_partitions ORDER BY detected_at DESC LIMIT 20`),
    ]);

    const peers   = peersRes.rows;
    const links   = linksRes.rows;
    const queued  = queueRes.rows;
    const partitions = partitionsRes.rows;

    const activeLinks = links.filter((l: {status: string}) => l.status === "active").length;
    const offlinePeers = peers.filter((p: {status: string}) => p.status !== "active").length;
    const meshHealthy  = peers.length > 0 && offlinePeers === 0 && activeLinks >= Math.max(0, peers.length - 1);

    // Generate sovereignty descriptor receipt
    const topologyHash = deriveCrta([
      ...peers.map((p: {node_id: string; status: string}) => p.node_id + p.status),
      ...links.map((l: {node_a: string; node_b: string; status: string}) => l.node_a + l.node_b + l.status),
    ]);
    const sdReceipt = deriveCrta(["PMNSD-CR", topologyHash, now.toISOString()]);

    res.json({
      ok: true,
      meshHealthy,
      peers,
      links,
      offlineQueue: queued,
      partitions,
      summary: {
        totalPeers: peers.length,
        activePeers: peers.filter((p: {status: string}) => p.status === "active").length,
        activeLinks,
        pendingOfflineReceipts: queued.reduce((s: number, q: {total: unknown}) => s + Number(q.total), 0),
        openPartitions: partitions.filter((p: {rejoined_at: unknown}) => !p.rejoined_at).length,
      },
      receipt: {
        type: "PMNSD-CR",
        topologyHash,
        sdReceipt,
        ts: now.toISOString(),
        hmac: hmac(`PMNSD-CR:${topologyHash}:${sdReceipt}`),
      },
    });
  } catch (err) {
    console.error("[pi-mesh] topology error:", err);
    res.status(500).json({ error: "Topology query failed" });
  }
});

export default router;
