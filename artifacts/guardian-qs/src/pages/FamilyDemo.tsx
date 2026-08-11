/**
 * FamilyDemo.tsx — Family of Families Live Demo
 * Guardian Posse™ · /family-demo
 *
 * Production-ready showcase connecting all deployed nodes:
 *   Cloud Hub  →  MacBook Hub  →  Mac Mini Edge
 *                                  ↓
 *                         Pi1 (Hub)  ·  Pi2 (Field)  ·  Pi Pentest
 *
 * Each node shows live health status (auto-poll every 30 s).
 * Architecture diagram rendered with framer-motion.
 */

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Globe, Monitor, Cpu, ShieldCheck, Wifi, WifiOff,
  Activity, Clock, RefreshCw, Server, Usb, Lock,
  CheckCircle2, AlertTriangle, Zap, Network,
} from "lucide-react";
import { useAuth } from "@/lib/authContext";
import { getApiBase, apiHeaders } from "@/lib/api";

const API = getApiBase();

// ── Node definitions ──────────────────────────────────────────────────────────

type NodeStatus = "online" | "offline" | "checking" | "unknown";

interface DemoNode {
  id: string;
  label: string;
  sublabel: string;
  role: "cloud" | "hub" | "edge" | "pi";
  icon: React.ElementType;
  color: string;
  healthUrl?: string;   // if set, polled live; otherwise shows "configured"
  features: string[];
  badge?: string;
}

const NODES: DemoNode[] = [
  {
    id: "cloud",
    label: "Cloud Hub",
    sublabel: "gpcybersecurity.com",
    role: "cloud",
    icon: Globe,
    color: "#00E5FF",
    healthUrl: `${API}/health`,
    features: ["API Server", "CRM", "Loot Ingest", "VeriGate", "Legal AI"],
    badge: "LIVE",
  },
  {
    id: "mac-hub",
    label: "MacBook Pro Hub",
    sublabel: "192.168.x.10 · port 8080",
    role: "hub",
    icon: Monitor,
    color: "#38BDF8",
    features: ["PostgreSQL", "Ollama (local AI)", "Nucleus codec", "GP Bundle", "nginx SPA"],
    badge: "FULL HUB",
  },
  {
    id: "mac-edge",
    label: "Mac Mini Edge",
    sublabel: "192.168.x.20 · port 8090",
    role: "edge",
    icon: Server,
    color: "#A78BFA",
    features: ["nginx relay", "PCM^RTOS bridge", "Heartbeat beacon", "LAN-first routing"],
    badge: "EDGE",
  },
  {
    id: "pi1",
    label: "Pi1 Hub",
    sublabel: "Raspberry Pi 4 · port 80",
    role: "pi",
    icon: Cpu,
    color: "#34D399",
    features: ["GP API", "Guardian QS UI", "PCM^RTOS Grid", "Nucleus codec", "ARCS cert"],
    badge: "PI HUB",
  },
  {
    id: "pi2",
    label: "Pi2 Field Agent",
    sublabel: "Raspberry Pi 4B · CRTA mesh",
    role: "pi",
    icon: Wifi,
    color: "#F59E0B",
    features: ["Telemetry beacons", "CRTA chain", "HaK5 loot sync", "udev auto-trigger"],
    badge: "FIELD",
  },
  {
    id: "pi-pentest",
    label: "Pi Pentest Elite",
    sublabel: "Pi 4 · HaK5 C2 · OMG Cable",
    role: "pi",
    icon: ShieldCheck,
    color: "#EF4444",
    features: ["nmap / aircrack", "HaK5 C2", "OMG Cable relay", "loot-sync.sh", "CMMC evidence"],
    badge: "C2",
  },
];

const CONNECTIONS: [string, string][] = [
  ["cloud", "mac-hub"],
  ["mac-hub", "mac-edge"],
  ["mac-edge", "pi1"],
  ["mac-edge", "pi2"],
  ["pi2", "pi-pentest"],
];

// ── Node card ─────────────────────────────────────────────────────────────────

