// HumanoidDemo.tsx
// PCM^bot × Live Cognitive Persistence Demo
// Watch cognitive state survive a simulated power cycle in real time
// GP-DOC-HR-005 · Revision 01 · 2026-07-13 · Status: Prototype

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Header } from '@/components/Header';
import { Link } from 'wouter';
import { ArrowLeft, Power, RotateCcw, Activity, Brain, Shield, Thermometer, Eye, Radio, CheckCircle, AlertCircle, Loader } from 'lucide-react';

const fade = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } };

// ── Deterministic hash ────────────────────────────────────────────────────────
function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function mockCrta(seed: string): string {
  const a = djb2(seed).toString(16).padStart(8, '0');
  const b = djb2(seed + 'ch').toString(16).padStart(4, '0');
  const c = djb2(seed + 'tail').toString(16).slice(-4);
  return `${a}${b}…${c}`;
}

// ── Types ──────────────────────────────────────────────────────────────────────
type Phase = 'running' | 'power-down' | 'cold-boot' | 'restored';
type SubsystemState = 'ok' | 'lost' | 'restoring' | 'restored';

interface ReceiptEvent {
  id: number;
  ts: string;
  label: string;
  tag: string;
  type: 'normal' | 'warning' | 'power' | 'restore';
}

interface Subsystem {
  id: string;
  label: string;
  icon: React.ReactNode;
  state: SubsystemState;
  detail: string;
}

// ── Wear oracle ────────────────────────────────────────────────────────────────
function computeWearEpoch(tick: number): { epoch: number; pct: number; cells: number[] } {
  const base = Math.floor(tick / 12);
  const cells = Array.from({ length: 32 }, (_, i) =>
    Math.min(100, Math.floor((djb2(`${i}-${tick}`) % 30) + base * 2))
  );
  const avg = cells.reduce((a, b) => a + b, 0) / cells.length;
  return { epoch: base + 1, pct: Math.min(100, avg), cells };
}

// ── Receipt log ───────────────────────────────────────────────────────────────
const EVENT_TEMPLATES = [
  { label: 'Grasp sequence checkpointed', type: 'normal' as const },
  { label: 'Environment map sector written', type: 'normal' as const },
  { label: 'Motor calibration sealed', type: 'normal' as const },
  { label: 'Sensor fusion epoch receipted', type: 'normal' as const },
  { label: 'Wear-epoch leveling applied', type: 'normal' as const },
  { label: 'KV-cache snapshot committed', type: 'normal' as const },
  { label: 'ZTA attestation refreshed', type: 'normal' as const },
  { label: 'Task continuity link sealed', type: 'normal' as const },
];

function nowStr(): string {
  return new Date().toISOString().slice(11, 23);
}

// ── Subsystem status grid ─────────────────────────────────────────────────────
const SUBSYSTEM_DEFS: { id: string; label: string; icon: React.ReactNode; detail: string }[] = [
  { id: 'loco',    label: 'Locomotion',  icon: <Activity className="w-3.5 h-3.5" />, detail: 'Joint state + motor params' },
  { id: 'percep',  label: 'Perception',  icon: <Eye className="w-3.5 h-3.5" />,      detail: 'Sensor fusion map cache' },
  { id: 'cogn',    label: 'Cognition',   icon: <Brain className="w-3.5 h-3.5" />,    detail: 'KV-cache + model weights' },
  { id: 'safety',  label: 'Safety',      icon: <Shield className="w-3.5 h-3.5" />,   detail: 'ZTA attestation chain' },
  { id: 'power',   label: 'Power',       icon: <Thermometer className="w-3.5 h-3.5" />, detail: 'Thermal + power budget' },
  { id: 'telem',   label: 'Telemetry',   icon: <Radio className="w-3.5 h-3.5" />,    detail: 'Task continuity receipts' },
];

const SUBSYSTEM_STATE_STYLE: Record<SubsystemState, { bg: string; text: string; dot: string; label: string }> = {
  ok:        { bg: 'bg-emerald-500/10 border-emerald-500/30', text: 'text-emerald-400', dot: 'bg-emerald-400', label: 'LIVE' },
  lost:      { bg: 'bg-red-500/10 border-red-500/40',         text: 'text-red-400',     dot: 'bg-red-400 animate-pulse', label: 'LOST' },
  restoring: { bg: 'bg-amber-500/10 border-amber-500/30',     text: 'text-amber-400',   dot: 'bg-amber-400 animate-pulse', label: 'RESTORING' },
  restored:  { bg: 'bg-lime-400/10 border-lime-400/30',       text: 'text-lime-400',    dot: 'bg-lime-400', label: 'RESTORED' },
};

