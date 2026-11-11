// AiGovernerRtos.tsx
// AIGoverner^RTOS — Guardian Posse Quadradisic Governer
// FAM-QD: GP-#544–#547 · PCM-CCCCXXXI–CCCCXXXIV

import { useState, useEffect, useCallback } from 'react';
import { PageMeta } from '@/components/PageMeta';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'wouter';
import {
  Cpu, Zap, Lock, Timer, ShieldCheck, ArrowRight,
  CheckCircle2, Activity, ChevronRight, ExternalLink,
} from 'lucide-react';
import { PATENT_544, PATENT_545, PATENT_546, PATENT_547, PATENT_704, PATENT_705, PATENT_706, PATENT_752, PATENT_753 } from '@/lib/patent';

// ── brand constants ──────────────────────────────────────────────────────────
const VIOLET = '#8B5CF6';
const VIOLET_MID = '#a78bfa';
const CYAN = '#00E5FF';

// ── WebCrypto HMAC-SHA-384 helper ────────────────────────────────────────────
const CHAIN_KEY = new Uint8Array(48);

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

// ── Four-pillar data ─────────────────────────────────────────────────────────
const PILLARS = [
  {
    q: 'Q1',
    id: 'TSOV-CR',
    gp: 'GP-#544',
    pcm: 'PCM-CCCCXXXI',
    title: 'Task Sovereignty',
    subtitle: 'Every task lifecycle event sealed into SHA-384 CRTA chain',
    zeroclawBridge: 'Extends SpiderClaw C2P-CR into RTOS scheduler domain',
    icon: Cpu,
    color: VIOLET,
    events: ['taskCreate', 'taskStart', 'taskSuspend', 'taskDelete'],
    standard: 'DO-178C §6.4 · IEC 61508-3 §7.4.10 · ARINC 653',
    claims: [
      'TSOV.1 — task identity binding (ID + priority + stack bound)',
      'TSOV.2 — lifecycle event sealing (create/start/suspend/delete)',
      'TSOV.3 — parent-task ancestry chain inheritance',
      'TSOV.4 — SpiderClaw C2P-CR governance bridge',
    ],
  },
  {
    q: 'Q2',
    id: 'ISRI-CR',
    gp: 'GP-#545',
    pcm: 'PCM-CCCCXXXII',
    title: 'ISR Integrity',
    subtitle: 'Interrupt service routines attested with heap-free SHA-384',
    zeroclawBridge: 'Extends SpiderClaw ZCR-SR into the interrupt domain',
    icon: Zap,
    color: '#F59E0B',
    events: ['isrRegister', 'isrEntry', 'isrExit', 'wcetCheck'],
    standard: 'DO-178C §6.4 · IEC 61508-3 §7.4.7 · MISRA C:2012',
    claims: [
      'ISRI.1 — ISR vector + CPU affinity + nesting depth binding',
      'ISRI.2 — heap-free receipt (static buffer only, no malloc)',
      'ISRI.3 — WCET budget attestation (over-budget = ISRI_BUDGET_EXCEEDED)',
      'ISRI.4 — SpiderClaw ZCR-SR governance bridge',
    ],
  },
  {
    q: 'Q3',
    id: 'MSOV-CR',
    gp: 'GP-#546',
    pcm: 'PCM-CCCCXXXIII',
    title: 'Memory Sovereignty',
    subtitle: 'MPU/MMU partition boundary attestation per task',
    zeroclawBridge: 'Extends SpiderClaw ZTA-SR micro-segmentation into memory isolation',
    icon: Lock,
    color: '#10B981',
    events: ['partitionGrant', 'regionMap', 'accessCheck', 'partitionRevoke'],
    standard: 'ARM TrustZone MPU · IEC 61508-3 §7.4.10 · CERT C MEM35',
    claims: [
      'MSOV.1 — partition grant sealing (base + size + permissions)',
      'MSOV.2 — revoke attestation with cause code + parent TSOV tag',
      'MSOV.3 — task-chain binding (MSOV receipt bound to TSOV head)',
      'MSOV.4 — SpiderClaw ZTA-SR governance bridge',
    ],
  },
  {
    q: 'Q4',
    id: 'TPRF-CR',
    gp: 'GP-#547',
    pcm: 'PCM-CCCCXXXIV',
    title: 'Temporal Proof',
    subtitle: 'WCET determinism sealed — violations are evidence events',
    zeroclawBridge: 'Extends SpiderClaw GPC-CR into temporal governance',
    icon: Timer,
    color: CYAN,
    events: ['taskStart', 'wcetMeasure', 'schedulerEpoch', 'tprfRoot'],
    standard: 'DO-178C §6.4 · IEC 62443-4-2 §CR 2.7 · ARINC 653 §2.3',
    claims: [
      'TPRF.1 — WCET measurement seal (start/end timestamps + declared bound)',
      'TPRF.2 — violation receipt (over-budget events sealed with delta)',
      'TPRF.3 — N-task scheduling proof composition into TPRF root',
      'TPRF.4 — SpiderClaw GPC-CR governance bridge',
    ],
  },
];

