/**
 * GP SovereignPi — Live Demo Dashboard
 *
 * Full-screen booth display showing real-time codec compression telemetry.
 * Works with the built-in simulation (no Pi required) or live Pi ingest.
 *
 * Route: /demo-live
 */
import { useEffect, useRef, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Activity, Cpu, Wifi, Shield, DollarSign,
  Play, Square, RotateCcw, Maximize2, Minimize2,
  ChevronRight, Settings, X, Radio,
} from "lucide-react";
import { getApiBase } from "../lib/api";
import { ClusterAdminReport } from "../components/ClusterAdminReport";

const BASE = getApiBase();

// ── Types ────────────────────────────────────────────────────────────────────

interface Receipt {
  hash:    string;
  ts:      string;
  bytesIn: number;
  bytesOut:number;
  ratio:   number;
  seq:     number;
}

interface PiNode {
  nodeId:        string;
  nodeLabel:     string;
  domain:        string;
  ip:            string;
  firstSeen:     string;
  lastSeen:      string;
  announceCount: number;
  ageSeconds:    number;
  status:        "live" | "recent";
}

interface TelemetrySnap {
  running:       boolean;
  elapsedSec:    number;
  bytesIn:       number;
  bytesOut:      number;
  bytesSaved:    number;
  ratio:         number;
  packetsTotal:  number;
  mbpsIn:        number;
  mbpsOut:       number;
  savings: {
    perHour: number;
    perDay:  number;
    perYear: number;
  };
  recentReceipts: Receipt[];
  config: {
    wanCostPerGb: number;
    nodeLabel:    string;
    nodeId:       string;
    mode:         string;
  };
  piNodes?: PiNode[];
}

// ── Formatters ────────────────────────────────────────────────────────────────

function fmtBytes(b: number): string {
  if (b < 1024)        return `${b} B`;
  if (b < 1048576)     return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1073741824)  return `${(b / 1048576).toFixed(2)} MB`;
  return `${(b / 1073741824).toFixed(3)} GB`;
}

