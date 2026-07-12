// PowerGrid.tsx
// PCM^rtos × Bulk Electric Grid Synchrophasor Chain
// FAM-PG inventions GP-#162–#167 (preparing)

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Header } from '@/components/Header';
import {
  Activity, GitMerge, ShieldCheck, Zap, Eye,
  Radio, AlertTriangle, ArrowRight, Cpu, BarChart2,
} from 'lucide-react';

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function mockTag(d: string): string {
  const h = djb2(d), h2 = djb2(d + '|pg');
  return h.toString(16).padStart(8,'0') + djb2(d+'ch').toString(16).padStart(4,'0') + '…' + h2.toString(16).slice(-4);
}
function sf(min: number, max: number, seed: string): number {
  return min + (djb2(seed) % 10000) / 10000 * (max - min);
}

function PcmRtos() {
  return <span>PCM<sup className="font-mono text-yellow-400 text-[0.55em] tracking-wider align-super">rtos</sup></span>;
}

const fade = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };

// ── Hero — sinusoidal grid waveform ─────────────────────────────────────────

function HeroGridWave() {
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setPhase(p => (p + 1) % 360), 25);
    return () => clearInterval(id);
  }, []);
  const W = 400, H = 80;
  const buildPath = (phaseOffset: number, freq: number) => {
    const pts: string[] = [];
    for (let x = 0; x <= W; x += 2) {
      const t = (x / W) * Math.PI * 2 * freq + (phase + phaseOffset) * Math.PI / 180;
      const y = H / 2 - Math.sin(t) * (H / 2 - 8);
      pts.push(`${x},${y}`);
    }
    return 'M' + pts.join(' L');
  };
  return (
    <>
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-25 overflow-hidden">
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          <path d={buildPath(0, 3)} fill="none" stroke="rgb(234,179,8)" strokeWidth="1.5" />
          <path d={buildPath(120, 3)} fill="none" stroke="rgb(239,68,68)" strokeWidth="1" opacity="0.6" />
          <path d={buildPath(240, 3)} fill="none" stroke="rgb(59,130,246)" strokeWidth="1" opacity="0.6" />
        </svg>
      </div>
      <div className="absolute inset-0 pointer-events-none">
        {[0,1,2,3].map(n => (
          <motion.div key={n} className="absolute rounded-full border border-yellow-500/12"
            style={{ top:'50%', left:'50%', transform:'translate(-50%,-50%)' }}
            animate={{ width:['30px','700px'], height:['30px','700px'], opacity:[0.5,0] }}
            transition={{ duration:5, repeat:Infinity, delay:n*1.25, ease:'linear' }} />
        ))}
      </div>
      <div className="absolute inset-0 pointer-events-none opacity-10">
        {Array.from({length:16},(_,i)=>(
          <div key={i} className="absolute border-l border-yellow-500/30"
            style={{ left:`${(i/15)*100}%`, top:0, bottom:0 }} />
        ))}
        {Array.from({length:8},(_,i)=>(
          <div key={i} className="absolute border-t border-yellow-500/20"
            style={{ top:`${(i/7)*100}%`, left:0, right:0 }} />
        ))}
      </div>
    </>
  );
}

// ── FAM-PG innovations ───────────────────────────────────────────────────────

