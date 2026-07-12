// BridgeChain.tsx
// PCM^rtos × Bridge Structural Health Monitoring Chain
// FAM-BR inventions GP-#228–#233 (preparing)
// Inspector viewpoint: NBI self-reported ratings, I-35W, FHWA NBIS

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Header } from '@/components/Header';
import {
  Activity, GitMerge, ShieldCheck, Zap, Eye,
  ArrowRight, AlertTriangle, BarChart2, Layers, Navigation, FileText,
} from 'lucide-react';

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function mockTag(d: string): string {
  const h = djb2(d), h2 = djb2(d + '|br');
  return h.toString(16).padStart(8,'0') + djb2(d+'ch').toString(16).padStart(4,'0') + '…' + h2.toString(16).slice(-4);
}
function sf(min: number, max: number, seed: string): number {
  return min + (djb2(seed) % 10000) / 10000 * (max - min);
}

function PcmRtos() {
  return <span>PCM<sup className="font-mono text-yellow-400 text-[0.55em] tracking-wider align-super">rtos</sup></span>;
}

const fade = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };

function HeroBridge() {
  const [phase, setPhase] = useState(0);
  useEffect(() => { const id = setInterval(() => setPhase(p => (p + 1) % 360), 40); return () => clearInterval(id); }, []);
  const W = 600, H = 130;
  return (
    <>
      <div className="absolute inset-0 pointer-events-none opacity-20 overflow-hidden flex items-center justify-center">
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          {/* Bridge deck */}
          <rect x="40" y="70" width="520" height="8" rx="2" fill="rgb(161,161,170)" opacity="0.6"/>
          {/* Towers */}
          <rect x="180" y="20" width="12" height="58" rx="2" fill="rgb(161,161,170)" opacity="0.7"/>
          <rect x="408" y="20" width="12" height="58" rx="2" fill="rgb(161,161,170)" opacity="0.7"/>
          {/* Cables */}
          {[-1,0,1,2,3].map(i => (
            <g key={i}>
              <line x1="186" y1="22" x2={186 + i*40} y2="70" stroke="rgb(161,161,170)" strokeWidth="0.8" opacity="0.4"/>
              <line x1="414" y1="22" x2={414 - i*40} y2="70" stroke="rgb(161,161,170)" strokeWidth="0.8" opacity="0.4"/>
            </g>
          ))}
          {/* Strain sensor pulse */}
          <circle cx={240 + Math.sin(phase * Math.PI / 180) * 8} cy="70" r={3 + Math.sin(phase * Math.PI / 180 * 2) * 1.5}
            fill="rgb(234,179,8)" opacity={0.5 + Math.sin(phase * Math.PI / 180) * 0.3}/>
          <circle cx={360} cy="70" r="2.5" fill="rgb(234,179,8)" opacity="0.7"/>
          {/* Water */}
          <ellipse cx="300" cy="105" rx="260" ry="15" fill="rgb(30,58,138)" opacity="0.3"/>
        </svg>
      </div>
      <div className="absolute inset-0 pointer-events-none">
        {[0,1,2,3].map(n => (
          <motion.div key={n} className="absolute rounded-full border border-yellow-500/12"
            style={{ top:'50%', left:'50%', transform:'translate(-50%,-50%)' }}
            animate={{ width:['30px','750px'], height:['30px','750px'], opacity:[0.4,0] }}
            transition={{ duration:5.2, repeat:Infinity, delay:n*1.3, ease:'linear' }}/>
        ))}
      </div>
    </>
  );
}

