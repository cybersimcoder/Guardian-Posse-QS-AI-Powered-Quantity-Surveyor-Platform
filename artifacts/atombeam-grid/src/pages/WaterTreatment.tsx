// WaterTreatment.tsx
// PCM^rtos × Municipal Water Treatment CRTA Chain
// FAM-WT inventions GP-#174–#179 (preparing)

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Header } from '@/components/Header';
import {
  Activity, GitMerge, ShieldCheck, Zap, Eye,
  Droplets, AlertTriangle, ArrowRight, Radio, BarChart2,
} from 'lucide-react';

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function mockTag(d: string): string {
  const h = djb2(d), h2 = djb2(d + '|wt');
  return h.toString(16).padStart(8,'0') + djb2(d+'ch').toString(16).padStart(4,'0') + '…' + h2.toString(16).slice(-4);
}
function sf(min: number, max: number, seed: string): number {
  return min + (djb2(seed) % 10000) / 10000 * (max - min);
}

function PcmRtos() {
  return <span>PCM<sup className="font-mono text-emerald-400 text-[0.55em] tracking-wider align-super">rtos</sup></span>;
}

const fade = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };

// ── Hero — flowing water particle grid ──────────────────────────────────────

function HeroWaterGrid() {
  const [particles, setParticles] = useState(() =>
    Array.from({length:40},(_,i) => ({ x:sf(5,95,`px${i}`), y:sf(5,95,`py${i}`), vx:sf(-0.3,0.3,`vx${i}`), vy:sf(0.1,0.4,`vy${i}`) }))
  );
  useEffect(()=>{
    const id = setInterval(()=>{
      setParticles(prev=>prev.map(p=>({
        x: ((p.x + p.vx + 100) % 100),
        y: ((p.y + p.vy + 100) % 100),
        vx: p.vx, vy: p.vy,
      })));
    }, 100);
    return ()=>clearInterval(id);
  },[]);
  return (
    <>
      <div className="absolute inset-0 pointer-events-none opacity-20 overflow-hidden">
        <svg className="w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none">
          {particles.map((p,i)=>(
            <circle key={i} cx={p.x} cy={p.y} r="0.8" fill="rgb(52,211,153)" opacity="0.7"/>
          ))}
          <line x1="0" y1="33" x2="100" y2="33" stroke="rgb(52,211,153)" strokeWidth="0.15" opacity="0.4"/>
          <line x1="0" y1="66" x2="100" y2="66" stroke="rgb(52,211,153)" strokeWidth="0.15" opacity="0.4"/>
          {[10,30,50,70,90].map(x=>(
            <line key={x} x1={x} y1="0" x2={x} y2="100" stroke="rgb(52,211,153)" strokeWidth="0.1" opacity="0.2"/>
          ))}
        </svg>
      </div>
      <div className="absolute inset-0 pointer-events-none">
        {[0,1,2,3].map(n=>(
          <motion.div key={n} className="absolute rounded-full border border-emerald-500/12"
            style={{top:'50%',left:'50%',transform:'translate(-50%,-50%)'}}
            animate={{width:['30px','700px'],height:['30px','700px'],opacity:[0.5,0]}}
            transition={{duration:5,repeat:Infinity,delay:n*1.25,ease:'linear'}}/>
        ))}
      </div>
    </>
  );
}

// ── FAM-WT innovations ───────────────────────────────────────────────────────

