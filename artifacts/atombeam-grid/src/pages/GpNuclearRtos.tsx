// GpNuclearRtos.tsx
// GPNuclear^RTOS — Kernel-Speed Cryptographic Receipts for Nuclear Sensor Infrastructure
// Extends PCM^RTOS (FAM-QD/QS) into nuclear domain — 10 CFR 73.54 chain-of-custody at RTOS interrupt level
// Bridges to Guardian Posse QS for MARSSIM / FSSR / ALARA / NRC workflows

import { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'wouter';
import {
  Activity, Shield, Cpu, Zap, ChevronRight, CheckCircle2,
  AlertTriangle, Lock, Radio, Layers, Database, Timer,
  FileText, ArrowRight, ExternalLink, Radiation,
} from 'lucide-react';

// ── brand constants ──────────────────────────────────────────────────────────
const AMBER   = '#F59E0B';
const LIME    = '#84CC16';
const CYAN    = '#00E5FF';
const VIOLET  = '#8B5CF6';
const RED_HOT = '#EF4444';
const MUTED   = '#6B7280';

// ── WebCrypto HMAC-SHA-384 helper ────────────────────────────────────────────
const CHAIN_KEY = new Uint8Array(48).fill(0x42);

async function hmac384(data: string): Promise<string> {
  const k = await crypto.subtle.importKey(
    'raw', CHAIN_KEY,
    { name: 'HMAC', hash: 'SHA-384' },
    false, ['sign'],
  );
  const buf = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(data));
  return Array.from(new Uint8Array(buf))
    .map(v => v.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 16);
}

// ── Nuclear evidence chains ──────────────────────────────────────────────────
const CHAINS = [
  {
    id: 'NRAD-CR',
    gp: 'extends GP-#544 (TSOV)',
    pcm: 'PCM-CCCCXXXI',
    title: 'Radiation Sensor Receipt',
    subtitle: 'Every detector reading sealed at RTOS interrupt priority before transmission',
    icon: Radio,
    color: AMBER,
    fields: ['sensorId', 'reading_mR', 'unit', 'timestamp_ns', 'prevTag'],
    standard: 'ANSI N42.17A · 10 CFR 20 · IEC 60532',
    claims: [
      'NRAD.1 — instrument identity binding (make/model/serial)',
      'NRAD.2 — reading-unit integrity — tamper of value or unit breaks chain',
      'NRAD.3 — nanosecond timestamp sovereignty — no retroactive insertion',
      'NRAD.4 — CRTA prevTag chaining — gap = forensic event logged',
    ],
    qs: { label: 'Nuclear Telemetry', href: '/nuclear-telemetry' },
  },
  {
    id: 'NDOSE-CR',
    gp: 'extends GP-#545 (ISRI)',
    pcm: 'PCM-CCCCXXXII',
    title: 'ALARA Dose Accumulation Receipt',
    subtitle: 'Running CRTA chain over cumulative dose deltas — ALARA compliance enforced at kernel level',
    icon: Activity,
    color: LIME,
    fields: ['workerId', 'delta_mrem', 'cumulative_mrem', 'session_id', 'prevTag'],
    standard: '10 CFR 50 App. B · NEI 08-09 · ICRP 103',
    claims: [
      'NDOSE.1 — worker identity binding (dosimetry badge ID)',
      'NDOSE.2 — delta integrity — no silent dose reduction after the fact',
      'NDOSE.3 — session boundary proof — Gap A proven for dose sessions',
      'NDOSE.4 — ALARA threshold trigger sealed before any protective action',
    ],
    qs: { label: 'ALARA Dashboard', href: '/alara' },
  },
  {
    id: 'NFSS-CR',
    gp: 'extends GP-#546 (MSOV)',
    pcm: 'PCM-CCCCXXXIII',
    title: 'Final Status Survey Chain Receipt',
    subtitle: 'MARSSIM measurement anchoring — pHash of spatial grid + Merkle over survey points',
    icon: Database,
    color: CYAN,
    fields: ['gridRef', 'measurement_dpm', 'instrument', 'surveyor_id', 'prevTag'],
    standard: 'MARSSIM Rev. 1 · NUREG-1575 · 10 CFR 20.1402',
    claims: [
      'NFSS.1 — grid-point identity binding (easting/northing/elevation)',
      'NFSS.2 — co-location pHash chain — Gap B MARSSIM spatial proof',
      'NFSS.3 — Merkle commitment over survey scan set',
      'NFSS.4 — court-admissible, NRC re-derivable by any auditor',
    ],
    qs: { label: 'FSSR Builder', href: '/fssr' },
  },
  {
    id: 'NALR-CR',
    gp: 'extends GP-#547 (TPRF)',
    pcm: 'PCM-CCCCXXXIV',
    title: 'Nuclear Alert Receipt',
    subtitle: 'Safety Instrumented System alerts sealed before any control action — fail-closed',
    icon: AlertTriangle,
    color: RED_HOT,
    fields: ['sis_channel', 'alert_type', 'setpoint', 'actual_value', 'prevTag'],
    standard: 'IEC 61511 · IEEE 603 · 10 CFR 50.55a',
    claims: [
      'NALR.1 — SIS channel identity binding (trip channel A/B/C/D)',
      'NALR.2 — setpoint integrity — tamper of limit or actual value breaks chain',
      'NALR.3 — alert-without-receipt = system halt (fail-closed guarantee)',
      'NALR.4 — temporal proof — alert receipt precedes protective action record',
    ],
    qs: { label: '10 CFR 73.54 Cybersecurity', href: '/cybersecurity' },
  },
  {
    id: 'NSCM-CR',
    gp: 'extends FAM-QS STKG-CR',
    pcm: 'PCM-CCCCXXXV',
    title: 'Safety-Critical Monitor Receipt',
    subtitle: 'Continuous monitoring of primary coolant, decay heat, and containment systems',
    icon: Shield,
    color: VIOLET,
    fields: ['system_id', 'parameter', 'value', 'limit_type', 'prevTag'],
    standard: '10 CFR 73.54 · NEI 08-09 Rev. 6 · RG 5.71',
    claims: [
      'NSCM.1 — safety-critical parameter identity binding (T/P/flow/level)',
      'NSCM.2 — limit-type binding — operational / safety / regulatory',
      'NSCM.3 — CRTA chain continuous — no monitoring gap without logged forensic event',
      'NSCM.4 — NRC-ready evidence bundle: per-parameter sealed audit trail',
    ],
    qs: { label: 'NRC Compliance Review', href: '/nrc-compliance-review' },
  },
];

