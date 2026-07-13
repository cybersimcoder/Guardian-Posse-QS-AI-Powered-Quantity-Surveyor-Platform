// PipelineLeakChain.tsx
// PCM^rtos × Oil & Gas Pipeline Integrity & Leak Detection Chain
// FAM-PLK inventions GP-#270–#275 (preparing)
// Real-world problem: PHMSA 49 CFR Part 195 · API 1130/1161 · ~95% acoustic false-positive rate

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Header } from '@/components/Header';
import {
  Activity, GitMerge, ShieldCheck, Zap,
  ArrowRight, AlertTriangle, Waves, Gauge, MapPin, FileText,
} from 'lucide-react';

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function mockTag(d: string): string {
  const h = djb2(d), h2 = djb2(d + '|plk');
  return h.toString(16).padStart(8,'0') + djb2(d+'lk').toString(16).padStart(4,'0') + '…' + h2.toString(16).slice(-4);
}
function sf(min: number, max: number, seed: string): number {
  return min + (djb2(seed) % 10000) / 10000 * (max - min);
}

const fade = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };

function HeroPLK() {
  const [t, setT] = useState(0);
  useEffect(() => { const id = setInterval(() => setT(p => p + 1), 40); return () => clearInterval(id); }, []);
  return (
    <>
      <div className="absolute inset-0 pointer-events-none opacity-20 overflow-hidden flex items-center justify-center">
        <svg width="680" height="110" viewBox="0 0 680 110">
          {/* Pipeline cross-section */}
          <rect x="20" y="44" width="640" height="22" rx="4" fill="rgba(251,146,60,0.06)" stroke="rgba(251,146,60,0.35)" strokeWidth="1.5"/>
          {/* Flow direction */}
          {[0,1,2,3,4].map(i => (
            <motion.circle key={i} cx={(60 + i*130 + (t*0.8)%130)} cy={55} r="2.5" fill="rgba(251,146,60,0.5)" opacity={0.6}/>
          ))}
          {/* Sensor nodes */}
          {[80, 210, 340, 470, 600].map((x, i) => (
            <g key={i}>
              <circle cx={x} cy={44} r="5" fill="rgba(251,146,60,0.12)" stroke="rgba(251,146,60,0.5)" strokeWidth="1"
                opacity={0.5 + Math.sin(t/25 + i*0.8)*0.3}/>
              <text x={x} y="35" fontSize="6" fill="rgba(251,146,60,0.5)" textAnchor="middle" fontFamily="monospace">S{i+1}</text>
            </g>
          ))}
          {/* Pressure graph */}
          <polyline points={Array.from({length:30},(_,i)=>
            `${20+i*22},${80+Math.sin((t+i*7)/18)*8+Math.sin((t+i*13)/11)*4}`).join(' ')}
            fill="none" stroke="rgba(251,146,60,0.3)" strokeWidth="1.2" opacity={0.7}/>
          {/* CRTA receipt pulse */}
          <rect x="600" y="44" width="60" height="22" rx="3" fill="rgba(251,146,60,0.04)" stroke="rgba(251,146,60,0.25)" strokeWidth="0.8"
            opacity={0.4+Math.sin(t/20)*0.2}/>
          <text x="630" y="57" fontSize="6" fill="rgba(251,146,60,0.6)" textAnchor="middle" fontFamily="monospace">AER-CR</text>
        </svg>
      </div>
      <div className="absolute inset-0 pointer-events-none">
        {[0,1,2,3].map(n => (
          <motion.div key={n} className="absolute rounded-full border border-orange-500/10"
            style={{ top:'50%', left:'50%', transform:'translate(-50%,-50%)' }}
            animate={{ width:['30px','800px'], height:['30px','800px'], opacity:[0.35,0] }}
            transition={{ duration:6, repeat:Infinity, delay:n*1.5, ease:'linear' }}/>
        ))}
      </div>
    </>
  );
}

