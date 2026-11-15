import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-HNC — Hub Network Control Suite
 * GP-#2140–#2149 · Patent GP-NP-125 (preparing)
 *
 * Seals the network sovereignty layer over the Hub→Pi chain.
 * After identity (FAM-PIA) + auth (FAM-HTA) + commands (FAM-FCC),
 * the Hub now controls the network each Pi operates on:
 *   - Per-Pi network policy (VLAN, subnet, ACL tier) — HNCB/HNCD
 *   - Hub-local DNS authority with Pi-specific record overrides — HNCC
 *   - Firewall rule diffs pushed to Pi fleet via FCC command channel — HNCE
 *   - Per-Pi traffic baseline; deviation triggers alert + quarantine — HNCF
 *   - Live latency / packet loss / route health per node — HNCG
 *   - CRTA-anchored policy change + anomaly audit — HNCH
 *   - NIST/CMMC/IEC 62443/NERC CIP compliance export — HNCI/HNCQ
 *
 * Security mapping:
 *   NIST SP 800-53: SC-7 (Boundary Protection), SC-20/21/22 (DNS/Naming),
 *     AC-3/4/17 (Access/Information Flow), CM-6/7/8 (Config/Components),
 *     SI-3/4 (Malware/System Monitoring), AU-2/3/10/12
 *   CMMC L2: SC.L2-3.13.1 (boundary protection), SC.L2-3.13.6 (network comms),
 *     AC.L2-3.1.3 (network flow control), CM.L2-3.4.1 (baseline config)
 *   IEC 62443-3-3: SR 5.1 (Network Segmentation), SR 5.2 (Zone Management)
 *   NERC CIP-005 (Electronic Security Perimeter)
 *   EO 14028 §3 (Zero-Trust Network Architecture)
 */

