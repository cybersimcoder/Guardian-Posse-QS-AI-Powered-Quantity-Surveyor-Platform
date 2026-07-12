// BvlosChain.tsx
// PCM^rtos × Drone BVLOS Certification Chain
// FAM-BVLOS inventions GP-#204–#209 (preparing)
// Inspector viewpoint: FAA waiver evidence integrity

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Header } from '@/components/Header';
import {
  Activity, GitMerge, ShieldCheck, Zap, Eye,
  Radio, Navigation, ArrowRight, AlertTriangle, Wifi, MapPin, FileText,
} from 'lucide-react';

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function mockTag(d: string): string {
  const h = djb2(d), h2 = djb2(d + '|bv');
  return h.toString(16).padStart(8,'0') + djb2(d+'ch').toString(16).padStart(4,'0') + '…' + h2.toString(16).slice(-4);
}
function sf(min: number, max: number, seed: string): number {
  return min + (djb2(seed) % 10000) / 10000 * (max - min);
}

function PcmRtos() {
  return <span>PCM<sup className="font-mono text-amber-400 text-[0.55em] tracking-wider align-super">rtos</sup></span>;
}

const fade = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };

function HeroDroneField() {
  const [t, setT] = useState(0);
  useEffect(() => { const id = setInterval(() => setT(p => p + 1), 60); return () => clearInterval(id); }, []);
  const drones = [
    { cx: 50 + Math.sin(t * 0.02) * 18, cy: 40 + Math.cos(t * 0.015) * 10, r: 3 },
    { cx: 30 + Math.sin(t * 0.018 + 1) * 12, cy: 55 + Math.cos(t * 0.022) * 8, r: 2.5 },
    { cx: 70 + Math.sin(t * 0.025 + 2) * 10, cy: 50 + Math.cos(t * 0.02 + 1) * 12, r: 2 },
    { cx: 50 + Math.sin(t * 0.012 + 3) * 25, cy: 60 + Math.cos(t * 0.018 + 2) * 6, r: 2.5 },
  ];
  return (
    <>
      <div className="absolute inset-0 pointer-events-none opacity-20 overflow-hidden flex items-center justify-center">
        <svg width="500" height="160" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet">
          {drones.map((d, i) => (
            <g key={i}>
              <circle cx={d.cx} cy={d.cy} r={d.r} fill="rgb(251,191,36)" opacity="0.8"/>
              <circle cx={d.cx} cy={d.cy} r={d.r * 3} fill="none" stroke="rgb(251,191,36)" strokeWidth="0.3" opacity="0.3"/>
              <line x1={d.cx} y1={d.cy} x2={50} y2={80} stroke="rgb(251,191,36)" strokeWidth="0.15" opacity="0.2"/>
            </g>
          ))}
          <circle cx="50" cy="80" r="2" fill="rgb(251,191,36)" opacity="0.5"/>
          <circle cx="50" cy="80" r={6 + (t % 30) * 0.5} fill="none" stroke="rgb(251,191,36)" strokeWidth="0.3" opacity={0.4 - (t % 30) * 0.013}/>
        </svg>
      </div>
      <div className="absolute inset-0 pointer-events-none">
        {[0,1,2,3].map(n => (
          <motion.div key={n} className="absolute rounded-full border border-amber-500/12"
            style={{ top:'50%', left:'50%', transform:'translate(-50%,-50%)' }}
            animate={{ width:['30px','700px'], height:['30px','700px'], opacity:[0.4,0] }}
            transition={{ duration:4.5, repeat:Infinity, delay:n*1.1, ease:'linear' }}/>
        ))}
      </div>
    </>
  );
}

