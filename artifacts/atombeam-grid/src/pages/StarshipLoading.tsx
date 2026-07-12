// StarshipLoading.tsx
// PCM^rtos × Starship Subcooled Propellant Loading Chain
// FAM-SL inventions GP-#192–#197 (preparing)

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Header } from '@/components/Header';
import {
  Activity, GitMerge, ShieldCheck, Zap, Eye,
  Thermometer, ArrowRight, AlertTriangle, FlaskConical, BarChart2, Gauge,
} from 'lucide-react';

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function mockTag(d: string): string {
  const h = djb2(d), h2 = djb2(d + '|sl');
  return h.toString(16).padStart(8,'0') + djb2(d+'ch').toString(16).padStart(4,'0') + '…' + h2.toString(16).slice(-4);
}
function sf(min: number, max: number, seed: string): number {
  return min + (djb2(seed) % 10000) / 10000 * (max - min);
}

function PcmRtos() {
  return <span>PCM<sup className="font-mono text-violet-400 text-[0.55em] tracking-wider align-super">rtos</sup></span>;
}

const fade = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };

// ── Hero — cryogenic mist particle field ──────────────────────────────────────

function HeroCryo() {
  const [particles, setParticles] = useState(()=>
    Array.from({length:50},(_,i)=>({ x:sf(5,95,`px${i}`), y:sf(5,95,`py${i}`), r:sf(0.5,2.5,`r${i}`), vx:sf(-0.2,0.2,`vx${i}`), vy:sf(-0.3,0.1,`vy${i}`) }))
  );
  useEffect(()=>{
    const id=setInterval(()=>{
      setParticles(prev=>prev.map(p=>({
        ...p,
        x:((p.x+p.vx+100)%100),
        y:Math.max(0,Math.min(100,p.y+p.vy+(sf(-0.1,0.1,`${p.x}${p.y}${Date.now()%500}`)- 0.05))),
      })));
    },80);
    return()=>clearInterval(id);
  },[]);
  return (
    <>
      <div className="absolute inset-0 pointer-events-none opacity-20 overflow-hidden">
        <svg className="w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none">
          {particles.map((p,i)=>(
            <circle key={i} cx={p.x} cy={p.y} r={p.r} fill={i%3===0?'rgb(167,139,250)':i%3===1?'rgb(125,211,252)':'rgb(196,181,253)'} opacity="0.7"/>
          ))}
          {[20,40,60,80].map(y=>(
            <line key={y} x1="0" y1={y} x2="100" y2={y} stroke="rgb(167,139,250)" strokeWidth="0.1" opacity="0.3"/>
          ))}
        </svg>
      </div>
      <div className="absolute inset-0 pointer-events-none">
        {[0,1,2,3].map(n=>(
          <motion.div key={n} className="absolute rounded-full border border-violet-500/12"
            style={{top:'50%',left:'50%',transform:'translate(-50%,-50%)'}}
            animate={{width:['30px','800px'],height:['30px','800px'],opacity:[0.4,0]}}
            transition={{duration:5,repeat:Infinity,delay:n*1.25,ease:'linear'}}/>
        ))}
      </div>
    </>
  );
}

// ── FAM-SL innovations ────────────────────────────────────────────────────────

