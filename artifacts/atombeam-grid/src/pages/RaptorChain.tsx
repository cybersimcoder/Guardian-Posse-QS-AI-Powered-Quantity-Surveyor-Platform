// RaptorChain.tsx
// PCM^rtos × Raptor Engine Combustion Cycle Chain
// FAM-RE inventions GP-#180–#185 (preparing)

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Header } from '@/components/Header';
import {
  Activity, GitMerge, ShieldCheck, Zap, Eye,
  Flame, Gauge, ArrowRight, AlertTriangle, Crosshair, BarChart2,
} from 'lucide-react';

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function mockTag(d: string): string {
  const h = djb2(d), h2 = djb2(d + '|re');
  return h.toString(16).padStart(8,'0') + djb2(d+'ch').toString(16).padStart(4,'0') + '…' + h2.toString(16).slice(-4);
}
function sf(min: number, max: number, seed: string): number {
  return min + (djb2(seed) % 10000) / 10000 * (max - min);
}

function PcmRtos() {
  return <span>PCM<sup className="font-mono text-orange-400 text-[0.55em] tracking-wider align-super">rtos</sup></span>;
}

const fade = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };

// ── Hero — combustion pressure wave ──────────────────────────────────────────

function HeroFlame() {
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setPhase(p => (p + 3) % 360), 20);
    return () => clearInterval(id);
  }, []);
  const W = 500, H = 120;
  const buildPath = (amp: number, freq: number, phOff: number) => {
    const pts: string[] = [];
    for (let x = 0; x <= W; x += 2) {
      const t = (x / W) * Math.PI * 2 * freq + (phase + phOff) * Math.PI / 180;
      const noise = Math.sin(t * 3.7 + phase * 0.05) * amp * 0.18;
      const y = H / 2 - (Math.sin(t) * amp + noise);
      pts.push(`${x},${y}`);
    }
    return 'M' + pts.join(' L');
  };
  return (
    <>
      <div className="absolute inset-0 pointer-events-none opacity-25 overflow-hidden flex items-center justify-center">
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          <path d={buildPath(45, 4, 0)}   fill="none" stroke="rgb(251,146,60)"  strokeWidth="2"/>
          <path d={buildPath(28, 7, 60)}  fill="none" stroke="rgb(239,68,68)"   strokeWidth="1.2" opacity="0.7"/>
          <path d={buildPath(18, 11, 120)} fill="none" stroke="rgb(253,224,71)" strokeWidth="0.8" opacity="0.5"/>
        </svg>
      </div>
      <div className="absolute inset-0 pointer-events-none">
        {[0,1,2,3].map(n => (
          <motion.div key={n} className="absolute rounded-full border border-orange-500/15"
            style={{ top:'50%', left:'50%', transform:'translate(-50%,-50%)' }}
            animate={{ width:['30px','800px'], height:['30px','800px'], opacity:[0.5,0] }}
            transition={{ duration:4.5, repeat:Infinity, delay:n*1.1, ease:'linear' }} />
        ))}
      </div>
    </>
  );
}

// ── FAM-RE innovations ────────────────────────────────────────────────────────

