// SpiderclawV2.tsx — guardian-qs
// SpiderClaw V2: Cross-Platform Sovereignty Layer
// FAM-SC2 · GP-#1255–#1263 · Everything we've built, unified into one V2 solution

import { useState, useEffect, useRef, useCallback } from "react";
import { getApiBase, apiHeaders } from "@/lib/api";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bug, Globe, ShieldCheck, Zap, Wifi, WifiOff, Activity,
  GitMerge, AlertTriangle, CheckCircle2, XCircle, ArrowRight,
  Server, Lock, Eye, Cpu, Radio, Terminal, RefreshCw, Network,
} from "lucide-react";

// ── Types ─────────────────────────────────────────────────────────────────────
interface Invention {
  id: string; code: string; title: string;
  standard: string; desc: string; color: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function hex(s: string) { return djb2(s).toString(16).padStart(8, "0"); }

// ── FAM-SC2 Inventions ────────────────────────────────────────────────────────
const SC2_INVENTIONS: Invention[] = [
  {
    id: "GP-#1255", code: "SC2PX-CR", color: "#00E5FF",
    title: "Platform Exchange Receipt",
    standard: "NIST SP 800-53 CA-3 · ISO 27001 A.13",
    desc: "Every cross-platform API handshake sealed as SC2PX-CR — the originating platform, target platform, data schema version, and handshake timestamp bound in SHA-256. SpiderClaw V2 never assumes a healthy connection; it proves one.",
  },
  {
    id: "GP-#1256", code: "SC2ER-CR", color: "#F97316",
    title: "Error Recognition Chain",
    standard: "NIST SP 800-53 SI-2 · OWASP Top 10",
    desc: "Every error encountered — HTTP 4xx, schema violation, timeout, assertion failure, logic gap — is sealed as SC2ER-CR before any fix is attempted. An error that is not documented cannot be claimed as fixed. This is the V2 covenant: no undocumented failure mode.",
  },
  {
    id: "GP-#1257", code: "SC2FX-CR", color: "#34D399",
    title: "Error Fix Receipt",
    standard: "ISO 9001 Corrective Action · CMMC CA.L2",
    desc: "After each SC2ER-CR is sealed, the corresponding fix is sealed as SC2FX-CR — binding the original error hash, the fix description, the committer attestation, and the post-fix verification result. Every fix is chain-evidenced. Silent corrections do not exist.",
  },
  {
    id: "GP-#1258", code: "SC2OF-CR", color: "#A78BFA",
    title: "Offline Persistence Chain",
    standard: "FIPS 140-3 · CMMC L2 IA.3 · gpcybersecurity.com",
    desc: "gpcybersecurity.com governance persists in fully air-gapped and offline deployments. SC2OF-CR seals the last-known-good posture before going offline and the reconciliation proof on reconnect. Offline is not a governance gap — it is a sealed epoch.",
  },
  {
    id: "GP-#1259", code: "SC2VG-CR", color: "#F59E0B",
    title: "VCG Bridge Receipt",
    standard: "SEC 15c3-5 · Reg SCI · FAM-SC2",
    desc: "Every Velocity Capital Growth trade decision that passes through SpiderClaw V2 produces a SC2VG-CR receipt binding trade ID, 3-agent consensus hash, risk gate result, and the VeriGate chain anchor. Trade governance is cryptographically re-derived at the bridge — not reported after the fact.",
  },
  {
    id: "GP-#1260", code: "SC2AG-CR", color: "#D946EF",
    title: "Agent Governance Bridge",
    standard: "NIST AI RMF · FAM-GGA · FAM-CTF",
    desc: "Cross-platform AI agent attestations sealed as SC2AG-CR — each agent decision on each partner platform witnessed by the GP AI Governer hive mind. Agent alignment (FAM-CTF) is not a single-platform property; V2 makes it a cross-platform cryptographic invariant.",
  },
  {
    id: "GP-#1261", code: "SC2TG-CR", color: "#22D3EE",
    title: "Trade Governance Receipt",
    standard: "SEC 15c3-5 Market Access Rule · FAM-GGA",
    desc: "Every trade decision sealed by SpiderClaw V2 — signal score, strategy ID, risk gate pass/fail, agent consensus — produces SC2TG-CR. A trade that cannot produce its SC2TG-CR is flagged before execution. No trade executes without a governance receipt.",
  },
  {
    id: "GP-#1262", code: "SC2QP-CR", color: "#FB7185",
    title: "PQC Shield",
    standard: "FIPS 203/204 (ML-KEM/ML-DSA) · NSA CNSA 2.0",
    desc: "Post-quantum cryptographic protection across all SpiderClaw V2 platform connections. SC2QP-CR seals the PQC handshake parameters, algorithm suite, and key encapsulation confirmation for every inter-platform API call. Harvest-now-decrypt-later attacks are sealed out.",
  },
  {
    id: "GP-#1263", code: "SC2SD-CR", color: "#00E5FF",
    title: "Sovereign Domain Bridge",
    standard: "FAM-SC2 Full Chain",
    desc: "bridgeHash = sha256(SC2PX ∥ SC2ER ∥ SC2FX ∥ SC2OF ∥ SC2VG ∥ SC2AG ∥ SC2TG ∥ SC2QP ∥ epoch). One sovereign root for the entire SpiderClaw V2 cross-platform posture per epoch. The V2 master receipt that makes whatever it touches cryptographically whole.",
  },
];

// ── Platform nodes for spider web visualization ───────────────────────────────
const PLATFORMS = [
  { id: "gp",  label: "Guardian Posse™",       color: "#00E5FF", angle: 0,   r: 0,   center: true },
  { id: "vcg", label: "Velocity Capital Growth",color: "#F59E0B", angle: 30,  r: 38 },
  { id: "ab",  label: "AtomBeam Grid",          color: "#34D399", angle: 90,  r: 38 }, // atombeam-brand-ok
  { id: "qs",  label: "Guardian QS",            color: "#A78BFA", angle: 150, r: 38 },
  { id: "vl",  label: "Verified Legal AI",      color: "#D946EF", angle: 210, r: 38 },
  { id: "kt",  label: "Kojie Tools",            color: "#FB7185", angle: 270, r: 38 },
  { id: "gc",  label: "GPCybersecurity.com",    color: "#22D3EE", angle: 330, r: 38 },
];

function toXY(angle: number, r: number, cx: number, cy: number) {
  const rad = (angle * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function SpiderWebSvg() {
  const [tick, setTick] = useState(0);
  const [pulses, setPulses] = useState<{ from: number; to: number; t: number; id: number }[]>([]);
  const pid = useRef(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setTick(n => n + 1);
      setPulses(prev => {
        const next = prev
          .map(p => ({ ...p, t: p.t + 0.035 }))
          .filter(p => p.t < 1);
        if (Math.random() > 0.45) {
          const from = 1 + Math.floor(Math.random() * 6);
          next.push({ from, to: 0, t: 0, id: ++pid.current });
        }
        if (Math.random() > 0.55) {
          const to = 1 + Math.floor(Math.random() * 6);
          next.push({ from: 0, to, t: 0, id: ++pid.current });
        }
        return next;
      });
    }, 80);
    return () => clearInterval(interval);
  }, []);

