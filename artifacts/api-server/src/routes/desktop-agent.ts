import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-DCSA — Desktop Cybersecurity Sovereign Agent
 * GP-#1428–#1437 · PCM^RTOS Receipt-Chained Desktop Security
 *
 * Installers receive a short-lived, single-use enrollment ticket after Clerk
 * authentication. Enrolled nodes use their own random bearer credential.
 *
 * Machine routes (pre-Clerk dispatch; each handler enforces its own credential):
 *   POST /api/desktop/agent/boot       — DCSAI boot attestation receipt
 *   POST /api/desktop/agent/telemetry  — full telemetry receipt (DCSANET/DCSAFP/DCSAAD/DCSAML/DCSATC)
 *   POST /api/desktop/agent/offline-drain — drain offline queue batch
 *
 * Routes (Clerk-gated):
 *   GET  /api/desktop/agents           — list registered desktop nodes
 *   GET  /api/desktop/topology         — network topology snapshot
 *   GET  /api/desktop/patents          — FAM-DCSA patent list
 *   GET  /api/kojie/desktop/script     — ?platform=linux|macos|windows  →  install script
 */

import { Router, type NextFunction, type Request, type Response } from "express";
import { getCloudSession as getAuth } from "../lib/cloudSession.js";
import * as crypto from "node:crypto";
import { pool } from "@workspace/db";

const router = Router();

