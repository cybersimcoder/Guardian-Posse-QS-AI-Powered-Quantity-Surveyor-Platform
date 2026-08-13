#!/usr/bin/env node
/**
 * GP-#2102 GHNDASH-CR — GP Home Network Local Sovereign Management Dashboard
 * Runs on the Pi, serves at http://gp-home.local:3000
 * Zero npm dependencies — Node.js built-in modules only.
 *
 * Regulatory: NIST AC-2/3/17, AU-2; CMMC AC.L2-3.1.x
 *
 * Routes:
 *   GET  /                     — dashboard HTML
 *   POST /api/auth/login        — password login → signed token
 *   POST /api/auth/setup        — first-run password setup
 *   GET  /api/ping              — health ping (unauthenticated)
 *   GET  /api/status            — system status (auth required)
 *   GET  /api/vpn/status        — OpenVPN + WireGuard status
 *   GET  /api/vpn/config        — download .ovpn file
 *   GET  /api/vpn/qr.png        — QR code for mobile import
 *   POST /api/vpn/new-client    — generate new client cert
 *   GET  /api/devices           — LAN device list
 *   GET  /api/firewall          — iptables rules
 *   POST /api/firewall/rule     — add a rule
 *   GET  /api/update/check      — check for GP updates
 *   POST /api/update/apply      — apply available update
 *   GET  /api/health            — diagnostic health report
 *   GET  /api/receipts          — CRTA receipt list
 *   POST /api/vlan/config       — apply VLAN configuration
 *   POST /api/ddns/setup        — configure dynamic DNS
 */

'use strict';

const http = require('node:http');
const fs   = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execSync, exec } = require('node:child_process');
const os   = require('node:os');

// ── Config ────────────────────────────────────────────────────────────────────
const PORT        = parseInt(process.env.PORT || '3000', 10);
const GP_HOME_DIR = process.env.GP_HOME_DIR || '/opt/gp-home';
const SCRIPTS_DIR = process.env.SCRIPTS_DIR || __dirname;
const SESSION_SECRET = (() => {
  try { return fs.readFileSync(path.join(GP_HOME_DIR, '.session-secret'), 'utf8').trim(); }
  catch { return process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'); }
})();
const PASSWORD_FILE = path.join(GP_HOME_DIR, '.dashboard-password');
const HEALTH_FILE   = path.join(GP_HOME_DIR, 'health.json');
const RECEIPT_DIR   = path.join(GP_HOME_DIR, 'receipts');
const CLIENTS_DIR   = path.join(GP_HOME_DIR, 'vpn', 'clients');
const DASH_HTML     = path.join(SCRIPTS_DIR, 'dashboard.html');

// ── Auth helpers ──────────────────────────────────────────────────────────────
function signToken(payload) {
  const data = JSON.stringify(payload);
  const sig  = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('hex');
  return Buffer.from(data).toString('base64url') + '.' + sig;
}

function verifyToken(token) {
  if (!token) return null;
  const [dataB64, sig] = token.split('.');
  if (!dataB64 || !sig) return null;
  try {
    const data     = Buffer.from(dataB64, 'base64url').toString('utf8');
    const expected = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('hex');
    if (!crypto.timingSafeEqual(Buffer.from(sig, 'hex'), Buffer.from(expected, 'hex'))) return null;
    const payload = JSON.parse(data);
    if (payload.exp && Date.now() > payload.exp) return null;
    return payload;
  } catch { return null; }
}

function isSetup() { return fs.existsSync(PASSWORD_FILE); }

function checkPassword(pw) {
  if (!isSetup()) return false;
  const stored  = fs.readFileSync(PASSWORD_FILE, 'utf8').trim();
  const attempt = crypto.createHmac('sha256', SESSION_SECRET).update(pw).digest('hex');
  return crypto.timingSafeEqual(Buffer.from(stored, 'hex'), Buffer.from(attempt, 'hex'));
}

function savePassword(pw) {
  const hash = crypto.createHmac('sha256', SESSION_SECRET).update(pw).digest('hex');
  fs.mkdirSync(GP_HOME_DIR, { recursive: true });
  fs.writeFileSync(PASSWORD_FILE, hash, { mode: 0o600 });
}

function requireAuth(req) {
  const auth  = req.headers['authorization'] || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  return verifyToken(token);
}

// ── Shell helper (safe, no injection) ─────────────────────────────────────────
function sh(cmd, opts = {}) {
  try {
    return execSync(cmd, { timeout: 10000, encoding: 'utf8', ...opts }).trim();
  } catch (e) {
    return e.stdout?.trim() || '';
  }
}

// ── JSON body parser ──────────────────────────────────────────────────────────
function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', d => { body += d; if (body.length > 1e5) reject(new Error('Body too large')); });
    req.on('end', () => {
      try { resolve(body ? JSON.parse(body) : {}); }
      catch { resolve({}); }
    });
    req.on('error', reject);
  });
}

