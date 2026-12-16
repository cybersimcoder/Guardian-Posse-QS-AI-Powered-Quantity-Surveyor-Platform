/**
 * AI Governer Cybersecurity Stack
 * SpiderClaw VPS³ enforcement → SIEM → compliance posture → AI Governer chain
 */
import { useState, useEffect } from 'react';
import { Link } from 'wouter';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Shield, Cpu, Lock, Zap, FileCheck, AlertTriangle,
  Activity, Database, ArrowDown, CheckCircle2, Radio,
  Eye, Server, Network, ChevronRight,
} from 'lucide-react';

// ── Brand tokens ──────────────────────────────────────────────────────────────
const C = {
  violet:    '#8B5CF6',
  violetDim: '#8B5CF620',
  cyan:      '#00E5FF',
  cyanDim:   '#00E5FF14',
  gold:      '#F2A900',
  red:       '#EF4444',
  redDim:    '#EF444420',
  indigo:    '#6366F1',
  indigoDim: '#6366F118',
  teal:      '#14B8A6',
  tealDim:   '#14B8A616',
  green:     '#22C55E',
};

// ── Live simulated metrics ────────────────────────────────────────────────────
function usePulse(interval = 1800) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick(t => t + 1), interval);
    return () => clearInterval(id);
  }, [interval]);
  return tick;
}

function useLiveCounter(base: number, variance: number, interval = 2200) {
  const [val, setVal] = useState(base);
  useEffect(() => {
    const id = setInterval(() => {
      setVal(base + Math.floor(Math.random() * variance));
    }, interval);
    return () => clearInterval(id);
  }, [base, variance, interval]);
  return val;
}

// ── Reusable components ───────────────────────────────────────────────────────
function LayerBox({
  color, dimColor, icon, title, tag, children, delay = 0,
}: {
  color: string; dimColor: string; icon: React.ReactNode;
  title: string; tag: string; children: React.ReactNode; delay?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay, duration: 0.5 }}
      className="rounded-xl border p-5 relative overflow-hidden"
      style={{ borderColor: `${color}40`, background: dimColor }}
    >
      <div className="flex items-start gap-3 mb-4">
        <div className="p-2 rounded-lg border" style={{ borderColor: `${color}35`, background: `${color}18`, color }}>
          {icon}
        </div>
        <div>
          <div className="text-[13px] font-mono uppercase tracking-[0.28em] mb-0.5" style={{ color: `${color}90` }}>{tag}</div>
          <div className="text-base font-bold text-white/90 leading-tight">{title}</div>
        </div>
      </div>
      {children}
    </motion.div>
  );
}

function Spec({ label, value, color = 'text-white/70' }: { label: string; value: string; color?: string }) {
  return (
    <div className="flex items-center justify-between py-1 border-b border-white/5 last:border-0">
      <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">{label}</span>
      <span className={`text-[13px] font-mono font-bold ${color}`}>{value}</span>
    </div>
  );
}

function FlowArrow({ color = C.violet, label }: { color?: string; label?: string }) {
  return (
    <div className="flex flex-col items-center gap-1 my-1">
      <motion.div
        animate={{ scaleY: [1, 1.1, 1], opacity: [0.4, 0.8, 0.4] }}
        transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
        className="w-px h-6"
        style={{ background: `linear-gradient(to bottom, ${color}90, ${color}30)` }}
      />
      {label && (
        <span className="text-[8px] font-mono uppercase tracking-widest px-1.5 py-0.5 rounded" style={{ color, background: `${color}15` }}>
          {label}
        </span>
      )}
      <div className="w-0 h-0 border-l-[4px] border-r-[4px] border-t-[5px] border-transparent" style={{ borderTopColor: `${color}70` }} />
    </div>
  );
}

function LiveDot({ color = C.green }: { color?: string }) {
  return (
    <span className="relative inline-flex w-2 h-2 shrink-0">
      <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-50" style={{ background: color }} />
      <span className="relative inline-flex rounded-full w-2 h-2" style={{ background: color }} />
    </span>
  );
}