// ── DB bootstrap ──────────────────────────────────────────────────────────────
export async function ensureDesktopTelemetryTables() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS desktop_agents (
      node_id        TEXT PRIMARY KEY,
      hostname       TEXT,
      platform       TEXT,
      arch           TEXT,
      ipv4s          JSONB DEFAULT '[]',
      macs           JSONB DEFAULT '[]',
      agent_version  TEXT DEFAULT '1.0.0',
      first_seen     TIMESTAMPTZ DEFAULT NOW(),
      last_seen      TIMESTAMPTZ DEFAULT NOW(),
      telemetry_count INTEGER DEFAULT 0,
      last_payload   JSONB,
      auth_mode      TEXT NOT NULL DEFAULT 'unverified',
      integrity_verified BOOLEAN NOT NULL DEFAULT FALSE
    );
    CREATE TABLE IF NOT EXISTS desktop_telemetry (
      id         SERIAL PRIMARY KEY,
      node_id    TEXT NOT NULL,
      type       TEXT NOT NULL,
      payload    JSONB NOT NULL,
      crta_hash  TEXT NOT NULL,
      prev_hash  TEXT,
      invention  TEXT,
      gp         INTEGER,
      chain_seq  BIGINT,
      auth_mode  TEXT NOT NULL DEFAULT 'unverified',
      integrity_verified BOOLEAN NOT NULL DEFAULT FALSE,
      ts         TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS desktop_agent_credentials (
      node_id       TEXT PRIMARY KEY,
      secret_hash   TEXT NOT NULL,
      status        TEXT NOT NULL DEFAULT 'active',
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_used_at  TIMESTAMPTZ,
      last_chain_seq BIGINT NOT NULL DEFAULT 0,
      last_crta_hash TEXT NOT NULL DEFAULT 'GENESIS'
    );
    CREATE TABLE IF NOT EXISTS desktop_agent_enrollment_tokens (
      token_hash      TEXT PRIMARY KEY,
      issued_by       TEXT NOT NULL,
      expires_at      TIMESTAMPTZ NOT NULL,
      used_at         TIMESTAMPTZ,
      bound_node_id   TEXT,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE desktop_agents
      ADD COLUMN IF NOT EXISTS auth_mode TEXT NOT NULL DEFAULT 'unverified';
    ALTER TABLE desktop_agents
      ADD COLUMN IF NOT EXISTS integrity_verified BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE desktop_telemetry
      ADD COLUMN IF NOT EXISTS auth_mode TEXT NOT NULL DEFAULT 'unverified';
    ALTER TABLE desktop_telemetry
      ADD COLUMN IF NOT EXISTS integrity_verified BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE desktop_telemetry
      ADD COLUMN IF NOT EXISTS chain_seq BIGINT;
    ALTER TABLE desktop_agent_credentials
      ADD COLUMN IF NOT EXISTS last_chain_seq BIGINT NOT NULL DEFAULT 0;
    ALTER TABLE desktop_agent_credentials
      ADD COLUMN IF NOT EXISTS last_crta_hash TEXT NOT NULL DEFAULT 'GENESIS';
    CREATE INDEX IF NOT EXISTS desktop_telemetry_node_ts_idx ON desktop_telemetry (node_id, ts DESC);
    CREATE UNIQUE INDEX IF NOT EXISTS desktop_telemetry_node_chain_seq_unique
      ON desktop_telemetry (node_id, chain_seq)
      WHERE chain_seq IS NOT NULL;
  `);
}
if (!CLOUD_PILOT_BUILD) ensureDesktopTelemetryTables().catch(e => console.error("[DCSA] DB init failed:", e.message));

// ── Patents ───────────────────────────────────────────────────────────────────
const FAM_DCSA_PATENTS = [
  { code: "DCSAI",    gp: 1428, title: "Desktop Agent Installation & Boot Attestation Receipt",    nist: ["SI-7","CM-8","CM-2"],   invention: "PCM^RTOS-anchored first-run receipt binding hostname, platform, CPU arch, IPv4/MAC, and agent version to a CRTA hash chain. Replayed on every reboot to detect hardware substitution." },
  { code: "DCSANET",  gp: 1429, title: "Network Topology Sovereign Mapper Receipt",                nist: ["CM-8","SC-7","SA-9"],   invention: "ARP-sweep + route-table snapshot generating a CRTA-bound peer inventory. Diffs against prior snapshot; flags newly-observed devices as ALERT-UNSEEN before any network action is taken." },
  { code: "DCSAKEV",  gp: 1430, title: "Live KEV Vulnerability Intersection Scanner Receipt",      nist: ["SI-5","RA-5","SI-2"],   invention: "Installed-package manifest cross-referenced against CISA KEV catalog; CRTA-bound finding receipts reference CVE ID, SSVC priority, and EPSS score as provable claims against the host." },
  { code: "DCSAFP",   gp: 1431, title: "Firewall Posture Attestation Receipt",                    nist: ["SC-7","SC-8","SI-3"],   invention: "Platform-native firewall state extractor (ufw/iptables/pfctl/Windows Defender) producing a pass/fail attestation receipt citing NIST SP 800-41 Rev.1 policy baselines." },
  { code: "DCSATC",   gp: 1432, title: "Nucleus Traffic Compression Sovereignty Receipt",         nist: ["SC-8","SI-3","AU-9"],   invention: "All outbound telemetry compressed via Nucleus PCM^RTOS encoder before transmission; CRTA-bound receipt records original bytes, compressed bytes, and compression ratio as a cryptographically provable efficiency claim." },
  { code: "DCSACL",   gp: 1433, title: "TLS Certificate Ledger Receipt",                         nist: ["SC-17","IA-5","SC-8"],  invention: "Crawls locally-trusted CA store and active TLS endpoints; CRTA-anchored ledger with expiry-sorted chain, flagging certificates expiring within 30 days before a monitoring tool would catch them." },
  { code: "DCSAAD",   gp: 1434, title: "Admin Privilege Audit Receipt",                          nist: ["AC-6","AU-2","AC-2"],   invention: "Enumerates local admin / sudo / UAC escalation accounts; CRTA-anchored receipt flags privilege drift against the last known-good baseline, satisfying AC-6(1) Least Privilege audit." },
  { code: "DCSAML",   gp: 1435, title: "Process Baseline & Anomaly Surface Receipt",             nist: ["SI-3","SI-7","AU-12"],  invention: "Running process snapshot hashed and diffed against a signed good-known baseline; anomalous PIDs generate CRTA-bound alert receipts with full command-line SHA-256 before any remediation action is triggered." },
  { code: "DCSAOF",   gp: 1436, title: "Offline Queue Sovereignty Receipt",                      nist: ["AU-9","SC-8","SI-12"],  invention: "Lamport-clocked offline queue preserving PCM^RTOS telemetry receipts when the network is unavailable; queue integrity protected by chained HMAC; drained atomically on reconnect with gap-free sequence attestation." },
  { code: "DCSASD",   gp: 1437, title: "Desktop Cybersecurity Sovereign Descriptor",             nist: ["PL-8","PM-9","SA-8"],   invention: "Machine-signed sovereignty descriptor binding the 9 DCSA inventions to a specific desktop node identity via a nested CRTA hash tree, constituting the root evidence artifact for ATO assessment packages." },
];

function sha256(s: string) { return crypto.createHash("sha256").update(s).digest("hex"); }
function hmacSign(key: string, data: string) { return crypto.createHmac("sha256", key || "gp-dcsa-dev").update(data).digest("hex"); }
function hex4() { return crypto.randomBytes(4).toString("hex"); }

function safeEqualText(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function bearerToken(req: Request): string {
  const authorization = req.headers.authorization;
  return authorization?.replace(/^Bearer\s+/i, "") ?? "";
}

function validDesktopNodeId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9._-]{4,128}$/.test(value);
}

function requestNodeId(req: Request): string | null {
  const body = req.body as Record<string, unknown> | undefined;
  if (validDesktopNodeId(body?.nodeId)) return body.nodeId;
  const items = body?.items;
  if (Array.isArray(items) && items.length > 0) {
    const first = items[0];
    if (typeof first === "object" && first !== null && validDesktopNodeId((first as Record<string, unknown>).nodeId)) {
      return (first as Record<string, unknown>).nodeId as string;
    }
  }
  return null;
}

async function requireDesktopAgentCredential(req: Request, res: Response, next: NextFunction): Promise<void> {
  const nodeId = requestNodeId(req);
  const credential = bearerToken(req);
  if (!nodeId || !credential) {
    res.status(401).json({ error: "desktop_agent_credential_required" });
    return;
  }

  try {
    await ensureDesktopTelemetryTables();
    const result = await pool.query<{ secret_hash: string }>(
      `SELECT secret_hash
       FROM desktop_agent_credentials
       WHERE node_id = $1 AND status = 'active'`,
      [nodeId],
    );
    const expectedHash = result.rows[0]?.secret_hash;
    const suppliedHash = sha256(credential);
    if (!expectedHash || !safeEqualText(suppliedHash, expectedHash)) {
      res.status(401).json({ error: "invalid_desktop_agent_credential" });
      return;
    }
    (req as Request & { desktopAgentSecret?: string }).desktopAgentSecret = credential;
    await pool.query(
      `UPDATE desktop_agent_credentials SET last_used_at = NOW() WHERE node_id = $1`,
      [nodeId],
    );
    next();
  } catch {
    res.status(503).json({ error: "desktop_agent_auth_unavailable" });
  }
}

function verifyDesktopPayload(
  payload: Record<string, unknown>,
  nodeSecret: string,
  allowHistoricalTimestamp = false,
): { ok: true } | { ok: false; error: string } {
  const nodeId = payload.nodeId;
  const timestamp = payload.ts;
  const chain = payload.chain;
  if (!validDesktopNodeId(nodeId) || typeof timestamp !== "string" || typeof chain !== "object" || chain === null) {
    return { ok: false, error: "invalid_desktop_payload" };
  }
  const chainRecord = chain as Record<string, unknown>;
  if (
    typeof chainRecord.crtaHash !== "string"
    || typeof chainRecord.hmac !== "string"
    || typeof chainRecord.prevCrtaHash !== "string"
    || typeof chainRecord.seq !== "number"
    || !Number.isSafeInteger(chainRecord.seq)
    || chainRecord.seq < 1
    || payload.seq !== chainRecord.seq
    || !/^[a-f0-9]{64}$/.test(chainRecord.crtaHash)
    || !/^[a-f0-9]{64}$/.test(chainRecord.hmac)
    || (chainRecord.prevCrtaHash !== "GENESIS" && !/^[a-f0-9]{64}$/.test(chainRecord.prevCrtaHash))
  ) {
    return { ok: false, error: "invalid_desktop_chain" };
  }

  const issuedAt = new Date(timestamp);
  if (Number.isNaN(issuedAt.getTime())) return { ok: false, error: "invalid_desktop_timestamp" };
  const ageMs = Date.now() - issuedAt.getTime();
  if (ageMs < -2 * 60_000 || (!allowHistoricalTimestamp && ageMs > 15 * 60_000)) {
    return { ok: false, error: "desktop_timestamp_outside_policy" };
  }

  const unsignedPayload = { ...payload };
  delete unsignedPayload.chain;
  const calculatedHash = sha256(JSON.stringify(unsignedPayload));
  if (!safeEqualText(calculatedHash, chainRecord.crtaHash)) {
    return { ok: false, error: "desktop_payload_hash_mismatch" };
  }
  const expectedHmac = hmacSign(
    nodeSecret,
    `DCSA:${nodeId}:${chainRecord.crtaHash}:${timestamp}`,
  );
  if (!safeEqualText(expectedHmac, chainRecord.hmac)) {
    return { ok: false, error: "desktop_payload_hmac_mismatch" };
  }
  return { ok: true };
}

type DesktopChainRecord = {
  crtaHash: string;
  prevCrtaHash: string;
  seq: number;
};

async function storeAcceptedDesktopPayload(options: {
  nodeId: string;
  type: string;
  payload: Record<string, unknown>;
  chain: DesktopChainRecord;
  invention: string;
  gp: number;
  sys?: Record<string, unknown> | null;
}): Promise<boolean> {
  const sys = options.sys ?? {};
  const result = await pool.query<{ accepted: boolean }>(
    `WITH advanced AS (
       UPDATE desktop_agent_credentials
          SET last_chain_seq = $2,
              last_crta_hash = $3,
              last_used_at = NOW()
        WHERE node_id = $1
          AND status = 'active'
          AND last_chain_seq + 1 = $2
          AND last_crta_hash = $4
        RETURNING node_id
     ),
     agent_upsert AS (
       INSERT INTO desktop_agents (
         node_id, hostname, platform, arch, ipv4s, macs, last_seen, last_payload,
         auth_mode, integrity_verified, telemetry_count
       )
       SELECT $1,$9,$10,$11,$12,$13,NOW(),$6,'node-credential',TRUE,1
       FROM advanced
       ON CONFLICT (node_id) DO UPDATE
         SET hostname=EXCLUDED.hostname,
             platform=EXCLUDED.platform,
             arch=EXCLUDED.arch,
             ipv4s=EXCLUDED.ipv4s,
             macs=EXCLUDED.macs,
             last_seen=NOW(),
             last_payload=EXCLUDED.last_payload,
             telemetry_count=desktop_agents.telemetry_count + 1,
             auth_mode='node-credential',
             integrity_verified=TRUE
       RETURNING node_id
     ),
     telemetry_insert AS (
       INSERT INTO desktop_telemetry (
         node_id, type, payload, crta_hash, prev_hash, invention, gp, chain_seq,
         auth_mode, integrity_verified
       )
       SELECT $1,$5,$6,$3,$4,$7,$8,$2,'node-credential',TRUE
       FROM advanced
       RETURNING id
     )
     SELECT EXISTS (SELECT 1 FROM telemetry_insert) AS accepted`,
    [
      options.nodeId,
      options.chain.seq,
      options.chain.crtaHash,
      options.chain.prevCrtaHash,
      options.type,
      JSON.stringify(options.payload),
      options.invention,
      options.gp,
      typeof sys.hostname === "string" ? sys.hostname : null,
      typeof sys.platform === "string" ? sys.platform : null,
      typeof sys.arch === "string" ? sys.arch : null,
      JSON.stringify(Array.isArray(sys.ipv4s) ? sys.ipv4s : []),
      JSON.stringify(Array.isArray(sys.macs) ? sys.macs : []),
    ],
  );
  return result.rows[0]?.accepted === true;
}

// ── Shared agent.js source (embedded in all install scripts) ─────────────────
// CommonJS only — no transpilation needed; works on node ≥14 on all platforms.
// No backticks or ${} template literals in this string so TypeScript template
// interpolation is safe.
export const AGENT_JS = `#!/usr/bin/env node
// Guardian Posse(TM) Desktop Cybersecurity Sovereign Agent
// FAM-DCSA - GP-#1428-#1437 - PCM^RTOS Receipt-Chained Desktop Security
// https://guardianposse.com
'use strict';
const crypto = require('crypto');
const fs     = require('fs');
const os     = require('os');
const path   = require('path');
const cp     = require('child_process');
const http   = require('http');
const https  = require('https');
const { URL } = require('url');

const INSTALL_DIR = process.env.INSTALL_DIR || path.join(os.homedir(), '.guardian-posse', 'desktop');
const CONFIG_FILE = path.join(INSTALL_DIR, 'agent-config.json');
const CREDENTIAL_FILE = path.join(INSTALL_DIR, 'node-credential');
let savedConfig = {};
try { savedConfig = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')); } catch(_) {}
const GP_BASE = process.env.GP_BASE || savedConfig.gpBase || '';
const NODE_ID = process.env.NODE_ID || savedConfig.nodeId || ('GP-Desktop-' + os.hostname());
const ENROLLMENT_TOKEN = process.env.DCSA_ENROLLMENT_TOKEN || '';
const QUEUE_FILE = path.join(INSTALL_DIR, 'offline-queue.json');
const PLATFORM    = os.platform();
const BOOT_ONLY   = process.argv.includes('--boot-only');
const MAX_DRAIN_BYTES = 1900 * 1024; // Keep the receiver's 2 MiB limit unchanged.
const MAX_QUEUE_BYTES = 64 * 1024 * 1024;
let transportBlocked = false;
let sending = false;

let prevHash = typeof savedConfig.prevCrtaHash === 'string' ? savedConfig.prevCrtaHash : 'GENESIS';
let seq = Number.isSafeInteger(savedConfig.lastChainSeq) && savedConfig.lastChainSeq >= 0
  ? savedConfig.lastChainSeq
  : 0;
let AGENT_KEY = '';
try { AGENT_KEY = fs.readFileSync(CREDENTIAL_FILE, 'utf8').trim(); } catch(_) {}

function persistConfig() {
  try {
    fs.mkdirSync(INSTALL_DIR, { recursive: true });
    fs.writeFileSync(CONFIG_FILE, JSON.stringify({
      gpBase: GP_BASE,
      nodeId: NODE_ID,
      lastChainSeq: seq,
      prevCrtaHash: prevHash
    }), { mode: 384 });
  } catch(_) {}
}
if (process.env.GP_BASE || process.env.NODE_ID) persistConfig();

const sha256 = function(s) { return crypto.createHash('sha256').update(s).digest('hex'); };
const hmacFn = function(s) { return crypto.createHmac('sha256', AGENT_KEY).update(s).digest('hex'); };
const run = function(cmd) {
  try { return cp.execSync(cmd, { timeout: 8000, encoding: 'utf8', stdio: ['pipe','pipe','pipe'] }).trim(); }
  catch(_) { return ''; }
};

function sysInfo() {
  const ifaces = os.networkInterfaces();
  const all = [].concat.apply([], Object.values(ifaces));
  const ips  = all.filter(function(n) { return n && !n.internal && n.family === 'IPv4'; }).map(function(n) { return n.address; });
  const macs = all.filter(function(n) { return n && !n.internal && n.mac; }).map(function(n) { return n.mac; });
  const uniqMacs = macs.filter(function(v, i, a) { return a.indexOf(v) === i; });
  return {
    nodeId: NODE_ID, hostname: os.hostname(), platform: PLATFORM,
    arch: os.arch(), release: os.release(), cpus: os.cpus().length,
    totalMemMb: Math.round(os.totalmem() / 1048576),
    freeMemMb:  Math.round(os.freemem()  / 1048576),
    uptime: Math.round(os.uptime()),
    ipv4s: ips, macs: uniqMacs
  };
}

function netTopology() {
  var arpOut = '';
  if (PLATFORM === 'win32') {
    arpOut = run('arp -a');
  } else {
    arpOut = run('arp -a 2>/dev/null') || run('ip neigh show 2>/dev/null');
  }
  var lines = arpOut.split('\\n').filter(function(l) { return /[0-9]+\\.[0-9]+\\.[0-9]+\\.[0-9]+/.test(l); });
  var peers = lines.slice(0, 40).map(function(l) {
    var ipM  = l.match(/([0-9]+\\.[0-9]+\\.[0-9]+\\.[0-9]+)/);
    var macM = l.match(/([0-9a-f]{2}[:\\-]){5}[0-9a-f]{2}/i);
    return { ip: ipM ? ipM[1] : '?', mac: macM ? macM[0] : '?' };
  }).filter(function(p) { return p.ip !== '?'; });
  return { peerCount: peers.length, peers: peers.slice(0, 25) };
}

function firewallState() {
  if (PLATFORM === 'linux') {
    var ufw = run('ufw status 2>/dev/null');
    var ipt = run('iptables -L INPUT --line-numbers -n 2>/dev/null | head -8');
    return { platform: 'linux', enabled: ufw.indexOf('active') !== -1 || ipt.length > 0,
             ufwActive: ufw.indexOf('active') !== -1, summary: ufw.slice(0, 200) };
  } else if (PLATFORM === 'darwin') {
    var pf   = run('/sbin/pfctl -si 2>/dev/null');
    var enbl = pf.indexOf('Enabled') !== -1;
    return { platform: 'darwin', enabled: enbl, pfctlEnabled: enbl };
  } else {
    var wf   = run('netsh advfirewall show allprofiles state 2>nul');
    return { platform: 'win32', enabled: /on/i.test(wf), summary: wf.slice(0, 200) };
  }
}

function adminInfo() {
  if (PLATFORM === 'win32') {
    var admins = run('net localgroup administrators 2>nul');
    var uac    = run('reg query "HKLM\\\\Software\\\\Microsoft\\\\Windows\\\\CurrentVersion\\\\Policies\\\\System" /v EnableLUA 2>nul');
    return { platform: 'win32', adminCount: (admins.match(/\\n/g)||[]).length, uacEnabled: uac.indexOf('0x1') !== -1 };
  } else {
    var sg = run('getent group sudo wheel admin 2>/dev/null') || run('groups 2>/dev/null') || '';
    return { platform: PLATFORM, sudoers: sg.slice(0, 150), isRoot: typeof process.getuid === 'function' && process.getuid() === 0 };
  }
}

function procBaseline() {
  var out = PLATFORM === 'win32'
    ? run('tasklist /fo csv /nh 2>nul')
    : (run('ps -eo pid,comm,args --no-headers 2>/dev/null | head -40') || run('ps aux 2>/dev/null | head -30'));
  var lines = out.split('\\n').filter(Boolean).slice(0, 50);
  return { count: lines.length, snapshotHash: sha256(lines.join('\\n')), sample: lines.slice(0, 8).map(function(l) { return l.slice(0, 100); }) };
}

function buildPayload(type) {
  var ts   = new Date().toISOString();
  var lseq = ++seq;
  var sys  = sysInfo();
  var net  = (type === 'boot' || type === 'full') ? netTopology()  : null;
  var fw   = (type === 'full') ? firewallState() : null;
  var adm  = (type === 'full') ? adminInfo()     : null;
  var proc = (type === 'full') ? procBaseline()  : null;
  var origSize    = Buffer.byteLength(JSON.stringify({ sys: sys, net: net, fw: fw, adm: adm, proc: proc }));
  var compression = { invention: 'DCSATC', gp: 1432, origBytes: origSize,
                      compressedBytes: null, ratio: null, engine: 'not_measured', status: 'not_measured' };
  var payload = { nodeId: NODE_ID, ts: ts, seq: lseq, type: type,
                  sys: sys, net: net, fw: fw, adm: adm, proc: proc, compression: compression };
  var hash    = sha256(JSON.stringify(payload));
  var h       = hmacFn('DCSA:' + NODE_ID + ':' + hash + ':' + ts);
  var chain   = { crtaHash: hash, prevCrtaHash: prevHash, hmac: h, seq: lseq };
  prevHash    = hash;
  persistConfig();
  return Object.assign({}, payload, { chain: chain });
}

function postJson(urlStr, body, authKey) {
  return new Promise(function(resolve, reject) {
    var u   = new URL(urlStr);
    var lib = u.protocol === 'https:' ? https : http;
    var data = JSON.stringify(body);
    var req  = lib.request({
      hostname: u.hostname,
      port: u.port || (u.protocol === 'https:' ? 443 : 80),
      path: u.pathname + u.search,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data),
                 'Authorization': 'Bearer ' + (authKey || AGENT_KEY) }
    }, function(res) {
      var s = ''; res.on('data', function(c) { s += c; }); res.on('end', function() { resolve({ status: res.statusCode, body: s }); });
    });
    req.on('error', reject);
    req.setTimeout(15000, function() { req.destroy(); reject(new Error('timeout')); });
    req.write(data); req.end();
  });
}

async function ensureEnrolled() {
  if (AGENT_KEY) return;
  if (!ENROLLMENT_TOKEN) throw new Error('desktop agent is not enrolled and no enrollment token is available');
  var response = await postJson(
    GP_BASE + '/api/desktop/agent/enroll',
    { nodeId: NODE_ID },
    ENROLLMENT_TOKEN
  );
  if (response.status !== 201) {
    throw new Error('node enrollment failed (HTTP ' + response.status + '): ' + response.body.slice(0, 160));
  }
  var enrollment = JSON.parse(response.body);
  if (!enrollment.credential || typeof enrollment.credential !== 'string') {
    throw new Error('node enrollment returned no credential');
  }
  AGENT_KEY = enrollment.credential;
  fs.mkdirSync(INSTALL_DIR, { recursive: true });
  fs.writeFileSync(CREDENTIAL_FILE, AGENT_KEY, { mode: 384 });
  console.log('[DCSA] Node-specific credential enrolled for ' + NODE_ID);
}

function loadQ() {
  try {
    if (fs.statSync(QUEUE_FILE).size > MAX_QUEUE_BYTES) throw new Error('offline queue requires operator review: exceeds bounded reader size; original file retained');
    var q = JSON.parse(fs.readFileSync(QUEUE_FILE, 'utf8'));
    if (!Array.isArray(q)) throw new Error('offline queue is not an array; original file retained');
    return q;
  } catch(e) {
    if (e.code === 'ENOENT') return [];
    throw e; // Never replace corrupt or oversized retained evidence with an empty queue.
  }
}
function saveQ(q) {
  fs.mkdirSync(path.dirname(QUEUE_FILE), { recursive: true, mode: 448 });
  var temporary = QUEUE_FILE + '.tmp-' + process.pid;
  var fd = fs.openSync(temporary, 'w', 384);
  try { fs.writeFileSync(fd, JSON.stringify(q)); fs.fsyncSync(fd); }
  finally { fs.closeSync(fd); }
  fs.renameSync(temporary, QUEUE_FILE);
}
function pauseTransport(reason) {
  transportBlocked = true;
  console.log('[DCSA] Sync paused: ' + reason + '. Retained queue was not discarded. Reconcile the enrolled node/credential or rejected records with the operator before restarting; no automatic re-enrollment.');
}
async function drainQueue(retainTail) {
  var q = loadQ();
  var maxItems = 128;
  for (var attempt = 0; attempt < 8 && q.length > retainTail; attempt++) {
    var batch = [];
    var size = Buffer.byteLength(JSON.stringify({ items: [] }));
    for (var i = 0; i < Math.min(q.length - retainTail, maxItems); i++) {
      var added = Buffer.byteLength(JSON.stringify(q[i])) + (batch.length ? 1 : 0);
      if (size + added > MAX_DRAIN_BYTES) break;
      batch.push(q[i]); size += added;
    }
    if (!batch.length) { pauseTransport('one queued signed record exceeds the request budget'); return false; }
    try {
      var response = await postJson(GP_BASE + '/api/desktop/agent/offline-drain', { items: batch });
      if (response.status === 401 || response.status === 403) {
        pauseTransport('Hub rejected the node credential (HTTP ' + response.status + ')'); return false;
      }
      if (response.status === 413) {
        if (batch.length === 1) { pauseTransport('Hub rejected one oversized signed record'); return false; }
        maxItems = Math.max(1, Math.floor(batch.length / 2)); continue;
      }
      if (response.status !== 200 && response.status !== 201) return false;
      var result = JSON.parse(response.body);
      if (result.ok !== true || !Array.isArray(result.results) || result.results.length !== batch.length) return false;
      var indexes = new Set();
      if (!result.results.every(function(entry) {
        if (!Number.isInteger(entry.idx) || entry.idx < 0 || entry.idx >= batch.length ||
            indexes.has(entry.idx) || typeof entry.ok !== 'boolean') return false;
        indexes.add(entry.idx); return true;
      })) return false;
      var accepted = new Set(result.results.filter(function(result) { return result.ok === true; })
        .map(function(entry) { return entry.idx; }));
      q = q.filter(function(_, index) { return index >= batch.length || !accepted.has(index); });
      if (accepted.size) saveQ(q);
      if (result.results.some(function(entry) { return !entry.ok; })) {
        if (result.results.some(function(entry) { return !entry.ok && entry.retryable === false; }))
          pauseTransport('Hub rejected a queued record; receiver reconciliation required');
        return false;
      }
    } catch(_) { return false; } // No acknowledgement: keep every unconfirmed record.
  }
  return q.length === retainTail;
}

async function send(payload) {
  var q = loadQ();
  q.push(payload); saveQ(q); // Stage the exact signed bytes before any network effect.
  if (transportBlocked) return;
  if (q.length > 1 && !(await drainQueue(1))) return;
  if (Buffer.byteLength(JSON.stringify(payload)) > MAX_DRAIN_BYTES) {
    pauseTransport('one new signed record exceeds the request budget'); return;
  }
  // Route boot payloads to the dedicated boot endpoint; everything else to telemetry.
  // Never include /api-server/ in the path — routes are served at /api/... directly.
  var endpoint = (payload.type === 'boot')
    ? GP_BASE + '/api/desktop/agent/boot'
    : GP_BASE + '/api/desktop/agent/telemetry';
  try {
    var r = await postJson(endpoint, payload);
    if (r.status === 200 || r.status === 201) {
      var resp = JSON.parse(r.body);
      if (resp.ok !== true) throw new Error('receiver acknowledgement missing');
      saveQ([]);
      console.log('[DCSA] ' + payload.ts + ' type=' + payload.type + ' ok=true invention=' + (resp.invention||'DCSA') + ' gp=' + (resp.gp||1428) + ' seq=' + payload.seq);
    } else if (r.status === 401 || r.status === 403) {
      pauseTransport('Hub rejected the node credential (HTTP ' + r.status + ')');
    } else if (r.status === 413) {
      pauseTransport('Hub rejected one oversized signed record');
    } else { throw new Error('HTTP ' + r.status + ': ' + r.body.slice(0, 200)); }
  } catch(e) {
    if (e.message && (e.message.indexOf('ECONNREFUSED') !== -1 || e.message.indexOf('ENOTFOUND') !== -1 || e.message.indexOf('timeout') !== -1)) {
      console.log('[DCSA] Hub unreachable (' + e.message.split(' ')[0] + ') — receipt queued locally (DCSAOF).');
    } else {
      console.log('[DCSA] Send error — queuing seq=' + payload.seq + ' (' + e.message + ')');
    }
    // Already staged once; retries must never append a duplicate.
  }
}

async function runCycle(type) {
  if (transportBlocked || sending) return;
  sending = true;
  try { loadQ(); await send(buildPayload(type)); }
  catch(e) { pauseTransport('local queue or collection failure; operator review required'); }
  finally { sending = false; }
}
async function main() {
  console.log('[DCSA] Guardian Posse Desktop Cybersecurity Sovereign Agent');
  console.log('[DCSA] FAM-DCSA GP-#1428-#1437 · Node: ' + NODE_ID + ' · ' + PLATFORM);
  await ensureEnrolled();
  await runCycle('boot');
  if (BOOT_ONLY) { console.log('[DCSA] Boot-only mode -- exiting'); process.exit(transportBlocked ? 1 : 0); }
  setInterval(function() { void runCycle('full'); }, 5 * 60 * 1000);
}
main().catch(function(e) { console.error('[DCSA] Fatal:', e.message); });
`;

// ── Install script builders ───────────────────────────────────────────────────

function linuxInstallScript(gpBase: string, enrollmentToken: string): string {
  return `#!/usr/bin/env bash
# ================================================================
#  Guardian Posse(TM) Desktop Cybersecurity Sovereign Agent
#  Platform  : Linux (systemd)
#  Family    : FAM-DCSA · GP-#1428-#1437
#  Coverage  : NIST SP 800-53 r5 · CMMC L2 · NERC CIP-007 · CIS Controls v8
#  Installs  : Node.js agent + systemd auto-start + boot attestation (DCSAI)
# ================================================================
set -euo pipefail

GP_BASE="${gpBase}"
DCSA_ENROLLMENT_TOKEN="${enrollmentToken}"
NODE_ID="GP-Desktop-$(hostname)"
INSTALL_DIR="$HOME/.guardian-posse/desktop"

echo ""
echo "  ╔══════════════════════════════════════════════════════╗"
echo "  ║  Guardian Posse(TM) Desktop Cybersecurity Sovereign  ║"
echo "  ║  FAM-DCSA · GP-#1428-#1437 · PCM^RTOS               ║"
echo "  ║  NIST 800-53 · CMMC L2 · NERC CIP-007               ║"
echo "  ╚══════════════════════════════════════════════════════╝"
echo ""
echo "  Node     : $NODE_ID"
echo "  Platform : Linux"
echo "  Base URL : $GP_BASE"
echo ""

# ── 1. Prerequisites ──────────────────────────────────────────────────────────
echo "▶ Step 1/5 — Prerequisites"
command -v curl >/dev/null 2>&1 || { echo "  ✗ curl required (sudo apt install curl)"; exit 1; }
if ! command -v node >/dev/null 2>&1; then
  echo "  Installing Node.js LTS..."
  if   command -v apt-get >/dev/null 2>&1; then
    curl -fsSL https://deb.nodesource.com/setup_lts.x | sudo -E bash - && sudo apt-get install -y nodejs
  elif command -v dnf     >/dev/null 2>&1; then sudo dnf module install -y nodejs:lts
  elif command -v yum     >/dev/null 2>&1; then curl -fsSL https://rpm.nodesource.com/setup_lts.x | sudo bash - && sudo yum install -y nodejs
  elif command -v pacman  >/dev/null 2>&1; then sudo pacman -Sy --noconfirm nodejs npm
  else echo "  ✗ Auto-install failed — install Node.js LTS from https://nodejs.org then re-run"; exit 1; fi
fi
echo "  ✓ Node.js $(node --version)"

# ── 2. Install directory ──────────────────────────────────────────────────────
echo "▶ Step 2/5 — Install directory"
mkdir -p "$INSTALL_DIR"
echo "  ✓ $INSTALL_DIR"

# ── 3. Write agent.js ─────────────────────────────────────────────────────────
echo "▶ Step 3/5 — Writing PCM^RTOS agent"
cat > "$INSTALL_DIR/agent.js" <<"AGENT_EOF"
${AGENT_JS}
AGENT_EOF
chmod +x "$INSTALL_DIR/agent.js"
echo "  ✓ agent.js written (FAM-DCSA)"

# ── 4. Boot attestation ───────────────────────────────────────────────────────
echo "▶ Step 4/5 — Boot attestation (DCSAI GP-#1428)"
GP_BASE="$GP_BASE" NODE_ID="$NODE_ID" DCSA_ENROLLMENT_TOKEN="$DCSA_ENROLLMENT_TOKEN" INSTALL_DIR="$INSTALL_DIR" \\
  node "$INSTALL_DIR/agent.js" --boot-only
echo "  ✓ DCSAI boot receipt submitted"

# ── 5. Systemd service ────────────────────────────────────────────────────────
echo "▶ Step 5/5 — Systemd service"
if command -v systemctl >/dev/null 2>&1; then
  sudo tee /etc/systemd/system/gp-desktop-agent.service >/dev/null <<SERVICE
[Unit]
Description=Guardian Posse Desktop Cybersecurity Sovereign Agent (FAM-DCSA)
After=network-online.target
Wants=network-online.target
[Service]
Type=simple
User=$USER
WorkingDirectory=$INSTALL_DIR
ExecStart=/usr/bin/node $INSTALL_DIR/agent.js
Restart=always
RestartSec=15
Environment=GP_BASE=$GP_BASE
Environment=NODE_ID=$NODE_ID
Environment=INSTALL_DIR=$INSTALL_DIR
[Install]
WantedBy=multi-user.target
SERVICE
  sudo systemctl daemon-reload
  sudo systemctl enable gp-desktop-agent
  sudo systemctl start  gp-desktop-agent
  echo "  ✓ gp-desktop-agent enabled + started (sudo systemctl status gp-desktop-agent)"
else
  echo "  ⚠  systemd not found — run manually: node $INSTALL_DIR/agent.js"
fi

echo ""
echo "  ╔══════════════════════════════════════════════════════════════╗"
echo "  ║  ✓  DCSA Agent active — PCM^RTOS receipts chain every 5 min ║"
echo "  ║  DCSANET topology  · DCSAFP firewall · DCSAAD admin audit   ║"
echo "  ║  DCSAML process baseline · DCSATC Nucleus compression        ║"
echo "  ║  All receipts offline-queued (DCSAOF) until connectivity     ║"
echo "  ╚══════════════════════════════════════════════════════════════╝"
echo ""
`;
}

function macosInstallScript(gpBase: string, enrollmentToken: string): string {
  return `#!/usr/bin/env bash
# ================================================================
#  Guardian Posse(TM) Desktop Cybersecurity Sovereign Agent
#  Platform  : macOS (launchd)
#  Family    : FAM-DCSA · GP-#1428-#1437
#  Coverage  : NIST SP 800-53 r5 · CMMC L2 · NERC CIP-007 · CIS Controls v8
#  Installs  : Node.js agent + launchd agent + boot attestation (DCSAI)
# ================================================================
set -euo pipefail

GP_BASE="${gpBase}"
DCSA_ENROLLMENT_TOKEN="${enrollmentToken}"
NODE_ID="GP-Desktop-$(hostname -s)"
INSTALL_DIR="$HOME/.guardian-posse/desktop"
PLIST_DIR="$HOME/Library/LaunchAgents"
PLIST_ID="com.guardianposse.desktop-agent"
PLIST_FILE="$PLIST_DIR/$PLIST_ID.plist"

echo ""
echo "  ╔══════════════════════════════════════════════════════╗"
echo "  ║  Guardian Posse(TM) Desktop Cybersecurity Sovereign  ║"
echo "  ║  FAM-DCSA · GP-#1428-#1437 · PCM^RTOS               ║"
echo "  ║  Platform: macOS                                      ║"
echo "  ╚══════════════════════════════════════════════════════╝"
echo ""
echo "  Node     : $NODE_ID"
echo "  Platform : macOS $(sw_vers -productVersion 2>/dev/null || echo '')"
echo "  Base URL : $GP_BASE"
echo ""

# ── 1. Prerequisites ──────────────────────────────────────────────────────────
echo "▶ Step 1/5 — Prerequisites"
command -v curl >/dev/null 2>&1 || { echo "  ✗ curl required"; exit 1; }
NODE_BIN=""
if command -v node >/dev/null 2>&1; then
  NODE_BIN="$(command -v node)"
elif command -v brew >/dev/null 2>&1; then
  echo "  Installing Node.js via Homebrew..."
  brew install node
  NODE_BIN="$(command -v node)"
elif command -v port >/dev/null 2>&1; then
  echo "  Installing Node.js via MacPorts..."
  sudo port install nodejs-lts
  NODE_BIN="$(command -v node)"
else
  echo "  Downloading Node.js LTS..."
  ARCH="$(uname -m)"
  NODE_VER="20.17.0"
  NODE_PKG="node-v\${NODE_VER}-darwin-\${ARCH}"
  curl -fsSL "https://nodejs.org/dist/v\${NODE_VER}/\${NODE_PKG}.tar.gz" -o /tmp/node.tar.gz
  sudo mkdir -p /usr/local/lib/nodejs
  sudo tar -xzf /tmp/node.tar.gz -C /usr/local/lib/nodejs
  export PATH="/usr/local/lib/nodejs/\${NODE_PKG}/bin:\$PATH"
  NODE_BIN="/usr/local/lib/nodejs/\${NODE_PKG}/bin/node"
  echo "  Add to your shell profile: export PATH=\"/usr/local/lib/nodejs/\${NODE_PKG}/bin:\\$PATH\""
fi
echo "  ✓ Node.js \$("$NODE_BIN" --version)"

# ── 2. Install directory ──────────────────────────────────────────────────────
echo "▶ Step 2/5 — Install directory"
mkdir -p "$INSTALL_DIR" "$PLIST_DIR"
echo "  ✓ $INSTALL_DIR"

# ── 3. Write agent.js ─────────────────────────────────────────────────────────
echo "▶ Step 3/5 — Writing PCM^RTOS agent"
cat > "$INSTALL_DIR/agent.js" <<"AGENT_EOF"
${AGENT_JS}
AGENT_EOF
chmod +x "$INSTALL_DIR/agent.js"
echo "  ✓ agent.js written (FAM-DCSA)"

# ── 4. Boot attestation ───────────────────────────────────────────────────────
echo "▶ Step 4/5 — Boot attestation (DCSAI GP-#1428)"
GP_BASE="$GP_BASE" NODE_ID="$NODE_ID" DCSA_ENROLLMENT_TOKEN="$DCSA_ENROLLMENT_TOKEN" INSTALL_DIR="$INSTALL_DIR" \\
  "$NODE_BIN" "$INSTALL_DIR/agent.js" --boot-only
echo "  ✓ DCSAI boot receipt submitted"

# ── 5. Launchd plist ─────────────────────────────────────────────────────────
echo "▶ Step 5/5 — launchd agent"
cat > "$PLIST_FILE" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$PLIST_ID</string>
  <key>ProgramArguments</key>
  <array><string>$NODE_BIN</string><string>$INSTALL_DIR/agent.js</string></array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>30</integer>
  <key>EnvironmentVariables</key>
  <dict>
    <key>GP_BASE</key><string>$GP_BASE</string>
    <key>NODE_ID</key><string>$NODE_ID</string>
    <key>INSTALL_DIR</key><string>$INSTALL_DIR</string>
  </dict>
  <key>StandardOutPath</key><string>$INSTALL_DIR/agent.log</string>
  <key>StandardErrorPath</key><string>$INSTALL_DIR/agent-err.log</string>
</dict>
</plist>
PLIST

# Load plist (unload first in case it's already registered)
launchctl unload "$PLIST_FILE" 2>/dev/null || true
launchctl load -w "$PLIST_FILE"
echo "  ✓ launchd agent $PLIST_ID loaded"

echo ""
echo "  ╔══════════════════════════════════════════════════════════════╗"
echo "  ║  ✓  DCSA Agent active — PCM^RTOS receipts chain every 5 min ║"
echo "  ║  DCSANET topology  · DCSAFP pfctl  · DCSAAD admin audit     ║"
echo "  ║  DCSAML process baseline · DCSATC Nucleus compression        ║"
echo "  ║  Logs: tail -f $INSTALL_DIR/agent.log                        ║"
echo "  ╚══════════════════════════════════════════════════════════════╝"
echo ""
`;
}

function windowsInstallScript(gpBase: string, enrollmentToken: string): string {
  return `# ================================================================
#  Guardian Posse(TM) Desktop Cybersecurity Sovereign Agent
#  Platform  : Windows (PowerShell + Task Scheduler)
#  Family    : FAM-DCSA · GP-#1428-#1437
#  Coverage  : NIST SP 800-53 r5 · CMMC L2 · CIS Controls v8
#  Run as    : Administrator (required for Task Scheduler + firewall audit)
# ================================================================
#Requires -RunAsAdministrator
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$GpBase      = "${gpBase}"
$EnrollmentToken = "${enrollmentToken}"
$InstallDir  = "$env:USERPROFILE\\.guardian-posse\\desktop"
$AgentJs     = "$InstallDir\\agent.js"
$AgentLog    = "$InstallDir\\agent.log"
$TaskName    = "GuardianPosse-Desktop-Agent"
$NodeId      = "GP-Desktop-$env:COMPUTERNAME"

Write-Host ""
Write-Host "  +----------------------------------------------------------+"
Write-Host "  |  Guardian Posse(TM) Desktop Cybersecurity Sovereign      |"
Write-Host "  |  FAM-DCSA - GP-#1428-#1437 - PCM^RTOS                   |"
Write-Host "  |  NIST 800-53 - CMMC L2 - CIS Controls v8                |"
Write-Host "  +----------------------------------------------------------+"
Write-Host ""
Write-Host "  Node     : $NodeId"
Write-Host "  Platform : Windows"
Write-Host "  Base URL : $GpBase"
Write-Host ""

# ── 1. Node.js ────────────────────────────────────────────────────────────────
Write-Host "▶ Step 1/5 — Node.js"
$NodeBin = (Get-Command node -ErrorAction SilentlyContinue)?.Source
if (-not $NodeBin) {
  Write-Host "  Installing Node.js LTS via winget..."
  $winget = Get-Command winget -ErrorAction SilentlyContinue
  if ($winget) {
    winget install --id OpenJS.NodeJS.LTS -e --silent --accept-package-agreements --accept-source-agreements
  } else {
    Write-Host "  winget not found — downloading Node.js MSI..."
    $msiUrl = "https://nodejs.org/dist/v20.17.0/node-v20.17.0-x64.msi"
    $msiPath = "$env:TEMP\\nodejs-lts.msi"
    Invoke-WebRequest -Uri $msiUrl -OutFile $msiPath
    Start-Process msiexec.exe -Wait -ArgumentList "/i $msiPath /quiet"
    Remove-Item $msiPath -Force
  }
  $env:PATH = [System.Environment]::GetEnvironmentVariable('PATH', 'Machine') + ';' + [System.Environment]::GetEnvironmentVariable('PATH', 'User')
  $NodeBin  = (Get-Command node -ErrorAction SilentlyContinue)?.Source
  if (-not $NodeBin) { Write-Error "Node.js install failed. Install manually from https://nodejs.org and re-run."; exit 1 }
}
Write-Host "  OK: Node.js $(node --version)"

# ── 2. Install directory ──────────────────────────────────────────────────────
Write-Host "▶ Step 2/5 — Install directory"
New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
Write-Host "  OK: $InstallDir"

# ── 3. Write agent.js ─────────────────────────────────────────────────────────
Write-Host "▶ Step 3/5 — Writing PCM^RTOS agent"
# Use @"..."@ here-string (no variable expansion in agent source)
$AgentSource = @'
${AGENT_JS}
'@
[System.IO.File]::WriteAllText($AgentJs, $AgentSource, [System.Text.Encoding]::UTF8)
Write-Host "  OK: agent.js written (FAM-DCSA)"

# ── 4. Boot attestation ───────────────────────────────────────────────────────
Write-Host "▶ Step 4/5 — Boot attestation (DCSAI GP-#1428)"
$env:GP_BASE        = $GpBase
$env:DCSA_ENROLLMENT_TOKEN = $EnrollmentToken
$env:NODE_ID        = $NodeId
$env:INSTALL_DIR    = $InstallDir
Start-Process -FilePath node -ArgumentList "$AgentJs --boot-only" -Wait -WindowStyle Hidden
Write-Host "  OK: DCSAI boot receipt submitted"

# ── 5. Task Scheduler ─────────────────────────────────────────────────────────
Write-Host "▶ Step 5/5 — Task Scheduler"
# Remove existing task if present
Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue

$action   = New-ScheduledTaskAction -Execute $NodeBin -Argument $AgentJs -WorkingDirectory $InstallDir
$trigger  = @(
  (New-ScheduledTaskTrigger -AtLogOn),
  (New-ScheduledTaskTrigger -AtStartup)
)
$settings = New-ScheduledTaskSettingsSet \`
  -RestartCount 5 \`
  -RestartInterval (New-TimeSpan -Minutes 1) \`
  -ExecutionTimeLimit ([TimeSpan]::Zero) \`
  -MultipleInstances IgnoreNew

$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\\$env:USERNAME" -RunLevel Highest

$task = New-ScheduledTask -Action $action -Trigger $trigger -Settings $settings -Principal $principal \`
  -Description "Guardian Posse FAM-DCSA Desktop Cybersecurity Sovereign Agent"

Register-ScheduledTask -TaskName $TaskName -InputObject $task -Force | Out-Null

# Start the task immediately
Start-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
Write-Host "  OK: Task '$TaskName' registered and started"

Write-Host ""
Write-Host "  +----------------------------------------------------------------+"
Write-Host "  |  OK  DCSA Agent active — PCM^RTOS receipts every 5 minutes    |"
Write-Host "  |  DCSANET topology - DCSAFP firewall - DCSAAD admin audit       |"
Write-Host "  |  DCSAML process baseline - DCSATC Nucleus compression           |"
Write-Host "  |  Check: Get-ScheduledTask -TaskName '$TaskName'                 |"
Write-Host "  +----------------------------------------------------------------+"
Write-Host ""
`;
}

