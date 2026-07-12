// ColoradoRiver.tsx
// PCM^rtos × Colorado River Water Accountability Chain
// FAM-CRW inventions GP-#210–#215 (preparing)
// Inspector viewpoint: Diversion accounting, shortage triggers, treaty salinity

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Header } from '@/components/Header';
import {
  Activity, GitMerge, ShieldCheck, Zap, Eye,
  Droplets, BarChart2, ArrowRight, AlertTriangle, Gauge, Waves, FlaskConical,
} from 'lucide-react';

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function mockTag(d: string): string {
  const h = djb2(d), h2 = djb2(d + '|cr');
  return h.toString(16).padStart(8,'0') + djb2(d+'ch').toString(16).padStart(4,'0') + '…' + h2.toString(16).slice(-4);
}
function sf(min: number, max: number, seed: string): number {
  return min + (djb2(seed) % 10000) / 10000 * (max - min);
}

function PcmRtos() {
  return <span>PCM<sup className="font-mono text-emerald-400 text-[0.55em] tracking-wider align-super">rtos</sup></span>;
}

const fade = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };

function HeroRiver() {
  const [phase, setPhase] = useState(0);
  const [level, setLevel] = useState(0.42);
  useEffect(() => {
    const id = setInterval(() => {
      setPhase(p => (p + 1) % 360);
      setLevel(l => Math.max(0.28, Math.min(0.65, l + (Math.random() - 0.502) * 0.002)));
    }, 40);
    return () => clearInterval(id);
  }, []);
  const W = 600, H = 140;
  const buildWave = (amp: number, freq: number, ph: number, yBase: number) => {
    const pts: string[] = [];
    for (let x = 0; x <= W; x += 3) {
      const t = (x / W) * Math.PI * 2 * freq + ph * Math.PI / 180;
      const y = yBase - Math.sin(t) * amp;
      pts.push(`${x},${y}`);
    }
    return 'M' + pts.join(' L') + ` L${W},${H} L0,${H} Z`;
  };
  const yBase = H * (1 - level);
  return (
    <>
      <div className="absolute inset-0 pointer-events-none opacity-18 overflow-hidden flex items-end justify-center">
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          <defs>
            <linearGradient id="riverGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgb(16,185,129)" stopOpacity="0.6"/>
              <stop offset="100%" stopColor="rgb(6,78,59)" stopOpacity="0.9"/>
            </linearGradient>
          </defs>
          <path d={buildWave(10, 3, phase, yBase + 4)} fill="rgba(52,211,153,0.3)"/>
          <path d={buildWave(7, 4.5, phase + 60, yBase + 8)} fill="url(#riverGrad)"/>
          <line x1="0" y1={yBase} x2={W} y2={yBase} stroke="rgb(52,211,153)" strokeWidth="0.5" opacity="0.5" strokeDasharray="4 4"/>
          <text x="8" y={yBase - 5} fontSize="8" fill="rgb(52,211,153)" opacity="0.7" fontFamily="monospace">
            {`${(level * 1200 + 900).toFixed(0)} ft elev`}
          </text>
        </svg>
      </div>
      <div className="absolute inset-0 pointer-events-none">
        {[0,1,2,3].map(n => (
          <motion.div key={n} className="absolute rounded-full border border-emerald-500/12"
            style={{ top:'50%', left:'50%', transform:'translate(-50%,-50%)' }}
            animate={{ width:['30px','800px'], height:['30px','800px'], opacity:[0.4,0] }}
            transition={{ duration:5.5, repeat:Infinity, delay:n*1.4, ease:'linear' }}/>
        ))}
      </div>
    </>
  );
}