const WT_INNOVATIONS = [
  {
    id:'GP-#174', code:'DOS-CR', family:'FAM-WT',
    title:'Chemical Dosing CRTA Receipt',
    standard:'EPA SDWA §1433 · AWIA 2018 §2013',
    desc:'Per-cycle chemical dosing parameters — chlorine residual (mg/L), NaOH pH adjustment, fluoride dose (ppm), alum coagulation feed rate — sealed as a wear-epoch-rooted CRTA receipt. In the 2021 Oldsmar attack, NaOH was raised from 111 ppm to 11,100 ppm. The DOS-CR tag changes within one scan cycle — alarm before the water moves downstream, not after a shift change.',
    ext:'Extends rtosPCM FAM-T STC chain (GP-#93)',
    color:'text-emerald-400', border:'border-emerald-500/30', bg:'bg-emerald-500/6',
    icon:<Droplets className="w-5 h-5"/>,
  },
  {
    id:'GP-#175', code:'QAL-SR', family:'FAM-WT',
    title:'Water Quality Sync Receipt',
    standard:'40 CFR Part 141 SDWA · EPA LT2ESWTR',
    desc:'Turbidity (NTU), pH, conductivity (µS/cm), temperature, dissolved oxygen, and free chlorine residual co-bound in a sync receipt per cycle. No quality parameter can be silently altered between receipts — a turbidity spike masked by a SCADA manipulation changes the QAL root, detectable at the next historian sync before the distribution system is served.',
    ext:'Extends FAM-SC NFC-SR multi-channel sync pattern (GP-#145)',
    color:'text-teal-400', border:'border-teal-500/30', bg:'bg-teal-500/6',
    icon:<Activity className="w-5 h-5"/>,
  },
  {
    id:'GP-#176', code:'FLW-CR', family:'FAM-WT',
    title:'Flow Rate CRTA Receipt',
    standard:'AWIA 2018 §2013 · TSA Water Sector SD',
    desc:'Influent flow rate, effluent flow rate, distribution system pressure, and pump station status sealed per cycle. Unauthorized valve operation or pump bypass — the class of attack that could deliver untreated water — changes the FLW-CR tag at the cycle the valve moves. The chain proves what the distribution system delivered before lab sampling confirms it.',
    ext:'Extends rtosPCM FAM-U RIS integrity seal (GP-#99)',
    color:'text-cyan-400', border:'border-cyan-500/30', bg:'bg-cyan-500/6',
    icon:<BarChart2 className="w-5 h-5"/>,
  },
  {
    id:'GP-#177', code:'ALM-AR', family:'FAM-WT',
    title:'Alarm Attestation Receipt',
    standard:'IEC 62443 §3.3.4 · AWIA 2018 §2013',
    desc:'Alarm event log — setpoint exceedance, instrument fault, manual override, alarm suppression — sealed per cycle as a PCM wear-epoch-rooted attestation receipt. A suppressed alarm diverges the chain. The ALM-AR proves what the control system knew at each cycle, independent of the operator\'s shift report or the SCADA vendor\'s event log.',
    ext:'Extends rtosPCM FAM-V HAR firmware attestation (GP-#101)',
    color:'text-amber-400', border:'border-amber-500/30', bg:'bg-amber-500/6',
    icon:<AlertTriangle className="w-5 h-5"/>,
  },
  {
    id:'GP-#178', code:'DSB-BR', family:'FAM-WT',
    title:'Distribution System Bridge Receipt',
    standard:'AWIA 2018 §2013 · EPA SDWA §1433',
    desc:'Bridges DOS + QAL + FLW receipts into a unified distribution system bridge receipt per epoch. bridgeHash = sha256(dosRoot ∥ qalRoot ∥ flwRoot ∥ wearEpoch). One receipt — complete water treatment posture across chemical dosing, quality parameters, and flow state for EPA compliance review or incident response.',
    ext:'Bridges FAM-WT DOS + QAL + FLW into unified distribution root',
    color:'text-violet-400', border:'border-violet-500/30', bg:'bg-violet-500/6',
    icon:<GitMerge className="w-5 h-5"/>,
  },
  {
    id:'GP-#179', code:'AWI-CR', family:'FAM-WT',
    title:'AWIA 2018 Compliance CRTA Receipt',
    standard:'AWIA 2018 §2013 · TSA Water Sector SD · 40 CFR 141',
    desc:'Cross-maps water treatment chain receipts to EPA AWIA 2018 §2013 (risk and vulnerability assessment), TSA Water Sector Security Directive, and 40 CFR Part 141 SDWA monitoring controls. Turns recurring EPA compliance filing into a hardware-rooted receipt chain — the chain epoch IS the risk assessment evidence.',
    ext:'Bridges FAM-WT into GPC-CR cross-domain root (GP-#143)',
    color:'text-sky-400', border:'border-sky-500/30', bg:'bg-sky-500/6',
    icon:<ShieldCheck className="w-5 h-5"/>,
  },
];

// ── Water treatment demo ─────────────────────────────────────────────────────