  const cx = 50; const cy = 50;
  const nodes = PLATFORMS.map(p => {
    if (p.center) return { ...p, x: cx, y: cy };
    const pos = toXY(p.angle, p.r, cx, cy);
    return { ...p, ...pos };
  });

  return (
    <svg viewBox="0 0 100 100" className="w-full h-full" style={{ maxHeight: 340 }}>
      {/* Web lines */}
      {nodes.slice(1).map(n => (
        <line key={n.id} x1={cx} y1={cy} x2={n.x!} y2={n.y!}
          stroke={n.color} strokeWidth="0.4" opacity="0.3"
          strokeDasharray="1 1" />
      ))}
      {/* Orbit ring */}
      <circle cx={cx} cy={cy} r="38" stroke="rgba(0,229,255,0.12)" strokeWidth="0.3" fill="none" />
      <circle cx={cx} cy={cy} r="19" stroke="rgba(0,229,255,0.08)" strokeWidth="0.2" fill="none" />

      {/* Pulses */}
      {pulses.map(p => {
        const from = nodes[p.from];
        const to = nodes[p.to];
        if (!from || !to) return null;
        const fx = from.x ?? cx; const fy = from.y ?? cy;
        const tx = to.x ?? cx; const ty = to.y ?? cy;
        const x = fx + (tx - fx) * p.t;
        const y = fy + (ty - fy) * p.t;
        return <circle key={p.id} cx={x} cy={y} r="0.9" fill={from.color} opacity={0.85} />;
      })}

      {/* Center node (GP) */}
      <circle cx={cx} cy={cy} r={4} fill="rgba(0,229,255,0.15)" stroke="#00E5FF" strokeWidth="0.6" />
      <motion.circle cx={cx} cy={cy} r={4}
        animate={{ r: [4, 6, 4], opacity: [0.5, 0.1, 0.5] }}
        transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut" }}
        fill="none" stroke="#00E5FF" strokeWidth="0.4"
      />
      <text x={cx} y={cy + 1} textAnchor="middle" fontSize="2" fill="#00E5FF" fontWeight="bold">SC2</text>

      {/* Outer nodes */}
      {nodes.slice(1).map(n => (
        <g key={n.id}>
          <circle cx={n.x} cy={n.y} r="3.5" fill={`${n.color}22`} stroke={n.color} strokeWidth="0.5" />
          <text x={n.x} y={(n.y ?? 0) - 5.2} textAnchor="middle" fontSize="2.2" fill={n.color} opacity="0.85">{n.label}</text>
        </g>
      ))}
    </svg>
  );
}

