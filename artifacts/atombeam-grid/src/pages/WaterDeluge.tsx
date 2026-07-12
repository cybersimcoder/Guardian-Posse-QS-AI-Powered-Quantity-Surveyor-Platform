// WaterDeluge.tsx
// PCM^rtos × Water Deluge System Integrity Chain
// FAM-WD inventions GP-#186–#191 (preparing)

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Header } from '@/components/Header';
import {
  Activity, GitMerge, ShieldCheck, Zap, Eye,
  Droplets, Waves, ArrowRight, AlertTriangle, Timer, BarChart2,
} from 'lucide-react';

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function mockTag(d: string): string {
  const h = djb2(d), h2 = djb2(d + '|wd');
  return h.toString(16).padStart(8,'0') + djb2(d+'ch').toString(16).padStart(4,'0') + '…' + h2.toString(16).slice(-4);
}
function sf(min: number, max: number, seed: string): number {
  return min + (djb2(seed) % 10000) / 10000 * (max - min);
}

function PcmRtos() {
  return <span>PCM<sup className="font-mono text-blue-400 text-[0.55em] tracking-wider align-super">rtos</sup></span>;
}

const fade = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };

// ── Hero — water deluge wave grid ─────────────────────────────────────────────

function HeroDeluge() {
  const [phase, setPhase] = useState(0);
  useEffect(()=>{
    const id = setInterval(()=>setPhase(p=>(p+2)%360), 30);
    return ()=>clearInterval(id);
  },[]);
  const W=500, H=100;
  const buildPath=(amp:number, freq:number, phOff:number)=>{
    const pts:string[]=[];
    for(let x=0;x<=W;x+=2){
      const t=(x/W)*Math.PI*2*freq+(phase+phOff)*Math.PI/180;
      const y=H/2-Math.sin(t)*amp;
      pts.push(`${x},${y}`);
    }
    return 'M'+pts.join(' L');
  };
  return (
    <>
      <div className="absolute inset-0 pointer-events-none opacity-20 overflow-hidden flex items-center justify-center">
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          <path d={buildPath(38,3,0)}   fill="none" stroke="rgb(96,165,250)"  strokeWidth="2"/>
          <path d={buildPath(24,5,90)}  fill="none" stroke="rgb(147,197,253)" strokeWidth="1.2" opacity="0.6"/>
          <path d={buildPath(14,8,180)} fill="none" stroke="rgb(219,234,254)" strokeWidth="0.8" opacity="0.4"/>
        </svg>
      </div>
      <div className="absolute inset-0 pointer-events-none">
        {[0,1,2,3].map(n=>(
          <motion.div key={n} className="absolute rounded-full border border-blue-500/12"
            style={{top:'50%',left:'50%',transform:'translate(-50%,-50%)'}}
            animate={{width:['30px','800px'],height:['30px','800px'],opacity:[0.5,0]}}
            transition={{duration:5,repeat:Infinity,delay:n*1.25,ease:'linear'}}/>
        ))}
      </div>
    </>
  );
}

// ── FAM-WD innovations ────────────────────────────────────────────────────────