const TREATMENT_STAGES = [
  { id:'INTAKE',    name:'Raw Water Intake',    chems:['pH','Turb'] },
  { id:'COAG',      name:'Coagulation',         chems:['Alum','pH'] },
  { id:'FILTER',    name:'Filtration',          chems:['Turb','DO'] },
  { id:'DISINFECT', name:'Disinfection',        chems:['Cl₂','NaOH'] },
  { id:'STORAGE',   name:'Clear Well Storage',  chems:['Cl₂','Press'] },
  { id:'DISTRIB',   name:'Distribution',        chems:['Cl₂','Press'] },
];

interface StageReading {
  id: string; name: string;
  params: { label:string; value:string; unit:string; alarm:boolean }[];
  chainOk: boolean;
  dosTag: string;
}

interface WaterTick {
  tick: number;
  stages: StageReading[];
  systemPH: number;
  clResidual: number;
  turbNTU: number;
  dosTag: string;
  dsbTag: string;
  verdict: 'VERIFIED' | 'REJECTED';
  alarmCount: number;
}

function buildStage(stage: typeof TREATMENT_STAGES[0], tick: number): StageReading {
  const params = stage.chems.map(chem => {
    let value='', unit='', alarm=false;
    const seed = `${stage.id}-${chem}-${tick}`;
    if (chem==='pH') { const v=sf(6.5,8.5,seed); alarm=v<6.8||v>8.2; value=v.toFixed(2); unit='pH'; }
    else if (chem==='Turb') { const v=sf(0.02,4.0,seed); alarm=v>1.0; value=v.toFixed(2); unit='NTU'; }
    else if (chem==='Alum') { const v=sf(3,22,seed); value=v.toFixed(1); unit='mg/L'; }
    else if (chem==='DO') { const v=sf(6.5,11.0,seed); alarm=v<7.0; value=v.toFixed(1); unit='mg/L'; }
    else if (chem==='Cl₂') { const v=sf(0.1,4.0,seed); alarm=v<0.2||v>4.0; value=v.toFixed(2); unit='mg/L'; }
    else if (chem==='NaOH') { const v=sf(0,350,seed); alarm=v>250; value=Math.round(v).toString(); unit='ppm'; }
    else if (chem==='Press') { const v=sf(40,95,seed); alarm=v<45||v>90; value=Math.round(v).toString(); unit='psi'; }
    return { label:chem, value, unit, alarm };
  });
  const sig = params.map(p=>`${p.label}:${p.value}`).join('|');
  return {
    id:stage.id, name:stage.name, params,
    chainOk: djb2(`chain-${stage.id}-${tick}`) % 12 !== 0,
    dosTag: mockTag(`DOS-${stage.id}-${tick}-${sig}`),
  };
}

function buildWaterTick(tick: number): WaterTick {
  const stages = TREATMENT_STAGES.map(s=>buildStage(s,tick));
  const systemPH = sf(7.0,7.8,`sph-${tick}`);
  const clResidual = sf(0.2,2.0,`cl-${tick}`);
  const turbNTU = sf(0.02,0.8,`tb-${tick}`);
  const sig = stages.map(s=>s.dosTag).join('|');
  const dosTag = mockTag(`DOS-SYS-${tick}-${sig}`);
  const dsbTag = mockTag(`DSB-${tick}-${dosTag}`);
  const alarmCount = stages.flatMap(s=>s.params).filter(p=>p.alarm).length;
  const verdict: WaterTick['verdict'] =
    (stages.some(s=>!s.chainOk)||alarmCount>3) && djb2(`vt-${tick}`) % 3 === 0 ? 'REJECTED' : 'VERIFIED';
  return { tick, stages, systemPH, clResidual, turbNTU, dosTag, dsbTag, verdict, alarmCount };
}

