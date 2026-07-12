// RailroadChain.tsx
// PCM^rtos × Railroad Track Integrity Chain
// FAM-RR inventions GP-#216–#221 (preparing)
// Inspector viewpoint: FRA self-reported track defects, East Palestine hot box

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Header } from '@/components/Header';
import {
  Activity, GitMerge, ShieldCheck, Zap, Eye,
  ArrowRight, AlertTriangle, Thermometer, Navigation, FileText, BarChart2,
} from 'lucide-react';

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function mockTag(d: string): string {
  const h = djb2(d), h2 = djb2(d + '|rr');
  return h.toString(16).padStart(8,'0') + djb2(d+'ch').toString(16).padStart(4,'0') + '…' + h2.toString(16).slice(-4);
}
function sf(min: number, max: number, seed: string): number {
  return min + (djb2(seed) % 10000) / 10000 * (max - min);
}

function PcmRtos() {
  return <span>PCM<sup className="font-mono text-orange-400 text-[0.55em] tracking-wider align-super">rtos</sup></span>;
}

const fade = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };

function HeroTrack() {
  const [phase, setPhase] = useState(0);
  useEffect(() => { const id = setInterval(() => setPhase(p => (p + 2) % 360), 30); return () => clearInterval(id); }, []);
  const W = 600, H = 100;
  return (
    <>
      <div className="absolute inset-0 pointer-events-none opacity-20 overflow-hidden flex items-center justify-center">
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          {/* Rails */}
          <line x1="0" y1="40" x2={W} y2="40" stroke="rgb(249,115,22)" strokeWidth="3" opacity="0.5"/>
          <line x1="0" y1="70" x2={W} y2="70" stroke="rgb(249,115,22)" strokeWidth="3" opacity="0.5"/>
          {/* Ties */}
          {Array.from({length: 20}).map((_, i) => (
            <rect key={i} x={i * 32} y="34" width="8" height="42" rx="1" fill="rgb(120,80,40)" opacity="0.6"/>
          ))}
          {/* Hot box pulse at one location */}
          <circle cx={280 + Math.sin(phase * Math.PI / 180 * 2) * 5} cy="55" r={8 + Math.sin(phase * Math.PI / 180 * 3) * 3}
            fill="rgb(239,68,68)" opacity={0.3 + Math.sin(phase * Math.PI / 180) * 0.2}/>
          <circle cx="280" cy="55" r="4" fill="rgb(239,68,68)" opacity="0.9"/>
        </svg>
      </div>
      <div className="absolute inset-0 pointer-events-none">
        {[0,1,2,3].map(n => (
          <motion.div key={n} className="absolute rounded-full border border-orange-500/15"
            style={{ top:'50%', left:'50%', transform:'translate(-50%,-50%)' }}
            animate={{ width:['30px','750px'], height:['30px','750px'], opacity:[0.4,0] }}
            transition={{ duration:4.8, repeat:Infinity, delay:n*1.2, ease:'linear' }}/>
        ))}
      </div>
    </>
  );
}