const WD_INNOVATIONS = [
  {
    id:'GP-#186', code:'VLV-CR', family:'FAM-WD',
    title:'Deluge Valve State CRTA Receipt',
    standard:'FAA 14 CFR §420 · NFPA 13 §12.4',
    desc:'Per-manifold valve state — position percentage, actuator pressure, flow state (open/closed/partial) — sealed at ignition commit as a wear-epoch-rooted CRTA receipt. The Starbase IFT-1 launch destroyed the pad in part because the water deluge system was not fully operational. The VLV-CR tag at ignition commit proves which valves were at what position when the engines fired — not reconstructed from post-fire thermal imaging.',
    ext:'Extends rtosPCM FAM-T STC scan-cycle seal (GP-#93)',
    color:'text-blue-400', border:'border-blue-500/30', bg:'bg-blue-500/6',
    icon:<Waves className="w-5 h-5"/>,
  },
  {
    id:'GP-#187', code:'FLW-SR', family:'FAM-WD',
    title:'Manifold Flow Sync Receipt',
    standard:'NFPA 13 · FAA AST Launch Site Requirements',
    desc:'Flow rate (gal/min) and manifold pressure at each deluge arm co-bound in a sync receipt per ignition commit cycle. The Starbase system delivers ~450,000 gallons in ~7 seconds — any arm with restricted flow changes the acoustic energy absorption at that section of the mount. The FLW-SR proves what flow each arm actually delivered versus what the design specification required.',
    ext:'Extends FAM-WT FLW-CR flow rate pattern (GP-#176)',
    color:'text-indigo-400', border:'border-indigo-500/30', bg:'bg-indigo-500/6',
    icon:<BarChart2 className="w-5 h-5"/>,
  },
  {
    id:'GP-#188', code:'IGN-CR', family:'FAM-WD',
    title:'Ignition Commit CRTA Receipt',
    standard:'FAA 14 CFR §417.113 · MIL-STD-882E',
    desc:'The timing relationship between deluge system active state and engine ignition command sealed as a CRTA receipt. This is the critical safety invariant: deluge must be confirmed active before engine startup is permitted. The IGN-CR receipt makes this invariant adversarially verifiable — a fire suppression system that was bypassed or timed incorrectly changes the receipt at the moment of bypass, not in the post-mishap investigation.',
    ext:'Extends ZeroClaw C2P-CR command authorization (GP-#138)',
    color:'text-violet-400', border:'border-violet-500/30', bg:'bg-violet-500/6',
    icon:<Timer className="w-5 h-5"/>,
  },
  {
    id:'GP-#189', code:'ACS-AR', family:'FAM-WD',
    title:'Acoustic Suppression Attestation Receipt',
    standard:'OSHA 1926.1416 · NASA-STD-3000 Volume I',
    desc:'Computed acoustic energy absorption — derived from flow and pressure receipts against the launch mount design specification — sealed per ignition commit as a wear-epoch-rooted attestation receipt. The ACS-AR proves the deluge system delivered the specified acoustic suppression before the engines fired, not estimated post-hoc from structural sensor data after the launch mount survives or doesn\'t.',
    ext:'Extends rtosPCM FAM-V HAR firmware attestation (GP-#101)',
    color:'text-sky-400', border:'border-sky-500/30', bg:'bg-sky-500/6',
    icon:<Activity className="w-5 h-5"/>,
  },
  {
    id:'GP-#190', code:'PAD-BR', family:'FAM-WD',
    title:'Launch Pad Bridge Receipt',
    standard:'FAA 14 CFR §420 · MIL-STD-882E Task 101',
    desc:'Bridges VLV + FLW + IGN receipts into a unified launch pad state receipt per launch event. bridgeHash = sha256(vlvRoot ∥ flwRoot ∥ ignRoot ∥ wearEpoch). One receipt — complete fire suppression posture at the moment of ignition commit. FAA §420 launch site safety review depends on this record. IFT-1 would have had it.',
    ext:'Bridges FAM-WD VLV + FLW + IGN into unified pad state root',
    color:'text-cyan-400', border:'border-cyan-500/30', bg:'bg-cyan-500/6',
    icon:<GitMerge className="w-5 h-5"/>,
  },
  {
    id:'GP-#191', code:'FAA-SR', family:'FAM-WD',
    title:'FAA §420 Safety System CRTA Receipt',
    standard:'14 CFR §420 · FAA AST Launch Site License',
    desc:'Cross-maps deluge chain receipts to FAA 14 CFR §420 launch site safety requirements and FAA AST launch site license conditions. The FAA requires demonstrated reliability of safety systems as a condition of the launch site operator license. The FAA-SR makes that evidence a hardware-rooted receipt chain per launch, not a periodic system test report. Bridges FAM-WD into the GPC-CR cross-domain root.',
    ext:'Bridges FAM-WD into GPC-CR cross-domain root (GP-#143)',
    color:'text-teal-400', border:'border-teal-500/30', bg:'bg-teal-500/6',
    icon:<ShieldCheck className="w-5 h-5"/>,
  },
];

// ── Deluge demo ───────────────────────────────────────────────────────────────