const PG_INNOVATIONS = [
  {
    id:'GP-#162', code:'PMU-CR', family:'FAM-PG',
    title:'Phasor Measurement Unit CRTA Receipt',
    standard:'IEEE C37.118.2 · NERC CIP-014 R1',
    desc:'Per-sample voltage angle and frequency measurement from each PMU sealed as a wear-epoch-rooted CRTA receipt. Spoofed synchrophasor data that nudges a relay into an unnecessary trip leaves a chain divergence before the cascade — not in the NERC post-event report weeks later. The 2003 Northeast blackout began with stale and incorrect state data propagating through EMS.',
    ext:'Extends rtosPCM FAM-T STC chain (GP-#93)',
    color:'text-yellow-400', border:'border-yellow-500/30', bg:'bg-yellow-500/6',
    icon:<Radio className="w-5 h-5" />,
  },
  {
    id:'GP-#163', code:'BRK-SR', family:'FAM-PG',
    title:'Breaker State Sync Receipt',
    standard:'IEEE C37.90 · IEC 61850 §7',
    desc:'All breaker states (open/close/fault/lockout) across a substation bay co-bound in a sync receipt per scan cycle. No breaker can silently change state — a covert trip or close that bypasses the energy management system changes the BRK root, making the event detectable at the next historian sync rather than the next scheduled audit.',
    ext:'Extends FAM-SC HSB-BR sync pattern (GP-#148)',
    color:'text-orange-400', border:'border-orange-500/30', bg:'bg-orange-500/6',
    icon:<Zap className="w-5 h-5" />,
  },
  {
    id:'GP-#164', code:'RLY-CR', family:'FAM-PG',
    title:'Protective Relay Trip CRTA Receipt',
    standard:'IEEE C37.90 · NERC PRC-002',
    desc:'Relay trip command state (pickup/trip/reset/lockout) sealed as a CRTA receipt before the command is executed. A relay that trips from a spoofed PMU input leaves a chain divergence at the moment of pickup — provable without depending on the relay\'s own event log, which the attacker can access through the same SCADA path.',
    ext:'Extends ZeroClaw C2P-CR command authorization pattern (GP-#138)',
    color:'text-amber-400', border:'border-amber-500/30', bg:'bg-amber-500/6',
    icon:<AlertTriangle className="w-5 h-5" />,
  },
  {
    id:'GP-#165', code:'EMS-AR', family:'FAM-PG',
    title:'Energy Management System Attestation Receipt',
    standard:'NERC FAC-001 · IEC 60870-5',
    desc:'EMS state estimate (topology, load flow result, contingency analysis output) sealed per optimization cycle as a PCM wear-epoch-rooted attestation receipt. Stale or spoofed state estimates that distort economic dispatch diverge the chain — the grid operator\'s situational picture is receipted, not just the raw telemetry underneath it.',
    ext:'Extends rtosPCM FAM-V HAR firmware attestation pattern (GP-#101)',
    color:'text-lime-400', border:'border-lime-500/30', bg:'bg-lime-500/6',
    icon:<BarChart2 className="w-5 h-5" />,
  },
  {
    id:'GP-#166', code:'GSB-BR', family:'FAM-PG',
    title:'Grid Stability Bridge Receipt',
    standard:'NERC TPL-001 · FERC Order 693',
    desc:'Bridges PMU + BRK + RLY receipts into a unified grid stability bridge receipt per epoch. bridgeHash = sha256(pmuRoot ∥ brkRoot ∥ rlyRoot ∥ wearEpoch). One receipt — complete transmission system observability posture for NERC compliance review or FERC audit.',
    ext:'Bridges FAM-PG PMU + BRK + RLY into unified stability root',
    color:'text-teal-400', border:'border-teal-500/30', bg:'bg-teal-500/6',
    icon:<GitMerge className="w-5 h-5" />,
  },
  {
    id:'GP-#167', code:'CIP-PR', family:'FAM-PG',
    title:'NERC CIP-014 Compliance CRTA Receipt',
    standard:'NERC CIP-014 R1/R2 · FERC Order 822',
    desc:'Cross-maps grid chain receipts to NERC CIP-014 R1 (transmission station identification) and R2 (risk assessment) controls. Turns recurring NERC compliance filing into a hardware-rooted receipt chain — each assessment cycle is an auditable chain epoch, not a self-reported spreadsheet.',
    ext:'Bridges FAM-PG into GPC-CR cross-domain root (GP-#143)',
    color:'text-sky-400', border:'border-sky-500/30', bg:'bg-sky-500/6',
    icon:<ShieldCheck className="w-5 h-5" />,
  },
];

// ── PMU demo ─────────────────────────────────────────────────────────────────

const PMU_IDS = ['PMU-BUS-A','PMU-BUS-B','PMU-BUS-C','PMU-BUS-D','PMU-BUS-E','PMU-SUB-1'];
type BrkState = 'CLOSED' | 'OPEN' | 'FAULT' | 'LOCKOUT';
type RlyState = 'NORMAL' | 'PICKUP' | 'TRIP' | 'RESET';