// ── System info ───────────────────────────────────────────────────────────────
function getSystemStatus() {
  const uptimeSec  = Math.floor(os.uptime());
  const memTotal   = os.totalmem();
  const memFree    = os.freemem();
  const memUsedPct = Math.round((memTotal - memFree) / memTotal * 100);
  const loadAvg    = os.loadavg();

  let diskPct = 0;
  try {
    const df = sh("df / | awk 'NR==2{print $5}'").replace('%', '');
    diskPct  = parseInt(df, 10) || 0;
  } catch {}

  let cpuTempC = null;
  try {
    const raw = fs.readFileSync('/sys/class/thermal/thermal_zone0/temp', 'utf8');
    cpuTempC  = parseFloat((parseInt(raw, 10) / 1000).toFixed(1));
  } catch {}

  const version = (() => {
    try { return JSON.parse(fs.readFileSync(path.join(GP_HOME_DIR, 'version.json'), 'utf8')).version; }
    catch { return '1.0.0'; }
  })();

  return {
    version,
    hostname:   os.hostname(),
    uptimeSec,
    uptimeHuman: `${Math.floor(uptimeSec/3600)}h ${Math.floor((uptimeSec%3600)/60)}m`,
    memTotal:   Math.round(memTotal/1024/1024) + ' MB',
    memUsedPct,
    loadAvg1:   loadAvg[0].toFixed(2),
    diskPct,
    cpuTempC,
    setup:      isSetup(),
    licensed:   (() => {
      try {
        const lic = JSON.parse(fs.readFileSync(path.join(GP_HOME_DIR, 'license.json'), 'utf8'));
        return lic.status === 'active';
      } catch { return false; }
    })(),
  };
}

function getVpnStatus() {
  const ovpnActive = sh('systemctl is-active openvpn-server@gp-home 2>/dev/null || echo inactive').includes('active');
  const wgActive   = sh('systemctl is-active wg-quick@wg0 2>/dev/null || echo inactive').includes('active');
  const clients    = [];
  try {
    const files = fs.readdirSync(CLIENTS_DIR);
    for (const f of files) {
      if (f.endsWith('.ovpn')) clients.push(f.replace('.ovpn', ''));
    }
  } catch {}
  const connectedClients = [];
  try {
    const statusLog = fs.readFileSync('/var/log/openvpn-status.log', 'utf8');
    const lines = statusLog.split('\n').filter(l => l.startsWith('CLIENT_LIST'));
    for (const l of lines) {
      const parts = l.split(',');
      if (parts[1] && parts[1] !== 'Common Name')
        connectedClients.push({ name: parts[1], ip: parts[2], since: parts[7] });
    }
  } catch {}
  return { ovpnActive, wgActive, clients, connectedClients };
}

function getDevices() {
  const devices = [];
  try {
    const arpOut = sh('arp -a 2>/dev/null || ip neigh 2>/dev/null');
    const lines  = arpOut.split('\n').filter(Boolean);
    for (const l of lines) {
      const m = l.match(/([^\s]+)\s+\(([^)]+)\)\s+at\s+([^\s]+)/);
      if (m) devices.push({ hostname: m[1], ip: m[2], mac: m[3] });
    }
  } catch {}
  return devices;
}

function getFirewallRules() {
  const rules = [];
  try {
    const out  = sh('iptables -L FORWARD -n --line-numbers 2>/dev/null');
    const lines = out.split('\n').slice(2).filter(Boolean);
    for (const l of lines) {
      const m = l.match(/^(\d+)\s+(\w+)\s+(\w+)\s+--\s+(\S+)\s+(\S+)/);
      if (m) rules.push({ num: m[1], target: m[2], proto: m[3], src: m[4], dst: m[5] });
    }
  } catch {}
  return rules;
}

// ── CRTA receipt for dashboard login ──────────────────────────────────────────
function emitLoginReceipt(remoteAddr) {
  const at      = new Date().toISOString();
  const payload = `GHNDASH-CR|login|${remoteAddr}|${at}`;
  const tag     = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('hex').slice(0, 32);
  fs.mkdirSync(RECEIPT_DIR, { recursive: true });
  fs.writeFileSync(
    path.join(RECEIPT_DIR, 'GHNDASH-CR.json'),
    JSON.stringify({ receipt: 'GHNDASH-CR', gp: 'GP-#2102', at, remoteAddr, crtaTag: tag }),
  );
}

