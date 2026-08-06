// GpRtosCore.tsx
// GP-RTOS — Guardian Posse's AI Governance RTOS
// FAM-GR inventions GP-#629–#632 (PCM-DXVI–DXIX)
// Free tier: FreeRTOS MIT + PCM^RTOS governance
// Certified upgrade path: SafeRTOS / VxWorks drop-in

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Cpu, Shield, CheckCheck, Lock, Zap, ArrowRight,
  Activity, Database, Layers, ChevronRight, GitMerge,
  BarChart2, Terminal, Package, Star, Building2, Rocket,
  X as XIcon, Check, Radio, Server, RefreshCw,
} from 'lucide-react';
import { AIGovAmbient } from '@/components/AIGovAmbient';
import { InnovationModal, type InnovationItem } from '@/components/InnovationModal';
import {
  PATENT_629, PATENT_630, PATENT_631, PATENT_632,
} from '@/lib/patent';
import { API_BASE } from '@/lib/api';

// ── Live GP_RTOS API hooks ──────────────────────────────────────────────────

type GpRtosStatus = {
  ok: boolean; version: string; uptimeHuman: string;
  taskCount: number; readyTasks: number; runningTasks: number;
  totalDispatches: number; hostArch: string; hostCpus: number;
  hostFreeMemMb: number; hostTotalMemMb: number; serverTime: string;
};
type DispatchEvent = {
  runId: string; taskId: string; dispatchedAt: string;
  durationMs: number; status: string; cdcrId: string;
};

function useGpRtosStatus(pollMs = 5000) {
  const [data, setData] = useState<GpRtosStatus | null>(null);
  const [live, setLive] = useState(false);
  useEffect(() => {
    let mounted = true;
    const poll = async () => {
      try {
        const r = await fetch(`${API_BASE}gp-rtos/status`);
        if (r.ok) { const d = await r.json(); if (mounted) { setData(d); setLive(true); } }
      } catch { if (mounted) setLive(false); }
    };
    poll();
    const id = setInterval(poll, pollMs);
    return () => { mounted = false; clearInterval(id); };
  }, [pollMs]);
  return { data, live };
}

function useGpRtosDispatchLog(pollMs = 2000) {
  const [events, setEvents] = useState<DispatchEvent[]>([]);
  useEffect(() => {
    let mounted = true;
    const poll = async () => {
      try {
        const r = await fetch(`${API_BASE}gp-rtos/dispatch-log`);
        if (r.ok) { const d = await r.json(); if (mounted) setEvents(d.events?.slice(0, 6) ?? []); }
      } catch { /* offline — keep last */ }
    };
    poll();
    const id = setInterval(poll, pollMs);
    return () => { mounted = false; clearInterval(id); };
  }, [pollMs]);
  return events;
}

function PcmRtos() {
  return <span>PCM<sup className="font-mono text-emerald-400 text-[0.55em] tracking-wider align-super">RTOS</sup></span>;
}
function GpRtos() {
  return <span className="font-bold">GP<sup className="font-mono text-emerald-400 text-[0.6em] align-super">RTOS</sup></span>;
}

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function shortHash(seed: string): string {
  const a = djb2(seed);
  const b = djb2(seed + '|gr');
  return a.toString(16).padStart(8, '0') + b.toString(16).slice(0, 4) + '…' + djb2(seed + 'z').toString(16).slice(-4);
}

// ── Live status bar ─────────────────────────────────────────────────────────

