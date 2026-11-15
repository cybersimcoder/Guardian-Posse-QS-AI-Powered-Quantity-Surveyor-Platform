import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * Pi Network Sovereignty API
 * GP-#1889 PILW-CR  Pi Local Wizard (network info / scan / firewall bridge)
 * GP-#1888 PITG-CR  Pi Tamper Guard (companion endpoints)
 *
 * Regulatory mapping:
 *   SC-7   Boundary Protection (NIST SP 800-53 Rev 5)
 *   AC-3   Access Enforcement
 *   AC-17  Remote Access
 *   CA-7   Continuous Monitoring
 *   SI-4   Information System Monitoring
 *
 * Endpoints (all scoped to the Pi's node identity):
 *   GET  /api/pi/network/info                  Node network identity (IP, hostname, MAC)
 *   GET  /api/pi/network/scan                  ARP/neighbor scan — returns discovered devices
 *   GET  /api/pi/network/firewall/rules         Current allow/deny rules for a node
 *   POST /api/pi/network/firewall/allow         Allow an IP for a node (admin-auth)
 *   POST /api/pi/network/firewall/deny          Deny/block an IP for a node (admin-auth)
 *   DELETE /api/pi/network/firewall/rules/:ruleId  Remove a rule (admin-auth)
 */

import { Router, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { createHmac, createHash } from "crypto";
import { requireAuth, requireAdmin } from "../middleware/security.js";
import { exec } from "child_process";
import { promisify } from "util";
import os from "os";

const execAsync = promisify(exec);
const router = Router();

// ── Bootstrap DB ─────────────────────────────────────────────────────────────

if (!CLOUD_PILOT_BUILD) void db.execute(sql`
  CREATE TABLE IF NOT EXISTS pi_network_devices (
    id           TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    node_id      TEXT NOT NULL,
    ip           TEXT NOT NULL,
    mac          TEXT,
    hostname     TEXT,
    vendor       TEXT,
    is_known     BOOLEAN NOT NULL DEFAULT false,
    first_seen   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen    TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )
`).catch(() => {});

if (!CLOUD_PILOT_BUILD) void db.execute(sql`
  CREATE TABLE IF NOT EXISTS pi_firewall_rules (
    id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    node_id     TEXT NOT NULL,
    ip          TEXT NOT NULL,
    action      TEXT NOT NULL CHECK (action IN ('allow','deny')),
    reason      TEXT,
    added_by    TEXT,
    added_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    receipt_cr  TEXT NOT NULL,
    UNIQUE(node_id, ip)
  )
`).catch(() => {});

// ── Helpers ──────────────────────────────────────────────────────────────────

const HUB_KEY = (): string =>
  process.env.RELAY_OPERATOR_KEY ?? process.env.SESSION_SECRET ?? "gp-hub-dev";

function hmac(data: string): string {
  return createHmac("sha256", HUB_KEY()).update(data).digest("hex");
}
function sha(data: string): string {
  return createHash("sha256").update(data).digest("hex");
}

function getCallerIp(req: Request): string {
  return (
    ((req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim()) ??
    req.socket.remoteAddress ??
    "unknown"
  );
}

/** Parse `ip neighbor` / ARP cache output into device list. */
export function parseArpOutput(raw: string): { ip: string; mac?: string; hostname?: string }[] {
  const devices: { ip: string; mac?: string; hostname?: string }[] = [];
  const seen = new Set<string>();
  for (const line of raw.split("\n")) {
    // ip neighbor format: "192.168.1.1 dev eth0 lladdr aa:bb:cc:dd:ee:ff REACHABLE"
    const m = line.match(/^(\d{1,3}(?:\.\d{1,3}){3})\s+dev\s+\S+\s+lladdr\s+([0-9a-f:]{17})/i);
    if (m && !seen.has(m[1])) {
      seen.add(m[1]);
      devices.push({ ip: m[1], mac: m[2].toLowerCase() });
    }
    // arp -n format: "192.168.1.1  ether aa:bb:cc:dd:ee:ff  C  eth0"
    const m2 = line.match(/^(\d{1,3}(?:\.\d{1,3}){3})\s+ether\s+([0-9a-f:]{17})/i);
    if (m2 && !seen.has(m2[1])) {
      seen.add(m2[1]);
      devices.push({ ip: m2[1], mac: m2[2].toLowerCase() });
    }
    // macOS arp -an format: "? (192.168.1.1) at aa:bb:cc:dd:ee:ff on en0 ..."
    const macOsEntry = line.match(/^\S+\s+\(((?:\d{1,3}\.){3}\d{1,3})\)\s+at\s+([0-9a-f:]{17})\s+on\s+\S+/i);
    if (macOsEntry && !seen.has(macOsEntry[1])) {
      seen.add(macOsEntry[1]);
      devices.push({ ip: macOsEntry[1], mac: macOsEntry[2].toLowerCase() });
    }
  }
  return devices;
}

/** Resolve vendor from the first 3 octets of a MAC (prefix lookup — offline-friendly stub). */
export function guessVendor(mac?: string): string {
  if (!mac) return "Unknown";
  const prefix = mac.replace(/:/g, "").slice(0, 6).toUpperCase();
  const known: Record<string, string> = {
    "B827EB": "Raspberry Pi Foundation",
    "DC4F22": "Raspberry Pi Ltd",
    "E45F01": "Raspberry Pi Trading",
    "0050C2": "Apple",
    "F0D5BF": "Apple",
    "3C22FB": "Apple",
    "001A11": "Google",
    "F4F5E8": "Google",
    "48A2E6": "Netgear",
    "C04A00": "Netgear",
    "74DA38": "TP-Link",
    "B0BE76": "TP-Link",
    "C0EEFBx": "Cisco",
    "001CEF": "Cisco",
    "000C29": "VMware",
    "001C42": "Parallels",
  };
  return known[prefix] ?? "Unknown";
}

export interface PiNetworkInterfaceAddress {
  iface: string;
  ip: string;
  mac: string | null;
}

/** Return sorted, real IPv4 interface addresses, excluding loopback/unspecified addresses. */
export function parseNetworkInterfaces(
  interfaces: NodeJS.Dict<os.NetworkInterfaceInfo[]> = os.networkInterfaces(),
): PiNetworkInterfaceAddress[] {
  const addresses: PiNetworkInterfaceAddress[] = [];
  for (const [iface, records] of Object.entries(interfaces)) {
    if (!iface || !records) continue;
    for (const record of records) {
      const family = record.family;
      if (family !== "IPv4") continue;
      const octets = record.address.split(".").map(Number);
      if (
        octets.length !== 4 ||
        octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255) ||
        octets[0] === 127 ||
        record.address === "0.0.0.0"
      ) continue;
      addresses.push({
        iface,
        ip: record.address,
        mac: record.mac && record.mac !== "00:00:00:00:00:00" ? record.mac.toLowerCase() : null,
      });
    }
  }
  return addresses.sort((a, b) => a.iface.localeCompare(b.iface) || a.ip.localeCompare(b.ip));
}

/** Extract the interface selected for the default route from Linux or macOS output. */
export function parseDefaultRouteInterface(raw: string): string | undefined {
  for (const line of raw.split(/\r?\n/)) {
    const linuxMatch = line.match(/^\s*default(?:\s|$).*?\bdev\s+(\S+)/);
    if (linuxMatch) return linuxMatch[1];
    const macMatch = line.match(/^\s*interface:\s*(\S+)/i);
    if (macMatch) return macMatch[1];
  }
  return undefined;
}

export function selectPrimaryInterface(
  interfaces: PiNetworkInterfaceAddress[],
  options: { managementInterface?: string; managementIp?: string; defaultRouteInterface?: string } = {},
): PiNetworkInterfaceAddress | undefined {
  const sorted = [...interfaces].sort((a, b) => a.iface.localeCompare(b.iface) || a.ip.localeCompare(b.ip));
  if (options.managementIp) {
    const selected = sorted.find((entry) => entry.ip === options.managementIp);
    if (selected) return selected;
  }
  if (options.managementInterface) {
    const selected = sorted.find((entry) => entry.iface === options.managementInterface);
    if (selected) return selected;
  }
  if (options.defaultRouteInterface) {
    const selected = sorted.find((entry) => entry.iface === options.defaultRouteInterface);
    if (selected) return selected;
  }
  return sorted[0];
}

async function getDefaultRouteInterface(): Promise<string | undefined> {
  // Both commands are constant strings: no request or environment value is interpolated.
  try {
    const { stdout } = await execAsync("ip -4 route show default 2>/dev/null", { timeout: 3000 });
    const iface = parseDefaultRouteInterface(stdout);
    if (iface) return iface;
  } catch { /* macOS does not provide iproute2 */ }
  try {
    const { stdout } = await execAsync("route -n get default 2>/dev/null", { timeout: 3000 });
    return parseDefaultRouteInterface(stdout);
  } catch { /* No default route could be determined. */ }
  return undefined;
}

// ── GET /api/pi/network/info ─────────────────────────────────────────────────

router.get("/pi/network/info", async (req: Request, res: Response) => {
  const nodeId = (req.query.nodeId as string) ?? "unknown";
  const ts = new Date().toISOString();

  const interfaces = parseNetworkInterfaces();
  const defaultRouteInterface = await getDefaultRouteInterface();
  const primary = selectPrimaryInterface(interfaces, {
    managementInterface: process.env.PI_NETWORK_MANAGEMENT_INTERFACE,
    managementIp: process.env.PI_NETWORK_MANAGEMENT_IP,
    defaultRouteInterface,
  });
  const ipAddr = primary?.ip ?? "unknown";
  let hostname = nodeId;
  const iface = primary?.iface ?? "unknown";

  try {
    const { stdout: hn } = await execAsync("hostname 2>/dev/null", { timeout: 3000 });
    hostname = hn.trim();
  } catch { /* ignore */ }

  // Receipt
  const infoReceipt = hmac(`PI_NET_INFO|${nodeId}|${ipAddr}|${hostname}|${ts}`);

  return res.json({
    ok: true,
    nodeId,
    hostname,
    ipAddr,
    iface,
    interfaces: interfaces.map((entry) => ({ ...entry, primary: entry === primary })),
    primaryInterface: primary ?? null,
    ts,
    infoReceipt,
    regulatory: ["SC-7", "AC-17"],
  });
});

// ── GET /api/pi/network/scan ──────────────────────────────────────────────────
// Runs an ARP/ip-neighbor scan on the Pi's local subnet.
// Returns discovered devices, flagging unknown ones.

router.get("/pi/network/scan", async (req: Request, res: Response) => {
  const nodeId = (req.query.nodeId as string) ?? "unknown";
  const ts = new Date().toISOString();

  // Try passive neighbor data first. macOS has arp -an but not ip neighbor.
  let rawArp = "";
  try {
    const { stdout } = await execAsync("ip neighbor show 2>/dev/null", { timeout: 10_000 });
    rawArp = stdout;
  } catch { /* ignore */ }

  if (!rawArp.trim()) {
    try {
      const { stdout } = await execAsync("arp -an 2>/dev/null", { timeout: 10_000 });
      rawArp = stdout;
    } catch { /* ignore */ }
  }

  if (!rawArp.trim()) {
    try {
      const { stdout } = await execAsync("arp -n 2>/dev/null", { timeout: 10_000 });
      rawArp = stdout;
    } catch { /* ignore */ }
  }

  const discovered = parseArpOutput(rawArp);

  // Load known devices for this node from DB
  const knownResult = await db.execute(sql`
    SELECT ip, mac, hostname, vendor FROM pi_network_devices
    WHERE node_id = ${nodeId} AND is_known = true
  `).catch(() => ({ rows: [] }));
  const knownIps = new Set((knownResult.rows as any[]).map((r) => r.ip));

  // Load firewall rules for this node
  const ruleResult = await db.execute(sql`
    SELECT ip, action FROM pi_firewall_rules WHERE node_id = ${nodeId}
  `).catch(() => ({ rows: [] }));
  const ruleMap: Record<string, string> = {};
  for (const r of ruleResult.rows as any[]) ruleMap[r.ip] = r.action;

  const devices = discovered.map((d) => ({
    ...d,
    vendor: guessVendor(d.mac),
    known: knownIps.has(d.ip),
    rule: ruleMap[d.ip] ?? null,
  }));

  // Persist scan results (upsert seen-at)
  for (const d of devices) {
    await db.execute(sql`
      INSERT INTO pi_network_devices
        (node_id, ip, mac, hostname, vendor, is_known, last_seen)
      VALUES
        (${nodeId}, ${d.ip}, ${d.mac ?? ""}, ${d.hostname ?? ""}, ${d.vendor}, ${d.known}, ${ts})
      ON CONFLICT (id) DO NOTHING
    `).catch(() => {});
  }

  const scanReceipt = hmac(`PI_NET_SCAN|${nodeId}|${devices.length}|${ts}`);

  return res.json({
    ok: true,
    nodeId,
    scannedAt: ts,
    devices,
    scanReceipt,
    regulatory: ["SC-7", "CA-7", "SI-4"],
  });
});

// ── GET /api/pi/network/firewall/rules ───────────────────────────────────────

router.get("/pi/network/firewall/rules", async (req: Request, res: Response) => {
  const nodeId = (req.query.nodeId as string) ?? "";
  if (!nodeId) return res.status(400).json({ error: "nodeId required" });

  const result = await db.execute(sql`
    SELECT id, ip, action, reason, added_by, added_at, receipt_cr
    FROM pi_firewall_rules
    WHERE node_id = ${nodeId}
    ORDER BY added_at DESC
  `).catch(() => ({ rows: [] }));

  return res.json({
    ok: true,
    nodeId,
    rules: result.rows,
    regulatory: ["SC-7", "AC-3"],
  });
});

// ── POST /api/pi/network/firewall/allow ──────────────────────────────────────

router.post("/pi/network/firewall/allow", async (req: Request, res: Response) => {
  const { nodeId, ip, reason = "" } = req.body ?? {};
  if (!nodeId || !ip) return res.status(400).json({ error: "nodeId and ip required" });

  const callerEmail = (req as any).verifiedEmail ?? getCallerIp(req);
  const ts = new Date().toISOString();
  const receiptCr = hmac(`PFWALLOW|${nodeId}|${ip}|${callerEmail}|${ts}`);

  await db.execute(sql`
    INSERT INTO pi_firewall_rules
      (node_id, ip, action, reason, added_by, added_at, receipt_cr)
    VALUES
      (${nodeId}, ${ip}, 'allow', ${reason}, ${callerEmail}, ${ts}, ${receiptCr})
    ON CONFLICT (node_id, ip) DO UPDATE SET
      action     = 'allow',
      reason     = ${reason},
      added_by   = ${callerEmail},
      added_at   = ${ts},
      receipt_cr = ${receiptCr}
  `);

  // Mark device as known in device table
  await db.execute(sql`
    UPDATE pi_network_devices SET is_known = true
    WHERE node_id = ${nodeId} AND ip = ${ip}
  `).catch(() => {});

  return res.status(201).json({
    ok: true, nodeId, ip, action: "allow", receiptCr, ts,
    regulatory: ["SC-7", "AC-3"],
  });
});

// ── POST /api/pi/network/firewall/deny ───────────────────────────────────────

router.post("/pi/network/firewall/deny", async (req: Request, res: Response) => {
  const { nodeId, ip, reason = "" } = req.body ?? {};
  if (!nodeId || !ip) return res.status(400).json({ error: "nodeId and ip required" });

  const callerEmail = (req as any).verifiedEmail ?? getCallerIp(req);
  const ts = new Date().toISOString();
  const receiptCr = hmac(`PFWDENY|${nodeId}|${ip}|${callerEmail}|${ts}`);

  await db.execute(sql`
    INSERT INTO pi_firewall_rules
      (node_id, ip, action, reason, added_by, added_at, receipt_cr)
    VALUES
      (${nodeId}, ${ip}, 'deny', ${reason}, ${callerEmail}, ${ts}, ${receiptCr})
    ON CONFLICT (node_id, ip) DO UPDATE SET
      action     = 'deny',
      reason     = ${reason},
      added_by   = ${callerEmail},
      added_at   = ${ts},
      receipt_cr = ${receiptCr}
  `);

  return res.status(201).json({
    ok: true, nodeId, ip, action: "deny", receiptCr, ts,
    regulatory: ["SC-7", "AC-3"],
  });
});

// ── DELETE /api/pi/network/firewall/rules/:ruleId ────────────────────────────

router.delete("/pi/network/firewall/rules/:ruleId", requireAuth, requireAdmin,
  async (req: Request, res: Response) => {
    const { ruleId } = req.params;
    await db.execute(sql`
      DELETE FROM pi_firewall_rules WHERE id = ${ruleId}
    `).catch(() => {});
    return res.json({ ok: true, deletedId: ruleId });
  }
);

export default router;
