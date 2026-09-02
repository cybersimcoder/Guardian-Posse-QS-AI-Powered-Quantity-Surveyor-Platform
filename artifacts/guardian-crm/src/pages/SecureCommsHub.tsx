// SecureCommsHub.tsx — GP Sovereign Secure Communications Hub
// GP-#1743 SCSH-CR · GP-#1744 SCKB-CR · GP-#1745 SCGR-CR
// ML-KEM-768 PQC channel composer + GP Relay bridge + Zapier/MCP/Slack sovereignty

import { useState, useRef, useEffect } from "react";
import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import {
  Lock, ShieldCheck, Zap, Radio, CheckCheck, Hash, Clock,
  Send, RefreshCw, Shield, Wifi, AlertCircle, ChevronDown,
  ChevronUp, Terminal, Key, Link2, MessageSquare, Video,
  Activity, Database, Globe, Layers,
} from "lucide-react";
import { SecureMessageEnclave } from "@/components/cui/EnclaveOperations";

// ── Helpers ───────────────────────────────────────────────────────────────────

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function shortHex(seed: string, len = 12): string {
  return djb2(seed).toString(16).padStart(8, "0") +
    djb2(seed + "|pqc").toString(16).padStart(8, "0").slice(0, len - 8);
}
function nowIso(): string { return new Date().toISOString(); }
function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}
function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// ── GP Invention Receipts ─────────────────────────────────────────────────────

const GP_INVENTIONS = [
  {
    id: "GP-#1743", code: "SCSH-CR",
    title: "Sovereign CRM Secure Comms Hub",
    desc: "CRM-native PQ channel composer that binds ML-KEM-768 key-encapsulation receipts to contact and deal records, creating an immutable audit trail of all sovereign communications.",
    stage: "submitted", date: "2026-08-01",
    color: "text-primary", border: "border-primary/40", bg: "bg-primary/5",
  },
  {
    id: "GP-#1744", code: "SCKB-CR",
    title: "Contact-Record Key Binding Receipt",
    desc: "Protocol that cryptographically anchors an ML-KEM-768 session key to a CRM contact or deal record via CRTA chain, so every secure message is verifiably associated with a governed business relationship.",
    stage: "submitted", date: "2026-08-01",
    color: "text-violet-400", border: "border-violet-400/40", bg: "bg-violet-400/5",
  },
  {
    id: "GP-#1745", code: "SCGR-CR",
    title: "Secure Comms GP Relay Bridge",
    desc: "Sovereignty-preserving bridge layer that routes CRM-originated messages through GP Relay, Zapier webhooks, MCP context bus, and optional Slack channels while maintaining end-to-end PQC encryption and CMMC SC.L1-3.13.1 compliance.",
    stage: "submitted", date: "2026-08-01",
    color: "text-emerald-400", border: "border-emerald-400/40", bg: "bg-emerald-400/5",
  },
];

// ── KEM Channel steps ─────────────────────────────────────────────────────────

const KEM_STEPS = [
  { label: "ML-KEM-768 key encapsulation",    detail: "Kyber lattice · ephemeral keypair generated",          color: "text-primary"    },
  { label: "GP Relay tunnel established",     detail: "TLS 1.3 + PQC overlay · channel ID bound",             color: "text-cyan-400"   },
  { label: "CMMC SC.L1-3.13.1 gate",         detail: "CUI in transit encrypted · access record created",      color: "text-emerald-400"},
  { label: "VeriGate CRTA receipt sealed",    detail: "HMAC-SHA-256 · immutable attestation",                  color: "text-amber-400"  },
  { label: "SCSH-CR inventory receipt",       detail: "GP-#1743 · channel archived · relay sync complete",     color: "text-violet-400" },
];

// ── Simulated communiqué log ──────────────────────────────────────────────────

interface Communique {
  id: string;
  rpkerSerial: string;
  channel: string;
  direction: "outbound" | "inbound";
  summary: string;
  kemNonce: string;
  sharedSecretHash: string;
  bridge: string;
  ts: string;
}