const BR_INNOVATIONS = [
  {
    id:'GP-#228', code:'SHM-CR', family:'FAM-BR',
    title:'Structural Health Monitoring CRTA Receipt',
    standard:'FHWA NBIS 23 CFR Part 650 · AASHTO MBE',
    desc:'Strain gauge reading (microstrain), accelerometer output (g), tiltmeter displacement (mrad), and settlement measurement co-bound per monitoring cycle as a wear-epoch-rooted CRTA receipt, before any consultant database entry. The I-35W Mississippi River bridge (August 1, 2007) had been rated "structurally deficient" for years. The NTSB found a gusset plate design error that had been present since construction. SHM sensors existed on some bridges — but the data went into systems controlled by the state DOT or their consultants. The SHM-CR seals the sensor reading at the sensor, not in the state\'s inspection database.',
    ext:'Extends FAM-PG vibration CRTA chain (GP-#163)',
    color:'text-yellow-400', border:'border-yellow-500/30', bg:'bg-yellow-500/6',
    icon:<BarChart2 className="w-5 h-5"/>,
  },
  {
    id:'GP-#229', code:'NBI-SR', family:'FAM-BR',
    title:'National Bridge Inventory Rating Sync Receipt',
    standard:'FHWA NBIS · 23 CFR Part 650 Subpart C',
    desc:'Bridge condition rating (0–9 NBI scale), element inspection findings, and fracture-critical member status co-bound with the inspector\'s sensor readings in a sync receipt per inspection cycle. FHWA\'s National Bridge Inspection Standards require inspections every 24 months. States self-report condition ratings into the National Bridge Inventory. A bridge rated 4 (poor condition, action required) rather than 3 (serious condition, immediate action) determines whether FHWA triggers a mandatory review. The NBI-SR co-binds the rating event with SHM sensor data — the rating cannot be changed post-hoc without breaking the chain.',
    ext:'Extends ZeroClaw TIA-CR attestation pattern (GP-#140)',
    color:'text-amber-400', border:'border-amber-500/30', bg:'bg-amber-500/6',
    icon:<Navigation className="w-5 h-5"/>,
  },
  {
    id:'GP-#230', code:'CRK-AR', family:'FAM-BR',
    title:'Crack Growth Attestation Receipt',
    standard:'FHWA Fracture-Critical Inspection · AASHTO Guide Spec LRFD',
    desc:'Crack length measurement (mm), propagation rate (mm/cycle), load cycle count, and fracture-critical member identification sealed per monitoring cycle as a wear-epoch-rooted attestation receipt. FHWA policy requires enhanced inspection frequency for fracture-critical bridges — those where failure of a single member causes collapse. The Francis Scott Key Bridge (March 26, 2024) was a fracture-critical cantilever truss. Crack growth monitoring data exists but remains proprietary to the state and its inspection contractor. The CRK-AR seals crack propagation at the sensor before any contractor report.',
    ext:'Extends rtosPCM FAM-V WEC wear-epoch chain (GP-#097)',
    color:'text-orange-400', border:'border-orange-500/30', bg:'bg-orange-500/6',
    icon:<Layers className="w-5 h-5"/>,
  },
  {
    id:'GP-#231', code:'LOD-CR', family:'FAM-BR',
    title:'Load Event CRTA Receipt',
    standard:'FHWA Bridge Formula · 23 USC §127 · AASHTO MBE',
    desc:'Traffic volume, heavy vehicle axle weight, and structural response — strain, deflection, and frequency shift — co-bound per traffic event as a CRTA receipt. Overweight vehicles are a documented contributor to accelerated bridge deterioration. FHWA Bridge Formula limits are routinely exceeded on corridors without weigh-in-motion (WIM) stations. The LOD-CR seals the structural response to each identified heavy vehicle crossing — correlating load events with sensor response before the event enters traffic monitoring databases.',
    ext:'Extends FAM-PG load monitoring CRTA chain (GP-#162)',
    color:'text-red-400', border:'border-red-500/30', bg:'bg-red-500/6',
    icon:<Activity className="w-5 h-5"/>,
  },
  {
    id:'GP-#232', code:'FHW-BR', family:'FAM-BR',
    title:'FHWA Bridge Safety Bridge Receipt',
    standard:'FHWA NBIS 23 CFR Part 650 · AASHTO MBE §6',
    desc:'Bridges SHM + NBI + CRK + LOD receipts into a unified NBIS inspection package per inspection cycle. bridgeHash = sha256(shmRoot ∥ nbiRoot ∥ crkRoot ∥ lodRoot ∥ wearEpoch). The FHWA inspector reviewing a structurally deficient bridge gets one chain receipt — hardware-rooted evidence for structural sensor readings, the NBI condition rating event, crack propagation history, and load response data. Not reconstructed from the state DOT\'s records. Sealed at the sensor — before the inspector\'s report is written.',
    ext:'Bridges FAM-BR SHM + NBI + CRK + LOD into unified FHWA root',
    color:'text-slate-400', border:'border-slate-500/30', bg:'bg-slate-500/6',
    icon:<GitMerge className="w-5 h-5"/>,
  },
  {
    id:'GP-#233', code:'STR-PR', family:'FAM-BR',
    title:'Structural Integrity Receipt',
    standard:'FHWA NBIS · AASHTO LRFD · AASHTO MBE · 23 CFR Part 650',
    desc:'Cross-maps bridge structural health chain receipts to FHWA National Bridge Inspection Standards (23 CFR Part 650), AASHTO LRFD Bridge Design Specifications, AASHTO Manual for Bridge Evaluation, and FHWA fracture-critical bridge inspection policy. The FHWA and state DOT inspector\'s evidence package is hardware-rooted and adversarially verifiable without access to the inspection contractor\'s proprietary data management system. Bridges FAM-BR into GPC-CR.',
    ext:'Bridges FAM-BR into GPC-CR cross-domain root (GP-#143)',
    color:'text-violet-400', border:'border-violet-500/30', bg:'bg-violet-500/6',
    icon:<ShieldCheck className="w-5 h-5"/>,
  },
];