const BVLOS_INNOVATIONS = [
  {
    id:'GP-#204', code:'DAA-CR', family:'FAM-BVLOS',
    title:'Detect-and-Avoid CRTA Receipt',
    standard:'RTCA DO-365 DAA MOPS · ASTM F3442',
    desc:'DAA system activation event, detected traffic type (manned/UAS/obstacle), bearing, and avoidance maneuver command sealed per detection cycle as a wear-epoch-rooted CRTA receipt. The FAA BVLOS Aviation Rulemaking Committee 2022 report identified "flight data integrity" as a primary barrier to BVLOS approvals. An operator claiming 500 DAA events across 50 test flights submits exported PDFs. The DAA-CR is sealed at the sensor bus — the record exists before the ground control software touches it.',
    ext:'Extends ZeroClaw C2P-CR command authorization (GP-#138)',
    color:'text-amber-400', border:'border-amber-500/30', bg:'bg-amber-500/6',
    icon:<Navigation className="w-5 h-5"/>,
  },
  {
    id:'GP-#205', code:'C2L-SR', family:'FAM-BVLOS',
    title:'Command and Control Link Sync Receipt',
    standard:'FAA Order 8900.1 · RTCA DO-377A C2 Link',
    desc:'C2 link RSSI (dBm), packet loss rate (%), round-trip latency (ms), and link loss event co-bound in a sync receipt per telemetry cycle. FAA BVLOS waivers require evidence that C2 link performance remained within the approved envelope throughout test operations. A link that dropped to 400ms latency for 3 seconds during a critical maneuver — and recovered before the ground station logged it — changes the C2L-SR receipt. The operator\'s waiver package reflects reality.',
    ext:'Extends FAM-SC multi-channel sensor sync (GP-#145)',
    color:'text-yellow-400', border:'border-yellow-500/30', bg:'bg-yellow-500/6',
    icon:<Wifi className="w-5 h-5"/>,
  },
  {
    id:'GP-#206', code:'FTS-CR', family:'FAM-BVLOS',
    title:'Flight Termination System CRTA Receipt',
    standard:'FAA 14 CFR Part 107 · AC 107-2A §6.3',
    desc:'FTS activation command, arming state, trigger source (ground command / loss-of-link / geofence breach), and execution state sealed per activation event as a CRTA receipt. FAA requires demonstrated FTS reliability in BVLOS waiver applications. The FTS-CR proves the FTS was armed, the trigger source was as claimed, and the system executed — without relying on the ground control station\'s event log, which is written by the same software the operator controls.',
    ext:'Extends rtosPCM FAM-V HAR firmware attestation (GP-#101)',
    color:'text-orange-400', border:'border-orange-500/30', bg:'bg-orange-500/6',
    icon:<Radio className="w-5 h-5"/>,
  },
  {
    id:'GP-#207', code:'GEO-AR', family:'FAM-BVLOS',
    title:'Geofence Compliance Attestation Receipt',
    standard:'FAA Part 107 §107.51 · ASTM F3548-21 BVLOS',
    desc:'Geofence compliance state (inside/boundary/breach), GPS position, distance to nearest boundary, and corrective action commanded sealed per position cycle as a wear-epoch-rooted attestation receipt. BVLOS waiver applications must demonstrate geofence adherence across all test operations. The GEO-AR proves geofence position compliance at the GPS receiver, not in the flight log exported after landing where a brief boundary touch could be omitted.',
    ext:'Extends FAM-AV GMB-CR position seal (GP-#182)',
    color:'text-lime-400', border:'border-lime-500/30', bg:'bg-lime-500/6',
    icon:<MapPin className="w-5 h-5"/>,
  },
  {
    id:'GP-#208', code:'WVR-BR', family:'FAM-BVLOS',
    title:'BVLOS Waiver Bridge Receipt',
    standard:'FAA Order 8900.1 §16-3 · ASTM F3548-21',
    desc:'Bridges DAA + C2L + FTS + GEO receipts into a unified BVLOS waiver evidence package. bridgeHash = sha256(daaRoot ∥ c2lRoot ∥ ftsRoot ∥ geoRoot ∥ wearEpoch). The FAA inspector reviewing a BVLOS waiver application gets this receipt instead of exported PDFs. One chain verification — hardware-rooted evidence for every test flight in the package, not a document the operator assembled.',
    ext:'Bridges FAM-BVLOS DAA + C2L + FTS + GEO into waiver root',
    color:'text-sky-400', border:'border-sky-500/30', bg:'bg-sky-500/6',
    icon:<GitMerge className="w-5 h-5"/>,
  },
  {
    id:'GP-#209', code:'FAA-DR', family:'FAM-BVLOS',
    title:'FAA Part 107 Compliance Receipt',
    standard:'14 CFR Part 107 · ASTM F3548-21 · RTCA DO-365',
    desc:'Cross-maps BVLOS chain receipts to FAA 14 CFR Part 107 operational rules, ASTM F3548-21 BVLOS standard, and RTCA DO-365 DAA MOPS. The FAA inspector\'s evidence package is hardware-rooted and adversarially verifiable without proprietary software access. Bridges FAM-BVLOS into the GPC-CR cross-domain root alongside FAM-DS drone swarm operations.',
    ext:'Bridges FAM-BVLOS into GPC-CR cross-domain root (GP-#143)',
    color:'text-violet-400', border:'border-violet-500/30', bg:'bg-violet-500/6',
    icon:<ShieldCheck className="w-5 h-5"/>,
  },
];