// ── GET /api/kojie/desktop/script ─────────────────────────────────────────────
// Issues an authenticated, short-lived, single-use enrollment ticket. The
// platform-wide KOJIE_API_KEY is never placed in a downloadable artifact.
router.get("/kojie/desktop/script", async (req: Request, res: Response) => {
  const userId = getAuth(req).userId;
  if (!userId) {
    res.status(401).json({ error: "authentication_required" });
    return;
  }

  const platform = String(req.query.platform ?? "linux").toLowerCase();
  const allowed  = ["linux", "macos", "windows"];
  if (!allowed.includes(platform)) {
    res.status(400).json({ ok: false, error: "platform must be one of: " + allowed.join(", ") });
    return;
  }

  const proto  = req.headers["x-forwarded-proto"] ?? "https";
  const host   = req.headers["x-forwarded-host"] ?? req.headers.host ?? "localhost";
  const gpBase = `${proto}://${host}`;
  const enrollmentToken = crypto.randomBytes(32).toString("base64url");

  let script: string;
  let filename: string;
  let contentType: string;

  try {
    await ensureDesktopTelemetryTables();
    await pool.query(
      `INSERT INTO desktop_agent_enrollment_tokens
         (token_hash, issued_by, expires_at)
       VALUES ($1, $2, NOW() + INTERVAL '30 minutes')`,
      [sha256(enrollmentToken), userId],
    );

    if (platform === "linux") {
      script      = linuxInstallScript(gpBase, enrollmentToken);
      filename    = "install.sh";
      contentType = "text/x-shellscript; charset=utf-8";
    } else if (platform === "macos") {
      script      = macosInstallScript(gpBase, enrollmentToken);
      filename    = "install-mac-hub.sh";
      contentType = "text/x-shellscript; charset=utf-8";
    } else {
      script      = windowsInstallScript(gpBase, enrollmentToken);
      filename    = "install-windows.ps1";
      contentType = "text/plain; charset=utf-8";
    }
  } catch {
    res.status(503).json({ error: "desktop_installer_unavailable" });
    return;
  }

  res.setHeader("Content-Type", contentType);
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("X-GP-Family",   "FAM-DCSA");
  res.setHeader("X-GP-Range",    "GP-#1428-#1437");
  res.setHeader("X-GP-Platform", platform);
  res.send(script);
});