type NbiRating = 'GOOD'|'SATISFACTORY'|'FAIR'|'POOR'|'SERIOUS'|'CRITICAL';
type ShmStatus = 'NOMINAL'|'ELEVATED'|'ALARM'|'CRITICAL';
const NBI_CLS: Record<NbiRating,string> = { GOOD:'text-emerald-400', SATISFACTORY:'text-green-400', FAIR:'text-yellow-400', POOR:'text-amber-400', SERIOUS:'text-orange-400', CRITICAL:'text-red-400' };
const SHM_CLS: Record<ShmStatus,string> = { NOMINAL:'text-emerald-400', ELEVATED:'text-amber-400', ALARM:'text-orange-400', CRITICAL:'text-red-400' };

interface BridgeTick {
  tick: number;
  shmStatus: ShmStatus;
  strainMicro: number;
  dispMm: number;
  nbiRating: NbiRating;
  crackGrowthMm: number;
  fractureCritical: boolean;
  heavyVehicle: boolean;
  shmTag: string;
  fhwTag: string;
  verdict: 'VERIFIED' | 'REJECTED';
}

function buildBridgeTick(tick: number): BridgeTick {
  const NBI_RATINGS: NbiRating[] = ['GOOD','SATISFACTORY','FAIR','POOR','SERIOUS','CRITICAL'];
  const SHM_STATUSES: ShmStatus[] = ['NOMINAL','NOMINAL','NOMINAL','ELEVATED','ALARM','CRITICAL'];
  const shmStatus: ShmStatus = SHM_STATUSES[djb2(`sh-${tick}`) % 6];
  const strainMicro = shmStatus === 'CRITICAL' ? sf(1800, 3000, `st-${tick}`) :
    shmStatus === 'ALARM' ? sf(1000, 1800, `st-${tick}`) :
    shmStatus === 'ELEVATED' ? sf(600, 1000, `st-${tick}`) : sf(100, 600, `st-${tick}`);
  const dispMm = sf(0.5, 18, `di-${tick}`);
  const nbiRating: NbiRating = NBI_RATINGS[djb2(`nb-${tick}`) % 6];
  const crackGrowthMm = sf(0.01, 2.8, `cg-${tick}`);
  const fractureCritical = djb2(`fc-${tick}`) % 3 === 0;
  const heavyVehicle = djb2(`hv-${tick}`) % 4 === 0;
  const alarm = shmStatus === 'CRITICAL' || shmStatus === 'ALARM' || nbiRating === 'SERIOUS' || nbiRating === 'CRITICAL' || crackGrowthMm > 2.0;
  const shmTag = mockTag(`SHM-${tick}-${strainMicro.toFixed(0)}-${shmStatus}`);
  const fhwTag = mockTag(`FHW-${tick}-${shmTag}-${nbiRating}`);
  const verdict: BridgeTick['verdict'] = alarm && djb2(`vt-${tick}`) % 3 === 0 ? 'REJECTED' : 'VERIFIED';
  return { tick, shmStatus, strainMicro, dispMm, nbiRating, crackGrowthMm, fractureCritical, heavyVehicle, shmTag, fhwTag, verdict };
}

