/**
 * Demo Station — Three Live Cybersecurity Demos for Booth
 * ─────────────────────────────────────────────────────────────────────────────
 * Tab 1: PC Security      — vulnerability scanner · KEV feed · AI Governor receipts · PCM score
 * Tab 2: Home Network     — topology map · device discovery · rogue LAN Turtle detection
 * Tab 3: Pi Sovereignty   — 3-node Pi stack · HAT map · ARCS status · hardware shopping list
 *
 * Hardware: everything plugs into one managed switch (TP-Link TL-SG108PE)
 * No internet required — runs fully air-gapped on local LAN
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Shield, ShieldAlert, Wifi, Monitor, Server, Cpu, Radio,
  AlertTriangle, CheckCircle2, Circle, Clock, Zap, Activity,
  Terminal, Package, ChevronRight, Info, Lock, Eye, Usb,
  Network, Router, HardDrive, ShoppingCart, ExternalLink,
  RefreshCw, Play, Square, ChevronDown, ChevronUp, Hash,
  FileText, GitBranch, BarChart3, Layers, Fingerprint,
} from "lucide-react";

// ── Helpers ──────────────────────────────────────────────────────────────────

function ts() { return new Date().toISOString().replace("T", " ").substring(0, 19); }
function crta() { return "CRTA-" + Math.random().toString(36).substring(2, 10).toUpperCase(); }
function sha256hex() { return Array.from({ length: 16 }, () => Math.floor(Math.random() * 256).toString(16).padStart(2, "0")).join(""); }

const TAB_IDS = ["pc", "network", "pi"] as const;
type TabId = typeof TAB_IDS[number];

// ═══════════════════════════════════════════════════════════════════════════════
// DEMO 1 — PC SECURITY
// ═══════════════════════════════════════════════════════════════════════════════

const PC_VULNS = [
  { cve: "CVE-2024-21338", cvss: 7.8,  sev: "HIGH",   desc: "Windows Kernel privilege escalation via AppLocker driver",          kev: true,  control: "CL-III" },
  { cve: "CVE-2024-38080", cvss: 7.8,  sev: "HIGH",   desc: "Windows Hyper-V privilege escalation — BSOD + code exec",          kev: true,  control: "CL-III" },
  { cve: "CVE-2024-49138", cvss: 7.8,  sev: "HIGH",   desc: "Windows CLFS Driver heap overflow → kernel-level execution",       kev: true,  control: "CL-III" },
  { cve: "CVE-2024-20697", cvss: 7.3,  sev: "HIGH",   desc: "Windows Libarchive remote code execution via crafted archive",     kev: false, control: "CL-II"  },
  { cve: "CVE-2024-38213", cvss: 6.5,  sev: "MEDIUM", desc: "Windows SmartScreen bypass — Mark-of-the-Web circumvention",       kev: true,  control: "CL-II"  },
  { cve: "CVE-2024-38189", cvss: 8.8,  sev: "HIGH",   desc: "Microsoft Project RCE via malicious .mpp file",                    kev: true,  control: "CL-III" },
  { cve: "CVE-2024-26169", cvss: 7.8,  sev: "HIGH",   desc: "Windows Error Reporting Service privilege escalation",             kev: true,  control: "CL-II"  },
  { cve: "CVE-2023-36025", cvss: 8.8,  sev: "HIGH",   desc: "Windows SmartScreen bypass — .url shortcut trick",                 kev: true,  control: "CL-II"  },
];

const PCM_LEVELS = [
  { level: "CL-0", label: "Baseline",   color: "#6b7280", desc: "No formal controls. Asset identified." },
  { level: "CL-I", label: "Aware",      color: "#f59e0b", desc: "Patch management active. AV deployed." },
  { level: "CL-II",label: "Governed",   color: "#f97316", desc: "EDR + firewall rules + audit logging." },
  { level: "CL-III",label:"Receipted",  color: "#3b82f6", desc: "AI Governor receipting every event." },
  { level: "CL-IV", label: "Sovereign", color: "#10b981", desc: "PCM^RTOS sealed. CRTA chain anchored." },
];

function PcSecurityDemo() {
  const [scanning, setScanning] = useState(false);
  const [scanDone, setScanDone] = useState(false);
  const [found, setFound] = useState<typeof PC_VULNS>([]);
  const [receipts, setReceipts] = useState<{ id: string; cve: string; hash: string; ts: string }[]>([]);
  const [pclLevel, setPclLevel] = useState(0);
  const [log, setLog] = useState<string[]>([
    `[${ts()}] Demo Station initialized — Guardian Posse AI Governor active`,
    `[${ts()}] PCM^RTOS receipt engine ready`,
    `[${ts()}] Awaiting scan command...`,
  ]);
  const logRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const pushLog = useCallback((msg: string) => {
    setLog(prev => [...prev.slice(-60), msg]);
    setTimeout(() => logRef.current?.scrollTo({ top: 9999, behavior: "smooth" }), 50);
  }, []);

  const runScan = useCallback(() => {
    if (scanning) return;
    setScanning(true);
    setScanDone(false);
    setFound([]);
    setReceipts([]);
    setPclLevel(0);

    timerRef.current.forEach(clearTimeout);
    timerRef.current = [];

    pushLog(`[${ts()}] ── SCAN START ── target: localhost (127.0.0.1)`);
    pushLog(`[${ts()}] Loading CISA KEV feed snapshot...`);

    const phases = [
      () => { pushLog(`[${ts()}] Phase 1/4 — OS fingerprint: Windows 11 22H2 (Build 22621)`); setPclLevel(1); },
      () => { pushLog(`[${ts()}] Phase 2/4 — Patch level analysis: 1,247 KB applied, 12 pending`); },
      () => {
        pushLog(`[${ts()}] Phase 3/4 — CVE correlation against NVD + KEV feed`);
        PC_VULNS.forEach((v, i) => {
          const t = timerRef.current.push(setTimeout(() => {
            setFound(prev => [...prev, v]);
            if (v.kev) pushLog(`[${ts()}] ⚠ MATCH: ${v.cve} [CVSS ${v.cvss}] ${v.kev ? "★ KEV" : ""} — receipting...`);
            const receipt = { id: crta(), cve: v.cve, hash: sha256hex(), ts: ts() };
            setReceipts(prev => [...prev, receipt]);
            pushLog(`[${ts()}] ✓ CRTA sealed → ${receipt.id} | ${receipt.hash}`);
          }, (i + 1) * 600));
          return t;
        });
      },
      () => {
        setPclLevel(3);
        pushLog(`[${ts()}] Phase 4/4 — PCM Level assessment: CL-III (Receipted)`);
        pushLog(`[${ts()}] AI Governor: 8 findings receipted · 5 KEV active`);
        pushLog(`[${ts()}] ── SCAN COMPLETE ── CRTA chain anchored`);
        setScanning(false);
        setScanDone(true);
        setPclLevel(4);
      },
    ];
    phases.forEach((fn, i) => {
      timerRef.current.push(setTimeout(fn, i === 2 ? 1800 : i === 3 ? 1800 + PC_VULNS.length * 600 + 400 : (i + 1) * 900));
    });
  }, [scanning, pushLog]);

  const sev = (s: string) => s === "HIGH" ? "#ef4444" : s === "MEDIUM" ? "#f59e0b" : "#6b7280";

  return (
    <div className="grid lg:grid-cols-3 gap-5">

      {/* LEFT: Controls + PCM score */}
      <div className="space-y-4">
        {/* Run button */}
        <div className="rounded-xl border border-white/10 bg-black/20 p-5">
          <div className="flex items-center gap-2 mb-3">
            <Monitor className="w-4 h-4 text-cyan-400" />
            <span className="text-sm font-bold text-white/90">Target: This Machine</span>
          </div>
          <div className="text-xs text-white/40 font-mono mb-4">localhost · Windows 11 · Demo mode</div>
          <button
            onClick={runScan}
            disabled={scanning}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-lg font-bold text-sm transition-all"
            style={{ background: scanning ? "#1a1c2e" : "linear-gradient(135deg,#06b6d4,#3b82f6)", color: scanning ? "#6b7280" : "white" }}
          >
            {scanning ? <><RefreshCw className="w-4 h-4 animate-spin" /> Scanning…</> : <><Play className="w-4 h-4" /> Run Security Scan</>}
          </button>
          {scanDone && (
            <div className="mt-3 text-xs font-mono text-emerald-400 text-center">
              ✓ 8 findings receipted · 5 KEV active · CRTA anchored
            </div>
          )}
        </div>

        {/* PCM Level meter */}
        <div className="rounded-xl border border-white/10 bg-black/20 p-5">
          <div className="text-xs font-mono text-white/40 uppercase tracking-widest mb-3">PCM Security Level</div>
          <div className="space-y-2">
            {PCM_LEVELS.map((l, i) => (
              <div key={l.level}
                className="flex items-center gap-2 rounded-lg px-3 py-2 transition-all"
                style={{
                  background: i <= pclLevel ? `${l.color}18` : "transparent",
                  border: `1px solid ${i <= pclLevel ? l.color + "55" : "#ffffff10"}`,
                }}>
                <div className="w-2 h-2 rounded-full shrink-0" style={{ background: i <= pclLevel ? l.color : "#374151" }} />
                <span className="text-[11px] font-mono font-bold" style={{ color: i <= pclLevel ? l.color : "#6b7280" }}>{l.level}</span>
                <span className="text-[11px] text-white/50">{l.label}</span>
                {i === pclLevel && pclLevel > 0 && <span className="ml-auto text-[9px] font-mono text-white/30">← NOW</span>}
              </div>
            ))}
          </div>
        </div>

        {/* Live receipt strip */}
        {receipts.length > 0 && (
          <div className="rounded-xl border border-indigo-500/20 bg-black/20 p-4">
            <div className="text-xs font-mono text-indigo-400 mb-2 flex items-center gap-1.5">
              <Hash className="w-3 h-3" /> CRTA RECEIPTS ({receipts.length})
            </div>
            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {receipts.map(r => (
                <div key={r.id} className="text-[10px] font-mono text-white/40 truncate">
                  <span className="text-indigo-400">{r.id}</span> {r.hash.substring(0, 8)}…
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* CENTER + RIGHT: Findings + Terminal */}
      <div className="lg:col-span-2 space-y-4">
        {/* Findings table */}
        <div className="rounded-xl border border-white/10 bg-black/20 p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="text-xs font-mono text-white/40 uppercase tracking-widest flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5" /> CVE Findings {found.length > 0 && `(${found.length})`}
            </div>
            {found.filter(v => v.kev).length > 0 && (
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-red-500/15 text-red-400 border border-red-500/30">
                {found.filter(v => v.kev).length} CISA KEV
              </span>
            )}
          </div>
          {found.length === 0 ? (
            <div className="text-center py-8 text-white/20 text-sm">Run scan to discover vulnerabilities</div>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {found.map((v, i) => (
                <motion.div key={v.cve} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }}
                  className="flex items-start gap-3 rounded-lg px-3 py-2.5 border"
                  style={{ borderColor: sev(v.sev) + "25", background: sev(v.sev) + "08" }}>
                  <div className="shrink-0 mt-0.5">
                    <div className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded" style={{ background: sev(v.sev) + "20", color: sev(v.sev) }}>
                      {v.cvss}
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-mono font-bold text-white/80">{v.cve}</span>
                      {v.kev && <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-red-500/20 text-red-400 border border-red-500/30">★ KEV</span>}
                      <span className="text-[9px] font-mono px-1.5 py-0.5 rounded ml-auto" style={{ background: "#06b6d415", color: "#06b6d4", border: "1px solid #06b6d430" }}>{v.control}</span>
                    </div>
                    <div className="text-[11px] text-white/40 mt-0.5 truncate">{v.desc}</div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </div>

        {/* Terminal log */}
        <div className="rounded-xl border border-white/8 bg-black/40 p-4">
          <div className="text-[10px] font-mono text-white/30 mb-2 flex items-center gap-1.5">
            <Terminal className="w-3 h-3" /> AI GOVERNOR TERMINAL
          </div>
          <div ref={logRef} className="h-40 overflow-y-auto space-y-0.5">
            {log.map((l, i) => (
              <div key={i} className="text-[10px] font-mono leading-5"
                style={{ color: l.includes("⚠") ? "#f59e0b" : l.includes("✓") ? "#10b981" : l.includes("SCAN") ? "#06b6d4" : "#6b7280" }}>
                {l}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// DEMO 2 — HOME NETWORK
// ═══════════════════════════════════════════════════════════════════════════════

interface NetDevice {
  ip: string; mac: string; hostname: string; type: string;
  vendor: string; open: string[]; threat: "safe" | "warn" | "critical";
  icon: React.ReactNode; receipted: boolean; rogue?: boolean;
}

const DEVICES: NetDevice[] = [
  { ip: "192.168.1.1",   mac: "D8:07:B6:11:22:33", hostname: "gateway.local",        type: "Router/Gateway",   vendor: "TP-Link",       open: ["80","443","22"],    threat: "safe",     icon: <Router className="w-4 h-4" />,  receipted: false },
  { ip: "192.168.1.10",  mac: "B8:27:EB:AA:BB:01", hostname: "kojie-pi-01.local",    type: "SovereignPi Node", vendor: "Raspberry Pi",  open: ["22","8443"],        threat: "safe",     icon: <Cpu className="w-4 h-4" />,     receipted: false },
  { ip: "192.168.1.11",  mac: "B8:27:EB:AA:BB:02", hostname: "kojie-pi-02.local",    type: "SovereignPi Node", vendor: "Raspberry Pi",  open: ["22","8443","9090"], threat: "safe",     icon: <Cpu className="w-4 h-4" />,     receipted: false },
  { ip: "192.168.1.20",  mac: "C4:BD:E5:CC:DD:EE", hostname: "demo-laptop.local",    type: "Workstation",      vendor: "Dell",          open: ["22","3389"],        threat: "safe",     icon: <Monitor className="w-4 h-4" />, receipted: false },
  { ip: "192.168.1.30",  mac: "00:13:37:LT:02:2B", hostname: "UNKNOWN",              type: "⚠ Rogue Implant",  vendor: "Hak5 LAN Turtle",open: ["22","4444","8080"],threat: "critical", icon: <Usb className="w-4 h-4" />,     receipted: false, rogue: true },
  { ip: "192.168.1.50",  mac: "F0:18:98:AA:11:FF", hostname: "smart-tv.local",       type: "IoT Device",       vendor: "Samsung",       open: ["8008","9197"],      threat: "warn",     icon: <Activity className="w-4 h-4" />,receipted: false },
];

const THREAT_COLOR = { safe: "#10b981", warn: "#f59e0b", critical: "#ef4444" };
const THREAT_LABEL = { safe: "SAFE", warn: "WARN", critical: "THREAT" };

function HomeNetworkDemo() {
  const [discovered, setDiscovered] = useState<NetDevice[]>([]);
  const [scanning, setScanning] = useState(false);
  const [selected, setSelected] = useState<NetDevice | null>(null);
  const [isolated, setIsolated] = useState(false);
  const [receipts, setReceipts] = useState<string[]>([]);
  const [log, setLog] = useState<string[]>([`[${ts()}] Network monitor ready — connect to switch and run discovery`]);
  const logRef = useRef<HTMLDivElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const pushLog = useCallback((m: string) => {
    setLog(p => [...p.slice(-50), m]);
    setTimeout(() => logRef.current?.scrollTo({ top: 9999, behavior: "smooth" }), 50);
  }, []);

  const runDiscovery = useCallback(() => {
    if (scanning) return;
    setScanning(true);
    setDiscovered([]);
    setSelected(null);
    setIsolated(false);
    setReceipts([]);
    timers.current.forEach(clearTimeout);
    timers.current = [];

    pushLog(`[${ts()}] ── ARP sweep 192.168.1.0/24 ──`);

    DEVICES.forEach((d, i) => {
      timers.current.push(setTimeout(() => {
        setDiscovered(prev => {
          const next = [...prev, { ...d, receipted: true }];
          return next;
        });
        const rc = crta();
        setReceipts(prev => [...prev, rc]);
        if (d.rogue) {
          pushLog(`[${ts()}] 🚨 ROGUE DEVICE: ${d.ip} (${d.vendor}) — ${d.open.join(",")} open — CRTA ${rc}`);
        } else {
          pushLog(`[${ts()}] ✓ ${d.ip} → ${d.hostname} [${d.type}] — receipted ${rc}`);
        }
        if (i === DEVICES.length - 1) {
          setTimeout(() => {
            pushLog(`[${ts()}] ── Discovery complete: ${DEVICES.length} hosts, 1 CRITICAL threat ──`);
            setScanning(false);
          }, 400);
        }
      }, (i + 1) * 700));
    });
  }, [scanning, pushLog]);

  const isolateRogue = useCallback(() => {
    setIsolated(true);
    const rc = crta();
    setReceipts(prev => [...prev, rc]);
    pushLog(`[${ts()}] 🔒 VLAN isolation applied to 192.168.1.30 — CRTA ${rc}`);
    pushLog(`[${ts()}] GP Receipt: OTNZ-CR quarantine event sealed`);
  }, [pushLog]);

  return (
    <div className="grid lg:grid-cols-3 gap-5">

      {/* LEFT: Controls */}
      <div className="space-y-4">
        <div className="rounded-xl border border-white/10 bg-black/20 p-5">
          <div className="flex items-center gap-2 mb-3">
            <Network className="w-4 h-4 text-violet-400" />
            <span className="text-sm font-bold text-white/90">Network Discovery</span>
          </div>
          <div className="text-xs text-white/40 font-mono mb-4">subnet: 192.168.1.0/24 · switch: TL-SG108PE</div>
          <button onClick={runDiscovery} disabled={scanning}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-lg font-bold text-sm transition-all"
            style={{ background: scanning ? "#1a1c2e" : "linear-gradient(135deg,#8b5cf6,#6366f1)", color: scanning ? "#6b7280" : "white" }}>
            {scanning ? <><RefreshCw className="w-4 h-4 animate-spin" /> Scanning…</> : <><Eye className="w-4 h-4" /> Discover Devices</>}
          </button>
        </div>

        {/* Rogue alert */}
        {discovered.some(d => d.rogue) && (
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
            className="rounded-xl border border-red-500/40 bg-red-500/8 p-4">
            <div className="flex items-center gap-2 mb-2">
              <AlertTriangle className="w-4 h-4 text-red-400" />
              <span className="text-sm font-bold text-red-400">Rogue Device Detected</span>
            </div>
            <div className="text-xs text-white/50 mb-3">
              Hak5 LAN Turtle at 192.168.1.30<br />
              Ports open: 22, 4444, 8080<br />
              <span className="text-red-400">C2 beacon detected on :4444</span>
            </div>
            <button onClick={isolateRogue} disabled={isolated}
              className="w-full py-2 rounded-lg text-xs font-mono font-bold transition-all"
              style={{ background: isolated ? "#16a34a18" : "#ef44441a", color: isolated ? "#10b981" : "#ef4444", border: `1px solid ${isolated ? "#10b98140" : "#ef444440"}` }}>
              {isolated ? "✓ Device Isolated — VLAN Quarantine" : "⚡ Isolate & Receipt"}
            </button>
          </motion.div>
        )}

        {/* Stats */}
        {discovered.length > 0 && (
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: "Devices", val: discovered.length, color: "#8b5cf6" },
              { label: "Threats", val: discovered.filter(d => d.threat === "critical").length, color: "#ef4444" },
              { label: "Receipts", val: receipts.length, color: "#10b981" },
            ].map(s => (
              <div key={s.label} className="rounded-lg border border-white/8 bg-black/20 p-3 text-center">
                <div className="text-xl font-black" style={{ color: s.color }}>{s.val}</div>
                <div className="text-[10px] font-mono text-white/30 mt-0.5">{s.label}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* CENTER+RIGHT: Device table + detail */}
      <div className="lg:col-span-2 space-y-4">
        <div className="rounded-xl border border-white/10 bg-black/20 p-5">
          <div className="text-xs font-mono text-white/40 uppercase tracking-widest mb-4 flex items-center gap-1.5">
            <Wifi className="w-3.5 h-3.5" /> Live Device Roster
          </div>
          {discovered.length === 0 ? (
            <div className="text-center py-10 text-white/20 text-sm">Run discovery to scan your LAN</div>
          ) : (
            <div className="space-y-2">
              {discovered.map((d, i) => (
                <motion.div key={d.ip} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }}
                  onClick={() => setSelected(selected?.ip === d.ip ? null : d)}
                  className="flex items-center gap-3 rounded-lg px-3 py-2.5 border cursor-pointer transition-all hover:border-white/20"
                  style={{
                    borderColor: selected?.ip === d.ip ? THREAT_COLOR[d.threat] + "50" : THREAT_COLOR[d.threat] + "20",
                    background: d.rogue && isolated ? "#16a34a08" : THREAT_COLOR[d.threat] + "06",
                  }}>
                  <div style={{ color: THREAT_COLOR[d.threat] }}>{d.icon}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-mono font-bold text-white/80">{d.ip}</span>
                      <span className="text-[11px] text-white/40 truncate">{d.hostname}</span>
                      {d.rogue && !isolated && <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-red-500/20 text-red-400 border border-red-500/25">ROGUE</span>}
                      {d.rogue && isolated && <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/25">ISOLATED</span>}
                    </div>
                    <div className="text-[10px] text-white/30">{d.vendor} · {d.type}</div>
                  </div>
                  <div className="text-[10px] font-mono px-2 py-0.5 rounded shrink-0"
                    style={{ background: THREAT_COLOR[d.threat] + "18", color: THREAT_COLOR[d.threat], border: `1px solid ${THREAT_COLOR[d.threat]}30` }}>
                    {THREAT_LABEL[d.threat]}
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </div>

        {/* Selected device detail */}
        <AnimatePresence>
          {selected && (
            <motion.div key={selected.ip} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
              className="rounded-xl border p-4"
              style={{ borderColor: THREAT_COLOR[selected.threat] + "35", background: THREAT_COLOR[selected.threat] + "06" }}>
              <div className="grid sm:grid-cols-2 gap-3 text-[11px] font-mono">
                {[["IP", selected.ip], ["MAC", selected.mac], ["Hostname", selected.hostname], ["Vendor", selected.vendor],
                  ["Open Ports", selected.open.join(", ")], ["Type", selected.type]].map(([k, v]) => (
                  <div key={k}><span className="text-white/30">{k}: </span><span className="text-white/70">{v}</span></div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Terminal */}
        <div className="rounded-xl border border-white/8 bg-black/40 p-4">
          <div className="text-[10px] font-mono text-white/30 mb-2 flex items-center gap-1.5"><Terminal className="w-3 h-3" /> NETWORK MONITOR LOG</div>
          <div ref={logRef} className="h-28 overflow-y-auto space-y-0.5">
            {log.map((l, i) => (
              <div key={i} className="text-[10px] font-mono leading-5"
                style={{ color: l.includes("🚨") ? "#ef4444" : l.includes("🔒") ? "#10b981" : l.includes("✓") ? "#22c55e" : "#6b7280" }}>{l}</div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// DEMO 3 — PI SOVEREIGNTY STACK
// ═══════════════════════════════════════════════════════════════════════════════

const PI_NODES = [
  {
    id: "pi-01", ip: "192.168.1.10", hostname: "kojie-pi-01",
    role: "AI Governor Node", color: "#00E5FF",
    hats: [
      { name: "PoE+ HAT", desc: "Pi Foundation official · powers via switch · single cable", icon: "⚡" },
      { name: "RTL-SDR V4",  desc: "RF spectrum monitor · 0.5–1766 MHz · live signal scan", icon: "📡" },
    ],
    arcs: "CERTIFIED", receipt: crta(), installed: "2026-08-07",
    gp: "GP-#1847 · ARCS-CR",
  },
  {
    id: "pi-02", ip: "192.168.1.11", hostname: "kojie-pi-02",
    role: "VeriGate Enforcement Node", color: "#8B5CF6",
    hats: [
      { name: "PoE+ HAT", desc: "Pi Foundation official · powers via switch · single cable", icon: "⚡" },
      { name: "Argon M.2",  desc: "NVMe SSD · 500GB · evidence vault storage", icon: "💾" },
    ],
    arcs: "CERTIFIED", receipt: crta(), installed: "2026-08-07",
    gp: "GP-#1848 · ARCS-CR",
  },
  {
    id: "pi-03", ip: "192.168.1.12", hostname: "kojie-pi-03",
    role: "Compliance Evidence Node", color: "#10B981",
    hats: [
      { name: "PoE+ HAT", desc: "Pi Foundation official · powers via switch · single cable", icon: "⚡" },
    ],
    arcs: "PENDING", receipt: crta(), installed: "2026-08-07",
    gp: "GP-#1849 · ARCS-CR",
  },
];

const SHOPPING_LIST = [
  { item: "TP-Link TL-SG108PE", role: "8-Port Gigabit PoE+ Switch",   price: "$80",  why: "Powers all Pis via single Ethernet cable. VLAN support. Web-managed. No separate power bricks.",    buy: "amazon" },
  { item: "Raspberry Pi 4B (4GB) ×3", role: "SovereignPi Compute Nodes", price: "$45ea", why: "Runs GP_RTOS, VeriGate, ARCS certifier. PoE HAT = one cable per node. Air-gap ready.",           buy: "pishop"  },
  { item: "PoE+ HAT (Pi Foundation) ×3", role: "Power over Ethernet",   price: "$20ea", why: "One Cat6 = power + data. No power bricks. Clean booth table. Official Pi hardware.",              buy: "pishop"  },
  { item: "RTL-SDR Blog V4",         role: "RF Spectrum Monitor",       price: "$35",  why: "Live RF spectrum on the SDR HAT node. Shows Wi-Fi, Bluetooth, cellular signals live.",             buy: "rtlsdr"  },
  { item: "Hak5 LAN Turtle Gen 2",   role: "Demo Rogue Implant",        price: "$60",  why: "USB-A → RJ45 + embedded Linux. Plugs into switch as 'rogue device' — system detects + receipts.", buy: "hak5"    },
  { item: "Cat6 Patch Cables 1ft ×5", role: "Switch Connections",      price: "$12",  why: "Short color-coded cables (yellow=Pi, red=LAN Turtle, blue=laptop). Keeps table clean at booth.",   buy: "amazon"  },
  { item: "USB Extension 3ft ×2",    role: "HAT Display Extension",    price: "$8",   why: "Extend SDR antenna away from Pi body. Position for maximum visual impact on table.",               buy: "amazon"  },
];

const BUY_COLORS: Record<string, string> = { amazon: "#f97316", hak5: "#ef4444", pishop: "#10b981", rtlsdr: "#8b5cf6" };

function PiStackDemo() {
  const [selectedNode, setSelectedNode] = useState<typeof PI_NODES[0] | null>(PI_NODES[0]);
  const [activeTab, setActiveTab] = useState<"stack" | "shopping">("stack");
  const [rfRunning, setRfRunning] = useState(false);
  const [rfBars, setRfBars] = useState<number[]>(Array.from({ length: 32 }, () => Math.random() * 60 + 10));
  const rfTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const toggleRf = useCallback(() => {
    if (rfRunning) {
      setRfRunning(false);
      if (rfTimer.current) clearInterval(rfTimer.current);
    } else {
      setRfRunning(true);
      rfTimer.current = setInterval(() => {
        setRfBars(prev => prev.map((b, i) => {
          // Simulate peaks at Wi-Fi channels 1 (idx 4), 6 (idx 12), 11 (idx 22)
          const peak = [4, 5, 12, 13, 22, 23].includes(i) ? 70 : 20;
          return Math.max(10, Math.min(95, b + (Math.random() - 0.4) * 12 + (Math.random() > 0.92 ? peak : 0)));
        }));
      }, 150);
    }
  }, [rfRunning]);

  useEffect(() => () => { if (rfTimer.current) clearInterval(rfTimer.current); }, []);

  return (
    <div className="space-y-5">
      {/* Sub-tabs */}
      <div className="flex gap-2">
        {(["stack", "shopping"] as const).map(t => (
          <button key={t} onClick={() => setActiveTab(t)}
            className="px-4 py-2 rounded-lg text-xs font-mono font-bold border transition-all"
            style={{
              borderColor: activeTab === t ? "#10b981" : "#ffffff15",
              background: activeTab === t ? "#10b98118" : "transparent",
              color: activeTab === t ? "#10b981" : "#6b7280",
            }}>
            {t === "stack" ? "🖥 Pi Stack" : "🛒 Hardware List"}
          </button>
        ))}
      </div>

      {activeTab === "stack" && (
        <div className="grid lg:grid-cols-3 gap-5">
          {/* Node cards */}
          <div className="space-y-3">
            <div className="text-xs font-mono text-white/30 uppercase tracking-widest mb-1">SovereignPi Nodes</div>
            {PI_NODES.map(node => (
              <div key={node.id} onClick={() => setSelectedNode(node)}
                className="rounded-xl border p-4 cursor-pointer transition-all hover:border-opacity-60"
                style={{
                  borderColor: selectedNode?.id === node.id ? node.color + "70" : node.color + "25",
                  background: selectedNode?.id === node.id ? node.color + "0c" : "transparent",
                }}>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Cpu className="w-4 h-4" style={{ color: node.color }} />
                    <span className="text-sm font-bold text-white/80">{node.hostname}</span>
                  </div>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded"
                    style={{ background: node.arcs === "CERTIFIED" ? "#10b98120" : "#f59e0b20", color: node.arcs === "CERTIFIED" ? "#10b981" : "#f59e0b", border: `1px solid ${node.arcs === "CERTIFIED" ? "#10b98140" : "#f59e0b40"}` }}>
                    {node.arcs === "CERTIFIED" ? "✓ ARCS" : "⏳ ARCS"}
                  </span>
                </div>
                <div className="text-[11px] text-white/40">{node.ip} · {node.role}</div>
                <div className="flex flex-wrap gap-1 mt-2">
                  {node.hats.map(h => (
                    <span key={h.name} className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/5 text-white/40 border border-white/10">
                      {h.icon} {h.name}
                    </span>
                  ))}
                </div>
              </div>
            ))}

            {/* LAN Turtle (rogue) */}
            <div className="rounded-xl border border-red-500/30 bg-red-500/5 p-4">
              <div className="flex items-center gap-2 mb-2">
                <Usb className="w-4 h-4 text-red-400" />
                <span className="text-sm font-bold text-red-400">Hak5 LAN Turtle</span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-red-500/20 text-red-400 border border-red-500/30 ml-auto">ROGUE</span>
              </div>
              <div className="text-[11px] text-white/40">192.168.1.30 · USB→RJ45 implant</div>
              <div className="text-[10px] text-red-400/70 mt-1">C2 beacon on :4444 detected + receipted</div>
            </div>
          </div>

          {/* Node detail */}
          <div className="lg:col-span-2 space-y-4">
            <AnimatePresence mode="wait">
              {selectedNode && (
                <motion.div key={selectedNode.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
                  <div className="rounded-xl border p-5 mb-4" style={{ borderColor: selectedNode.color + "30", background: selectedNode.color + "06" }}>
                    <div className="flex items-start justify-between gap-4 mb-4 flex-wrap">
                      <div>
                        <div className="text-[10px] font-mono uppercase tracking-widest mb-1" style={{ color: selectedNode.color }}>{selectedNode.gp}</div>
                        <h3 className="text-lg font-black text-white/90">{selectedNode.hostname}</h3>
                        <div className="text-sm text-white/50">{selectedNode.role}</div>
                      </div>
                      <div className="text-[11px] font-mono px-3 py-1.5 rounded-lg"
                        style={{ background: selectedNode.color + "18", color: selectedNode.color, border: `1px solid ${selectedNode.color}35` }}>
                        {selectedNode.arcs === "CERTIFIED" ? "✓ ARCS CERTIFIED" : "⏳ ARCS PENDING"}
                      </div>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-2 text-[11px] font-mono mb-4">
                      {[["IP Address", selectedNode.ip], ["Install Date", selectedNode.installed], ["CRTA Receipt", selectedNode.receipt], ["GP Ref", selectedNode.gp]].map(([k, v]) => (
                        <div key={k}><span className="text-white/30">{k}: </span><span className="text-white/60">{v}</span></div>
                      ))}
                    </div>
                    <div className="space-y-2">
                      {selectedNode.hats.map(h => (
                        <div key={h.name} className="flex items-start gap-3 rounded-lg border border-white/8 bg-white/3 p-3">
                          <span className="text-lg">{h.icon}</span>
                          <div>
                            <div className="text-sm font-semibold text-white/80">{h.name}</div>
                            <div className="text-xs text-white/40">{h.desc}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* SDR spectrum panel — only on pi-01 */}
                  {selectedNode.id === "pi-01" && (
                    <div className="rounded-xl border border-violet-500/25 bg-black/30 p-4">
                      <div className="flex items-center justify-between mb-3">
                        <div className="text-xs font-mono text-violet-400 flex items-center gap-1.5">
                          <Radio className="w-3.5 h-3.5" /> RTL-SDR V4 — RF SPECTRUM (2.4 GHz Wi-Fi band)
                        </div>
                        <button onClick={toggleRf}
                          className="text-[10px] font-mono px-2.5 py-1 rounded border transition-all"
                          style={{ borderColor: rfRunning ? "#ef444440" : "#10b98140", color: rfRunning ? "#ef4444" : "#10b981", background: rfRunning ? "#ef44441a" : "#10b9811a" }}>
                          {rfRunning ? <><Square className="w-3 h-3 inline mr-1" />Stop</> : <><Play className="w-3 h-3 inline mr-1" />Live Scan</>}
                        </button>
                      </div>
                      <div className="flex items-end gap-0.5 h-24 px-1">
                        {rfBars.map((h, i) => (
                          <div key={i} className="flex-1 rounded-t transition-all"
                            style={{
                              height: `${h}%`,
                              background: [4, 5, 12, 13, 22, 23].includes(i) ? "#8b5cf6" : "#6366f1",
                              opacity: rfRunning ? 0.85 : 0.25,
                            }} />
                        ))}
                      </div>
                      <div className="flex justify-between text-[9px] font-mono text-white/20 mt-1 px-1">
                        <span>2.401 GHz</span><span>CH 6</span><span>CH 11</span><span>2.483 GHz</span>
                      </div>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      )}

      {activeTab === "shopping" && (
        <div className="space-y-3">
          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 mb-2">
            <div className="flex items-center gap-2">
              <Info className="w-4 h-4 text-emerald-400" />
              <span className="text-sm font-bold text-emerald-400">Total Demo Kit: ~$420</span>
            </div>
            <div className="text-xs text-white/50 mt-1">Everything connects to one managed switch. No internet required. Plug switch into wall, Pis into switch, laptop into switch. Demo runs on local LAN.</div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            {SHOPPING_LIST.map(item => (
              <div key={item.item} className="rounded-xl border border-white/10 bg-black/20 p-4">
                <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full" style={{ background: BUY_COLORS[item.buy] }} />
                    <span className="text-sm font-semibold text-white/85">{item.item}</span>
                  </div>
                  <span className="text-sm font-black text-white/60">{item.price}</span>
                </div>
                <div className="text-[11px] font-mono text-white/30 mb-1">{item.role}</div>
                <div className="text-[11px] text-white/50 leading-relaxed">{item.why}</div>
                <div className="mt-2 text-[10px] font-mono px-2 py-0.5 rounded w-fit"
                  style={{ background: BUY_COLORS[item.buy] + "18", color: BUY_COLORS[item.buy], border: `1px solid ${BUY_COLORS[item.buy]}30` }}>
                  {item.buy === "amazon" ? "amazon.com" : item.buy === "hak5" ? "hak5.org" : item.buy === "pishop" ? "pishop.us" : "rtl-sdr.com"}
                </div>
              </div>
            ))}
          </div>

          {/* Setup diagram */}
          <div className="rounded-xl border border-white/8 bg-black/20 p-5 mt-2">
            <div className="text-xs font-mono text-white/30 uppercase tracking-widest mb-4">Booth Wiring Diagram (text)</div>
            <div className="font-mono text-[11px] text-white/60 space-y-1 leading-6">
              <div><span className="text-white/30">Wall Power ──►</span> <span className="text-emerald-400">TL-SG108PE (PoE+ switch)</span></div>
              <div className="pl-8"><span className="text-white/30">Port 1 (PoE) ──►</span> <span className="text-cyan-400">Pi-01 [AI Governor] via PoE+ HAT</span></div>
              <div className="pl-8"><span className="text-white/30">Port 2 (PoE) ──►</span> <span className="text-violet-400">Pi-02 [VeriGate] via PoE+ HAT</span></div>
              <div className="pl-8"><span className="text-white/30">Port 3 (PoE) ──►</span> <span className="text-emerald-400">Pi-03 [Compliance] via PoE+ HAT</span></div>
              <div className="pl-8"><span className="text-white/30">Port 4      ──►</span> <span className="text-blue-400">Demo Laptop (running Kojie Hub)</span></div>
              <div className="pl-8"><span className="text-white/30">Port 5      ──►</span> <span className="text-red-400">Hak5 LAN Turtle (rogue demo)</span></div>
              <div className="pl-4 mt-2 text-white/25">3× short yellow cables · 1 blue · 1 red · switch + laptop = only 2 power bricks on table</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// ROOT PAGE
// ═══════════════════════════════════════════════════════════════════════════════

const TABS: { id: TabId; label: string; icon: React.ReactNode; sub: string; color: string }[] = [
  { id: "pc",      label: "PC Security",    icon: <Monitor className="w-4 h-4" />,  sub: "Vulnerability scanner · KEV feed · AI Governor receipts · PCM score",  color: "#06b6d4" },
  { id: "network", label: "Home Network",   icon: <Network className="w-4 h-4" />,  sub: "LAN discovery · device fingerprint · rogue detection · VLAN isolation",color: "#8b5cf6" },
  { id: "pi",      label: "Pi Stack",       icon: <Cpu className="w-4 h-4" />,      sub: "3-node SovereignPi · HAT map · RF spectrum · ARCS certs · hardware kit",color: "#10b981" },
];

export default function DemoStation() {
  const [activeTab, setActiveTab] = useState<TabId>("pc");
  const active = TABS.find(t => t.id === activeTab)!;

  return (
    <div className="min-h-screen bg-[#030812] text-white">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-12">

        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-2 mb-3 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-mono font-bold uppercase tracking-widest bg-cyan-500/15 border border-cyan-500/30 text-cyan-400">
              <Shield className="w-3 h-3" /> Live Demo Station
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-mono uppercase tracking-widest bg-white/5 border border-white/10 text-white/40">
              Air-Gap Ready · Switch-Only Setup
            </span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-white mb-2">
            Cybersecurity <span className="text-cyan-400">Demo Station</span>
          </h1>
          <p className="text-white/50 text-sm max-w-2xl leading-relaxed">
            Three live demos — PC security, home network threat detection, and Pi sovereignty stack.
            Everything runs on one managed switch. Plug switch into wall, cables in. Done.
          </p>
        </div>

        {/* Tab strip */}
        <a href={`${import.meta.env.BASE_URL.replace(/\/$/, "")}/air-monitoring-sandbox`} data-testid="demo-air-monitoring"
          className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-cyan-400/40 bg-cyan-950/30 px-5 py-4 hover:bg-cyan-950/50">
          <span><span className="block font-bold text-cyan-200">Nuclear Air Monitoring Sandbox</span>
            <span className="block mt-1 text-sm text-white/65">13 iCAMs · location-based daily averages · traceable draft charts. Synthetic or normalized CSV; no production approval.</span></span>
          <span className="text-sm font-semibold text-cyan-300">Open sandbox →</span>
        </a>

        <div className="flex flex-col sm:flex-row gap-3 mb-8">
          {TABS.map(tab => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)}
              className="flex-1 flex items-start gap-3 rounded-xl border px-4 py-3.5 text-left transition-all"
              style={{
                borderColor: activeTab === tab.id ? tab.color + "60" : tab.color + "20",
                background: activeTab === tab.id ? tab.color + "0e" : "transparent",
                boxShadow: activeTab === tab.id ? `0 0 24px ${tab.color}12` : "none",
              }}>
              <div className="mt-0.5 shrink-0" style={{ color: activeTab === tab.id ? tab.color : tab.color + "70" }}>{tab.icon}</div>
              <div>
                <div className="text-sm font-bold" style={{ color: activeTab === tab.id ? tab.color : "#9ca3af" }}>{tab.label}</div>
                <div className="text-[10px] text-white/30 mt-0.5 leading-relaxed">{tab.sub}</div>
              </div>
            </button>
          ))}
        </div>

        {/* Active tab label */}
        <div className="flex items-center gap-2 mb-5">
          <div style={{ color: active.color }}>{active.icon}</div>
          <span className="text-xs font-mono uppercase tracking-widest" style={{ color: active.color }}>{active.label}</span>
          <div className="flex-1 h-px bg-white/5" />
        </div>

        {/* Demo panel */}
        <AnimatePresence mode="wait">
          <motion.div key={activeTab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.15 }}>
            {activeTab === "pc"      && <PcSecurityDemo />}
            {activeTab === "network" && <HomeNetworkDemo />}
            {activeTab === "pi"      && <PiStackDemo />}
          </motion.div>
        </AnimatePresence>

        {/* Footer note */}
        <div className="mt-10 pt-6 border-t border-white/5 text-center">
          <div className="text-[11px] font-mono text-white/20 space-y-1">
            <div>Guardian Posse™ · Kojie Hub Demo Station · AI Governance at RTOS Speed</div>
            <div>PCM^RTOS · VeriGate · ARCS · CRTA · All receipts chain-anchored · Air-gap ready</div>
          </div>
        </div>

      </div>
    </div>
  );
}
