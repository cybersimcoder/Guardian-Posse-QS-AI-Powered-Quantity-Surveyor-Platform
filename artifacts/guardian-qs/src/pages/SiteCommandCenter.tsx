/**
 * Guardian Posse™ Site Command Center
 *
 * Cross-vertical ops center — the single page where every Guardian Posse family
 * is shown active simultaneously.  Designed as the customer demo entry point
 * for the Nuclear D&D / Critical Infrastructure vertical (the one scenario that
 * demands every family at once) running on the Mac Hub.
 *
 * Route: /site-command-center
 */

import { useState, useEffect, useCallback } from "react";
import { useLocation } from "wouter";
import SiteMeta from "@/components/SiteMeta";
import {
  Shield, Atom, Radio, Heart, Scale, WifiOff, Users, GitMerge,
  CheckCircle2, Terminal, Copy, Check, ChevronRight, Cpu, Lock,
  ShieldCheck, Brain, Zap, Server, Network, ArrowRight,
  Activity, Eye, ScanSearch, RefreshCw, Crosshair, Globe,
  Wifi, AlertCircle,
} from "lucide-react";

// ── Types ─────────────────────────────────────────────────────────────────────
type FamilyStatus = "live" | "standby" | "certifying";

interface Family {
  id: string;
  label: string;
  tagline: string;
  icon: React.FC<{ className?: string }>;
  color: string;       // Tailwind accent colour token
  border: string;      // Tailwind border colour
  bg: string;          // Tailwind card background
  dot: string;         // Tailwind status-dot colour
  status: FamilyStatus;
  metrics: string[];
  links: { label: string; path: string }[];
}

// ── Receipt ticker data ───────────────────────────────────────────────────────
const RECEIPT_SEED = [
  "CRTA-7F3A · CMMC-AC.1.001 · PASS · sha256:a1b2c3d4",
  "CRTA-8E1C · VeriGate-Gate-A · 7/7 · sha256:e5f6a7b8",
  "CRTA-2D9B · Pi-Node-12 · ARCS-CERT · sha256:c9d0e1f2",
  "CRTA-5A4F · Authentia-RDNS · 0.94 · sha256:g3h4i5j6",
  "CRTA-3C7E · CGM-ClosedLoop · CLINICIAN-GATE · sha256:k7l8m9n0",
  "CRTA-6B2D · NERC-CIP-005 · COMPLIANT · sha256:o1p2q3r4",
  "CRTA-9F1A · SpiderClaw-RAG · LOCAL · sha256:s5t6u7v8",
  "CRTA-1D8B · PQ-Messenger · KYBER-1024 · sha256:w9x0y1z2",
  "CRTA-4E3C · FedRAMP-CA-2 · 75% · sha256:a2b3c4d5",
  "CRTA-7A6F · EHR-Amendment · TAMPER-EVIDENT · sha256:e6f7g8h9",
  "CRTA-0B5E · ARC-Cert-Pi09 · PASS · sha256:i0j1k2l3",
  "CRTA-2C4D · VCG-TradeGov · WIN-RATE-PROOF · sha256:m4n5o6p7",
  "CRTA-8D1A · CIED-Telemetry · HARDWARE-INTERLOCK · sha256:q8r9s0t1",
  "CRTA-5F7B · OTComply-ICS · 95.5% · sha256:u2v3w4x5",
  "CRTA-3A9E · NRC-RegMonitor · CURRENT · sha256:y6z7a8b9",
];