// ── SIEM event stream mock ────────────────────────────────────────────────────
const SIEM_EVENTS = [
  { sev: 'INFO',  msg: 'SpiderClaw enforcement node heartbeat — chain head 0xA3F…',   color: 'text-green-400' },
  { sev: 'INFO',  msg: 'CRTA receipt sealed — relay hop 441, latency 0.8ms',        color: 'text-green-400' },
  { sev: 'WARN',  msg: 'Anomalous packet pattern on relay channel 3 — investigating', color: 'text-amber-400' },
  { sev: 'INFO',  msg: 'Compliance posture scan complete — 108/110 CMMC practices satisfied', color: 'text-cyan-400' },
  { sev: 'INFO',  msg: 'VeriGate seal issued — governance receipt GR-20260718-8832', color: 'text-violet-300' },
  { sev: 'BLOCK', msg: 'SpiderClaw blocked unauthorized C2 command — receipt sealed',  color: 'text-red-400' },
  { sev: 'INFO',  msg: 'AI Governer agent: posture delta computed — no regression',  color: 'text-violet-300' },
  { sev: 'INFO',  msg: 'CRTA chain epoch rotation — new prevRelayTag anchored',      color: 'text-green-400' },
];

function SiemStream() {
  const tick = usePulse(1400);
  const idx = tick % SIEM_EVENTS.length;
  const visible = [
    SIEM_EVENTS[(idx - 2 + SIEM_EVENTS.length) % SIEM_EVENTS.length],
    SIEM_EVENTS[(idx - 1 + SIEM_EVENTS.length) % SIEM_EVENTS.length],
    SIEM_EVENTS[idx],
  ];
  return (
    <div className="space-y-1 mt-3">
      {visible.map((ev, i) => (
        <motion.div
          key={`${tick}-${i}`}
          initial={i === 2 ? { opacity: 0, x: -8 } : undefined}
          animate={{ opacity: i === 0 ? 0.35 : i === 1 ? 0.65 : 1 }}
          transition={{ duration: 0.35 }}
          className="flex items-start gap-2 text-[13px] font-mono leading-snug"
        >
          <span className={`shrink-0 font-bold uppercase w-10 ${ev.color}`}>{ev.sev}</span>
          <span className="text-muted-foreground/60 truncate">{ev.msg}</span>
        </motion.div>
      ))}
    </div>
  );
}

// ── Compliance posture bar ────────────────────────────────────────────────────
const POSTURE_ITEMS = [
  { label: 'CMMC L2 — 110 Practices', score: 108, total: 110, color: C.teal },
  { label: 'IEC 62443 Zone Controls',  score: 47,  total: 52,  color: C.cyan },
  { label: 'FedRAMP AC / AU Controls', score: 61,  total: 65,  color: C.indigo },
  { label: 'NIST CSF Core Functions',  score: 22,  total: 23,  color: C.violet },
];