// ── Wear cell grid ─────────────────────────────────────────────────────────────
function WearGrid({ cells, lost }: { cells: number[]; lost: boolean }) {
  return (
    <div className="grid grid-cols-8 gap-0.5">
      {cells.map((v, i) => {
        const opacity = lost ? 0.1 : 0.1 + (v / 100) * 0.7;
        const color = v < 30 ? 'bg-emerald-400' : v < 70 ? 'bg-amber-400' : 'bg-red-400';
        return (
          <div key={i} className={`h-3 rounded-sm ${color}`} style={{ opacity }} title={`Cell ${i}: ${v}%`} />
        );
      })}
    </div>
  );
}

export default function HumanoidDemo() {
  const [phase, setPhase]       = useState<Phase>('running');
  const [tick, setTick]         = useState(0);
  const [receipts, setReceipts] = useState<ReceiptEvent[]>([]);
  const [subsystems, setSubsystems] = useState<Subsystem[]>(
    SUBSYSTEM_DEFS.map(d => ({ ...d, state: 'ok' as SubsystemState }))
  );
  const [sealedState, setSealedState] = useState<string | null>(null);
  const [restoredFrom, setRestoredFrom] = useState<string | null>(null);
  const [cycleCount, setCycleCount]   = useState(0);
  const eventIdRef = useRef(100);
  const phaseRef   = useRef<Phase>('running');
  phaseRef.current = phase;

  const addReceipt = useCallback((label: string, type: ReceiptEvent['type']) => {
    const id = ++eventIdRef.current;
    setReceipts(prev => [{
      id,
      ts: nowStr(),
      label,
      tag: mockCrta(`${label}-${id}`),
      type,
    }, ...prev].slice(0, 30));
  }, []);

  // Normal tick — generates receipts every 2s
  useEffect(() => {
    if (phase !== 'running') return;
    const id = setInterval(() => {
      setTick(t => t + 1);
      const tmpl = EVENT_TEMPLATES[Math.floor(Math.random() * EVENT_TEMPLATES.length)];
      addReceipt(tmpl.label, tmpl.type);
    }, 2000);
    return () => clearInterval(id);
  }, [phase, addReceipt]);

  // Power-cycle sequence
  const triggerPowerCycle = useCallback(async () => {
    if (phaseRef.current !== 'running') return;

    // 1 — seal state
    const tag = mockCrta(`seal-${Date.now()}`);
    setSealedState(tag);
    addReceipt('PMR-CR: cognitive state sealed before shutdown', 'warning');
    addReceipt('PMR-CR: joint state + KV-cache + map committed', 'warning');

    await new Promise(r => setTimeout(r, 800));

    // 2 — power down
    setPhase('power-down');
    setSubsystems(prev => prev.map(s => ({ ...s, state: 'lost' })));
    addReceipt('⚡ POWER CYCLE DETECTED — all volatile state lost', 'power');
    setCycleCount(c => c + 1);

    await new Promise(r => setTimeout(r, 1800));

    // 3 — cold boot
    setPhase('cold-boot');
    addReceipt('COLD-BOOT: reading PMR-CR receipt from NVM…', 'restore');

    // restore subsystems one by one
    const order = ['power', 'safety', 'loco', 'percep', 'cogn', 'telem'];
    for (const sid of order) {
      await new Promise(r => setTimeout(r, 280));
      setSubsystems(prev => prev.map(s => s.id === sid ? { ...s, state: 'restoring' } : s));
    }

    await new Promise(r => setTimeout(r, 600));

    addReceipt('PMR-CR verified — receipt hash matches NVM contents', 'restore');
    addReceipt('ETC-SR: task continuity chain restored', 'restore');

    for (const sid of order) {
      await new Promise(r => setTimeout(r, 200));
      setSubsystems(prev => prev.map(s => s.id === sid ? { ...s, state: 'restored' } : s));
    }

    await new Promise(r => setTimeout(r, 400));

    // 4 — back to running
    setPhase('restored');
    setRestoredFrom(tag);
    addReceipt('✓ COGNITIVE STATE RESTORED — byte-identical to sealed receipt', 'restore');

    await new Promise(r => setTimeout(r, 1200));

    setPhase('running');
    setSubsystems(prev => prev.map(s => ({ ...s, state: 'ok' })));
    addReceipt('Resuming normal operation — cognitive continuity confirmed', 'normal');
  }, [addReceipt]);

  const wearData = computeWearEpoch(tick);

  const phaseLabel: Record<Phase, string> = {
    running:     '● RUNNING — receipting cognitive state',
    'power-down':'⚡ POWER DOWN — volatile state lost',
    'cold-boot': '↺ COLD BOOT — restoring from PMR-CR receipt',
    restored:    '✓ RESTORED — cognitive state byte-identical',
  };
  const phaseColor: Record<Phase, string> = {
    running:     'text-emerald-400 border-emerald-500/30 bg-emerald-500/5',
    'power-down':'text-red-400 border-red-500/30 bg-red-500/5',
    'cold-boot': 'text-amber-400 border-amber-500/30 bg-amber-500/5',
    restored:    'text-lime-400 border-lime-400/30 bg-lime-400/5',
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      <div className="max-w-6xl mx-auto px-6 pt-28 pb-24">

        {/* Back */}
        <Link href="/pcm-humanoid">
          <span className="inline-flex items-center gap-2 font-mono text-xs text-muted-foreground hover:text-foreground transition-colors mb-8 cursor-pointer">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to PCM<sup className="text-lime-400 text-[0.55em]">bot</sup> overview
          </span>
        </Link>

        {/* Header */}
        <motion.div initial="hidden" animate="show" variants={fade} className="mb-8">
          <div className="flex flex-wrap items-start justify-between gap-4 mb-3">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Guardian Posse, LLC · Live Prototype Demo</p>
              <h1 className="text-2xl font-bold mt-1">
                PCM<sup className="text-lime-400 text-[0.55em] font-mono tracking-wider align-super">bot</sup>
                <span className="text-muted-foreground font-normal"> — Live Cognitive Persistence Demo</span>
              </h1>
              <p className="text-xs text-muted-foreground mt-1">Watch cognitive state survive a power cycle. All receipts are deterministic mock data — no real hardware required.</p>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-widest border border-amber-500/40 text-amber-400 bg-amber-500/10 px-3 py-1.5 shrink-0">
              Synthetic Evidence · GP-DOC-HR-005
            </span>
          </div>
        </motion.div>

        {/* Phase status banner */}
        <div className={`font-mono text-xs px-4 py-2.5 border rounded-sm mb-6 flex items-center justify-between gap-4 transition-all duration-500 ${phaseColor[phase]}`}>
          <span>{phaseLabel[phase]}</span>
          <span className="text-muted-foreground text-[10px]">
            Cycles: {cycleCount} &nbsp;·&nbsp; Epoch: WE-{wearData.epoch.toString().padStart(3, '0')} &nbsp;·&nbsp; Tick: {tick}
          </span>
        </div>

        <div className="grid lg:grid-cols-3 gap-5">

          {/* Left — subsystem grid + power button */}
          <div className="space-y-4">

            {/* Power cycle trigger */}
            <motion.div initial="hidden" animate="show" variants={fade} className="border border-border bg-card/20 p-4 space-y-3">
              <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Power cycle control</p>
              <button
                onClick={triggerPowerCycle}
                disabled={phase !== 'running'}
                className={`w-full flex items-center justify-center gap-2 font-mono text-sm uppercase tracking-widest py-3 border transition-all ${
                  phase === 'running'
                    ? 'border-red-500/40 text-red-400 bg-red-500/5 hover:bg-red-500/10 cursor-pointer'
                    : 'border-border text-muted-foreground/30 cursor-not-allowed'
                }`}
              >
                <Power className="w-4 h-4" />
                {phase === 'running' ? 'Simulate Power Cycle' : phase === 'power-down' ? 'Power Down…' : phase === 'cold-boot' ? 'Cold Boot…' : 'Restoring…'}
              </button>
              <p className="text-[10px] font-mono text-muted-foreground/60 leading-relaxed">
                Triggers PMR-CR seal → power-down → cold-boot → byte-identical cognitive restore.
              </p>
            </motion.div>

            {/* Subsystem grid */}
            <motion.div initial="hidden" animate="show" variants={fade} transition={{ delay: 0.1 }} className="border border-border bg-card/20 p-4 space-y-3">
              <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Subsystem states</p>
              <div className="space-y-2">
                {subsystems.map(s => {
                  const style = SUBSYSTEM_STATE_STYLE[s.state];
                  return (
                    <div key={s.id} className={`border px-3 py-2 flex items-center gap-3 transition-all duration-300 ${style.bg}`}>
                      <span className={style.text}>{s.icon}</span>
                      <div className="flex-1 min-w-0">
                        <p className={`font-mono text-[10px] uppercase tracking-widest ${style.text}`}>{s.label}</p>
                        <p className="font-mono text-[9px] text-muted-foreground/60">{s.detail}</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <div className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
                        <span className={`font-mono text-[8px] ${style.text}`}>{style.label}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>

            {/* Sealed state display */}
            {(sealedState || restoredFrom) && (
              <motion.div
                initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                className="border border-lime-400/30 bg-lime-400/5 p-4 space-y-2"
              >
                <p className="font-mono text-[10px] uppercase tracking-widest text-lime-400">PMR-CR receipt bound</p>
                {sealedState && (
                  <div>
                    <p className="font-mono text-[9px] text-muted-foreground">Sealed tag</p>
                    <p className="font-mono text-[10px] text-lime-400 break-all">{sealedState}</p>
                  </div>
                )}
                {restoredFrom && phase !== 'power-down' && phase !== 'cold-boot' && (
                  <div>
                    <p className="font-mono text-[9px] text-muted-foreground">Restored from</p>
                    <p className="font-mono text-[10px] text-emerald-400 break-all">{restoredFrom}</p>
                    <div className="flex items-center gap-1.5 mt-1">
                      <CheckCircle className="w-3 h-3 text-emerald-400" />
                      <span className="font-mono text-[9px] text-emerald-400">Byte-identical restore confirmed</span>
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </div>

          {/* Center — wear map */}
          <div className="space-y-4">
            <motion.div initial="hidden" animate="show" variants={fade} transition={{ delay: 0.15 }} className="border border-border bg-card/20 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">WES wear-epoch map</p>
                <span className="font-mono text-[10px] text-lime-400">WE-{wearData.epoch.toString().padStart(3, '0')}</span>
              </div>
              <WearGrid cells={wearData.cells} lost={phase === 'power-down'} />
              <div className="flex items-center justify-between text-[9px] font-mono">
                <span className="text-emerald-400">Low wear</span>
                <span className="text-amber-400">Mid wear</span>
                <span className="text-red-400">High wear</span>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between font-mono text-[10px]">
                  <span className="text-muted-foreground">Mean wear</span>
                  <span className="text-foreground">{wearData.pct.toFixed(1)}%</span>
                </div>
                <div className="w-full h-1.5 bg-border rounded-full overflow-hidden">
                  <div
                    className="h-full bg-lime-400 transition-all duration-1000"
                    style={{ width: `${Math.min(100, wearData.pct)}%` }}
                  />
                </div>
              </div>
              <p className="text-[9px] font-mono text-muted-foreground/60 leading-relaxed">
                WES (GP-#77) uses PCM cell resistance drift as a physical clock. High-cycle joints accumulate wear faster — surfaced as a verifiable state variable.
              </p>
            </motion.div>

            {/* Metrics */}
            <motion.div initial="hidden" animate="show" variants={fade} transition={{ delay: 0.2 }} className="border border-border bg-card/20 p-4 space-y-3">
              <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Live metrics</p>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: 'Receipts sealed',  value: receipts.filter(r => r.type === 'normal').length.toString() },
                  { label: 'Power cycles',      value: cycleCount.toString() },
                  { label: 'Chain tick',         value: tick.toString() },
                  { label: 'Cells tracked',      value: '32' },
                  { label: 'Restore success',    value: cycleCount > 0 ? '100%' : '—' },
                  { label: 'Data loss events',   value: '0' },
                ].map(m => (
                  <div key={m.label} className="border border-border/50 p-2">
                    <p className="font-mono text-[8px] uppercase tracking-widest text-muted-foreground">{m.label}</p>
                    <p className="font-mono text-sm text-lime-400 mt-0.5">{m.value}</p>
                  </div>
                ))}
              </div>
              <p className="text-[9px] font-mono text-muted-foreground/50">
                "Data loss events: 0" — cognitive state is byte-identically recovered on every simulated power cycle. All figures synthetic.
              </p>
            </motion.div>
          </div>

          {/* Right — receipt log */}
          <div>
            <motion.div initial="hidden" animate="show" variants={fade} transition={{ delay: 0.2 }} className="border border-border bg-card/20 p-4 h-full">
              <div className="flex items-center justify-between mb-3">
                <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Receipt stream</p>
                <span className="font-mono text-[9px] text-muted-foreground">{receipts.length} events</span>
              </div>
              <div className="space-y-1.5 max-h-[520px] overflow-y-auto">
                <AnimatePresence initial={false}>
                  {receipts.map(r => {
                    const color = {
                      normal:  'text-emerald-400/80',
                      warning: 'text-amber-400',
                      power:   'text-red-400',
                      restore: 'text-lime-400',
                    }[r.type];
                    const bg = {
                      normal:  '',
                      warning: 'bg-amber-500/5',
                      power:   'bg-red-500/8',
                      restore: 'bg-lime-400/5',
                    }[r.type];
                    return (
                      <motion.div
                        key={r.id}
                        initial={{ opacity: 0, x: 8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.2 }}
                        className={`px-2 py-1.5 rounded-sm ${bg}`}
                      >
                        <div className="flex items-start gap-2">
                          <span className="font-mono text-[8px] text-muted-foreground/50 shrink-0 mt-0.5">{r.ts}</span>
                          <span className={`font-mono text-[9px] leading-relaxed ${color}`}>{r.label}</span>
                        </div>
                        <p className="font-mono text-[8px] text-muted-foreground/30 pl-14 truncate">{r.tag}</p>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
                {receipts.length === 0 && (
                  <p className="font-mono text-[10px] text-muted-foreground/40 text-center py-8">
                    Receipts will appear here once the demo starts…
                  </p>
                )}
              </div>
            </motion.div>
          </div>
        </div>

        {/* Innovation reference */}
        <motion.div
          initial="hidden" whileInView="show" variants={fade}
          viewport={{ once: true }}
          className="mt-8 border border-border bg-card/20 p-5"
        >
          <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-3">Innovations running in this demo</p>
          <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3">
            {[
              { gp: 'GP-#162', code: 'PMR-CR', desc: 'Persistent Memory Receipt — seals cognitive state before shutdown' },
              { gp: 'GP-#077', code: 'WES',    desc: 'Wear-Leveled Entropy Source — resistance drift as physical clock' },
              { gp: 'GP-#099', code: 'CBC',    desc: 'Cold-Boot Continuity — byte-identical state restore on wakeup' },
              { gp: 'GP-#164', code: 'ETC-SR', desc: 'Embodied Task Continuity — task provenance across power cycles' },
              { gp: 'GP-#163', code: 'SFC-CR', desc: 'Sensor Fusion Continuity — multi-modal sensor state receipting' },
              { gp: 'GP-#165', code: 'WEL-SR', desc: 'Wear-Epoch Leveling — per-subsystem wear accounting' },
            ].map(inv => (
              <div key={inv.gp} className="border border-border/50 px-3 py-2.5">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="font-mono text-[10px] text-lime-400">{inv.gp}</span>
                  <span className="font-mono text-[9px] text-muted-foreground">{inv.code}</span>
                </div>
                <p className="text-[10px] text-muted-foreground leading-relaxed">{inv.desc}</p>
              </div>
            ))}
          </div>
        </motion.div>

        {/* Honest scope */}
        <div className="mt-5 border border-border/50 p-4">
          <p className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground mb-2">Honest scope</p>
          <p className="text-[10px] text-muted-foreground/70 leading-relaxed">
            All receipt tags, CRTA hashes, and wear metrics shown here are deterministic synthetic data generated in-browser. No real robot hardware, no real PCM cells, no real RTOS. The simulation demonstrates the <em className="not-italic text-foreground/80">logical flow</em> of cognitive persistence — not a measured performance claim. Figures labelled "Synthetic" throughout.
          </p>
        </div>

        {/* CTAs */}
        <div className="flex flex-wrap gap-4 mt-6">
          <Link href="/pcm-humanoid-spec">
            <span className="inline-flex items-center gap-2 bg-lime-400 text-black font-bold font-mono uppercase tracking-widest text-xs px-6 py-3 cursor-pointer hover:bg-lime-300 transition-colors">
              Read the Technical Spec →
            </span>
          </Link>
          <Link href="/pcm-humanoid-bridge">
            <span className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-muted-foreground border border-border px-5 py-3 hover:text-foreground transition-colors cursor-pointer">
              Capability Bridge →
            </span>
          </Link>
        </div>

        <p className="font-mono text-[10px] text-muted-foreground/40 mt-8 text-center">
          Guardian Posse, LLC · GP-DOC-HR-005 · Prototype · Synthetic Evidence · 2026
        </p>
      </div>
    </div>
  );
}