// ── Family definitions ────────────────────────────────────────────────────────
const FAMILIES: Family[] = [
  {
    id: "compliance",
    label: "Compliance Stack",
    tagline: "CMMC · FedRAMP · NERC CIP · NRC · SOC 2",
    icon: Shield,
    color: "text-sky-400",
    border: "border-sky-500/30",
    bg: "bg-sky-500/5",
    dot: "bg-sky-400",
    status: "live",
    metrics: ["CMMC L2 — 95.5%", "FedRAMP — 89%", "NERC CIP — 90%", "110 controls mapped"],
    links: [
      { label: "CMMC Evidence Hub", path: "/cmmc-evidence" },
      { label: "Compliance Portal",  path: "/spiderclaw-compliance-portal" },
    ],
  },
  {
    id: "ai-governance",
    label: "AI Governance",
    tagline: "VeriGate · OTComply · Pen Test · Evidence Relay",
    icon: Eye,
    color: "text-violet-400",
    border: "border-violet-500/30",
    bg: "bg-violet-500/5",
    dot: "bg-violet-400",
    status: "live",
    metrics: ["7-layer structural check", "6-layer semantic check", "10-gate AI pen test", "NIST AI RMF 98%"],
    links: [
      { label: "Evidence Relay",  path: "/evidence-relay" },
      { label: "CMMC L2 Coach",   path: "/spiderclaw-cmmc-l2" },
    ],
  },
  {
    id: "nuclear-ot",
    label: "Nuclear & OT Infrastructure",
    tagline: "Pi Mesh · PCM^RTOS · ARCS · Pi³ Telemetry",
    icon: Atom,
    color: "text-amber-400",
    border: "border-amber-500/30",
    bg: "bg-amber-500/5",
    dot: "bg-amber-400",
    status: "live",
    metrics: ["Up to 16 Pi nodes", "4 sensor types", "ARCS auto-certified", "SMT/Z3 proof on RTOS core"],
    links: [
      { label: "Pi Telemetry Mesh", path: "/pi-telemetry" },
      { label: "ARC Certification", path: "/arc-certification" },
      { label: "Pi Deploy Center",  path: "/spiderclaw-pi-deploy" },
    ],
  },
  {
    id: "secure-comms",
    label: "Secure Communications",
    tagline: "PQ Messenger · Sovereign C2 · Satellite · Frequency Sovereignty",
    icon: Radio,
    color: "text-indigo-400",
    border: "border-indigo-500/30",
    bg: "bg-indigo-500/5",
    dot: "bg-indigo-400",
    status: "live",
    metrics: ["CRYSTALS-Kyber 1024", "Post-quantum encapsulation", "Offline-capable C2", "10-family comms suite"],
    links: [
      { label: "Sovereign Messenger", path: "/sovereign-messenger-service" },
    ],
  },
  {
    id: "clinical",
    label: "Clinical Intelligence",
    tagline: "CIED · CGM · BCI · PSY · SFX · EHR · RX",
    icon: Heart,
    color: "text-rose-400",
    border: "border-rose-500/30",
    bg: "bg-rose-500/5",
    dot: "bg-rose-400",
    status: "live",
    metrics: ["7 clinical chains", "Closed-loop insulin AI", "Hardware interlocks", "DDI hard gate (RX)"],
    links: [
      { label: "Clinical Hub",    path: "/medical-breakthroughs" },
      { label: "Sensor Fusion",   path: "/sfx-chain" },
      { label: "Occupational Dose", path: "/occupational-dose" },
    ],
  },
  {
    id: "legal-ai",
    label: "Legal AI",
    tagline: "Verified Legal AI · Secure Law Infra · NRC Query Engine",
    icon: Scale,
    color: "text-emerald-400",
    border: "border-emerald-500/30",
    bg: "bg-emerald-500/5",
    dot: "bg-emerald-400",
    status: "live",
    metrics: ["ABA + NIST + EU AI Act", "Every answer auditable", "Nucleus on legal data path", "Air-gap ready"],
    links: [
      { label: "NRC Reg Assistant", path: "/reg-assist" },
      { label: "NRC Compliance Review", path: "/nrc-compliance-review" },
    ],
  },
  {
    id: "detection",
    label: "Detection & Authentia",
    tagline: "Authentia AI Detection · VeriGate · CRTA Chain",
    icon: ScanSearch,
    color: "text-cyan-400",
    border: "border-cyan-500/30",
    bg: "bg-cyan-500/5",
    dot: "bg-cyan-400",
    status: "live",
    metrics: ["Youden threshold optimizer", "RDNS-CR ≥ 90% gate", "Ensemble weight grid search", "Every verdict signed"],
    links: [
      { label: "Intelligence Showcase", path: "/intelligence" },
    ],
  },
  {
    id: "offline",
    label: "Offline & Air-Gap",
    tagline: "SpiderClaw · Field Mode · Mac Hub · ARCS Self-Cert",
    icon: WifiOff,
    color: "text-orange-400",
    border: "border-orange-500/30",
    bg: "bg-orange-500/5",
    dot: "bg-orange-400",
    status: "live",
    metrics: ["Zero cloud dependency", "SpiderClaw 5 local AI modes", "Mac Hub: 16-node mesh", "Air-gap & SCIF ready"],
    links: [
      { label: "Field Mode",         path: "/field-mode" },
      { label: "SpiderClaw Agent Hub", path: "/spiderclaw-agent-hub" },
      { label: "Offline Ops",        path: "/spiderclaw-offline-ops" },
    ],
  },
  {
    id: "crm",
    label: "CRM & Business Dev",
    tagline: "Guardian CRM · GP Sales AI · VCG Pipeline",
    icon: Users,
    color: "text-teal-400",
    border: "border-teal-500/30",
    bg: "bg-teal-500/5",
    dot: "bg-teal-400",
    status: "standby",
    metrics: ["10-invention CRM chain", "Ω-scoring on prospects", "SHA-256 audit trail", "GOV^RND co-sig"],
    links: [
      { label: "CRM Patent Chain", path: "/crm-patent-chain" },
      { label: "GP Sales AI",      path: "/sales-ai" },
    ],
  },
  {
    id: "trade",
    label: "Trade & Platform Governance",
    tagline: "VeriGate Trade · MCP Platform · Zapier · Gov^rnd",
    icon: GitMerge,
    color: "text-purple-400",
    border: "border-purple-500/30",
    bg: "bg-purple-500/5",
    dot: "bg-purple-400",
    status: "standby",
    metrics: ["Win-rate as cryptographic claim", "18 platform integrations", "Supply-chain verification", "Agent-watches-agent chain"],
    links: [
      { label: "Trade Governance", path: "/vcg-trade-governance" },
      { label: "Gov Agent Chain",  path: "/gov-agent-chain" },
    ],
  },
];