const RE_INNOVATIONS = [
  {
    id:'GP-#180', code:'CCR-CR', family:'FAM-RE',
    title:'Combustion Chamber CRTA Receipt',
    standard:'FAA AST 14 CFR Part 460 · NASA-STD-8739.8',
    desc:'Per-cycle combustion chamber pressure and temperature sealed as a wear-epoch-rooted CRTA receipt. At 3,600 psi the Raptor operates at the highest chamber pressure of any production engine ever built. When an engine fails, SpaceX telemetry is lossy — compressed over a narrow downlink budget. The CCR-CR tag is formed before the telemetry packet, making the receipt the adversarially verifiable combustion record that survives packet loss.',
    ext:'Extends rtosPCM FAM-T STC scan-cycle chain (GP-#93)',
    color:'text-orange-400', border:'border-orange-500/30', bg:'bg-orange-500/6',
    icon:<Flame className="w-5 h-5"/>,
  },
  {
    id:'GP-#181', code:'TPR-SR', family:'FAM-RE',
    title:'Turbopump State Sync Receipt',
    standard:'NASA-STD-5005D · ECSS-E-ST-10-04',
    desc:'Fuel and oxidizer turbopump RPM, inlet/outlet pressures, and bearing temperature co-bound in a sync receipt per combustion cycle. FFSC (full-flow staged combustion) means both preburners and both main turbopumps must reach operating point simultaneously — a turbopump that cavitates or overspeeds leaves a TPR-SR chain divergence at the exact cycle it happened, independent of the telemetry downlink.',
    ext:'Extends FAM-SC multi-channel sync pattern (GP-#145)',
    color:'text-red-400', border:'border-red-500/30', bg:'bg-red-500/6',
    icon:<Gauge className="w-5 h-5"/>,
  },
  {
    id:'GP-#182', code:'GMB-CR', family:'FAM-RE',
    title:'Gimbal Actuator CRTA Receipt',
    standard:'FAA 14 CFR §417 · NASA-STD-8739.8',
    desc:'Gimbal angle (pitch/yaw), hydraulic actuator force, and TVC (thrust vector control) command sealed per cycle before actuation. A TVC command injection that steers an engine off-nominal diverges the GMB-CR tag before the vehicle responds — the receipt proves what the flight computer commanded versus what the actuator executed, without relying on the flight computer\'s own event log.',
    ext:'Extends ZeroClaw C2P-CR command authorization (GP-#138)',
    color:'text-amber-400', border:'border-amber-500/30', bg:'bg-amber-500/6',
    icon:<Crosshair className="w-5 h-5"/>,
  },
  {
    id:'GP-#183', code:'MIX-AR', family:'FAM-RE',
    title:'Mixture Ratio Attestation Receipt',
    standard:'ECSS-E-ST-35C Propulsion · NASA-STD-5005D',
    desc:'Fuel and oxidizer mass flow rates, computed mixture ratio (O/F), and specific impulse estimate sealed per cycle as a PCM wear-epoch-rooted attestation receipt. A wrong O/F — from sensor drift, valve leakage, or propellant contamination — causes combustion instability or a hard start. The MIX-AR receipt proves the mixture ratio the engine actually saw at each cycle, not what the nominal loading assumed.',
    ext:'Extends rtosPCM FAM-V HAR firmware attestation (GP-#101)',
    color:'text-yellow-400', border:'border-yellow-500/30', bg:'bg-yellow-500/6',
    icon:<BarChart2 className="w-5 h-5"/>,
  },
  {
    id:'GP-#184', code:'FLT-BR', family:'FAM-RE',
    title:'Flight Record Bridge Receipt',
    standard:'FAA AST 14 CFR Part 460 · NASA-STD-8739.8',
    desc:'Bridges CCR + TPR + GMB + MIX receipts into a unified flight record bridge receipt per wear epoch. bridgeHash = sha256(ccrRoot ∥ tprRoot ∥ gmbRoot ∥ mixRoot ∥ wearEpoch). One receipt per engine per epoch — complete combustion cycle provenance for FAA Part 460 mishap investigation or NASA safety review. 33 engines × one FLT-BR each = one booster flight record.',
    ext:'Bridges FAM-RE CCR + TPR + GMB + MIX into unified flight root',
    color:'text-rose-400', border:'border-rose-500/30', bg:'bg-rose-500/6',
    icon:<GitMerge className="w-5 h-5"/>,
  },
  {
    id:'GP-#185', code:'FAA-PR', family:'FAM-RE',
    title:'FAA AST Compliance CRTA Receipt',
    standard:'14 CFR Part 460 · FAA AST Safety Approval',
    desc:'Cross-maps engine chain receipts to FAA AST 14 CFR Part 460 safety approval controls and mishap investigation evidence requirements. The FAA mishap investigation board depends on flight data — the FAA-PR makes that data adversarially verifiable, chain-rooted to hardware, before any post-mishap reconstruction. Bridges FAM-RE into the GPC-CR cross-domain root.',
    ext:'Bridges FAM-RE into GPC-CR cross-domain root (GP-#143)',
    color:'text-sky-400', border:'border-sky-500/30', bg:'bg-sky-500/6',
    icon:<ShieldCheck className="w-5 h-5"/>,
  },
];