const CRW_INNOVATIONS = [
  {
    id:'GP-#210', code:'DIV-CR', family:'FAM-CRW',
    title:'Diversion Gate CRTA Receipt',
    standard:'43 CFR Part 418 · State Prior Appropriation Law',
    desc:'Headgate position (%), flow meter reading (cfs), and cumulative diversion volume (acre-feet) sealed per measurement cycle as a wear-epoch-rooted CRTA receipt. Agricultural diverters account for 70–80% of Colorado River withdrawals. Most are measured by aging flow meters and self-reported monthly. When a junior rights holder takes more than their adjudicated right, senior holders downstream are short — and by the time the discrepancy appears in monthly reports, the water is gone and the river is lower for everyone. The DIV-CR is sealed at the headgate sensor, not at the report.',
    ext:'Extends rtosPCM FAM-T STC scan-cycle chain (GP-#93)',
    color:'text-emerald-400', border:'border-emerald-500/30', bg:'bg-emerald-500/6',
    icon:<Gauge className="w-5 h-5"/>,
  },
  {
    id:'GP-#211', code:'ELV-SR', family:'FAM-CRW',
    title:'Reservoir Elevation Sync Receipt',
    standard:'Bureau of Reclamation 2007 Interim Guidelines · 2019 DCP',
    desc:'Lake Mead or Lake Powell gauge reading, sensor calibration attestation epoch, and shortage trigger threshold state co-bound in a sync receipt per reading cycle. Tier 1 shortage triggers at 1,075 feet and cuts Arizona\'s Colorado River allocation by 512,000 acre-feet. Tier 2 at 1,050 feet adds another 200,000. The difference between 1,074.9 and 1,075.1 feet triggers a cascade of curtailment orders affecting 40 million people. The ELV-SR proves the gauge reading that triggered the shortage — hardware-rooted, before the USBR SCADA database entry.',
    ext:'Extends FAM-WT ELV sensor attestation pattern (GP-#178)',
    color:'text-blue-400', border:'border-blue-500/30', bg:'bg-blue-500/6',
    icon:<Waves className="w-5 h-5"/>,
  },
  {
    id:'GP-#212', code:'SAL-CR', family:'FAM-CRW',
    title:'Salinity Accountability CRTA Receipt',
    standard:'IBWC Minute 242 · 1944 Mexican Water Treaty · EPA CWA §303',
    desc:'Conductivity/TDS sensor reading (mg/L), flow rate (cfs), and cumulative salt load (tons/day) sealed per measurement cycle at the Northerly International Boundary station and Morelos Dam. The US pays Mexico financial compensation under IBWC Minute 242 when Colorado River water delivered at the border is too saline for crops. That compensation is calculated from these sensor readings. The SAL-CR makes the measurement that triggers binational financial obligations adversarially verifiable — at the sensor, before the IBWC database entry.',
    ext:'Extends FAM-WT SAL-CR salinity chain pattern (GP-#177)',
    color:'text-teal-400', border:'border-teal-500/30', bg:'bg-teal-500/6',
    icon:<FlaskConical className="w-5 h-5"/>,
  },
  {
    id:'GP-#213', code:'COM-AR', family:'FAM-CRW',
    title:'Compact Delivery Attestation Receipt',
    standard:'Colorado River Compact (1922) · Law of the River',
    desc:'State delivery volume, water rights priority verification, and compact compliance state sealed per accounting period as a wear-epoch-rooted attestation receipt. The 1922 Colorado River Compact allocated 7.5 million acre-feet per year to the Upper Basin and 7.5 MAF to the Lower Basin — based on measurements taken during an unusually wet period. The total allocation exceeds average annual flow. The COM-AR attests actual delivery quantities and rights priority per accounting period — the compact compliance record is hardware-rooted before it becomes a Bureau of Reclamation accounting entry.',
    ext:'Extends ZeroClaw GPC-CR cross-domain attestation (GP-#143)',
    color:'text-sky-400', border:'border-sky-500/30', bg:'bg-sky-500/6',
    icon:<BarChart2 className="w-5 h-5"/>,
  },
  {
    id:'GP-#214', code:'CRW-BR', family:'FAM-CRW',
    title:'Colorado River Water Bridge Receipt',
    standard:'Bureau of Reclamation 43 CFR Part 418 · DCP 2019',
    desc:'Bridges DIV + ELV + SAL + COM receipts into a unified compact compliance bridge receipt per accounting period. bridgeHash = sha256(divRoot ∥ elvRoot ∥ salRoot ∥ comRoot ∥ wearEpoch). One receipt — complete water accountability posture for a diversion reach and reservoir elevation period. The 2021 Tier 1 shortage declaration — the first in history — would have had this receipt at the gauge reading that crossed 1,075 feet.',
    ext:'Bridges FAM-CRW DIV + ELV + SAL + COM into one compact root',
    color:'text-indigo-400', border:'border-indigo-500/30', bg:'bg-indigo-500/6',
    icon:<GitMerge className="w-5 h-5"/>,
  },
  {
    id:'GP-#215', code:'EPA-WR', family:'FAM-CRW',
    title:'EPA / Treaty Water Quality Receipt',
    standard:'EPA CWA §303 · IBWC Minute 242 · 1944 Mexican Water Treaty',
    desc:'Cross-maps Colorado River water quality measurements to EPA Clean Water Act §303 water quality standards, IBWC Minute 242 salinity obligations, and the 1944 Mexican Water Treaty delivery requirements. The EPA-WR makes the measurement chain that governs binational treaty compliance and domestic water quality standards hardware-rooted and adversarially verifiable. Bridges FAM-CRW into the GPC-CR cross-domain root alongside FAM-MT and FAM-WT water integrity chains.',
    ext:'Bridges FAM-CRW into GPC-CR cross-domain root (GP-#143)',
    color:'text-violet-400', border:'border-violet-500/30', bg:'bg-violet-500/6',
    icon:<ShieldCheck className="w-5 h-5"/>,
  },
];