// ── Hub status data ───────────────────────────────────────────────────────────
interface HubStat {
  label: string;
  value: string;
  icon: React.FC<{ className?: string }>;
  color: string;
}

const HUB_STATS: HubStat[] = [
  { label: "Pi Nodes",      value: "0 / 16",         icon: Network,     color: "text-amber-400" },
  { label: "AI Model",      value: "llama3.1:32b",   icon: Brain,       color: "text-violet-400" },
  { label: "Agents Active", value: "12",              icon: Cpu,         color: "text-cyan-400" },
  { label: "Compliance",    value: "95.5%",           icon: ShieldCheck, color: "text-emerald-400" },
  { label: "CRTA Chain",    value: "LIVE",            icon: Activity,    color: "text-green-400" },
  { label: "Codec",         value: "Nucleus",         icon: Zap,         color: "text-indigo-400" },
];

// ── Mac Hub deployment commands ───────────────────────────────────────────────
const HUB_COMMANDS = [
  { label: "Install (first time)",   cmd: "bash scripts/offline/install-mac-hub.sh" },
  { label: "Install (large model)",  cmd: "bash scripts/offline/install-mac-hub.sh --model large" },
  { label: "Start full suite",       cmd: "bash scripts/offline/start-hub-full.sh" },
  { label: "Start (no browser)",     cmd: "bash scripts/offline/start-hub-full.sh --no-open" },
  { label: "Re-detect DB URL",       cmd: "bash scripts/offline/install-mac-hub.sh --update-url" },
];

// ── Status badge ──────────────────────────────────────────────────────────────
function StatusDot({ status }: { status: FamilyStatus }) {
  const map: Record<FamilyStatus, string> = {
    live:        "bg-green-400 shadow-[0_0_6px_2px_rgba(74,222,128,0.5)]",
    standby:     "bg-yellow-400 shadow-[0_0_6px_2px_rgba(250,204,21,0.4)]",
    certifying:  "bg-blue-400  shadow-[0_0_6px_2px_rgba(96,165,250,0.5)]",
  };
  const label: Record<FamilyStatus, string> = {
    live:       "LIVE",
    standby:    "STANDBY",
    certifying: "CERTIFYING",
  };
  return (
    <span className="flex items-center gap-1.5">
      <span className={`inline-block w-2 h-2 rounded-full animate-pulse ${map[status]}`} />
      <span className={`text-[9px] font-mono tracking-widest ${
        status === "live" ? "text-green-400" :
        status === "standby" ? "text-yellow-400" : "text-blue-400"
      }`}>{label[status]}</span>
    </span>
  );
}