const RR_INNOVATIONS = [
  {
    id:'GP-#216', code:'HOT-CR', family:'FAM-RR',
    title:'Hot Box Detection CRTA Receipt',
    standard:'FRA Emergency Order 30 · 49 CFR §232.107',
    desc:'Wheel bearing temperature (°F above ambient), axle identification, detector milepost, and alert threshold state sealed per axle detection event as a wear-epoch-rooted CRTA receipt. East Palestine, Ohio: February 3, 2023. Norfolk Southern Train 32N passed three wayside hot box detectors. The first read 38°F above ambient. The second read 103°F. The third read 253°F — by which point the bearing had seized and the axle broke. The alerts were transmitted. The dispatcher saw them. But the chain of evidence from detector reading → dispatcher acknowledgment → crew action is not adversarially verifiable. The HOT-CR is sealed at the detector sensor — before any dispatcher, system, or log.',
    ext:'Extends FAM-PG thermal sensor CRTA chain (GP-#163)',
    color:'text-orange-400', border:'border-orange-500/30', bg:'bg-orange-500/6',
    icon:<Thermometer className="w-5 h-5"/>,
  },
  {
    id:'GP-#217', code:'TRK-SR', family:'FAM-RR',
    title:'Track Geometry Sync Receipt',
    standard:'FRA 49 CFR Part 213 Track Safety Standards',
    desc:'Cross-level deviation (inches), gauge deviation (inches), surface roughness, and alignment irregularity co-bound in a sync receipt per track segment measurement cycle. FRA 49 CFR Part 213 requires railroads to inspect Class 4 and Class 5 track (passenger speeds) at least twice per year by geometry car. The data is collected by the railroad\'s own geometry cars and submitted to FRA as track geometry reports. A Class 5 track with a cross-level deviation of 2.5 inches is at the FRA limit — 2.6 inches is a reportable defect. The railroad measures and reports both values. The TRK-SR seals the measurement at the geometry car sensor before any post-processing.',
    ext:'Extends FAM-SC multi-channel sensor sync (GP-#145)',
    color:'text-amber-400', border:'border-amber-500/30', bg:'bg-amber-500/6',
    icon:<Navigation className="w-5 h-5"/>,
  },
  {
    id:'GP-#218', code:'WBS-CR', family:'FAM-RR',
    title:'Wheel Bearing Signature CRTA Receipt',
    standard:'AAR Manual of Standards S-4005 · FRA §232.107',
    desc:'Acoustic bearing vibration signature, temperature reading, and train speed co-bound per axle detection cycle as a CRTA receipt. Acoustic bearing detectors (ABDs) can detect bearing defects weeks before thermal failure. The data is proprietary to each railroad and to the detector vendor. An NTSB investigator examining a derailment caused by bearing failure cannot independently verify whether the ABD had flagged that bearing weeks earlier — the railroad\'s own system holds the records. The WBS-CR seals the acoustic signature at the detector, not in the railroad\'s database.',
    ext:'Extends FAM-WT VIB-CR vibration monitoring chain (GP-#178)',
    color:'text-red-400', border:'border-red-500/30', bg:'bg-red-500/6',
    icon:<Activity className="w-5 h-5"/>,
  },
  {
    id:'GP-#219', code:'POS-AR', family:'FAM-RR',
    title:'Defect Position Attestation Receipt',
    standard:'FRA 49 CFR Part 213 · FRA RRTS Defect Reporting',
    desc:'Defect GPS location (lat/lon), milepost, track segment ID, and defect severity class co-bound with the geometry measurement as a wear-epoch-rooted attestation receipt. Post-hoc manipulation of defect location or severity classification changes the POS-AR at the measurement cycle — not when the defect report is filed. A geometry car finding a Class 5 surface defect at MP 312.4 cannot be retroactively moved to MP 312.7 (a lower-traffic segment) without breaking the chain.',
    ext:'Extends ZeroClaw TIA-CR position attestation (GP-#140)',
    color:'text-yellow-400', border:'border-yellow-500/30', bg:'bg-yellow-500/6',
    icon:<FileText className="w-5 h-5"/>,
  },
  {
    id:'GP-#220', code:'FRA-BR', family:'FAM-RR',
    title:'FRA Part 213 Bridge Receipt',
    standard:'FRA 49 CFR Part 213 · FRA Track Safety Standards',
    desc:'Bridges HOT + TRK + WBS + POS receipts into a unified FRA track safety evidence package per segment inspection cycle. bridgeHash = sha256(hotRoot ∥ trkRoot ∥ wbsRoot ∥ posRoot ∥ wearEpoch). An NTSB investigator examining a derailment gets the FRA-BR — one receipt covering hot box detection history, track geometry condition, acoustic bearing signatures, and defect locations for the segment. Hardware-rooted, wear-epoch-sequenced, not reconstructed from railroad records after the fact.',
    ext:'Bridges FAM-RR HOT + TRK + WBS + POS into unified FRA root',
    color:'text-slate-400', border:'border-slate-500/30', bg:'bg-slate-500/6',
    icon:<GitMerge className="w-5 h-5"/>,
  },
  {
    id:'GP-#221', code:'DER-PR', family:'FAM-RR',
    title:'Derailment Prevention Receipt',
    standard:'49 CFR Part 213 · PHMSA HazMat Routing §172.820',
    desc:'Cross-maps railroad safety chain receipts to FRA 49 CFR Part 213 Track Safety Standards, FRA Emergency Order 30 (post-East Palestine hot box response requirements), and PHMSA HazMat routing regulations for high-hazard flammable trains (HHFT). A PHMSA inspector reviewing routing decisions for a unit train of vinyl chloride — exactly what derailed at East Palestine — gets hardware-rooted evidence of track condition on the authorized route. Bridges FAM-RR into GPC-CR.',
    ext:'Bridges FAM-RR into GPC-CR cross-domain root (GP-#143)',
    color:'text-violet-400', border:'border-violet-500/30', bg:'bg-violet-500/6',
    icon:<ShieldCheck className="w-5 h-5"/>,
  },
];