const SL_INNOVATIONS = [
  {
    id:'GP-#192', code:'DEN-CR', family:'FAM-SL',
    title:'Propellant Densification CRTA Receipt',
    standard:'NASA-STD-5005D · ECSS-E-ST-35C §5.3',
    desc:'LOX temperature (target −207°C), methane temperature (target −168°C), and computed propellant density sealed per densification cycle as a wear-epoch-rooted CRTA receipt. A 1°C variance in LOX temperature changes propellant density by ~0.7 kg/m³ — meaningful at Starship scale. The DEN-CR receipt proves what density was achieved at each loading cycle, not what the nominal spec assumed.',
    ext:'Extends rtosPCM FAM-T STC scan-cycle chain (GP-#93)',
    color:'text-violet-400', border:'border-violet-500/30', bg:'bg-violet-500/6',
    icon:<Thermometer className="w-5 h-5"/>,
  },
  {
    id:'GP-#193', code:'TNK-SR', family:'FAM-SL',
    title:'Tanking State Sync Receipt',
    standard:'NASA-STD-5005D · FAA 14 CFR §417.307',
    desc:'Tank pressure, vent valve state, fill arm position, and loading phase (chill-down/densify/fill/fast-fill/top-off/pressurize) co-bound in a sync receipt per cycle across both ship and booster. No tank state can be silently misreported between receipts — a fill arm that remains partially open during the wrong phase changes the TNK root before the propellant mass is committed.',
    ext:'Extends FAM-WD VLV-CR valve state seal (GP-#186)',
    color:'text-fuchsia-400', border:'border-fuchsia-500/30', bg:'bg-fuchsia-500/6',
    icon:<FlaskConical className="w-5 h-5"/>,
  },
  {
    id:'GP-#194', code:'MAS-CR', family:'FAM-SL',
    title:'Propellant Mass CRTA Receipt',
    standard:'ECSS-E-ST-35C · NASA-STD-5005D §4.2',
    desc:'Mass flow meter readings and computed propellant mass sealed at each loading cycle as a CRTA receipt. The propellant mass committed at ignition determines specific impulse, trajectory margin, and engine-out scenarios. A wrong mass — from sensor drift, icing on a flow meter, or a valve leak — means the flight computer\'s margin calculations used the wrong number. The MAS-CR is the mass the vehicle actually loaded.',
    ext:'Extends FAM-WT FLW-CR mass flow pattern (GP-#176)',
    color:'text-sky-400', border:'border-sky-500/30', bg:'bg-sky-500/6',
    icon:<BarChart2 className="w-5 h-5"/>,
  },
  {
    id:'GP-#195', code:'ICM-AR', family:'FAM-SL',
    title:'Ignition Commit Mass Attestation Receipt',
    standard:'FAA 14 CFR §417.307 · NASA-STD-5005D',
    desc:'Propellant mass at the exact moment of ignition commit — the quantity used by the flight computer for engine-out margin calculation — sealed as a PCM wear-epoch-rooted attestation receipt. The ICM-AR attests the mass the trajectory used, not a nominal loading spec. It is the adversarially verifiable answer to: "How much propellant was actually on board when the clamps released?"',
    ext:'Extends ZeroClaw C2P-CR ignition commit pattern (GP-#138)',
    color:'text-cyan-400', border:'border-cyan-500/30', bg:'bg-cyan-500/6',
    icon:<Gauge className="w-5 h-5"/>,
  },
  {
    id:'GP-#196', code:'SLB-BR', family:'FAM-SL',
    title:'Starship Loading Bridge Receipt',
    standard:'FAA 14 CFR §417 · NASA-STD-5005D',
    desc:'Bridges DEN + TNK + MAS receipts into a unified propellant loading bridge receipt at ignition commit. bridgeHash = sha256(denRoot ∥ tnkRoot ∥ masRoot ∥ wearEpoch). One receipt — complete propellant state for both ship and booster at the moment the hold-down clamps release. FAA Part 417 and Part 460 mishap investigation evidence, hardware-rooted.',
    ext:'Bridges FAM-SL DEN + TNK + MAS into unified loading root',
    color:'text-indigo-400', border:'border-indigo-500/30', bg:'bg-indigo-500/6',
    icon:<GitMerge className="w-5 h-5"/>,
  },
  {
    id:'GP-#197', code:'EPA-CR', family:'FAM-SL',
    title:'EPA/USACE Water Usage CRTA Receipt',
    standard:'EPA §402 NPDES · USACE CWA §404 · Texas TCEQ',
    desc:'Water consumption per tanking event — chill-down water, densification cooling loop discharge, and ground support equipment cooling — sealed against the EPA NPDES and USACE CWA §404 permitted quantities. SpaceX operates under a Texas TCEQ permit at Boca Chica. The EPA-CR makes compliance per-event provable: each tanking sequence is a chained receipt against the permitted water budget, not an annual aggregate estimate.',
    ext:'Bridges FAM-SL into GPC-CR cross-domain root (GP-#143)',
    color:'text-teal-400', border:'border-teal-500/30', bg:'bg-teal-500/6',
    icon:<ShieldCheck className="w-5 h-5"/>,
  },
];

// ── Propellant loading demo ───────────────────────────────────────────────────

type LoadPhase = 'CHILL' | 'DENSIFY' | 'FILL' | 'FAST-FILL' | 'TOP-OFF' | 'PRESS';
const LP_CLS: Record<LoadPhase,string> = {
  CHILL:'text-sky-400', DENSIFY:'text-violet-400', FILL:'text-blue-400',
  'FAST-FILL':'text-amber-400', 'TOP-OFF':'text-emerald-400', PRESS:'text-orange-400',
};
const LOAD_PHASES: LoadPhase[] = ['CHILL','DENSIFY','FILL','FAST-FILL','TOP-OFF','PRESS'];