function GpRtosLiveBar() {
  const { data, live } = useGpRtosStatus(5000);
  return (
    <div className={`flex items-center gap-3 rounded-lg border px-3 py-2 text-[11px] font-mono mb-4 ${
      live ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-300/80' : 'border-amber-500/30 bg-amber-500/5 text-amber-300/70'
    }`}>
      <span className={`inline-block h-2 w-2 rounded-full shrink-0 ${live ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
      {live && data ? (
        <>
          <span className="font-bold text-emerald-400">GP_RTOS LIVE</span>
          <span className="text-muted-foreground/50">·</span>
          <span>v{data.version}</span>
          <span className="text-muted-foreground/50">·</span>
          <span>{data.taskCount} tasks</span>
          <span className="text-muted-foreground/50">·</span>
          <span>up {data.uptimeHuman}</span>
          <span className="text-muted-foreground/50">·</span>
          <span>{data.totalDispatches} dispatches</span>
          <span className="ml-auto text-emerald-400/50">GP-NP-105</span>
        </>
      ) : (
        <span className="text-amber-300/70">GP_RTOS offline — showing simulated receipts</span>
      )}
    </div>
  );
}

// ── Task receipt ticker (live when API available, simulated fallback) ────────
const SIM_TASKS = ['NuclearTelemetry', 'VerigateChain', 'SpiderClaw', 'CrtaSeal', 'ComplianceManifest'];
const SIM_PRIORITIES = [1, 2, 3, 4, 5];

function TaskReceiptTicker() {
  const liveEvents = useGpRtosDispatchLog(2000);
  const [simReceipts, setSimReceipts] = useState<{ task: string; prio: number; tag: string; cycles: number }[]>([]);
  const counter = useRef(0);

  // Simulated fallback when no live dispatch events yet
  useEffect(() => {
    if (liveEvents.length > 0) return; // Live data available — no need for simulation
    const id = setInterval(() => {
      counter.current += 1;
      const task = SIM_TASKS[counter.current % SIM_TASKS.length];
      const prio = SIM_PRIORITIES[counter.current % SIM_PRIORITIES.length];
      const cycles = 3200 + djb2(`c${counter.current}`) % 800;
      const tag = shortHash(`${task}${counter.current}`);
      setSimReceipts(prev => [{ task, prio, tag, cycles }, ...prev].slice(0, 6));
    }, 900);
    return () => clearInterval(id);
  }, [liveEvents.length]);

  const isLive = liveEvents.length > 0;

  const rows = isLive
    ? liveEvents.map((e, i) => ({
        key: e.runId,
        prio: i + 1,
        task: e.taskId,
        tag: e.cdcrId.slice(-12),
        cycles: e.durationMs,
        isLive: true,
      }))
    : simReceipts.map(r => ({ key: r.tag, prio: r.prio, task: r.task, tag: r.tag.slice(0, 16), cycles: r.cycles, isLive: false }));

  return (
    <div>
      {isLive && (
        <div className="flex items-center gap-1.5 mb-1.5 text-[10px] font-mono text-emerald-400/60">
          <Radio className="h-2.5 w-2.5 animate-pulse" /> LIVE DISPATCH LOG
        </div>
      )}
      <div className="font-mono text-[13px] space-y-1 max-h-48 overflow-hidden">
        <AnimatePresence initial={false}>
          {rows.map((r, i) => (
            <motion.div key={r.key}
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1 - i * 0.14, y: 0 }}
              transition={{ duration: 0.3 }}
              className={`flex items-center gap-2 rounded px-2 py-1 border ${
                r.isLive ? 'bg-emerald-400/8 border-emerald-400/20' : 'bg-emerald-400/5 border-emerald-400/15'
              }`}>
              <span className="text-emerald-400/70 w-4 text-right">{r.prio}</span>
              <span className="text-emerald-300/80 w-36 truncate">{r.task}</span>
              <span className="text-muted-foreground/50">{r.cycles}{r.isLive ? 'ms' : 'cy'}</span>
              <span className="text-emerald-400/50 flex-1 truncate">{r.tag}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

// ── Inventions ──────────────────────────────────────────────────────────────
const INVENTIONS: InnovationItem[] = [
  {
    id: 'GRTN-CR',
    stage: PATENT_629.stage,
    title: 'GP-RTOS Task Governance Node',
    subtitle: 'GP-#629 · PCM-DXVI · GRTN-CR',
    color: 'text-emerald-400',
    description:
      'CRTA receipt on every task context switch at kernel interrupt speed. Binds {taskId, priority, stackDepth, cpuCycles, wallClockNs, prevTag}. Chain gaps signal dropped preemption events. Portable across FreeRTOS → SafeRTOS → VxWorks without governance re-certification.',
    claims: [
      'Per-preemption CRTA receipt binding task identity, priority, and cycle count',
      'Cross-task monotonic chain — full execution schedule is chain-reconstructable',
      'Upgrade portability: FreeRTOS/SafeRTOS/VxWorks share identical receipt format',
      'Kernel-speed sealing runs inside context-switch ISR — bounded deterministic overhead',
    ],
    standards: ['IEC 62443-3-3 SR 6.2', 'DO-178C Level A', 'MIL-STD-882E', 'NIST AI RMF 1.0 GOVERN 1.7', '10 CFR 73.54'],
  },
  {
    id: 'GRMS-CR',
    stage: PATENT_630.stage,
    title: 'GP-RTOS Memory Safety Governance',
    subtitle: 'GP-#630 · PCM-DXVII · GRMS-CR',
    color: 'text-emerald-400',
    description:
      'CRTA-chained heap alloc/free receipts at the RTOS memory manager. Chain gaps signal leaks without a heap scanner. Buffer overflows that corrupt the CRTA metadata region produce a detectable chain break before the overrun propagates.',
    claims: [
      'Alloc/free chain — gaps are auditor-detectable without heap inspection',
      'Leak detection via receipt gap: missing dealloc receipt = formal leak signal',
      'Overflow pre-detection: corrupted CRTA metadata breaks chain before app state',
      'Task-scoped isolation: each task\'s heap chain is independently auditable',
    ],
    standards: ['MISRA C:2012 Rule 21.3', 'CERT C MEM34', 'IEC 62443-3-3 SR 3.4', 'DO-178C §6.4.4'],
  },
  {
    id: 'GRCM-CR',
    stage: PATENT_631.stage,
    title: 'GP-RTOS Compliance Manifest',
    subtitle: 'GP-#631 · PCM-DXVIII · GRCM-CR',
    color: 'text-cyan-400',
    description:
      'Per-boot vertical compliance mapping anchored at kernel init. Each task maps to regulatory citations (10 CFR 73.54, DO-178C, IEC 62443-3-3, MIL-STD-882E). Receipted at boot — a single chain receipt serves as a compliance passport for multiple verticals simultaneously.',
    claims: [
      'Boot-time compliance assertion — post-boot task registration outside manifest is detectable',
      'Per-task regulatory binding committed to manifest receipt',
      'Vertical passport: nuclear + OT + defense tasks coexist in one manifest without separate audits',
      'Upgrade-invariant: kernel swap re-issues manifest with identical task bindings',
    ],
    standards: ['10 CFR 73.54', 'DO-178C', 'IEC 62443-3-3', 'MIL-STD-882E', 'CMMC L2 CM.L2-3.4.1'],
  },
  {
    id: 'GRSD-CR',
    stage: PATENT_632.stage,
    title: 'GP-RTOS Sovereignty Declaration',
    subtitle: 'GP-#632 · PCM-DXIX · GRSD-CR',
    color: 'text-violet-400',
    description:
      'Formal governance sovereignty receipt — FreeRTOS MIT + PCM^RTOS achieves full AI governance compliance without a proprietary certified RTOS. Includes a certification gap field that formally documents which DO-178C/IEC 61508 properties require a certified kernel, enabling incremental compliance maturation.',
    claims: [
      'Governance sovereignty on FreeRTOS MIT — no proprietary kernel required for AI governance',
      'Upgrade portability proof: governance layer hash is identical on FreeRTOS and SafeRTOS',
      'Open-source compliance path for verticals not requiring safety certification',
      'Certification bridge: gap field documents incremental path to DO-178C/IEC 61508',
    ],
    standards: ['FreeRTOS MIT', 'SafeRTOS IEC 61508 SIL 3', 'DO-178C DAL A', 'NIST AI RMF 1.0 GOVERN 1.1'],
  },
];

// ── Vertical compliance matrix ───────────────────────────────────────────────
const VERTICALS = [
  { name: 'Nuclear', reg: '10 CFR 73.54', color: 'text-yellow-400', border: 'border-yellow-400/30', bg: 'bg-yellow-400/5', tier: 'Free', note: 'FSS + telemetry governance' },
  { name: 'Drone / ISR', reg: 'DO-178C path', color: 'text-cyan-400', border: 'border-cyan-400/30', bg: 'bg-cyan-400/5', tier: 'Free', note: 'DAL C free · DAL A → SafeRTOS' },
  { name: 'Maritime', reg: 'IEC 61508 SIL', color: 'text-blue-400', border: 'border-blue-400/30', bg: 'bg-blue-400/5', tier: 'Free', note: 'SIL 1-2 free · SIL 3 → certified' },
  { name: 'OT / SCADA', reg: 'IEC 62443-3-3', color: 'text-orange-400', border: 'border-orange-400/30', bg: 'bg-orange-400/5', tier: 'Free', note: 'SR 1.1–SR 7.8 governance' },
  { name: 'Defense / DoD', reg: 'MIL-STD-882E', color: 'text-rose-400', border: 'border-rose-400/30', bg: 'bg-rose-400/5', tier: 'Free', note: 'Safety category governance' },
  { name: 'Certified', reg: 'DO-178C DAL A / IEC 61508 SIL 3', color: 'text-violet-400', border: 'border-violet-400/30', bg: 'bg-violet-400/5', tier: 'Upgrade', note: 'Drop-in SafeRTOS / VxWorks' },
];

const fade = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };

export default function GpRtosCore() {
  const [activeInv, setActiveInv] = useState<InnovationItem | null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      <section className="relative py-24 px-6 overflow-hidden">
        <div className="max-w-5xl mx-auto">
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ duration: 0.5 }}>
            <div className="flex items-center gap-2 mb-6">
              <span className="font-mono text-[13px] text-emerald-400 border border-emerald-400/30 rounded px-2 py-px uppercase tracking-widest">FAM-GR</span>
              <span className="font-mono text-[13px] text-muted-foreground/50 border border-border/30 rounded px-2 py-px">GP-#629–#632 · PCM-DXVI–DXIX</span>
              <span className="font-mono text-[13px] text-muted-foreground/50 border border-border/30 rounded px-2 py-px">FreeRTOS MIT · Preparing</span>
            </div>

            <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">
              <GpRtos /> — AI Governance RTOS
            </h1>
            <p className="text-lg text-muted-foreground max-w-2xl mb-8">
              Guardian Posse's own RTOS. <strong className="text-foreground">FreeRTOS MIT base</strong> + <strong className="text-foreground"><PcmRtos /> governance baked in at the kernel level</strong> — receipted task switches, receipted heap, per-boot compliance manifest. Free across all verticals. Upgrade to SafeRTOS / VxWorks for certification without governance re-certification.
            </p>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-10">
              {[
                { icon: Zap, label: 'Kernel-speed sealing', sub: 'ISR-level receipts' },
                { icon: Shield, label: 'No licensing fee', sub: 'FreeRTOS MIT base' },
                { icon: Layers, label: 'Multi-vertical', sub: '6 compliance maps' },
                { icon: GitMerge, label: 'Upgrade-portable', sub: 'SafeRTOS drop-in' },
              ].map(({ icon: Icon, label, sub }) => (
                <div key={label} className="rounded-lg border border-emerald-400/20 bg-emerald-400/5 p-3 flex items-start gap-2">
                  <Icon className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                  <div>
                    <div className="text-xs font-semibold text-emerald-300">{label}</div>
                    <div className="text-[13px] text-muted-foreground/60">{sub}</div>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>

          <GpRtosLiveBar />

          {/* Task receipt live demo */}
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ duration: 0.5, delay: 0.15 }}
            className="rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-5">
            <div className="flex items-center gap-2 mb-3">
              <Activity className="w-4 h-4 text-emerald-400" />
              <span className="font-mono text-[13px] text-emerald-400 uppercase tracking-widest">Live Task Context-Switch Receipt Chain</span>
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse ml-auto" />
            </div>
            <div className="font-mono text-[13px] text-muted-foreground/50 mb-2 flex gap-4">
              <span className="w-4">PRI</span>
              <span className="w-36">TASK</span>
              <span>TIME</span>
              <span>CDCR / TAG</span>
            </div>
            <TaskReceiptTicker />
          </motion.div>
        </div>
      </section>

      {/* ── Pricing ─────────────────────────────────────────────────────── */}
      <section id="pricing" className="py-20 px-6 border-t border-border/30">
        <div className="max-w-5xl mx-auto">
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ duration: 0.5 }} className="text-center mb-14">
            <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-emerald-400 border border-emerald-400/30 rounded px-3 py-1 mb-5">
              <Rocket className="w-3 h-3" /> GP^RTOS Pricing
            </div>
            <h2 className="text-3xl md:text-4xl font-bold mb-4">
              Start free. Scale to mission-critical.
            </h2>
            <p className="text-muted-foreground max-w-xl mx-auto text-base leading-relaxed">
              The only AI governance RTOS with a free MIT-licensed base. No runtime fees, no lock-in.
              Upgrade to certified kernels when your program requires it — the governance layer never changes.
            </p>
          </motion.div>

          {/* Pricing cards */}
          <div className="grid md:grid-cols-3 gap-6 mb-16">

            {/* Community Free */}
            <motion.div variants={fade} initial="hidden" animate="show" transition={{ duration: 0.45, delay: 0.1 }}
              className="rounded-2xl border border-emerald-400/25 bg-emerald-400/5 p-7 flex flex-col">
              <div className="flex items-center gap-2 mb-5">
                <Package className="w-5 h-5 text-emerald-400" />
                <span className="font-bold text-emerald-300 text-lg">Community</span>
              </div>
              <div className="mb-6">
                <span className="text-4xl font-bold text-foreground">$0</span>
                <span className="text-muted-foreground text-sm ml-2">/ forever</span>
                <p className="text-muted-foreground/70 text-xs mt-1 font-mono">FreeRTOS MIT · No license required</p>
              </div>
              <ul className="space-y-2.5 text-sm text-muted-foreground flex-1 mb-8">
                {[
                  'FreeRTOS 10.x MIT kernel (unmodified)',
                  'Full PCM^RTOS governance layer',
                  'CRTA task-switch receipts',
                  'Heap safety chain (GRMS-CR)',
                  'Per-boot compliance manifest',
                  'POSIX simulator for dev/CI',
                  'All 6 vertical compliance maps',
                  'Offline air-gap ready',
                ].map(f => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
                    <span>{f}</span>
                  </li>
                ))}
                {[
                  'DO-178C DAL A certification',
                  'IEC 61508 SIL 3 kernel',
                  'Guardian Posse support SLA',
                ].map(f => (
                  <li key={f} className="flex items-start gap-2 opacity-35">
                    <XIcon className="w-3.5 h-3.5 text-muted-foreground mt-0.5 shrink-0" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <a href="https://github.com" target="_blank" rel="noreferrer"
                className="block text-center rounded-lg border border-emerald-400/40 text-emerald-300 text-sm font-semibold py-2.5 hover:bg-emerald-400/10 transition-colors">
                Download Free →
              </a>
            </motion.div>

            {/* Professional — highlighted */}
            <motion.div variants={fade} initial="hidden" animate="show" transition={{ duration: 0.45, delay: 0.18 }}
              className="rounded-2xl border-2 border-primary bg-primary/5 p-7 flex flex-col relative shadow-[0_0_60px_-20px_rgba(0,229,255,0.35)]">
              <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
                <span className="inline-flex items-center gap-1 bg-primary text-background text-[11px] font-bold font-mono uppercase tracking-wider px-3 py-1 rounded-full">
                  <Star className="w-3 h-3" /> Most Popular
                </span>
              </div>
              <div className="flex items-center gap-2 mb-5">
                <Shield className="w-5 h-5 text-primary" />
                <span className="font-bold text-primary text-lg">Professional</span>
              </div>
              <div className="mb-6">
                <span className="text-4xl font-bold text-foreground">$4,900</span>
                <span className="text-muted-foreground text-sm ml-2">/ year</span>
                <p className="text-muted-foreground/70 text-xs mt-1 font-mono">Per deployment · Volume pricing available</p>
              </div>
              <ul className="space-y-2.5 text-sm text-muted-foreground flex-1 mb-8">
                {[
                  'Everything in Community',
                  'SafeRTOS IEC 61508 SIL 3 drop-in',
                  'Governance layer re-uses free-tier GRSD-CR',
                  'Receipt format identical — auditor continuity',
                  'Compliance manifest re-issues at boot',
                  'CMMC L2 + NERC CIP evidence package',
                  'VeriGate chain anchor included',
                  'Email support · 5-day SLA',
                ].map(f => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-primary mt-0.5 shrink-0" />
                    <span>{f}</span>
                  </li>
                ))}
                {[
                  'VxWorks DO-178C DAL A kernel',
                  'Dedicated integration support',
                ].map(f => (
                  <li key={f} className="flex items-start gap-2 opacity-35">
                    <XIcon className="w-3.5 h-3.5 text-muted-foreground mt-0.5 shrink-0" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <a href="mailto:kojie@guardianposse.com?subject=GP-RTOS Professional"
                className="block text-center rounded-lg bg-primary text-background text-sm font-bold py-2.5 hover:opacity-90 transition-opacity">
                Get Professional →
              </a>
            </motion.div>

            {/* Enterprise */}
            <motion.div variants={fade} initial="hidden" animate="show" transition={{ duration: 0.45, delay: 0.26 }}
              className="rounded-2xl border border-violet-400/25 bg-violet-400/5 p-7 flex flex-col">
              <div className="flex items-center gap-2 mb-5">
                <Building2 className="w-5 h-5 text-violet-400" />
                <span className="font-bold text-violet-300 text-lg">Enterprise</span>
              </div>
              <div className="mb-6">
                <span className="text-4xl font-bold text-foreground">Custom</span>
                <span className="text-muted-foreground text-sm ml-2">/ program</span>
                <p className="text-muted-foreground/70 text-xs mt-1 font-mono">DOE · DoD · NRC programs</p>
              </div>
              <ul className="space-y-2.5 text-sm text-muted-foreground flex-1 mb-8">
                {[
                  'Everything in Professional',
                  'VxWorks DO-178C DAL A kernel path',
                  'NRC 10 CFR 73.54 nuclear qualification',
                  'MIL-STD-882E Category I safety',
                  'Sovereign MINT network governance',
                  'GOV^RND co-sig on all receipts',
                  'PCM^FRIEND boundary key integration',
                  'Dedicated integration engineer',
                  'BFS delivery vehicle eligible',
                  'Priority support · 24h SLA',
                ].map(f => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-violet-400 mt-0.5 shrink-0" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <a href="mailto:kojie@guardianposse.com?subject=GP-RTOS Enterprise"
                className="block text-center rounded-lg border border-violet-400/40 text-violet-300 text-sm font-semibold py-2.5 hover:bg-violet-400/10 transition-colors">
                Contact for Pricing →
              </a>
            </motion.div>
          </div>

          {/* Comparison table */}
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ duration: 0.5, delay: 0.3 }}>
            <h3 className="text-lg font-bold mb-5 text-foreground/80">Full Feature Comparison</h3>
            <div className="rounded-xl border border-border/40 overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border/40 bg-card/60">
                    <th className="text-left px-5 py-3 font-semibold text-foreground/70">Feature</th>
                    <th className="text-center px-4 py-3 font-semibold text-emerald-300 w-28">Community</th>
                    <th className="text-center px-4 py-3 font-semibold text-primary w-28 bg-primary/5">Professional</th>
                    <th className="text-center px-4 py-3 font-semibold text-violet-300 w-28">Enterprise</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/20">
                  {[
                    { feature: 'FreeRTOS MIT kernel', community: true, pro: true, ent: true },
                    { feature: 'PCM^RTOS governance layer', community: true, pro: true, ent: true },
                    { feature: 'CRTA task-switch receipts', community: true, pro: true, ent: true },
                    { feature: 'Heap safety chain (GRMS-CR)', community: true, pro: true, ent: true },
                    { feature: 'Per-boot compliance manifest', community: true, pro: true, ent: true },
                    { feature: 'All 6 vertical compliance maps', community: true, pro: true, ent: true },
                    { feature: 'POSIX dev/CI simulator', community: true, pro: true, ent: true },
                    { feature: 'Offline / air-gap deployment', community: true, pro: true, ent: true },
                    { feature: 'SafeRTOS SIL 3 drop-in', community: false, pro: true, ent: true },
                    { feature: 'CMMC L2 + NERC CIP evidence package', community: false, pro: true, ent: true },
                    { feature: 'VeriGate chain anchor', community: false, pro: true, ent: true },
                    { feature: 'Email support (5-day SLA)', community: false, pro: true, ent: true },
                    { feature: 'VxWorks DO-178C DAL A path', community: false, pro: false, ent: true },
                    { feature: 'NRC 10 CFR 73.54 qualification', community: false, pro: false, ent: true },
                    { feature: 'GOV^RND co-signature on receipts', community: false, pro: false, ent: true },
                    { feature: 'PCM^FRIEND boundary key', community: false, pro: false, ent: true },
                    { feature: 'BFS delivery vehicle eligible', community: false, pro: false, ent: true },
                    { feature: 'Dedicated integration engineer', community: false, pro: false, ent: true },
                    { feature: '24h priority support SLA', community: false, pro: false, ent: true },
                  ].map(({ feature, community, pro, ent }) => (
                    <tr key={feature} className="hover:bg-foreground/[0.02] transition-colors">
                      <td className="px-5 py-2.5 text-foreground/75">{feature}</td>
                      <td className="text-center px-4 py-2.5">
                        {community ? <Check className="w-4 h-4 text-emerald-400 mx-auto" /> : <XIcon className="w-4 h-4 text-muted-foreground/25 mx-auto" />}
                      </td>
                      <td className="text-center px-4 py-2.5 bg-primary/[0.03]">
                        {pro ? <Check className="w-4 h-4 text-primary mx-auto" /> : <XIcon className="w-4 h-4 text-muted-foreground/25 mx-auto" />}
                      </td>
                      <td className="text-center px-4 py-2.5">
                        {ent ? <Check className="w-4 h-4 text-violet-400 mx-auto" /> : <XIcon className="w-4 h-4 text-muted-foreground/25 mx-auto" />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </motion.div>

          {/* CTA strip */}
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ duration: 0.5, delay: 0.4 }}
            className="mt-10 rounded-2xl border border-primary/20 bg-primary/5 p-8 flex flex-col md:flex-row items-center justify-between gap-6">
            <div>
              <div className="font-bold text-lg mb-1">Ready to govern your RTOS?</div>
              <p className="text-muted-foreground text-sm">Start free with FreeRTOS MIT today. No credit card, no lock-in. Upgrade when your program demands it.</p>
            </div>
            <div className="flex gap-3 shrink-0">
              <a href="mailto:kojie@guardianposse.com?subject=GP-RTOS Demo"
                className="inline-flex items-center gap-1.5 rounded-lg border border-primary/40 text-primary text-sm font-semibold px-5 py-2.5 hover:bg-primary/10 transition-colors">
                Book a Demo
              </a>
              <a href="mailto:kojie@guardianposse.com?subject=GP-RTOS Enterprise"
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary text-background text-sm font-bold px-5 py-2.5 hover:opacity-90 transition-opacity">
                Get Enterprise <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── Architecture tiers ──────────────────────────────────────────── */}
      <section className="py-16 px-6 border-t border-border/30">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-2xl font-bold mb-8">Technical Deep Dive — Free Tier → Certified Tier</h2>
          <div className="grid md:grid-cols-2 gap-6 mb-12">
            {/* Free tier */}
            <div className="rounded-xl border border-emerald-400/30 bg-emerald-400/5 p-6">
              <div className="flex items-center gap-2 mb-4">
                <Package className="w-5 h-5 text-emerald-400" />
                <span className="font-bold text-emerald-300">GP-RTOS Free</span>
                <span className="ml-auto font-mono text-[13px] text-emerald-400 border border-emerald-400/40 rounded px-2 py-px">FreeRTOS MIT</span>
              </div>
              <ul className="space-y-2 text-sm text-muted-foreground">
                {[
                  'FreeRTOS 10.x MIT kernel (unmodified)',
                  'PCM^RTOS governance layer — full receipts',
                  'GRTN-CR task switch receipts',
                  'GRMS-CR heap safety governance',
                  'GRCM-CR per-boot compliance manifest',
                  'GRSD-CR sovereignty declaration',
                  'POSIX simulator for build-host testing',
                  'All 6 vertical compliance maps included',
                ].map(f => (
                  <li key={f} className="flex items-start gap-2">
                    <CheckCheck className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Certified tier */}
            <div className="rounded-xl border border-violet-400/30 bg-violet-400/5 p-6">
              <div className="flex items-center gap-2 mb-4">
                <Lock className="w-5 h-5 text-violet-400" />
                <span className="font-bold text-violet-300">GP-RTOS Certified</span>
                <span className="ml-auto font-mono text-[13px] text-violet-400 border border-violet-400/40 rounded px-2 py-px">SafeRTOS / VxWorks</span>
              </div>
              <ul className="space-y-2 text-sm text-muted-foreground">
                {[
                  'Drop SafeRTOS (IEC 61508 SIL 3) or VxWorks (DO-178C) kernel in',
                  'PCM^RTOS governance layer unchanged — no re-certification',
                  'Prior GRSD-CR sovereignty chain remains valid',
                  'Compliance manifest re-issues at boot — same task bindings',
                  'Receipt format identical to free tier — auditor continuity',
                  'DO-178C DAL A, IEC 61508 SIL 3, MIL-STD-882E Category I',
                  'NRC 10 CFR 73.54 nuclear safety-critical qualification path',
                  'Customer licenses SafeRTOS / VxWorks directly from vendor',
                ].map(f => (
                  <li key={f} className="flex items-start gap-2">
                    <ChevronRight className="w-3.5 h-3.5 text-violet-400 mt-0.5 shrink-0" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Vertical compliance matrix */}
          <h2 className="text-2xl font-bold mb-6">Vertical Compliance Matrix</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-12">
            {VERTICALS.map(v => (
              <div key={v.name} className={`rounded-lg border ${v.border} ${v.bg} p-4`}>
                <div className="flex items-center justify-between mb-1">
                  <span className={`font-bold text-sm ${v.color}`}>{v.name}</span>
                  <span className={`font-mono text-[13px] rounded px-1.5 py-px border ${v.tier === 'Free' ? 'text-emerald-400 border-emerald-400/40' : 'text-violet-400 border-violet-400/40'}`}>
                    {v.tier}
                  </span>
                </div>
                <div className="font-mono text-[13px] text-muted-foreground/60 mb-1">{v.reg}</div>
                <div className="text-[13px] text-muted-foreground">{v.note}</div>
              </div>
            ))}
          </div>

          {/* Inventions */}
          <h2 className="text-2xl font-bold mb-6">FAM-GR Inventions</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            {INVENTIONS.map((inv, i) => (
              <motion.button
                key={inv.id}
                variants={fade} initial="hidden" animate="show"
                transition={{ duration: 0.4, delay: i * 0.07 }}
                onClick={() => setActiveInv(inv)}
                className="text-left rounded-xl border border-border/40 bg-card/60 p-5 hover:border-emerald-400/40 hover:bg-emerald-400/5 transition-all group">
                <div className="flex items-start justify-between mb-2">
                  <span className={`font-mono text-xs font-bold ${inv.color}`}>{inv.id}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-muted-foreground/30 group-hover:text-emerald-400 transition-colors" />
                </div>
                <div className="font-semibold text-sm mb-1">{inv.title}</div>
                <div className="font-mono text-[13px] text-muted-foreground/50 mb-2">{inv.subtitle}</div>
                <p className="text-xs text-muted-foreground line-clamp-3">{inv.description}</p>
              </motion.button>
            ))}
          </div>
        </div>
      </section>

      {/* ── Topology ────────────────────────────────────────────────────── */}
      <section className="py-12 px-6 border-t border-border/30">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-2xl font-bold mb-6">Integration Topology</h2>
          <div className="rounded-xl border border-border/40 bg-card/40 p-6 font-mono text-xs text-muted-foreground">
            <div className="grid md:grid-cols-3 gap-6">
              <div>
                <div className="text-emerald-400 font-bold mb-2">GP-RTOS Kernel</div>
                <div className="space-y-1 text-[13px]">
                  <div>FreeRTOS MIT (or certified swap)</div>
                  <div className="text-emerald-400/70">└─ GRTN-CR task switch</div>
                  <div className="text-emerald-400/70">└─ GRMS-CR heap chain</div>
                  <div className="text-emerald-400/70">└─ GRCM-CR boot manifest</div>
                  <div className="text-violet-400/70">└─ GRSD-CR sovereignty</div>
                </div>
              </div>
              <div>
                <div className="text-cyan-400 font-bold mb-2">PCM^RTOS Governance</div>
                <div className="space-y-1 text-[13px]">
                  <div>CRTA chain (HMAC-SHA-256)</div>
                  <div className="text-cyan-400/70">└─ VeriGate verification</div>
                  <div className="text-cyan-400/70">└─ Nucleus codec integration</div>
                  <div className="text-cyan-400/70">└─ FAM-LT training receipts</div>
                  <div className="text-cyan-400/70">└─ SpiderClaw agentic gate</div>
                </div>
              </div>
              <div>
                <div className="text-violet-400 font-bold mb-2">Offline Deployment</div>
                <div className="space-y-1 text-[13px]">
                  <div>Air-gap ready — no cloud call</div>
                  <div className="text-violet-400/70">└─ On-prem deploy stack</div>
                  <div className="text-violet-400/70">└─ Local model training</div>
                  <div className="text-violet-400/70">└─ SpiderClaw POAM engine</div>
                  <div className="text-violet-400/70">└─ FAM-OCC compliance chain</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Footer nav ──────────────────────────────────────────────────── */}
      <section className="py-10 px-6 border-t border-border/30">
        <div className="max-w-5xl mx-auto flex flex-wrap gap-3">
          {[
            { label: 'Local Training Governance', href: '/local-training-governance', color: 'text-violet-400 border-violet-400/30' },
            { label: 'On-Prem Deploy', href: '/on-prem-deploy', color: 'text-emerald-400 border-emerald-400/30' },
            { label: 'SpiderClaw AutoReport', href: '/spiderclaw-autoreport', color: 'text-cyan-400 border-cyan-400/30' },
            { label: 'Offline Compliance Chain', href: '/offline-compliance-chain', color: 'text-amber-400 border-amber-400/30' },
            { label: 'PCM Testbed', href: '/pcm-testbed', color: 'text-muted-foreground border-border/40' },
          ].map(({ label, href, color }) => (
            <a key={label} href={href}
              className={`text-xs font-semibold border rounded px-3 py-1.5 hover:opacity-80 transition-opacity ${color}`}>
              {label} →
            </a>
          ))}
        </div>
      </section>

      <InnovationModal item={activeInv} onClose={() => setActiveInv(null)} />
    </div>
  );
}