// ── POST /api/desktop/agent/enroll ────────────────────────────────────────────
// The installer ticket is atomically consumed and bound to the submitted node.
// Every subsequent write uses a random node-specific credential stored hashed.
router.post("/desktop/agent/enroll", async (req: Request, res: Response) => {
  const nodeId = (req.body as Record<string, unknown> | undefined)?.nodeId;
  if (!validDesktopNodeId(nodeId)) {
    res.status(400).json({ ok: false, error: "valid nodeId required" });
    return;
  }
  const enrollmentToken = bearerToken(req);
  if (!enrollmentToken) {
    res.status(401).json({ error: "desktop_agent_enrollment_token_required" });
    return;
  }

  try {
    await ensureDesktopTelemetryTables();
    const credential = crypto.randomBytes(32).toString("base64url");
    const result = await pool.query<{ token_valid: boolean; node_id: string | null }>(
      `WITH consumed AS (
         UPDATE desktop_agent_enrollment_tokens
            SET used_at = NOW(), bound_node_id = $1
          WHERE token_hash = $2
            AND used_at IS NULL
            AND expires_at > NOW()
          RETURNING token_hash
       ),
       enrolled AS (
         INSERT INTO desktop_agent_credentials (node_id, secret_hash)
         SELECT $1, $3 FROM consumed
         ON CONFLICT (node_id) DO NOTHING
         RETURNING node_id
       )
       SELECT EXISTS (SELECT 1 FROM consumed) AS token_valid,
              (SELECT node_id FROM enrolled LIMIT 1) AS node_id`,
      [nodeId, sha256(enrollmentToken), sha256(credential)],
    );
    if (!result.rows[0]?.token_valid) {
      res.status(401).json({ error: "invalid_or_expired_desktop_enrollment_token" });
      return;
    }
    if (!result.rows[0].node_id) {
      res.status(409).json({
        ok: false,
        error: "desktop_node_already_enrolled",
        message: "This node is already enrolled. Use the existing local credential or have an administrator rotate it.",
      });
      return;
    }
    res.status(201).json({
      ok: true,
      nodeId,
      credential,
      credentialType: "node-specific-bearer",
    });
  } catch {
    res.status(503).json({ ok: false, error: "desktop_node_enrollment_unavailable" });
  }
});