const PATENT_MAP = [PATENT_544, PATENT_545, PATENT_546, PATENT_547];

// ── Live testbed result ──────────────────────────────────────────────────────
interface QuadResult {
  taskId: string;
  tsovTag: string;
  isriTag: string;
  msovTag: string;
  tprfTag: string;
  qgovRoot: string;
  wcetBound: number;
  wcetActual: number;
  wcetPass: boolean;
  ms: number;
  events: { pillar: string; event: string; tag: string }[];
}

async function runQuadradisic(taskId: string): Promise<QuadResult> {
  const t0 = performance.now();
  const events: { pillar: string; event: string; tag: string }[] = [];

  // Q1 — Task Sovereignty chain
  const taskCreate = await hmac384(`tsov:create:task=${taskId}:priority=64:stack=8192:parent=ROOT`);
  events.push({ pillar: 'TSOV-CR', event: 'taskCreate', tag: taskCreate });
  const taskStart = await hmac384(`tsov:start:prev=${taskCreate}:task=${taskId}:ts=${Date.now()}`);
  events.push({ pillar: 'TSOV-CR', event: 'taskStart', tag: taskStart });
  const tsovTag = taskStart;

  // Q2 — ISR Integrity chain (interrupt fires during task execution)
  const isrEntry = await hmac384(`isri:entry:vector=0x2C:cpu=0:nesting=1:wcet_budget_us=20`);
  events.push({ pillar: 'ISRI-CR', event: 'isrEntry (vector=0x2C)', tag: isrEntry });
  const isrExit = await hmac384(`isri:exit:prev=${isrEntry}:elapsed_us=14:budget_ok=true`);
  events.push({ pillar: 'ISRI-CR', event: 'isrExit (14µs < 20µs ✓)', tag: isrExit });
  const isriTag = isrExit;

  // Q3 — Memory Sovereignty chain
  const grant = await hmac384(`msov:grant:task=${taskId}:base=0x20040000:size=8192:rw=true:ts=${Date.now()}`);
  events.push({ pillar: 'MSOV-CR', event: 'partitionGrant (8KiB RW)', tag: grant });
  const msovBound = await hmac384(`msov:bind:task_tsov=${tsovTag}:grant=${grant}`);
  events.push({ pillar: 'MSOV-CR', event: 'taskChainBind', tag: msovBound });
  const msovTag = msovBound;

  // Q4 — Temporal Proof chain
  const wcetBound = 500; // µs
  const wcetActual = 312 + Math.floor(Math.random() * 80); // 312–391µs
  const wcetPass = wcetActual <= wcetBound;
  const wcetSeal = await hmac384(`tprf:measure:task=${taskId}:wcet_bound_us=${wcetBound}:actual_us=${wcetActual}:pass=${wcetPass}`);
  events.push({ pillar: 'TPRF-CR', event: `WCET seal (${wcetActual}µs / ${wcetBound}µs ${wcetPass ? '✓' : '⚠'})`, tag: wcetSeal });
  const epochRoot = await hmac384(`tprf:epoch:prev=${wcetSeal}:tasks=1:all_pass=${wcetPass}`);
  events.push({ pillar: 'TPRF-CR', event: 'schedulerEpochRoot', tag: epochRoot });
  const tprfTag = epochRoot;

  // Quadradisic root — composites all four pillars into QGOV-CR
  const qgovRoot = await hmac384(`qgov:tsov=${tsovTag}:isri=${isriTag}:msov=${msovTag}:tprf=${tprfTag}:task=${taskId}:fam-zc=zeroclaw-gpc-cr`);
  events.push({ pillar: 'QGOV-CR', event: 'QuadradisicRoot', tag: qgovRoot });

  return {
    taskId, tsovTag, isriTag, msovTag, tprfTag, qgovRoot,
    wcetBound, wcetActual, wcetPass,
    ms: Math.round(performance.now() - t0),
    events,
  };
}