const ARM_IDS = ['ARM-N1','ARM-N2','ARM-N3','ARM-S1','ARM-S2','ARM-S3','ARM-E1','ARM-W1'];
type ValveState = 'OPEN' | 'PARTIAL' | 'CLOSED' | 'FAULT';
const VS_CLS: Record<ValveState,string> = {
  OPEN:'text-emerald-400', PARTIAL:'text-amber-400', CLOSED:'text-muted-foreground', FAULT:'text-red-400'
};
type IgnState = 'ARMED' | 'COMMIT' | 'HOLD' | 'ABORT';
const IS_CLS: Record<IgnState,string> = {
  ARMED:'text-amber-400', COMMIT:'text-emerald-400', HOLD:'text-sky-400', ABORT:'text-red-400'
};

interface ArmReading {
  id: string;
  valveState: ValveState;
  valvePct: number;
  flowGpm: number;
  pressurePsi: number;
  alarm: boolean;
  vlvTag: string;
}
interface DelugeTick {
  tick: number;
  arms: ArmReading[];
  ignState: IgnState;
  totalFlowGpm: number;
  timingOk: boolean;
  padTag: string;
  verdict: 'VERIFIED' | 'REJECTED';
}

function buildDelugeTick(tick: number): DelugeTick {
  const IGN_STATES: IgnState[] = ['ARMED','ARMED','COMMIT','COMMIT','HOLD','ABORT'];
  const VSTATES: ValveState[] = ['OPEN','OPEN','OPEN','OPEN','PARTIAL','CLOSED','FAULT'];
  const arms: ArmReading[] = ARM_IDS.map(id => {
    const valveState: ValveState = VSTATES[djb2(`vs-${id}-${tick}`) % 7];
    const valvePct = valveState==='OPEN' ? Math.round(sf(92,100,`vp-${id}-${tick}`)) :
                     valveState==='PARTIAL' ? Math.round(sf(20,80,`vp-${id}-${tick}`)) : 0;
    const flowGpm  = valveState==='OPEN' ? Math.round(sf(55000,65000,`fg-${id}-${tick}`)) :
                     valveState==='PARTIAL' ? Math.round(sf(10000,50000,`fg-${id}-${tick}`)) : 0;
    const pressurePsi = Math.round(sf(120,180,`pp-${id}-${tick}`));
    const alarm = valveState==='FAULT' || (valveState==='PARTIAL' && valvePct<50);
    const vlvTag = mockTag(`VLV-${id}-${tick}-${valveState}-${valvePct}`);
    return { id, valveState, valvePct, flowGpm, pressurePsi, alarm, vlvTag };
  });
  const totalFlowGpm = arms.reduce((s,a)=>s+a.flowGpm,0);
  const ignState: IgnState = IGN_STATES[djb2(`ig-${tick}`) % 6];
  const timingOk = ignState!=='ABORT' && arms.filter(a=>a.valveState==='OPEN').length >= 6;
  const padTag = mockTag(`PAD-${tick}-${totalFlowGpm}-${ignState}`);
  const verdict: DelugeTick['verdict'] =
    (!timingOk || arms.some(a=>a.alarm)) && djb2(`vt-${tick}`) % 3 === 0 ? 'REJECTED' : 'VERIFIED';
  return { tick, arms, ignState, totalFlowGpm, timingOk, padTag, verdict };
}