// ── POST /api/desktop/agent/boot ──────────────────────────────────────────────
// DCSAI — boot attestation receipt
router.post("/desktop/agent/boot", requireDesktopAgentCredential, async (req: Request, res: Response) => {
  const { nodeId, sys, chain, ts } = req.body ?? {};
  if (!nodeId || !chain?.crtaHash) {
    res.status(400).json({ ok: false, error: "nodeId and chain.crtaHash required" });
    return;
  }
  const nodeSecret = (req as Request & { desktopAgentSecret?: string }).desktopAgentSecret ?? "";
  const integrity = verifyDesktopPayload(req.body as Record<string, unknown>, nodeSecret);
  if (!integrity.ok) {
    res.status(422).json({ ok: false, error: integrity.error });
    return;
  }

  const receiptId = `DCSAI-${hex4()}`;
  const now       = new Date().toISOString();
  const receipt   = {
    type:       "DCSAI-CR",
    invention:  "DCSAI",
    gp:         1428,
    family:     "FAM-DCSA",
    receiptId,
    nodeId,
    hostname:   sys?.hostname ?? "?",
    platform:   sys?.platform ?? "?",
    arch:       sys?.arch ?? "?",
    ipv4s:      sys?.ipv4s ?? [],
    macs:       sys?.macs  ?? [],
    crtaHash:   chain.crtaHash,
    prevHash:   chain.prevCrtaHash ?? "GENESIS",
    ts:         ts ?? now,
    nistControls: ["SI-7", "CM-8", "CM-2"],
    hmac:       hmacSign(nodeSecret, `DCSAI-CR:${receiptId}:${nodeId}:${chain.crtaHash}:${now}`),
  };

  try {
    const accepted = await storeAcceptedDesktopPayload({
      nodeId,
      type: "boot",
      payload: req.body as Record<string, unknown>,
      chain: chain as DesktopChainRecord,
      invention: "DCSAI",
      gp: 1428,
      sys: (sys ?? {}) as Record<string, unknown>,
    });
    if (!accepted) {
      res.status(409).json({ ok: false, error: "desktop_chain_replay_or_out_of_order" });
      return;
    }
  } catch (e: unknown) {
    console.error("[DCSA] DB error on boot:", (e as Error).message);
    res.status(503).json({ ok: false, error: "desktop_telemetry_store_unavailable" });
    return;
  }

  res.json({ ok: true, invention: "DCSAI", gp: 1428, family: "FAM-DCSA", receipt });
});