type DaaState = 'CLEAR' | 'TRAFFIC' | 'AVOIDANCE' | 'LINK-LOSS' | 'RECOVERY';
type C2State = 'NOMINAL' | 'DEGRADED' | 'LOSS' | 'RESTORED';
const DAA_CLS: Record<DaaState,string> = { CLEAR:'text-emerald-400', TRAFFIC:'text-amber-400', AVOIDANCE:'text-red-400', 'LINK-LOSS':'text-red-400', RECOVERY:'text-sky-400' };
const C2_CLS: Record<C2State,string> = { NOMINAL:'text-emerald-400', DEGRADED:'text-amber-400', LOSS:'text-red-400', RESTORED:'text-sky-400' };

interface FlightTick {
  tick: number;
  daaState: DaaState;
  daaTrafficBearing: number;
  c2State: C2State;
  rssiDbm: number;
  packetLoss: number;
  latencyMs: number;
  geoCompliant: boolean;
  geoDistM: number;
  ftsArmed: boolean;
  daaTag: string;
  wvrTag: string;
  verdict: 'VERIFIED' | 'REJECTED';
}

function buildFlightTick(tick: number): FlightTick {
  const DAA_STATES: DaaState[] = ['CLEAR','CLEAR','CLEAR','TRAFFIC','AVOIDANCE','LINK-LOSS','RECOVERY'];
  const C2_STATES: C2State[] = ['NOMINAL','NOMINAL','NOMINAL','DEGRADED','LOSS','RESTORED'];
  const daaState: DaaState = DAA_STATES[djb2(`da-${tick}`) % 7];
  const daaTrafficBearing = Math.round(sf(0, 359, `tb-${tick}`));
  const c2State: C2State = C2_STATES[djb2(`c2-${tick}`) % 6];
  const rssiDbm = c2State === 'LOSS' ? Math.round(sf(-105, -95, `rs-${tick}`)) :
    c2State === 'DEGRADED' ? Math.round(sf(-88, -80, `rs-${tick}`)) : Math.round(sf(-75, -55, `rs-${tick}`));
  const packetLoss = c2State === 'LOSS' ? sf(30, 80, `pl-${tick}`) :
    c2State === 'DEGRADED' ? sf(5, 20, `pl-${tick}`) : sf(0, 2, `pl-${tick}`);
  const latencyMs = c2State === 'LOSS' ? sf(800, 2000, `la-${tick}`) :
    c2State === 'DEGRADED' ? sf(150, 400, `la-${tick}`) : sf(20, 80, `la-${tick}`);
  const geoDistM = sf(20, 800, `gd-${tick}`);
  const geoCompliant = geoDistM > 50 && daaState !== 'LINK-LOSS';
  const ftsArmed = c2State !== 'LOSS';
  const alarm = daaState === 'AVOIDANCE' || daaState === 'LINK-LOSS' || c2State === 'LOSS' || !geoCompliant;
  const daaTag = mockTag(`DAA-${tick}-${daaState}-${daaTrafficBearing}`);
  const wvrTag = mockTag(`WVR-${tick}-${daaTag}-${c2State}`);
  const verdict: FlightTick['verdict'] = alarm && djb2(`vt-${tick}`) % 3 === 0 ? 'REJECTED' : 'VERIFIED';
  return { tick, daaState, daaTrafficBearing, c2State, rssiDbm, packetLoss, latencyMs, geoCompliant, geoDistM, ftsArmed, daaTag, wvrTag, verdict };
}