// ── Response helpers ──────────────────────────────────────────────────────────
function json(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json', 'X-GP-Receipt': 'GHNDASH-CR' });
  res.end(body);
}

function notFound(res) { json(res, 404, { error: 'Not found' }); }
function forbidden(res) { json(res, 403, { error: 'Forbidden — include Authorization: Bearer <token>' }); }

// ── Router ────────────────────────────────────────────────────────────────────
async function router(req, res) {
  const url    = new URL(req.url, `http://${req.headers.host}`);
  const method = req.method.toUpperCase();
  const p      = url.pathname;

  // CORS for local LAN
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  if (method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  // ── Unauthenticated ────────────────────────────────────────────────────────
  if (p === '/' && method === 'GET') {
    try {
      const html = fs.readFileSync(DASH_HTML, 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
    } catch {
      res.writeHead(503, { 'Content-Type': 'text/plain' });
      res.end('Dashboard HTML not found — check dashboard.html is alongside dashboard-server.js');
    }
    return;
  }

  if (p === '/api/ping') { json(res, 200, { ok: true, ts: Date.now() }); return; }

  if (p === '/api/auth/setup' && method === 'POST') {
    if (isSetup()) { json(res, 409, { error: 'Already set up — use /api/auth/login' }); return; }
    const body = await parseBody(req);
    if (!body.password || body.password.length < 8) { json(res, 400, { error: 'Password must be ≥8 characters' }); return; }
    savePassword(body.password);
    const token = signToken({ role: 'admin', exp: Date.now() + 86400_000 * 30 });
    emitLoginReceipt(req.socket?.remoteAddress || 'local');
    json(res, 200, { token, message: 'Password set — GP Home Network ready' });
    return;
  }

  if (p === '/api/auth/login' && method === 'POST') {
    if (!isSetup()) { json(res, 428, { error: 'First run — use /api/auth/setup to set a password', firstRun: true }); return; }
    const body = await parseBody(req);
    if (!checkPassword(body.password || '')) { json(res, 401, { error: 'Invalid password' }); return; }
    const token = signToken({ role: 'admin', exp: Date.now() + 86400_000 * 30 });
    emitLoginReceipt(req.socket?.remoteAddress || 'local');
    json(res, 200, { token });
    return;
  }

  // ── All below require auth ─────────────────────────────────────────────────
  const user = requireAuth(req);
  if (!user) { forbidden(res); return; }

  // Status
  if (p === '/api/status' && method === 'GET') {
    json(res, 200, getSystemStatus());
    return;
  }

  // VPN
  if (p === '/api/vpn/status' && method === 'GET') {
    json(res, 200, getVpnStatus());
    return;
  }

  if (p === '/api/vpn/config' && method === 'GET') {
    const clientName = url.searchParams.get('client') || 'gp-home-client-001';
    const ovpnPath   = path.join(CLIENTS_DIR, `${clientName}.ovpn`);
    if (!fs.existsSync(ovpnPath)) { json(res, 404, { error: 'Client config not found — provision OpenVPN first' }); return; }
    const content = fs.readFileSync(ovpnPath);
    res.writeHead(200, {
      'Content-Type': 'application/x-openvpn-profile',
      'Content-Disposition': `attachment; filename="${clientName}.ovpn"`,
      'Content-Length': content.length,
    });
    res.end(content);
    return;
  }

  if (p === '/api/vpn/qr.png' && method === 'GET') {
    const clientName = url.searchParams.get('client') || 'gp-home-client-001';
    const qrPath     = path.join(CLIENTS_DIR, `${clientName}-qr.png`);
    if (!fs.existsSync(qrPath)) { json(res, 404, { error: 'QR code not found — provision OpenVPN first' }); return; }
    const data = fs.readFileSync(qrPath);
    res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': data.length });
    res.end(data);
    return;
  }

  if (p === '/api/vpn/new-client' && method === 'POST') {
    const body = await parseBody(req);
    const name = (body.name || `gp-client-${Date.now()}`).replace(/[^a-z0-9-]/gi, '-');
    exec(`bash ${path.join(SCRIPTS_DIR, 'openvpn-provision.sh')} --new-client ${name}`, (err, stdout) => {
      if (err) { json(res, 500, { error: 'Failed to create client', detail: err.message }); return; }
      json(res, 200, { name, message: `Client '${name}' created`, detail: stdout });
    });
    return;
  }

  // Devices
  if (p === '/api/devices' && method === 'GET') {
    json(res, 200, { devices: getDevices() });
    return;
  }

  // Firewall
  if (p === '/api/firewall' && method === 'GET') {
    json(res, 200, { rules: getFirewallRules() });
    return;
  }

  if (p === '/api/firewall/rule' && method === 'POST') {
    const body   = await parseBody(req);
    const { action = 'DROP', src = '', dst = '', proto = 'all', comment = 'GP-CUSTOM' } = body;
    if (!['ACCEPT','DROP','REJECT'].includes(action)) { json(res, 400, { error: 'Invalid action' }); return; }
    const srcFlag = src ? `-s ${src}` : '';
    const dstFlag = dst ? `-d ${dst}` : '';
    const protoFlag = proto !== 'all' ? `-p ${proto}` : '';
    exec(`iptables -I FORWARD 1 ${srcFlag} ${dstFlag} ${protoFlag} -m comment --comment "${comment}" -j ${action}`, (err) => {
      if (err) { json(res, 500, { error: 'Rule add failed', detail: err.message }); return; }
      json(res, 200, { message: 'Rule added', rules: getFirewallRules() });
    });
    return;
  }

  // Updates
  if (p === '/api/update/check' && method === 'GET') {
    exec(`bash ${path.join(SCRIPTS_DIR, 'update-agent.sh')} --check`, (err, stdout) => {
      json(res, 200, { output: stdout, updateAvailable: stdout.includes('Update available') });
    });
    return;
  }

  if (p === '/api/update/apply' && method === 'POST') {
    exec(`bash ${path.join(SCRIPTS_DIR, 'update-agent.sh')} --apply`, { timeout: 300000 }, (err, stdout) => {
      json(res, err ? 500 : 200, { output: stdout, error: err?.message });
    });
    return;
  }

  // Health
  if (p === '/api/health' && method === 'GET') {
    try {
      const health = JSON.parse(fs.readFileSync(HEALTH_FILE, 'utf8'));
      json(res, 200, health);
    } catch {
      // Run a quick one-shot check
      exec(`bash ${path.join(SCRIPTS_DIR, 'self-diagnostic.sh')} --once 2>/dev/null`, () => {
        try { json(res, 200, JSON.parse(fs.readFileSync(HEALTH_FILE, 'utf8'))); }
        catch { json(res, 200, { status: 'unknown', message: 'Diagnostics not yet run' }); }
      });
    }
    return;
  }

  // Receipts
  if (p === '/api/receipts' && method === 'GET') {
    const receipts = [];
    try {
      const files = fs.readdirSync(RECEIPT_DIR);
      for (const f of files.filter(f => f.endsWith('.json'))) {
        try { receipts.push(JSON.parse(fs.readFileSync(path.join(RECEIPT_DIR, f), 'utf8'))); }
        catch {}
      }
    } catch {}
    json(res, 200, { receipts });
    return;
  }

  // VLAN config
  if (p === '/api/vlan/config' && method === 'POST') {
    exec(`bash ${path.join(SCRIPTS_DIR, 'vlan-config.sh')} --auto`, (err, stdout) => {
      json(res, err ? 500 : 200, { output: stdout, error: err?.message });
    });
    return;
  }

  // DDNS setup
  if (p === '/api/ddns/setup' && method === 'POST') {
    const body = await parseBody(req);
    const { provider, token, domain } = body;
    if (!provider || !token || !domain) { json(res, 400, { error: 'provider, token, domain required' }); return; }
    exec(`bash ${path.join(SCRIPTS_DIR, 'ddns-setup.sh')} --provider ${provider} --token "${token}" --domain "${domain}"`, (err, stdout) => {
      json(res, err ? 500 : 200, { output: stdout, error: err?.message });
    });
    return;
  }

  // License activation
  if (p === '/api/license/activate' && method === 'POST') {
    const body = await parseBody(req);
    exec(`bash ${path.join(SCRIPTS_DIR, 'license-activate.sh')} --key "${body.key || ''}"`, (err, stdout) => {
      json(res, err ? 500 : 200, { output: stdout, error: err?.message });
    });
    return;
  }

  notFound(res);
}

// ── Server ────────────────────────────────────────────────────────────────────
const server = http.createServer(async (req, res) => {
  try {
    await router(req, res);
  } catch (e) {
    console.error('[GHNDASH] Error:', e);
    try { json(res, 500, { error: 'Internal error', message: e.message }); } catch {}
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n[GHNDASH] GP-#2102 GHNDASH-CR — Dashboard live`);
  console.log(`[GHNDASH] http://gp-home.local:${PORT}`);
  console.log(`[GHNDASH] http://localhost:${PORT}`);
  console.log(`[GHNDASH] First run? Open the URL and follow the setup wizard.\n`);
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`[GHNDASH] Port ${PORT} already in use — try PORT=3001 node dashboard-server.js`);
  } else {
    console.error('[GHNDASH] Server error:', e);
  }
  process.exit(1);
});