interface TankReading {
  name: string;
  prop: 'LOX' | 'CH4';
  tempC: number;
  pressBar: number;
  fillPct: number;
  densKgM3: number;
  alarm: boolean;
}
interface LoadingTick {
  tick: number;
  phase: LoadPhase;
  shipLox: TankReading;
  shipCh4: TankReading;
  boostLox: TankReading;
  boostCh4: TankReading;
  totalMassTon: number;
  waterUsedGal: number;
  denTag: string;
  slbTag: string;
  verdict: 'VERIFIED' | 'REJECTED';
}

function buildTank(name: string, prop: 'LOX'|'CH4', tick: number): TankReading {
  const nomTemp = prop==='LOX' ? -207 : -168;
  const tempC = sf(nomTemp-3, nomTemp+3, `t-${name}-${tick}`);
  const pressBar = sf(1.5, 3.5, `p-${name}-${tick}`);
  const fillPct = sf(60, 99.5, `f-${name}-${tick}`);
  const nomDens = prop==='LOX' ? 1140 : 428;
  const densKgM3 = nomDens + sf(-8, 8, `d-${name}-${tick}`);
  const alarm = Math.abs(tempC - nomTemp) > 2 || fillPct < 70;
  return { name, prop, tempC, pressBar, fillPct, densKgM3, alarm };
}

function buildLoadingTick(tick: number): LoadingTick {
  const phase: LoadPhase = LOAD_PHASES[djb2(`ph-${tick}`) % 6];
  const shipLox  = buildTank('S-LOX', 'LOX', tick);
  const shipCh4  = buildTank('S-CH4', 'CH4', tick);
  const boostLox = buildTank('B-LOX', 'LOX', tick + 1000);
  const boostCh4 = buildTank('B-CH4', 'CH4', tick + 2000);
  const loxMass   = (shipLox.fillPct/100)*1200*shipLox.densKgM3/1000
                  + (boostLox.fillPct/100)*2700*boostLox.densKgM3/1000;
  const ch4Mass   = (shipCh4.fillPct/100)*300*shipCh4.densKgM3/1000
                  + (boostCh4.fillPct/100)*700*boostCh4.densKgM3/1000;
  const totalMassTon = Math.round((loxMass + ch4Mass) / 1000);
  const waterUsedGal = Math.round(sf(80000, 150000, `wu-${tick}`));
  const denTag = mockTag(`DEN-${tick}-${shipLox.tempC.toFixed(1)}-${boostLox.densKgM3.toFixed(0)}`);
  const slbTag = mockTag(`SLB-${tick}-${denTag}-${totalMassTon}`);
  const tanks = [shipLox, shipCh4, boostLox, boostCh4];
  const verdict: LoadingTick['verdict'] =
    tanks.some(t=>t.alarm) && djb2(`vt-${tick}`) % 3 === 0 ? 'REJECTED' : 'VERIFIED';
  return { tick, phase, shipLox, shipCh4, boostLox, boostCh4, totalMassTon, waterUsedGal, denTag, slbTag, verdict };
}