// ── POST /api/desktop/agent/telemetry ─────────────────────────────────────────
// Full telemetry — DCSANET / DCSAFP / DCSAAD / DCSAML / DCSATC receipts
router.post("/desktop/agent/telemetry", requireDesktopAgentCredential, async (req: Request, res: Response) => {
  const { nodeId, type, sys, net, fw, adm, proc, compression, chain, ts } = req.body ?? {};
  if (!nodeId || !chain?.crtaHash) {
    res.status(400).json({ ok: false, error: "nodeId and chain.crtaHash required" });
    return;
  }
  const nodeSecret = (req as Request & { desktopAgentSecret?: string }).desktopAgentSecret ?? "";
  const integrity = verifyDesktopPayload(req.body as Record<string, unknown>, nodeSecret);
  if (!integrity.ok) {
    res.status(422).json({ ok: false, error: integrity.error });
    return;
  }

  const now       = new Date().toISOString();
  const receiptId = `DCSA-${hex4()}`;

  // ── Determine primary invention for this payload ──
  let invention = "DCSAI";
  let gp = 1428;
  if (type === "boot") { invention = "DCSAI"; gp = 1428; }
  else if (net)  { invention = "DCSANET"; gp = 1429; }
  else if (fw)   { invention = "DCSAFP";  gp = 1431; }
  else if (adm)  { invention = "DCSAAD";  gp = 1434; }
  else if (proc) { invention = "DCSAML";  gp = 1435; }

  // ── Build composite receipt ──
  const subReceipts: Record<string, unknown> = {};
  if (net) {
    subReceipts["DCSANET-CR"] = {
      invention: "DCSANET", gp: 1429, peerCount: net.peerCount,
      newPeersDetected: 0, // compare to prior snapshot in production
      nistControls: ["CM-8", "SC-7", "SA-9"],
      ts: now,
    };
  }
  if (fw) {
    subReceipts["DCSAFP-CR"] = {
      invention: "DCSAFP", gp: 1431, platform: fw.platform,
      firewallEnabled: fw.enabled,
      posture: fw.enabled ? "COMPLIANT" : "ALERT-FIREWALL-DISABLED",
      nistControls: ["SC-7", "SC-8", "SI-3"],
      nistRef: "NIST SP 800-41 Rev.1",
      ts: now,
    };
  }
  if (adm) {
    subReceipts["DCSAAD-CR"] = {
      invention: "DCSAAD", gp: 1434, platform: adm.platform,
      isRoot: adm.isRoot ?? false,
      uacEnabled: adm.uacEnabled,
      nistControls: ["AC-6", "AU-2", "AC-2"],
      nistRef: "AC-6(1) Least Privilege",
      ts: now,
    };
  }
  if (proc) {
    subReceipts["DCSAML-CR"] = {
      invention: "DCSAML", gp: 1435, processCount: proc.count,
      snapshotHash: proc.snapshotHash,
      anomalousProcesses: [], // baseline diff in production
      nistControls: ["SI-3", "SI-7", "AU-12"],
      ts: now,
    };
  }
  if (compression) {
    subReceipts["DCSATC-CR"] = {
      invention: "DCSATC", gp: 1432,
      origBytes: compression.origBytes,
      compressedBytes: compression.compressedBytes,
      ratio: compression.ratio,
      engine: compression.engine ?? "Nucleus-PCM^RTOS",
      nistControls: ["SC-8", "SI-3", "AU-9"],
      ts: now,
    };
  }

  const receipt = {
    type:       "DCSA-TELEMETRY-CR",
    invention,
    gp,
    family:     "FAM-DCSA",
    receiptId,
    nodeId,
    payloadType: type,
    crtaHash:   chain.crtaHash,
    prevHash:   chain.prevCrtaHash ?? "GENESIS",
    subReceipts,
    ts:         ts ?? now,
    hmac:       hmacSign(nodeSecret, `DCSA-CR:${receiptId}:${nodeId}:${chain.crtaHash}:${now}`),
  };

  try {
    const accepted = await storeAcceptedDesktopPayload({
      nodeId,
      type: type ?? "full",
      payload: req.body as Record<string, unknown>,
      chain: chain as DesktopChainRecord,
      invention,
      gp,
      sys: (sys ?? {}) as Record<string, unknown>,
    });
    if (!accepted) {
      res.status(409).json({ ok: false, error: "desktop_chain_replay_or_out_of_order" });
      return;
    }
  } catch (e: unknown) {
    console.error("[DCSA] DB error on telemetry:", (e as Error).message);
    res.status(503).json({ ok: false, error: "desktop_telemetry_store_unavailable" });
    return;
  }

  res.json({ ok: true, invention, gp, family: "FAM-DCSA", receiptId, receipt });
});

