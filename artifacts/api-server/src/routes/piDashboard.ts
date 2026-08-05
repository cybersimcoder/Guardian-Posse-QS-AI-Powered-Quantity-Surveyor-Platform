import { Router } from "express";
import os from "os";
import fs from "fs";
import { execSync } from "child_process";

const router = Router();

// ── System stats helpers ─────────────────────────────────────────────────────

function getCpuTemp(): number | null {
  const paths = [
    "/sys/class/thermal/thermal_zone0/temp",
    "/sys/class/thermal/thermal_zone1/temp",
  ];
  for (const p of paths) {
    try {
      const raw = fs.readFileSync(p, "utf8");
      const val = parseFloat(raw.trim()) / 1000;
      if (Number.isFinite(val) && val > 0) return +val.toFixed(1);
    } catch { /* skip */ }
  }
  return null;
}

function getCpuUsagePct(): number {
  try {
    const raw = fs.readFileSync("/proc/stat", "utf8");
    const line = raw.split("\n")[0];
    const parts = line.trim().split(/\s+/).slice(1).map(Number);
    const idle = parts[3] ?? 0;
    const total = parts.reduce((a, b) => a + b, 0);
    return total > 0 ? Math.round((1 - idle / total) * 100) : 0;
  } catch {
    const [l1] = os.loadavg();
    return Math.min(99, Math.round((l1 / os.cpus().length) * 100));
  }
}

function getMemInfo() {
  const total = os.totalmem();
  const free = os.freemem();
  const used = total - free;
  return {
    total_mb: Math.round(total / 1024 / 1024),
    used_mb: Math.round(used / 1024 / 1024),
    free_mb: Math.round(free / 1024 / 1024),
    pct: Math.round((used / total) * 100),
  };
}

function getDiskInfo() {
  try {
    const out = execSync("df -k / | tail -1", { encoding: "utf8", timeout: 2000 });
    const parts = out.trim().split(/\s+/);
    const total_kb = parseInt(parts[1]);
    const used_kb = parseInt(parts[2]);
    const pct = Math.round((used_kb / total_kb) * 100);
    return {
      total_gb: +(total_kb / 1024 / 1024).toFixed(1),
      used_gb: +(used_kb / 1024 / 1024).toFixed(1),
      pct,
    };
  } catch { return null; }
}

function getNetworkIps(): string[] {
  const ifaces = os.networkInterfaces();
  return Object.values(ifaces)
    .flat()
    .filter((a): a is os.NetworkInterfaceInfo =>
      !!a && !a.internal && a.family === "IPv4")
    .map(a => a.address);
}