const PLK_INNOVATIONS = [
  {
    id:'GP-#270', code:'AER-CR', family:'FAM-PLK',
    title:'Acoustic Emission CRTA Receipt',
    standard:'API 1161 · PHMSA 49 CFR Part 192/195 · ASME B31.8S',
    desc:'Acoustic emission burst patterns from pipeline-mounted sensors — frequency spectrum, rise time, amplitude envelope, and event count per inspection window — sealed against the PCM codebook at sensor-read time. The core problem with acoustic leak detection is that ~95% of alarms are false positives: thermal expansion, valve actuation, slug flow, and third-party interference generate burst signatures that overlap with genuine leak signatures. Without adversarially verifiable evidence of what the sensor actually read — at the time it read it — operators cannot distinguish instrument drift from a genuine leak, cannot prove to PHMSA that a dismissed alarm was correctly dismissed, and cannot demonstrate integrity management compliance under 49 CFR Part 195.452. The AER-CR seals the raw acoustic emission data, the PCM codebook epoch used to classify it, and the classification confidence — binding sensor identity, timestamp, and pipeline segment GPS coordinates into one tamper-evident receipt.',
    ext:'Extends NeurPac PCM codebook wear chain (GP-#001)',
    color:'text-orange-400', border:'border-orange-500/30', bg:'bg-orange-500/6',
    icon:<Waves className="w-5 h-5"/>,
  },
  {
    id:'GP-#271', code:'PDR-CR', family:'FAM-PLK',
    title:'Pressure Differential Binding Receipt',
    standard:'PHMSA 49 CFR Part 195.402 · API 1130 · DOT MAOP',
    desc:'Upstream and downstream pressure readings at each pipeline segment boundary, the differential between them, the Maximum Allowable Operating Pressure (MAOP) at each segment, and the deviation from normal operating envelope — sealed together per inspection interval. Computational Pipeline Monitoring (CPM) under API 1130 requires real-time pressure differential monitoring, but the standard does not require adversarially verifiable evidence that the differential readings were not modified between sensor and control room. The El Paso Natural Gas Pipeline rupture (New Mexico, 2000) involved sensor data that PHMSA later determined was inconsistent with actual pipeline conditions — but the company had no way to prove or disprove what the sensors had actually read at the time. The PDR-CR binds both readings at the sensor read time, includes the MAOP for the specific pipeline segment per its ILI (inline inspection) history, and produces a receipt that a PHMSA inspector can verify against the sensor telemetry archive.',
    ext:'Extends VeriGate pressure differential family (GP-#027)',
    color:'text-amber-400', border:'border-amber-500/30', bg:'bg-amber-500/6',
    icon:<Gauge className="w-5 h-5"/>,
  },
  {
    id:'GP-#272', code:'FAG-CR', family:'FAM-PLK',
    title:'Flow Anomaly Guard Receipt',
    standard:'API 1130 CPM · PHMSA 49 CFR Part 195.444 · EPA 40 CFR Part 112',
    desc:'Volumetric flow rate time series, the statistical anomaly score against the baseline distribution for that pipeline segment, the PCM wear epoch at which the baseline was established, and the confidence interval on the anomaly classification — sealed per CPM monitoring cycle. CPM systems (SCADA-based computational pipeline monitoring under API 1130) generate alarms based on statistical deviations in flow rate. The false positive rate is so high that operators routinely suppress CPM alarms during known operational transients — startup, shutdown, pig runs, pressure tests — without adversarially verifiable documentation that the suppression was legitimate. The FAG-CR attests every suppression event: what the flow anomaly score was, what the operational context was, what the confidence interval on the classification was, and which PCM codebook epoch was used for the baseline. Under EPA 40 CFR Part 112 (Spill Prevention, Control, and Countermeasure), operators of bulk oil storage facilities must demonstrate that leak detection was active — the FAG-CR provides the adversarially verifiable evidence of CPM operation per monitoring cycle.',
    ext:'Extends NeurPac CRTA iterative chain (GP-#154)',
    color:'text-yellow-400', border:'border-yellow-500/30', bg:'bg-yellow-500/6',
    icon:<Activity className="w-5 h-5"/>,
  },
  {
    id:'GP-#273', code:'CPA-CR', family:'FAM-PLK',
    title:'Cathodic Protection Attestation',
    standard:'PHMSA 49 CFR Part 195.416(b) · NACE SP0169 · DOT IMP',
    desc:'Pipe-to-soil potential (PSP) readings, the structure-to-electrolyte potential at each test station, the rectifier output current and voltage, and the compliance status against the -850mV CSE criterion per NACE SP0169 — sealed per cathodic protection (CP) survey cycle. External corrosion is the leading cause of pipeline failures. PHMSA 49 CFR Part 195.416(b) requires annual cathodic protection surveys, but the standard does not require adversarially verifiable evidence that the survey readings were not modified between instrument and maintenance record. The Colonial Pipeline system (which runs from Houston to New York Harbor) has had multiple PHMSA enforcement actions related to CP documentation — in each case, the question was whether the CP readings in the records matched what the instruments actually measured. The CPA-CR binds the CP instrument serial number, the test station GPS coordinates, the PSP reading, and the NACE criterion compliance status at measurement time.',
    ext:'Extends OPM-CR compliance manifest (GP-#162)',
    color:'text-lime-400', border:'border-lime-500/30', bg:'bg-lime-500/6',
    icon:<ShieldCheck className="w-5 h-5"/>,
  },
  {
    id:'GP-#274', code:'LZR-CR', family:'FAM-PLK',
    title:'Leak Zone Isolation Receipt',
    standard:'PHMSA 49 CFR Part 195.402(c)(10) · DOT Emergency Response · API RP 1175',
    desc:'The GPS coordinates of the suspected leak zone, the valve states required to isolate it, the time-to-isolate from alarm to isolation, the pipeline segment volume between isolation valves, and the maximum release volume before isolation — sealed at the time of isolation command. PHMSA 49 CFR Part 195.402(c)(10) requires operators to have emergency response procedures that include isolation times. The Enbridge Line 6B (Kalamazoo River) spill (2010) released 843,000 gallons of diluted bitumen over 17 hours before isolation — the NTSB investigation found that the control room operators had dismissed two CPM alarms as false positives and were unaware that a real rupture was occurring. The LZR-CR seals the isolation decision: what the alarm state was, when the isolation command was issued, what the valve states were at command time, and what the estimated release volume was before isolation — binding the GPS segment identifier, the SCADA command timestamp, and the isolation time against the PHMSA-required response plan.',
    ext:'Bridges FAM-PLK into ZeroClaw GPC-CR cross-domain root (GP-#143)',
    color:'text-green-400', border:'border-green-500/30', bg:'bg-green-500/6',
    icon:<MapPin className="w-5 h-5"/>,
  },
  {
    id:'GP-#275', code:'PIM-CR', family:'FAM-PLK',
    title:'PHMSA Integrity Manifest',
    standard:'PHMSA 49 CFR Part 195.452 · DOT IMP · API RP 1160',
    desc:'Cross-maps the full pipeline integrity management (IMP) chain — AER-CR acoustic receipts, PDR-CR pressure differential receipts, FAG-CR flow anomaly receipts, CPA-CR cathodic protection receipts, and LZR-CR isolation receipts — into a single adversarially verifiable integrity management assessment bundle per assessment period. PHMSA 49 CFR Part 195.452 requires operators of high-consequence area (HCA) pipelines to perform baseline assessments and reassessments on 7-year cycles, document the results, and demonstrate that integrity threats have been evaluated and mitigated. The PIM-CR seals the full assessment: which ILI tools were used, what anomalies were identified, which were remediated, which were monitored, and the integrity threat profile for the pipeline segment — binding every receipt in the FAM-PLK chain into one bundle hash per assessment cycle. A PHMSA inspector reviewing an operator\'s IMP under an enforcement action gets one chain receipt per assessment period: every acoustic survey, every pressure differential record, every cathodic protection survey, and every isolation event — all sealed at the time each event occurred, all bridging into one integrity management root.',
    ext:'Bridges all FAM-PLK receipts into unified PHMSA IMP bundle',
    color:'text-emerald-400', border:'border-emerald-500/30', bg:'bg-emerald-500/6',
    icon:<FileText className="w-5 h-5"/>,
  },
];