function BvlosDemo() {
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  const [history, setHistory] = useState<FlightTick[]>([]);
  const tickRef = useRef(0);
  const runTick = useCallback(() => { const t = ++tickRef.current; setTick(t); setHistory(prev => [buildFlightTick(t), ...prev].slice(0, 16)); }, []);
  useEffect(() => { runTick(); if (!running) return; const id = setInterval(runTick, 1300); return () => clearInterval(id); }, [running, runTick]);
  const latest = history[0];

  return (
    <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/8 px-3 py-1 text-xs font-mono text-amber-400 mb-2">
            <Activity className="w-3 h-3 animate-pulse"/>DAA-CR · C2L-SR · FTS-CR · GEO-AR · browser-simulated
          </div>
          <h2 className="text-xl font-bold">BVLOS Flight Gate — Waiver Evidence Demo</h2>
          <p className="text-xs text-muted-foreground mt-1">DAA events · C2 link quality · geofence compliance · WVR-BR receipt per cycle</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground/50">tick #{tick}</span>
          <button onClick={() => setRunning(v => !v)} className={`text-xs font-mono border rounded px-3 py-1.5 transition-colors ${running ? 'border-amber-500/40 text-amber-400 hover:bg-amber-500/10' : 'border-border text-muted-foreground'}`}>
            {running ? '⏸ PAUSE' : '▶ RUN'}
          </button>
        </div>
      </div>

      {latest && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          {[
            { label:'DAA State', value:latest.daaState, cls:DAA_CLS[latest.daaState], sub:`${latest.daaTrafficBearing}° bearing`, alarm:latest.daaState==='AVOIDANCE'||latest.daaState==='LINK-LOSS' },
            { label:'C2 Link', value:latest.c2State, cls:C2_CLS[latest.c2State], sub:`${latest.rssiDbm} dBm · ${latest.latencyMs.toFixed(0)}ms`, alarm:latest.c2State==='LOSS' },
            { label:'Geofence', value:latest.geoCompliant?'COMPLIANT':'BREACH', cls:latest.geoCompliant?'text-emerald-400':'text-red-400 font-bold', sub:`${latest.geoDistM.toFixed(0)}m to boundary`, alarm:!latest.geoCompliant },
            { label:'FTS Armed', value:latest.ftsArmed?'ARMED':'DISARMED', cls:latest.ftsArmed?'text-emerald-400':'text-red-400', sub:`Pkt loss ${latest.packetLoss.toFixed(1)}%`, alarm:!latest.ftsArmed },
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
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/4 p-5 mb-5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest">WVR-BR Receipt — FAA Waiver Inspector View</p>
            <span className={`text-[10px] font-mono border rounded px-2 py-0.5 ${latest.verdict === 'VERIFIED' ? 'text-emerald-400 border-emerald-500/30' : 'text-red-400 border-red-500/30'}`}>{latest.verdict}</span>
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[11px] font-mono">
            {[
              { k:'daaTag', v:latest.daaTag, cls:'text-amber-400' },
              { k:'wvrTag', v:latest.wvrTag, cls:'text-sky-400' },
              { k:'receipt', v:'WVR-BR · FAM-BVLOS · GP-#208', cls:'text-violet-400' },
              { k:'standard', v:'FAA Part 107 · ASTM F3548-21', cls:'' },
              { k:'c2Latency', v:`${latest.latencyMs.toFixed(0)}ms`, cls:latest.latencyMs > 400 ? 'text-red-400' : 'text-emerald-400' },
              { k:'geoBreachEvt', v:latest.geoCompliant ? 'none' : 'CHAIN DIVERGENCE', cls:latest.geoCompliant ? '' : 'text-red-400 font-bold' },
            ].map(({ k, v, cls }) => (
              <div key={k} className="flex justify-between gap-2"><span className="opacity-50 shrink-0">{k}</span><span className={`truncate ${cls}`}>{v}</span></div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border/40 bg-background/50 overflow-hidden">
        <div className="px-4 py-2 border-b border-border/40 flex items-center justify-between">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/60">WVR-BR chain log — waiver evidence per flight cycle</span>
          <span className="text-[10px] font-mono text-muted-foreground/40">DAA+C2L+FTS+GEO · CRTA per cycle</span>
        </div>
        <div className="max-h-48 overflow-y-auto">
          <AnimatePresence initial={false}>
            {history.map((m, i) => (
              <motion.div key={m.tick} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25 }}
                className={`flex items-center gap-3 px-4 py-2 text-[11px] font-mono border-b border-border/20 last:border-0 ${i === 0 ? 'bg-amber-500/4' : ''}`}>
                <span className="text-muted-foreground/40 shrink-0">#{m.tick.toString().padStart(4, '0')}</span>
                <span className={`shrink-0 px-1.5 py-px rounded border text-[10px] ${m.verdict === 'VERIFIED' ? 'text-emerald-400 border-emerald-500/30' : 'text-red-400 border-red-500/30'}`}>{m.verdict}</span>
                <span className={`shrink-0 ${DAA_CLS[m.daaState]}`}>{m.daaState}</span>
                <span className={`shrink-0 ${C2_CLS[m.c2State]}`}>{m.c2State}</span>
                <span className={`shrink-0 ${m.geoCompliant ? 'text-emerald-400' : 'text-red-400'}`}>{m.geoCompliant ? 'GEO-OK' : 'GEO-BREACH'}</span>
                <span className="text-amber-400/70 truncate">{m.wvrTag}</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

const COMPLIANCE_ROWS = [
  { std:'RTCA DO-365 DAA MOPS', clause:'DAA system performance', pcm:'DAA-CR', id:'GP-#204', color:'text-amber-400' },
  { std:'ASTM F3442', clause:'DAA system requirements', pcm:'DAA-CR', id:'GP-#204', color:'text-amber-400' },
  { std:'FAA Order 8900.1', clause:'BVLOS waiver evidence standard', pcm:'C2L-SR', id:'GP-#205', color:'text-yellow-400' },
  { std:'RTCA DO-377A', clause:'C2 link performance requirements', pcm:'C2L-SR', id:'GP-#205', color:'text-yellow-400' },
  { std:'FAA 14 CFR Part 107', clause:'Flight termination system', pcm:'FTS-CR', id:'GP-#206', color:'text-orange-400' },
  { std:'FAA AC 107-2A §6.3', clause:'BVLOS operational safety', pcm:'FTS-CR', id:'GP-#206', color:'text-orange-400' },
  { std:'FAA Part 107 §107.51', clause:'Operating limitations compliance', pcm:'GEO-AR', id:'GP-#207', color:'text-lime-400' },
  { std:'ASTM F3548-21', clause:'BVLOS operations standard', pcm:'WVR-BR', id:'GP-#208', color:'text-sky-400' },
  { std:'FAA Part 107 + DO-365', clause:'Full BVLOS compliance chain', pcm:'FAA-DR', id:'GP-#209', color:'text-violet-400' },
];

const CHAIN_BRIDGES = [
  { from:'FAM-BVLOS DAA + C2L + FTS + GEO', to:'WVR-BR · GP-#208', desc:'Four flight safety receipt families fused into a unified BVLOS Waiver Bridge Receipt per flight operation. The FAA inspector reviewing the waiver package gets one chain receipt per test flight — hardware-rooted evidence for DAA performance, C2 link quality, FTS reliability, and geofence adherence. The BVLOS ARC\'s "flight data integrity" barrier is the chain.', color:'border-sky-500/30 text-sky-400' },
  { from:'FAM-BVLOS DAA-CR + FAM-DS #155', to:'Drone Swarm + BVLOS Unified Root', desc:'BVLOS single-operator receipts and FAM-DS multi-vehicle swarm receipts share the same DAA pattern and bridge into the same GPC-CR cross-domain root. A fleet operator with both BVLOS waivers and swarm operations carries one Guardian Posse root per wear epoch covering all vehicle types.', color:'border-amber-500/30 text-amber-400' },
  { from:'FAM-BVLOS FAA-DR #209 + FAM-MT + FAM-CRW', to:'GPC-CR Cross-Domain', desc:'Drone BVLOS certification, maritime MARPOL compliance, and Colorado River water accounting all bridge into the GPC-CR. Three domains — air, sea, and water — under one Guardian Posse cross-domain root per wear epoch. A regulatory inspector in any of these domains gets hardware-rooted evidence from the same chain architecture.', color:'border-violet-500/30 text-violet-400' },
];

function ComplianceTicker() {
  const items = [
    { std: 'RTCA DO-365 DAA MOPS', receipt: 'DAA-CR', color: 'text-amber-400' },
    { std: 'FAA 14 CFR Part 107 BVLOS', receipt: 'FTS-CR', color: 'text-orange-400' },
    { std: 'FAA Order 8900.1 Waiver', receipt: 'C2L-SR', color: 'text-yellow-400' },
    { std: 'RTCA DO-377A C2 Link', receipt: 'C2L-SR', color: 'text-yellow-400' },
    { std: 'ASTM F3548-21 BVLOS Std', receipt: 'WVR-BR', color: 'text-sky-400' },
    { std: 'FAA AC 107-2A §6.3 Safety', receipt: 'FTS-CR', color: 'text-orange-400' },
    { std: 'FAA Part 107 §107.51 Limits', receipt: 'GEO-AR', color: 'text-lime-400' },
    { std: 'ASTM F3442 DAA Requirements', receipt: 'DAA-CR', color: 'text-amber-400' },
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

export default function BvlosChain() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <section className="relative pt-32 pb-20 overflow-hidden">
        <HeroDroneField />
        <div className="relative z-10 text-center max-w-4xl mx-auto px-6">
          <motion.div variants={fade} initial="hidden" animate="show"
            className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/8 px-4 py-1.5 text-xs font-mono text-amber-400 mb-6">
            <Radio className="w-3.5 h-3.5 animate-pulse"/>FAM-BVLOS · GP-#204–#209 · preparing
          </motion.div>
          <motion.h1 variants={fade} initial="hidden" animate="show" transition={{ delay: 0.08 }}
            className="text-4xl sm:text-6xl font-bold tracking-tight mb-4">
            Drone <span className="text-amber-400">BVLOS</span> Certification Chain
          </motion.h1>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{ delay: 0.14 }}
            className="text-base sm:text-lg font-semibold text-foreground/70 tracking-wide mb-2">
            <PcmRtos />-Sealed DAA Events · C2 Link Integrity · FAA Waiver Evidence Receipts
          </motion.p>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{ delay: 0.22 }}
            className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed">
            An FAA inspector reviews a BVLOS waiver application. The evidence is PDFs — exported
            from the operator's own ground control software. The 2022 BVLOS ARC report named
            "flight data integrity" as the primary barrier. The chain is sealed at the sensor bus.
            The inspector verifies one receipt, not one hundred exported logs.
          </motion.p>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ delay: 0.28 }}
            className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {['6 FAM-BVLOS Inventions', 'FAA 14 CFR Part 107', 'ASTM F3548-21', 'RTCA DO-365 DAA', 'FAA Waiver Evidence'].map(label => (
              <span key={label} className="inline-flex items-center gap-1.5 border border-amber-500/40 rounded-full px-3 py-1 text-xs font-mono text-amber-400 bg-amber-500/6">
                <ShieldCheck className="w-3 h-3"/>{label}
              </span>
            ))}
          </motion.div>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ delay: 0.34 }}
            className="mt-8 max-w-2xl mx-auto rounded-xl border border-amber-500/25 bg-amber-500/5 p-5 text-left">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5"/>
              <div>
                <p className="text-sm font-semibold text-amber-400 mb-1">BVLOS ARC 2022 — "flight data integrity" named as primary barrier</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  The FAA's BVLOS Aviation Rulemaking Committee explicitly identified flight data integrity as a barrier
                  to BVLOS approvals. Operators submit evidence packages built from exported PDFs — files produced by
                  the same proprietary ground control software the operator controls. The FAM-BVLOS chain seals
                  DAA events, C2 link performance, FTS state, and geofence compliance at the sensor, before export.
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <ComplianceTicker />
      <BvlosDemo />

      <section className="max-w-5xl mx-auto px-6 py-12 border-t border-border/30">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/8 px-4 py-1.5 text-xs font-mono text-amber-400 mb-4">
            <Zap className="w-3.5 h-3.5"/>FAM-BVLOS — 6 drone BVLOS certification innovations
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold"><PcmRtos /> BVLOS Certification Innovations</h2>
        </div>
        <motion.div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
          variants={{ show: { transition: { staggerChildren: 0.07 } } }} initial="hidden" whileInView="show" viewport={{ once: true, margin: '-60px' }}>
          {BVLOS_INNOVATIONS.map(inv => (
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
            Demo is browser-simulated — no live UAV telemetry, FAA connection, or real C2 link data.
            FAM-BVLOS inventions GP-#204–#209 are in <span className="font-mono text-amber-400">preparing</span> stage.
            The FAA BVLOS ARC report is public (2022). Production deployment requires integration with the
            ground control station's real-time C2 link telemetry bus and DAA sensor fusion output,
            at or before the flight log export stage.
          </p>
        </div>
      </section>

      <footer className="border-t border-border/30 mt-8 py-8 text-center text-xs text-muted-foreground/40 font-mono">
        Guardian Posse™ BVLOS Chain · FAM-BVLOS · GP-#204–#209 · FAA 14 CFR Part 107 · ASTM F3548-21 · RTCA DO-365
      </footer>
    </div>
  );
}