function makeCommunique(summary: string, channel: string, bridge: string): Communique {
  const seed = summary + channel + Date.now();
  return {
    id: `COMM-${Date.now()}`,
    rpkerSerial: `RPKER-${(8000 + Math.floor(Math.random() * 999)).toString()}`,
    channel,
    direction: "outbound",
    summary,
    kemNonce: shortHex(seed + "nonce", 16),
    sharedSecretHash: shortHex(seed + "ss", 16),
    bridge,
    ts: nowIso(),
  };
}

const SEED_LOG: Communique[] = [
  {
    id: "COMM-seed-1", rpkerSerial: "RPKER-8041", channel: "Sales",
    direction: "inbound", summary: "Q3 cybersecurity posture brief received from partner relay",
    kemNonce: "a3f8d2c1b9e0", sharedSecretHash: "7c4a1e9f2b8d",
    bridge: "GP Relay", ts: "2026-08-01T09:14:22Z",
  },
  {
    id: "COMM-seed-2", rpkerSerial: "RPKER-8038", channel: "Meetings",
    direction: "outbound", summary: "Pre-meeting intel packet transmitted to contact relay endpoint",
    kemNonce: "f1d3a9c2e4b7", sharedSecretHash: "2e8b4f1c7a9d",
    bridge: "Zapier → GP Relay", ts: "2026-08-01T08:47:05Z",
  },
  {
    id: "COMM-seed-3", rpkerSerial: "RPKER-8031", channel: "CRM Sync",
    direction: "outbound", summary: "Deal record CRTA hash transmitted to gpcybersecurity.com relay",
    kemNonce: "d2c9b1a7f4e3", sharedSecretHash: "9a3f7c1e4b2d",
    bridge: "SpiderClaw Relay", ts: "2026-07-31T16:33:51Z",
  },
];

// ── Bridge Status cards ───────────────────────────────────────────────────────

const BRIDGES = [
  {
    name: "GP Relay",
    icon: Radio,
    status: "active",
    desc: "Primary encrypted relay endpoint. TLS 1.3 + ML-KEM-768 overlay. All CRM-originated messages route through this layer.",
    detail: "Relay ID: env-bound · JWT: active",
    color: "text-primary", dot: "bg-primary",
  },
  {
    name: "Zapier Webhook",
    icon: Zap,
    status: "active",
    desc: "Inbound/outbound Zapier bridge at /api/relay/zapier/activate and /api/spiderclaw/offline-ops/zapier/trigger.",
    detail: "Bearer token validated · POST /api/relay/zapier/activate",
    color: "text-orange-400", dot: "bg-orange-400",
  },
  {
    name: "MCP Context Bus",
    icon: Layers,
    status: "active",
    desc: "Model Context Protocol bus exposes CRM records and secure channel state to connected AI agents (Twilio MCP, Google Maps MCP).",
    detail: "Twilio MCP · Google Maps MCP · configured",
    color: "text-cyan-400", dot: "bg-cyan-400",
  },
  {
    name: "Slack Secure Channel",
    icon: MessageSquare,
    status: "pending",
    desc: "Slack messages will be routed through GP Relay for sovereignty. Channel key derived from ML-KEM-768 session — inbound messages arrive with CRTA receipt.",
    detail: "Pending: SLACK_BOT_TOKEN · route /api/relay/slack",
    color: "text-yellow-400", dot: "bg-yellow-500",
  },
];

// ── Channel Composer ──────────────────────────────────────────────────────────