function getUptimeLabel(secs: number): string {
  const d = Math.floor(secs / 86400);
  const h = Math.floor((secs % 86400) / 3600);
  const m = Math.floor((secs % 3600) / 60);
  return d > 0 ? `${d}d ${h}h ${m}m` : h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function readEnvOffline(): Record<string, string> {
  try {
    const root = process.cwd().replace(/\/artifacts\/api-server$/, "");
    const raw = fs.readFileSync(`${root}/.env.offline`, "utf8");
    const result: Record<string, string> = {};
    for (const line of raw.split("\n")) {
      const m = line.match(/^([A-Z_]+)=(.*)$/);
      if (m) result[m[1]] = m[2].replace(/^"|"$/g, "");
    }
    return result;
  } catch { return {}; }
}

// ── JSON status endpoint ─────────────────────────────────────────────────────

router.get("/pi-status", (_req, res) => {
  const env = readEnvOffline();
  const mem = getMemInfo();
  const disk = getDiskInfo();
  const [l1, l5, l15] = os.loadavg();
  const uptime = os.uptime();

  res.json({
    ts: new Date().toISOString(),
    hostname: os.hostname(),
    platform: os.platform(),
    arch: os.arch(),
    node: process.version,
    uptime_secs: Math.round(uptime),
    uptime_label: getUptimeLabel(uptime),
    ips: getNetworkIps(),
    cpu: {
      pct: getCpuUsagePct(),
      cores: os.cpus().length,
      model: os.cpus()[0]?.model ?? "unknown",
      load: { l1: +l1.toFixed(2), l5: +l5.toFixed(2), l15: +l15.toFixed(2) },
    },
    temp_c: getCpuTemp(),
    mem,
    disk,
    tier: env.GP_DEPLOY_TIER ?? "unknown",
    relay_id: env.GP_RELAY_ID ?? null,
    enclave: env.ENCLAVE_OFFLINE === "1",
    api_port: process.env.PORT ?? "8080",
  });
});

// ── Dashboard HTML page ──────────────────────────────────────────────────────

const DASHBOARD_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Guardian Posse™ Pi Dashboard</title>
<style>
  :root {
    --bg:        #060C18;
    --surface:   #0D1526;
    --border:    rgba(0,229,255,0.12);
    --cyan:      #00E5FF;
    --green:     #10B981;
    --amber:     #F59E0B;
    --red:       #EF4444;
    --muted:     rgba(255,255,255,0.4);
    --text:      rgba(255,255,255,0.92);
    --mono:      'JetBrains Mono', 'Fira Code', 'Courier New', monospace;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { height: 100%; background: var(--bg); color: var(--text); font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; overflow: hidden; }

  /* ── Layout ── */
  .root { display: grid; height: 100vh; grid-template-rows: 64px 1fr 44px; padding: 12px; gap: 10px; }
  .main { display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: auto 1fr; gap: 10px; min-height: 0; }

  /* ── Cards ── */
  .card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 14px 18px; }
  .card-header { font-size: 10px; font-weight: 700; letter-spacing: .12em; color: var(--cyan); text-transform: uppercase; margin-bottom: 12px; display: flex; align-items: center; gap: 8px; }
  .card-header::after { content: ''; flex: 1; height: 1px; background: var(--border); }

  /* ── Header ── */
  .header { display: flex; align-items: center; justify-content: space-between; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 0 20px; }
  .header-left { display: flex; align-items: center; gap: 14px; }
  .gp-brand { font-size: 18px; font-weight: 800; letter-spacing: -.01em; }
  .gp-brand span { color: var(--cyan); }
  .tier-badge { font-family: var(--mono); font-size: 10px; font-weight: 700; padding: 3px 10px; border-radius: 20px; border: 1px solid var(--cyan); color: var(--cyan); letter-spacing: .08em; text-transform: uppercase; }
  .header-right { display: flex; align-items: center; gap: 18px; font-family: var(--mono); font-size: 11px; color: var(--muted); }
  .live-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--green); box-shadow: 0 0 8px var(--green); animation: pulse 2s infinite; }
  @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:.4} }

  /* ── Stat tiles row ── */
  .stats-row { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
  .stat-tile { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 16px 20px; display: flex; flex-direction: column; gap: 4px; position: relative; overflow: hidden; }
  .stat-tile::before { content: ''; position: absolute; bottom: 0; left: 0; right: 0; height: 3px; border-radius: 0 0 12px 12px; }
  .stat-tile.cpu::before  { background: linear-gradient(90deg, var(--cyan), #0080FF); }
  .stat-tile.ram::before  { background: linear-gradient(90deg, #A78BFA, #7C3AED); }
  .stat-tile.temp::before { background: linear-gradient(90deg, var(--amber), #F97316); }
  .stat-tile.disk::before { background: linear-gradient(90deg, var(--green), #059669); }
  .stat-label { font-size: 10px; font-weight: 700; letter-spacing: .1em; color: var(--muted); text-transform: uppercase; }
  .stat-value { font-family: var(--mono); font-size: 36px; font-weight: 800; line-height: 1; letter-spacing: -.02em; }
  .stat-value.cpu  { color: var(--cyan); }
  .stat-value.ram  { color: #A78BFA; }
  .stat-value.temp { color: var(--amber); }
  .stat-value.disk { color: var(--green); }
  .stat-sub { font-family: var(--mono); font-size: 11px; color: var(--muted); margin-top: 2px; }
  .bar { height: 4px; background: rgba(255,255,255,0.08); border-radius: 2px; margin-top: 8px; overflow: hidden; }
  .bar-fill { height: 100%; border-radius: 2px; transition: width .6s ease; }
  .bar-fill.cpu  { background: var(--cyan); }
  .bar-fill.ram  { background: #A78BFA; }
  .bar-fill.disk { background: var(--green); }
  .bar-fill.temp { background: var(--amber); }
  .bar-fill.warn { background: var(--amber); }
  .bar-fill.crit { background: var(--red); }

  /* ── Services panel ── */
  .services-panel { display: flex; flex-direction: column; gap: 0; overflow: hidden; }
  .svc-row { display: grid; grid-template-columns: 18px 1fr 90px 80px 60px; align-items: center; gap: 10px; padding: 9px 0; border-bottom: 1px solid rgba(255,255,255,0.04); font-size: 12px; }
  .svc-row:last-child { border-bottom: none; }
  .svc-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
  .svc-dot.ok   { background: var(--green); box-shadow: 0 0 6px var(--green); animation: pulse 3s infinite; }
  .svc-dot.warn { background: var(--amber); box-shadow: 0 0 6px var(--amber); }
  .svc-dot.err  { background: var(--red);   box-shadow: 0 0 6px var(--red); animation: pulse 1s infinite; }
  .svc-dot.checking { background: var(--muted); }
  .svc-name { font-weight: 600; color: var(--text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .svc-port { font-family: var(--mono); font-size: 11px; color: var(--cyan); }
  .svc-status { font-family: var(--mono); font-size: 10px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; }
  .svc-status.ok   { color: var(--green); }
  .svc-status.warn { color: var(--amber); }
  .svc-status.err  { color: var(--red); }
  .svc-status.checking { color: var(--muted); }
  .svc-uptime { font-family: var(--mono); font-size: 10px; color: var(--muted); text-align: right; }

  /* ── Activity feed ── */
  .feed-panel { display: flex; flex-direction: column; min-height: 0; overflow: hidden; }
  .feed-list { flex: 1; overflow-y: hidden; display: flex; flex-direction: column; gap: 2px; }
  .feed-row { display: grid; grid-template-columns: 70px 90px 1fr; align-items: center; gap: 8px; padding: 7px 8px; border-radius: 6px; font-family: var(--mono); font-size: 11px; animation: fadeIn .3s ease; background: rgba(255,255,255,0.02); }
  @keyframes fadeIn { from { opacity:0; transform: translateY(-4px) } to { opacity:1; transform: none } }
  .feed-ts { color: var(--muted); }
  .feed-src { font-weight: 700; }
  .feed-src.api    { color: var(--cyan); }
  .feed-src.nucl   { color: #A78BFA; }
  .feed-src.relay  { color: var(--green); }
  .feed-src.system { color: var(--amber); }
  .feed-src.arcs   { color: #F472B6; }
  .feed-msg { color: rgba(255,255,255,0.7); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

  /* ── Network / fleet panel ── */
  .net-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .net-kv { display: flex; flex-direction: column; gap: 2px; }
  .net-key { font-size: 10px; font-weight: 700; letter-spacing: .08em; color: var(--muted); text-transform: uppercase; }
  .net-val { font-family: var(--mono); font-size: 13px; color: var(--text); font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .net-val.good { color: var(--green); }
  .net-val.warn { color: var(--amber); }
  .net-val.err  { color: var(--red); }

  /* ── Footer ── */
  .footer { display: flex; align-items: center; justify-content: space-between; background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 0 16px; font-family: var(--mono); font-size: 10px; color: var(--muted); }
  .footer-center { color: rgba(0,229,255,0.6); letter-spacing: .06em; }

  /* ── Responsive scaling for smaller Pi displays ── */
  @media (max-width: 1024px) {
    .stat-value { font-size: 28px; }
    .stats-row { grid-template-columns: repeat(4,1fr); }
    .main { grid-template-columns: 1fr; grid-template-rows: auto auto 1fr; }
    .stats-row { grid-column: 1; }
  }
</style>
</head>
<body>
<div class="root">

  <!-- Header -->
  <div class="header">
    <div class="header-left">
      <div style="display:flex;align-items:center;gap:6px;">
        <div class="live-dot"></div>
        <div class="gp-brand">Guardian <span>Posse</span>™</div>
      </div>
      <div class="tier-badge" id="tierBadge">— —</div>
    </div>
    <div class="header-right">
      <span id="hostname">—</span>
      <span id="ipAddr">—</span>
      <span>up <span id="uptime">—</span></span>
      <span id="lastUpdate" style="color:rgba(0,229,255,0.5);">updating…</span>
    </div>
  </div>

  <!-- Main grid -->
  <div class="main">

    <!-- Stat tiles -->
    <div class="stats-row">
      <div class="stat-tile cpu">
        <div class="stat-label">CPU</div>
        <div class="stat-value cpu" id="cpuPct">—%</div>
        <div class="stat-sub" id="cpuSub">Load —</div>
        <div class="bar"><div class="bar-fill cpu" id="cpuBar" style="width:0%"></div></div>
      </div>
      <div class="stat-tile ram">
        <div class="stat-label">RAM</div>
        <div class="stat-value ram" id="ramPct">—%</div>
        <div class="stat-sub" id="ramSub">— / — MB</div>
        <div class="bar"><div class="bar-fill ram" id="ramBar" style="width:0%"></div></div>
      </div>
      <div class="stat-tile temp">
        <div class="stat-label">Temperature</div>
        <div class="stat-value temp" id="tempVal">—°C</div>
        <div class="stat-sub" id="tempSub">—</div>
        <div class="bar"><div class="bar-fill temp" id="tempBar" style="width:0%"></div></div>
      </div>
      <div class="stat-tile disk">
        <div class="stat-label">Disk</div>
        <div class="stat-value disk" id="diskPct">—%</div>
        <div class="stat-sub" id="diskSub">— / — GB</div>
        <div class="bar"><div class="bar-fill disk" id="diskBar" style="width:0%"></div></div>
      </div>
    </div>

    <!-- Services -->
    <div class="card">
      <div class="card-header">Services</div>
      <div class="services-panel" id="servicesPanel">
        <div class="svc-row">
          <div class="svc-dot checking" id="dot-api"></div>
          <div class="svc-name">API Server</div>
          <div class="svc-port">:8080</div>
          <div class="svc-status checking" id="st-api">checking…</div>
          <div class="svc-uptime" id="ut-api">—</div>
        </div>
        <div class="svc-row">
          <div class="svc-dot checking" id="dot-enc"></div>
          <div class="svc-name">Nucleus Encoder</div>
          <div class="svc-port">:7340</div>
          <div class="svc-status checking" id="st-enc">checking…</div>
          <div class="svc-uptime" id="ut-enc">—</div>
        </div>
        <div class="svc-row">
          <div class="svc-dot checking" id="dot-dec"></div>
          <div class="svc-name">Nucleus Decoder</div>
          <div class="svc-port">:7341</div>
          <div class="svc-status checking" id="st-dec">checking…</div>
          <div class="svc-uptime" id="ut-dec">—</div>
        </div>
        <div class="svc-row">
          <div class="svc-dot checking" id="dot-ol"></div>
          <div class="svc-name">Ollama AI Runtime</div>
          <div class="svc-port">:11434</div>
          <div class="svc-status checking" id="st-ol">checking…</div>
          <div class="svc-uptime" id="ut-ol">—</div>
        </div>
        <div class="svc-row">
          <div class="svc-dot checking" id="dot-qs"></div>
          <div class="svc-name">Guardian QS</div>
          <div class="svc-port">:5173</div>
          <div class="svc-status checking" id="st-qs">checking…</div>
          <div class="svc-uptime" id="ut-qs">—</div>
        </div>
      </div>
    </div>

    <!-- Fleet & Network -->
    <div class="card">
      <div class="card-header">Fleet &amp; Network</div>
      <div class="net-grid">
        <div class="net-kv">
          <div class="net-key">Relay Status</div>
          <div class="net-val" id="relayStatus">—</div>
        </div>
        <div class="net-kv">
          <div class="net-key">Deploy Tier</div>
          <div class="net-val" id="deployTier">—</div>
        </div>
        <div class="net-kv">
          <div class="net-key">Relay ID</div>
          <div class="net-val" id="relayId" style="font-size:11px">—</div>
        </div>
        <div class="net-kv">
          <div class="net-key">Enclave Mode</div>
          <div class="net-val" id="enclave">—</div>
        </div>
        <div class="net-kv">
          <div class="net-key">Node IP</div>
          <div class="net-val" id="nodeIp">—</div>
        </div>
        <div class="net-kv">
          <div class="net-key">Architecture</div>
          <div class="net-val" id="archVal">—</div>
        </div>
      </div>
    </div>

    <!-- Activity feed -->
    <div class="card" style="grid-column: 1 / -1; min-height:0; display:flex; flex-direction:column;">
      <div class="card-header">Activity Feed · Live</div>
      <div class="feed-list" id="feedList"></div>
    </div>

  </div>

  <!-- Footer -->
  <div class="footer">
    <span id="nodeVer">Node —</span>
    <span class="footer-center">GUARDIAN POSSE™ · Pi Fleet Node Dashboard · All data local</span>
    <span id="footerTs">—</span>
  </div>

</div>

<script>
const API_BASE = window.location.origin;

// ── Helpers ──────────────────────────────────────────────────────────────────
function $(id) { return document.getElementById(id); }
function setClass(el, cls) { el.className = el.className.replace(/\\b(ok|warn|err|checking)\\b/g, cls); }
function fmtTs() {
  return new Date().toLocaleTimeString('en-US', { hour12: false, hour:'2-digit', minute:'2-digit', second:'2-digit' });
}

// ── Feed ─────────────────────────────────────────────────────────────────────
const FEED_MAX = 12;
const feed = [];
function addFeed(src, srcClass, msg) {
  feed.unshift({ ts: fmtTs(), src, srcClass, msg });
  if (feed.length > FEED_MAX) feed.pop();
  renderFeed();
}
function renderFeed() {
  const list = $('feedList');
  list.innerHTML = feed.map(e =>
    \`<div class="feed-row">
      <span class="feed-ts">\${e.ts}</span>
      <span class="feed-src \${e.srcClass}">\${e.src}</span>
      <span class="feed-msg">\${e.msg}</span>
    </div>\`
  ).join('');
}
addFeed('System', 'system', 'Dashboard initialised — polling every 3 s');

// ── Service health checks ─────────────────────────────────────────────────────
const SERVICES = [
  { id: 'api', name: 'API Server',       url: API_BASE + '/health',               port: '8080' },
  { id: 'enc', name: 'Nucleus Encoder',  url: 'http://localhost:7340/health',     port: '7340' },
  { id: 'dec', name: 'Nucleus Decoder',  url: 'http://localhost:7341/health',     port: '7341' },
  { id: 'ol',  name: 'Ollama',           url: 'http://localhost:11434/api/version', port: '11434' },
  { id: 'qs',  name: 'Guardian QS',      url: 'http://localhost:5173/',           port: '5173' },
];
const svcUp = {};
const svcChecked = {};

async function checkServices() {
  for (const svc of SERVICES) {
    const dot = $('dot-' + svc.id);
    const st  = $('st-'  + svc.id);
    const ut  = $('ut-'  + svc.id);
    try {
      const t0 = Date.now();
      const r = await fetch(svc.url, { signal: AbortSignal.timeout(2500) });
      const ms = Date.now() - t0;
      const ok = r.ok || r.status < 500;
      if (!svcUp[svc.id]) addFeed(svc.name, 'api', ok ? 'Online · ' + ms + 'ms' : 'HTTP ' + r.status);
      svcUp[svc.id] = ok;
      setClass(dot, ok ? 'ok' : 'warn');
      setClass(st,  ok ? 'ok' : 'warn');
      st.textContent = ok ? 'online' : 'degraded';
      ut.textContent = ms + 'ms';
    } catch {
      if (svcUp[svc.id] !== false) addFeed(svc.name, 'system', 'Unreachable');
      svcUp[svc.id] = false;
      if (!dot || !st) continue;
      setClass(dot, 'err');
      setClass(st, 'err');
      st.textContent = 'offline';
      ut.textContent = '—';
    }
    svcChecked[svc.id] = true;
  }
}

// ── Relay check ───────────────────────────────────────────────────────────────
let lastRelayOk = null;
async function checkRelay(relayId) {
  if (!relayId || relayId === 'null') {
    $('relayStatus').textContent = 'No relay configured';
    $('relayStatus').className = 'net-val warn';
    return;
  }
  try {
    const r = await fetch(API_BASE + '/api/relay/status', { signal: AbortSignal.timeout(4000) });
    if (r.ok) {
      const d = await r.json();
      const ok = d.connected === true || d.status === 'connected';
      $('relayStatus').textContent = ok ? '✓ Connected' : '⚠ Disconnected';
      $('relayStatus').className   = 'net-val ' + (ok ? 'good' : 'warn');
      if (lastRelayOk !== ok) addFeed('Relay', 'relay', ok ? 'Connected · heartbeat OK' : 'Disconnected');
      lastRelayOk = ok;
    }
  } catch {
    $('relayStatus').textContent = 'Relay unreachable';
    $('relayStatus').className = 'net-val err';
  }
}

// ── Main system stats poll ─────────────────────────────────────────────────────
let firstLoad = true;
async function pollStatus() {
  try {
    const r = await fetch(API_BASE + '/api/pi-status', { signal: AbortSignal.timeout(4000) });
    if (!r.ok) return;
    const d = await r.json();

    // Header
    $('hostname').textContent = d.hostname || '—';
    $('ipAddr').textContent   = (d.ips?.[0]) ?? '—';
    $('uptime').textContent   = d.uptime_label;
    $('lastUpdate').textContent = fmtTs();
    $('nodeVer').textContent  = 'Node ' + (d.node ?? '—');
    $('footerTs').textContent = new Date().toLocaleString();

    // Tier badge
    const tier = d.tier ?? 'unknown';
    $('tierBadge').textContent = tier === 'unknown' ? '— —' : tier.toUpperCase() + ' TIER';

    // CPU
    const cpuPct = d.cpu?.pct ?? 0;
    $('cpuPct').textContent = cpuPct + '%';
    $('cpuSub').textContent = 'Load ' + (d.cpu?.load?.l1?.toFixed(2) ?? '—') + '  ·  ' + (d.cpu?.cores ?? '—') + ' cores';
    const cpuBar = $('cpuBar');
    cpuBar.style.width = cpuPct + '%';
    if (cpuPct > 85) { cpuBar.className = 'bar-fill crit'; } else if (cpuPct > 65) { cpuBar.className = 'bar-fill warn'; } else { cpuBar.className = 'bar-fill cpu'; }

    // RAM
    const ramPct = d.mem?.pct ?? 0;
    $('ramPct').textContent = ramPct + '%';
    $('ramSub').textContent = (d.mem?.used_mb ?? '—') + ' / ' + (d.mem?.total_mb ?? '—') + ' MB';
    $('ramBar').style.width = ramPct + '%';

    // Temp
    const temp = d.temp_c;
    if (temp !== null && temp !== undefined) {
      $('tempVal').textContent = temp.toFixed(1) + '°C';
      const tempStatus = temp > 80 ? 'HOT — throttling' : temp > 65 ? 'Warm' : 'Normal';
      $('tempSub').textContent = tempStatus;
      const tempPct = Math.min(100, (temp / 90) * 100);
      const tempBar = $('tempBar');
      tempBar.style.width = tempPct + '%';
      if (temp > 80) { tempBar.className = 'bar-fill crit'; } else if (temp > 65) { tempBar.className = 'bar-fill warn'; } else { tempBar.className = 'bar-fill temp'; }
    } else {
      $('tempVal').textContent = 'N/A';
      $('tempSub').textContent = 'Sensor unavailable';
      $('tempBar').style.width = '0%';
    }

    // Disk
    if (d.disk) {
      $('diskPct').textContent = d.disk.pct + '%';
      $('diskSub').textContent = d.disk.used_gb + ' / ' + d.disk.total_gb + ' GB';
      $('diskBar').style.width = d.disk.pct + '%';
    }

    // Fleet & Network
    $('deployTier').textContent = tier === 'unknown' ? '—' : tier.charAt(0).toUpperCase() + tier.slice(1);
    $('relayId').textContent    = d.relay_id ? d.relay_id.slice(0, 16) + '…' : 'Not configured';
    $('enclave').textContent    = d.enclave ? '✓ Air-gapped' : 'Standard';
    $('enclave').className      = 'net-val ' + (d.enclave ? 'good' : '');
    $('nodeIp').textContent     = (d.ips?.join(' · ')) || '—';
    $('archVal').textContent    = (d.platform ?? '') + '/' + (d.arch ?? '—');

    if (firstLoad) {
      addFeed('System', 'system', 'Pi node ' + (d.hostname ?? '') + ' · tier: ' + tier + ' · ' + (d.cpu?.cores ?? '—') + ' cores');
      firstLoad = false;
    }

    // Relay check (less frequent)
    checkRelay(d.relay_id);
  } catch (e) {
    $('lastUpdate').textContent = 'error';
    addFeed('System', 'system', 'Stats fetch failed: ' + String(e).slice(0, 40));
  }
}

// ── Boot sequence ─────────────────────────────────────────────────────────────
(async function boot() {
  await pollStatus();
  await checkServices();
  // Staggered refresh
  setInterval(pollStatus, 3000);
  setInterval(checkServices, 8000);
})();
</script>
</body>
</html>`;

router.get("/pi-dashboard", (_req, res) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.send(DASHBOARD_HTML);
});

export default router;