interface PmuReading {
  id: string;
  voltAngle: number;
  voltMag: number;
  freqHz: number;
  rateOfChange: number;
  brkState: BrkState;
  rlyState: RlyState;
  alarm: boolean;
}

interface GridTick {
  tick: number;
  readings: PmuReading[];
  systemFreq: number;
  pmuTag: string;
  gsbTag: string;
  verdict: 'VERIFIED' | 'REJECTED';
}

const BRK_CLS: Record<BrkState,string> = {
  CLOSED: 'text-emerald-400', OPEN: 'text-amber-400', FAULT: 'text-red-400', LOCKOUT: 'text-red-500'
};
const RLY_CLS: Record<RlyState,string> = {
  NORMAL: 'text-emerald-400', PICKUP: 'text-amber-400', TRIP: 'text-red-400', RESET: 'text-sky-400'
};

function buildGridTick(tick: number): GridTick {
  const readings: PmuReading[] = PMU_IDS.map(id => {
    const voltAngle = sf(-180, 180, `va-${id}-${tick}`);
    const voltMag = sf(0.94, 1.06, `vm-${id}-${tick}`);
    const freqHz = sf(59.90, 60.10, `fq-${id}-${tick}`);
    const rateOfChange = sf(-0.5, 0.5, `rc-${id}-${tick}`);
    const alarm = Math.abs(freqHz - 60) > 0.08 || Math.abs(voltMag - 1.0) > 0.04;
    const brkState: BrkState =
      djb2(`brk-${id}-${tick}`) % 25 === 0 ? 'FAULT' :
      djb2(`brk-${id}-${tick}`) % 12 === 0 ? 'OPEN' :
      djb2(`brk-${id}-${tick}`) % 40 === 0 ? 'LOCKOUT' : 'CLOSED';
    const rlyState: RlyState =
      alarm && djb2(`rly-${id}-${tick}`) % 4 === 0 ? 'TRIP' :
      alarm && djb2(`rly-${id}-${tick}`) % 3 === 0 ? 'PICKUP' :
      djb2(`rly-${id}-${tick}`) % 20 === 0 ? 'RESET' : 'NORMAL';
    return { id, voltAngle, voltMag, freqHz, rateOfChange, brkState, rlyState, alarm };
  });
  const systemFreq = readings.reduce((s,r)=>s+r.freqHz,0)/readings.length;
  const sig = readings.map(r=>`${r.id}:${r.freqHz.toFixed(3)}:${r.voltAngle.toFixed(1)}`).join('|');
  const pmuTag = mockTag(`PMU-${tick}-${sig}`);
  const gsbTag = mockTag(`GSB-${tick}-${pmuTag}`);
  const verdict: GridTick['verdict'] =
    readings.some(r=>r.rlyState==='TRIP') && djb2(`vt-${tick}`) % 3 === 0 ? 'REJECTED' : 'VERIFIED';
  return { tick, readings, systemFreq, pmuTag, gsbTag, verdict };
}