// ── sub-components ───────────────────────────────────────────────────────────
function PillarCard({ p, idx, patent }: { p: typeof PILLARS[0]; idx: number; patent: typeof PATENT_544 }) {
  const Icon = p.icon;
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: idx * 0.1 }}
      className="rounded-xl border bg-card/60 backdrop-blur-sm overflow-hidden"
      style={{ borderColor: `${p.color}30` }}
    >
      {/* header stripe */}
      <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: `${p.color}20`, background: `${p.color}0A` }}>
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: `${p.color}18` }}>
            <Icon className="w-4 h-4" style={{ color: p.color }} />
          </div>
          <div>
            <span className="text-[13px] font-mono font-bold uppercase tracking-widest" style={{ color: p.color }}>{p.q} · {p.id}</span>
            <div className="text-[13px] font-mono text-muted-foreground">{p.gp} · {p.pcm}</div>
          </div>
        </div>
        <span className="text-[8px] font-mono px-1.5 py-0.5 rounded border" style={{ borderColor: `${p.color}30`, color: p.color, background: `${p.color}10` }}>
          {patent.stage === 'preparing' ? 'PREPARING' : patent.stage.toUpperCase()}
        </span>
      </div>

      {/* body */}
      <div className="px-4 py-4 space-y-3">
        <div>
          <div className="text-sm font-bold text-white mb-0.5">{p.title}</div>
          <div className="text-[13px] text-muted-foreground leading-relaxed">{p.subtitle}</div>
        </div>

        {/* SpiderClaw bridge */}
        <div className="text-[13px] font-mono px-2.5 py-1.5 rounded border border-cyan-500/20 bg-cyan-500/5 text-cyan-400">
          ⤷ {p.zeroclawBridge}
        </div>

        {/* Hook events */}
        <div className="space-y-1">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground/60 mb-1">Hook events</div>
          {p.events.map(ev => (
            <div key={ev} className="flex items-center gap-1.5 text-[13px] font-mono" style={{ color: `${p.color}CC` }}>
              <span className="w-1 h-1 rounded-full shrink-0" style={{ background: p.color }} />
              ag{p.id.split('-')[0].toLowerCase()}Hook.{ev}()
            </div>
          ))}
        </div>

        {/* Claims */}
        <div className="space-y-1">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground/60 mb-1">Claims</div>
          {p.claims.map(c => (
            <div key={c} className="text-[9.5px] font-mono text-muted-foreground leading-snug">{c}</div>
          ))}
        </div>

        <div className="text-[13px] font-mono text-muted-foreground/50 pt-1 border-t border-border/40">{p.standard}</div>
      </div>
    </motion.div>
  );
}

function PatentBadge({ patent, label }: { patent: typeof PATENT_544; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[13px] font-mono border" style={{ borderColor: `${VIOLET}30`, background: `${VIOLET}0A`, color: VIOLET_MID }}>
      <ShieldCheck className="w-2.5 h-2.5" />
      {label} · {patent.stage === 'preparing' ? 'Preparing' : patent.stage === 'submitted' ? `Filed ${patent.filingDate}` : patent.stage}
    </span>
  );
}