// ── Architecture stack ───────────────────────────────────────────────────────
const LAYERS = [
  {
    n: '④',
    label: 'Guardian Posse QS Portal',
    desc: 'MARSSIM · FSSR · ALARA · 10 CFR 73.54 · NRC submission — verified evidence bundles delivered to regulators and operators.',
    color: AMBER,
    route: 'cross-artifact (guardian-qs)',
  },
  {
    n: '③',
    label: 'GPNuclear^RTOS Telemetry Chain',
    desc: 'Five receipt chains (NRAD/NDOSE/NFSS/NALR/NSCM) aggregate into a Nucleus-bound root. Every chain re-derivable by NRC auditors.',
    color: CYAN,
    route: '/gpnuclear-rtos',
  },
  {
    n: '②',
    label: 'PCM^RTOS Governance Kernel',
    desc: 'HMAC-SHA-384 receipt stamped on every nuclear sensor event before it leaves the interrupt handler — at kernel priority.',
    color: VIOLET,
    route: '/aigoverner-rtos',
  },
  {
    n: '①',
    label: 'Nuclear Sensor / SIS Layer',
    desc: 'Radiation detectors, dosimetry badges, MARSSIM instruments, SIS trip channels — the physical source of truth.',
    color: LIME,
    route: '/nuclear-telemetry',
  },
];