function GridDemo() {
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  const [history, setHistory] = useState<GridTick[]>([]);
  const tickRef = useRef(0);

  const runTick = useCallback(() => {
    const t = ++tickRef.current;
    setTick(t);
    setHistory(prev => [buildGridTick(t), ...prev].slice(0, 16));
  }, []);

  useEffect(() => { runTick(); if (!running) return; const id = setInterval(runTick, 1400); return () => clearInterval(id); }, [running, runTick]);

  const latest = history[0];
  const freqDev = latest ? Math.abs(latest.systemFreq - 60).toFixed(4) : '–';
  const trippedCount = latest?.readings.filter(r=>r.rlyState==='TRIP').length ?? 0;

  return (
    <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-yellow-500/30 bg-yellow-500/8 px-3 py-1 text-xs font-mono text-yellow-400 mb-2">
            <Activity className="w-3 h-3 animate-pulse" />PMU-CR · BRK-SR · RLY-CR · GSB-BR · browser-simulated
          </div>
          <h2 className="text-xl font-bold">Grid Stability Gate — Synchrophasor Chain Demo</h2>
          <p className="text-xs text-muted-foreground mt-1">6 PMUs · voltage angle · breaker state · relay trip · PMU-CR receipt per sample</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground/50">tick #{tick}</span>
          <button onClick={() => setRunning(v=>!v)} className={`text-xs font-mono border rounded px-3 py-1.5 transition-colors ${running?'border-yellow-500/40 text-yellow-400 hover:bg-yellow-500/10':'border-border text-muted-foreground'}`}>
            {running ? '⏸ PAUSE' : '▶ RUN'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 mb-5">
        {(latest?.readings ?? []).map(r => {
          const freqOk = Math.abs(r.freqHz - 60) < 0.08;
          const voltOk = Math.abs(r.voltMag - 1.0) < 0.04;
          const ok = freqOk && voltOk && r.rlyState === 'NORMAL';
          const cls = !ok ? 'text-red-400 border-red-500/40 bg-red-500/6' : 'text-emerald-400 border-emerald-500/40 bg-emerald-500/6';
          return (
            <div key={r.id} className={`rounded-xl border p-2.5 space-y-1.5 ${cls}`}>
              <p className="font-mono text-[9px] font-bold truncate">{r.id.replace('PMU-','')}</p>
              <div className="text-[10px] font-mono space-y-0.5">
                <div className="flex justify-between"><span className="opacity-50">Hz</span><span className={freqOk?'':'text-red-400 font-bold'}>{r.freqHz.toFixed(3)}</span></div>
                <div className="flex justify-between"><span className="opacity-50">Vm</span><span className={voltOk?'':'text-amber-400 font-bold'}>{r.voltMag.toFixed(3)}</span></div>
                <div className="flex justify-between"><span className="opacity-50">BRK</span><span className={BRK_CLS[r.brkState]}>{r.brkState}</span></div>
                <div className="flex justify-between"><span className="opacity-50">RLY</span><span className={RLY_CLS[r.rlyState]}>{r.rlyState}</span></div>
              </div>
            </div>
          );
        })}
      </div>

      {latest && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
          <div className="rounded-xl border border-border/40 bg-muted/5 p-5">
            <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest mb-3">System Posture</p>
            <div className="space-y-2 text-[11px] font-mono">
              {[
                { k:'System Hz', v:`${latest.systemFreq.toFixed(4)} Hz`, cls: Math.abs(latest.systemFreq-60)>0.08?'text-red-400':'text-emerald-400' },
                { k:'Freq dev', v:`± ${freqDev} Hz`, cls:'' },
                { k:'Relay trips', v:`${trippedCount}`, cls:trippedCount>0?'text-red-400':'' },
                { k:'BRK faults', v:`${latest.readings.filter(r=>r.brkState==='FAULT'||r.brkState==='LOCKOUT').length}`, cls:'' },
              ].map(({k,v,cls})=>(
                <div key={k} className="flex justify-between"><span className="text-muted-foreground/50">{k}</span><span className={cls}>{v}</span></div>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-yellow-500/20 bg-yellow-500/4 p-5">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest">GSB-BR Receipt</p>
              <span className={`text-[10px] font-mono border rounded px-2 py-0.5 ${latest.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/30':'text-red-400 border-red-500/30'}`}>{latest.verdict}</span>
            </div>
            <div className="space-y-1.5 text-[11px] font-mono">
              {[
                { k:'pmuTag', v:latest.pmuTag, cls:'text-yellow-400' },
                { k:'gsbTag', v:latest.gsbTag, cls:'text-teal-400' },
                { k:'receipt', v:'GSB-BR · FAM-PG · GP-#166', cls:'text-sky-400' },
                { k:'standard', v:'IEEE C37.118.2 · NERC CIP-014', cls:'' },
              ].map(({k,v,cls})=>(
                <div key={k} className="flex justify-between gap-4"><span className="text-muted-foreground/50 shrink-0">{k}</span><span className={`truncate ${cls}`}>{v}</span></div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border/40 bg-background/50 overflow-hidden">
        <div className="px-4 py-2 border-b border-border/40 flex items-center justify-between">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/60">GSB-BR chain log</span>
          <span className="text-[10px] font-mono text-muted-foreground/40">6 PMUs · 3Φ synchrophasor · CRTA per sample</span>
        </div>
        <div className="max-h-48 overflow-y-auto">
          <AnimatePresence initial={false}>
            {history.map((m,i) => (
              <motion.div key={m.tick} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}} transition={{duration:0.25}}
                className={`flex items-center gap-3 px-4 py-2 text-[11px] font-mono border-b border-border/20 last:border-0 ${i===0?'bg-yellow-500/4':''}`}>
                <span className="text-muted-foreground/40 shrink-0">#{m.tick.toString().padStart(4,'0')}</span>
                <span className={`shrink-0 px-1.5 py-px rounded border text-[10px] ${m.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/30':'text-red-400 border-red-500/30'}`}>{m.verdict}</span>
                <span className={`shrink-0 font-mono text-[10px] ${Math.abs(m.systemFreq-60)>0.08?'text-red-400':'text-emerald-400'}`}>{m.systemFreq.toFixed(4)}Hz</span>
                <span className="text-yellow-400/80 truncate">{m.gsbTag}</span>
                <span className="text-muted-foreground/40 shrink-0 ml-auto">{m.readings.filter(r=>r.rlyState==='TRIP').length}T</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

const COMPLIANCE_ROWS = [
  { std:'IEEE C37.118.2',     clause:'Synchrophasor data integrity',    pcm:'PMU-CR', id:'GP-#162', color:'text-yellow-400' },
  { std:'NERC CIP-014 R1',    clause:'Transmission station ID',         pcm:'PMU-CR', id:'GP-#162', color:'text-yellow-400' },
  { std:'IEC 61850 §7',       clause:'Substation automation integrity', pcm:'BRK-SR', id:'GP-#163', color:'text-orange-400' },
  { std:'IEEE C37.90',        clause:'Relay data & event logging',      pcm:'RLY-CR', id:'GP-#164', color:'text-amber-400' },
  { std:'NERC PRC-002',       clause:'Disturbance monitoring',          pcm:'RLY-CR', id:'GP-#164', color:'text-amber-400' },
  { std:'NERC FAC-001',       clause:'Facility connection requirements',pcm:'EMS-AR', id:'GP-#165', color:'text-lime-400' },
  { std:'NERC TPL-001',       clause:'Transmission planning standard',  pcm:'GSB-BR', id:'GP-#166', color:'text-teal-400' },
  { std:'NERC CIP-014 R1/R2', clause:'Physical security risk assess.',  pcm:'CIP-PR', id:'GP-#167', color:'text-sky-400' },
  { std:'FERC Order 822',     clause:'CIP standards enforcement',       pcm:'CIP-PR', id:'GP-#167', color:'text-sky-400' },
];

const CHAIN_BRIDGES = [
  { from:'FAM-PG PMU + BRK + RLY', to:'GSB-BR · GP-#166', desc:'Three grid receipt families fused into a unified Grid Stability Bridge Receipt. bridgeHash = sha256(pmuRoot ∥ brkRoot ∥ rlyRoot ∥ wearEpoch). One receipt — complete transmission observability posture for NERC compliance review or FERC audit.', color:'border-teal-500/30 text-teal-400' },
  { from:'FAM-PG RLY-CR + ZeroClaw C2P-CR', to:'Relay Authorization Chain', desc:'Protective relay trip commands receipted using the same ZeroClaw command authorization pattern — the relay that trips from a spoofed PMU input leaves a chain divergence at pickup, provable without relying on the relay\'s own event log.', color:'border-amber-500/30 text-amber-400' },
  { from:'FAM-PG CIP-PR #167 + FAM-SC #149 + FAM-ZC #143', to:'GPC-CR Cross-Domain', desc:'Guardian Posse Cross-Domain root now spans bulk electric grid + nuclear plant SCADA + ZeroClaw cyber chain. Power generation and transmission — two distinct regulatory regimes (NERC + NRC) — under one GPC receipt per epoch.', color:'border-sky-500/30 text-sky-400' },
];

function ComplianceTicker() {
  const items = [
    { std:'IEEE C37.118.2 Synchrophasor', receipt:'PMU-CR', color:'text-yellow-400' },
    { std:'NERC CIP-014 R1/R2',          receipt:'CIP-PR', color:'text-sky-400' },
    { std:'IEC 61850 Substation',        receipt:'BRK-SR', color:'text-orange-400' },
    { std:'IEEE C37.90 Relay',           receipt:'RLY-CR', color:'text-amber-400' },
    { std:'NERC FAC-001 Facility',       receipt:'EMS-AR', color:'text-lime-400' },
    { std:'NERC TPL-001 Planning',       receipt:'GSB-BR', color:'text-teal-400' },
    { std:'FERC Order 822',              receipt:'CIP-PR', color:'text-sky-400' },
    { std:'NERC PRC-002 Disturbance',    receipt:'RLY-CR', color:'text-amber-400' },
  ];
  const all = [...items,...items];
  return (
    <div className="overflow-hidden border-t border-b border-border/30 bg-muted/4 py-3 my-6 relative">
      <div className="absolute left-0 top-0 bottom-0 w-12 bg-gradient-to-r from-background to-transparent z-10 pointer-events-none" />
      <div className="absolute right-0 top-0 bottom-0 w-12 bg-gradient-to-l from-background to-transparent z-10 pointer-events-none" />
      <motion.div className="flex gap-6 w-max" animate={{x:['0%','-50%']}} transition={{duration:30,repeat:Infinity,ease:'linear'}}>
        {all.map((item,i) => (
          <div key={i} className="flex items-center gap-2 shrink-0">
            <span className={`font-mono text-[10px] uppercase tracking-widest ${item.color}`}>{item.std}</span>
            <span className="text-muted-foreground/30">·</span>
            <span className="font-mono text-[10px] text-foreground/60">{item.receipt}</span>
          </div>
        ))}
      </motion.div>
    </div>
  );
}

export default function PowerGrid() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <section className="relative pt-32 pb-20 overflow-hidden">
        <HeroGridWave />
        <div className="relative z-10 text-center max-w-4xl mx-auto px-6">
          <motion.div variants={fade} initial="hidden" animate="show"
            className="inline-flex items-center gap-2 rounded-full border border-yellow-500/30 bg-yellow-500/8 px-4 py-1.5 text-xs font-mono text-yellow-400 mb-6">
            <Zap className="w-3.5 h-3.5 animate-pulse" />FAM-PG · GP-#162–#167 · preparing
          </motion.div>
          <motion.h1 variants={fade} initial="hidden" animate="show" transition={{delay:0.08}}
            className="text-4xl sm:text-6xl font-bold tracking-tight mb-4">
            Bulk Electric <span className="text-yellow-400">Grid</span> Synchrophasor Chain
          </motion.h1>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{delay:0.14}}
            className="text-base sm:text-lg font-semibold text-foreground/70 tracking-wide mb-2">
            <PcmRtos />-Sealed PMU Samples · Relay Trip Integrity · NERC CIP-014 Receipts
          </motion.p>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{delay:0.22}}
            className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed">
            Every PMU sample sealed as a wear-epoch-rooted CRTA receipt — spoofed synchrophasor data
            that triggers a cascade leaves a chain divergence before the first relay trips.
            The 2003 Northeast blackout touched 55 million people; detection was after the fact.
            This chain makes it before.
          </motion.p>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{delay:0.28}}
            className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {['6 FAM-PG Inventions','IEEE C37.118.2','NERC CIP-014','FERC Order 822','Nuclear Plant Bridge'].map(label=>(
              <span key={label} className="inline-flex items-center gap-1.5 border border-yellow-500/40 rounded-full px-3 py-1 text-xs font-mono text-yellow-400 bg-yellow-500/6">
                <ShieldCheck className="w-3 h-3" />{label}
              </span>
            ))}
          </motion.div>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{delay:0.34}}
            className="mt-8 max-w-2xl mx-auto rounded-xl border border-amber-500/25 bg-amber-500/5 p-5 text-left">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-amber-400 mb-1">2003 Northeast blackout — 55 million people, stale state data</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  The cascade began with incorrect state data propagating through EMS — relays tripped on stale or spoofed inputs.
                  The FAM-PG chain makes every PMU input adversarially verifiable before the relay acts, not in the NERC post-event report.
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <ComplianceTicker />
      <GridDemo />

      <section className="max-w-5xl mx-auto px-6 py-12 border-t border-border/30">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-yellow-500/30 bg-yellow-500/8 px-4 py-1.5 text-xs font-mono text-yellow-400 mb-4">
            <Zap className="w-3.5 h-3.5" />FAM-PG — 6 grid chain innovations
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold"><PcmRtos /> Power Grid Innovations</h2>
        </div>
        <motion.div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
          variants={{show:{transition:{staggerChildren:0.07}}}} initial="hidden" whileInView="show" viewport={{once:true,margin:'-60px'}}>
          {PG_INNOVATIONS.map(inv => (
            <motion.div key={inv.id} variants={fade} className={`rounded-2xl border p-5 space-y-3 hover:bg-muted/8 transition-colors ${inv.border} ${inv.bg}`}>
              <div className="flex items-start justify-between gap-2">
                <div className={`inline-flex items-center justify-center w-9 h-9 rounded-lg bg-background/50 ${inv.color}`}>{inv.icon}</div>
                <div className="flex flex-col items-end gap-1">
                  <span className={`text-[10px] font-mono border rounded px-1.5 py-px ${inv.color} ${inv.border}`}>{inv.id}</span>
                  <span className="text-[9px] font-mono text-muted-foreground/50">{inv.family}</span>
                </div>
              </div>
              <div>
                <span className={`text-[11px] font-bold font-mono ${inv.color}`}>{inv.code}</span>
                <h3 className="text-sm font-semibold text-foreground mt-0.5 leading-snug">{inv.title}</h3>
                <p className="text-[10px] font-mono text-muted-foreground/60 mt-1">{inv.standard}</p>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">{inv.desc}</p>
              <p className={`text-[10px] font-mono ${inv.color} opacity-70`}>{inv.ext}</p>
            </motion.div>
          ))}
        </motion.div>
      </section>

      <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
        <h2 className="text-xl font-bold text-center mb-6">Cross-Domain Chain Bridges</h2>
        <div className="space-y-4">
          {CHAIN_BRIDGES.map(b => (
            <div key={b.to} className={`rounded-xl border p-5 ${b.color}`}>
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                <span className="text-xs font-mono text-muted-foreground/60">{b.from}</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                <span className="text-xs font-mono font-bold">{b.to}</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">{b.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
        <h2 className="text-xl font-bold text-center mb-6">Compliance Mapping</h2>
        <div className="rounded-xl border border-border/40 overflow-hidden">
          <div className="grid grid-cols-12 px-4 py-2 border-b border-border/40 bg-muted/10 text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60">
            <span className="col-span-4">Standard</span><span className="col-span-4">Clause</span><span className="col-span-2">Receipt</span><span className="col-span-2 text-right">Patent</span>
          </div>
          {COMPLIANCE_ROWS.map((r,i) => (
            <div key={i} className={`grid grid-cols-12 px-4 py-2.5 text-[11px] border-b border-border/20 last:border-0 ${i%2===0?'bg-muted/3':''}`}>
              <span className="col-span-4 font-mono text-foreground/70">{r.std}</span>
              <span className="col-span-4 text-muted-foreground">{r.clause}</span>
              <span className={`col-span-2 font-mono font-bold ${r.color}`}>{r.pcm}</span>
              <span className={`col-span-2 text-right font-mono ${r.color}`}>{r.id}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="max-w-5xl mx-auto px-6 py-8 border-t border-border/30">
        <div className="flex items-start gap-3 rounded-xl border border-border/30 bg-muted/5 p-5">
          <Eye className="w-4 h-4 text-muted-foreground/50 shrink-0 mt-0.5" />
          <p className="text-xs text-muted-foreground leading-relaxed">
            <span className="font-semibold text-foreground/70">Honesty tier. </span>
            Demo is browser-simulated — no live PMU, substation historian, or EMS connection.
            FAM-PG inventions GP-#162–#167 are in <span className="font-mono text-yellow-400">preparing</span> stage.
            Production deployment requires server-side rtosPCM integration with the substation's
            IEC 61850 GOOSE/MMS data pipeline or synchrophasor PDC stream (IEEE C37.118.2).
          </p>
        </div>
      </section>

      <footer className="border-t border-border/30 mt-8 py-8 text-center text-xs text-muted-foreground/40 font-mono">
        Guardian Posse™ Grid Chain · FAM-PG · GP-#162–#167 · NERC CIP-014 · IEEE C37.118.2
      </footer>
    </div>
  );
}