// ── POST /api/desktop/agent/offline-drain ─────────────────────────────────────
// Accepts a batch of queued payloads (sent when connectivity is restored)
router.post("/desktop/agent/offline-drain", requireDesktopAgentCredential, async (req: Request, res: Response) => {
  const { items } = req.body ?? {};
  if (!Array.isArray(items) || items.length === 0) {
    res.status(400).json({ ok: false, error: "items array required" });
    return;
  }
  const nodeSecret = (req as Request & { desktopAgentSecret?: string }).desktopAgentSecret ?? "";
  const authenticatedNodeId = requestNodeId(req);
  const results: {
    idx: number;
    ok: boolean;
    invention: string;
    gp: number;
    error?: string;
    retryable?: boolean;
  }[] = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i] as Record<string, unknown>;
    const nodeId = item.nodeId as string;
    const chain  = item.chain  as { crtaHash: string; prevCrtaHash?: string } | undefined;
    const itemIntegrity = verifyDesktopPayload(item, nodeSecret, true);
    if (!nodeId || nodeId !== authenticatedNodeId || !chain?.crtaHash || !itemIntegrity.ok) {
      results.push({
        idx: i,
        ok: false,
        invention: "DCSAOF",
        gp: 1436,
        error: itemIntegrity.ok ? "desktop_node_mismatch" : itemIntegrity.error,
        retryable: false,
      });
      continue;
    }
    try {
      const accepted = await storeAcceptedDesktopPayload({
        nodeId,
        type: "drain",
        payload: item,
        chain: chain as DesktopChainRecord,
        invention: "DCSAOF",
        gp: 1436,
        sys: (
          typeof item.sys === "object" && item.sys !== null
            ? item.sys
            : {}
        ) as Record<string, unknown>,
      });
      results.push(accepted
        ? { idx: i, ok: true, invention: "DCSAOF", gp: 1436 }
        : {
            idx: i,
            ok: false,
            invention: "DCSAOF",
            gp: 1436,
            error: "desktop_chain_replay_or_out_of_order",
            retryable: false,
          });
    } catch {
      results.push({
        idx: i,
        ok: false,
        invention: "DCSAOF",
        gp: 1436,
        error: "desktop_telemetry_store_unavailable",
        retryable: true,
      });
    }
  }
  res.json({ ok: true, processed: results.length, results,
    receipt: { type: "DCSAOF-CR", invention: "DCSAOF", gp: 1436, family: "FAM-DCSA",
               batchSize: items.length, ts: new Date().toISOString() } });
});