type HotBoxState = 'NOMINAL' | 'WARM' | 'HOT' | 'CRITICAL' | 'FAULT';
type TrackClass = 'CLASS-1'|'CLASS-2'|'CLASS-3'|'CLASS-4'|'CLASS-5';
const HB_CLS: Record<HotBoxState,string> = { NOMINAL:'text-emerald-400', WARM:'text-amber-400', HOT:'text-orange-400', CRITICAL:'text-red-400', FAULT:'text-red-400' };

interface RailTick {
  tick: number;
  hotState: HotBoxState;
  bearingTempF: number;
  aboveAmbient: number;
  crossLevelIn: number;
  gaugeIn: number;
  defectClass: TrackClass;
  hasDefect: boolean;
  posTag: string;
  fraTag: string;
  verdict: 'VERIFIED' | 'REJECTED';
}

function buildRailTick(tick: number): RailTick {
  const HB_STATES: HotBoxState[] = ['NOMINAL','NOMINAL','NOMINAL','WARM','HOT','CRITICAL','FAULT'];
  const TRACK_CLASSES: TrackClass[] = ['CLASS-1','CLASS-2','CLASS-3','CLASS-4','CLASS-5'];
  const hotState: HotBoxState = HB_STATES[djb2(`hb-${tick}`) % 7];
  const ambientF = Math.round(sf(32, 95, `amb-${tick}`));
  const aboveAmbient = hotState === 'CRITICAL' ? Math.round(sf(200, 320, `aa-${tick}`)) :
    hotState === 'HOT' ? Math.round(sf(80, 200, `aa-${tick}`)) :
    hotState === 'WARM' ? Math.round(sf(30, 80, `aa-${tick}`)) : Math.round(sf(0, 25, `aa-${tick}`));
  const bearingTempF = ambientF + aboveAmbient;
  const crossLevelIn = sf(0.1, 3.2, `cl-${tick}`);
  const gaugeIn = sf(-0.5, 0.75, `gu-${tick}`);
  const defectClass: TrackClass = TRACK_CLASSES[djb2(`tc-${tick}`) % 5];
  const hasDefect = crossLevelIn > 2.75 || Math.abs(gaugeIn) > 0.625;
  const alarm = hotState === 'CRITICAL' || hotState === 'FAULT' || hasDefect;
  const posTag = mockTag(`POS-${tick}-${crossLevelIn.toFixed(3)}-${gaugeIn.toFixed(3)}`);
  const fraTag = mockTag(`FRA-${tick}-${posTag}-${hotState}`);
  const verdict: RailTick['verdict'] = alarm && djb2(`vt-${tick}`) % 3 === 0 ? 'REJECTED' : 'VERIFIED';
  return { tick, hotState, bearingTempF, aboveAmbient, crossLevelIn, gaugeIn, defectClass, hasDefect, posTag, fraTag, verdict };
}