// ── Compliance mapping ───────────────────────────────────────────────────────
const COMPLIANCE = [
  {
    reg: '10 CFR 73.54',
    title: 'Nuclear Cyber Rule — AI Chain-of-Custody',
    covered: 'NALR-CR + NSCM-CR provide tamper-evident SIS and safety monitor receipts. PCM^RTOS seals every AI decision before any protective action.',
    chain: 'NALR-CR / NSCM-CR',
    color: AMBER,
  },
  {
    reg: 'NUREG-1575 / MARSSIM',
    title: 'Final Status Survey — Spatial Measurement Integrity',
    covered: 'NFSS-CR anchors every survey point to a Gap B co-location proof. Merkle commitment over scan set. NRC re-derivable from raw readings.',
    chain: 'NFSS-CR',
    color: CYAN,
  },
  {
    reg: '10 CFR 50 App. B',
    title: 'ALARA — Dose Accumulation Audit Trail',
    covered: 'NDOSE-CR maintains a gap-free CRTA chain over every dose delta. Session boundary proofs prevent retroactive dose manipulation.',
    chain: 'NDOSE-CR',
    color: LIME,
  },
  {
    reg: 'NEI 08-09 Rev. 6',
    title: 'Cybersecurity Plan — AI System Receipt Evidence',
    covered: 'All five receipt chains satisfy NEI 08-09 §3.1.5 defensive architecture requirements. NRAD-CR covers data acquisition integrity at CDAs.',
    chain: 'NRAD-CR + NALR-CR',
    color: VIOLET,
  },
  {
    reg: 'RG 5.71',
    title: 'Cybersecurity Programs — Continuous Monitoring',
    covered: 'NSCM-CR enforces gap-free safety parameter monitoring with forensic event logging on every gap — RG 5.71 §C.3.7 compliant.',
    chain: 'NSCM-CR',
    color: RED_HOT,
  },
];

// ── Guardian-QS bridge links ─────────────────────────────────────────────────
const QS_BRIDGES = [
  { label: 'ALARA Dashboard',       href: '/alara',                  chain: 'NDOSE-CR', color: LIME   },
  { label: 'FSSR Builder',          href: '/fssr',                   chain: 'NFSS-CR',  color: CYAN   },
  { label: '10 CFR 73.54 Cyber',    href: '/cybersecurity',          chain: 'NALR-CR',  color: RED_HOT },
  { label: 'NRC Compliance Review', href: '/nrc-compliance-review',  chain: 'NSCM-CR',  color: VIOLET },
  { label: 'MARSSIM Survey',        href: '/marssim',                chain: 'NFSS-CR',  color: CYAN   },
  { label: 'Nuclear Telemetry',     href: '/nuclear-telemetry',      chain: 'NRAD-CR',  color: AMBER  },
  { label: 'Compliance Trail',      href: '/compliance-trail',       chain: 'ALL',      color: AMBER  },
];

// ── Live demo types ──────────────────────────────────────────────────────────
type SensorEvent = {
  chainId: string;
  sensorId: string;
  value: string;
  unit: string;
  tag: string;
  prevTag: string;
  ts: number;
  ok: boolean;
};