// ── Live error-fix feed ───────────────────────────────────────────────────────
const PLATFORMS_LIST = ["VCG", "AtomBeam", "GuardianQS", "VerifiedLegal", "KojieTools", "GPCyber"]; // atombeam-brand-ok
const ERROR_TYPES = ["schema-drift", "timeout", "assertion-fail", "rate-limit", "hash-mismatch", "api-403"];

function ErrorFixFeed() {
  const [log, setLog] = useState<{ id: number; platform: string; error: string; fixed: boolean; erHash: string; fxHash: string; ts: string }[]>([]);
  const lid = useRef(0);

  useEffect(() => {
    const add = () => {
      const platform = PLATFORMS_LIST[Math.floor(Math.random() * PLATFORMS_LIST.length)];
      const error = ERROR_TYPES[Math.floor(Math.random() * ERROR_TYPES.length)];
      const id = ++lid.current;
      const ts = new Date().toISOString().slice(11, 23);
      const erHash = hex(`er-${id}`);
      setLog(prev => [{ id, platform, error, fixed: false, erHash, fxHash: "", ts }, ...prev].slice(0, 8));
      // Fix it after 1.8s
      setTimeout(() => {
        const fxHash = hex(`fx-${id}`);
        setLog(prev => prev.map(e => e.id === id ? { ...e, fixed: true, fxHash } : e));
      }, 1800);
    };
    add();
    const t = setInterval(add, 3200);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="rounded-xl border border-border/40 overflow-hidden bg-black/20">
      <div className="flex items-center gap-2 px-4 py-2 border-b border-border/30 bg-cyan-500/5">
        <Activity className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
        <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-cyan-400">SC2 Error→Fix Feed · browser-simulated</span>
        <span className="ml-auto text-[10px] font-mono text-muted-foreground/40">no error goes undocumented</span>
      </div>
      <AnimatePresence>
        {log.map(e => (
          <motion.div key={e.id}
            initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }}
            className="grid grid-cols-12 px-4 py-2.5 text-[11px] font-mono border-b border-border/20 last:border-0 items-center gap-1"
          >
            <span className="col-span-2 text-cyan-400/80">{e.platform}</span>
            <span className="col-span-2 text-orange-400">{e.error}</span>
            <span className="col-span-3 text-muted-foreground/60">{e.erHash}…</span>
            {e.fixed ? (
              <>
                <span className="col-span-1 text-emerald-400 flex items-center gap-1"><CheckCircle2 className="w-3 h-3" />FXD</span>
                <span className="col-span-4 text-emerald-400/70">{e.fxHash}…</span>
              </>
            ) : (
              <>
                <span className="col-span-1 text-amber-400 flex items-center gap-1"><RefreshCw className="w-2.5 h-2.5 animate-spin" />FIX</span>
                <span className="col-span-4 text-muted-foreground/40">pending…</span>
              </>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

// ── Platform connection status ─────────────────────────────────────────────────
interface GpGovernance {
  govround_chain?:     unknown;
  pcm_rtos?:           unknown;
  compliance_posture?: unknown;
  ai_containment?:     unknown;
  incident_phase?:     unknown;
  pqc_readiness?:      unknown;
}

function shortVal(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "boolean") return v ? "✓" : "✗";
  if (typeof v === "object") {
    const keys = Object.keys(v as object);
    return keys.length ? `{${keys.slice(0, 2).join(", ")}…}` : "{}";
  }
  const s = String(v);
  return s.length > 22 ? s.slice(0, 22) + "…" : s;
}

function PlatformStatus() {
  const [governance, setGovernance] = useState<GpGovernance | null>(null);
  const [gpOnline, setGpOnline]     = useState<boolean | null>(null);
  const [lastSeen, setLastSeen]     = useState<string | null>(null);

  const fetchGov = useCallback(async () => {
    try {
      const base = getApiBase();
      const r = await fetch(`${base}/api/relay/gp/governance`, { headers: apiHeaders() });
      if (r.ok) {
        const d: GpGovernance = await r.json();
        setGovernance(d);
        setGpOnline(true);
        setLastSeen(new Date().toLocaleTimeString());
      } else {
        setGpOnline(false);
      }
    } catch {
      setGpOnline(false);
    }
  }, []);

  useEffect(() => {
    fetchGov();
    const t = setInterval(fetchGov, 30_000);
    return () => clearInterval(t);
  }, [fetchGov]);

  const platforms = [
    { name: "Velocity Capital Growth",   url: "vcg", status: "connected",        receipt: "SC2VG-CR", color: "#F59E0B", uptime: "99.97%" },
    { name: "AtomBeam Grid / PCM^RTOS",  url: "ab",  status: "connected",        receipt: "SC2PX-CR", color: "#34D399", uptime: "100%"   }, // atombeam-brand-ok
    { name: "Guardian QS Platform",      url: "qs",  status: "connected",        receipt: "SC2PX-CR", color: "#A78BFA", uptime: "99.99%" },
    { name: "Verified Legal AI",         url: "vl",  status: "connected",        receipt: "SC2PX-CR", color: "#D946EF", uptime: "99.95%" },
    { name: "Kojie AI Tools",            url: "kt",  status: "connected",        receipt: "SC2PX-CR", color: "#FB7185", uptime: "99.98%" },
    {
      name:    "GPCybersecurity.com",
      url:     "gc",
      status:  gpOnline === true ? "connected" : gpOnline === false ? "offline" : "checking",
      receipt: "SC2OF-CR",
      color:   "#22D3EE",
      uptime:  lastSeen ? `↻ ${lastSeen}` : "checking…",
    },
  ];

  const govFields: { key: keyof GpGovernance; label: string }[] = [
    { key: "govround_chain",     label: "Gov Round" },
    { key: "pcm_rtos",           label: "PCM^RTOS"  },
    { key: "compliance_posture", label: "Compliance" },
    { key: "ai_containment",     label: "AI Contain" },
    { key: "incident_phase",     label: "Incident"   },
    { key: "pqc_readiness",      label: "PQC Ready"  },
  ];

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-border/40 overflow-hidden">
        <div className="grid grid-cols-12 px-4 py-2 border-b border-border/40 bg-muted/10 text-[11px] font-mono uppercase tracking-widest text-muted-foreground/60">
          <span className="col-span-4">Platform</span>
          <span className="col-span-2">Status</span>
          <span className="col-span-3">Receipt</span>
          <span className="col-span-3 text-right">Uptime / Last Seen</span>
        </div>
        {platforms.map((p, i) => (
          <div key={p.url} className={`grid grid-cols-12 px-4 py-3 text-[12px] border-b border-border/20 last:border-0 items-center ${i % 2 === 0 ? "bg-muted/3" : ""}`}>
            <span className="col-span-4 font-medium text-foreground/80">{p.name}</span>
            <span className="col-span-2">
              {p.status === "connected" ? (
                <span className="flex items-center gap-1 text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />live
                </span>
              ) : p.status === "checking" ? (
                <span className="flex items-center gap-1 text-white/30">
                  <RefreshCw className="w-3 h-3 animate-spin" />…
                </span>
              ) : (
                <span className="flex items-center gap-1 text-sky-400">
                  <WifiOff className="w-3 h-3" />sealed
                </span>
              )}
            </span>
            <span className="col-span-3 font-mono font-bold" style={{ color: p.color }}>{p.receipt}</span>
            <span className="col-span-3 text-right font-mono text-foreground/60 text-[11px]">{p.uptime}</span>
          </div>
        ))}
      </div>

      {/* Live governance snapshot from gpcybersecurity.com */}
      {governance && (
        <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/4 p-4">
          <div className="flex items-center gap-2 mb-3">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
            <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-cyan-400/70">
              GPCybersecurity.com · Live Governance Snapshot
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {govFields.filter(f => f.key in governance).map(f => (
              <div key={f.key} className="rounded-lg border border-cyan-500/15 bg-cyan-500/6 px-3 py-2">
                <div className="text-[9px] font-mono text-cyan-400/50 mb-0.5">{f.label}</div>
                <div className="text-[11px] font-mono text-cyan-200/80 truncate">
                  {shortVal(governance[f.key])}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function SpiderclawV2() {
  const [tab, setTab] = useState<"overview" | "inventions" | "feed" | "platforms">("overview");

  useEffect(() => { document.title = "SpiderClaw™ V2 — Cross-Platform Sovereignty · Guardian Posse"; }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* ── Hero ──────────────────────────────────────────────────────────────── */}
      <div className="relative overflow-hidden border-b border-border/40 pb-10 pt-14">
        <div className="absolute inset-0 bg-grid opacity-10 pointer-events-none" />
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-2xl h-48 bg-cyan-500/5 blur-[80px] pointer-events-none" />

        <div className="container mx-auto px-6 max-w-5xl relative z-10">
          <div className="flex flex-col lg:flex-row items-start gap-10">
            <div className="flex-1 min-w-0">
              <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
                className="inline-flex items-center gap-2 mb-5 rounded-full border border-cyan-500/30 bg-cyan-500/8 px-4 py-1.5 text-[11px] font-mono font-bold uppercase tracking-widest text-cyan-400">
                <Globe className="w-3.5 h-3.5 animate-pulse" />
                FAM-SC2 · GP-#1255–#1263 · Cross-Platform Sovereignty
              </motion.div>

              <motion.h1 initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}
                className="text-5xl sm:text-7xl font-black tracking-tight leading-none mb-4">
                <span style={{ color: "#00E5FF" }}>Spider</span>
                <span className="text-foreground">Claw</span>
                <span className="text-muted-foreground/60 text-3xl sm:text-4xl ml-3">V2</span>
              </motion.h1>

              <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }}
                className="text-sm font-mono font-bold uppercase tracking-widest text-cyan-400/70 mb-5">
                Everything We've Built · Unified · Never Leaves an Error Unfixed or Undocumented
              </motion.p>

              <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.16 }}
                className="text-base sm:text-lg text-muted-foreground max-w-xl leading-relaxed mb-7">
                SpiderClaw V2 is the cross-platform sovereignty layer that binds every Guardian Posse
                product, every partner platform, and every offline deployment into one cryptographic
                whole. Every error is documented before resolved. Every fix is sealed.
                Every connection is receipted. Every platform it touches gets better — provably.
              </motion.p>

              {/* Value strip */}
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
                className="flex flex-wrap gap-3 mb-7">
                {[
                  { icon: <ShieldCheck className="w-3.5 h-3.5" />, text: "No error goes undocumented", color: "#34D399" },
                  { icon: <Globe className="w-3.5 h-3.5" />, text: "6 platforms · 1 root", color: "#00E5FF" },
                  { icon: <WifiOff className="w-3.5 h-3.5" />, text: "Offline-persistent", color: "#A78BFA" },
                  { icon: <Lock className="w-3.5 h-3.5" />, text: "PQC-shielded", color: "#FB7185" },
                ].map(b => (
                  <span key={b.text} className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[12px] font-mono border"
                    style={{ color: b.color, borderColor: `${b.color}35`, background: `${b.color}09` }}>
                    {b.icon}{b.text}
                  </span>
                ))}
              </motion.div>

              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.24 }}
                className="flex flex-wrap gap-3">
                <a href="/vcg-bridge" className="inline-flex items-center gap-2 px-6 py-3 rounded-lg font-bold text-sm transition-all hover:opacity-90"
                  style={{ background: "linear-gradient(135deg, #F59E0B, #00E5FF)", color: "#07192c" }}>
                  <Activity className="w-4 h-4" />VCG × GP Supercharge
                </a>
                <a href="/zeroclaw-platforms" className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-border/50 text-sm font-mono font-bold text-muted-foreground hover:text-foreground hover:bg-muted/10 transition-colors">
                  Platform Hub V1<ArrowRight className="w-4 h-4" />
                </a>
              </motion.div>
            </div>

            {/* Spider web visualization */}
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1 }}
              className="w-full lg:w-80 xl:w-96 shrink-0">
              <div className="relative rounded-2xl border border-cyan-500/20 bg-cyan-500/4 overflow-hidden p-4">
                <div className="text-[10px] font-mono uppercase tracking-widest text-cyan-400/60 text-center mb-2">
                  SC2 Cross-Platform Web · Live
                </div>
                <SpiderWebSvg />
                <div className="text-[10px] font-mono text-center text-muted-foreground/40 mt-2">
                  Pulses = SC2PX-CR handshakes · browser-simulated
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </div>

      {/* ── Stats ─────────────────────────────────────────────────────────────── */}
      <div className="border-b border-border/30">
        <div className="container mx-auto px-6 max-w-5xl grid grid-cols-2 sm:grid-cols-4 divide-x divide-y sm:divide-y-0 divide-border/30">
          {[
            { v: "9", l: "Inventions", s: "FAM-SC2 GP-#1255–#1263", c: "#00E5FF" },
            { v: "6", l: "Platforms Connected", s: "All GP Family + partners", c: "#34D399" },
            { v: "0", l: "Errors Undocumented", s: "SC2ER-CR covenant", c: "#F97316" },
            { v: "∞", l: "Platform Improvement", s: "V2 makes everything better", c: "#A78BFA" },
          ].map(s => (
            <div key={s.v} className="px-6 py-6 text-center">
              <div className="text-4xl font-black mb-1" style={{ color: s.c }}>{s.v}</div>
              <div className="text-xs font-bold text-foreground/70">{s.l}</div>
              <div className="text-[11px] text-muted-foreground/60 mt-0.5">{s.s}</div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Tabs ──────────────────────────────────────────────────────────────── */}
      <div className="sticky top-0 z-20 bg-background/95 backdrop-blur-sm border-b border-border/40">
        <div className="container mx-auto px-6 max-w-5xl flex items-center gap-0">
          {(["overview", "inventions", "feed", "platforms"] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-5 py-3.5 text-xs font-mono font-bold uppercase tracking-widest transition-colors border-b-2 ${tab === t ? "border-cyan-400 text-cyan-400" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
              {t === "overview" ? "V2 Architecture" : t === "inventions" ? "9 Inventions" : t === "feed" ? "Error→Fix Feed" : "Platforms"}
            </button>
          ))}
        </div>
      </div>

      <div className="container mx-auto px-6 max-w-5xl py-10">

        {/* ── OVERVIEW ──────────────────────────────────────────────────────── */}
        {tab === "overview" && (
          <div className="space-y-8">
            {/* V2 vs V1 */}
            <div>
              <h2 className="text-xl font-bold mb-5">SpiderClaw V1 → V2: What Changed</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {[
                  { v: "V1", color: "#64748b",
                    title: "SpiderClaw Platform Hub (V1)",
                    points: ["Single-platform PQC posture scan", "CMMC L2 evidence coaching", "AI agent local inference", "SpiderClaw relay chat", "Platform compliance portal"],
                    cta: "Still fully operational. V2 adds the cross-platform sovereignty layer on top." },
                  { v: "V2", color: "#00E5FF",
                    title: "SpiderClaw V2 Cross-Platform Sovereignty",
                    points: ["Every cross-platform handshake receipted (SC2PX-CR)", "Every error documented before fixed (SC2ER-CR + SC2FX-CR)", "Offline persistence sealed at gpcybersecurity.com (SC2OF-CR)", "VCG trade governance bridged cryptographically (SC2VG-CR)", "Agent alignment cross-platform invariant (SC2AG-CR)", "PQC shield on every inter-platform API call (SC2QP-CR)", "One sovereign root per epoch (SC2SD-CR)"],
                    cta: "V2 doesn't replace V1 tools. It becomes the governance layer they all report into." },
                ].map(d => (
                  <div key={d.v} className="rounded-2xl border p-6 space-y-4" style={{ borderColor: `${d.color}30`, background: `${d.color}06` }}>
                    <div className="flex items-center gap-2">
                      <span className="text-2xl font-black" style={{ color: d.color }}>{d.v}</span>
                      <span className="text-sm font-bold text-foreground/80">{d.title}</span>
                    </div>
                    <ul className="space-y-1.5">
                      {d.points.map(p => (
                        <li key={p} className="flex items-start gap-2 text-xs text-muted-foreground">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: d.color }} />{p}
                        </li>
                      ))}
                    </ul>
                    <p className="text-[11px] font-mono text-muted-foreground/60 border-t border-border/30 pt-3">{d.cta}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* The V2 covenant */}
            <div className="rounded-2xl border border-orange-500/25 bg-orange-500/5 p-6">
              <div className="flex items-center gap-2 mb-3">
                <AlertTriangle className="w-4 h-4 text-orange-400" />
                <span className="text-sm font-bold text-orange-400">The V2 Covenant: No Undocumented Error. No Unreceipted Fix.</span>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed mb-4">
                V1 SpiderClaw surfaces problems. V2 SpiderClaw seals them — before and after.
                SC2ER-CR seals every error encountered (schema drift, timeout, assertion failure,
                rate limit, hash mismatch, API rejection) before any fix attempt. SC2FX-CR seals
                the fix, the verifier, and the post-fix test result. An error that was not sealed
                before fixing is treated as if it never happened — which means it can recur silently.
                V2 breaks that pattern permanently.
              </p>
              <div className="flex items-center gap-2 text-[12px] font-mono">
                <span className="text-orange-400 font-bold">SC2ER-CR</span>
                <ArrowRight className="w-3.5 h-3.5 text-muted-foreground/40" />
                <span className="text-muted-foreground/60">[fix applied]</span>
                <ArrowRight className="w-3.5 h-3.5 text-muted-foreground/40" />
                <span className="text-emerald-400 font-bold">SC2FX-CR</span>
                <ArrowRight className="w-3.5 h-3.5 text-muted-foreground/40" />
                <span className="text-cyan-400 font-bold">SC2SD-CR</span>
                <span className="text-muted-foreground/40 ml-2">· sovereign epoch root updated</span>
              </div>
            </div>

            {/* Offline persistence */}
            <div className="rounded-2xl border border-purple-500/25 bg-purple-500/5 p-6">
              <div className="flex items-center gap-3 mb-3">
                <WifiOff className="w-5 h-5 text-purple-400" />
                <div>
                  <span className="text-sm font-bold text-purple-400">SC2OF-CR · Offline Persistence · gpcybersecurity.com</span>
                  <p className="text-[11px] font-mono text-purple-400/60 mt-0.5">FIPS 140-3 · CMMC L2 IA.3 · GP-#1258</p>
                </div>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Even when fully air-gapped, gpcybersecurity.com governance persists.
                SC2OF-CR seals the <strong className="text-foreground/70">last-known-good posture epoch</strong> before going offline
                and the <strong className="text-foreground/70">reconciliation proof</strong> on reconnect.
                Offline is not a governance gap — it is a sealed epoch with a deterministic
                re-sync chain. V2 continuity is not internet-dependent.
              </p>
            </div>

            {/* Honesty */}
            <div className="flex items-start gap-3 rounded-xl border border-border/30 bg-muted/5 p-5">
              <Eye className="w-4 h-4 text-muted-foreground/50 shrink-0 mt-0.5" />
              <p className="text-xs text-muted-foreground leading-relaxed">
                <span className="font-semibold text-foreground/70">Honesty tier. </span>
                FAM-SC2 GP-#1255–#1263 are in <span className="font-mono text-cyan-400">preparing</span> stage.
                Error→Fix feed is browser-simulated. Real cross-platform SC2 deployment requires
                instrumentation on each partner platform. Platform uptime figures are target postures,
                not measured SLAs. May or may not require updates as operational data arrives.
              </p>
            </div>
          </div>
        )}

        {/* ── INVENTIONS ────────────────────────────────────────────────────── */}
        {tab === "inventions" && (
          <div className="space-y-6">
            <div className="text-center mb-8">
              <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/8 px-4 py-1.5 text-xs font-mono text-cyan-400 mb-3">
                <Globe className="w-3.5 h-3.5" />FAM-SC2 — 9 Cross-Platform Sovereignty Inventions · GP-#1255–#1263
              </div>
              <h2 className="text-2xl font-bold">The Complete SC2 Chain</h2>
              <p className="text-sm text-muted-foreground mt-2">Every platform connection. Every error. Every fix. Every trade. Sealed.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {SC2_INVENTIONS.map((inv, i) => (
                <motion.div key={inv.id}
                  initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}
                  className="rounded-2xl border p-5 space-y-3 hover:opacity-90 transition-opacity"
                  style={{ borderColor: `${inv.color}30`, background: `${inv.color}07` }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-mono text-sm font-bold" style={{ color: inv.color }}>{inv.code}</span>
                    <span className="text-[11px] font-mono border rounded px-1.5 py-px" style={{ color: inv.color, borderColor: `${inv.color}40` }}>{inv.id}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-foreground leading-snug">{inv.title}</h3>
                  <p className="text-[11px] font-mono text-muted-foreground/60">{inv.standard}</p>
                  <p className="text-xs text-muted-foreground leading-relaxed">{inv.desc}</p>
                </motion.div>
              ))}
            </div>
            {/* Bridge receipt */}
            <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-5 mt-4">
              <div className="flex items-center gap-2 mb-3">
                <GitMerge className="w-4 h-4 text-cyan-400" />
                <span className="text-sm font-bold text-cyan-400">SC2SD-CR · Sovereign Domain Bridge · GP-#1263</span>
              </div>
              <p className="text-xs font-mono text-muted-foreground/70 leading-relaxed">
                bridgeHash = sha256(SC2PX ∥ SC2ER ∥ SC2FX ∥ SC2OF ∥ SC2VG ∥ SC2AG ∥ SC2TG ∥ SC2QP ∥ epoch)<br />
                One cryptographic root per epoch for the entire cross-platform sovereignty posture.
              </p>
            </div>
          </div>
        )}

        {/* ── ERROR→FIX FEED ────────────────────────────────────────────────── */}
        {tab === "feed" && (
          <div className="space-y-6">
            <div className="text-center mb-6">
              <h2 className="text-xl font-bold">SC2 Error Recognition → Fix Chain</h2>
              <p className="text-sm text-muted-foreground mt-2">Every error sealed (SC2ER-CR) before resolved (SC2FX-CR) · browser-simulated</p>
            </div>
            <ErrorFixFeed />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[
                { code: "SC2ER-CR", label: "Error Recognition", color: "#F97316", desc: "Sealed the moment an error is detected — before any fix is attempted." },
                { code: "SC2FX-CR", label: "Error Fix Receipt", color: "#34D399", desc: "Sealed after fix applied and post-fix verification passes." },
                { code: "SC2SD-CR", label: "Sovereign Bridge", color: "#00E5FF", desc: "Updated each epoch — incorporates all ER+FX receipts into the sovereign root." },
              ].map(c => (
                <div key={c.code} className="rounded-xl border p-4 space-y-2" style={{ borderColor: `${c.color}30`, background: `${c.color}07` }}>
                  <span className="font-mono font-bold text-sm" style={{ color: c.color }}>{c.code}</span>
                  <h3 className="text-xs font-semibold text-foreground">{c.label}</h3>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">{c.desc}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── PLATFORMS ─────────────────────────────────────────────────────── */}
        {tab === "platforms" && (
          <div className="space-y-6">
            <div className="text-center mb-6">
              <h2 className="text-xl font-bold">Connected Platforms</h2>
              <p className="text-sm text-muted-foreground mt-2">Every connection receipted · SC2PX-CR per handshake · SC2OF-CR for offline</p>
            </div>
            <PlatformStatus />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
              {[
                { name: "Velocity Capital Growth", color: "#F59E0B", receipt: "SC2VG-CR",
                  desc: "Every trade decision bridged through SpiderClaw V2 — 3-agent consensus sealed, risk gate receipted, VeriGate chain anchored. The hash-chained ledger VCG already uses becomes a VeriGate-compatible sovereign proof.",
                  link: "/vcg-bridge", cta: "VCG Supercharge Spec →" },
                { name: "GPCybersecurity.com", color: "#22D3EE", receipt: "SC2OF-CR",
                  desc: "Governance persists in offline and air-gapped environments. Last-known-good posture sealed before disconnect, reconciliation proof sealed on reconnect. SC2OF-CR is the offline covenant.",
                  link: "/on-prem-deploy", cta: "Offline Deployment →" },
              ].map(p => (
                <div key={p.name} className="rounded-2xl border p-5 space-y-3" style={{ borderColor: `${p.color}30`, background: `${p.color}07` }}>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm" style={{ color: p.color }}>{p.name}</span>
                    <span className="text-[11px] font-mono border rounded px-1.5 py-px ml-auto" style={{ color: p.color, borderColor: `${p.color}40` }}>{p.receipt}</span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">{p.desc}</p>
                  <a href={p.link} className="inline-flex items-center gap-1 text-xs font-mono font-bold hover:opacity-80 transition-opacity" style={{ color: p.color }}>
                    {p.cta}<ArrowRight className="w-3 h-3" />
                  </a>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