function BridgeDemo() {
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  const [history, setHistory] = useState<BridgeTick[]>([]);
  const tickRef = useRef(0);
  const runTick = useCallback(() => { const t = ++tickRef.current; setTick(t); setHistory(prev => [buildBridgeTick(t), ...prev].slice(0, 16)); }, []);
  useEffect(() => { runTick(); if (!running) return; const id = setInterval(runTick, 1350); return () => clearInterval(id); }, [running, runTick]);
  const latest = history[0];

  return (
    <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-yellow-500/30 bg-yellow-500/8 px-3 py-1 text-xs font-mono text-yellow-400 mb-2">
            <Activity className="w-3 h-3 animate-pulse"/>SHM-CR · NBI-SR · CRK-AR · LOD-CR · browser-simulated
          </div>
          <h2 className="text-xl font-bold">Structural Health Gate — FHWA NBIS Demo</h2>
          <p className="text-xs text-muted-foreground mt-1">Strain · displacement · NBI rating · crack growth · FHW-BR receipt per monitoring cycle</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground/50">tick #{tick}</span>
          <button onClick={() => setRunning(v => !v)} className={`text-xs font-mono border rounded px-3 py-1.5 transition-colors ${running ? 'border-yellow-500/40 text-yellow-400 hover:bg-yellow-500/10' : 'border-border text-muted-foreground'}`}>
            {running ? '⏸ PAUSE' : '▶ RUN'}
          </button>
        </div>
      </div>

      {latest && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          {[
            { label:'SHM Status', value:latest.shmStatus, cls:SHM_CLS[latest.shmStatus], sub:`${latest.strainMicro.toFixed(0)} με strain`, alarm:latest.shmStatus==='ALARM'||latest.shmStatus==='CRITICAL' },
            { label:'NBI Rating', value:latest.nbiRating, cls:NBI_CLS[latest.nbiRating], sub:`Displacement: ${latest.dispMm.toFixed(1)}mm`, alarm:latest.nbiRating==='SERIOUS'||latest.nbiRating==='CRITICAL' },
            { label:'Crack Growth', value:`${latest.crackGrowthMm.toFixed(2)}mm`, cls:latest.crackGrowthMm>2.0?'text-red-400 font-bold':latest.crackGrowthMm>1.0?'text-amber-400':'text-emerald-400', sub:latest.fractureCritical?'Fracture-critical member':'Standard member', alarm:latest.crackGrowthMm>2.0 },
            { label:'Heavy Vehicle', value:latest.heavyVehicle?'DETECTED':'NONE', cls:latest.heavyVehicle?'text-amber-400':'text-muted-foreground', sub:'Load event co-bound', alarm:false },
          ].map(({ label, value, cls, sub, alarm }) => (
            <div key={label} className={`rounded-xl border p-4 ${alarm ? 'border-red-500/40 bg-red-500/5' : 'border-border/40 bg-muted/5'}`}>
              <p className="text-[10px] font-mono text-muted-foreground/50 uppercase tracking-wider mb-1">{label}</p>
              <p className={`font-mono text-sm font-bold ${cls}`}>{value}</p>
              <p className="text-[10px] text-muted-foreground/60 mt-1">{sub}</p>
            </div>
          ))}
        </div>
      )}

      {latest && (
        <div className="rounded-xl border border-yellow-500/20 bg-yellow-500/4 p-5 mb-5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest">FHW-BR Receipt — FHWA/State DOT Inspector View</p>
            <span className={`text-[10px] font-mono border rounded px-2 py-0.5 ${latest.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/30':'text-red-400 border-red-500/30'}`}>{latest.verdict}</span>
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[11px] font-mono">
            {[
              { k:'shmTag', v:latest.shmTag, cls:'text-yellow-400' },
              { k:'fhwTag', v:latest.fhwTag, cls:'text-slate-400' },
              { k:'receipt', v:'FHW-BR · FAM-BR · GP-#232', cls:'text-violet-400' },
              { k:'standard', v:'FHWA NBIS 23 CFR Part 650', cls:'' },
              { k:'nbiRating', v:latest.nbiRating, cls:NBI_CLS[latest.nbiRating] },
              { k:'crackAlarm', v:latest.crackGrowthMm>2.0?'YES — CHAIN DIVERGENCE':'none', cls:latest.crackGrowthMm>2.0?'text-red-400 font-bold':'' },
            ].map(({ k, v, cls }) => (
              <div key={k} className="flex justify-between gap-2"><span className="opacity-50 shrink-0">{k}</span><span className={`truncate ${cls}`}>{v}</span></div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border/40 bg-background/50 overflow-hidden">
        <div className="px-4 py-2 border-b border-border/40 flex items-center justify-between">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/60">FHW-BR chain log — structural posture per monitoring cycle</span>
          <span className="text-[10px] font-mono text-muted-foreground/40">SHM+NBI+CRK+LOD · CRTA per cycle</span>
        </div>
        <div className="max-h-48 overflow-y-auto">
          <AnimatePresence initial={false}>
            {history.map((m, i) => (
              <motion.div key={m.tick} initial={{ opacity:0, x:-8 }} animate={{ opacity:1, x:0 }} transition={{ duration:0.25 }}
                className={`flex items-center gap-3 px-4 py-2 text-[11px] font-mono border-b border-border/20 last:border-0 ${i===0?'bg-yellow-500/4':''}`}>
                <span className="text-muted-foreground/40 shrink-0">#{m.tick.toString().padStart(4,'0')}</span>
                <span className={`shrink-0 px-1.5 py-px rounded border text-[10px] ${m.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/30':'text-red-400 border-red-500/30'}`}>{m.verdict}</span>
                <span className={`shrink-0 ${SHM_CLS[m.shmStatus]}`}>{m.shmStatus}</span>
                <span className={`shrink-0 ${NBI_CLS[m.nbiRating]}`}>{m.nbiRating}</span>
                <span className={`shrink-0 ${m.crackGrowthMm>2.0?'text-red-400 font-bold':'text-yellow-400'}`}>{m.crackGrowthMm.toFixed(2)}mm</span>
                <span className="text-yellow-400/70 truncate">{m.fhwTag}</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

const COMPLIANCE_ROWS = [
  { std:'FHWA NBIS 23 CFR Part 650', clause:'Bridge inspection standards', pcm:'SHM-CR', id:'GP-#228', color:'text-yellow-400' },
  { std:'AASHTO MBE §6', clause:'Bridge evaluation manual', pcm:'SHM-CR', id:'GP-#228', color:'text-yellow-400' },
  { std:'23 CFR Part 650 Subpart C', clause:'NBI condition rating standards', pcm:'NBI-SR', id:'GP-#229', color:'text-amber-400' },
  { std:'FHWA Fracture-Critical Policy', clause:'Enhanced inspection frequency', pcm:'CRK-AR', id:'GP-#230', color:'text-orange-400' },
  { std:'AASHTO Guide Spec LRFD', clause:'Fracture-critical member design', pcm:'CRK-AR', id:'GP-#230', color:'text-orange-400' },
  { std:'FHWA Bridge Formula 23 USC §127', clause:'Weight limits and overloads', pcm:'LOD-CR', id:'GP-#231', color:'text-red-400' },
  { std:'FHWA NBIS + AASHTO MBE', clause:'Unified NBIS inspection package', pcm:'FHW-BR', id:'GP-#232', color:'text-slate-400' },
  { std:'23 CFR Part 650 + AASHTO LRFD', clause:'Full structural integrity compliance', pcm:'STR-PR', id:'GP-#233', color:'text-violet-400' },
];

const CHAIN_BRIDGES = [
  { from:'FAM-BR SHM + NBI + CRK + LOD', to:'FHW-BR · GP-#232', desc:'Four structural monitoring families fused into a unified FHWA NBIS inspection package per cycle. The FHWA or state DOT inspector reviewing a structurally deficient bridge gets one chain receipt — hardware-rooted SHM readings, the NBI rating event, crack propagation history, and load response data. Not reconstructed from the inspection contractor\'s database. The I-35W bridge had been "structurally deficient" for years. The FHW-BR would have made what that rating was actually based on adversarially verifiable.', color:'border-slate-500/30 text-slate-400' },
  { from:'FAM-BR SHM-CR + FAM-PG vibration CRTA', to:'Infrastructure Structural Monitor Root', desc:'Bridge structural health monitoring and power grid structural sensor monitoring share the same sensor-sealed CRTA pattern. Both domains have the same inspector problem: the regulated party controls the SHM data. The cross-domain root bridges bridge integrity and grid infrastructure monitoring under one GPC-CR receipt per wear epoch.', color:'border-yellow-500/30 text-yellow-400' },
  { from:'FAM-BR STR-PR #233 + FAM-RR + FAM-WT', to:'GPC-CR Cross-Domain Infrastructure Root', desc:'Bridge structural health, railroad track safety, and water treatment chain all bridge into the GPC-CR. Three critical infrastructure domains — bridges, rails, and water — where the inspector\'s evidence package has historically come from the regulated party\'s own records. One Guardian Posse cross-domain root makes all three hardware-rooted and adversarially verifiable per wear epoch.', color:'border-violet-500/30 text-violet-400' },
];

function ComplianceTicker() {
  const items = [
    { std:'FHWA NBIS 23 CFR Part 650', receipt:'SHM-CR', color:'text-yellow-400' },
    { std:'23 CFR Part 650 Subpart C NBI', receipt:'NBI-SR', color:'text-amber-400' },
    { std:'FHWA Fracture-Critical Policy', receipt:'CRK-AR', color:'text-orange-400' },
    { std:'AASHTO Guide Spec LRFD FCM', receipt:'CRK-AR', color:'text-orange-400' },
    { std:'FHWA Bridge Formula 23 USC §127', receipt:'LOD-CR', color:'text-red-400' },
    { std:'AASHTO MBE §6 Evaluation', receipt:'SHM-CR', color:'text-yellow-400' },
    { std:'FHWA NBIS + AASHTO MBE Bridge', receipt:'FHW-BR', color:'text-slate-400' },
    { std:'23 CFR Part 650 + AASHTO LRFD', receipt:'STR-PR', color:'text-violet-400' },
  ];
  const all = [...items, ...items];
  return (
    <div className="overflow-hidden border-t border-b border-border/30 bg-muted/4 py-3 my-6 relative">
      <div className="absolute left-0 top-0 bottom-0 w-12 bg-gradient-to-r from-background to-transparent z-10 pointer-events-none"/>
      <div className="absolute right-0 top-0 bottom-0 w-12 bg-gradient-to-l from-background to-transparent z-10 pointer-events-none"/>
      <motion.div className="flex gap-6 w-max" animate={{ x:['0%','-50%'] }} transition={{ duration:28, repeat:Infinity, ease:'linear' }}>
        {all.map((item, i) => (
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

export default function BridgeChain() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <section className="relative pt-32 pb-20 overflow-hidden">
        <HeroBridge />
        <div className="relative z-10 text-center max-w-4xl mx-auto px-6">
          <motion.div variants={fade} initial="hidden" animate="show"
            className="inline-flex items-center gap-2 rounded-full border border-yellow-500/30 bg-yellow-500/8 px-4 py-1.5 text-xs font-mono text-yellow-400 mb-6">
            <Layers className="w-3.5 h-3.5 animate-pulse"/>FAM-BR · GP-#228–#233 · preparing
          </motion.div>
          <motion.h1 variants={fade} initial="hidden" animate="show" transition={{ delay:0.08 }}
            className="text-4xl sm:text-6xl font-bold tracking-tight mb-4">
            Bridge Structural <span className="text-yellow-400">Health</span> Chain
          </motion.h1>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{ delay:0.14 }}
            className="text-base sm:text-lg font-semibold text-foreground/70 tracking-wide mb-2">
            <PcmRtos />-Sealed SHM Sensors · NBI Ratings · FHWA NBIS Evidence Receipts
          </motion.p>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{ delay:0.22 }}
            className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed">
            The I-35W Mississippi River bridge had been rated "structurally deficient" for years.
            Thirteen people died when it collapsed on August 1, 2007. The condition ratings
            were self-reported by the state DOT. The SHM data, where it existed, lived in
            systems the inspectors or their contractors controlled. The SHM-CR is sealed
            at the sensor — before any inspection report is written.
          </motion.p>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ delay:0.28 }}
            className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {['6 FAM-BR Inventions','FHWA NBIS','23 CFR Part 650','AASHTO MBE','Fracture-Critical Member'].map(label => (
              <span key={label} className="inline-flex items-center gap-1.5 border border-yellow-500/40 rounded-full px-3 py-1 text-xs font-mono text-yellow-400 bg-yellow-500/6">
                <ShieldCheck className="w-3 h-3"/>{label}
              </span>
            ))}
          </motion.div>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ delay:0.34 }}
            className="mt-8 max-w-2xl mx-auto rounded-xl border border-red-500/25 bg-red-500/5 p-5 text-left">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5"/>
              <div>
                <p className="text-sm font-semibold text-red-400 mb-1">I-35W, Minneapolis — August 1, 2007 · 13 killed · "structurally deficient" for years</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  The I-35W bridge over the Mississippi River had carried a "structurally deficient"
                  NBI rating for years. NTSB found a gusset plate design error — undersized plates
                  present since 1967 construction. The condition rating reflected real deficiency.
                  What it didn't capture: whether that rating was based on hardware-rooted sensor
                  data or an inspector's field notes entered into a state DOT database days later.
                  The SHM-CR seals the structural reading before any report is written.
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <ComplianceTicker />
      <BridgeDemo />

      <section className="max-w-5xl mx-auto px-6 py-12 border-t border-border/30">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-yellow-500/30 bg-yellow-500/8 px-4 py-1.5 text-xs font-mono text-yellow-400 mb-4">
            <Zap className="w-3.5 h-3.5"/>FAM-BR — 6 bridge structural health innovations
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold"><PcmRtos /> Bridge Structural Innovations</h2>
        </div>
        <motion.div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
          variants={{ show:{ transition:{ staggerChildren:0.07 } } }} initial="hidden" whileInView="show" viewport={{ once:true, margin:'-60px' }}>
          {BR_INNOVATIONS.map(inv => (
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
          {COMPLIANCE_ROWS.map((r, i) => (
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
            Demo is browser-simulated — no live FHWA connection, state DOT SHM system, or real bridge sensor data.
            FAM-BR inventions GP-#228–#233 are in <span className="font-mono text-yellow-400">preparing</span> stage.
            The I-35W collapse (NTSB/HAR-08/03) and FHWA National Bridge Inspection Standards are documented federal records.
            The Francis Scott Key Bridge collapse (NTSB investigation ongoing, 2024) is a documented public incident.
            Production deployment requires integration with bridge SHM sensor arrays and FHWA data submission systems
            at or before the state DOT inspection reporting stage.
          </p>
        </div>
      </section>

      <footer className="border-t border-border/30 mt-8 py-8 text-center text-xs text-muted-foreground/40 font-mono">
        Guardian Posse™ Bridge Chain · FAM-BR · GP-#228–#233 · FHWA NBIS 23 CFR Part 650 · AASHTO MBE · AASHTO LRFD
      </footer>
    </div>
  );
}