type SegmentStatus = 'NOMINAL'|'ANOMALY'|'ALARM'|'ISOLATED';
const SEG_CLS: Record<SegmentStatus,string> = {
  NOMINAL:'text-emerald-400', ANOMALY:'text-amber-400', ALARM:'text-red-400 font-bold', ISOLATED:'text-orange-400 font-bold',
};

interface PlkTick {
  tick: number;
  segment: string;
  acoustic: number;
  acousticEpoch: number;
  pressureDiff: number;
  maopPct: number;
  flowAnomaly: number;
  cpPotential: number;
  status: SegmentStatus;
  falsePositive: boolean;
  aerTag: string;
  pdrTag: string;
  pimTag: string;
  verdict: 'NOMINAL'|'ALARM';
}

const SEGMENTS = ['SEG-01 (TX-LA border)','SEG-07 (MS crossing)','SEG-14 (AL HCA zone)','SEG-22 (GA terminus)','SEG-03 (offshore riser)'];

function buildPlkTick(tick: number): PlkTick {
  const seg = SEGMENTS[djb2(`seg-${tick}`) % 5];
  const acoustic = sf(0.02, 0.98, `ac-${tick}`);
  const acousticEpoch = Math.floor(sf(1, 999, `ep-${tick}`));
  const pressureDiff = sf(-0.5, 8.5, `pd-${tick}`);
  const maopPct = sf(0.71, 0.99, `mp-${tick}`);
  const flowAnomaly = sf(0.0, 1.0, `fa-${tick}`);
  const cpPotential = sf(-1.15, -0.72, `cp-${tick}`);
  const realLeak = djb2(`rl-${tick}`) % 20 === 0;
  const falsePositive = !realLeak && acoustic > 0.65;
  const status: SegmentStatus = realLeak ? 'ALARM' : acoustic > 0.65 ? 'ANOMALY' : 'NOMINAL';
  const aerTag = mockTag(`AER-${tick}-${seg}-${acoustic.toFixed(4)}-${acousticEpoch}`);
  const pdrTag = mockTag(`PDR-${tick}-${seg}-${pressureDiff.toFixed(3)}-${maopPct.toFixed(3)}`);
  const pimTag = mockTag(`PIM-${tick}-${aerTag}-${pdrTag}`);
  return { tick, segment:seg, acoustic, acousticEpoch, pressureDiff, maopPct, flowAnomaly, cpPotential, status, falsePositive, aerTag, pdrTag, pimTag, verdict: realLeak ? 'ALARM' : 'NOMINAL' };
}