function PostureBar({ label, score, total, color }: { label: string; score: number; total: number; color: string }) {
  const pct = Math.round((score / total) * 100);
  return (
    <div className="mb-3">
      <div className="flex items-center justify-between mb-1">
        <span className="text-[13px] font-mono text-muted-foreground/60 uppercase tracking-widest">{label}</span>
        <span className="text-[13px] font-mono font-bold" style={{ color }}>{score}/{total} — {pct}%</span>
      </div>
      <div className="h-1.5 rounded-full bg-white/5 overflow-hidden">
        <motion.div
          className="h-full rounded-full"
          initial={{ width: 0 }}
          whileInView={{ width: `${pct}%` }}
          viewport={{ once: true }}
          transition={{ duration: 1.2, delay: 0.3, ease: 'easeOut' }}
          style={{ background: color }}
        />
      </div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export default function AiGovernerCyber() {
  const receipts   = useLiveCounter(58320, 40, 2200);
  const blocked    = useLiveCounter(124, 3, 3500);
  const latency    = useLiveCounter(0, 1, 900); // shows 0ms or 1ms
  const postureScore = 97;

  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* ── HERO ──────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden pt-36 pb-20 px-6">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] rounded-full bg-violet-600/8 blur-[100px]" />
          <div className="absolute top-10 left-1/3 w-[300px] h-[200px] rounded-full bg-red-500/5 blur-[60px]" />
          <div className="absolute top-10 right-1/3 w-[300px] h-[200px] rounded-full bg-indigo-500/5 blur-[60px]" />
        </div>
        <div className="container mx-auto max-w-5xl relative z-10">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="text-center"
          >
            <div className="inline-flex items-center gap-2 mb-6 px-3 py-1.5 rounded-full border text-[13px] font-mono uppercase tracking-widest"
              style={{ borderColor: `${C.violet}40`, background: `${C.violet}12`, color: C.violet }}>
              <LiveDot color={C.green} />
              AI Governer Cybersecurity Stack — Live
            </div>

            <div className="inline-flex items-baseline gap-1.5 mb-4">
              <span
                className="text-[56px] md:text-[72px] font-black tracking-tight leading-none"
                style={{ background: `linear-gradient(135deg, ${C.red} 0%, ${C.violet} 50%, ${C.cyan} 100%)`,
                         WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text' }}
              >
                AI Governer
              </span>
              <sup className="text-[14px] font-black font-mono" style={{ color: C.cyan }}>RTOS</sup>
            </div>

            <h1 className="text-xl md:text-2xl font-semibold text-white/80 mb-3">
              VPS³ SpiderClaw · SIEM · Compliance Posture · AI Governance
            </h1>
            <p className="text-muted-foreground max-w-2xl mx-auto leading-relaxed mb-8">
              SpiderClaw enforces at the network layer — <span className="text-white/70 font-semibold">&lt;1ms enforcement</span> per
              relay hop. Every enforcement event is HMAC-sealed into the audit chain, continuously mapped to your
              compliance posture, and wrapped in an AI Governer governance receipt.
              The posture agent runs autonomously — no human in the loop required.
            </p>

            {/* Live KPIs */}
            <div className="inline-grid grid-cols-2 md:grid-cols-4 gap-4 p-4 rounded-xl border border-border/40 bg-white/2">
              {[
                { label: 'Enforcement Latency', val: `${latency < 1 ? '<' : ''}1ms`, color: C.red, icon: <Zap className="w-3.5 h-3.5" /> },
                { label: 'Receipts Issued',     val: receipts.toLocaleString(), color: C.violet, icon: <FileCheck className="w-3.5 h-3.5" /> },
                { label: 'C2 Blocks',           val: blocked.toString(), color: C.red, icon: <Shield className="w-3.5 h-3.5" /> },
                { label: 'Posture Score',        val: `${postureScore}%`, color: C.teal, icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
              ].map(kpi => (
                <div key={kpi.label} className="text-center px-3 py-2">
                  <div className="flex items-center justify-center gap-1 mb-1" style={{ color: kpi.color }}>{kpi.icon}</div>
                  <div className="text-2xl font-black font-mono" style={{ color: kpi.color }}>{kpi.val}</div>
                  <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground/50 mt-0.5">{kpi.label}</div>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── ARCHITECTURE STACK ────────────────────────────────────────── */}
      <section className="py-16 px-6 border-t border-border/30">
        <div className="container mx-auto max-w-3xl">
          <motion.div initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} className="text-center mb-12">
            <p className="text-[13px] font-mono uppercase tracking-[0.3em] mb-2" style={{ color: C.violet }}>Stack Architecture</p>
            <h2 className="text-3xl font-bold mb-2">Four Layers. One Platform.</h2>
            <p className="text-muted-foreground max-w-xl mx-auto text-sm">
              Each layer seals its evidence into the layer above it. By the time a governance receipt is issued,
              the full chain of custody — enforcement through compliance — is cryptographically bound.
            </p>
          </motion.div>

          {/* ── Layer 1: Network Perimeter ── */}
          <LayerBox color={C.red} dimColor={C.redDim} icon={<Network className="w-5 h-5" />}
            title="SpiderClaw VPS³ Enforcement Node" tag="Layer 1 — Network Enforcement" delay={0.05}>
            <p className="text-sm text-muted-foreground/70 leading-relaxed mb-4">
              SpiderClaw runs on a VPS deployment as the Guardian Posse command-and-control enforcement layer.
              Every relay hop is inspected at the packet level. Unauthorized C2 commands are blocked
              before execution — the enforcement decision is sealed into a CRTA chain receipt in the same
              operation, under <strong className="text-white/70">1ms total latency</strong>.
            </p>
            <div className="grid grid-cols-2 gap-3 mb-3">
              <div className="rounded-lg border border-white/8 bg-white/2 p-3">
                <div className="text-[13px] font-mono uppercase tracking-widest text-red-400/70 mb-2">VPS³ Architecture</div>
                <Spec label="Layer" value="Verification-Proof-Seal³" color="text-red-300" />
                <Spec label="Enforcement" value="Packet-level, pre-exec" color="text-red-300" />
                <Spec label="Latency target" value="< 1ms per hop" color="text-green-400" />
                <Spec label="Chain type" value="CRTA / relay-epoch" color="text-red-300" />
              </div>
              <div className="rounded-lg border border-white/8 bg-white/2 p-3">
                <div className="text-[13px] font-mono uppercase tracking-widest text-red-400/70 mb-2">Enforcement Actions</div>
                <Spec label="ALLOW + seal" value="Receipted pass-through" color="text-green-400" />
                <Spec label="BLOCK + seal" value="Receipted kill + alert" color="text-red-400" />
                <Spec label="QUARANTINE" value="Isolate + evidence hold" color="text-amber-400" />
                <Spec label="REPLAY detect" value="CRTA prevTag mismatch" color="text-red-300" />
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['GP-#138 C2P-CR', 'GP-#139 ZCR-SR', 'GP-#140 TIA-CR', 'GP-#141 RoE-BR', 'GP-#142 ZTA-SR', 'GP-#143 GPC-CR'].map(p => (
                <span key={p} className="text-[13px] font-mono px-2 py-0.5 rounded border border-red-500/20 text-red-400/70">{p}</span>
              ))}
            </div>
          </LayerBox>

          <FlowArrow color={C.red} label="HMAC-keyed events" />

          {/* ── Layer 2: SIEM ── */}
          <LayerBox color={C.indigo} dimColor={C.indigoDim} icon={<Activity className="w-5 h-5" />}
            title="SIEM — Audit, Monitor, Alert" tag="Layer 2 — Security Information & Event Management" delay={0.1}>
            <p className="text-sm text-muted-foreground/70 leading-relaxed mb-4">
              Every SpiderClaw enforcement event streams into the SIEM as an HMAC-keyed audit record.
              The HMAC key ties the audit origin to the enforcement node identity — a forged log entry
              fails the key-ring check immediately. The SIEM correlates across all active governance chains,
              surfaces anomalies, and feeds compliance evidence automatically.
            </p>
            <div className="grid grid-cols-2 gap-3 mb-3">
              <div className="rounded-lg border border-white/8 bg-white/2 p-3">
                <div className="text-[13px] font-mono uppercase tracking-widest text-indigo-400/70 mb-2">Audit Integrity</div>
                <Spec label="Key scheme" value="HMAC-SHA-256 / SHA-384" color="text-indigo-300" />
                <Spec label="Key rotation" value="Local key-ring + KMS" color="text-indigo-300" />
                <Spec label="Tamper detect" value="Per-record HMAC verify" color="text-green-400" />
                <Spec label="Freshness" value="Ingest timestamp bound" color="text-indigo-300" />
              </div>
              <div className="rounded-lg border border-white/8 bg-white/2 p-3">
                <div className="text-[13px] font-mono uppercase tracking-widest text-indigo-400/70 mb-2">Monitoring Scope</div>
                <Spec label="SpiderClaw hops" value="All relay events" color="text-green-400" />
                <Spec label="Governance chains" value="163+ chain heads" color="text-indigo-300" />
                <Spec label="Drift detection" value="CRTA prevTag delta" color="text-indigo-300" />
                <Spec label="AI inference" value="Every model call" color="text-indigo-300" />
              </div>
            </div>
            <div className="rounded-lg border border-indigo-500/20 bg-indigo-500/5 p-3">
              <div className="text-[13px] font-mono uppercase tracking-widest text-indigo-400/60 mb-2 flex items-center gap-2">
                <LiveDot color={C.indigo} />
                Live Event Stream
              </div>
              <SiemStream />
            </div>
          </LayerBox>

          <FlowArrow color={C.indigo} label="compliance evidence" />

          {/* ── Layer 3: Compliance Posture ── */}
          <LayerBox color={C.teal} dimColor={C.tealDim} icon={<Database className="w-5 h-5" />}
            title="Compliance Posture Engine" tag="Layer 3 — Autonomous Posture Assessment" delay={0.15}>
            <p className="text-sm text-muted-foreground/70 leading-relaxed mb-4">
              The AI Governer posture agent continuously consumes the SIEM event stream and maps every event to the
              compliance frameworks you operate under. It runs autonomously — no human ticketing required.
              When a SpiderClaw BLOCK event fires, it automatically satisfies the relevant CMMC IR practice.
              When the SIEM logs a configuration change, it maps to CM. The agent maintains a live posture score
              and generates gap reports on demand.
            </p>
            <div className="mb-4">
              {POSTURE_ITEMS.map(item => (
                <PostureBar key={item.label} {...item} />
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: 'Auto-mapped events', val: '4,821', color: C.teal },
                { label: 'Open gaps',           val: '2',     color: C.gold },
                { label: 'Gap reports issued',  val: '14',    color: C.teal },
              ].map(s => (
                <div key={s.label} className="rounded-lg border border-white/8 bg-white/2 p-2.5 text-center">
                  <div className="text-xl font-black font-mono" style={{ color: s.color }}>{s.val}</div>
                  <div className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest mt-0.5">{s.label}</div>
                </div>
              ))}
            </div>
          </LayerBox>

          <FlowArrow color={C.teal} label="governance receipts" />

          {/* ── Layer 4: AI Governer Chain ── */}
          <LayerBox color={C.violet} dimColor={C.violetDim} icon={<Lock className="w-5 h-5" />}
            title="AI Governer Governance Chain" tag="Layer 4 — End-to-End AI Governance" delay={0.2}>
            <p className="text-sm text-muted-foreground/70 leading-relaxed mb-4">
              The top layer seals the entire stack. Every enforcement event, SIEM alert, posture delta, and
              compliance mapping is wrapped in a VeriGate governance receipt. The Nucleus^RTOS CRTA chain
              binds all prior evidence — a single governance root covers the full enforcement-to-compliance
              lifecycle. This receipt is independently verifiable by any auditor without Guardian Posse infrastructure.
            </p>
            <div className="grid grid-cols-2 gap-3 mb-3">
              <div className="rounded-lg border border-violet-500/20 bg-violet-500/6 p-3">
                <div className="text-[13px] font-mono uppercase tracking-widest text-violet-400/70 mb-2">VeriGate Seal</div>
                <Spec label="Input" value="Enforcement + SIEM + posture" color="text-violet-300" />
                <Spec label="Seal type" value="CRTA hash-chain receipt" color="text-violet-300" />
                <Spec label="Verifiability" value="Offline, independent" color="text-green-400" />
                <Spec label="Custody" value="Tamper-evident, always" color="text-violet-300" />
              </div>
              <div className="rounded-lg border border-violet-500/20 bg-violet-500/6 p-3">
                <div className="text-[13px] font-mono uppercase tracking-widest text-violet-400/70 mb-2">Governance Output</div>
                <Spec label="Per-event receipt" value="Issued in-band" color="text-violet-300" />
                <Spec label="Audit pack" value="Full lifecycle bundle" color="text-violet-300" />
                <Spec label="OSCAL export" value="On demand" color="text-violet-300" />
                <Spec label="Litigation hold" value="Immutable, permanent" color="text-green-400" />
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['VeriGate', 'Nucleus^RTOS', 'GCQ Codec', 'CRTA Chain', '163+ Chains', 'GP-#01–#543'].map(t => (
                <span key={t} className="text-[13px] font-mono px-2 py-0.5 rounded border border-violet-500/25 text-violet-400/70">{t}</span>
              ))}
            </div>
          </LayerBox>

          <FlowArrow color={C.violet} />

          {/* ── Output ── */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.25 }}
            className="rounded-xl border-2 p-5 text-center"
            style={{ borderColor: `${C.violet}50`, background: `${C.violet}10` }}
          >
            <div className="text-[13px] font-mono uppercase tracking-[0.28em] mb-3" style={{ color: C.violet }}>Output</div>
            <div className="text-lg font-bold text-white/90 mb-2">Governance Receipts + Compliance Evidence</div>
            <p className="text-sm text-muted-foreground/60 mb-4 max-w-md mx-auto">
              Immutable · Cryptographically sealed · Independently verifiable · 
              Auditor-ready for CMMC, FedRAMP, NRC, DoD, IEC 62443, and EU AI Act
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {['CMMC L2', 'FedRAMP', 'IEC 62443', 'NERC CIP', 'NRC 10 CFR', 'DoD 5205.07', 'EU AI Act', 'OSCAL'].map(f => (
                <span key={f} className="text-[13px] font-mono font-bold px-2 py-1 rounded border"
                  style={{ color: C.violet, borderColor: `${C.violet}40`, background: `${C.violet}12` }}>
                  {f}
                </span>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── POSTURE AGENT SECTION ─────────────────────────────────────── */}
      <section className="py-16 px-6 border-t border-border/30">
        <div className="container mx-auto max-w-5xl">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            className="text-center mb-12"
          >
            <p className="text-[13px] font-mono uppercase tracking-[0.3em] mb-2" style={{ color: C.teal }}>Autonomous Agent</p>
            <h2 className="text-3xl font-bold mb-2">AI Governer Posture Agent</h2>
            <p className="text-muted-foreground text-sm max-w-xl mx-auto">
              The posture agent runs continuously against the live enforcement and SIEM streams.
              It does not wait for a human to run a scan — every event is mapped, scored, and receipted automatically.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                icon: <Eye className="w-5 h-5" />,
                color: C.indigo,
                title: 'Continuous Collection',
                items: [
                  'Polls SpiderClaw enforcement node events',
                  'Reads HMAC-keyed SIEM audit stream',
                  'Monitors all 163+ governance chain heads for drift',
                  'Consumes AI inference logs from every model in scope',
                  'Ingests VeriGate receipts as they are issued',
                ],
              },
              {
                icon: <Cpu className="w-5 h-5" />,
                color: C.teal,
                title: 'Posture Computation',
                items: [
                  'Maps each event to CMMC, FedRAMP, or IEC 62443 practice',
                  'Scores evidence coverage per practice (satisfied / partial / gap)',
                  'Detects regressions against last known good posture',
                  'Computes practice delta for every 24-hour window',
                  'Prioritizes gaps by severity and framework weight',
                ],
              },
              {
                icon: <FileCheck className="w-5 h-5" />,
                color: C.violet,
                title: 'Governance Output',
                items: [
                  'Issues a signed posture receipt per assessment cycle',
                  'Bundles evidence into OSCAL-ready compliance packages',
                  'Chains posture receipts to the AI Governer governance root',
                  'Generates gap reports with actionable remediation paths',
                  'Feeds evidence directly into audit and litigation hold',
                ],
              },
            ].map(card => (
              <motion.div
                key={card.title}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                className="rounded-xl border p-5"
                style={{ borderColor: `${card.color}35`, background: `${card.color}08` }}
              >
                <div className="flex items-center gap-2 mb-4" style={{ color: card.color }}>
                  {card.icon}
                  <span className="text-sm font-bold text-white/85">{card.title}</span>
                </div>
                <ul className="space-y-2">
                  {card.items.map(item => (
                    <li key={item} className="flex items-start gap-2 text-[13px] text-muted-foreground/60 leading-snug">
                      <ChevronRight className="w-3 h-3 shrink-0 mt-0.5" style={{ color: card.color }} />
                      {item}
                    </li>
                  ))}
                </ul>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── DATA FLOW SUMMARY ─────────────────────────────────────────── */}
      <section className="py-16 px-6 border-t border-border/30 bg-white/1">
        <div className="container mx-auto max-w-5xl">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            className="text-center mb-10"
          >
            <p className="text-[13px] font-mono uppercase tracking-[0.3em] mb-2" style={{ color: C.violet }}>Data Flow</p>
            <h2 className="text-2xl font-bold">What Happens in Under 1ms</h2>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-2 items-center">
            {[
              { n: '01', label: 'Packet arrives at SpiderClaw VPS', color: C.red },
              { n: '02', label: 'Rule evaluated + ALLOW or BLOCK decision', color: C.red },
              { n: '03', label: 'CRTA receipt sealed + SIEM event fired', color: C.indigo },
              { n: '04', label: 'Posture agent maps to compliance practice', color: C.teal },
              { n: '05', label: 'VeriGate governance receipt issued', color: C.violet },
            ].flatMap((step, i) => {
              const nodes = [
                <motion.div
                  key={step.n}
                  initial={{ opacity: 0, scale: 0.94 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.08 }}
                  className="rounded-xl border p-3.5 text-center"
                  style={{ borderColor: `${step.color}35`, background: `${step.color}0C` }}
                >
                  <div className="text-[28px] font-black font-mono opacity-20 leading-none mb-1">{step.n}</div>
                  <div className="text-[13px] text-white/75 leading-snug">{step.label}</div>
                </motion.div>,
              ];
              if (i < 4) nodes.push(
                <div key={`arr-${i}`} className="hidden md:flex justify-center">
                  <ArrowDown className="w-4 h-4 rotate-[-90deg] text-border/50" />
                </div>
              );
              return nodes;
            })}
          </div>
          <p className="text-center text-[13px] font-mono text-muted-foreground/40 uppercase tracking-widest mt-6">
            Steps 01–03 complete within the &lt;1ms enforcement budget · Steps 04–05 run async, typically &lt;50ms
          </p>
        </div>
      </section>

      {/* ── CTAs ──────────────────────────────────────────────────────── */}
      <section className="py-16 px-6 border-t border-border/30">
        <div className="container mx-auto max-w-3xl text-center">
          <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}>
            <h2 className="text-2xl font-bold mb-3">The Complete Stack is Live</h2>
            <p className="text-muted-foreground mb-8 text-sm max-w-xl mx-auto">
              Every layer described here is operational. The enforcement, SIEM integration, posture mapping,
              and governance chain are running — not on a roadmap.
            </p>
            <div className="flex flex-wrap gap-3 justify-center">
              <Link href="/zeroclaw"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg font-mono font-bold text-sm uppercase tracking-wider text-white transition-all hover:opacity-90"
                style={{ background: C.red }}>
                <Radio className="w-4 h-4" />
                SpiderClaw Chain
              </Link>
              <Link href="/ai-governer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg font-mono font-bold text-sm uppercase tracking-wider border text-white transition-all hover:opacity-90"
                style={{ background: C.violet, borderColor: `${C.violet}60` }}>
                <Shield className="w-4 h-4" />
                AI Governer Platform
              </Link>
              <Link href="/cmmc"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg font-mono font-bold text-sm uppercase tracking-wider border transition-all"
                style={{ borderColor: `${C.teal}50`, color: C.teal }}>
                CMMC L2 Posture Map
              </Link>
              <Link href="/contact"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg font-mono font-bold text-sm uppercase tracking-wider border border-border/50 text-muted-foreground hover:text-white hover:border-white/30 transition-all">
                Request Briefing
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

    </div>
  );
}