// ── Engine demo ───────────────────────────────────────────────────────────────

const ENGINE_IDS = ['E01','E02','E03','E04','E05','E06','E07','E08','E09'];
type EngineState = 'NOMINAL' | 'STARTUP' | 'THROTTLING' | 'CAVITATE' | 'SHUTDOWN';
const ES_CLS: Record<EngineState,string> = {
  NOMINAL:'text-emerald-400', STARTUP:'text-amber-400', THROTTLING:'text-sky-400',
  CAVITATE:'text-red-400', SHUTDOWN:'text-muted-foreground',
};

interface EngineReading {
  id: string;
  chamberPsi: number;
  chamberTempK: number;
  fuelRpm: number;
  oxRpm: number;
  mixtureRatio: number;
  gimbalPitch: number;
  gimbalYaw: number;
  state: EngineState;
  alarm: boolean;
  ccrTag: string;
}
interface EngineTick {
  tick: number;
  engines: EngineReading[];
  avgChamberPsi: number;
  fltTag: string;
  verdict: 'VERIFIED' | 'REJECTED';
}

function buildEngineTick(tick: number): EngineTick {
  const STATES: EngineState[] = ['NOMINAL','NOMINAL','NOMINAL','STARTUP','THROTTLING','CAVITATE','SHUTDOWN'];
  const engines: EngineReading[] = ENGINE_IDS.map(id => {
    const chamberPsi   = Math.round(sf(3200, 3700, `cp-${id}-${tick}`));
    const chamberTempK = Math.round(sf(3400, 3700, `ct-${id}-${tick}`));
    const fuelRpm      = Math.round(sf(85000, 110000, `fr-${id}-${tick}`));
    const oxRpm        = Math.round(sf(78000, 105000, `or-${id}-${tick}`));
    const mixtureRatio = sf(3.4, 3.7, `mr-${id}-${tick}`);
    const gimbalPitch  = sf(-7, 7, `gp-${id}-${tick}`);
    const gimbalYaw    = sf(-7, 7, `gy-${id}-${tick}`);
    const state: EngineState = STATES[djb2(`st-${id}-${tick}`) % 7];
    const alarm = state === 'CAVITATE' || (chamberPsi < 3250 && state === 'NOMINAL');
    const ccrTag = mockTag(`CCR-${id}-${tick}-${chamberPsi}`);
    return { id, chamberPsi, chamberTempK, fuelRpm, oxRpm, mixtureRatio, gimbalPitch, gimbalYaw, state, alarm, ccrTag };
  });
  const avgChamberPsi = Math.round(engines.reduce((s,e)=>s+e.chamberPsi,0)/engines.length);
  const fltTag = mockTag(`FLT-${tick}-${avgChamberPsi}-${engines.map(e=>e.ccrTag).join('')}`);
  const verdict: EngineTick['verdict'] =
    engines.some(e=>e.state==='CAVITATE') && djb2(`vt-${tick}`) % 3 === 0 ? 'REJECTED' : 'VERIFIED';
  return { tick, engines, avgChamberPsi, fltTag, verdict };
}