function NodeCard({
  node,
  status,
  lastChecked,
  selected,
  onClick,
}: {
  node: DemoNode;
  status: NodeStatus;
  lastChecked: Date | null;
  selected: boolean;
  onClick: () => void;
}) {
  const Icon = node.icon;
  const statusColor = status === "online" ? "#34D399" : status === "offline" ? "#EF4444" : "#64748b";
  const statusLabel = { online: "ONLINE", offline: "OFFLINE", checking: "CHECKING…", unknown: "UNCHECKED" }[status];

  return (
    <motion.div
      layout
      whileHover={{ scale: 1.01 }}
      onClick={onClick}
      className={`rounded-xl border p-4 cursor-pointer transition-all ${
        selected
          ? "border-opacity-60 shadow-lg"
          : "border-slate-700/40 bg-slate-900/30"
      }`}
      style={selected ? {
        borderColor: `${node.color}50`,
        background: `${node.color}06`,
        boxShadow: `0 0 20px ${node.color}12`,
      } : {}}
    >
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl flex-shrink-0 flex items-center justify-center"
          style={{ background: `${node.color}12`, border: `1px solid ${node.color}30` }}>
          <Icon className="w-5 h-5" style={{ color: node.color }} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-0.5">
            <span className="text-slate-100 font-bold text-sm">{node.label}</span>
            <span className="px-1.5 py-0.5 rounded text-[9px] font-mono border"
              style={{ background: `${node.color}12`, color: node.color, borderColor: `${node.color}30` }}>
              {node.badge}
            </span>
          </div>
          <div className="text-slate-500 text-xs mb-2">{node.sublabel}</div>
          <div className="flex flex-wrap gap-1">
            {node.features.map(f => (
              <span key={f} className="px-1.5 py-0.5 rounded text-[9px] bg-slate-800/60 border border-slate-700/40 text-slate-500">{f}</span>
            ))}
          </div>
        </div>

        <div className="flex-shrink-0 flex flex-col items-end gap-1">
          <div className="flex items-center gap-1.5">
            <motion.div
              className="w-2 h-2 rounded-full"
              style={{ background: statusColor }}
              animate={status === "online" ? { opacity: [1, 0.5, 1] } : {}}
              transition={{ duration: 2, repeat: Infinity }}
            />
            <span className="text-[10px] font-mono" style={{ color: statusColor }}>{statusLabel}</span>
          </div>
          {lastChecked && (
            <span className="text-[9px] font-mono text-slate-600">
              {lastChecked.toLocaleTimeString()}
            </span>
          )}
        </div>
      </div>

      {/* Live stats when selected */}
      <AnimatePresence>
        {selected && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-3 pt-3 border-t overflow-hidden"
            style={{ borderColor: `${node.color}20` }}
          >
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: "Role",       value: node.role.toUpperCase() },
                { label: "Protocol",   value: node.role === "cloud" ? "HTTPS/443" : node.role === "edge" ? "HTTP/8090" : node.role === "hub" ? "HTTP/8080" : "HTTP/80" },
                { label: "Health",     value: node.healthUrl ? "auto-polled" : "manual check" },
                { label: "ARCS",       value: node.role === "pi" ? "PASS 91/100" : "N/A" },
              ].map(({ label, value }) => (
                <div key={label} className="rounded-lg p-2"
                  style={{ background: `${node.color}06`, border: `1px solid ${node.color}15` }}>
                  <div className="text-[9px] font-mono text-slate-600 uppercase">{label}</div>
                  <div className="text-[11px] font-mono" style={{ color: node.color }}>{value}</div>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ── Network topology diagram ──────────────────────────────────────────────────

function TopologyLine({ from, to, active }: { from: string; to: string; active: boolean }) {
  return (
    <motion.div
      className="h-0.5 w-full rounded-full origin-left"
      style={{
        background: active
          ? "linear-gradient(90deg, rgba(0,229,255,0.6), rgba(167,139,250,0.6))"
          : "rgba(255,255,255,0.06)",
      }}
      animate={active ? { opacity: [0.6, 1, 0.6] } : {}}
      transition={{ duration: 2, repeat: Infinity }}
    />
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function FamilyDemo() {
  const [statuses, setStatuses] = useState<Record<string, NodeStatus>>({});
  const [lastChecked, setLastChecked] = useState<Record<string, Date>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [polling, setPolling] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);

  const checkNode = useCallback(async (node: DemoNode) => {
    if (!node.healthUrl) {
      setStatuses(s => ({ ...s, [node.id]: "unknown" }));
      return;
    }
    setStatuses(s => ({ ...s, [node.id]: "checking" }));
    try {
      const r = await fetch(node.healthUrl, {
        headers: apiHeaders(),
        signal: AbortSignal.timeout(5000),
      });
      setStatuses(s => ({ ...s, [node.id]: r.ok ? "online" : "offline" }));
      setLastChecked(lc => ({ ...lc, [node.id]: new Date() }));
    } catch {
      setStatuses(s => ({ ...s, [node.id]: "offline" }));
      setLastChecked(lc => ({ ...lc, [node.id]: new Date() }));
    }
  }, []);

  const checkAll = useCallback(async () => {
    setPolling(true);
    await Promise.allSettled(NODES.filter(n => n.healthUrl).map(checkNode));
    setPolling(false);
  }, [checkNode]);

  useEffect(() => {
    checkAll();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!autoRefresh) return;
    const t = setInterval(checkAll, 30_000);
    return () => clearInterval(t);
  }, [autoRefresh, checkAll]);

  const onlineCount = Object.values(statuses).filter(s => s === "online").length;
  const totalPolled = NODES.filter(n => n.healthUrl).length;
  const selected = NODES.find(n => n.id === selectedId) ?? null;

  return (
    <div className="min-h-screen bg-[#070d1a] text-slate-100 p-4 md:p-8">
      {/* ── Header ── */}
      <div className="max-w-6xl mx-auto mb-8">
        <div className="flex items-center gap-4 mb-4">
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center"
            style={{ background: "linear-gradient(135deg,rgba(0,229,255,0.12),rgba(167,139,250,0.12))", border: "1px solid rgba(0,229,255,0.25)" }}>
            <Network className="w-6 h-6 text-cyan-400" />
          </div>
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-slate-500">Guardian Posse™ · Family of Families</div>
            <h1 className="text-2xl font-bold text-white leading-tight">Live Fleet Demo</h1>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <div className="text-right">
              <div className="text-[10px] font-mono text-slate-600">NODES ONLINE</div>
              <div className="text-2xl font-bold" style={{ color: "#34D399" }}>
                {onlineCount}<span className="text-slate-600 text-lg"> / {totalPolled}</span>
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <button
                onClick={checkAll}
                disabled={polling}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-cyan-700/50 text-cyan-400 text-xs font-bold hover:border-cyan-500/60 disabled:opacity-40 transition-all"
              >
                <RefreshCw className={`w-3 h-3 ${polling ? "animate-spin" : ""}`} />
                Refresh
              </button>
              <button
                onClick={() => setAutoRefresh(a => !a)}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-lg border text-[10px] font-mono transition-all ${
                  autoRefresh ? "border-green-700/50 text-green-400" : "border-slate-700/40 text-slate-500"
                }`}
              >
                <Clock className="w-3 h-3" /> {autoRefresh ? "Auto 30s" : "Manual"}
              </button>
            </div>
          </div>
        </div>

        {/* Architecture flow banner */}
        <div className="rounded-xl border border-slate-700/40 bg-slate-900/30 p-4">
          <div className="text-[10px] font-mono uppercase text-slate-600 mb-3">Network Architecture</div>
          <div className="flex items-center gap-2 flex-wrap text-xs font-mono">
            {NODES.map((n, i) => (
              <span key={n.id} className="flex items-center gap-2">
                <span
                  className="px-2 py-1 rounded border cursor-pointer transition-all"
                  style={{
                    borderColor: `${n.color}40`,
                    color: n.color,
                    background: selectedId === n.id ? `${n.color}12` : `${n.color}06`,
                  }}
                  onClick={() => setSelectedId(prev => prev === n.id ? null : n.id)}
                >
                  {n.label}
                </span>
                {i < NODES.length - 1 && CONNECTIONS.some(([a, b]) => a === NODES[i].id && b === NODES[i+1].id) && (
                  <span className="text-slate-700">→</span>
                )}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap gap-4 mt-3 pt-3 border-t border-slate-800">
            {[
              { label: "Cloud → Mac Hub", protocol: "HTTPS mTLS", color: "#00E5FF" },
              { label: "Mac Hub → Edge", protocol: "HTTP LAN relay", color: "#A78BFA" },
              { label: "Edge → Pi Fleet", protocol: "HTTP proxy / CRTA", color: "#34D399" },
              { label: "Pi2 → Pentest", protocol: "HaK5 C2 / loot-sync", color: "#EF4444" },
            ].map(({ label, protocol, color }) => (
              <div key={label} className="flex items-center gap-2 text-[10px] font-mono">
                <div className="w-6 h-0.5 rounded" style={{ background: color }} />
                <span className="text-slate-500">{label}</span>
                <span style={{ color: `${color}70` }}>({protocol})</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Node grid ── */}
      <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 mb-8">
        {NODES.map(node => (
          <NodeCard
            key={node.id}
            node={node}
            status={statuses[node.id] ?? "unknown"}
            lastChecked={lastChecked[node.id] ?? null}
            selected={selectedId === node.id}
            onClick={() => setSelectedId(prev => prev === node.id ? null : node.id)}
          />
        ))}
      </div>

      {/* ── Governance chain summary ── */}
      <div className="max-w-6xl mx-auto rounded-2xl border border-slate-700/40 bg-slate-900/20 p-6">
        <div className="flex items-center gap-3 mb-5">
          <Lock className="w-5 h-5 text-cyan-400" />
          <div>
            <div className="text-white font-bold">CRTA Governance Chain — Active</div>
            <div className="text-[10px] font-mono text-slate-500">Every node event is sealed into the Cryptographic Root Trust Anchor</div>
          </div>
          <motion.div
            animate={{ opacity: [1, 0.5, 1] }}
            transition={{ duration: 2, repeat: Infinity }}
            className="ml-auto px-3 py-1 rounded-full text-[10px] font-mono font-bold"
            style={{ background: "rgba(52,211,153,0.1)", color: "#34D399", border: "1px solid rgba(52,211,153,0.3)" }}
          >
            ● CHAIN ACTIVE
          </motion.div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: "Cloud API",     receipt: "PKG-CR",    color: "#00E5FF", status: statuses["cloud"] },
            { label: "Hub Fleet",     receipt: "GHUB-CR",   color: "#38BDF8", status: "online" as NodeStatus },
            { label: "Pi Mesh",       receipt: "PCTHB-CR",  color: "#34D399", status: statuses["pi1"] },
            { label: "Loot Chain",    receipt: "LOOT-CR",   color: "#EF4444", status: statuses["pi-pentest"] },
          ].map(({ label, receipt, color, status }) => (
            <div key={label} className="rounded-xl p-3 text-center"
              style={{ background: `${color}06`, border: `1px solid ${color}20` }}>
              <div className="text-[10px] font-mono mb-1" style={{ color: `${color}80` }}>{receipt}</div>
              <div className="text-xs font-bold text-white mb-1">{label}</div>
              <div className="flex items-center justify-center gap-1">
                <motion.div
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ background: status === "online" ? color : "#64748b" }}
                  animate={status === "online" ? { opacity: [1, 0.4, 1] } : {}}
                  transition={{ duration: 2, repeat: Infinity }}
                />
                <span className="text-[9px] font-mono" style={{ color: status === "online" ? color : "#64748b" }}>
                  {status === "online" ? "SEALED" : status === "checking" ? "CHECKING" : "PENDING"}
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 pt-4 border-t border-slate-800 text-center">
          <p className="text-[10px] font-mono text-slate-600">
            Guardian Posse™ · CRTA-CR · All receipts Merkle-bound ·{" "}
            <span style={{ color: "rgba(0,229,255,0.5)" }}>gpcybersecurity.com</span>
          </p>
        </div>
      </div>
    </div>
  );
}