type ShortageState = 'NORMAL' | 'WATCH' | 'TIER-1' | 'TIER-2' | 'TIER-3';
const SH_CLS: Record<ShortageState,string> = {
  NORMAL:'text-emerald-400', WATCH:'text-amber-400', 'TIER-1':'text-orange-400', 'TIER-2':'text-red-400', 'TIER-3':'text-red-400',
};

interface WaterTick {
  tick: number;
  divFlow: number;
  divPct: number;
  cumAcreFt: number;
  exceedingRight: boolean;
  meadElevFt: number;
  shortageState: ShortageState;
  salMgL: number;
  salAlarm: boolean;
  divTag: string;
  crwTag: string;
  verdict: 'VERIFIED' | 'REJECTED';
}

function buildWaterTick(tick: number): WaterTick {
  const SH_STATES: ShortageState[] = ['NORMAL','NORMAL','WATCH','TIER-1','TIER-2','TIER-3'];
  const divFlow = Math.round(sf(180, 850, `df-${tick}`));
  const divPct = sf(0.6, 1.25, `dp-${tick}`);
  const exceedingRight = divPct > 1.05;
  const cumAcreFt = Math.round(sf(800, 14000, `ca-${tick}`));
  const meadElevFt = sf(1045, 1090, `me-${tick}`);
  const shortageState: ShortageState = meadElevFt < 1025 ? 'TIER-3' : meadElevFt < 1050 ? 'TIER-2' :
    meadElevFt < 1075 ? 'TIER-1' : meadElevFt < 1083 ? 'WATCH' : 'NORMAL';
  const salMgL = Math.round(sf(620, 1050, `sl-${tick}`));
  const salAlarm = salMgL > 879;
  const divTag = mockTag(`DIV-${tick}-${divFlow}-${divPct.toFixed(3)}`);
  const crwTag = mockTag(`CRW-${tick}-${divTag}-${meadElevFt.toFixed(2)}`);
  const alarm = exceedingRight || salAlarm || shortageState !== 'NORMAL';
  const verdict: WaterTick['verdict'] = alarm && djb2(`vt-${tick}`) % 3 === 0 ? 'REJECTED' : 'VERIFIED';
  return { tick, divFlow, divPct, cumAcreFt, exceedingRight, meadElevFt, shortageState, salMgL, salAlarm, divTag, crwTag, verdict };
}