function fmtDollars(d: number): string {
  if (d < 0.01) return `<$0.01`;
  if (d < 1)    return `$${d.toFixed(3)}`;
  if (d < 1000) return `$${d.toFixed(2)}`;
  return `$${d.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

function fmtElapsed(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function shortHash(h: string): string {
  return `${h.slice(0, 6)}…${h.slice(-4)}`;
}

// ── Animated counter ──────────────────────────────────────────────────────────

function AnimatedNumber({ value, formatter }: { value: number; formatter: (v: number) => string }) {
  const [display, setDisplay] = useState(value);
  const prev = useRef(value);

  useEffect(() => {
    const start = prev.current;
    const end   = value;
    const dur   = 600;
    const t0    = performance.now();
    let raf: number;
    function tick(now: number) {
      const progress = Math.min((now - t0) / dur, 1);
      const eased    = 1 - Math.pow(1 - progress, 3); // ease-out cubic
      setDisplay(start + (end - start) * eased);
      if (progress < 1) raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    prev.current = end;
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return <>{formatter(display)}</>;
}

// ── Ratio gauge ───────────────────────────────────────────────────────────────

function RatioGauge({ ratio }: { ratio: number }) {
  // Arc from 220° to -40° (260° sweep), 1× = empty, 5× = full
  const minR = 1, maxR = 5;
  const clamp = Math.min(Math.max(ratio, minR), maxR);
  const pct   = (clamp - minR) / (maxR - minR);
  const sweep  = 260;
  const startAngle = 220;
  const angle  = startAngle - pct * sweep;

  const r = 52;
  const cx = 64, cy = 64;
  const toXY = (deg: number) => ({
    x: cx + r * Math.cos((deg * Math.PI) / 180),
    y: cy + r * Math.sin((deg * Math.PI) / 180),
  });

  // arc path
  const start = toXY(startAngle);
  const end   = toXY(angle);
  const large = pct > 0.5 ? 1 : 0;
  const arcPath = `M ${start.x} ${start.y} A ${r} ${r} 0 ${large} 0 ${end.x} ${end.y}`;

  const color = ratio < 2 ? "#f59e0b" : ratio < 3 ? "#22d3ee" : "#10b981";

  return (
    <svg width={128} height={128} viewBox="0 0 128 128">
      {/* Background arc track */}
      <path
        d={`M ${toXY(startAngle).x} ${toXY(startAngle).y} A ${r} ${r} 0 1 0 ${toXY(startAngle - sweep).x} ${toXY(startAngle - sweep).y}`}
        fill="none" stroke="#1e293b" strokeWidth={10} strokeLinecap="round"
      />
      {/* Value arc */}
      {ratio > 1 && (
        <motion.path
          d={arcPath}
          fill="none"
          stroke={color}
          strokeWidth={10}
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
        />
      )}
      {/* Center text */}
      <text x={cx} y={cy - 6} textAnchor="middle" fill={color} fontSize="22" fontWeight="bold" fontFamily="monospace">
        {ratio > 0 ? ratio.toFixed(1) : "—"}
      </text>
      <text x={cx} y={cy + 12} textAnchor="middle" fill="#64748b" fontSize="9" fontFamily="sans-serif">
        COMPRESSION
      </text>
      <text x={cx} y={cy + 22} textAnchor="middle" fill="#64748b" fontSize="9" fontFamily="sans-serif">
        RATIO
      </text>
    </svg>
  );
}

// ── Network topology diagram ──────────────────────────────────────────────────

function TopologyDiagram({ running, nodeLabel, nodeId }: { running: boolean; nodeLabel: string; nodeId: string }) {
  return (
    <div className="flex items-center gap-3 select-none">
      {/* Hub */}
      <div className="flex flex-col items-center gap-1">
        <div className="w-12 h-12 rounded-xl bg-slate-700 border border-slate-600 flex items-center justify-center">
          <Cpu className="w-6 h-6 text-amber-400" />
        </div>
        <span className="text-[9px] text-slate-400 font-mono uppercase tracking-wide">Hub</span>
        <span className="text-[8px] text-amber-400 font-mono">MacBook Pro</span>
      </div>

      {/* Animated data flow */}
      <div className="flex flex-col items-center gap-1 w-20">
        <div className="relative w-full h-4 flex items-center">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full h-[1px] bg-slate-700" />
          </div>
          <AnimatePresence>
            {running && (
              <motion.div
                key="particle1"
                className="absolute w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_6px_#10b981]"
                initial={{ left: "0%" }}
                animate={{ left: "100%" }}
                transition={{ duration: 0.8, repeat: Infinity, ease: "linear" }}
              />
            )}
          </AnimatePresence>
        </div>
        <div className="relative w-full h-4 flex items-center">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full h-[1px] bg-slate-700" />
          </div>
          <AnimatePresence>
            {running && (
              <motion.div
                key="particle2"
                className="absolute w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_4px_#22d3ee]"
                initial={{ left: "100%" }}
                animate={{ left: "0%" }}
                transition={{ duration: 1.2, repeat: Infinity, ease: "linear", delay: 0.4 }}
              />
            )}
          </AnimatePresence>
        </div>
        <span className="text-[8px] text-slate-600 font-mono">Ethernet / LAN</span>
      </div>

      {/* Pi node */}
      <div className="flex flex-col items-center gap-1">
        <div className={`w-12 h-12 rounded-xl border flex items-center justify-center transition-colors duration-500 ${running ? "bg-emerald-900/40 border-emerald-600" : "bg-slate-700 border-slate-600"}`}>
          <Wifi className={`w-6 h-6 transition-colors duration-500 ${running ? "text-emerald-400" : "text-slate-500"}`} />
        </div>
        <span className="text-[9px] text-slate-400 font-mono uppercase tracking-wide">{nodeLabel}</span>
        <span className="text-[8px] text-slate-500 font-mono">{nodeId}</span>
      </div>
    </div>
  );
}

// ── Settings panel ────────────────────────────────────────────────────────────

interface SettingsPanelProps {
  costPerGb:     number;
  setCostPerGb:  (v: number) => void;
  mode:          "simulation" | "live";
  setMode:       (v: "simulation" | "live") => void;
  nodeLabel:     string;
  setNodeLabel:  (v: string) => void;
  onClose:       () => void;
  onApply:       () => void;
}

function SettingsPanel({ costPerGb, setCostPerGb, mode, setMode, nodeLabel, setNodeLabel, onClose, onApply }: SettingsPanelProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      className="absolute top-14 right-4 z-50 w-72 bg-slate-800 border border-slate-600 rounded-xl shadow-2xl p-4 flex flex-col gap-4"
    >
      <div className="flex items-center justify-between">
        <span className="text-sm font-bold text-slate-200">Demo Settings</span>
        <button onClick={onClose} className="text-slate-500 hover:text-slate-300"><X className="w-4 h-4" /></button>
      </div>

      <div className="flex flex-col gap-2">
        <label className="text-xs text-slate-400 font-semibold uppercase tracking-wide">WAN Cost ($/GB)</label>
        <input
          type="number" step="0.01" min="0.01" value={costPerGb}
          onChange={e => setCostPerGb(Number(e.target.value))}
          className="bg-slate-900 border border-slate-600 rounded px-3 py-1.5 text-sm text-slate-200 font-mono"
        />
        <p className="text-[10px] text-slate-500">AWS egress: $0.09 · Azure: $0.087 · GCP: $0.08</p>
      </div>

      <div className="flex flex-col gap-2">
        <label className="text-xs text-slate-400 font-semibold uppercase tracking-wide">Node Label</label>
        <input
          type="text" value={nodeLabel}
          onChange={e => setNodeLabel(e.target.value)}
          className="bg-slate-900 border border-slate-600 rounded px-3 py-1.5 text-sm text-slate-200 font-mono"
        />
      </div>

      <div className="flex flex-col gap-2">
        <label className="text-xs text-slate-400 font-semibold uppercase tracking-wide">Data Source</label>
        <div className="flex gap-2">
          {(["simulation", "live"] as const).map(m => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`flex-1 py-1.5 rounded text-xs font-semibold transition-colors ${mode === m ? "bg-amber-600 text-white" : "bg-slate-700 text-slate-400 hover:text-slate-200"}`}
            >
              {m === "simulation" ? "Simulation" : "Live Pi"}
            </button>
          ))}
        </div>
        {mode === "live" && (
          <p className="text-[10px] text-slate-500 font-mono">
            Pi → POST {BASE}/api/demo-live/ingest
          </p>
        )}
      </div>

      <button
        onClick={onApply}
        className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold transition-colors"
      >
        Apply & Restart
      </button>
    </motion.div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function DemoLivePage() {
  const [snap, setSnap]           = useState<TelemetrySnap | null>(null);
  const [connected, setConnected] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const evtRef = useRef<EventSource | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Settings state
  const [costPerGb, setCostPerGb]     = useState(0.09);
  const [mode, setMode]               = useState<"simulation" | "live">("simulation");
  const [nodeLabel, setNodeLabel]     = useState("SovereignPi-Node-01");
  const [piNodes, setPiNodes]         = useState<PiNode[]>([]);
  const [piFlash, setPiFlash]         = useState<string | null>(null);

  // ── SSE connection ─────────────────────────────────────────────────────────
  useEffect(() => {
    const es = new EventSource(`${BASE}/api/demo-live/stream`);
    evtRef.current = es;
    es.onopen    = () => setConnected(true);
    es.onerror   = () => setConnected(false);
    es.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data) as TelemetrySnap & { type?: string; piNodes?: PiNode[]; nodeLabel?: string; isNew?: boolean; autoStarted?: boolean };
        if (data.type === "control") return;
        if (data.type === "pi-connected") {
          if (data.piNodes) setPiNodes(data.piNodes);
          if (data.isNew) {
            setPiFlash(data.nodeLabel ?? "Pi");
            setTimeout(() => setPiFlash(null), 4000);
          }
          if (data.autoStarted) setMode("live");
          return;
        }
        if (data.piNodes) setPiNodes(data.piNodes);
        setSnap(data);
      } catch { /* ignore */ }
    };
    return () => { es.close(); };
  }, []);

  // ── Controls ───────────────────────────────────────────────────────────────
  const call = useCallback(async (path: string, method = "POST", body?: object) => {
    await fetch(`${BASE}/api/demo-live/${path}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
  }, []);

  const handleStart = () => call("start", "POST", { wanCostPerGb: costPerGb, nodeLabel, mode });
  const handleStop  = () => call("stop");
  const handleReset = () => call("reset", "DELETE");
  const handleApplySettings = () => {
    setShowSettings(false);
    call("reset", "DELETE").then(() =>
      call("start", "POST", { wanCostPerGb: costPerGb, nodeLabel, mode })
    );
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen();
      setFullscreen(true);
    } else {
      document.exitFullscreen();
      setFullscreen(false);
    }
  };

  const running = snap?.running ?? false;
  const ratio   = snap?.ratio ?? 0;

  return (
    <div
      ref={containerRef}
      className="min-h-screen bg-[#08111e] text-white flex flex-col select-none overflow-hidden"
    >
      <ClusterAdminReport
        pageTitle="Live Demo Dashboard"
        getData={() => [
          { title: "Live Demo Dashboard Summary", rows: [
            { label: "Mode", value: mode },
            { label: "SSE Connected", value: connected },
            { label: "Pi Nodes", value: (piNodes ?? []).length },
            { label: "Node Label", value: nodeLabel || "—" },
            { label: "Bytes In", value: (snap as any)?.bytesIn ?? 0 },
            { label: "Bytes Out", value: (snap as any)?.bytesOut ?? 0 },
            { label: "Compression Ratio", value: (snap as any)?.ratio ?? "—" },
            { label: "Total Packets", value: (snap as any)?.packetsTotal ?? 0 },
          ]},
        ]}
      />
      {/* ── Header bar ─────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between px-6 py-3 bg-slate-900/80 border-b border-slate-800 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <img src="/gp-logo.png" className="h-6 w-6 rounded" alt="" onError={e => { (e.target as HTMLImageElement).style.display = "none"; }} />
            <span className="text-sm font-black uppercase tracking-widest text-amber-400">Guardian Posse™</span>
          </div>
          <span className="text-slate-600">·</span>
          <span className="text-sm font-bold text-slate-300">SovereignPi Live Demo</span>
        </div>

        <div className="flex items-center gap-4">
          {/* Connection indicator */}
          <div className="flex items-center gap-1.5">
            <motion.div
              className={`w-2 h-2 rounded-full ${connected ? "bg-emerald-400" : "bg-slate-600"}`}
              animate={connected ? { opacity: [1, 0.4, 1] } : {}}
              transition={{ duration: 1.5, repeat: Infinity }}
            />
            <span className="text-xs text-slate-500">{connected ? "Connected" : "Connecting…"}</span>
          </div>

          {snap?.elapsedSec ? (
            <span className="text-xs font-mono text-slate-500">{fmtElapsed(snap.elapsedSec)}</span>
          ) : null}

          {/* Controls */}
          <div className="flex items-center gap-2">
            {!running ? (
              <button onClick={handleStart}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors">
                <Play className="w-3 h-3" /> Start
              </button>
            ) : (
              <button onClick={handleStop}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold transition-colors">
                <Square className="w-3 h-3" /> Pause
              </button>
            )}
            <button onClick={handleReset}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition-colors">
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => setShowSettings(s => !s)}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition-colors">
              <Settings className="w-3.5 h-3.5" />
            </button>
            <button onClick={toggleFullscreen}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition-colors">
              {fullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Settings panel */}
      <div className="relative">
        <AnimatePresence>
          {showSettings && (
            <SettingsPanel
              costPerGb={costPerGb} setCostPerGb={setCostPerGb}
              mode={mode} setMode={setMode}
              nodeLabel={nodeLabel} setNodeLabel={setNodeLabel}
              onClose={() => setShowSettings(false)}
              onApply={handleApplySettings}
            />
          )}
        </AnimatePresence>
      </div>

      {/* ── Main grid ──────────────────────────────────────────────────── */}
      <div className="flex-1 grid grid-cols-[260px_1fr_280px] gap-0 overflow-hidden">

        {/* LEFT — Topology + node status */}
        <div className="flex flex-col gap-4 p-5 border-r border-slate-800">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500 mb-3">Network Topology</p>
            <TopologyDiagram
              running={running}
              nodeLabel={snap?.config.nodeLabel ?? nodeLabel}
              nodeId={snap?.config.nodeId ?? "demo-node-01"}
            />
          </div>

          <div className="border-t border-slate-800 pt-4 flex flex-col gap-3">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Node Status</p>

            <div className="flex flex-col gap-2">
              {[
                { label: "Hub", value: "MacBook Pro (M-series)", color: "text-amber-400" },
                { label: "Node", value: snap?.config.nodeLabel ?? nodeLabel, color: "text-emerald-400" },
                { label: "Mode", value: snap?.config.mode ?? mode, color: "text-cyan-400" },
                { label: "Packets", value: (snap?.packetsTotal ?? 0).toLocaleString(), color: "text-slate-300" },
              ].map(row => (
                <div key={row.label} className="flex justify-between items-center">
                  <span className="text-xs text-slate-500">{row.label}</span>
                  <span className={`text-xs font-mono font-semibold ${row.color}`}>{row.value}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-800 pt-4 flex flex-col gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Throughput</p>
            <div className="flex justify-between items-center">
              <span className="text-xs text-slate-500">In</span>
              <span className="text-xs font-mono text-slate-300">{snap?.mbpsIn ?? 0} Mbps</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-xs text-slate-500">Out</span>
              <span className="text-xs font-mono text-cyan-400">{snap?.mbpsOut ?? 0} Mbps</span>
            </div>
          </div>

          {/* Pi Discovery Panel */}
          <div className="border-t border-slate-800 pt-4 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Discovered Nodes</p>
              <AnimatePresence>
                {piFlash && (
                  <motion.span
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    className="text-[9px] font-bold text-emerald-400 bg-emerald-900/40 px-1.5 py-0.5 rounded"
                  >
                    JOINED
                  </motion.span>
                )}
              </AnimatePresence>
            </div>

            {piNodes.length === 0 ? (
              <div className="flex items-center gap-2 py-2">
                <motion.div
                  className="w-1.5 h-1.5 rounded-full bg-slate-600"
                  animate={{ opacity: [1, 0.3, 1] }}
                  transition={{ duration: 2, repeat: Infinity }}
                />
                <span className="text-[10px] text-slate-600 italic">Waiting for Pi…</span>
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                {piNodes.map(n => {
                  const isLive   = n.status === "live";
                  const dotColor = isLive ? "bg-emerald-400" : "bg-amber-400";
                  const labelColor = isLive ? "text-emerald-300" : "text-amber-300";
                  const badge = isLive
                    ? <span className="text-[8px] font-bold text-emerald-400 bg-emerald-900/50 px-1 py-0.5 rounded leading-none">LIVE</span>
                    : <span className="text-[8px] font-bold text-amber-400 bg-amber-900/40 px-1 py-0.5 rounded leading-none">RECENT</span>;
                  return (
                    <div key={n.nodeId} className="flex items-center gap-2">
                      <motion.div
                        className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${dotColor}`}
                        animate={{ opacity: isLive ? [1, 0.4, 1] : [1, 0.6, 1] }}
                        transition={{ duration: isLive ? 1.2 : 2.4, repeat: Infinity }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className={`text-[10px] font-mono truncate ${labelColor}`}>{n.nodeLabel}</p>
                          {badge}
                        </div>
                        <p className="text-[9px] text-slate-600 font-mono">{n.ip} · #{n.announceCount} · {n.ageSeconds}s ago</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-auto border-t border-slate-800 pt-4">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500 mb-2">Announce URL (Pi)</p>
            <code className="text-[9px] text-slate-500 font-mono break-all leading-relaxed">
              POST {BASE}/api/demo-live/pi-announce
            </code>
          </div>
        </div>

        {/* CENTER — Hero metrics */}
        <div className="flex flex-col items-center justify-center gap-8 p-8">

          {/* LIVE badge */}
          <AnimatePresence>
            {running && (
              <motion.div
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                className="flex items-center gap-2 px-4 py-1 rounded-full border border-emerald-600/40 bg-emerald-900/20"
              >
                <motion.div
                  className="w-2 h-2 rounded-full bg-emerald-400"
                  animate={{ opacity: [1, 0.3, 1] }}
                  transition={{ duration: 1, repeat: Infinity }}
                />
                <span className="text-xs font-bold text-emerald-400 uppercase tracking-widest">Live</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Ratio gauge — hero element */}
          <div className="flex flex-col items-center gap-2">
            <RatioGauge ratio={ratio} />
            <p className="text-xs text-slate-500 uppercase tracking-widest">Codec Compression</p>
          </div>

          {/* Bytes in / out */}
          <div className="grid grid-cols-3 w-full max-w-lg">
            <div className="flex flex-col items-center gap-1">
              <span className="text-[10px] text-slate-500 uppercase tracking-wider">Bytes In</span>
              <span className="text-2xl font-black font-mono text-white tabular-nums">
                <AnimatedNumber value={snap?.bytesIn ?? 0} formatter={fmtBytes} />
              </span>
              <span className="text-[10px] text-slate-600">raw</span>
            </div>

            <div className="flex flex-col items-center justify-center gap-1">
              <ChevronRight className="w-6 h-6 text-slate-600" />
              <span className="text-[9px] text-slate-600 font-mono">NUCLEUS<br />CODEC</span>
            </div>

            <div className="flex flex-col items-center gap-1">
              <span className="text-[10px] text-slate-500 uppercase tracking-wider">Bytes Out</span>
              <span className="text-2xl font-black font-mono text-cyan-400 tabular-nums">
                <AnimatedNumber value={snap?.bytesOut ?? 0} formatter={fmtBytes} />
              </span>
              <span className="text-[10px] text-cyan-700">compressed</span>
            </div>
          </div>

          {/* Bandwidth saved — large highlight */}
          <div className="flex flex-col items-center gap-1 py-4 px-8 rounded-2xl bg-emerald-900/20 border border-emerald-700/30">
            <span className="text-[10px] font-semibold uppercase tracking-widest text-emerald-500">Bandwidth Saved</span>
            <span className="text-4xl font-black font-mono text-emerald-400 tabular-nums">
              <AnimatedNumber value={snap?.bytesSaved ?? 0} formatter={fmtBytes} />
            </span>
            <span className="text-[10px] text-emerald-700">not transmitted</span>
          </div>

          {/* Mode indicator */}
          <p className="text-[10px] text-slate-600 font-mono uppercase tracking-widest">
            {snap?.config.mode === "live" ? "● Live Pi telemetry" : "◎ Simulation mode — plug in a Pi to go live"}
          </p>
        </div>

        {/* RIGHT — Savings + Receipt feed */}
        <div className="flex flex-col gap-0 border-l border-slate-800 overflow-hidden">

          {/* Cost savings panel */}
          <div className="p-5 border-b border-slate-800 flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-amber-400" />
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Cost Savings</p>
              <span className="text-[9px] text-slate-600 font-mono ml-auto">${snap?.config.wanCostPerGb ?? costPerGb}/GB</span>
            </div>

            {[
              { label: "Per Hour",  value: snap?.savings.perHour ?? 0, color: "text-amber-300" },
              { label: "Per Day",   value: snap?.savings.perDay  ?? 0, color: "text-amber-400" },
              { label: "Per Year",  value: snap?.savings.perYear ?? 0, color: "text-amber-500" },
            ].map(row => (
              <div key={row.label} className="flex justify-between items-baseline">
                <span className="text-xs text-slate-500">{row.label}</span>
                <span className={`text-lg font-black font-mono tabular-nums ${row.color}`}>
                  <AnimatedNumber value={row.value} formatter={fmtDollars} />
                </span>
              </div>
            ))}

            <div className="border-t border-slate-800 pt-3">
              <div className="flex justify-between items-center">
                <span className="text-[10px] text-slate-600">Pi hardware cost</span>
                <span className="text-xs font-mono text-slate-500">~$80</span>
              </div>
              {(snap?.savings.perYear ?? 0) > 80 && (
                <motion.div
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-2 text-[10px] text-emerald-400 font-semibold"
                >
                  ✓ ROI achieved in {Math.ceil(80 / ((snap?.savings.perDay ?? 0.001))) || "—"} days
                </motion.div>
              )}
            </div>
          </div>

          {/* CRTA receipt feed */}
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="flex items-center gap-2 px-5 py-3 border-b border-slate-800">
              <Shield className="w-4 h-4 text-violet-400" />
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">CRTA Proof Feed</p>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-2 flex flex-col gap-2">
              <AnimatePresence mode="popLayout">
                {(snap?.recentReceipts ?? []).map((r) => (
                  <motion.div
                    key={r.seq}
                    layout
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    transition={{ duration: 0.25 }}
                    className="flex flex-col gap-0.5 p-2 rounded-lg bg-slate-800/60 border border-slate-700/50"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[9px] font-mono text-emerald-400 flex items-center gap-1">
                        <Activity className="w-2.5 h-2.5" /> #{r.seq}
                      </span>
                      <span className="text-[9px] font-mono text-slate-500">{r.ratio.toFixed(2)}×</span>
                    </div>
                    <code className="text-[9px] font-mono text-violet-300 break-all">
                      {shortHash(r.hash)}
                    </code>
                    <div className="flex justify-between">
                      <span className="text-[8px] text-slate-600 font-mono">{fmtBytes(r.bytesIn)} → {fmtBytes(r.bytesOut)}</span>
                      <span className="text-[8px] text-slate-400 font-mono">{new Date(r.ts).toLocaleTimeString()}</span>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>

              {(!snap?.recentReceipts?.length) && (
                <div className="flex flex-col items-center justify-center h-full gap-2 py-8">
                  <Shield className="w-8 h-8 text-slate-400" />
                  <p className="text-xs text-slate-600 text-center">Press Start to begin<br />generating proof receipts</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Footer bar ─────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between px-6 py-2 bg-slate-900/60 border-t border-slate-800">
        <span className="text-[10px] text-slate-600 font-mono">
          GP-#1847–#1853 · SovereignPi Series · {snap?.config.nodeLabel ?? nodeLabel}
        </span>
        <span className="text-[10px] text-slate-600 font-mono">
          NKSCV-CR · CRTA chain depth: {snap?.packetsTotal ?? 0}
        </span>
      </div>
    </div>
  );
}