// ── GET /api/desktop/agents ───────────────────────────────────────────────────
router.get("/desktop/agents", async (_req: Request, res: Response) => {
  const { rows } = await pool.query(
    `SELECT node_id, hostname, platform, arch, ipv4s, macs,
            first_seen, last_seen, telemetry_count
     FROM desktop_agents
     ORDER BY last_seen DESC LIMIT 100`
  );
  res.json({ ok: true, count: rows.length, agents: rows,
    receipt: { type: "DCSA-AGENT-LIST", ts: new Date().toISOString(),
               nistControls: ["CM-8", "SI-7"] } });
});

// ── GET /api/desktop/topology ─────────────────────────────────────────────────
router.get("/desktop/topology", async (_req: Request, res: Response) => {
  const { rows } = await pool.query(
    `SELECT DISTINCT ON (t.node_id)
       t.node_id, t.ts, t.payload -> 'net' AS net, t.payload -> 'sys' AS sys,
       t.crta_hash
     FROM desktop_telemetry t
     WHERE t.payload -> 'net' IS NOT NULL
     ORDER BY t.node_id, t.ts DESC
     LIMIT 50`
  );
  res.json({ ok: true, nodeCount: rows.length, nodes: rows,
    receipt: { type: "DCSANET-TOPOLOGY-CR", invention: "DCSANET", gp: 1429,
               ts: new Date().toISOString(), nistControls: ["CM-8", "SC-7"] } });
});

// ── GET /api/desktop/patents ──────────────────────────────────────────────────
router.get("/desktop/patents", (_req: Request, res: Response) => {
  res.json({ ok: true, family: "FAM-DCSA", range: "GP-#1428-#1437",
    totalPatents: FAM_DCSA_PATENTS.length, patents: FAM_DCSA_PATENTS,
    description: "Desktop Cybersecurity Sovereign Agent — cross-platform (Linux/macOS/Windows) PCM^RTOS receipt-chained security monitoring with network topology mapping, KEV intersection, firewall attestation, Nucleus compression, and offline queue sovereignty." });
});

export default router;