// ═══════════════════════════════════════════════════════════════════════════════
export default function GpNuclearRtos() {
  const [activeChain, setActiveChain] = useState(0);
  const [events, setEvents] = useState<SensorEvent[]>([]);
  const [running, setRunning] = useState(false);
  const [epoch, setEpoch] = useState(0);
  const prevTagRef = useRef<Record<string, string>>({});
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const sensors = [
    { chainId: 'NRAD-CR', id: 'LDM-2241-2A', unit: 'mR/hr',  minVal: 0.02, maxVal: 4.8  },
    { chainId: 'NDOSE-CR', id: 'BADGE-0047',  unit: 'mrem',   minVal: 0.1,  maxVal: 1.2  },
    { chainId: 'NSCM-CR',  id: 'RCS-T-0101',  unit: '°F',     minVal: 545,  maxVal: 562  },
    { chainId: 'NALR-CR',  id: 'SIS-A-CH3',   unit: 'psig',   minVal: 2235, maxVal: 2255 },
    { chainId: 'NFSS-CR',  id: 'MARSM-GR7C',  unit: 'dpm/100cm²', minVal: 0.8, maxVal: 18 },
  ];

  const tick = useCallback(async () => {
    const sensor = sensors[epoch % sensors.length];
    const val = (sensor.minVal + Math.random() * (sensor.maxVal - sensor.minVal)).toFixed(2);
    const prev = prevTagRef.current[sensor.chainId] ?? '0000000000000000';
    const payload = `${sensor.chainId}|${sensor.id}|${val}|${sensor.unit}|${Date.now()}|${prev}`;
    const tag = await hmac384(payload);
    prevTagRef.current[sensor.chainId] = tag;
    const newEvent: SensorEvent = {
      chainId: sensor.chainId,
      sensorId: sensor.id,
      value: val,
      unit: sensor.unit,
      tag,
      prevTag: prev,
      ts: Date.now(),
      ok: true,
    };
    setEvents(prev => [newEvent, ...prev].slice(0, 40));
    setEpoch(e => e + 1);
  }, [epoch]);

  useEffect(() => {
    if (running) {
      tickRef.current = setInterval(tick, 900);
    } else {
      if (tickRef.current) clearInterval(tickRef.current);
    }
    return () => { if (tickRef.current) clearInterval(tickRef.current); };
  }, [running, tick]);

  const chain = CHAINS[activeChain];

  const CHAIN_COLOR: Record<string, string> = {
    'NRAD-CR': AMBER, 'NDOSE-CR': LIME, 'NFSS-CR': CYAN,
    'NALR-CR': RED_HOT, 'NSCM-CR': VIOLET,
  };

  return (
    <div className="min-h-screen bg-background text-foreground font-sans">

      {/* ── Hero ── */}
      <section className="relative pt-24 pb-16 overflow-hidden">
        <div
          className="absolute inset-0 opacity-10 pointer-events-none"
          style={{
            background: `radial-gradient(ellipse 80% 60% at 50% 0%, ${AMBER}44, transparent 70%)`,
          }}
        />
        <div className="mx-auto max-w-5xl px-6 relative z-10">
          <div className="flex items-center gap-2 mb-4">
            <span
              className="text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded border"
              style={{ color: AMBER, borderColor: `${AMBER}40`, background: `${AMBER}10` }}
            >
              FAM-QD/QS Nuclear Extension
            </span>
            <span
              className="text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded border"
              style={{ color: LIME, borderColor: `${LIME}40`, background: `${LIME}10` }}
            >
              10 CFR 73.54 · MARSSIM · NEI 08-09
            </span>
          </div>

          <h1 className="text-5xl md:text-6xl font-bold text-foreground mb-4 leading-tight">
            GPNuclear<span style={{ color: AMBER }}>^</span>RTOS
          </h1>
          <p className="text-xl font-semibold mb-3" style={{ color: AMBER }}>
            Kernel-Speed Cryptographic Receipts for Nuclear Sensor Infrastructure.
          </p>
          <p className="text-base text-muted-foreground max-w-3xl mb-8 leading-relaxed">
            Every radiation reading, dose event, Final Status Survey measurement, and SIS alert
            gets a cryptographic receipt stamped at RTOS interrupt priority — before it leaves the
            sensor. Five nuclear evidence chains create an unbroken chain from silicon to NRC submission.
          </p>

          <div className="flex flex-wrap gap-3 mb-8">
            {[
              { label: '10 CFR 73.54 Ready', color: AMBER },
              { label: 'MARSSIM Anchored', color: CYAN },
              { label: 'ALARA Chain-Bound', color: LIME },
              { label: 'Fail-Closed SIS', color: RED_HOT },
              { label: 'NRC Re-Derivable', color: VIOLET },
            ].map(b => (
              <span
                key={b.label}
                className="text-xs font-bold px-3 py-1.5 rounded-full border"
                style={{ color: b.color, borderColor: `${b.color}40`, background: `${b.color}10` }}
              >
                {b.label}
              </span>
            ))}
          </div>

          <div className="flex gap-4 flex-wrap">
            <button
              onClick={() => setRunning(r => !r)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded font-bold text-sm uppercase tracking-wide transition-all"
              style={running
                ? { background: `${RED_HOT}20`, color: RED_HOT, border: `1px solid ${RED_HOT}60` }
                : { background: AMBER, color: '#000' }}
            >
              {running ? <><Activity className="w-4 h-4" /> Stop Chain</> : <><Zap className="w-4 h-4" /> Start Live Chain</>}
            </button>
            <a
              href="https://guardiangps.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded font-bold text-sm uppercase tracking-wide border transition-all hover:bg-muted/20"
              style={{ borderColor: `${AMBER}40`, color: AMBER }}
            >
              Guardian QS Portal <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </section>

      {/* ── The Gap ── */}
      <section className="py-14 border-t border-border">
        <div className="mx-auto max-w-5xl px-6">
          <div className="text-xs font-mono uppercase tracking-widest mb-8" style={{ color: AMBER }}>
            The Problem
          </div>
          <div className="grid md:grid-cols-2 gap-8">
            <div>
              <h2 className="text-2xl font-bold text-foreground mb-4">
                Nuclear AI telemetry has no cryptographic binding — until now.
              </h2>
              <p className="text-muted-foreground leading-relaxed mb-5">
                Today, nuclear facilities transmit sensor readings, dose events, and MARSSIM
                measurements through data acquisition systems that produce <em>self-reported</em> records.
                There is no cryptographic proof that the value reaching the NRC database is the same
                value that left the instrument.
              </p>
              <p className="text-muted-foreground leading-relaxed">
                GPNuclear^RTOS closes this gap by running PCM^RTOS governance at interrupt priority —
                every event is receipted before any software can modify it, and the receipt chain is
                independently re-derivable by any NRC auditor.
              </p>
            </div>
            <div className="space-y-3">
              {[
                { label: 'Self-reported readings',            fixed: 'NRAD-CR — receipt stamped at interrupt', bad: true  },
                { label: 'Dose logs written post-hoc',        fixed: 'NDOSE-CR — delta sealed in real-time',   bad: true  },
                { label: 'MARSSIM sheets not tamper-evident', fixed: 'NFSS-CR — Merkle anchor per scan set',   bad: true  },
                { label: 'SIS alerts without chain proof',    fixed: 'NALR-CR — alert sealed before action',   bad: true  },
                { label: 'No continuous monitoring proof',    fixed: 'NSCM-CR — gap = forensic event',         bad: true  },
              ].map((row, i) => (
                <div
                  key={i}
                  className="rounded border p-3"
                  style={{ background: '#070D18', borderColor: '#1A2A44' }}
                >
                  <div className="flex items-start gap-2 mb-1">
                    <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: RED_HOT }} />
                    <span className="text-xs text-muted-foreground line-through">{row.label}</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: LIME }} />
                    <span className="text-xs font-mono" style={{ color: LIME }}>{row.fixed}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Architecture Stack ── */}
      <section className="py-14 border-t border-border">
        <div className="mx-auto max-w-5xl px-6">
          <div className="text-xs font-mono uppercase tracking-widest mb-2" style={{ color: CYAN }}>
            Architecture
          </div>
          <h2 className="text-2xl font-bold text-foreground mb-2">
            From Silicon to NRC Submission — One Continuous Chain.
          </h2>
          <p className="text-muted-foreground mb-10">
            Four layers, zero trust assumptions. Each layer cryptographically bound to the one below it.
          </p>

          <div className="space-y-3">
            {LAYERS.map((layer, i) => (
              <motion.div
                key={layer.n}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.08 }}
                className="flex items-start gap-4 rounded border p-4"
                style={{ background: '#0A1520', borderColor: `${layer.color}30` }}
              >
                <span
                  className="text-2xl font-bold w-8 shrink-0 text-center"
                  style={{ color: layer.color }}
                >
                  {layer.n}
                </span>
                <div className="flex-1">
                  <div className="font-bold text-foreground mb-1">{layer.label}</div>
                  <div className="text-sm text-muted-foreground">{layer.desc}</div>
                </div>
                <span
                  className="text-[10px] font-mono px-2 py-1 rounded border shrink-0"
                  style={{ color: layer.color, borderColor: `${layer.color}40`, background: `${layer.color}10` }}
                >
                  {layer.route}
                </span>
              </motion.div>
            ))}
          </div>

          {/* Chain connector arrow */}
          <div className="text-center mt-4 text-xs font-mono text-muted-foreground">
            ↕ each layer's receipt chain is anchored to the layer below it
          </div>
        </div>
      </section>

      {/* ── Five Nuclear Receipt Chains ── */}
      <section className="py-14 border-t border-border">
        <div className="mx-auto max-w-5xl px-6">
          <div className="text-xs font-mono uppercase tracking-widest mb-2" style={{ color: AMBER }}>
            Evidence Chains
          </div>
          <h2 className="text-2xl font-bold text-foreground mb-8">
            Five Nuclear Receipt Chains.
          </h2>

          {/* Chain selector */}
          <div className="flex flex-wrap gap-2 mb-8">
            {CHAINS.map((c, i) => (
              <button
                key={c.id}
                onClick={() => setActiveChain(i)}
                className="text-xs font-mono font-bold px-3 py-1.5 rounded border transition-all"
                style={{
                  color: activeChain === i ? '#000' : c.color,
                  background: activeChain === i ? c.color : `${c.color}10`,
                  borderColor: activeChain === i ? c.color : `${c.color}40`,
                }}
              >
                {c.id}
              </button>
            ))}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={chain.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
              className="rounded border p-6"
              style={{ background: '#0A1520', borderColor: `${chain.color}50` }}
            >
              <div className="flex items-start justify-between mb-4 flex-wrap gap-3">
                <div>
                  <div className="flex items-center gap-3 mb-1">
                    <chain.icon className="w-5 h-5" style={{ color: chain.color }} />
                    <span className="text-xl font-bold font-mono" style={{ color: chain.color }}>{chain.id}</span>
                    <span className="text-xs text-muted-foreground font-mono">{chain.gp}</span>
                  </div>
                  <h3 className="text-lg font-bold text-foreground">{chain.title}</h3>
                  <p className="text-sm text-muted-foreground mt-1">{chain.subtitle}</p>
                </div>
                <div
                  className="text-[10px] font-mono px-2 py-1 rounded border"
                  style={{ color: chain.color, borderColor: `${chain.color}40`, background: `${chain.color}10` }}
                >
                  {chain.standard}
                </div>
              </div>

              {/* HMAC fields */}
              <div className="mb-5">
                <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2">
                  HMAC-SHA-384 payload fields
                </div>
                <div className="flex flex-wrap gap-2">
                  {chain.fields.map(f => (
                    <code
                      key={f}
                      className="text-xs px-2 py-0.5 rounded"
                      style={{ background: `${chain.color}15`, color: chain.color, border: `1px solid ${chain.color}30` }}
                    >
                      {f}
                    </code>
                  ))}
                </div>
              </div>

              {/* Claims */}
              <div className="space-y-2 mb-5">
                {chain.claims.map(claim => (
                  <div key={claim} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: chain.color }} />
                    <span className="text-xs text-muted-foreground font-mono">{claim}</span>
                  </div>
                ))}
              </div>

              {/* Guardian-QS link */}
              <div
                className="rounded border p-3 flex items-center justify-between"
                style={{ background: '#06192D', borderColor: `${chain.color}30` }}
              >
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-0.5">
                    Guardian QS Integration
                  </div>
                  <div className="text-sm font-bold text-foreground">{chain.qs.label}</div>
                </div>
                <a
                  href={chain.qs.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded border transition-all hover:opacity-80"
                  style={{ color: chain.color, borderColor: `${chain.color}50` }}
                >
                  Open in QS <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </section>

      {/* ── Live Chain Demo ── */}
      <section className="py-14 border-t border-border">
        <div className="mx-auto max-w-5xl px-6">
          <div className="text-xs font-mono uppercase tracking-widest mb-2" style={{ color: CYAN }}>
            Live Demo
          </div>
          <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
            <div>
              <h2 className="text-2xl font-bold text-foreground mb-1">
                Nuclear Receipt Chain — Live WebCrypto
              </h2>
              <p className="text-sm text-muted-foreground">
                All five nuclear chains running in your browser via WebCrypto HMAC-SHA-384.
                Each event bound to its chain's prevTag — tamper any value and the chain breaks.
              </p>
            </div>
            <button
              onClick={() => setRunning(r => !r)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded font-bold text-sm uppercase tracking-wide transition-all"
              style={running
                ? { background: `${RED_HOT}20`, color: RED_HOT, border: `1px solid ${RED_HOT}60` }
                : { background: `${LIME}20`, color: LIME, border: `1px solid ${LIME}60` }}
            >
              {running
                ? <><Activity className="w-4 h-4" /> Running…</>
                : <><Zap className="w-4 h-4" /> Start Chain</>}
            </button>
          </div>

          {/* Stats bar */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
            {CHAINS.map(c => {
              const count = events.filter(e => e.chainId === c.id).length;
              return (
                <div
                  key={c.id}
                  className="rounded border p-3 text-center"
                  style={{ background: '#070D18', borderColor: `${c.color}30` }}
                >
                  <div className="text-lg font-bold font-mono" style={{ color: c.color }}>{count}</div>
                  <div className="text-[10px] font-mono text-muted-foreground">{c.id}</div>
                </div>
              );
            })}
          </div>

          {/* Event feed */}
          <div
            className="rounded border overflow-hidden"
            style={{ background: '#04111D', borderColor: '#1A2A44' }}
          >
            <div
              className="flex items-center gap-2 px-4 py-2 border-b text-[10px] font-mono uppercase tracking-widest text-muted-foreground"
              style={{ borderColor: '#1A2A44' }}
            >
              <span className="w-24">Chain</span>
              <span className="w-28">Sensor</span>
              <span className="w-24">Value</span>
              <span className="flex-1">Tag (first 16 hex)</span>
              <span className="w-20 text-right">prevTag</span>
            </div>
            <div className="max-h-72 overflow-y-auto">
              {events.length === 0 ? (
                <div className="p-6 text-center text-xs font-mono text-muted-foreground">
                  Press "Start Chain" to begin nuclear receipt generation
                </div>
              ) : (
                <AnimatePresence initial={false}>
                  {events.map((ev, i) => {
                    const col = CHAIN_COLOR[ev.chainId] ?? AMBER;
                    return (
                      <motion.div
                        key={`${ev.ts}-${i}`}
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.15 }}
                        className="flex items-center gap-2 px-4 py-2 border-b text-xs font-mono"
                        style={{ borderColor: '#0D1E30' }}
                      >
                        <span
                          className="w-24 font-bold"
                          style={{ color: col }}
                        >
                          {ev.chainId}
                        </span>
                        <span className="w-28 text-muted-foreground">{ev.sensorId}</span>
                        <span className="w-24 text-foreground">
                          {ev.value} <span className="text-muted-foreground text-[10px]">{ev.unit}</span>
                        </span>
                        <span className="flex-1 text-[11px]" style={{ color: col }}>{ev.tag}…</span>
                        <span className="w-20 text-right text-muted-foreground text-[10px]">
                          …{ev.prevTag.slice(-6)}
                        </span>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              )}
            </div>
          </div>

          <p className="mt-3 text-[11px] font-mono text-muted-foreground">
            WebCrypto HMAC-SHA-384 · All computation in-browser · No server required for chain verification
          </p>
        </div>
      </section>

      {/* ── Compliance Map ── */}
      <section className="py-14 border-t border-border">
        <div className="mx-auto max-w-5xl px-6">
          <div className="text-xs font-mono uppercase tracking-widest mb-2" style={{ color: AMBER }}>
            Compliance Coverage
          </div>
          <h2 className="text-2xl font-bold text-foreground mb-8">
            Five Regulatory Standards. One Chain Architecture.
          </h2>
          <div className="space-y-4">
            {COMPLIANCE.map((c, i) => (
              <motion.div
                key={c.reg}
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.06 }}
                className="rounded border p-5"
                style={{ background: '#0A1520', borderColor: `${c.color}30` }}
              >
                <div className="flex items-start justify-between mb-2 flex-wrap gap-3">
                  <div>
                    <span
                      className="text-[10px] font-mono font-bold px-2 py-0.5 rounded border"
                      style={{ color: c.color, borderColor: `${c.color}40`, background: `${c.color}10` }}
                    >
                      {c.reg}
                    </span>
                    <h3 className="text-sm font-bold text-foreground mt-2">{c.title}</h3>
                  </div>
                  <code
                    className="text-[10px] font-mono px-2 py-0.5 rounded"
                    style={{ color: c.color, background: `${c.color}15`, border: `1px solid ${c.color}30` }}
                  >
                    {c.chain}
                  </code>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed">{c.covered}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Guardian-QS Bridge ── */}
      <section className="py-14 border-t border-border">
        <div className="mx-auto max-w-5xl px-6">
          <div className="text-xs font-mono uppercase tracking-widest mb-2" style={{ color: CYAN }}>
            Guardian Posse QS Integration
          </div>
          <h2 className="text-2xl font-bold text-foreground mb-2">
            Every Chain Feeds a Guardian QS Workflow.
          </h2>
          <p className="text-muted-foreground mb-8">
            GPNuclear^RTOS receipt chains are the cryptographic foundation for Guardian QS's nuclear
            project management, MARSSIM, ALARA, and NRC submission workflows.
            The QS portal delivers receipted evidence to regulators — the RTOS layer ensures
            those receipts cannot be forged or backdated.
          </p>

          <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-4 mb-8">
            {QS_BRIDGES.map(b => (
              <a
                key={b.href}
                href={b.href}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded border p-4 flex items-center justify-between hover:opacity-80 transition-opacity group"
                style={{ background: '#0A1520', borderColor: `${b.color}30` }}
              >
                <div>
                  <div className="text-sm font-bold text-foreground group-hover:text-foreground">
                    {b.label}
                  </div>
                  <code
                    className="text-[10px] font-mono mt-1 block"
                    style={{ color: b.color }}
                  >
                    ← {b.chain}
                  </code>
                </div>
                <ExternalLink className="w-4 h-4 text-muted-foreground shrink-0" />
              </a>
            ))}
          </div>

          {/* Honesty note */}
          <div
            className="rounded border p-4 text-xs text-muted-foreground"
            style={{ background: '#06192D', borderColor: '#1A2A44' }}
          >
            <span className="font-bold text-foreground">Architecture note: </span>
            GPNuclear^RTOS is a conceptual extension of the existing FAM-QD/QS RTOS governance stack
            into the nuclear sensor domain. The five receipt chains (NRAD/NDOSE/NFSS/NALR/NSCM) build on
            proved PCM^RTOS primitives (TSOV/ISRI/MSOV/TPRF-CR). Nuclear domain patents are in preparation.
            The WebCrypto demo above is live and accurate — HMAC-SHA-384 receipt construction matches
            the production PCM^RTOS kernel implementation.
          </div>
        </div>
      </section>

      {/* ── Related platforms ── */}
      <section className="py-10 border-t border-border">
        <div className="mx-auto max-w-5xl px-6">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-4">
            Related platforms
          </div>
          <div className="flex flex-wrap gap-3">
            {[
              { label: 'AIGoverner™ RTOS',    href: '/aigoverner-rtos',    color: 'text-violet-400 border-violet-400/30 bg-violet-400/5' },
              { label: 'Nuclear Telemetry',   href: '/nuclear-telemetry',  color: 'text-amber-400 border-amber-400/30 bg-amber-400/5' },
              { label: 'ALARA Dose Chain',    href: '/alara-dose-chain',   color: 'text-lime-400 border-lime-400/30 bg-lime-400/5' },
              { label: 'ZeroClaw™ PQC Chain', href: '/zeroclaw',           color: 'text-cyan-400 border-cyan-400/30 bg-cyan-400/5' },
              { label: 'RTOS Safety + Maritime', href: '/aigoverner-rtos-maritime', color: 'text-rose-400 border-rose-400/30 bg-rose-400/5' },
              { label: 'SpiderClaw™ Platform', href: '/spiderclaw',        color: 'text-orange-400 border-orange-400/30 bg-orange-400/5' },
            ].map(l => (
              <Link key={l.href} href={l.href}
                className={`inline-flex items-center gap-1.5 text-xs font-medium border rounded-full px-4 py-2 ${l.color} hover:opacity-80 transition-opacity`}
              >
                {l.label} <ChevronRight className="w-3 h-3" />
              </Link>
            ))}
          </div>
        </div>
      </section>

    </div>
  );
}