function WaterDemo() {
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  const [history, setHistory] = useState<WaterTick[]>([]);
  const tickRef = useRef(0);

  const runTick = useCallback(()=>{ const t=++tickRef.current; setTick(t); setHistory(prev=>[buildWaterTick(t),...prev].slice(0,16)); },[]);
  useEffect(()=>{ runTick(); if(!running)return; const id=setInterval(runTick,1600); return ()=>clearInterval(id); },[running,runTick]);

  const latest = history[0];

  return (
    <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/8 px-3 py-1 text-xs font-mono text-emerald-400 mb-2">
            <Activity className="w-3 h-3 animate-pulse"/>DOS-CR · QAL-SR · FLW-CR · ALM-AR · browser-simulated
          </div>
          <h2 className="text-xl font-bold">Treatment Gate — 6-Stage CRTA Chain Demo</h2>
          <p className="text-xs text-muted-foreground mt-1">Raw intake → coagulation → filtration → disinfection → storage → distribution · DOS-CR per stage</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground/50">tick #{tick}</span>
          <button onClick={()=>setRunning(v=>!v)} className={`text-xs font-mono border rounded px-3 py-1.5 transition-colors ${running?'border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10':'border-border text-muted-foreground'}`}>
            {running?'⏸ PAUSE':'▶ RUN'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 mb-5">
        {(latest?.stages ?? []).map(s => {
          const hasAlarm = s.params.some(p=>p.alarm);
          const cls = !s.chainOk ? 'border-red-500/40 bg-red-500/6 text-red-400' :
            hasAlarm ? 'border-amber-500/40 bg-amber-500/6 text-amber-400' :
            'border-emerald-500/40 bg-emerald-500/6 text-emerald-400';
          return (
            <div key={s.id} className={`rounded-xl border p-3 space-y-1.5 ${cls}`}>
              <p className="font-mono text-[9px] font-bold leading-tight">{s.name}</p>
              {s.params.map(p=>(
                <div key={p.label} className="flex justify-between text-[10px] font-mono">
                  <span className="opacity-50">{p.label}</span>
                  <span className={p.alarm?'text-red-400 font-bold':''}>{p.value}<span className="opacity-50 ml-0.5">{p.unit}</span></span>
                </div>
              ))}
              <div className={`text-[9px] font-mono border rounded px-1 py-px text-center ${!s.chainOk?'text-red-400 border-red-500/30':'text-emerald-400 border-emerald-500/30'}`}>
                {s.chainOk?'CHAIN OK':'CHAIN ERR'}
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
                { k:'System pH', v:latest.systemPH.toFixed(2), cls:(latest.systemPH<6.8||latest.systemPH>8.2)?'text-amber-400':'text-emerald-400' },
                { k:'Cl₂ residual', v:`${latest.clResidual.toFixed(2)} mg/L`, cls:latest.clResidual<0.2?'text-red-400':'text-emerald-400' },
                { k:'Turbidity', v:`${latest.turbNTU.toFixed(3)} NTU`, cls:latest.turbNTU>0.3?'text-amber-400':'text-emerald-400' },
                { k:'Active alarms', v:`${latest.alarmCount}`, cls:latest.alarmCount>0?'text-red-400':'' },
                { k:'Chain errors', v:`${latest.stages.filter(s=>!s.chainOk).length}`, cls:latest.stages.some(s=>!s.chainOk)?'text-red-400':'' },
              ].map(({k,v,cls})=>(
                <div key={k} className="flex justify-between"><span className="text-muted-foreground/50">{k}</span><span className={cls}>{v}</span></div>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/4 p-5">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest">DSB-BR Receipt</p>
              <span className={`text-[10px] font-mono border rounded px-2 py-0.5 ${latest.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/30':'text-red-400 border-red-500/30'}`}>{latest.verdict}</span>
            </div>
            <div className="space-y-1.5 text-[11px] font-mono">
              {[
                { k:'dosTag', v:latest.dosTag, cls:'text-emerald-400' },
                { k:'dsbTag', v:latest.dsbTag, cls:'text-violet-400' },
                { k:'receipt', v:'DSB-BR · FAM-WT · GP-#178', cls:'text-sky-400' },
                { k:'standard', v:'AWIA 2018 · EPA SDWA §1433', cls:'' },
              ].map(({k,v,cls})=>(
                <div key={k} className="flex justify-between gap-4"><span className="text-muted-foreground/50 shrink-0">{k}</span><span className={`truncate ${cls}`}>{v}</span></div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border/40 bg-background/50 overflow-hidden">
        <div className="px-4 py-2 border-b border-border/40 flex items-center justify-between">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/60">DSB-BR chain log</span>
          <span className="text-[10px] font-mono text-muted-foreground/40">6 stages · DOS+QAL+FLW · CRTA per cycle</span>
        </div>
        <div className="max-h-48 overflow-y-auto">
          <AnimatePresence initial={false}>
            {history.map((m,i)=>(
              <motion.div key={m.tick} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}} transition={{duration:0.25}}
                className={`flex items-center gap-3 px-4 py-2 text-[11px] font-mono border-b border-border/20 last:border-0 ${i===0?'bg-emerald-500/4':''}`}>
                <span className="text-muted-foreground/40 shrink-0">#{m.tick.toString().padStart(4,'0')}</span>
                <span className={`shrink-0 px-1.5 py-px rounded border text-[10px] ${m.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/30':'text-red-400 border-red-500/30'}`}>{m.verdict}</span>
                <span className={`shrink-0 ${m.alarmCount>3?'text-red-400':m.alarmCount>0?'text-amber-400':'text-emerald-400'}`}>{m.alarmCount}A</span>
                <span className="text-emerald-400/80 truncate">{m.dsbTag}</span>
                <span className="text-muted-foreground/40 shrink-0 ml-auto">{m.stages.filter(s=>!s.chainOk).length}CE</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

const COMPLIANCE_ROWS = [
  { std:'EPA SDWA §1433',          clause:'Vulnerability assessment',       pcm:'DOS-CR', id:'GP-#174', color:'text-emerald-400' },
  { std:'AWIA 2018 §2013',         clause:'Risk & vulnerability assessment',pcm:'DOS-CR', id:'GP-#174', color:'text-emerald-400' },
  { std:'40 CFR Part 141 SDWA',    clause:'Maximum contaminant levels',     pcm:'QAL-SR', id:'GP-#175', color:'text-teal-400' },
  { std:'EPA LT2ESWTR',            clause:'Long-term turbidity treatment',  pcm:'QAL-SR', id:'GP-#175', color:'text-teal-400' },
  { std:'TSA Water Sector SD',     clause:'Pipeline & distribution security',pcm:'FLW-CR', id:'GP-#176', color:'text-cyan-400' },
  { std:'IEC 62443 §3.3.4',        clause:'Hardware state verification',    pcm:'ALM-AR', id:'GP-#177', color:'text-amber-400' },
  { std:'AWIA 2018 §2013',         clause:'Emergency response plan',        pcm:'DSB-BR', id:'GP-#178', color:'text-violet-400' },
  { std:'AWIA 2018 §2013',         clause:'Cybersecurity resilience',       pcm:'AWI-CR', id:'GP-#179', color:'text-sky-400' },
  { std:'40 CFR Part 141',         clause:'SDWA monitoring reporting',      pcm:'AWI-CR', id:'GP-#179', color:'text-sky-400' },
];

const CHAIN_BRIDGES = [
  { from:'FAM-WT DOS + QAL + FLW', to:'DSB-BR · GP-#178', desc:'Three treatment receipt families fused into a unified Distribution System Bridge Receipt. bridgeHash = sha256(dosRoot ∥ qalRoot ∥ flwRoot ∥ wearEpoch). One receipt — complete water treatment posture across chemical dosing, quality parameters, and flow state. The Oldsmar attack changes the DOS-CR tag at the moment of the unauthorized NaOH dose increase.', color:'border-violet-500/30 text-violet-400' },
  { from:'FAM-WT ALM-AR + FAM-SC SIS-CR', to:'Safety Alarm Chain', desc:'Water treatment alarm attestation receipts use the same SIS-CR construction pattern from nuclear SCADA — a suppressed alarm diverges the chain in both domains. An operator-bypassed alarm is receipted, not just logged in the SCADA vendor\'s event history.', color:'border-amber-500/30 text-amber-400' },
  { from:'FAM-WT AWI-CR #179 + FAM-PG #167 + FAM-ZC #143', to:'GPC-CR Cross-Domain', desc:'Guardian Posse Cross-Domain root spans water treatment chain + bulk electric grid chain + ZeroClaw cyber chain. Water and power — two critical infrastructure sectors under EPA and NERC — under one GPC receipt per wear epoch. A coordinated attack across both sectors diverges both chains simultaneously.', color:'border-sky-500/30 text-sky-400' },
];

function ComplianceTicker() {
  const items = [
    { std:'EPA SDWA §1433 Vuln Assess.', receipt:'DOS-CR', color:'text-emerald-400' },
    { std:'AWIA 2018 §2013',            receipt:'AWI-CR', color:'text-sky-400' },
    { std:'40 CFR Part 141 SDWA',       receipt:'QAL-SR', color:'text-teal-400' },
    { std:'TSA Water Sector SD',        receipt:'FLW-CR', color:'text-cyan-400' },
    { std:'EPA LT2ESWTR Turbidity',     receipt:'QAL-SR', color:'text-teal-400' },
    { std:'IEC 62443 Alarm Integrity',  receipt:'ALM-AR', color:'text-amber-400' },
    { std:'AWIA Emergency Response',    receipt:'DSB-BR', color:'text-violet-400' },
    { std:'EPA SDWA Monitoring Rept.',  receipt:'AWI-CR', color:'text-sky-400' },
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

export default function WaterTreatment() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <section className="relative pt-32 pb-20 overflow-hidden">
        <HeroWaterGrid />
        <div className="relative z-10 text-center max-w-4xl mx-auto px-6">
          <motion.div variants={fade} initial="hidden" animate="show"
            className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/8 px-4 py-1.5 text-xs font-mono text-emerald-400 mb-6">
            <Droplets className="w-3.5 h-3.5 animate-pulse"/>FAM-WT · GP-#174–#179 · preparing
          </motion.div>
          <motion.h1 variants={fade} initial="hidden" animate="show" transition={{delay:0.08}}
            className="text-4xl sm:text-6xl font-bold tracking-tight mb-4">
            Water <span className="text-emerald-400">Treatment</span> CRTA Chain
          </motion.h1>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{delay:0.14}}
            className="text-base sm:text-lg font-semibold text-foreground/70 tracking-wide mb-2">
            <PcmRtos />-Sealed Dosing Cycles · Turbidity + pH Receipts · AWIA 2018 Compliance
          </motion.p>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{delay:0.22}}
            className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed">
            Every chemical dosing cycle sealed as a wear-epoch-rooted CRTA receipt — alarm before
            the water moves downstream, not after a shift change. The 2021 Oldsmar attack raised
            NaOH 100×. Detection was accidental and human. This chain makes it automatic.
          </motion.p>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{delay:0.28}}
            className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {['6 FAM-WT Inventions','AWIA 2018','EPA SDWA §1433','TSA Water Sector','Grid Domain Bridge'].map(label=>(
              <span key={label} className="inline-flex items-center gap-1.5 border border-emerald-500/40 rounded-full px-3 py-1 text-xs font-mono text-emerald-400 bg-emerald-500/6">
                <ShieldCheck className="w-3 h-3"/>{label}
              </span>
            ))}
          </motion.div>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{delay:0.34}}
            className="mt-8 max-w-2xl mx-auto rounded-xl border border-red-500/25 bg-red-500/5 p-5 text-left">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5"/>
              <div>
                <p className="text-sm font-semibold text-red-400 mb-1">Oldsmar, FL 2021 — NaOH raised 100×, detected by accident</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  An attacker raised sodium hydroxide from 111 ppm to 11,100 ppm via remote SCADA access.
                  An operator noticed and reversed it. The FAM-WT DOS-CR tag changes at the moment of the unauthorized
                  dosing change — detected before the water reaches the distribution system, not on a supervisor's monitor.
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <ComplianceTicker />
      <WaterDemo />

      <section className="max-w-5xl mx-auto px-6 py-12 border-t border-border/30">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/8 px-4 py-1.5 text-xs font-mono text-emerald-400 mb-4">
            <Zap className="w-3.5 h-3.5"/>FAM-WT — 6 water treatment chain innovations
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold"><PcmRtos /> Water Treatment Innovations</h2>
        </div>
        <motion.div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
          variants={{show:{transition:{staggerChildren:0.07}}}} initial="hidden" whileInView="show" viewport={{once:true,margin:'-60px'}}>
          {WT_INNOVATIONS.map(inv=>(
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
            Demo is browser-simulated — no live SCADA historian, treatment plant connection, or real water quality data.
            FAM-WT inventions GP-#174–#179 are in <span className="font-mono text-emerald-400">preparing</span> stage.
            The Oldsmar incident narrative is factually grounded (public record, February 2021).
            Production deployment requires server-side rtosPCM integration with the plant DCS/SCADA historian and
            online analytical instrumentation (turbidity, chlorine analyzers, flow meters).
          </p>
        </div>
      </section>

      <footer className="border-t border-border/30 mt-8 py-8 text-center text-xs text-muted-foreground/40 font-mono">
        Guardian Posse™ Water Treatment Chain · FAM-WT · GP-#174–#179 · AWIA 2018 · EPA SDWA · TSA Water Sector
      </footer>
    </div>
  );
}