function ColoradoDemo() {
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  const [history, setHistory] = useState<WaterTick[]>([]);
  const tickRef = useRef(0);
  const runTick = useCallback(() => { const t = ++tickRef.current; setTick(t); setHistory(prev => [buildWaterTick(t), ...prev].slice(0, 16)); }, []);
  useEffect(() => { runTick(); if (!running) return; const id = setInterval(runTick, 1500); return () => clearInterval(id); }, [running, runTick]);
  const latest = history[0];

  return (
    <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/8 px-3 py-1 text-xs font-mono text-emerald-400 mb-2">
            <Activity className="w-3 h-3 animate-pulse"/>DIV-CR · ELV-SR · SAL-CR · COM-AR · browser-simulated
          </div>
          <h2 className="text-xl font-bold">Colorado River Gate — Water Accountability Demo</h2>
          <p className="text-xs text-muted-foreground mt-1">Diversion flow · Lake Mead elevation · salinity · shortage state · CRW-BR receipt per cycle</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground/50">tick #{tick}</span>
          <button onClick={() => setRunning(v => !v)} className={`text-xs font-mono border rounded px-3 py-1.5 transition-colors ${running ? 'border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10' : 'border-border text-muted-foreground'}`}>
            {running ? '⏸ PAUSE' : '▶ RUN'}
          </button>
        </div>
      </div>

      {latest && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          {[
            { label:'Diversion', value:`${latest.divFlow} cfs`, cls:latest.exceedingRight ? 'text-red-400 font-bold' : 'text-emerald-400', sub:`${(latest.divPct*100).toFixed(0)}% of right · ${latest.cumAcreFt.toLocaleString()} ac-ft`, alarm:latest.exceedingRight },
            { label:'Mead Elevation', value:`${latest.meadElevFt.toFixed(2)} ft`, cls:SH_CLS[latest.shortageState], sub:`Shortage: ${latest.shortageState}`, alarm:latest.shortageState !== 'NORMAL' },
            { label:'Salinity', value:`${latest.salMgL} mg/L`, cls:latest.salAlarm ? 'text-amber-400 font-bold' : 'text-teal-400', sub:'Limit 879 mg/L (Minute 242)', alarm:latest.salAlarm },
            { label:'Rights Excess', value:latest.exceedingRight ? 'DETECTED' : 'NONE', cls:latest.exceedingRight ? 'text-red-400 font-bold' : 'text-emerald-400', sub:'Prior appropriation', alarm:latest.exceedingRight },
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
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/4 p-5 mb-5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest">CRW-BR Receipt — Bureau of Reclamation Inspector View</p>
            <span className={`text-[10px] font-mono border rounded px-2 py-0.5 ${latest.verdict === 'VERIFIED' ? 'text-emerald-400 border-emerald-500/30' : 'text-red-400 border-red-500/30'}`}>{latest.verdict}</span>
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[11px] font-mono">
            {[
              { k:'divTag', v:latest.divTag, cls:'text-emerald-400' },
              { k:'crwTag', v:latest.crwTag, cls:'text-indigo-400' },
              { k:'receipt', v:'CRW-BR · FAM-CRW · GP-#214', cls:'text-violet-400' },
              { k:'standard', v:'Colorado River Compact 1922 · DCP 2019', cls:'' },
              { k:'meadElev', v:`${latest.meadElevFt.toFixed(2)} ft`, cls:SH_CLS[latest.shortageState] },
              { k:'rightExcess', v:latest.exceedingRight ? 'YES — CHAIN DIVERGENCE' : 'none', cls:latest.exceedingRight ? 'text-red-400 font-bold' : '' },
            ].map(({ k, v, cls }) => (
              <div key={k} className="flex justify-between gap-2"><span className="opacity-50 shrink-0">{k}</span><span className={`truncate ${cls}`}>{v}</span></div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border/40 bg-background/50 overflow-hidden">
        <div className="px-4 py-2 border-b border-border/40 flex items-center justify-between">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/60">CRW-BR chain log — compact compliance per cycle</span>
          <span className="text-[10px] font-mono text-muted-foreground/40">DIV+ELV+SAL+COM · CRTA per accounting cycle</span>
        </div>
        <div className="max-h-48 overflow-y-auto">
          <AnimatePresence initial={false}>
            {history.map((m, i) => (
              <motion.div key={m.tick} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25 }}
                className={`flex items-center gap-3 px-4 py-2 text-[11px] font-mono border-b border-border/20 last:border-0 ${i === 0 ? 'bg-emerald-500/4' : ''}`}>
                <span className="text-muted-foreground/40 shrink-0">#{m.tick.toString().padStart(4, '0')}</span>
                <span className={`shrink-0 px-1.5 py-px rounded border text-[10px] ${m.verdict === 'VERIFIED' ? 'text-emerald-400 border-emerald-500/30' : 'text-red-400 border-red-500/30'}`}>{m.verdict}</span>
                <span className={`shrink-0 ${SH_CLS[m.shortageState]}`}>{m.shortageState}</span>
                <span className={`shrink-0 ${m.exceedingRight ? 'text-red-400 font-bold' : 'text-emerald-400'}`}>{m.exceedingRight ? 'EXCESS!' : `${m.divFlow}cfs`}</span>
                <span className={`shrink-0 ${m.salAlarm ? 'text-amber-400' : 'text-teal-400'}`}>{m.salMgL}mg/L</span>
                <span className="text-emerald-400/70 truncate">{m.crwTag}</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

const COMPLIANCE_ROWS = [
  { std:'43 CFR Part 418', clause:'Water delivery & diversion records', pcm:'DIV-CR', id:'GP-#210', color:'text-emerald-400' },
  { std:'Prior Appropriation Doctrine', clause:'Water rights priority', pcm:'DIV-CR', id:'GP-#210', color:'text-emerald-400' },
  { std:'USBR 2007 Interim Guidelines', clause:'Shortage trigger framework', pcm:'ELV-SR', id:'GP-#211', color:'text-blue-400' },
  { std:'Drought Contingency Plan 2019', clause:'Tier 1/2/3 shortage triggers', pcm:'ELV-SR', id:'GP-#211', color:'text-blue-400' },
  { std:'IBWC Minute 242', clause:'Salinity compensation obligations', pcm:'SAL-CR', id:'GP-#212', color:'text-teal-400' },
  { std:'1944 Mexican Water Treaty', clause:'Delivery quality requirements', pcm:'SAL-CR', id:'GP-#212', color:'text-teal-400' },
  { std:'Colorado River Compact 1922', clause:'Basin delivery obligations', pcm:'COM-AR', id:'GP-#213', color:'text-sky-400' },
  { std:'USBR 43 CFR Part 418', clause:'Compact compliance accounting', pcm:'CRW-BR', id:'GP-#214', color:'text-indigo-400' },
  { std:'EPA CWA §303', clause:'Water quality standards', pcm:'EPA-WR', id:'GP-#215', color:'text-violet-400' },
];

const CHAIN_BRIDGES = [
  { from:'FAM-CRW DIV + ELV + SAL + COM', to:'CRW-BR · GP-#214', desc:'Four water accountability receipt families fused into a unified Compact Compliance Bridge Receipt per accounting period. The 2021 Tier 1 shortage declaration — the first in Colorado River history — would have had this receipt at the gauge reading that crossed 1,075 feet. Bureau of Reclamation gets hardware-rooted evidence for shortage triggers, not a database entry written after the reading.', color:'border-indigo-500/30 text-indigo-400' },
  { from:'FAM-CRW SAL-CR + FAM-WT DOS-CR', to:'Water Quality Cross-Domain Root', desc:'Colorado River treaty salinity receipts and municipal water treatment dosing receipts share the same chemical measurement sealing pattern. Agricultural return flow salinity, treatment plant dosing response, and border delivery quality all bridge into one water quality chain under the GPC-CR cross-domain root.', color:'border-teal-500/30 text-teal-400' },
  { from:'FAM-CRW EPA-WR #215 + FAM-MT + FAM-WT', to:'GPC-CR Cross-Domain Water Root', desc:'Colorado River compact compliance, maritime MARPOL environmental discharge, and water treatment chain all bridge into the GPC-CR. A regulatory inspector examining water integrity across inland, coastal, and treatment domains gets hardware-rooted evidence from the same chain architecture — one Guardian Posse cross-domain root per wear epoch.', color:'border-emerald-500/30 text-emerald-400' },
];

function ComplianceTicker() {
  const items = [
    { std:'Colorado River Compact 1922', receipt:'COM-AR', color:'text-sky-400' },
    { std:'43 CFR Part 418 Diversion', receipt:'DIV-CR', color:'text-emerald-400' },
    { std:'USBR DCP 2019 Shortage Tiers', receipt:'ELV-SR', color:'text-blue-400' },
    { std:'IBWC Minute 242 Salinity', receipt:'SAL-CR', color:'text-teal-400' },
    { std:'1944 Mexican Water Treaty', receipt:'SAL-CR', color:'text-teal-400' },
    { std:'Prior Appropriation Doctrine', receipt:'DIV-CR', color:'text-emerald-400' },
    { std:'EPA Clean Water Act §303', receipt:'EPA-WR', color:'text-violet-400' },
    { std:'USBR 2007 Interim Guidelines', receipt:'ELV-SR', color:'text-blue-400' },
  ];
  const all = [...items, ...items];
  return (
    <div className="overflow-hidden border-t border-b border-border/30 bg-muted/4 py-3 my-6 relative">
      <div className="absolute left-0 top-0 bottom-0 w-12 bg-gradient-to-r from-background to-transparent z-10 pointer-events-none"/>
      <div className="absolute right-0 top-0 bottom-0 w-12 bg-gradient-to-l from-background to-transparent z-10 pointer-events-none"/>
      <motion.div className="flex gap-6 w-max" animate={{ x: ['0%', '-50%'] }} transition={{ duration: 30, repeat: Infinity, ease: 'linear' }}>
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

export default function ColoradoRiver() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <section className="relative pt-32 pb-20 overflow-hidden">
        <HeroRiver />
        <div className="relative z-10 text-center max-w-4xl mx-auto px-6">
          <motion.div variants={fade} initial="hidden" animate="show"
            className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/8 px-4 py-1.5 text-xs font-mono text-emerald-400 mb-6">
            <Droplets className="w-3.5 h-3.5 animate-pulse"/>FAM-CRW · GP-#210–#215 · preparing
          </motion.div>
          <motion.h1 variants={fade} initial="hidden" animate="show" transition={{ delay: 0.08 }}
            className="text-4xl sm:text-6xl font-bold tracking-tight mb-4">
            Colorado River <span className="text-emerald-400">Water</span> Accountability Chain
          </motion.h1>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{ delay: 0.14 }}
            className="text-base sm:text-lg font-semibold text-foreground/70 tracking-wide mb-2">
            <PcmRtos />-Sealed Diversion Gates · Shortage Trigger Integrity · Treaty Salinity Receipts
          </motion.p>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{ delay: 0.22 }}
            className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed">
            The Colorado River supplies water to 40 million people across 7 states and Mexico.
            Agricultural diverters self-report. Shortage triggers depend on a single gauge reading.
            Treaty salinity obligations are calculated from sensors with no chain-of-custody.
            The water is already gone before the discrepancy appears in a monthly report.
            The chain is sealed at the headgate — before the report.
          </motion.p>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ delay: 0.28 }}
            className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {['6 FAM-CRW Inventions', 'Colorado River Compact', 'IBWC Minute 242', 'Bureau of Reclamation', '40 Million People'].map(label => (
              <span key={label} className="inline-flex items-center gap-1.5 border border-emerald-500/40 rounded-full px-3 py-1 text-xs font-mono text-emerald-400 bg-emerald-500/6">
                <ShieldCheck className="w-3 h-3"/>{label}
              </span>
            ))}
          </motion.div>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ delay: 0.34 }}
            className="mt-8 max-w-2xl mx-auto rounded-xl border border-blue-500/25 bg-blue-500/5 p-5 text-left">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-blue-400 shrink-0 mt-0.5"/>
              <div>
                <p className="text-sm font-semibold text-blue-400 mb-1">2021 — First Tier 1 shortage declaration in Colorado River history</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Lake Mead dropped below 1,075 feet for the first time since the reservoir filled in the 1930s,
                  triggering the first-ever Tier 1 shortage declaration under the 2007 Interim Guidelines.
                  Arizona's allocation was cut by 512,000 acre-feet — water for over a million households.
                  The shortage trigger was a gauge reading. The FAM-CRW ELV-SR makes that reading
                  hardware-rooted and adversarially verifiable before it becomes a Bureau of Reclamation
                  database entry that changes policy for 40 million people.
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <ComplianceTicker />
      <ColoradoDemo />

      <section className="max-w-5xl mx-auto px-6 py-12 border-t border-border/30">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/8 px-4 py-1.5 text-xs font-mono text-emerald-400 mb-4">
            <Zap className="w-3.5 h-3.5"/>FAM-CRW — 6 Colorado River water accountability innovations
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold"><PcmRtos /> Colorado River Innovations</h2>
        </div>
        <motion.div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
          variants={{ show: { transition: { staggerChildren: 0.07 } } }} initial="hidden" whileInView="show" viewport={{ once: true, margin: '-60px' }}>
          {CRW_INNOVATIONS.map(inv => (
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
            <div key={i} className={`grid grid-cols-12 px-4 py-2.5 text-[11px] border-b border-border/20 last:border-0 ${i % 2 === 0 ? 'bg-muted/3' : ''}`}>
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
            Demo is browser-simulated — no live Bureau of Reclamation gauge data, USGS sensor connection, or real diversion records.
            FAM-CRW inventions GP-#210–#215 are in <span className="font-mono text-emerald-400">preparing</span> stage.
            The 2021 Tier 1 shortage declaration, IBWC Minute 242, and the 1922 Colorado River Compact are documented public records.
            Production deployment requires integration with USBR SCADA telemetry, USGS streamgaging networks,
            and state water rights administration systems at or before the data entry stage.
          </p>
        </div>
      </section>

      <footer className="border-t border-border/30 mt-8 py-8 text-center text-xs text-muted-foreground/40 font-mono">
        Guardian Posse™ Colorado River Chain · FAM-CRW · GP-#210–#215 · Colorado River Compact 1922 · IBWC Minute 242 · EPA CWA §303
      </footer>
    </div>
  );
}