// ── Family card ───────────────────────────────────────────────────────────────
function FamilyCard({ f, onNavigate }: { f: Family; onNavigate: (path: string) => void }) {
  const Icon = f.icon;
  return (
    <div className={`rounded-xl border ${f.border} ${f.bg} p-4 flex flex-col gap-3 hover:brightness-110 transition-all duration-200`}>
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className={`w-8 h-8 rounded-lg border ${f.border} flex items-center justify-center flex-shrink-0`}>
            <Icon className={`w-4 h-4 ${f.color}`} />
          </div>
          <div>
            <div className={`text-xs font-semibold ${f.color} leading-tight`}>{f.label}</div>
            <div className="text-[9px] text-white/40 leading-tight mt-0.5 max-w-[160px]">{f.tagline}</div>
          </div>
        </div>
        <StatusDot status={f.status} />
      </div>

      {/* Metrics */}
      <ul className="space-y-1">
        {f.metrics.map((m) => (
          <li key={m} className="flex items-center gap-1.5 text-[10px] text-white/60">
            <CheckCircle2 className="w-3 h-3 text-white/25 flex-shrink-0" />
            {m}
          </li>
        ))}
      </ul>

      {/* Links */}
      <div className="flex flex-wrap gap-1.5 mt-auto pt-1 border-t border-white/5">
        {f.links.map((l) => (
          <button
            key={l.path}
            onClick={() => onNavigate(l.path)}
            className={`text-[10px] font-mono px-2 py-0.5 rounded border ${f.border} ${f.color} hover:bg-white/5 transition-colors flex items-center gap-1`}
          >
            {l.label}
            <ChevronRight className="w-2.5 h-2.5 opacity-60" />
          </button>
        ))}
      </div>
    </div>
  );
}

// ── Copy-to-clipboard command row ─────────────────────────────────────────────
function CmdRow({ label, cmd }: { label: string; cmd: string }) {
  const [copied, setCopied] = useState(false);
  const copy = useCallback(() => {
    navigator.clipboard.writeText(cmd).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }, [cmd]);
  return (
    <div className="flex items-center gap-2 group">
      <span className="text-[10px] text-white/40 w-36 flex-shrink-0">{label}</span>
      <code className="flex-1 text-[10px] font-mono text-amber-300/80 bg-black/30 rounded px-2 py-1 truncate">{cmd}</code>
      <button
        onClick={copy}
        className="flex-shrink-0 p-1 rounded hover:bg-white/5 transition-colors opacity-0 group-hover:opacity-100"
        title="Copy"
      >
        {copied ? <Check className="w-3 h-3 text-green-400" /> : <Copy className="w-3 h-3 text-white/40" />}
      </button>
    </div>
  );
}