function LoadingDemo() {
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  const [history, setHistory] = useState<LoadingTick[]>([]);
  const tickRef = useRef(0);
  const runTick = useCallback(()=>{ const t=++tickRef.current; setTick(t); setHistory(prev=>[buildLoadingTick(t),...prev].slice(0,16)); },[]);
  useEffect(()=>{ runTick(); if(!running)return; const id=setInterval(runTick,1600); return ()=>clearInterval(id); },[running,runTick]);
  const latest = history[0];
  const tanks = latest ? [latest.shipLox, latest.shipCh4, latest.boostLox, latest.boostCh4] : [];
  const alarmTanks = tanks.filter(t=>t.alarm).length;

  return (
    <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/8 px-3 py-1 text-xs font-mono text-violet-400 mb-2">
            <Activity className="w-3 h-3 animate-pulse"/>DEN-CR · TNK-SR · MAS-CR · ICM-AR · browser-simulated
          </div>
          <h2 className="text-xl font-bold">Propellant Gate — 4-Tank Densification Demo</h2>
          <p className="text-xs text-muted-foreground mt-1">Ship LOX/CH4 + Booster LOX/CH4 · temperature · density · fill% · SLB-BR receipt per cycle</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground/50">tick #{tick}</span>
          <button onClick={()=>setRunning(v=>!v)} className={`text-xs font-mono border rounded px-3 py-1.5 transition-colors ${running?'border-violet-500/40 text-violet-400 hover:bg-violet-500/10':'border-border text-muted-foreground'}`}>
            {running?'⏸ PAUSE':'▶ RUN'}
          </button>
        </div>
      </div>

      {latest && (
        <div className="flex items-center gap-3 mb-4">
          <span className="text-xs font-mono text-muted-foreground/50">Loading phase:</span>
          <span className={`font-mono text-sm font-bold ${LP_CLS[latest.phase]}`}>{latest.phase}</span>
          <span className="text-xs font-mono text-muted-foreground/50 ml-auto">Total mass: <span className="text-violet-400 font-bold">{latest.totalMassTon.toLocaleString()} t</span></span>
          <span className="text-xs font-mono text-muted-foreground/50">Water: <span className="text-teal-400">{(latest.waterUsedGal/1000).toFixed(0)}k gal</span></span>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        {tanks.map(t => {
          const nomTemp = t.prop==='LOX' ? -207 : -168;
          const tempOk = Math.abs(t.tempC - nomTemp) <= 2;
          const cls = t.alarm ? 'border-red-500/40 bg-red-500/6 text-red-400' :
            t.prop==='LOX' ? 'border-sky-500/30 bg-sky-500/5 text-sky-400' : 'border-violet-500/30 bg-violet-500/5 text-violet-400';
          return (
            <div key={t.name} className={`rounded-xl border p-4 space-y-2 ${cls}`}>
              <div className="flex justify-between items-center">
                <span className="font-mono text-[10px] font-bold">{t.name}</span>
                <span className={`font-mono text-[9px] border rounded px-1 ${t.prop==='LOX'?'text-sky-400 border-sky-500/30':'text-violet-400 border-violet-500/30'}`}>{t.prop}</span>
              </div>
              <div className="space-y-1 text-[11px] font-mono">
                <div className="flex justify-between"><span className="opacity-50">°C</span><span className={tempOk?'':'text-amber-400 font-bold'}>{t.tempC.toFixed(1)}</span></div>
                <div className="flex justify-between"><span className="opacity-50">ρ</span><span>{t.densKgM3.toFixed(0)} kg/m³</span></div>
                <div className="flex justify-between"><span className="opacity-50">bar</span><span>{t.pressBar.toFixed(2)}</span></div>
              </div>
              <div className="relative h-1.5 rounded-full bg-muted/30">
                <div className="absolute left-0 top-0 h-full rounded-full bg-current opacity-70" style={{width:`${Math.min(100,t.fillPct)}%`}}/>
              </div>
              <p className="text-[10px] font-mono text-right opacity-70">{t.fillPct.toFixed(1)}% full</p>
            </div>
          );
        })}
      </div>

      {latest && (
        <div className="rounded-xl border border-violet-500/20 bg-violet-500/4 p-5 mb-5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest">SLB-BR Receipt</p>
            <span className={`text-[10px] font-mono border rounded px-2 py-0.5 ${latest.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/30':'text-red-400 border-red-500/30'}`}>{latest.verdict}</span>
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[11px] font-mono">
            {[
              { k:'denTag',   v:latest.denTag, cls:'text-violet-400' },
              { k:'slbTag',   v:latest.slbTag, cls:'text-indigo-400' },
              { k:'receipt',  v:'SLB-BR · FAM-SL · GP-#196', cls:'text-cyan-400' },
              { k:'alarmTanks', v:`${alarmTanks}`, cls:alarmTanks>0?'text-red-400':'' },
            ].map(({k,v,cls})=>(
              <div key={k} className="flex justify-between gap-2"><span className="opacity-50 shrink-0">{k}</span><span className={`truncate ${cls}`}>{v}</span></div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border/40 bg-background/50 overflow-hidden">
        <div className="px-4 py-2 border-b border-border/40 flex items-center justify-between">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/60">SLB-BR chain log</span>
          <span className="text-[10px] font-mono text-muted-foreground/40">4 tanks · DEN+TNK+MAS · CRTA per loading cycle</span>
        </div>
        <div className="max-h-48 overflow-y-auto">
          <AnimatePresence initial={false}>
            {history.map((m,i)=>(
              <motion.div key={m.tick} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}} transition={{duration:0.25}}
                className={`flex items-center gap-3 px-4 py-2 text-[11px] font-mono border-b border-border/20 last:border-0 ${i===0?'bg-violet-500/4':''}`}>
                <span className="text-muted-foreground/40 shrink-0">#{m.tick.toString().padStart(4,'0')}</span>
                <span className={`shrink-0 px-1.5 py-px rounded border text-[10px] ${m.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/30':'text-red-400 border-red-500/30'}`}>{m.verdict}</span>
                <span className={`shrink-0 ${LP_CLS[m.phase]}`}>{m.phase}</span>
                <span className="text-violet-400/80 shrink-0">{m.totalMassTon}t</span>
                <span className="text-indigo-400/70 truncate">{m.slbTag}</span>
                <span className="text-teal-400/60 shrink-0 ml-auto">{(m.waterUsedGal/1000).toFixed(0)}kgal</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

const COMPLIANCE_ROWS = [
  { std:'NASA-STD-5005D',          clause:'Ground operations propulsion',      pcm:'DEN-CR', id:'GP-#192', color:'text-violet-400' },
  { std:'ECSS-E-ST-35C §5.3',      clause:'Cryogenic propellant densification',pcm:'DEN-CR', id:'GP-#192', color:'text-violet-400' },
  { std:'FAA 14 CFR §417.307',     clause:'Propellant loading operations',    pcm:'TNK-SR', id:'GP-#193', color:'text-fuchsia-400' },
  { std:'ECSS-E-ST-35C',           clause:'Propellant mass flow verification',pcm:'MAS-CR', id:'GP-#194', color:'text-sky-400' },
  { std:'NASA-STD-5005D §4.2',     clause:'Loading sequence documentation',   pcm:'MAS-CR', id:'GP-#194', color:'text-sky-400' },
  { std:'FAA 14 CFR §417.307',     clause:'Ignition commit propellant margin',pcm:'ICM-AR', id:'GP-#195', color:'text-cyan-400' },
  { std:'FAA 14 CFR §417',         clause:'Launch vehicle flight safety',     pcm:'SLB-BR', id:'GP-#196', color:'text-indigo-400' },
  { std:'EPA §402 NPDES',          clause:'Water discharge permit compliance',pcm:'EPA-CR', id:'GP-#197', color:'text-teal-400' },
  { std:'USACE CWA §404',          clause:'Waters of US fill/discharge',      pcm:'EPA-CR', id:'GP-#197', color:'text-teal-400' },
];

const CHAIN_BRIDGES = [
  { from:'FAM-SL DEN + TNK + MAS', to:'SLB-BR · GP-#196', desc:'Three loading receipt families fused into a unified Starship Loading Bridge Receipt at ignition commit. bridgeHash = sha256(denRoot ∥ tnkRoot ∥ masRoot ∥ wearEpoch). One receipt — complete propellant state for ship and booster when the clamps release. The flight computer\'s engine-out margin used this mass. Now it\'s adversarially verifiable.', color:'border-indigo-500/30 text-indigo-400' },
  { from:'FAM-SL ICM-AR + FAM-WD IGN-CR', to:'Launch Commit Chain', desc:'Propellant mass attestation at ignition commit and deluge system ignition commit timing receipts are sequenced — the SLB mass and PAD deluge state are co-committed at T-0. A wrong mass or a dry pad changes both receipts in sequence. The complete launch commit posture is chain-rooted.', color:'border-cyan-500/30 text-cyan-400' },
  { from:'FAM-SL EPA-CR #197 + FAM-WD #191 + FAM-RE #185', to:'GPC-CR Cross-Domain', desc:'Guardian Posse Cross-Domain root spans propellant loading chain + water deluge chain + Raptor combustion chain. EPA water permit compliance, pad fire suppression posture, and engine combustion cycle records — all three SpaceX launch systems under one GPC receipt per wear epoch. Environmental compliance and flight safety in the same chain.', color:'border-teal-500/30 text-teal-400' },
];

function ComplianceTicker() {
  const items = [
    { std:'NASA-STD-5005D Ground Ops', receipt:'DEN-CR', color:'text-violet-400' },
    { std:'ECSS-E-ST-35C §5.3 Cryo',  receipt:'DEN-CR', color:'text-violet-400' },
    { std:'FAA 14 CFR §417.307',       receipt:'TNK-SR', color:'text-fuchsia-400' },
    { std:'ECSS-E-ST-35C Mass Flow',   receipt:'MAS-CR', color:'text-sky-400' },
    { std:'FAA §417 Ignition Commit',  receipt:'ICM-AR', color:'text-cyan-400' },
    { std:'EPA §402 NPDES Permit',     receipt:'EPA-CR', color:'text-teal-400' },
    { std:'USACE CWA §404',           receipt:'EPA-CR', color:'text-teal-400' },
    { std:'Texas TCEQ Permit',         receipt:'EPA-CR', color:'text-teal-400' },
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

export default function StarshipLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <section className="relative pt-32 pb-20 overflow-hidden">
        <HeroCryo />
        <div className="relative z-10 text-center max-w-4xl mx-auto px-6">
          <motion.div variants={fade} initial="hidden" animate="show"
            className="inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/8 px-4 py-1.5 text-xs font-mono text-violet-400 mb-6">
            <Thermometer className="w-3.5 h-3.5 animate-pulse"/>FAM-SL · GP-#192–#197 · preparing
          </motion.div>
          <motion.h1 variants={fade} initial="hidden" animate="show" transition={{delay:0.08}}
            className="text-4xl sm:text-6xl font-bold tracking-tight mb-4">
            Starship <span className="text-violet-400">Propellant</span> Loading Chain
          </motion.h1>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{delay:0.14}}
            className="text-base sm:text-lg font-semibold text-foreground/70 tracking-wide mb-2">
            <PcmRtos />-Sealed Cryogenic Densification · Tank State Receipts · Ignition Commit Mass
          </motion.p>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{delay:0.22}}
            className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed">
            Subcooled LOX at −207°C, methane at −168°C — every loading cycle sealed before
            the clamps release. A 1°C temperature variance changes propellant density enough
            to matter. The chain proves the mass the flight computer used for engine-out
            margin calculation, hardware-rooted, before the engines ever fire.
          </motion.p>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{delay:0.28}}
            className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {['6 FAM-SL Inventions','FAA 14 CFR §417','NASA-STD-5005D','ECSS-E-ST-35C','EPA NPDES Compliance'].map(label=>(
              <span key={label} className="inline-flex items-center gap-1.5 border border-violet-500/40 rounded-full px-3 py-1 text-xs font-mono text-violet-400 bg-violet-500/6">
                <ShieldCheck className="w-3 h-3"/>{label}
              </span>
            ))}
          </motion.div>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{delay:0.34}}
            className="mt-8 max-w-2xl mx-auto rounded-xl border border-violet-500/25 bg-violet-500/5 p-5 text-left">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-violet-400 shrink-0 mt-0.5"/>
              <div>
                <p className="text-sm font-semibold text-violet-400 mb-1">The flight computer used a mass number — was it right?</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Engine-out margin, Δv reserves, and ascent trajectory all depend on the propellant mass at ignition commit.
                  That number comes from mass flow meters and tank sensors — not a scale. The FAM-SL ICM-AR receipt
                  is the mass that was actually on board when the clamps released, hardware-rooted and adversarially verifiable.
                  Not a loading spec. Not a nominal assumption.
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <ComplianceTicker />
      <LoadingDemo />

      <section className="max-w-5xl mx-auto px-6 py-12 border-t border-border/30">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/8 px-4 py-1.5 text-xs font-mono text-violet-400 mb-4">
            <Zap className="w-3.5 h-3.5"/>FAM-SL — 6 propellant loading chain innovations
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold"><PcmRtos /> Starship Loading Innovations</h2>
        </div>
        <motion.div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
          variants={{show:{transition:{staggerChildren:0.07}}}} initial="hidden" whileInView="show" viewport={{once:true,margin:'-60px'}}>
          {SL_INNOVATIONS.map(inv=>(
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
            Demo is browser-simulated — no live SpaceX tanking data, cryogenic sensor connection, or real propellant mass readings.
            FAM-SL inventions GP-#192–#197 are in <span className="font-mono text-violet-400">preparing</span> stage.
            Production deployment requires server-side rtosPCM integration with the ground support equipment control system's
            mass flow instrumentation and cryogenic temperature sensor data bus, at or before the telemetry packetization stage.
            EPA/USACE water usage compliance is site-specific to the TCEQ permit conditions at Starbase, Boca Chica TX.
          </p>
        </div>
      </section>

      <footer className="border-t border-border/30 mt-8 py-8 text-center text-xs text-muted-foreground/40 font-mono">
        Guardian Posse™ Starship Loading Chain · FAM-SL · GP-#192–#197 · FAA 14 CFR §417 · NASA-STD-5005D · EPA NPDES
      </footer>
    </div>
  );
}