function RailroadDemo() {
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  const [history, setHistory] = useState<RailTick[]>([]);
  const tickRef = useRef(0);
  const runTick = useCallback(() => { const t = ++tickRef.current; setTick(t); setHistory(prev => [buildRailTick(t), ...prev].slice(0, 16)); }, []);
  useEffect(() => { runTick(); if (!running) return; const id = setInterval(runTick, 1350); return () => clearInterval(id); }, [running, runTick]);
  const latest = history[0];

  return (
    <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/8 px-3 py-1 text-xs font-mono text-orange-400 mb-2">
            <Activity className="w-3 h-3 animate-pulse"/>HOT-CR · TRK-SR · WBS-CR · POS-AR · browser-simulated
          </div>
          <h2 className="text-xl font-bold">Wayside Detector Gate — FRA Track Safety Demo</h2>
          <p className="text-xs text-muted-foreground mt-1">Hot box · bearing temp · cross-level · gauge · FRA-BR receipt per axle/segment cycle</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground/50">tick #{tick}</span>
          <button onClick={() => setRunning(v => !v)} className={`text-xs font-mono border rounded px-3 py-1.5 transition-colors ${running ? 'border-orange-500/40 text-orange-400 hover:bg-orange-500/10' : 'border-border text-muted-foreground'}`}>
            {running ? '⏸ PAUSE' : '▶ RUN'}
          </button>
        </div>
      </div>

      {latest && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          {[
            { label:'Hot Box', value:latest.hotState, cls:HB_CLS[latest.hotState], sub:`${latest.aboveAmbient}°F above ambient (${latest.bearingTempF}°F)`, alarm:latest.hotState==='CRITICAL'||latest.hotState==='FAULT' },
            { label:'Cross-Level', value:`${latest.crossLevelIn.toFixed(2)}"`, cls:latest.crossLevelIn>2.75?'text-red-400 font-bold':'text-emerald-400', sub:'Class 5 limit: 2.75"', alarm:latest.crossLevelIn>2.75 },
            { label:'Gauge Dev', value:`${latest.gaugeIn>=0?'+':''}${latest.gaugeIn.toFixed(3)}"`, cls:Math.abs(latest.gaugeIn)>0.625?'text-red-400 font-bold':'text-emerald-400', sub:'Limit: ±0.625"', alarm:Math.abs(latest.gaugeIn)>0.625 },
            { label:'Track Defect', value:latest.hasDefect?'DEFECT':'OK', cls:latest.hasDefect?'text-red-400 font-bold':'text-emerald-400', sub:latest.defectClass, alarm:latest.hasDefect },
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
        <div className="rounded-xl border border-orange-500/20 bg-orange-500/4 p-5 mb-5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest">FRA-BR Receipt — NTSB/FRA Investigator View</p>
            <span className={`text-[10px] font-mono border rounded px-2 py-0.5 ${latest.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/30':'text-red-400 border-red-500/30'}`}>{latest.verdict}</span>
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[11px] font-mono">
            {[
              { k:'posTag', v:latest.posTag, cls:'text-orange-400' },
              { k:'fraTag', v:latest.fraTag, cls:'text-slate-400' },
              { k:'receipt', v:'FRA-BR · FAM-RR · GP-#220', cls:'text-violet-400' },
              { k:'standard', v:'49 CFR Part 213 Track Safety', cls:'' },
              { k:'hotBoxState', v:`${latest.hotState} (+${latest.aboveAmbient}°F)`, cls:HB_CLS[latest.hotState] },
              { k:'defectEvent', v:latest.hasDefect?'YES — CHAIN DIVERGENCE':'none', cls:latest.hasDefect?'text-red-400 font-bold':'' },
            ].map(({ k, v, cls }) => (
              <div key={k} className="flex justify-between gap-2"><span className="opacity-50 shrink-0">{k}</span><span className={`truncate ${cls}`}>{v}</span></div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border/40 bg-background/50 overflow-hidden">
        <div className="px-4 py-2 border-b border-border/40 flex items-center justify-between">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/60">FRA-BR chain log — track safety per detector/segment cycle</span>
          <span className="text-[10px] font-mono text-muted-foreground/40">HOT+TRK+WBS+POS · CRTA per cycle</span>
        </div>
        <div className="max-h-48 overflow-y-auto">
          <AnimatePresence initial={false}>
            {history.map((m, i) => (
              <motion.div key={m.tick} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25 }}
                className={`flex items-center gap-3 px-4 py-2 text-[11px] font-mono border-b border-border/20 last:border-0 ${i===0?'bg-orange-500/4':''}`}>
                <span className="text-muted-foreground/40 shrink-0">#{m.tick.toString().padStart(4,'0')}</span>
                <span className={`shrink-0 px-1.5 py-px rounded border text-[10px] ${m.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/30':'text-red-400 border-red-500/30'}`}>{m.verdict}</span>
                <span className={`shrink-0 ${HB_CLS[m.hotState]}`}>{m.hotState}</span>
                <span className={`shrink-0 ${m.aboveAmbient>100?'text-red-400 font-bold':'text-orange-400'}`}>+{m.aboveAmbient}°F</span>
                {m.hasDefect && <span className="shrink-0 text-red-400 font-bold text-[10px]">DEFECT!</span>}
                <span className="text-orange-400/70 truncate">{m.fraTag}</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

const COMPLIANCE_ROWS = [
  { std:'FRA 49 CFR Part 213', clause:'Track Safety Standards geometry limits', pcm:'TRK-SR', id:'GP-#217', color:'text-amber-400' },
  { std:'FRA Emergency Order 30', clause:'Hot box detector alert protocols', pcm:'HOT-CR', id:'GP-#216', color:'text-orange-400' },
  { std:'FRA 49 CFR §232.107', clause:'Wheel bearing inspection requirements', pcm:'WBS-CR', id:'GP-#218', color:'text-red-400' },
  { std:'AAR Manual S-4005', clause:'Acoustic bearing detector standards', pcm:'WBS-CR', id:'GP-#218', color:'text-red-400' },
  { std:'FRA RRTS Defect Reporting', clause:'Defect location and class reporting', pcm:'POS-AR', id:'GP-#219', color:'text-yellow-400' },
  { std:'FRA 49 CFR Part 213 §213.233', clause:'Track geometry car inspection records', pcm:'FRA-BR', id:'GP-#220', color:'text-slate-400' },
  { std:'PHMSA 49 CFR §172.820', clause:'HazMat routing track condition evidence', pcm:'DER-PR', id:'GP-#221', color:'text-violet-400' },
];

const CHAIN_BRIDGES = [
  { from:'FAM-RR HOT + TRK + WBS + POS', to:'FRA-BR · GP-#220', desc:'Four wayside detection and geometry families fused into a unified FRA Track Safety Bridge Receipt per inspection cycle. The NTSB investigator examining a derailment gets one chain receipt per track segment — hardware-rooted evidence for hot box detector history, geometry car measurements, acoustic bearing signatures, and defect positions. Not reconstructed from the railroad\'s post-incident records. Sealed at the detector — before the dispatcher.', color:'border-slate-500/30 text-slate-400' },
  { from:'FAM-RR HOT-CR + FAM-PG thermal CRTA', to:'Infrastructure Thermal Monitor Root', desc:'Railroad hot box detection and power grid thermal monitoring share the same sensor-sealed CRTA pattern. Both domains have the same inspector problem: thermal events are logged after the fact by systems the operator controls. The cross-domain root bridges rail and grid thermal integrity under one GPC-CR receipt per wear epoch.', color:'border-orange-500/30 text-orange-400' },
  { from:'FAM-RR DER-PR #221 + FAM-MT + FAM-CRW', to:'GPC-CR Cross-Domain Infrastructure Root', desc:'Railroad track safety, maritime MARPOL environmental compliance, and Colorado River water accountability all bridge into the GPC-CR. Three critical infrastructure domains — rail, sea, and water — under one Guardian Posse cross-domain root. A federal safety inspector in any of these domains gets hardware-rooted evidence from the same chain architecture.', color:'border-violet-500/30 text-violet-400' },
];

function ComplianceTicker() {
  const items = [
    { std:'FRA 49 CFR Part 213 Track Safety', receipt:'TRK-SR', color:'text-amber-400' },
    { std:'FRA Emergency Order 30 Hot Box', receipt:'HOT-CR', color:'text-orange-400' },
    { std:'FRA 49 CFR §232.107 Bearings', receipt:'WBS-CR', color:'text-red-400' },
    { std:'AAR S-4005 Acoustic Bearing', receipt:'WBS-CR', color:'text-red-400' },
    { std:'FRA RRTS Defect Reporting', receipt:'POS-AR', color:'text-yellow-400' },
    { std:'PHMSA §172.820 HazMat Routing', receipt:'DER-PR', color:'text-violet-400' },
    { std:'FRA §213.233 Geometry Car Records', receipt:'FRA-BR', color:'text-slate-400' },
    { std:'NTSB East Palestine Safety Rec', receipt:'HOT-CR', color:'text-orange-400' },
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

export default function RailroadChain() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <section className="relative pt-32 pb-20 overflow-hidden">
        <HeroTrack />
        <div className="relative z-10 text-center max-w-4xl mx-auto px-6">
          <motion.div variants={fade} initial="hidden" animate="show"
            className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/8 px-4 py-1.5 text-xs font-mono text-orange-400 mb-6">
            <Thermometer className="w-3.5 h-3.5 animate-pulse"/>FAM-RR · GP-#216–#221 · preparing
          </motion.div>
          <motion.h1 variants={fade} initial="hidden" animate="show" transition={{ delay:0.08 }}
            className="text-4xl sm:text-6xl font-bold tracking-tight mb-4">
            Railroad Track <span className="text-orange-400">Integrity</span> Chain
          </motion.h1>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{ delay:0.14 }}
            className="text-base sm:text-lg font-semibold text-foreground/70 tracking-wide mb-2">
            <PcmRtos />-Sealed Hot Box Detectors · Track Geometry · FRA Part 213 Evidence Receipts
          </motion.p>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{ delay:0.22 }}
            className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed">
            East Palestine, Ohio. February 3, 2023. Three hot box detectors read 38°F, then 103°F,
            then 253°F above ambient. The alerts were sent. The dispatcher saw them. The chain of
            evidence from sensor reading to crew action is not adversarially verifiable. It lives
            in Norfolk Southern's own systems. The HOT-CR is sealed at the detector.
          </motion.p>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ delay:0.28 }}
            className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {['6 FAM-RR Inventions','FRA 49 CFR Part 213','FRA Emergency Order 30','PHMSA HazMat Routing','NTSB Evidence Standard'].map(label => (
              <span key={label} className="inline-flex items-center gap-1.5 border border-orange-500/40 rounded-full px-3 py-1 text-xs font-mono text-orange-400 bg-orange-500/6">
                <ShieldCheck className="w-3 h-3"/>{label}
              </span>
            ))}
          </motion.div>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ delay:0.34 }}
            className="mt-8 max-w-2xl mx-auto rounded-xl border border-red-500/25 bg-red-500/5 p-5 text-left">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5"/>
              <div>
                <p className="text-sm font-semibold text-red-400 mb-1">East Palestine, Ohio — February 3, 2023 · 38 cars, vinyl chloride, controlled burn</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Norfolk Southern Train 32N passed three wayside hot box detectors. Detector 1: +38°F.
                  Detector 2: +103°F. Detector 3: +253°F. At that point the axle had seized. The train
                  derailed with 150,000 pounds of vinyl chloride. FRA Emergency Order 30 was issued
                  requiring railroads to act on alerts at lower thresholds — but the chain of evidence
                  from detector to action remains proprietary and unverifiable. The FAM-RR HOT-CR
                  seals the detector reading before it enters any railroad system.
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <ComplianceTicker />
      <RailroadDemo />

      <section className="max-w-5xl mx-auto px-6 py-12 border-t border-border/30">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/8 px-4 py-1.5 text-xs font-mono text-orange-400 mb-4">
            <Zap className="w-3.5 h-3.5"/>FAM-RR — 6 railroad track integrity innovations
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold"><PcmRtos /> Railroad Track Innovations</h2>
        </div>
        <motion.div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
          variants={{ show:{ transition:{ staggerChildren:0.07 } } }} initial="hidden" whileInView="show" viewport={{ once:true, margin:'-60px' }}>
          {RR_INNOVATIONS.map(inv => (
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
            Demo is browser-simulated — no live FRA connection, Norfolk Southern telemetry, or real wayside detector data.
            FAM-RR inventions GP-#216–#221 are in <span className="font-mono text-orange-400">preparing</span> stage.
            The East Palestine derailment (NTSB/RAB-23-01) and FRA Emergency Order 30 are documented federal records.
            Production deployment requires integration with wayside detector telemetry buses and FRA geometry car data
            at or before the railroad's internal reporting stage.
          </p>
        </div>
      </section>

      <footer className="border-t border-border/30 mt-8 py-8 text-center text-xs text-muted-foreground/40 font-mono">
        Guardian Posse™ Railroad Chain · FAM-RR · GP-#216–#221 · FRA 49 CFR Part 213 · FRA Emergency Order 30 · PHMSA §172.820
      </footer>
    </div>
  );
}