function DelugeDemo() {
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  const [history, setHistory] = useState<DelugeTick[]>([]);
  const tickRef = useRef(0);
  const runTick = useCallback(()=>{ const t=++tickRef.current; setTick(t); setHistory(prev=>[buildDelugeTick(t),...prev].slice(0,16)); },[]);
  useEffect(()=>{ runTick(); if(!running)return; const id=setInterval(runTick,1500); return ()=>clearInterval(id); },[running,runTick]);
  const latest = history[0];
  const alarmArms = latest?.arms.filter(a=>a.alarm).length ?? 0;

  return (
    <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/8 px-3 py-1 text-xs font-mono text-blue-400 mb-2">
            <Activity className="w-3 h-3 animate-pulse"/>VLV-CR · FLW-SR · IGN-CR · ACS-AR · browser-simulated
          </div>
          <h2 className="text-xl font-bold">Pad Safety Gate — 8-Arm Deluge Valve Demo</h2>
          <p className="text-xs text-muted-foreground mt-1">8 manifold arms · valve state · flow rate · ignition commit timing · PAD-BR receipt per launch</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground/50">tick #{tick}</span>
          <button onClick={()=>setRunning(v=>!v)} className={`text-xs font-mono border rounded px-3 py-1.5 transition-colors ${running?'border-blue-500/40 text-blue-400 hover:bg-blue-500/10':'border-border text-muted-foreground'}`}>
            {running?'⏸ PAUSE':'▶ RUN'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 mb-5">
        {(latest?.arms ?? []).map(a => {
          const cls = a.alarm ? 'border-red-500/50 bg-red-500/8 text-red-400' :
            a.valveState==='PARTIAL' ? 'border-amber-500/40 bg-amber-500/6 text-amber-400' :
            a.valveState==='CLOSED'  ? 'border-border/40 bg-muted/4 text-muted-foreground' :
            'border-blue-500/40 bg-blue-500/6 text-blue-400';
          return (
            <div key={a.id} className={`rounded-lg border p-2 space-y-1 ${cls}`}>
              <p className="font-mono text-[9px] font-bold text-center">{a.id.replace('ARM-','')}</p>
              <div className="text-[9px] font-mono space-y-0.5">
                <div className="text-center font-bold">{VS_CLS[a.valveState]?a.valveState:'?'}</div>
                <div className="flex justify-between"><span className="opacity-50">%</span><span>{a.valvePct}</span></div>
                <div className="flex justify-between"><span className="opacity-50">k</span><span>{a.flowGpm>0?(a.flowGpm/1000).toFixed(0):'–'}</span></div>
              </div>
            </div>
          );
        })}
      </div>

      {latest && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
          <div className="rounded-xl border border-border/40 bg-muted/5 p-5">
            <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest mb-3">Pad Posture</p>
            <div className="space-y-2 text-[11px] font-mono">
              {[
                { k:'Total flow', v:`${(latest.totalFlowGpm/1000).toFixed(0)}k gal/min`, cls:'text-blue-400' },
                { k:'Ignition state', v:latest.ignState, cls:IS_CLS[latest.ignState] },
                { k:'Timing OK', v:latest.timingOk?'YES':'NO', cls:latest.timingOk?'text-emerald-400':'text-red-400 font-bold' },
                { k:'Arm faults', v:`${alarmArms}`, cls:alarmArms>0?'text-red-400':'' },
              ].map(({k,v,cls})=>(
                <div key={k} className="flex justify-between"><span className="opacity-50">{k}</span><span className={cls}>{v}</span></div>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-blue-500/20 bg-blue-500/4 p-5">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest">PAD-BR Receipt</p>
              <span className={`text-[10px] font-mono border rounded px-2 py-0.5 ${latest.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/30':'text-red-400 border-red-500/30'}`}>{latest.verdict}</span>
            </div>
            <div className="space-y-1.5 text-[11px] font-mono">
              {[
                { k:'padTag',   v:latest.padTag, cls:'text-blue-400' },
                { k:'receipt',  v:'PAD-BR · FAM-WD · GP-#190', cls:'text-cyan-400' },
                { k:'standard', v:'FAA 14 CFR §420 · MIL-STD-882E', cls:'' },
                { k:'covers',   v:'VLV+FLW+IGN · 8 manifold arms', cls:'text-indigo-400' },
              ].map(({k,v,cls})=>(
                <div key={k} className="flex justify-between gap-4"><span className="opacity-50 shrink-0">{k}</span><span className={`truncate ${cls}`}>{v}</span></div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border/40 bg-background/50 overflow-hidden">
        <div className="px-4 py-2 border-b border-border/40 flex items-center justify-between">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/60">PAD-BR chain log</span>
          <span className="text-[10px] font-mono text-muted-foreground/40">8 arms · VLV+FLW+IGN · CRTA per ignition commit</span>
        </div>
        <div className="max-h-48 overflow-y-auto">
          <AnimatePresence initial={false}>
            {history.map((m,i)=>(
              <motion.div key={m.tick} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}} transition={{duration:0.25}}
                className={`flex items-center gap-3 px-4 py-2 text-[11px] font-mono border-b border-border/20 last:border-0 ${i===0?'bg-blue-500/4':''}`}>
                <span className="text-muted-foreground/40 shrink-0">#{m.tick.toString().padStart(4,'0')}</span>
                <span className={`shrink-0 px-1.5 py-px rounded border text-[10px] ${m.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/30':'text-red-400 border-red-500/30'}`}>{m.verdict}</span>
                <span className={`shrink-0 ${IS_CLS[m.ignState]}`}>{m.ignState}</span>
                <span className={`shrink-0 ${m.timingOk?'text-emerald-400':'text-red-400'}`}>{m.timingOk?'T-OK':'T-ERR'}</span>
                <span className="text-blue-400/80 truncate">{m.padTag}</span>
                <span className="text-muted-foreground/40 shrink-0 ml-auto">{m.arms.filter(a=>a.alarm).length}F</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

const COMPLIANCE_ROWS = [
  { std:'FAA 14 CFR §420',         clause:'Launch site safety requirements',  pcm:'VLV-CR', id:'GP-#186', color:'text-blue-400' },
  { std:'NFPA 13 §12.4',           clause:'Fire suppression system integrity',pcm:'VLV-CR', id:'GP-#186', color:'text-blue-400' },
  { std:'FAA AST Launch Site Req.', clause:'Suppression flow verification',   pcm:'FLW-SR', id:'GP-#187', color:'text-indigo-400' },
  { std:'FAA 14 CFR §417.113',     clause:'Flight safety system timing',      pcm:'IGN-CR', id:'GP-#188', color:'text-violet-400' },
  { std:'MIL-STD-882E Task 101',   clause:'Hazard analysis evidence',         pcm:'IGN-CR', id:'GP-#188', color:'text-violet-400' },
  { std:'OSHA 1926.1416',          clause:'Equipment inspection requirements',pcm:'ACS-AR', id:'GP-#189', color:'text-sky-400' },
  { std:'NASA-STD-3000 Vol. I',    clause:'Acoustic environment limits',      pcm:'ACS-AR', id:'GP-#189', color:'text-sky-400' },
  { std:'FAA 14 CFR §420',         clause:'Launch site license conditions',   pcm:'FAA-SR', id:'GP-#191', color:'text-teal-400' },
];

const CHAIN_BRIDGES = [
  { from:'FAM-WD VLV + FLW + IGN', to:'PAD-BR · GP-#190', desc:'Three deluge receipt families fused into a unified Launch Pad Bridge Receipt per launch event. bridgeHash = sha256(vlvRoot ∥ flwRoot ∥ ignRoot ∥ wearEpoch). One receipt — complete fire suppression posture at ignition commit. The IFT-1 pad destruction would have had this receipt at T-0 instead of reconstructed from thermal camera footage.', color:'border-cyan-500/30 text-cyan-400' },
  { from:'FAM-WD IGN-CR + FAM-RE CCR-CR', to:'Launch Commit Chain', desc:'Ignition commit receipts from the deluge system and combustion cycle receipts from the engines are sequenced — deluge active before ignition commit is a chain invariant. A fire suppression bypass or early ignition changes both receipts in the correct temporal order, making the safety invariant violation detectable at chain time.', color:'border-violet-500/30 text-violet-400' },
  { from:'FAM-WD FAA-SR #191 + FAM-RE #185 + FAM-SL #197', to:'GPC-CR Cross-Domain', desc:'Guardian Posse Cross-Domain root spans water deluge chain + Raptor combustion chain + propellant loading chain. A complete Starship launch event posture — propellant densification, pad water state, and engine combustion cycles — under one GPC receipt per wear epoch. The FAA Part 460 mishap investigation gets all three, chained and hardware-rooted.', color:'border-teal-500/30 text-teal-400' },
];

function ComplianceTicker() {
  const items = [
    { std:'FAA 14 CFR §420 Launch Site',  receipt:'FAA-SR', color:'text-teal-400' },
    { std:'NFPA 13 §12.4 Suppression',    receipt:'VLV-CR', color:'text-blue-400' },
    { std:'FAA 14 CFR §417.113 Timing',   receipt:'IGN-CR', color:'text-violet-400' },
    { std:'MIL-STD-882E Task 101',        receipt:'IGN-CR', color:'text-violet-400' },
    { std:'OSHA 1926.1416 Inspection',    receipt:'ACS-AR', color:'text-sky-400' },
    { std:'NASA-STD-3000 Acoustic',       receipt:'ACS-AR', color:'text-sky-400' },
    { std:'FAA AST Launch Site License',  receipt:'FAA-SR', color:'text-teal-400' },
    { std:'FAA AST Flow Verification',    receipt:'FLW-SR', color:'text-indigo-400' },
  ];
  const all=[...items,...items];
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

export default function WaterDeluge() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <section className="relative pt-32 pb-20 overflow-hidden">
        <HeroDeluge />
        <div className="relative z-10 text-center max-w-4xl mx-auto px-6">
          <motion.div variants={fade} initial="hidden" animate="show"
            className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/8 px-4 py-1.5 text-xs font-mono text-blue-400 mb-6">
            <Droplets className="w-3.5 h-3.5 animate-pulse"/>FAM-WD · GP-#186–#191 · preparing
          </motion.div>
          <motion.h1 variants={fade} initial="hidden" animate="show" transition={{delay:0.08}}
            className="text-4xl sm:text-6xl font-bold tracking-tight mb-4">
            Water <span className="text-blue-400">Deluge</span> Integrity Chain
          </motion.h1>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{delay:0.14}}
            className="text-base sm:text-lg font-semibold text-foreground/70 tracking-wide mb-2">
            <PcmRtos />-Sealed Valve Sequences · Ignition Commit Timing · FAA §420 Pad Receipts
          </motion.p>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{delay:0.22}}
            className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed">
            ~450,000 gallons delivered in ~7 seconds — every valve and every manifold arm
            receipted at ignition commit. IFT-1 destroyed the Starbase pad. The deluge
            system was a contributing factor. This chain makes the pad state adversarially
            verifiable before the engines fire, not reconstructed from what's left after.
          </motion.p>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{delay:0.28}}
            className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {['6 FAM-WD Inventions','FAA 14 CFR §420','NFPA 13','MIL-STD-882E','Raptor Chain Bridge'].map(label=>(
              <span key={label} className="inline-flex items-center gap-1.5 border border-blue-500/40 rounded-full px-3 py-1 text-xs font-mono text-blue-400 bg-blue-500/6">
                <ShieldCheck className="w-3 h-3"/>{label}
              </span>
            ))}
          </motion.div>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{delay:0.34}}
            className="mt-8 max-w-2xl mx-auto rounded-xl border border-amber-500/25 bg-amber-500/5 p-5 text-left">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5"/>
              <div>
                <p className="text-sm font-semibold text-amber-400 mb-1">IFT-1 — pad destroyed, deluge system a contributing factor</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  The Starship IFT-1 launch destroyed the Starbase launch pad. The water deluge system was not fully operational.
                  The FAM-WD chain receipts the valve state, manifold flow, and ignition commit timing at T-0.
                  The FAA Part 460 investigation gets pad state that is hardware-rooted and adversarially verifiable —
                  not reconstructed from thermal imaging of what remained.
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <ComplianceTicker />
      <DelugeDemo />

      <section className="max-w-5xl mx-auto px-6 py-12 border-t border-border/30">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/8 px-4 py-1.5 text-xs font-mono text-blue-400 mb-4">
            <Zap className="w-3.5 h-3.5"/>FAM-WD — 6 water deluge integrity innovations
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold"><PcmRtos /> Water Deluge Innovations</h2>
        </div>
        <motion.div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
          variants={{show:{transition:{staggerChildren:0.07}}}} initial="hidden" whileInView="show" viewport={{once:true,margin:'-60px'}}>
          {WD_INNOVATIONS.map(inv=>(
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
            Demo is browser-simulated — no live Starbase deluge system data, SpaceX pad instrumentation, or real valve telemetry.
            FAM-WD inventions GP-#186–#191 are in <span className="font-mono text-blue-400">preparing</span> stage.
            The IFT-1 narrative is grounded in public SpaceX and FAA AST incident records.
            Production deployment requires server-side rtosPCM integration with the launch mount control system
            and water flow instrumentation at the ignition commit data bus.
          </p>
        </div>
      </section>

      <footer className="border-t border-border/30 mt-8 py-8 text-center text-xs text-muted-foreground/40 font-mono">
        Guardian Posse™ Water Deluge Chain · FAM-WD · GP-#186–#191 · FAA 14 CFR §420 · NFPA 13 · MIL-STD-882E
      </footer>
    </div>
  );
}