// ── Live testbed display ─────────────────────────────────────────────────────
function QuadTestbed() {
  const [result, setResult] = useState<QuadResult | null>(null);
  const [running, setRunning] = useState(false);
  const [taskSuffix, setTaskSuffix] = useState(1);

  const run = useCallback(async () => {
    setRunning(true);
    const r = await runQuadradisic(`TASK-${String(taskSuffix).padStart(3, '0')}`);
    setTaskSuffix(s => s + 1);
    setResult(r);
    setRunning(false);
  }, [taskSuffix]);

  useEffect(() => { run(); }, []);

  return (
    <div className="rounded-xl border bg-black/40 overflow-hidden" style={{ borderColor: `${VIOLET}30` }}>
      {/* toolbar */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b" style={{ borderColor: `${VIOLET}20`, background: `${VIOLET}08` }}>
        <div className="flex items-center gap-2 text-[13px] font-mono uppercase tracking-widest" style={{ color: VIOLET_MID }}>
          <span className="w-2 h-2 rounded-full animate-pulse" style={{ background: VIOLET }} />
          AIGoverner^RTOS · Quadradisic Testbed · SHA-384 · WebCrypto
        </div>
        <button
          onClick={run}
          disabled={running}
          className="px-3 py-1 rounded text-[13px] font-mono font-bold uppercase tracking-widest transition-all disabled:opacity-50"
          style={{ background: `${VIOLET}20`, color: VIOLET_MID, border: `1px solid ${VIOLET}40` }}
        >
          {running ? 'Running…' : 'Run Hooks →'}
        </button>
      </div>

      {/* event stream */}
      <div className="px-4 py-3 space-y-1.5 min-h-[220px] font-mono">
        <AnimatePresence mode="wait">
          {result && (
            <motion.div key={result.taskId} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-1.5">
              <div className="text-[13px] text-muted-foreground/60 mb-2">
                task={result.taskId} · {result.ms}ms · wcet={result.wcetActual}µs/{result.wcetBound}µs
              </div>
              {result.events.map((ev, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.06 }}
                  className="flex items-center justify-between text-[13px] gap-4"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="shrink-0 text-[13px] px-1.5 py-px rounded font-bold" style={{
                      background: ev.pillar === 'QGOV-CR' ? `${VIOLET}20` :
                        ev.pillar === 'TSOV-CR' ? '#8B5CF620' :
                        ev.pillar === 'ISRI-CR' ? '#F59E0B20' :
                        ev.pillar === 'MSOV-CR' ? '#10B98120' : '#00E5FF20',
                      color: ev.pillar === 'QGOV-CR' ? VIOLET_MID :
                        ev.pillar === 'TSOV-CR' ? VIOLET_MID :
                        ev.pillar === 'ISRI-CR' ? '#FCD34D' :
                        ev.pillar === 'MSOV-CR' ? '#34D399' : CYAN,
                    }}>
                      {ev.pillar}
                    </span>
                    <span className="text-muted-foreground/80 truncate">{ev.event}</span>
                  </div>
                  <span className="text-[13px] shrink-0" style={{ color: ev.pillar === 'QGOV-CR' ? VIOLET : '#6b7280' }}>
                    {ev.tag}…
                  </span>
                </motion.div>
              ))}

              {/* Quadradisic root summary */}
              <div className="mt-3 pt-3 border-t space-y-1.5" style={{ borderColor: `${VIOLET}25` }}>
                <div className="flex items-center justify-between text-[13px] font-bold">
                  <span style={{ color: VIOLET }}>QGOV-CR · Quadradisic Root</span>
                  <span style={{ color: VIOLET }}>{result.qgovRoot}…</span>
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-[9.5px] font-mono">
                  <span className="text-muted-foreground">TSOV (Task Sovereignty)</span>
                  <span className="text-muted-foreground/70">{result.tsovTag}…</span>
                  <span className="text-muted-foreground">ISRI (ISR Integrity)</span>
                  <span className="text-muted-foreground/70">{result.isriTag}…</span>
                  <span className="text-muted-foreground">MSOV (Memory Sovereignty)</span>
                  <span className="text-muted-foreground/70">{result.msovTag}…</span>
                  <span className="text-muted-foreground">TPRF (Temporal Proof)</span>
                  <span className="text-muted-foreground/70 flex items-center gap-1">
                    {result.tprfTag}…
                    {result.wcetPass
                      ? <span className="text-green-400 text-[8px]">✓ within WCET</span>
                      : <span className="text-amber-400 text-[8px]">⚠ WCET exceeded</span>}
                  </span>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        {!result && running && (
          <div className="flex items-center gap-2 text-muted-foreground/60 text-[13px] font-mono pt-4">
            <Activity className="w-3.5 h-3.5 animate-spin" />
            Initializing hook chain…
          </div>
        )}
      </div>
    </div>
  );
}

// ── SpiderClaw foundation ──────────────────────────────────────────────────────
const ZC_BRIDGES = [
  { src: 'C2P-CR', arrow: 'TSOV-CR', desc: 'C2 Command Provenance → Task Sovereignty' },
  { src: 'ZCR-SR', arrow: 'ISRI-CR', desc: 'SpiderClaw Posture Receipt → ISR Integrity' },
  { src: 'ZTA-SR', arrow: 'MSOV-CR', desc: 'Zero-Trust Micro-seg → Memory Sovereignty' },
  { src: 'GPC-CR', arrow: 'TPRF-CR', desc: 'Governance Proof Chain → Temporal Proof' },
];

// ── Main page ────────────────────────────────────────────────────────────────
export default function AiGovernerRtos() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <PageMeta
        title="AIGoverner^RTOS — Quadradisic Governer | Guardian Posse™"
        description="Guardian Posse AIGoverner^RTOS: TSOV temporal sovereignty, ISRI inference receipt, MSOV model sovereignty, TPRF thermal proof — AI governance receipts at kernel interrupt speed for FreeRTOS, VxWorks, QNX, and SafeRTOS. GP-#544–#547, PCM-CCCCXXXI–CCCCXXXIV."
        path="/aigoverner-rtos"
      />
      {/* ── Hero ── */}
      <section className="relative overflow-hidden border-b border-border bg-gradient-to-br from-background via-background to-violet-950/20 pt-28 pb-20">
        <div className="absolute inset-0 scanlines opacity-30" />
        <div className="absolute top-0 right-0 w-[700px] h-[500px] rounded-full blur-[180px] pointer-events-none" style={{ background: `${VIOLET}12` }} />

        <div className="container mx-auto px-6 max-w-7xl relative z-10">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="max-w-4xl"
          >
            {/* logo lockup */}
            <div className="flex items-center gap-3 mb-6">
              <img
                src={`${import.meta.env.BASE_URL}guardian-posse-logo.png`}
                alt="Guardian Posse"
                className="w-10 h-10 object-contain"
              />
              <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full border bg-card/50 backdrop-blur-sm" style={{ borderColor: `${VIOLET}40` }}>
                <span className="w-2 h-2 rounded-full animate-pulse" style={{ background: VIOLET }} />
                <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                  AIGoverner^RTOS · Guardian Posse · FAM-QD · GP-#544–547
                </span>
              </div>
            </div>

            <h1 className="text-5xl md:text-7xl font-bold tracking-tight leading-[1.08] mb-6">
              <span style={{ color: VIOLET }}>AIGoverner</span>
              <sup className="text-[0.4em] font-mono tracking-wider align-super ml-1" style={{ color: CYAN }}>RTOS</sup>
              <br />
              <span className="text-white">Quadradisic</span>{' '}
              <span className="font-serif italic" style={{ color: VIOLET_MID }}>Governer</span>
            </h1>

            <p className="text-lg text-muted-foreground max-w-2xl mb-8 font-mono leading-relaxed">
              Guardian Posse's four-pillar RTOS governance framework — every task creation,
              interrupt invocation, memory grant, and WCET measurement sealed into a{' '}
              <span style={{ color: VIOLET }}>SHA-384 SpiderClaw chain</span>, making RTOS
              correctness a first-class evidence dimension in the AIGoverner Nucleus.
            </p>

            {/* PQC status chips */}
            <div className="flex flex-wrap items-center gap-2 mb-8">
              {[
                { label: 'FAM-QD · 4 Pillars', color: VIOLET },
                { label: 'SHA-384 Chain', color: VIOLET },
                { label: 'SpiderClaw Bridge', color: CYAN },
                { label: 'VxWorks-Compatible Hooks', color: VIOLET_MID },
                { label: 'DO-178C · IEC 61508', color: '#6b7280' },
              ].map(c => (
                <span key={c.label} className="inline-flex items-center px-2.5 py-1 rounded-full border text-[13px] font-mono font-bold uppercase tracking-widest" style={{ borderColor: `${c.color}35`, background: `${c.color}0C`, color: c.color }}>
                  {c.label}
                </span>
              ))}
            </div>

            <div className="flex items-center gap-4">
              <Link href="/nucleus-aigoverner-rtos" className="inline-flex items-center gap-2 px-6 py-3 rounded font-bold text-sm uppercase tracking-wide transition-all" style={{ background: VIOLET, color: '#fff' }}>
                Nucleus Bridge <ArrowRight className="w-4 h-4" />
              </Link>
              <Link href="/aigoverner-rtos-fips" className="inline-flex items-center gap-2 px-6 py-3 rounded border font-bold text-sm uppercase tracking-wide transition-all hover:bg-muted" style={{ borderColor: `${VIOLET}40`, color: VIOLET }}>
                FIPS 140-3 Closure
              </Link>
              <Link href="/zeroclaw" className="inline-flex items-center gap-2 px-6 py-3 rounded border font-bold text-sm uppercase tracking-wide transition-all hover:bg-muted" style={{ borderColor: `${CYAN}40`, color: CYAN }}>
                SpiderClaw Foundation
              </Link>
              <Link href="/nucleus-rtos-sdk" className="inline-flex items-center gap-2 px-6 py-3 text-muted-foreground hover:text-foreground font-bold text-sm uppercase tracking-wide underline decoration-border underline-offset-4">
                Nucleus^RTOS SDK
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── What is Quadradisic? ── */}
      <section className="py-16 border-b border-border">
        <div className="container mx-auto px-6 max-w-7xl">
          <div className="grid lg:grid-cols-[1fr_1fr] gap-12 items-start">
            <div>
              <h2 className="text-3xl font-bold mb-4">
                What is the{' '}
                <span style={{ color: VIOLET }}>Quadradisic Governer</span>?
              </h2>
              <p className="text-muted-foreground leading-relaxed mb-4">
                Standard RTOS frameworks (VxWorks, QNX, FreeRTOS) expose powerful hook
                interfaces — <code className="text-xs bg-muted px-1 rounded">taskCreateHookAdd</code>,{' '}
                <code className="text-xs bg-muted px-1 rounded">intConnect</code>,{' '}
                <code className="text-xs bg-muted px-1 rounded">vmStateSet</code> — but they produce
                no cryptographic evidence. When a task spawns, an ISR fires, or a memory partition
                is granted, there is no tamper-evident receipt that it happened correctly.
              </p>
              <p className="text-muted-foreground leading-relaxed mb-4">
                The Quadradisic Governer replaces silent runtime events with{' '}
                <span className="text-white">governance receipts</span>. Each of the four{' '}
                <span style={{ color: VIOLET }}>ag*Hook</span> APIs fires a SHA-384 CRTA
                chain event that enters the SpiderClaw family and propagates into the
                AIGoverner Nucleus — making RTOS runtime evidence as auditable as
                network or AI governance evidence.
              </p>
              <p className="text-muted-foreground leading-relaxed">
                The name <em style={{ color: VIOLET_MID }}>Quadradisic</em> reflects the
                four-rooted foundation: four SpiderClaw bridges, four chain families,
                four governance dimensions — task, interrupt, memory, and time — composing
                into a single <span style={{ color: VIOLET }}>QGOV-CR</span> Quadradisic root.
              </p>
            </div>

            {/* SpiderClaw bridge diagram */}
            <div className="rounded-xl border bg-card/60 p-5" style={{ borderColor: `${VIOLET}25` }}>
              <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-4">SpiderClaw FAM-ZC → FAM-QD bridge</div>
              <div className="space-y-3">
                {ZC_BRIDGES.map(b => (
                  <div key={b.src} className="flex items-center gap-3">
                    <span className="text-[13px] font-mono font-bold px-2 py-1 rounded border text-cyan-400 border-cyan-400/30 bg-cyan-400/5 w-20 text-center shrink-0">{b.src}</span>
                    <ChevronRight className="w-3 h-3 text-muted-foreground/40 shrink-0" />
                    <span className="text-[13px] font-mono font-bold px-2 py-1 rounded border w-20 text-center shrink-0" style={{ color: VIOLET_MID, borderColor: `${VIOLET}40`, background: `${VIOLET}0C` }}>{b.arrow}</span>
                    <span className="text-[13px] font-mono text-muted-foreground leading-tight">{b.desc}</span>
                  </div>
                ))}
              </div>
              <div className="mt-4 pt-4 border-t border-border/40">
                <div className="flex items-center gap-2 text-[13px] font-mono">
                  <span className="font-bold" style={{ color: VIOLET }}>QGOV-CR</span>
                  <span className="text-muted-foreground/60">=</span>
                  <span className="text-muted-foreground">SHA-384(TSOV + ISRI + MSOV + TPRF + SpiderClaw GPC-CR)</span>
                </div>
                <div className="text-[13px] font-mono text-muted-foreground/50 mt-1">
                  Quadradisic root enters AIGoverner Nucleus as a first-class evidence dimension
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Four Pillars ── */}
      <section className="py-16 border-b border-border">
        <div className="container mx-auto px-6 max-w-7xl">
          <div className="mb-10">
            <h2 className="text-3xl font-bold mb-2">Four Governance Pillars</h2>
            <p className="text-muted-foreground font-mono text-sm">Each pillar is a distinct invention, a distinct SpiderClaw bridge, and a distinct SHA-384 chain family.</p>
          </div>
          <div className="grid md:grid-cols-2 gap-5">
            {PILLARS.map((p, i) => (
              <PillarCard key={p.id} p={p} idx={i} patent={PATENT_MAP[i]} />
            ))}
          </div>
        </div>
      </section>

      {/* ── RTOS Certainty Extension ── */}
      <section className="py-16 border-b border-border bg-card/20">
        <div className="container mx-auto px-6 max-w-7xl">
          <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 0.1 }}
            className="mb-8">
            <div className="flex flex-wrap items-center gap-2 mb-4">
              <span className="font-mono text-[13px] uppercase tracking-[0.3em] text-cyan-400/70 border border-cyan-400/20 rounded px-3 py-1">RTOS Certainty Extension · GP-#704–#706 · #752–#753 · PCM-DXCI–DXCIII · DCXXXIX–DCXL</span>
            </div>
            <h2 className="text-2xl font-bold text-white mb-2">The Clock. The Switch. The Wire. The Peripheral. The Boot.</h2>
            <p className="text-sm text-muted-foreground/60 max-w-2xl leading-relaxed">
              Five governance gaps that only exist inside an RTOS — and that no governance system outside an RTOS can close.
              The tick that drives every receipt. The context switch between governed and ungoverned execution.
              The hardware data handed from interrupt to task without a provenance chain.
              The peripheral hardware that generates the data before it reaches the ISR.
              The pre-RTOS boot sequence that runs before the governance chain begins.
            </p>
          </motion.div>

          <div className="grid md:grid-cols-3 gap-5">
            {[
              {
                id: 'RTGC', gp: 'GP-#704', pcm: 'PCM-DXCI', stage: PATENT_704.stage,
                color: 'text-cyan-400', border: 'border-cyan-400/25', bg: 'bg-cyan-400/5',
                icon: <Timer className="w-4 h-4" />,
                title: 'RTOS Governance Clock Receipt',
                sub: 'The tick drives every receipt — so the tick is itself a governed artifact',
                body: 'Every WCET measurement, every timed governance receipt, every scheduler decision depends on the RTOS system tick. An adversary who drifts, overflows, or injects frequency into the tick invalidates every timed governance receipt downstream — silently. RTGC seals tick count, tick frequency Hz, wall-clock correlation delta, and drift score in a CRTA receipt at each governance epoch boundary. Tick manipulation produces a detectable chain break.',
                claims: ['Tick count + frequency sealed at governance epoch boundaries — tick manipulation = chain break', 'Wall-clock drift delta bound — frequency injection and monotonic overflow are detectable', 'RTGC receipt bound to TSOV chain head — clock tamper is linked to task governance trail', 'POSIX.1b clock_gettime semantics adapted to static-alloc RTOS monotonic counter'],
              },
              {
                id: 'SCBT', gp: 'GP-#705', pcm: 'PCM-DXCII', stage: PATENT_705.stage,
                color: 'text-violet-400', border: 'border-violet-400/25', bg: 'bg-violet-400/5',
                icon: <Activity className="w-4 h-4" />,
                title: 'Scheduler Context Binding at Transition',
                sub: 'Governance chain is continuous through preemption — not just within task execution',
                body: 'When the RTOS scheduler context-switches between tasks, nothing currently receipts that switch. A governed task preempted by a non-governed task creates a governance gap between preemption and resume. SCBT seals the outgoing task\'s last CRTA head and the incoming task\'s expected CRTA head at every scheduler transition crossing a governance boundary. If a non-governed task preempts a governed task, SCBT_UNGOV fires — receipted.',
                claims: ['Scheduler transition across governance boundary is a CRTA event — chain continuous through preemption', 'Outgoing head + incoming expected head sealed — gap at transition is detectable', 'Non-governed preemptor fires SCBT_UNGOV — ungoverned interruption is auditable', 'Zero kernel modification — intercepts at wrapper level across FreeRTOS / SafeRTOS / VxWorks'],
              },
              {
                id: 'IRTG', gp: 'GP-#706', pcm: 'PCM-DXCIII', stage: PATENT_706.stage,
                color: 'text-amber-400', border: 'border-amber-400/25', bg: 'bg-amber-400/5',
                icon: <Zap className="w-4 h-4" />,
                title: 'ISR Data Provenance Tag',
                sub: 'Hardware-to-inference data lineage — ISR-minted, lock-free, interrupt-safe',
                body: 'ISRI-CR (GP-#545) governs ISR execution integrity. IRTG governs what ISRs produce. When an ISR captures hardware data and hands it to a task via queue or mailbox, that data must carry an ISR-minted provenance tag. Without it, a task-level adversary can inject falsified data and the governed task cannot distinguish hardware from injection. IRTG is lock-free, interrupt-safe — double-buffer flip, pure HMAC, no mutex, no malloc — and the receiving task chains it into TSOV.',
                claims: ['ISR-minted: interrupt vector + nesting depth + hardware timestamp bound at interrupt level', 'Lock-free: double-buffer flip — no mutex, no blocking, no heap in ISR context', 'Task binding: receiving task chains irtgTag into TSOV — hardware-to-inference lineage is complete', 'Distinct from ISRI-CR (execution) — IRTG governs data OUTPUT, not ISR lifecycle'],
              },
              {
                id: 'HPID', gp: 'GP-#752', pcm: 'PCM-DCXXXIX', stage: PATENT_752.stage,
                color: 'text-emerald-400', border: 'border-emerald-400/25', bg: 'bg-emerald-400/5',
                icon: <Cpu className="w-4 h-4" />,
                title: 'Hardware Peripheral Integrity Directive',
                sub: 'Sensor-to-chain provenance starting at the peripheral, not the ISR',
                body: 'IRTG-CR governs what ISRs produce. HPID-CR governs the peripheral hardware that produces the data before it reaches the ISR. A compromised hardware peripheral can inject falsified sensor data upstream of the ISR — peripheral substitution is undetectable at the software layer. HPID-CR seals the peripheral registration: peripheralId, peripheralType (SENSOR/ACTUATOR/ADC/UART/SPI), vendorId, firmwareVersion, and configRegistersHash. IRTG data provenance tags reference hpidTag — data from an unregistered peripheral has no valid HPID-CR chain predecessor.',
                claims: ['Peripheral identity: peripheralId + vendorId committed — peripheral claims governance coverage without a chain-traceable HPID-CR', 'Config-register sealing: configRegistersHash committed — peripheral reconfiguration without a new HPID-CR is chain-detectable', 'IRTG reference: ISR data provenance tags reference hpidTag — data from unregistered peripheral has no HPID-CR predecessor', 'Substitution detection: peripheral swap without new HPID-CR produces a provenance gap between the prior hpidTag and the data stream'],
              },
              {
                id: 'WCBT', gp: 'GP-#753', pcm: 'PCM-DCXL', stage: PATENT_753.stage,
                color: 'text-violet-400', border: 'border-violet-400/25', bg: 'bg-violet-400/5',
                icon: <ShieldCheck className="w-4 h-4" />,
                title: 'Watchdog Boot Attestation Receipt',
                sub: 'Governance chain extended to pre-RTOS boot sequence',
                body: 'The AIGoverner^RTOS governance chain starts at the first TSOV-CR task creation event — leaving the boot sequence before RTOS scheduler start as an ungoverned period. Firmware running before the RTOS (bootloader, hardware init, crypto key loading) has no receipt. WCBT-CR is the boot attestation receipt that precedes all TSOV-CR receipts: bootloaderId, bootloaderHash, kernelImageHash, initialRamfsHash, bootTimestamp, and watchdogCounterAtBoot. The first TSOV-CR references wcbtTag — an RTOS governance chain without a WCBT-CR predecessor has an ungoverned pre-RTOS boot period.',
                claims: ['Bootloader binding: bootloaderId + bootloaderHash committed — bootloader substitution produces a distinct WCBT-CR breaking the chain from any prior trusted boot', 'Kernel-image hash: kernelImageHash committed — kernel tamper between flash and RTOS start is chain-detectable', 'TSOV-CR reference: first task genesis receipt references wcbtTag — RTOS execution without a boot attestation predecessor is chain-detectable as ungoverned boot', 'Watchdog counter: hardware watchdog count at boot provides tamper evidence if boot was delayed or retried by an adversary'],
              },
            ].map((inv, i) => (
              <motion.div key={inv.id}
                initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
                transition={{ delay: i * 0.08 }}
                className={`rounded-xl border ${inv.border} ${inv.bg} p-5`}>
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className={inv.color}>{inv.icon}</span>
                    <span className={`font-mono text-xs font-bold ${inv.color}`}>{inv.id}</span>
                    <span className="font-mono text-[13px] text-muted-foreground/40 border border-border/30 rounded px-1.5 py-0.5">{inv.stage}</span>
                  </div>
                  <span className="font-mono text-[13px] text-muted-foreground/30">{inv.pcm}</span>
                </div>
                <div className="font-bold text-sm mb-1">{inv.title}</div>
                <div className={`font-mono text-[13px] mb-2 ${inv.color} opacity-70`}>{inv.gp} · {inv.sub}</div>
                <p className="text-xs text-muted-foreground mb-3 leading-relaxed">{inv.body}</p>
                <ul className="space-y-1">
                  {inv.claims.map(c => (
                    <li key={c} className="flex items-start gap-1.5 text-[13px] text-muted-foreground/60">
                      <span className={`${inv.color} mt-0.5 shrink-0`}>›</span>
                      <span>{c}</span>
                    </li>
                  ))}
                </ul>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Live testbed ── */}
      <section className="py-16 border-b border-border">
        <div className="container mx-auto px-6 max-w-7xl">
          <div className="max-w-3xl">
            <h2 className="text-3xl font-bold mb-2">Live Quadradisic Testbed</h2>
            <p className="text-muted-foreground font-mono text-sm mb-6">
              WebCrypto HMAC-SHA-384 chain running in-browser — simulates one full task lifecycle
              across all four governance pillars, composing into a single QGOV-CR root.
            </p>
            <QuadTestbed />
            <div className="mt-3 text-[9.5px] font-mono text-muted-foreground/50">
              SHA-384 HMAC computed by WebCrypto API · zero server round-trips ·
              each run produces a unique chain binding task identity, ISR events,
              memory grants, and WCET measurement into one verifiable receipt.
            </div>
          </div>
        </div>
      </section>

      {/* ── Patent strip ── */}
      <section className="py-12 border-b border-border bg-card/30">
        <div className="container mx-auto px-6 max-w-7xl">
          <div className="flex items-center gap-2 mb-5">
            <ShieldCheck className="w-4 h-4" style={{ color: VIOLET }} />
            <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">IP Foundation · FAM-QD + RTOS Extension · 9 Patent Applications</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {PILLARS.map((p, i) => (
              <PatentBadge key={p.id} patent={PATENT_MAP[i]} label={`${p.gp} · ${p.id}`} />
            ))}
          </div>
          <div className="mt-4 text-[13px] font-mono text-muted-foreground/50 max-w-2xl">
            Patent applications in preparation. "Patent application in preparation" indicates pre-filing
            stage. All four inventions are backed by live, production-testable implementations in
            this monorepo. AIGoverner, Quadradisic Governer, and AIGoverner^RTOS are Guardian Posse trademarks.
          </div>
        </div>
      </section>

      {/* ── Ecosystem links ── */}
      <section className="py-14">
        <div className="container mx-auto px-6 max-w-7xl">
          <h2 className="text-xl font-bold mb-6 text-muted-foreground uppercase tracking-widest text-sm font-mono">Related in the AIGoverner Ecosystem</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'SpiderClaw C2 Cyber', href: '/zeroclaw', color: CYAN, desc: 'The FAM-ZC foundation: C2P/ZCR/TIA/RoE/ZTA/GPC — 6 submitted patents' },
              { label: 'SpiderClaw Gov Bridge', href: '/nucleus-zeroclaw-gov', color: CYAN, desc: 'Nucleus bridge aggregating all 6 FAM-ZC chain heads' },
              { label: 'Nucleus^RTOS SDK', href: '/nucleus-rtos-sdk', color: '#F2A900', desc: 'RTOS SDK posture and accreditation matrix' },
              { label: 'AIGoverner Hub', href: '/ai-governer', color: VIOLET, desc: 'The complete AIGoverner platform — VeriGate · Nucleus · 163+ chains' },
            ].map(l => (
              <Link key={l.href} href={l.href} className="rounded-xl border bg-card/50 hover:bg-card/80 transition-all p-4 group" style={{ borderColor: `${l.color}20` }}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-bold" style={{ color: l.color }}>{l.label}</span>
                  <ExternalLink className="w-3.5 h-3.5 text-muted-foreground/40 group-hover:text-muted-foreground transition-colors" />
                </div>
                <p className="text-[13px] text-muted-foreground leading-relaxed">{l.desc}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