function RaptorDemo() {
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  const [history, setHistory] = useState<EngineTick[]>([]);
  const tickRef = useRef(0);
  const runTick = useCallback(()=>{ const t=++tickRef.current; setTick(t); setHistory(prev=>[buildEngineTick(t),...prev].slice(0,16)); },[]);
  useEffect(()=>{ runTick(); if(!running)return; const id=setInterval(runTick,1400); return ()=>clearInterval(id); },[running,runTick]);
  const latest = history[0];
  const alarmCount = latest?.engines.filter(e=>e.alarm).length ?? 0;

  return (
    <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/8 px-3 py-1 text-xs font-mono text-orange-400 mb-2">
            <Activity className="w-3 h-3 animate-pulse"/>CCR-CR · TPR-SR · GMB-CR · MIX-AR · browser-simulated
          </div>
          <h2 className="text-xl font-bold">Raptor Engine Gate — 9-Engine Combustion Cycle Demo</h2>
          <p className="text-xs text-muted-foreground mt-1">Chamber pressure · turbopump RPM · gimbal · mixture ratio · CCR-CR receipt per cycle</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground/50">tick #{tick}</span>
          <button onClick={()=>setRunning(v=>!v)} className={`text-xs font-mono border rounded px-3 py-1.5 transition-colors ${running?'border-orange-500/40 text-orange-400 hover:bg-orange-500/10':'border-border text-muted-foreground'}`}>
            {running?'⏸ PAUSE':'▶ RUN'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-1.5 mb-5">
        {(latest?.engines ?? []).map(e => {
          const cls = e.alarm ? 'border-red-500/50 bg-red-500/8 text-red-400' :
            e.state==='THROTTLING' ? 'border-sky-500/40 bg-sky-500/6 text-sky-400' :
            e.state==='STARTUP'    ? 'border-amber-500/40 bg-amber-500/6 text-amber-400' :
            e.state==='SHUTDOWN'   ? 'border-border/40 bg-muted/4 text-muted-foreground' :
            'border-orange-500/40 bg-orange-500/6 text-orange-400';
          return (
            <div key={e.id} className={`rounded-lg border p-2 space-y-1 ${cls}`}>
              <p className="font-mono text-[9px] font-bold text-center">{e.id}</p>
              <div className="text-[9px] font-mono space-y-0.5">
                <div className="flex justify-between"><span className="opacity-50">psi</span><span>{(e.chamberPsi/1000).toFixed(2)}k</span></div>
                <div className="flex justify-between"><span className="opacity-50">O/F</span><span>{e.mixtureRatio.toFixed(2)}</span></div>
                <div className={`text-center text-[8px] font-bold rounded ${e.alarm?'text-red-400':'opacity-70'}`}>{e.state}</div>
              </div>
            </div>
          );
        })}
      </div>

      {latest && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
          <div className="rounded-xl border border-border/40 bg-muted/5 p-5">
            <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest mb-3">Stack Posture</p>
            <div className="space-y-2 text-[11px] font-mono">
              {[
                { k:'Avg chamber', v:`${(latest.avgChamberPsi/1000).toFixed(2)}k psi`, cls:latest.avgChamberPsi<3300?'text-amber-400':'text-orange-400' },
                { k:'Active alarms', v:`${alarmCount}`, cls:alarmCount>0?'text-red-400':'' },
                { k:'CAVITATE evt', v:`${latest.engines.filter(e=>e.state==='CAVITATE').length}`, cls:latest.engines.some(e=>e.state==='CAVITATE')?'text-red-400':'' },
                { k:'SHUTDOWN', v:`${latest.engines.filter(e=>e.state==='SHUTDOWN').length}`, cls:'' },
              ].map(({k,v,cls})=>(
                <div key={k} className="flex justify-between"><span className="opacity-50">{k}</span><span className={cls}>{v}</span></div>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-orange-500/20 bg-orange-500/4 p-5">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest">FLT-BR Receipt</p>
              <span className={`text-[10px] font-mono border rounded px-2 py-0.5 ${latest.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/30':'text-red-400 border-red-500/30'}`}>{latest.verdict}</span>
            </div>
            <div className="space-y-1.5 text-[11px] font-mono">
              {[
                { k:'fltTag', v:latest.fltTag, cls:'text-orange-400' },
                { k:'receipt', v:'FLT-BR · FAM-RE · GP-#184', cls:'text-rose-400' },
                { k:'standard', v:'FAA 14 CFR Part 460 · NASA-STD-8739', cls:'' },
                { k:'covers', v:`${latest.engines.length} engines × CCR+TPR+GMB+MIX`, cls:'text-amber-400' },
              ].map(({k,v,cls})=>(
                <div key={k} className="flex justify-between gap-4"><span className="opacity-50 shrink-0">{k}</span><span className={`truncate ${cls}`}>{v}</span></div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border/40 bg-background/50 overflow-hidden">
        <div className="px-4 py-2 border-b border-border/40 flex items-center justify-between">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/60">FLT-BR chain log</span>
          <span className="text-[10px] font-mono text-muted-foreground/40">9 Raptors · CCR+TPR+GMB+MIX · CRTA per cycle</span>
        </div>
        <div className="max-h-48 overflow-y-auto">
          <AnimatePresence initial={false}>
            {history.map((m,i)=>(
              <motion.div key={m.tick} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}} transition={{duration:0.25}}
                className={`flex items-center gap-3 px-4 py-2 text-[11px] font-mono border-b border-border/20 last:border-0 ${i===0?'bg-orange-500/4':''}`}>
                <span className="text-muted-foreground/40 shrink-0">#{m.tick.toString().padStart(4,'0')}</span>
                <span className={`shrink-0 px-1.5 py-px rounded border text-[10px] ${m.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/30':'text-red-400 border-red-500/30'}`}>{m.verdict}</span>
                <span className={`shrink-0 ${m.engines.some(e=>e.alarm)?'text-red-400':'text-orange-400'}`}>{(m.avgChamberPsi/1000).toFixed(2)}k psi</span>
                <span className="text-orange-400/80 truncate">{m.fltTag}</span>
                <span className="text-muted-foreground/40 shrink-0 ml-auto">{m.engines.filter(e=>e.alarm).length}A</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

const COMPLIANCE_ROWS = [
  { std:'FAA AST 14 CFR Part 460', clause:'Crew safety + flight data',         pcm:'CCR-CR', id:'GP-#180', color:'text-orange-400' },
  { std:'NASA-STD-8739.8',         clause:'Safety standard for EEE parts',     pcm:'CCR-CR', id:'GP-#180', color:'text-orange-400' },
  { std:'NASA-STD-5005D',          clause:'Ground operations propulsion',       pcm:'TPR-SR', id:'GP-#181', color:'text-red-400' },
  { std:'ECSS-E-ST-10-04',         clause:'Space environment / propulsion',    pcm:'TPR-SR', id:'GP-#181', color:'text-red-400' },
  { std:'FAA 14 CFR §417',         clause:'Launch safety + TVC requirements',  pcm:'GMB-CR', id:'GP-#182', color:'text-amber-400' },
  { std:'ECSS-E-ST-35C',           clause:'Liquid propulsion subsystem std.',  pcm:'MIX-AR', id:'GP-#183', color:'text-yellow-400' },
  { std:'FAA AST Part 460',        clause:'Mishap investigation evidence',     pcm:'FLT-BR', id:'GP-#184', color:'text-rose-400' },
  { std:'FAA AST Safety Approval', clause:'Launch safety approval evidence',   pcm:'FAA-PR', id:'GP-#185', color:'text-sky-400' },
];

const CHAIN_BRIDGES = [
  { from:'FAM-RE CCR + TPR + GMB + MIX', to:'FLT-BR · GP-#184', desc:'Four combustion receipt families fused into a unified Flight Record Bridge Receipt per wear epoch. bridgeHash = sha256(ccrRoot ∥ tprRoot ∥ gmbRoot ∥ mixRoot ∥ wearEpoch). 33 Raptor engines × one FLT-BR each = adversarially verifiable booster flight record. FAA 14 CFR Part 460 mishap investigation evidence without relying on the lossy telemetry downlink.', color:'border-rose-500/30 text-rose-400' },
  { from:'FAM-RE GMB-CR + ZeroClaw C2P-CR', to:'TVC Command Chain', desc:'Gimbal actuator receipts use the same ZeroClaw command authorization pattern — a TVC command injection changes the GMB-CR tag before the vehicle responds. The receipt proves what the flight computer commanded versus what the actuator executed, without depending on the flight computer\'s own event log.', color:'border-amber-500/30 text-amber-400' },
  { from:'FAM-RE FAA-PR #185 + FAM-WD #191 + FAM-SL #197', to:'GPC-CR Cross-Domain', desc:'Guardian Posse Cross-Domain root spans Raptor combustion chain + water deluge chain + propellant loading chain. All three SpaceX operational systems under one GPC receipt per wear epoch — a complete launch event posture from propellant densification through pad water deluge through engine combustion.', color:'border-sky-500/30 text-sky-400' },
];

function ComplianceTicker() {
  const items = [
    { std:'FAA AST 14 CFR Part 460', receipt:'FAA-PR', color:'text-sky-400' },
    { std:'NASA-STD-8739.8 EEE',     receipt:'CCR-CR', color:'text-orange-400' },
    { std:'NASA-STD-5005D Ground Ops',receipt:'TPR-SR', color:'text-red-400' },
    { std:'ECSS-E-ST-10-04',         receipt:'TPR-SR', color:'text-red-400' },
    { std:'FAA 14 CFR §417 TVC',     receipt:'GMB-CR', color:'text-amber-400' },
    { std:'ECSS-E-ST-35C Propulsion',receipt:'MIX-AR', color:'text-yellow-400' },
    { std:'FAA AST Safety Approval', receipt:'FAA-PR', color:'text-sky-400' },
    { std:'MIL-STD-882E System Safety',receipt:'FLT-BR', color:'text-rose-400' },
  ];
  const all = [...items,...items];
  return (
    <div className="overflow-hidden border-t border-b border-border/30 bg-muted/4 py-3 my-6 relative">
      <div className="absolute left-0 top-0 bottom-0 w-12 bg-gradient-to-r from-background to-transparent z-10 pointer-events-none"/>
      <div className="absolute right-0 top-0 bottom-0 w-12 bg-gradient-to-l from-background to-transparent z-10 pointer-events-none"/>
      <motion.div className="flex gap-6 w-max" animate={{x:['0%','-50%']}} transition={{duration:30,repeat:Infinity,ease:'linear'}}>
        {all.map((item,i)=>(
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

export default function RaptorChain() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <section className="relative pt-32 pb-20 overflow-hidden">
        <HeroFlame />
        <div className="relative z-10 text-center max-w-4xl mx-auto px-6">
          <motion.div variants={fade} initial="hidden" animate="show"
            className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/8 px-4 py-1.5 text-xs font-mono text-orange-400 mb-6">
            <Flame className="w-3.5 h-3.5 animate-pulse"/>FAM-RE · GP-#180–#185 · preparing
          </motion.div>
          <motion.h1 variants={fade} initial="hidden" animate="show" transition={{delay:0.08}}
            className="text-4xl sm:text-6xl font-bold tracking-tight mb-4">
            Raptor <span className="text-orange-400">Engine</span> Combustion Chain
          </motion.h1>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{delay:0.14}}
            className="text-base sm:text-lg font-semibold text-foreground/70 tracking-wide mb-2">
            <PcmRtos />-Sealed Combustion Cycles · Turbopump Integrity · FAA AST Flight Record
          </motion.p>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{delay:0.22}}
            className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed">
            Every combustion cycle sealed before the telemetry packet is formed — the receipt
            survives packet loss. At 3,600 psi full-flow staged combustion across 33 engines,
            the FAA mishap investigation needs data that didn't get compressed out over a
            narrow downlink. The chain is that record.
          </motion.p>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{delay:0.28}}
            className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {['6 FAM-RE Inventions','FAA 14 CFR Part 460','NASA-STD-8739.8','ECSS-E-ST-35C','SpaceX Launch Bridge'].map(label=>(
              <span key={label} className="inline-flex items-center gap-1.5 border border-orange-500/40 rounded-full px-3 py-1 text-xs font-mono text-orange-400 bg-orange-500/6">
                <ShieldCheck className="w-3 h-3"/>{label}
              </span>
            ))}
          </motion.div>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{delay:0.34}}
            className="mt-8 max-w-2xl mx-auto rounded-xl border border-red-500/25 bg-red-500/5 p-5 text-left">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5"/>
              <div>
                <p className="text-sm font-semibold text-red-400 mb-1">Lossy telemetry is the gap — the chain closes it</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  SpaceX telemetry is compressed and transmitted over a narrow downlink. What the engine measured
                  and what the historian received are not guaranteed identical. The FAM-RE CCR-CR receipt is formed
                  before the telemetry packet — it is the adversarially verifiable flight record the FAA Part 460
                  mishap investigation actually needs.
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <ComplianceTicker />
      <RaptorDemo />

      <section className="max-w-5xl mx-auto px-6 py-12 border-t border-border/30">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/8 px-4 py-1.5 text-xs font-mono text-orange-400 mb-4">
            <Zap className="w-3.5 h-3.5"/>FAM-RE — 6 raptor combustion chain innovations
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold"><PcmRtos /> Raptor Engine Innovations</h2>
        </div>
        <motion.div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
          variants={{show:{transition:{staggerChildren:0.07}}}} initial="hidden" whileInView="show" viewport={{once:true,margin:'-60px'}}>
          {RE_INNOVATIONS.map(inv=>(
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
          {CHAIN_BRIDGES.map(b=>(
            <div key={b.to} className={`rounded-xl border p-5 ${b.color}`}>
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                <span className="text-xs font-mono text-muted-foreground/60">{b.from}</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0"/>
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
          {COMPLIANCE_ROWS.map((r,i)=>(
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
          <Eye className="w-4 h-4 text-muted-foreground/50 shrink-0 mt-0.5"/>
          <p className="text-xs text-muted-foreground leading-relaxed">
            <span className="font-semibold text-foreground/70">Honesty tier. </span>
            Demo is browser-simulated — no live Raptor engine telemetry, SpaceX avionics connection, or real combustion data.
            FAM-RE inventions GP-#180–#185 are in <span className="font-mono text-orange-400">preparing</span> stage.
            Production deployment requires server-side rtosPCM integration with the engine controller's
            real-time data bus (MIL-STD-1553 or SpaceX-proprietary Ethernet backbone) before the telemetry
            downlink compression stage.
          </p>
        </div>
      </section>

      <section className="max-w-5xl mx-auto px-6 py-8 border-t border-border/30">
        <p className="text-center font-mono text-[9px] uppercase tracking-widest text-muted-foreground mb-4">Related verticals</p>
        <div className="flex flex-wrap justify-center gap-3">
          {[
            { label: 'PCM × Space Robots', href: '/pcm-space-robots', color: 'text-cyan-400 border-cyan-500/30' },
            { label: 'PCM^bot Hub',        href: '/pcm-bot',          color: 'text-lime-400 border-lime-500/30' },
          ].map(({ label, href, color }) => (
            <a key={href} href={`${import.meta.env.BASE_URL}${href.slice(1)}`}
              className={`font-mono text-[10px] uppercase tracking-widest border px-4 py-2 hover:opacity-80 transition-opacity ${color}`}>
              {label} →
            </a>
          ))}
        </div>
      </section>
      <footer className="border-t border-border/30 mt-8 py-8 text-center text-xs text-muted-foreground/40 font-mono">
        Guardian Posse™ Raptor Chain · FAM-RE · GP-#180–#185 · FAA 14 CFR Part 460 · NASA-STD-8739.8 · ECSS-E-ST-35C
      </footer>
    </div>
  );
}