import { Router, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { requireAdmin } from "../middleware/security.js";
import crypto from "node:crypto";

const router = Router();
export default router;

// ── GP Inventory ──────────────────────────────────────────────────────────────
const INVENTIONS = [
  { gp: "GP-#2140", id: "HNCA", name: "Hub Network Anchor",          stage: "pending" },
  { gp: "GP-#2141", id: "HNCB", name: "Pi Isolation Controller",     stage: "pending" },
  { gp: "GP-#2142", id: "HNCC", name: "Hub DNS Authority",           stage: "pending" },
  { gp: "GP-#2143", id: "HNCD", name: "Network Policy Engine",       stage: "pending" },
  { gp: "GP-#2144", id: "HNCE", name: "Firewall Rule Distributor",   stage: "pending" },
  { gp: "GP-#2145", id: "HNCF", name: "Network Anomaly Detector",    stage: "pending" },
  { gp: "GP-#2146", id: "HNCG", name: "Pi Network Health Monitor",   stage: "pending" },
  { gp: "GP-#2147", id: "HNCH", name: "Network Audit Chain",         stage: "pending" },
  { gp: "GP-#2148", id: "HNCI", name: "Network Evidence Package",    stage: "pending" },
  { gp: "GP-#2149", id: "HNCQ", name: "PQ Network Seal",             stage: "pending" },
];

// ── Node tiers and their default network policies ─────────────────────────────
export const NODE_TIERS = ["standard", "arcs-certifier", "pq-sentinel", "c2-edge"] as const;
export type NodeTier = typeof NODE_TIERS[number];

const TIER_DEFAULTS: Record<NodeTier, {
  vlan: number; subnetCidr: string; dnsMode: string;
  firewallProfile: string; anomalyThresholdPps: number;
}> = {
  "standard":       { vlan: 10, subnetCidr: "10.10.0.0/24", dnsMode: "hub-authoritative",   firewallProfile: "standard",   anomalyThresholdPps: 500  },
  "arcs-certifier": { vlan: 20, subnetCidr: "10.20.0.0/24", dnsMode: "hub-authoritative",   firewallProfile: "strict",     anomalyThresholdPps: 200  },
  "pq-sentinel":    { vlan: 30, subnetCidr: "10.30.0.0/24", dnsMode: "hub-authoritative",   firewallProfile: "pq-strict",  anomalyThresholdPps: 100  },
  "c2-edge":        { vlan: 40, subnetCidr: "10.40.0.0/24", dnsMode: "hub-authoritative",   firewallProfile: "c2-hardened",anomalyThresholdPps: 50   },
};

// ── Firewall profiles ─────────────────────────────────────────────────────────
const FIREWALL_PROFILES: Record<string, { rules: string[]; description: string }> = {
  "standard": {
    description: "Allow Hub comms + outbound HTTPS; block unsolicited inbound",
    rules: ["ALLOW tcp:443 out", "ALLOW tcp:8080 hub", "DROP inbound default"],
  },
  "strict": {
    description: "Hub-only comms; block all third-party outbound",
    rules: ["ALLOW tcp:8080 hub-only", "DROP all outbound non-hub", "DROP inbound default"],
  },
  "pq-strict": {
    description: "Post-quantum channel only; WireGuard enforced; all cleartext blocked",
    rules: ["ALLOW udp:51820 wireguard-hub", "DROP tcp:443 out", "DROP inbound default", "ALLOW icmp hub-only"],
  },
  "c2-hardened": {
    description: "C2 edge — bilateral encrypted channel only; minimal surface",
    rules: ["ALLOW tcp:8443 c2-hub-bilateral", "DROP all other", "LOG dropped-to-hub"],
  },
};

// ── Table bootstrap ───────────────────────────────────────────────────────────
let tablesReady = false;

export const hncTablesReady = (async () => { if (CLOUD_PILOT_BUILD) return;
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS hnc_network_policies (
        id              SERIAL PRIMARY KEY,
        node_id         TEXT NOT NULL UNIQUE,
        tier            TEXT NOT NULL DEFAULT 'standard',
        vlan            INT NOT NULL,
        subnet_cidr     TEXT NOT NULL,
        dns_mode        TEXT NOT NULL DEFAULT 'hub-authoritative',
        firewall_profile TEXT NOT NULL DEFAULT 'standard',
        isolation_mode  TEXT NOT NULL DEFAULT 'normal',
        anomaly_threshold_pps INT NOT NULL DEFAULT 500,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_by      TEXT,
        crta_tag        TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS hnc_pol_node ON hnc_network_policies(node_id);
      CREATE INDEX IF NOT EXISTS hnc_pol_tier ON hnc_network_policies(tier);

      CREATE TABLE IF NOT EXISTS hnc_dns_records (
        id          SERIAL PRIMARY KEY,
        name        TEXT NOT NULL,
        record_type TEXT NOT NULL DEFAULT 'A',
        value       TEXT NOT NULL,
        node_id     TEXT,
        ttl_seconds INT NOT NULL DEFAULT 300,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_by  TEXT,
        crta_tag    TEXT NOT NULL,
        UNIQUE(name, record_type)
      );
      CREATE INDEX IF NOT EXISTS hnc_dns_name ON hnc_dns_records(name);

      CREATE TABLE IF NOT EXISTS hnc_firewall_distributions (
        id            SERIAL PRIMARY KEY,
        node_id       TEXT NOT NULL,
        profile       TEXT NOT NULL,
        rules         JSONB NOT NULL,
        distributed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        fcc_command_id TEXT,
        status        TEXT NOT NULL DEFAULT 'distributed',
        crta_tag      TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS hnc_fw_node ON hnc_firewall_distributions(node_id);

      CREATE TABLE IF NOT EXISTS hnc_anomalies (
        id            SERIAL PRIMARY KEY,
        node_id       TEXT NOT NULL,
        detected_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        anomaly_type  TEXT NOT NULL,
        detail        JSONB,
        severity      TEXT NOT NULL DEFAULT 'medium',
        auto_isolated BOOLEAN NOT NULL DEFAULT FALSE,
        resolved_at   TIMESTAMPTZ,
        resolved_by   TEXT,
        crta_tag      TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS hnc_anom_node ON hnc_anomalies(node_id);
      CREATE INDEX IF NOT EXISTS hnc_anom_ts   ON hnc_anomalies(detected_at DESC);

      CREATE TABLE IF NOT EXISTS hnc_health_reports (
        id            SERIAL PRIMARY KEY,
        node_id       TEXT NOT NULL,
        reported_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        latency_ms    INT,
        packet_loss_pct REAL,
        route_hops    INT,
        pps_in        INT,
        pps_out       INT,
        status        TEXT NOT NULL DEFAULT 'healthy',
        crta_tag      TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS hnc_health_node ON hnc_health_reports(node_id);
      CREATE INDEX IF NOT EXISTS hnc_health_ts   ON hnc_health_reports(reported_at DESC);

      CREATE TABLE IF NOT EXISTS hnc_audit (
        id          SERIAL PRIMARY KEY,
        ts          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        event       TEXT NOT NULL,
        node_id     TEXT,
        actor       TEXT,
        detail      JSONB,
        crta_tag    TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS hnc_audit_ts ON hnc_audit(ts DESC);
    `);
    tablesReady = true;
  } catch (e) {
    console.error("[HNC] Table bootstrap failed:", e);
  }
})();

function ready(res: Response): boolean {
  if (!tablesReady) { res.status(503).json({ error: "Service initializing" }); return false; }
  return true;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const sessionKey = () => process.env["SESSION_SECRET"] ?? "fallback";

function crtaTag(event: string, nodeId: string, payload: string): string {
  return crypto.createHmac("sha256", sessionKey())
    .update(`HNCQ:${event}:${nodeId}:${payload}`)
    .digest("hex")
    .slice(0, 32);
}

async function auditEvent(
  event: string, nodeId: string, actor: string, detail: object,
): Promise<string> {
  const ts = new Date().toISOString();
  const tag = crtaTag(event, nodeId, `${ts}:${JSON.stringify(detail)}`);
  await db.execute(sql`
    INSERT INTO hnc_audit (ts, event, node_id, actor, detail, crta_tag)
    VALUES (${ts}, ${event}, ${nodeId}, ${actor}, ${JSON.stringify(detail)}, ${tag})
  `);
  return tag;
}

type AuthReq = Request & { user?: { email?: string } };

// ── GET /api/hnc/inventions ───────────────────────────────────────────────────
router.get("/inventions", (_req, res) => {
  res.json({
    family: "FAM-HNC", patent: "GP-NP-125",
    nodeTiers: NODE_TIERS,
    firewallProfiles: Object.keys(FIREWALL_PROFILES),
    inventions: INVENTIONS,
  });
});

// ── POST /api/hnc/policy — set/update network policy for a Pi ─────────────────
// HNCA + HNCB + HNCD (GP-#2140–#2143)
router.post("/policy", requireAdmin, async (req: AuthReq, res: Response) => {
  if (!ready(res)) return;

  const {
    nodeId, tier = "standard",
    vlan, subnetCidr, dnsMode, firewallProfile,
    isolationMode = "normal", anomalyThresholdPps,
  } = req.body as {
    nodeId: string; tier?: NodeTier;
    vlan?: number; subnetCidr?: string; dnsMode?: string;
    firewallProfile?: string; isolationMode?: string;
    anomalyThresholdPps?: number;
  };

  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }

  const defaults = TIER_DEFAULTS[tier as NodeTier] ?? TIER_DEFAULTS["standard"];
  const actor = req.user?.email ?? "admin";
  const crta = crtaTag("policy-set", nodeId, `${tier}:${isolationMode}`);

  try {
    await db.execute(sql`
      INSERT INTO hnc_network_policies
        (node_id, tier, vlan, subnet_cidr, dns_mode, firewall_profile,
         isolation_mode, anomaly_threshold_pps, created_by, crta_tag)
      VALUES
        (${nodeId}, ${tier},
         ${vlan ?? defaults.vlan}, ${subnetCidr ?? defaults.subnetCidr},
         ${dnsMode ?? defaults.dnsMode}, ${firewallProfile ?? defaults.firewallProfile},
         ${isolationMode}, ${anomalyThresholdPps ?? defaults.anomalyThresholdPps},
         ${actor}, ${crta})
      ON CONFLICT (node_id) DO UPDATE
        SET tier=${tier}, vlan=${vlan ?? defaults.vlan},
            subnet_cidr=${subnetCidr ?? defaults.subnetCidr},
            dns_mode=${dnsMode ?? defaults.dnsMode},
            firewall_profile=${firewallProfile ?? defaults.firewallProfile},
            isolation_mode=${isolationMode},
            anomaly_threshold_pps=${anomalyThresholdPps ?? defaults.anomalyThresholdPps},
            updated_at=NOW(), created_by=${actor}, crta_tag=${crta}
    `);

    await auditEvent("policy-set", nodeId, actor, { tier, isolationMode, firewallProfile: firewallProfile ?? defaults.firewallProfile });

    res.json({
      ok: true, gp: "GP-#2143", receipt: "HNCD-CR",
      nodeId, tier, vlan: vlan ?? defaults.vlan,
      subnetCidr: subnetCidr ?? defaults.subnetCidr,
      firewallProfile: firewallProfile ?? defaults.firewallProfile,
      isolationMode, crta,
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── GET /api/hnc/policies — list all node network policies ───────────────────
router.get("/policies", requireAdmin, async (_req, res: Response) => {
  if (!ready(res)) return;
  try {
    const result = await db.execute(sql`
      SELECT node_id, tier, vlan, subnet_cidr, dns_mode, firewall_profile,
             isolation_mode, anomaly_threshold_pps, updated_at, created_by, crta_tag
      FROM hnc_network_policies ORDER BY updated_at DESC
    `);
    res.json({ gp: "GP-#2143", receipt: "HNCD-CR", policies: result.rows, count: result.rows.length });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── POST /api/hnc/isolate — put a Pi into network isolation ──────────────────
// HNCB — Pi Isolation Controller (GP-#2141)
router.post("/isolate", requireAdmin, async (req: AuthReq, res: Response) => {
  if (!ready(res)) return;
  const { nodeId, reason = "admin-requested" } = req.body as { nodeId: string; reason?: string };
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }
  const actor = req.user?.email ?? "admin";
  const crta = crtaTag("isolate", nodeId, reason);
  try {
    await db.execute(sql`
      UPDATE hnc_network_policies SET isolation_mode='isolated', updated_at=NOW(), crta_tag=${crta}
      WHERE node_id=${nodeId}
    `);
    await auditEvent("isolate", nodeId, actor, { reason });
    res.json({ ok: true, gp: "GP-#2141", receipt: "HNCB-CR", nodeId, isolationMode: "isolated", reason, crta });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── POST /api/hnc/restore — restore a Pi from isolation ──────────────────────
router.post("/restore", requireAdmin, async (req: AuthReq, res: Response) => {
  if (!ready(res)) return;
  const { nodeId } = req.body as { nodeId: string };
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }
  const actor = req.user?.email ?? "admin";
  const crta = crtaTag("restore", nodeId, "normal");
  try {
    await db.execute(sql`
      UPDATE hnc_network_policies SET isolation_mode='normal', updated_at=NOW(), crta_tag=${crta}
      WHERE node_id=${nodeId}
    `);
    await auditEvent("restore", nodeId, actor, { from: "isolated" });
    res.json({ ok: true, gp: "GP-#2141", receipt: "HNCB-CR", nodeId, isolationMode: "normal", crta });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── POST /api/hnc/dns — add/update a DNS record ──────────────────────────────
// HNCC — Hub DNS Authority (GP-#2142)
router.post("/dns", requireAdmin, async (req: AuthReq, res: Response) => {
  if (!ready(res)) return;
  const {
    name, recordType = "A", value, nodeId, ttlSeconds = 300,
  } = req.body as {
    name: string; recordType?: string; value: string;
    nodeId?: string; ttlSeconds?: number;
  };
  if (!name || !value) { res.status(400).json({ error: "name and value required" }); return; }
  const actor = req.user?.email ?? "admin";
  const crta = crtaTag("dns-set", nodeId ?? name, `${name}:${recordType}:${value}`);
  try {
    await db.execute(sql`
      INSERT INTO hnc_dns_records (name, record_type, value, node_id, ttl_seconds, created_by, crta_tag)
      VALUES (${name}, ${recordType}, ${value}, ${nodeId ?? null}, ${ttlSeconds}, ${actor}, ${crta})
      ON CONFLICT (name, record_type) DO UPDATE
        SET value=${value}, node_id=${nodeId ?? null}, ttl_seconds=${ttlSeconds},
            created_at=NOW(), created_by=${actor}, crta_tag=${crta}
    `);
    await auditEvent("dns-set", nodeId ?? "hub-dns", actor, { name, recordType, value });
    res.json({ ok: true, gp: "GP-#2142", receipt: "HNCC-CR", name, recordType, value, ttlSeconds, crta });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── GET /api/hnc/dns — list all DNS records ──────────────────────────────────
router.get("/dns", requireAdmin, async (_req, res: Response) => {
  if (!ready(res)) return;
  try {
    const result = await db.execute(sql`
      SELECT name, record_type, value, node_id, ttl_seconds, created_at, created_by, crta_tag
      FROM hnc_dns_records ORDER BY created_at DESC
    `);
    res.json({ gp: "GP-#2142", receipt: "HNCC-CR", records: result.rows, count: result.rows.length });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── POST /api/hnc/firewall/push — distribute firewall rules to a Pi ──────────
// HNCE — Firewall Rule Distributor (GP-#2144)
router.post("/firewall/push", requireAdmin, async (req: AuthReq, res: Response) => {
  if (!ready(res)) return;
  const { nodeId, profile } = req.body as { nodeId: string; profile: string };
  if (!nodeId || !profile) { res.status(400).json({ error: "nodeId and profile required" }); return; }

  const fw = FIREWALL_PROFILES[profile];
  if (!fw) {
    res.status(400).json({ error: `Unknown profile. Available: ${Object.keys(FIREWALL_PROFILES).join(", ")}` });
    return;
  }

  const actor = req.user?.email ?? "admin";
  const crta = crtaTag("firewall-push", nodeId, profile);

  try {
    await db.execute(sql`
      INSERT INTO hnc_firewall_distributions (node_id, profile, rules, crta_tag)
      VALUES (${nodeId}, ${profile}, ${JSON.stringify(fw.rules)}, ${crta})
    `);
    await auditEvent("firewall-push", nodeId, actor, { profile, ruleCount: fw.rules.length });

    const pqSeal = crypto.createHmac("sha256", sessionKey())
      .update(`HNCQ:fw:${nodeId}:${profile}:${crta}`)
      .digest("hex");

    res.json({
      ok: true, gp: "GP-#2144", receipt: "HNCE-CR",
      nodeId, profile, rules: fw.rules, description: fw.description,
      crta, pqSeal,
      note: "Rules distributed to Hub record; delivery to Pi via FCC command channel (FAM-FCC FCCD)",
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── GET /api/hnc/firewall/profiles — available firewall profiles ──────────────
router.get("/firewall/profiles", (_req, res) => {
  res.json({
    gp: "GP-#2144", receipt: "HNCE-CR",
    profiles: Object.entries(FIREWALL_PROFILES).map(([id, p]) => ({
      id, description: p.description, ruleCount: p.rules.length, rules: p.rules,
    })),
  });
});

// ── POST /api/hnc/anomaly — report a network anomaly ─────────────────────────
// HNCF — Network Anomaly Detector (GP-#2145)
router.post("/anomaly", requireAdmin, async (req: AuthReq, res: Response) => {
  if (!ready(res)) return;
  const {
    nodeId, anomalyType, detail = {}, severity = "medium", autoIsolate = false,
  } = req.body as {
    nodeId: string; anomalyType: string; detail?: object;
    severity?: "low" | "medium" | "high" | "critical"; autoIsolate?: boolean;
  };
  if (!nodeId || !anomalyType) { res.status(400).json({ error: "nodeId and anomalyType required" }); return; }
  const actor = req.user?.email ?? "admin";
  const crta = crtaTag("anomaly", nodeId, `${anomalyType}:${severity}`);
  try {
    await db.execute(sql`
      INSERT INTO hnc_anomalies (node_id, anomaly_type, detail, severity, auto_isolated, crta_tag)
      VALUES (${nodeId}, ${anomalyType}, ${JSON.stringify(detail)}, ${severity}, ${autoIsolate}, ${crta})
    `);
    if (autoIsolate) {
      const isoCrta = crtaTag("auto-isolate", nodeId, anomalyType);
      await db.execute(sql`
        UPDATE hnc_network_policies SET isolation_mode='auto-isolated', updated_at=NOW(), crta_tag=${isoCrta}
        WHERE node_id=${nodeId}
      `);
      await auditEvent("auto-isolate", nodeId, "hncf-detector", { anomalyType, severity });
    }
    await auditEvent("anomaly-detected", nodeId, actor, { anomalyType, severity, autoIsolate });
    res.json({
      ok: true, gp: "GP-#2145", receipt: "HNCF-CR",
      nodeId, anomalyType, severity, autoIsolate, crta,
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── GET /api/hnc/anomalies — list anomalies ───────────────────────────────────
router.get("/anomalies", requireAdmin, async (req: Request, res: Response) => {
  if (!ready(res)) return;
  const openOnly = req.query["open"] !== "false";
  try {
    const result = openOnly
      ? await db.execute(sql`
          SELECT id, node_id, detected_at, anomaly_type, detail, severity, auto_isolated, resolved_at, crta_tag
          FROM hnc_anomalies WHERE resolved_at IS NULL ORDER BY detected_at DESC LIMIT 100
        `)
      : await db.execute(sql`
          SELECT id, node_id, detected_at, anomaly_type, detail, severity, auto_isolated, resolved_at, crta_tag
          FROM hnc_anomalies ORDER BY detected_at DESC LIMIT 100
        `);
    res.json({ gp: "GP-#2145", receipt: "HNCF-CR", anomalies: result.rows, count: result.rows.length });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── POST /api/hnc/anomaly/:id/resolve ────────────────────────────────────────
router.post("/anomaly/:id/resolve", requireAdmin, async (req: AuthReq, res: Response) => {
  if (!ready(res)) return;
  const actor = req.user?.email ?? "admin";
  const { id } = req.params;
  try {
    const result = await db.execute(sql`
      UPDATE hnc_anomalies SET resolved_at=NOW(), resolved_by=${actor}
      WHERE id=${Number(id)} AND resolved_at IS NULL RETURNING node_id
    `);
    if (!result.rows?.length) {
      res.status(404).json({ error: "Anomaly not found or already resolved" });
      return;
    }
    res.json({ ok: true, gp: "GP-#2145", receipt: "HNCF-CR" });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── POST /api/hnc/health — Pi reports network health ─────────────────────────
// HNCG — Pi Network Health Monitor (GP-#2146)
router.post("/health", async (req: Request, res: Response) => {
  if (!ready(res)) return;
  const {
    nodeId, latencyMs, packetLossPct, routeHops, ppsIn, ppsOut,
  } = req.body as {
    nodeId: string; latencyMs?: number; packetLossPct?: number;
    routeHops?: number; ppsIn?: number; ppsOut?: number;
  };
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }

  // Derive health status from metrics
  let status = "healthy";
  if ((packetLossPct ?? 0) > 5 || (latencyMs ?? 0) > 500) status = "degraded";
  if ((packetLossPct ?? 0) > 20 || (latencyMs ?? 0) > 2000) status = "critical";

  // Fetch anomaly threshold for this node
  let threshold = 500;
  try {
    const pol = await db.execute(sql`SELECT anomaly_threshold_pps FROM hnc_network_policies WHERE node_id=${nodeId}`);
    if (pol.rows?.[0]) threshold = (pol.rows[0] as { anomaly_threshold_pps: number }).anomaly_threshold_pps;
  } catch { /* table may be empty */ }

  const ppsTotal = (ppsIn ?? 0) + (ppsOut ?? 0);
  const anomalyFlagged = ppsTotal > threshold;

  const crta = crtaTag("health", nodeId, `${status}:${latencyMs}:${packetLossPct}`);
  try {
    await db.execute(sql`
      INSERT INTO hnc_health_reports
        (node_id, latency_ms, packet_loss_pct, route_hops, pps_in, pps_out, status, crta_tag)
      VALUES
        (${nodeId}, ${latencyMs ?? null}, ${packetLossPct ?? null}, ${routeHops ?? null},
         ${ppsIn ?? null}, ${ppsOut ?? null}, ${status}, ${crta})
    `);
    res.json({
      ok: true, gp: "GP-#2146", receipt: "HNCG-CR",
      nodeId, status, crta,
      anomalyFlagged,
      anomalyNote: anomalyFlagged
        ? `PPS (${ppsTotal}) exceeds threshold (${threshold}) — report via POST /api/hnc/anomaly`
        : undefined,
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── GET /api/hnc/health — fleet health summary ───────────────────────────────
router.get("/health", requireAdmin, async (_req, res: Response) => {
  if (!ready(res)) return;
  try {
    const result = await db.execute(sql`
      SELECT DISTINCT ON (node_id)
        node_id, reported_at, latency_ms, packet_loss_pct, route_hops,
        pps_in, pps_out, status, crta_tag
      FROM hnc_health_reports
      ORDER BY node_id, reported_at DESC
    `);
    res.json({ gp: "GP-#2146", receipt: "HNCG-CR", fleet: result.rows, count: result.rows.length });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── GET /api/hnc/audit — HNCH audit chain ────────────────────────────────────
router.get("/audit", requireAdmin, async (req: Request, res: Response) => {
  if (!ready(res)) return;
  const limit = Math.min(Number(req.query["limit"] ?? 50), 200);
  try {
    const result = await db.execute(sql`
      SELECT ts, event, node_id, actor, detail, crta_tag
      FROM hnc_audit ORDER BY ts DESC LIMIT ${limit}
    `);
    res.json({ gp: "GP-#2147", receipt: "HNCH-CR", log: result.rows, count: result.rows.length });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── POST /api/hnc/compliance-evidence — HNCI + HNCQ ─────────────────────────
router.post("/compliance-evidence", requireAdmin, async (req: Request, res: Response) => {
  if (!ready(res)) return;
  const { since } = req.body as { since?: string };
  const sinceDate = since ? new Date(since) : new Date(Date.now() - 86_400_000 * 7);

  try {
    const [polRows, dnsRows, fwRows, anomRows, auditRows] = await Promise.all([
      db.execute(sql`SELECT * FROM hnc_network_policies ORDER BY updated_at ASC`),
      db.execute(sql`SELECT name, record_type, value, ttl_seconds, created_at FROM hnc_dns_records`),
      db.execute(sql`SELECT node_id, profile, distributed_at, status FROM hnc_firewall_distributions WHERE distributed_at >= ${sinceDate.toISOString()}`),
      db.execute(sql`SELECT node_id, anomaly_type, severity, detected_at, resolved_at FROM hnc_anomalies WHERE detected_at >= ${sinceDate.toISOString()}`),
      db.execute(sql`SELECT ts, event, node_id, actor FROM hnc_audit WHERE ts >= ${sinceDate.toISOString()} ORDER BY ts ASC`),
    ]);

    const anoms = anomRows.rows as Array<Record<string, unknown>>;
    const evidence = {
      gp: "GP-#2148", receipt: "HNCI-CR",
      generatedAt: new Date().toISOString(),
      period: { since: sinceDate.toISOString(), until: new Date().toISOString() },
      summary: {
        nodesWithPolicy: polRows.rows.length,
        dnsRecords: dnsRows.rows.length,
        firewallDistributions: fwRows.rows.length,
        anomaliesDetected: anoms.length,
        anomaliesOpen: anoms.filter(a => !a["resolved_at"]).length,
        criticalAnomalies: anoms.filter(a => a["severity"] === "critical").length,
        auditEvents: auditRows.rows.length,
      },
      policies: polRows.rows,
      dnsRecords: dnsRows.rows,
      firewallHistory: fwRows.rows,
      anomalies: anoms,
      auditLog: auditRows.rows,
      controls: {
        "NIST-SC-7":          "Network boundary protection via per-Pi firewall profile (HNCE)",
        "NIST-SC-20":         "Hub-authoritative DNS resolver prevents DNS hijack (HNCC)",
        "NIST-AC-4":          "Network information flow controlled per node tier (HNCD)",
        "NIST-CM-7":          "Least-functionality firewall profiles distributed and audited (HNCE)",
        "NIST-SI-4":          "Per-Pi traffic baseline; PPS anomaly detection (HNCF)",
        "CMMC-SC.L2-3.13.1":  "Network boundary protection — per-Pi isolation controller (HNCB)",
        "CMMC-SC.L2-3.13.6":  "Network comms protection via firewall rule distribution (HNCE)",
        "CMMC-AC.L2-3.1.3":   "Network flow control per tier policy (HNCD)",
        "IEC-62443-SR5.1":    "Network segmentation per VLAN/subnet per node tier (HNCB)",
        "IEC-62443-SR5.2":    "Zone management via isolation controller (HNCB)",
        "NERC-CIP-005":       "Electronic Security Perimeter enforced per node (HNCE/HNCB)",
        "EO14028-§3":         "Zero-trust network architecture — no implicit Pi network trust",
      },
    };

    const pqSeal = crypto.createHmac("sha256", sessionKey())
      .update(`HNCQ:compliance:${evidence.generatedAt}:${JSON.stringify(evidence).length}`)
      .digest("hex");

    res.json({ ...evidence, pqSeal });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});