function PipelineLeakDemo() {
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  const [history, setHistory] = useState<PlkTick[]>([]);
  const tickRef = useRef(0);
  const runTick = useCallback(() => { const t = ++tickRef.current; setTick(t); setHistory(prev => [buildPlkTick(t), ...prev].slice(0, 18)); }, []);
  useEffect(() => { runTick(); if (!running) return; const id = setInterval(runTick, 1400); return () => clearInterval(id); }, [running, runTick]);
  const latest = history[0];

  return (
    <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/8 px-3 py-1 text-xs font-mono text-orange-400 mb-2">
            <Activity className="w-3 h-3 animate-pulse"/>AER-CR · PDR-CR · FAG-CR · CPA-CR · browser-simulated
          </div>
          <h2 className="text-xl font-bold">Pipeline Integrity Gate — Leak Detection Demo</h2>
          <p className="text-xs text-muted-foreground mt-1">Acoustic emission · pressure differential · flow anomaly · CP potential · PHMSA IMP receipt per segment scan</p>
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
            { label:'Acoustic Score', value:`${(latest.acoustic*100).toFixed(1)}%`, cls:latest.acoustic>0.65?latest.verdict==='ALARM'?'text-red-400 font-bold':'text-amber-400':'text-emerald-400', sub:`Epoch #${latest.acousticEpoch} · PCM-classified`, alarm:latest.acoustic>0.65 },
            { label:'Pressure Diff', value:`${latest.pressureDiff>0?'+':''}${latest.pressureDiff.toFixed(2)} PSI`, cls:Math.abs(latest.pressureDiff)>6?'text-red-400 font-bold':Math.abs(latest.pressureDiff)>4?'text-amber-400':'text-emerald-400', sub:`MAOP: ${(latest.maopPct*100).toFixed(0)}% utilized`, alarm:Math.abs(latest.pressureDiff)>6 },
            { label:'Flow Anomaly', value:`${(latest.flowAnomaly*100).toFixed(0)}%`, cls:latest.flowAnomaly>0.7?'text-red-400 font-bold':latest.flowAnomaly>0.4?'text-amber-400':'text-emerald-400', sub:'API 1130 CPM score', alarm:latest.flowAnomaly>0.7 },
            { label:'CP Potential', value:`${latest.cpPotential.toFixed(3)}V CSE`, cls:latest.cpPotential>-0.85?'text-red-400 font-bold':latest.cpPotential>-0.90?'text-amber-400':'text-emerald-400', sub:'NACE criterion: −0.850V CSE', alarm:latest.cpPotential>-0.85 },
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
            <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest">PIM-CR Receipt — PHMSA 49 CFR Part 195.452 IMP View</p>
            <span className={`text-[10px] font-mono border rounded px-2 py-0.5 ${latest.verdict==='NOMINAL'?'text-emerald-400 border-emerald-500/30':'text-red-400 border-red-500/30'}`}>{latest.verdict}</span>
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[11px] font-mono">
            {[
              { k:'aerTag',   v:latest.aerTag,   cls:'text-orange-400' },
              { k:'pdrTag',   v:latest.pdrTag,   cls:'text-amber-400' },
              { k:'pimTag',   v:latest.pimTag,   cls:'text-emerald-400' },
              { k:'segment',  v:latest.segment,  cls:'' },
              { k:'cpStatus', v:latest.cpPotential>-0.85?'BELOW −850mV CSE THRESHOLD':'WITHIN NACE SP0169', cls:latest.cpPotential>-0.85?'text-red-400 font-bold':'text-emerald-400' },
              { k:'falsePos', v:latest.falsePositive?'PROBABLE (thermal/mechanical noise)':'—', cls:latest.falsePositive?'text-amber-400':'' },
            ].map(({ k, v, cls }) => (
              <div key={k} className="flex justify-between gap-2"><span className="opacity-50 shrink-0">{k}</span><span className={`truncate ${cls}`}>{v}</span></div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border/40 bg-background/50 overflow-hidden">
        <div className="px-4 py-2 border-b border-border/40 flex items-center justify-between">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/60">PIM-CR chain log — integrity receipt per segment scan</span>
          <span className="text-[10px] font-mono text-muted-foreground/40">AER+PDR+FAG+CPA · CRTA per scan cycle</span>
        </div>
        <div className="max-h-52 overflow-y-auto">
          <AnimatePresence initial={false}>
            {history.map((m, i) => (
              <motion.div key={m.tick} initial={{ opacity:0, x:-8 }} animate={{ opacity:1, x:0 }} transition={{ duration:0.22 }}
                className={`flex items-center gap-3 px-4 py-2 text-[11px] font-mono border-b border-border/20 last:border-0 ${i===0?'bg-orange-500/4':''}`}>
                <span className="text-muted-foreground/40 shrink-0">#{m.tick.toString().padStart(4,'0')}</span>
                <span className={`shrink-0 px-1.5 py-px rounded border text-[10px] ${m.verdict==='NOMINAL'?'text-emerald-400 border-emerald-500/30':'text-red-400 border-red-500/30'}`}>{m.verdict}</span>
                <span className={`shrink-0 font-bold ${SEG_CLS[m.status]}`}>{m.status}</span>
                <span className="shrink-0 text-muted-foreground/60">{(m.acoustic*100).toFixed(0)}%ac</span>
                <span className="shrink-0 text-muted-foreground/60">{m.pressureDiff.toFixed(1)}psi</span>
                {m.falsePositive && <span className="shrink-0 text-amber-400 text-[10px]">FALSE-POS</span>}
                {m.verdict==='ALARM' && <span className="shrink-0 text-red-400 font-bold text-[10px]">⚠ REAL LEAK</span>}
                <span className="text-orange-400/70 truncate">{m.pimTag}</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

const COMPLIANCE_ROWS = [
  { std:'API 1161', clause:'Acoustic Leak Detection — sensor burst classification', pcm:'AER-CR', id:'GP-#270', color:'text-orange-400' },
  { std:'PHMSA 49 CFR §195.416(b)', clause:'External corrosion control — CP survey records', pcm:'CPA-CR', id:'GP-#273', color:'text-lime-400' },
  { std:'API 1130 CPM', clause:'Computational pipeline monitoring — pressure differential', pcm:'PDR-CR', id:'GP-#271', color:'text-amber-400' },
  { std:'PHMSA 49 CFR §195.402', clause:'Procedural manual — emergency response timing', pcm:'LZR-CR', id:'GP-#274', color:'text-green-400' },
  { std:'EPA 40 CFR Part 112', clause:'SPCC — flow anomaly monitoring evidence', pcm:'FAG-CR', id:'GP-#272', color:'text-yellow-400' },
  { std:'PHMSA 49 CFR §195.452', clause:'Integrity management — HCA assessment bundle', pcm:'PIM-CR', id:'GP-#275', color:'text-emerald-400' },
  { std:'API RP 1160', clause:'Managing system integrity of hazardous liquid pipelines', pcm:'PIM-CR', id:'GP-#275', color:'text-emerald-400' },
  { std:'NACE SP0169', clause:'Control of external corrosion — −850mV CSE criterion', pcm:'CPA-CR', id:'GP-#273', color:'text-lime-400' },
];

const CHAIN_BRIDGES = [
  { from:'FAM-PLK AER + PDR + FAG + CPA', to:'PIM-CR · GP-#275', desc:'All four sensor receipt streams — acoustic emission, pressure differential, flow anomaly, and cathodic protection — sealed into one integrity management bundle per assessment period. A PHMSA inspector reviewing an enforcement action gets one chain receipt per pipeline segment per assessment cycle: every sensor scan sealed at read time, every anomaly classification with its PCM codebook epoch, and every CP survey with its instrument serial number. Any post-hoc modification to any component — retroactive improvement of an acoustic classification confidence, adjustment of a CP potential reading — produces a divergent pimTag.', color:'border-emerald-500/30 text-emerald-400' },
  { from:'FAM-PLK LZR-CR + FAM-SCADA', to:'Isolation-to-Control-Room Root', desc:'Leak zone isolation receipts forward to SCADA chain: the valve command timestamp in LZR-CR must match the SCADA command log in the control room. A PHMSA investigator reviewing a spill can verify that the isolation command was issued at the time claimed, that the valve states at isolation time were as documented, and that the release volume estimate was calculated from the sealed pipeline segment parameters — not reconstructed after the fact.', color:'border-orange-500/30 text-orange-400' },
  { from:'FAM-PLK PIM-CR + ZeroClaw GPC-CR', to:'Infrastructure Integrity Cross-Domain Root', desc:'Pipeline integrity bridges into GPC-CR alongside Nuclear Water Wells and SCADA chains. An infrastructure security analyst reviewing cross-system threat patterns gets one chain receipt per assessment period covering acoustic emission signatures (leak vs. third-party interference vs. sabotage), pressure differential anomalies, and cathodic protection status — all from the same physical infrastructure monitoring chain, all bridging into one cross-domain root.', color:'border-amber-500/30 text-amber-400' },
];

function ComplianceTicker() {
  const items = [
    { std:'PHMSA 49 CFR Part 195 Pipeline Integrity Management', receipt:'PIM-CR', color:'text-emerald-400' },
    { std:'API 1130 Computational Pipeline Monitoring', receipt:'PDR-CR', color:'text-amber-400' },
    { std:'API 1161 Acoustic Leak Detection', receipt:'AER-CR', color:'text-orange-400' },
    { std:'NACE SP0169 External Corrosion Control −850mV CSE', receipt:'CPA-CR', color:'text-lime-400' },
    { std:'EPA 40 CFR Part 112 SPCC Flow Anomaly Evidence', receipt:'FAG-CR', color:'text-yellow-400' },
    { std:'PHMSA 49 CFR §195.402 Emergency Response Isolation', receipt:'LZR-CR', color:'text-green-400' },
    { std:'API RP 1160 Hazardous Liquid Pipeline Integrity', receipt:'PIM-CR', color:'text-emerald-400' },
    { std:'DOT High Consequence Area HCA Assessment', receipt:'PIM-CR', color:'text-emerald-400' },
  ];
  const [pos, setPos] = useState(0);
  useEffect(() => { const id = setInterval(() => setPos(p => p - 1), 30); return () => clearInterval(id); }, []);
  const repeated = [...items, ...items, ...items];
  return (
    <div className="overflow-hidden border-t border-b border-orange-500/15 py-2.5 mb-10 bg-orange-500/3">
      <div className="flex gap-10 whitespace-nowrap text-[11px] font-mono" style={{ transform:`translateX(${pos % 960}px)`, transition:'none' }}>
        {repeated.map((item, i) => (
          <span key={i} className="flex items-center gap-2 shrink-0">
            <span className={item.color}>{item.receipt}</span>
            <span className="text-muted-foreground/50">·</span>
            <span className="text-muted-foreground/60">{item.std}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export default function PipelineLeakChain() {
  const [open, setOpen] = useState<string|null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header/>
      <main className="pt-20">

        {/* Hero */}
        <section className="relative min-h-[38vh] flex items-center overflow-hidden border-b border-border/30">
          <HeroPLK/>
          <div className="relative z-10 max-w-5xl mx-auto px-6 py-14">
            <motion.div variants={fade} initial="hidden" animate="show" transition={{ duration:0.5 }}
              className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/8 px-3 py-1 text-xs font-mono text-orange-400 mb-5">
              <Waves className="w-3 h-3"/>
              FAM-PLK · GP-#270–#275 · PHMSA 49 CFR Part 195
            </motion.div>
            <motion.h1 variants={fade} initial="hidden" animate="show" transition={{ duration:0.5, delay:0.05 }}
              className="text-4xl sm:text-5xl font-black tracking-tight mb-4">
              Pipeline Integrity &<br/><span className="text-orange-400">Leak Detection</span>
            </motion.h1>
            <motion.p variants={fade} initial="hidden" animate="show" transition={{ duration:0.5, delay:0.1 }}
              className="text-base text-muted-foreground max-w-2xl mb-2">
              Acoustic emission · pressure differential · flow anomaly · cathodic protection — all attested per sensor read, sealed into one PHMSA-compliant integrity management bundle.
            </motion.p>
            <motion.p variants={fade} initial="hidden" animate="show" transition={{ duration:0.5, delay:0.15 }}
              className="text-xs text-muted-foreground/60 max-w-2xl font-mono">
              The problem: ~95% of pipeline acoustic alarms are false positives. Operators cannot prove to PHMSA which alarms were correctly dismissed. The Kalamazoo River spill ran for 17 hours before isolation because CPM alarms were dismissed as false positives with no adversarially verifiable documentation.
            </motion.p>

            <motion.div variants={fade} initial="hidden" animate="show" transition={{ duration:0.5, delay:0.2 }}
              className="flex flex-wrap gap-4 mt-7">
              {[
                { label:'6 Innovations', sub:'GP-#270–#275' },
                { label:'PHMSA IMP', sub:'49 CFR §195.452' },
                { label:'API 1130/1161', sub:'CPM + Acoustic' },
                { label:'Kalamazoo Gap', sub:'Addressed' },
              ].map(({ label, sub }) => (
                <div key={label} className="border border-orange-500/20 rounded-lg px-4 py-2.5 bg-orange-500/5">
                  <p className="text-sm font-bold text-orange-400">{label}</p>
                  <p className="text-[10px] font-mono text-muted-foreground/60">{sub}</p>
                </div>
              ))}
            </motion.div>
          </div>
        </section>

        <ComplianceTicker/>

        {/* Demo */}
        <PipelineLeakDemo/>

        {/* Innovations */}
        <section className="max-w-5xl mx-auto px-6 py-12 border-t border-border/30">
          <div className="mb-7">
            <p className="text-[10px] font-mono uppercase tracking-[0.25em] text-muted-foreground/40 mb-1">FAM-PLK — Pipeline Integrity Chain</p>
            <h2 className="text-2xl font-bold">6 Innovations — GP-#270 through GP-#275</h2>
          </div>
          <div className="flex flex-col gap-3">
            {PLK_INNOVATIONS.map((inv) => (
              <motion.div key={inv.id} variants={fade} initial="hidden" whileInView="show" viewport={{ once:true }}
                className={`rounded-xl border ${inv.border} ${inv.bg} overflow-hidden`}>
                <button
                  type="button"
                  className="w-full text-left px-5 py-4 flex items-start gap-4"
                  onClick={() => setOpen(open===inv.id?null:inv.id)}
                >
                  <div className={`mt-0.5 shrink-0 ${inv.color}`}>{inv.icon}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className={`text-[10px] font-mono uppercase tracking-widest ${inv.color}`}>{inv.id} · {inv.code}</span>
                      <span className="text-[9px] font-mono text-muted-foreground/40 uppercase tracking-wider border border-border/40 rounded px-1.5 py-px">preparing</span>
                    </div>
                    <p className="font-bold text-sm mt-0.5">{inv.title}</p>
                    <p className="text-[10px] font-mono text-muted-foreground/60 mt-0.5">{inv.standard}</p>
                  </div>
                  <ArrowRight className={`w-4 h-4 shrink-0 mt-1 text-muted-foreground/40 transition-transform ${open===inv.id?'rotate-90':''}`}/>
                </button>
                <AnimatePresence>
                  {open===inv.id && (
                    <motion.div initial={{ height:0, opacity:0 }} animate={{ height:'auto', opacity:1 }} exit={{ height:0, opacity:0 }} transition={{ duration:0.2 }}>
                      <div className="px-5 pb-5 border-t border-border/20 pt-4">
                        <p className="text-sm text-muted-foreground/85 leading-relaxed mb-3">{inv.desc}</p>
                        <p className="text-[10px] font-mono text-muted-foreground/40">{inv.ext}</p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Chain bridges */}
        <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
          <p className="text-[10px] font-mono uppercase tracking-[0.25em] text-muted-foreground/40 mb-5">Chain Bridges</p>
          <div className="flex flex-col gap-4">
            {CHAIN_BRIDGES.map((b, i) => (
              <div key={i} className={`rounded-xl border ${b.color} bg-background/40 p-5`}>
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <span className="text-[10px] font-mono text-muted-foreground/50">{b.from}</span>
                  <ArrowRight className="w-3 h-3 text-muted-foreground/40"/>
                  <span className={`text-[10px] font-mono font-bold ${b.color.split(' ')[1]}`}>{b.to}</span>
                </div>
                <p className="text-xs text-muted-foreground/75 leading-relaxed">{b.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Compliance table */}
        <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
          <p className="text-[10px] font-mono uppercase tracking-[0.25em] text-muted-foreground/40 mb-5">Regulatory Coverage</p>
          <div className="rounded-xl border border-border/40 overflow-hidden">
            <div className="grid grid-cols-4 gap-0 px-4 py-2 border-b border-border/40 text-[9px] font-mono uppercase tracking-widest text-muted-foreground/40">
              <span>Standard</span><span>Clause</span><span>Receipt</span><span>Patent</span>
            </div>
            {COMPLIANCE_ROWS.map((row, i) => (
              <div key={i} className={`grid grid-cols-4 gap-0 px-4 py-2.5 text-[11px] font-mono border-b border-border/20 last:border-0 ${i%2===0?'bg-muted/3':''}`}>
                <span className="text-muted-foreground/70 truncate pr-2">{row.std}</span>
                <span className="text-muted-foreground/60 truncate pr-2">{row.clause}</span>
                <span className={`font-bold ${row.color}`}>{row.pcm}</span>
                <span className="text-muted-foreground/50">{row.id}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Honesty footer */}
        <section className="max-w-5xl mx-auto px-6 py-8 border-t border-border/30">
          <div className="rounded-xl border border-border/40 bg-muted/5 p-6">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-4 h-4 text-muted-foreground/50 mt-0.5 shrink-0"/>
              <div className="space-y-2 text-xs text-muted-foreground/65 leading-relaxed">
                <p><strong className="text-foreground/80">What this page demonstrates:</strong> Browser-simulated PCM receipt chain for pipeline integrity monitoring. The demo generates deterministic mock tags (djb2 hash, not cryptographic) illustrating the receipt structure — not real pipeline sensor data.</p>
                <p><strong className="text-foreground/80">What FAM-PLK claims:</strong> The six innovations describe novel receipt-chain architectures for binding pipeline sensor readings to adversarially verifiable integrity management records. All six are in "preparing" stage — patent applications not yet filed.</p>
                <p><strong className="text-foreground/80">What FAM-PLK does not claim:</strong> This system does not replace a PHMSA-approved integrity management program, does not certify pipeline safety, and does not constitute a CPM system under API 1130. The 95% false-positive figure reflects published industry studies on acoustic leak detection, not a performance guarantee of AER-CR.</p>
                <p><strong className="text-foreground/80">Kalamazoo River reference:</strong> The 2010 Enbridge Line 6B spill description is drawn from the NTSB Pipeline Accident Report PAR-12-01 (adopted July 2012). The FAM-PLK chain addresses the documentation gap identified in that investigation — it does not claim that its deployment would have prevented the spill.</p>
              </div>
            </div>
          </div>
        </section>

      </main>
    </div>
  );
}