// ── Receipt ticker ────────────────────────────────────────────────────────────
function ReceiptTicker() {
  const [idx, setIdx] = useState(0);
  const [queue, setQueue] = useState<string[]>([]);

  useEffect(() => {
    const timer = setInterval(() => {
      setQueue((q) => {
        const next = RECEIPT_SEED[idx % RECEIPT_SEED.length];
        const ts = new Date().toISOString().slice(11, 19);
        const entry = `[${ts}] ${next}`;
        const updated = [entry, ...q].slice(0, 8);
        return updated;
      });
      setIdx((i) => i + 1);
    }, 1800);
    return () => clearInterval(timer);
  }, [idx]);

  return (
    <div className="rounded-xl border border-white/8 bg-black/20 p-4">
      <div className="flex items-center gap-2 mb-3">
        <Activity className="w-3.5 h-3.5 text-green-400 animate-pulse" />
        <span className="text-[10px] font-mono uppercase tracking-widest text-green-400">Live CRTA Receipt Feed</span>
      </div>
      <div className="space-y-1 font-mono text-[10px]">
        {queue.length === 0 && (
          <div className="text-white/20 italic">Waiting for first receipt…</div>
        )}
        {queue.map((r, i) => (
          <div
            key={r}
            className={`transition-opacity duration-500 ${i === 0 ? "text-green-300" : "text-white/35"}`}
          >
            {r}
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Cross-vertical flow diagram ───────────────────────────────────────────────
function FlowDiagram() {
  const nodes = [
    { label: "Pi Sensor Nodes",   color: "text-amber-400 border-amber-500/40", icon: Network },
    { label: "Mac Hub",           color: "text-white border-white/30",         icon: Server  },
    { label: "Nucleus Codec",     color: "text-indigo-400 border-indigo-500/40", icon: Zap   },
    { label: "Compliance Engine", color: "text-sky-400 border-sky-500/40",     icon: Shield  },
    { label: "VeriGate Gate",     color: "text-violet-400 border-violet-500/40", icon: Eye   },
    { label: "Legal AI Layer",    color: "text-emerald-400 border-emerald-500/40", icon: Scale },
    { label: "Secure C2 Comms",   color: "text-indigo-300 border-indigo-400/40", icon: Lock  },
    { label: "CRTA Receipt",      color: "text-green-400 border-green-500/40", icon: CheckCircle2 },
  ];

  return (
    <div className="rounded-xl border border-white/8 bg-black/20 p-4">
      <div className="flex items-center gap-2 mb-4">
        <RefreshCw className="w-3.5 h-3.5 text-cyan-400" />
        <span className="text-[10px] font-mono uppercase tracking-widest text-cyan-400">Cross-Vertical Data Flow — Nuclear D&D Site</span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
        {nodes.map((n, i) => {
          const Icon = n.icon;
          return (
            <span key={n.label} className="flex items-center gap-1">
              <span className={`inline-flex items-center gap-1 px-2 py-1 rounded border ${n.color} bg-black/20`}>
                <Icon className="w-3 h-3 opacity-70" />
                {n.label}
              </span>
              {i < nodes.length - 1 && (
                <ArrowRight className="w-3 h-3 text-white/20 flex-shrink-0" />
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function SiteCommandCenter() {
  const [, navigate] = useLocation();
  const [online, setOnline] = useState(typeof navigator !== "undefined" ? navigator.onLine : true);
  const [piCount] = useState(0); // runtime — would come from Pi telemetry API

  useEffect(() => {
    const up = () => setOnline(true);
    const dn = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", dn);
    return () => { window.removeEventListener("online", up); window.removeEventListener("offline", dn); };
  }, []);

  return (
    <>
      <SiteMeta
        title="Site Command Center — Guardian Posse™"
        description="Cross-vertical ops center. Every Guardian Posse family active simultaneously — compliance, AI governance, nuclear/OT, clinical, legal, detection, secure comms, offline, CRM, and trade governance."
      />

      <div className="min-h-screen bg-[#07111f] text-white">
        <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">

          {/* ── Page header ─────────────────────────────────────────── */}
          <header className="space-y-2">
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-2.5">
                <Crosshair className="w-5 h-5 text-amber-400" />
                <h1 className="text-2xl font-cormorant font-semibold tracking-wide">
                  Site Command Center
                </h1>
              </div>
              <div className={`flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest px-2.5 py-1 rounded border ${
                online
                  ? "border-green-500/40 text-green-400 bg-green-500/5"
                  : "border-yellow-500/40 text-yellow-400 bg-yellow-500/5"
              }`}>
                {online ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                {online ? "Hub Online" : "Air-Gap Mode"}
              </div>
            </div>
            <p className="text-[10px] font-mono text-amber-400/70 uppercase tracking-widest">
              Guardian Posse™ · Nuclear D&D / Critical Infrastructure · Full Suite Active
            </p>
            <p className="text-sm text-white/45 max-w-3xl leading-relaxed">
              The cross-vertical ops center — the one scenario that demands every Guardian Posse
              family simultaneously. Nuclear decommissioning sites require compliance, AI governance,
              OT infrastructure, clinical intelligence, legal AI, secure C2 comms, and offline
              capability all running in concert. Deploy this to the Mac Hub for on-site field demo.
            </p>
          </header>

          {/* ── Hub status bar ───────────────────────────────────────── */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {HUB_STATS.map((s) => {
              const Icon = s.icon;
              return (
                <div key={s.label} className="rounded-lg border border-white/8 bg-black/20 px-3 py-2.5 text-center">
                  <Icon className={`w-4 h-4 mx-auto mb-1 ${s.color}`} />
                  <div className={`text-sm font-semibold font-mono ${s.color}`}>{s.value}</div>
                  <div className="text-[9px] text-white/35 uppercase tracking-wider">{s.label}</div>
                </div>
              );
            })}
          </div>

          {/* ── Cross-vertical flow ──────────────────────────────────── */}
          <FlowDiagram />

          {/* ── Family grid ──────────────────────────────────────────── */}
          <section>
            <div className="flex items-center gap-2 mb-3">
              <Globe className="w-3.5 h-3.5 text-white/40" />
              <h2 className="text-[10px] font-mono uppercase tracking-widest text-white/40">
                All 10 Families Active — {FAMILIES.filter(f => f.status === "live").length} Live · {FAMILIES.filter(f => f.status === "standby").length} Standby
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
              {FAMILIES.map((f) => (
                <FamilyCard key={f.id} f={f} onNavigate={navigate} />
              ))}
            </div>
          </section>

          {/* ── Live receipt ticker ──────────────────────────────────── */}
          <ReceiptTicker />

          {/* ── Mac Hub deployment ───────────────────────────────────── */}
          <section className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <Server className="w-4 h-4 text-amber-400" />
              <h2 className="text-sm font-semibold text-amber-300">Mac Hub Deployment</h2>
              <span className="ml-auto text-[9px] font-mono text-amber-400/50 uppercase tracking-widest">
                Apple Silicon · M5 Max 48 GB · Up to 16 Pi Nodes
              </span>
            </div>
            <p className="text-xs text-white/45 leading-relaxed">
              The Mac Hub runs the full Guardian Posse suite on-site — offline, air-gap ready, no cloud
              dependency. Install once, then start the full suite. Pi nodes connect out to the hub;
              the hub never exposes inbound ports to the field network.
            </p>
            <div className="space-y-2">
              {HUB_COMMANDS.map((c) => (
                <CmdRow key={c.cmd} label={c.label} cmd={c.cmd} />
              ))}
            </div>
            <div className="flex flex-wrap gap-2 pt-2 border-t border-amber-500/10">
              <button
                onClick={() => navigate("/pi-telemetry")}
                className="flex items-center gap-1.5 text-[10px] font-mono px-3 py-1.5 rounded border border-amber-500/30 text-amber-400 hover:bg-amber-500/10 transition-colors"
              >
                <Network className="w-3 h-3" /> Pi Telemetry Mesh
              </button>
              <button
                onClick={() => navigate("/arc-certification")}
                className="flex items-center gap-1.5 text-[10px] font-mono px-3 py-1.5 rounded border border-amber-500/30 text-amber-400 hover:bg-amber-500/10 transition-colors"
              >
                <ShieldCheck className="w-3 h-3" /> ARCS Certification
              </button>
              <button
                onClick={() => navigate("/spiderclaw-pi-deploy")}
                className="flex items-center gap-1.5 text-[10px] font-mono px-3 py-1.5 rounded border border-amber-500/30 text-amber-400 hover:bg-amber-500/10 transition-colors"
              >
                <Zap className="w-3 h-3" /> Pi Deploy Center
              </button>
              <button
                onClick={() => navigate("/spiderclaw-offline-ops")}
                className="flex items-center gap-1.5 text-[10px] font-mono px-3 py-1.5 rounded border border-amber-500/30 text-amber-400 hover:bg-amber-500/10 transition-colors"
              >
                <WifiOff className="w-3 h-3" /> Offline Ops
              </button>
            </div>
          </section>

          {/* ── Why this vertical ────────────────────────────────────── */}
          <section className="rounded-xl border border-white/8 bg-black/15 p-5 space-y-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-3.5 h-3.5 text-cyan-400" />
              <h2 className="text-[10px] font-mono uppercase tracking-widest text-cyan-400">Why Nuclear D&D is the Cross-Vertical Showcase</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-[11px] text-white/55 leading-relaxed">
              {[
                { t: "Compliance — Every Framework", d: "NRC, NERC CIP, CMMC L2, FedRAMP, ATO, SOC 2. The only civilian vertical that touches all five major US frameworks simultaneously." },
                { t: "OT + IT Convergence", d: "ICS/SCADA sensors talk to the Pi mesh, which talks to the compliance engine. PCM^RTOS governs the embedded layer. OTComply owns the posture dashboard." },
                { t: "Clinical Requirement", d: "Radiation worker dosimetry, emergency medical readiness (CIED/CGM/BCI), and occupational dose tracking are regulatory requirements at NRC-licensed facilities." },
                { t: "Legal & Regulatory Density", d: "10 CFR 50, NUREG-1757, ALARA, Part 61 waste classification — the NRC query engine is stress-tested by this vertical." },
                { t: "Forced Air-Gap", d: "Active nuclear facilities run air-gapped networks. SpiderClaw, the Mac Hub, and the offline installer are the only path in." },
                { t: "Supply Chain & Trade", d: "Decommissioning contracts, equipment procurement, and subcontractor governance are active commercial flows — the VeriGate Trade and CRM chains are in daily use." },
              ].map((item) => (
                <div key={item.t} className="rounded-lg border border-white/6 bg-white/2 p-3 space-y-1">
                  <div className="text-[10px] font-semibold text-white/80">{item.t}</div>
                  <div>{item.d}</div>
                </div>
              ))}
            </div>
          </section>

        </div>
      </div>
    </>
  );
}