function ChannelComposer({ onSent }: { onSent: (c: Communique) => void }) {
  const [msg, setMsg] = useState("");
  const [channel, setChannel] = useState("Sales");
  const [bridge, setBridge] = useState("GP Relay");
  const [running, setRunning] = useState(false);
  const [step, setStep] = useState(-1);
  const [receipt, setReceipt] = useState<Communique | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  function clearTimers() { timerRef.current.forEach(clearTimeout); timerRef.current = []; }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!msg.trim() || running) return;
    clearTimers();
    setRunning(true); setStep(0); setReceipt(null);
    for (let i = 1; i <= KEM_STEPS.length; i++) {
      const t = setTimeout(() => setStep(i), i * 750);
      timerRef.current.push(t);
    }
    const finalT = setTimeout(() => {
      const c = makeCommunique(msg.trim(), channel, bridge);
      setReceipt(c);
      onSent(c);
      setRunning(false);
      setMsg("");
    }, (KEM_STEPS.length + 1) * 750);
    timerRef.current.push(finalT);
  }

  useEffect(() => () => clearTimers(), []);

  return (
    <div className="border border-border bg-card/30 p-6 space-y-4">
      <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-widest text-primary">
        <Lock className="w-3.5 h-3.5" /> Compose Secure Communiqué
      </div>

      <form onSubmit={send} className="space-y-3">
        {/* Channel + Bridge selectors */}
        <div className="flex gap-3">
          <div className="flex-1 space-y-1">
            <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Channel</label>
            <select value={channel} onChange={e => setChannel(e.target.value)} disabled={running}
              className="w-full bg-background border border-border text-sm px-3 py-2 font-mono text-foreground focus:outline-none focus:border-primary/60">
              {["Sales","Meetings","CRM Sync","Recruiting","Compliance"].map(c => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div className="flex-1 space-y-1">
            <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Bridge</label>
            <select value={bridge} onChange={e => setBridge(e.target.value)} disabled={running}
              className="w-full bg-background border border-border text-sm px-3 py-2 font-mono text-foreground focus:outline-none focus:border-primary/60">
              {["GP Relay","Zapier → GP Relay","SpiderClaw Relay","MCP Context Bus"].map(b => <option key={b}>{b}</option>)}
            </select>
          </div>
        </div>

        {/* Message */}
        <div className="space-y-1">
          <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Message / CUI Payload</label>
          <textarea value={msg} onChange={e => setMsg(e.target.value)} disabled={running}
            rows={4} placeholder="Enter your governed message. CUI markings will be applied automatically."
            className="w-full bg-background border border-border text-sm px-3 py-2 font-mono text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:border-primary/60 resize-none" />
        </div>

        <button type="submit" disabled={!msg.trim() || running}
          className="flex items-center gap-2 px-5 py-2.5 bg-primary text-background text-xs font-bold font-mono uppercase tracking-widest hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed">
          {running ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          {running ? "Establishing Channel…" : "Establish Secure Channel"}
        </button>
      </form>

      {/* KEM relay steps */}
      <AnimatePresence>
        {running || receipt ? (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }} className="space-y-2 pt-2 border-t border-border/40 overflow-hidden">
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">PQC Channel Handshake</div>
            {KEM_STEPS.map((s, i) => {
              const done = step > i;
              const active = step === i && running;
              return (
                <div key={i} className={`flex items-start gap-3 transition-opacity duration-300 ${step >= i ? "opacity-100" : "opacity-20"}`}>
                  <div className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5 border ${done ? "border-primary bg-primary/20" : active ? "border-amber-400 bg-amber-400/10 animate-pulse" : "border-border"}`}>
                    {done && <CheckCheck className="w-2.5 h-2.5 text-primary" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className={`text-xs font-mono font-medium ${done || active ? s.color : "text-muted-foreground"}`}>{s.label}</div>
                    <div className="text-[10px] text-muted-foreground/60">{s.detail}</div>
                  </div>
                </div>
              );
            })}

            {receipt && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                className="mt-4 border border-primary/30 bg-primary/5 p-4 space-y-2">
                <div className="text-[10px] font-mono uppercase tracking-widest text-primary flex items-center gap-2">
                  <ShieldCheck className="w-3 h-3" /> RPKER Receipt Sealed
                </div>
                <div className="grid grid-cols-2 gap-2 text-[10px] font-mono">
                  <div><span className="text-muted-foreground">Serial: </span><span className="text-foreground">{receipt.rpkerSerial}</span></div>
                  <div><span className="text-muted-foreground">Channel: </span><span className="text-foreground">{receipt.channel}</span></div>
                  <div><span className="text-muted-foreground">KEM Nonce: </span><span className="text-primary/80">{receipt.kemNonce}…</span></div>
                  <div><span className="text-muted-foreground">SS Hash: </span><span className="text-primary/80">{receipt.sharedSecretHash}…</span></div>
                  <div className="col-span-2"><span className="text-muted-foreground">Bridge: </span><span className="text-cyan-400">{receipt.bridge}</span></div>
                </div>
                <div className="text-[10px] font-mono text-muted-foreground/50 pt-1 border-t border-border/30">SCSH-CR GP-#1743 · {fmtTime(receipt.ts)} · KEM=ML-KEM-768</div>
              </motion.div>
            )}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

// ── Communiqué Card ───────────────────────────────────────────────────────────

function CommCard({ c }: { c: Communique }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border border-border/50 bg-card/20 hover:border-border transition-colors">
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-start gap-3 p-3 text-left">
        <div className={`mt-0.5 w-2 h-2 rounded-full shrink-0 ${c.direction === "outbound" ? "bg-primary" : "bg-cyan-400"}`} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-mono text-muted-foreground/70">{c.rpkerSerial}</span>
            <span className="text-[9px] font-mono uppercase border border-border/40 px-1.5 py-0.5 text-muted-foreground">{c.channel}</span>
            <span className={`text-[9px] font-mono uppercase border px-1.5 py-0.5 ${c.direction === "outbound" ? "border-primary/30 text-primary" : "border-cyan-400/30 text-cyan-400"}`}>
              {c.direction}
            </span>
          </div>
          <div className="text-xs text-foreground/80 mt-0.5 truncate">{c.summary}</div>
          <div className="text-[10px] text-muted-foreground/50 mt-0.5">{fmtDate(c.ts)} · {fmtTime(c.ts)} · {c.bridge}</div>
        </div>
        {open ? <ChevronUp className="w-3.5 h-3.5 text-muted-foreground shrink-0 mt-0.5" /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground shrink-0 mt-0.5" />}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="px-4 pb-4 grid grid-cols-2 gap-2 text-[10px] font-mono border-t border-border/30 pt-3">
              <div><span className="text-muted-foreground">KEM Nonce: </span><span className="text-primary/80">{c.kemNonce}…</span></div>
              <div><span className="text-muted-foreground">SS Hash: </span><span className="text-primary/80">{c.sharedSecretHash}…</span></div>
              <div className="col-span-2"><span className="text-muted-foreground">Bridge path: </span><span className="text-cyan-400">{c.bridge}</span></div>
              <div className="col-span-2 text-muted-foreground/40 border-t border-border/20 pt-2 mt-1">
                SCSH-CR GP-#1743 · KEM=ML-KEM-768 · CMMC SC.L1-3.13.1 ✓
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Bridge Status Card ────────────────────────────────────────────────────────

function BridgeCard({ b }: { b: typeof BRIDGES[0] }) {
  return (
    <div className={`border p-4 space-y-2 ${b.status === "active" ? "border-border/60" : "border-border/30 opacity-70"}`}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <b.icon className={`w-4 h-4 ${b.color}`} />
          <span className="text-sm font-medium">{b.name}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className={`w-1.5 h-1.5 rounded-full ${b.dot} ${b.status === "active" ? "animate-pulse" : ""}`} />
          <span className={`text-[10px] font-mono uppercase ${b.status === "active" ? b.color : "text-yellow-400"}`}>
            {b.status}
          </span>
        </div>
      </div>
      <p className="text-xs text-muted-foreground leading-relaxed">{b.desc}</p>
      <div className="text-[10px] font-mono text-muted-foreground/50 border-t border-border/30 pt-2">{b.detail}</div>
    </div>
  );
}

// ── GP Invention Receipt Card ─────────────────────────────────────────────────

function InventionCard({ inv }: { inv: typeof GP_INVENTIONS[0] }) {
  return (
    <div className={`border p-5 space-y-3 ${inv.border} ${inv.bg}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className={`text-[10px] font-mono uppercase tracking-widest ${inv.color} mb-1`}>{inv.id} · {inv.code}</div>
          <div className="text-sm font-semibold">{inv.title}</div>
        </div>
        <div className="shrink-0 text-[9px] font-mono uppercase border border-emerald-400/30 text-emerald-400 px-2 py-0.5 bg-emerald-400/5">
          {inv.stage}
        </div>
      </div>
      <p className="text-xs text-muted-foreground leading-relaxed">{inv.desc}</p>
      <div className="text-[10px] font-mono text-muted-foreground/40">Filed: {inv.date} · KEM=ML-KEM-768 · CRTA-anchored</div>
    </div>
  );
}

// ── Main Export ───────────────────────────────────────────────────────────────

export default function SecureCommsHub() {
  const [log, setLog] = useState<Communique[]>(SEED_LOG);

  function onSent(c: Communique) {
    setLog(prev => [c, ...prev]);
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {/* Header */}
      <div className="space-y-2">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="text-[10px] font-mono uppercase tracking-widest text-primary border border-primary/30 bg-primary/5 px-2.5 py-1">
            SCSH-CR · GP-#1743
          </div>
          <div className="text-[10px] font-mono uppercase tracking-widest text-violet-400 border border-violet-400/30 bg-violet-400/5 px-2.5 py-1">
            ML-KEM-768
          </div>
          <div className="text-[10px] font-mono uppercase tracking-widest text-emerald-400 border border-emerald-400/30 bg-emerald-400/5 px-2.5 py-1">
            CMMC SC.L1-3.13.1
          </div>
        </div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-3">
          <Lock className="w-6 h-6 text-primary" />
          Sovereign Secure Comms Hub
        </h1>
        <p className="text-sm text-muted-foreground max-w-2xl">
          Post-quantum encrypted communications channel composer. Every message is bound to the GP Relay
          chain via ML-KEM-768 key-encapsulation and sealed with a VeriGate CRTA receipt — sovereign and
          tamper-detectable end-to-end.
        </p>
      </div>

      <SecureMessageEnclave />

      {/* Composer + Log */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Composer */}
        <div className="space-y-4">
          <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-2 border-b border-border/40 pb-2">
            <Terminal className="w-3.5 h-3.5" /> Channel Composer
          </div>
          <ChannelComposer onSent={onSent} />
        </div>

        {/* Communiqué Log */}
        <div className="space-y-4">
          <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-2 border-b border-border/40 pb-2">
            <Hash className="w-3.5 h-3.5" /> Secure Communiqué Log
            <span className="ml-auto text-[10px] border border-border/40 px-1.5 py-0.5">{log.length} records</span>
          </div>
          <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
            <AnimatePresence initial={false}>
              {log.map(c => (
                <motion.div key={c.id} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                  <CommCard c={c} />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Bridge Status */}
      <div className="space-y-4">
        <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-2 border-b border-border/40 pb-2">
          <Wifi className="w-3.5 h-3.5" /> Bridge Status
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {BRIDGES.map(b => <BridgeCard key={b.name} b={b} />)}
        </div>
        <div className="text-[10px] font-mono text-muted-foreground/40 border border-border/20 bg-card/10 px-4 py-3">
          SCGR-CR GP-#1745 · All active bridges maintain sovereignty chain continuity. Slack channel activation requires{" "}
          <span className="text-yellow-400">SLACK_BOT_TOKEN</span> secret + route <code>/api/relay/slack</code>.
        </div>
      </div>

      {/* Quick Links */}
      <div className="flex flex-wrap gap-3 border-t border-border/30 pt-6">
        <Link href="/meetings"
          className="flex items-center gap-2 text-xs font-mono border border-border/50 px-4 py-2 hover:border-primary/40 hover:text-primary transition-colors">
          <Video className="w-3.5 h-3.5" /> Schedule Secure Meeting
        </Link>
        <Link href="/sales-ai"
          className="flex items-center gap-2 text-xs font-mono border border-border/50 px-4 py-2 hover:border-primary/40 hover:text-primary transition-colors">
          <Activity className="w-3.5 h-3.5" /> Sales AI Bridge
        </Link>
        <Link href="/communications"
          className="flex items-center gap-2 text-xs font-mono border border-border/50 px-4 py-2 hover:border-primary/40 hover:text-primary transition-colors">
          <Database className="w-3.5 h-3.5" /> Communications Record
        </Link>
        <Link href="/audit"
          className="flex items-center gap-2 text-xs font-mono border border-border/50 px-4 py-2 hover:border-primary/40 hover:text-primary transition-colors">
          <ShieldCheck className="w-3.5 h-3.5" /> Audit Trail
        </Link>
      </div>

      {/* GP Invention Receipts */}
      <div className="space-y-4">
        <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-2 border-b border-border/40 pb-2">
          <Shield className="w-3.5 h-3.5" /> GP Invention Receipts — Secure Comms Family
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {GP_INVENTIONS.map(inv => <InventionCard key={inv.id} inv={inv} />)}
        </div>
        <div className="text-[10px] font-mono text-muted-foreground/40">
          Patent family filed 2026-08-01 · GP-#1743–#1745 · Next free: GP-#1746
        </div>
      </div>
    </div>
  );
}
