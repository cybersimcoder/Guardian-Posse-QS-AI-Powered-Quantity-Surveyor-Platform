// ModelDriftChain.tsx
// PCM^rtos × Model Drift Surveillance Chain
// FAM-MDS inventions GP-#246–#251 (preparing)
// Inspector viewpoint: FDA AI/ML SaMD, EU AI Act continuous monitoring, post-market drift

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity, GitMerge, ShieldCheck, Zap, Eye,
  ArrowRight, AlertTriangle, TrendingDown, BarChart2, RefreshCw, FileText,
} from 'lucide-react';
import { AIGovAmbient } from "@/components/AIGovAmbient";
import { InnovationModal, type InnovationItem } from "@/components/InnovationModal";

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function mockTag(d: string): string {
  const h = djb2(d), h2 = djb2(d + '|mds');
  return h.toString(16).padStart(8,'0') + djb2(d+'ch').toString(16).padStart(4,'0') + '…' + h2.toString(16).slice(-4);
}
function sf(min: number, max: number, seed: string): number {
  return min + (djb2(seed) % 10000) / 10000 * (max - min);
}

function PcmRtos() {
  return <span>PCM<sup className="font-mono text-rose-400 text-[0.55em] tracking-wider align-super">rtos</sup></span>;
}
const fade = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };

function HeroDrift() {
  const [t, setT] = useState(0);
  useEffect(() => { const id = setInterval(() => setT(p => p + 1), 40); return () => clearInterval(id); }, []);
  const points = Array.from({ length: 60 }, (_, i) => {
    const drift = i > 35 ? (i - 35) * 0.7 : 0;
    const y = 30 + drift + Math.sin(i * 0.4 + t * 0.05) * 4;
    return `${10 + i * 9},${Math.min(y, 90)}`;
  });
  const approvedY = 35;
  return (
    <>
      <div className="absolute inset-0 pointer-events-none opacity-20 overflow-hidden flex items-center justify-center">
        <svg width="580" height="120" viewBox="0 0 580 120">
          {/* Approval threshold */}
          <line x1="10" y1={approvedY} x2="570" y2={approvedY} stroke="rgb(234,179,8)" strokeWidth="0.8" strokeDasharray="4 3" opacity="0.5"/>
          <text x="14" y={approvedY - 4} fontSize="7" fill="rgb(234,179,8)" opacity="0.6" fontFamily="monospace">APPROVED PERFORMANCE</text>
          {/* Alert threshold */}
          <line x1="10" y1="65" x2="570" y2="65" stroke="rgb(239,68,68)" strokeWidth="0.8" strokeDasharray="2 3" opacity="0.4"/>
          <text x="14" y="61" fontSize="7" fill="rgb(239,68,68)" opacity="0.5" fontFamily="monospace">ALERT THRESHOLD</text>
          {/* Performance line */}
          <polyline points={points.join(' ')} fill="none" stroke="rgb(244,63,94)" strokeWidth="1.5" opacity="0.7"/>
          {/* Drift label */}
          <text x="420" y="100" fontSize="7" fill="rgb(244,63,94)" opacity="0.6" fontFamily="monospace">DRIFT DETECTED</text>
        </svg>
      </div>
      <div className="absolute inset-0 pointer-events-none">
        {[0,1,2,3].map(n => (
          <motion.div key={n} className="absolute rounded-full border border-rose-500/12"
            style={{ top:'50%', left:'50%', transform:'translate(-50%,-50%)' }}
            animate={{ width:['30px','750px'], height:['30px','750px'], opacity:[0.4,0] }}
            transition={{ duration:5, repeat:Infinity, delay:n*1.25, ease:'linear' }}/>
        ))}
      </div>
    </>
  );
}

const MDS_INNOVATIONS = [
  {
    id:'GP-#246', code:'DRF-CR', family:'FAM-MDS',
    title:'Drift Detection CRTA Receipt',
    standard:'FDA AI/ML SaMD Post-Market · EU AI Act Article 72',
    desc:'Input distribution shift (KL divergence vs. training baseline), prediction confidence distribution shift, and reference baseline hash sealed per monitoring cycle as a wear-epoch-rooted CRTA receipt. FDA\'s 2021 Action Plan for AI/ML-Based Software as a Medical Device identified post-market performance drift as the primary unresolved risk in deployed medical AI. A diagnostic AI approved for detecting atrial fibrillation at a tertiary care hospital may drift when deployed at a rural hospital with different ECG equipment and patient demographics — a different input distribution than training. The DRF-CR seals the distributional distance at each monitoring cycle, before it enters the manufacturer\'s monitoring database.',
    ext:'Extends FAM-WT drift monitoring chain (GP-#179)',
    color:'text-rose-400', border:'border-rose-500/50', bg:'bg-rose-500/12',
    icon:<TrendingDown className="w-5 h-5"/>,
  },
  {
    id:'GP-#247', code:'PER-SR', family:'FAM-MDS',
    title:'Performance Metric Sync Receipt',
    standard:'FDA 21 CFR Part 820 · EU AI Act Article 72 §5',
    desc:'Accuracy, sensitivity, specificity, positive predictive value, and F1 score co-bound per evaluation period as a sync receipt. FDA 21 CFR Part 820 requires medical device manufacturers to conduct post-market surveillance. For AI/ML-based SaMD, this means tracking whether the device\'s performance matches the approved labeling. The performance monitoring data is collected and reported by the manufacturer. A diagnostic AI that labels its sensitivity as "≥ 94% (95% CI: 92–96%)" in FDA submission but is running at 87% three months post-deployment should have that gap visible in sealed per-evaluation receipts — not in a periodic report the manufacturer submits.',
    ext:'Extends VeriGate performance receipt family (GP-#27)',
    color:'text-pink-400', border:'border-pink-500/50', bg:'bg-pink-500/12',
    icon:<BarChart2 className="w-5 h-5"/>,
  },
  {
    id:'GP-#248', code:'THR-AR', family:'FAM-MDS',
    title:'Threshold Breach Attestation Receipt',
    standard:'FDA PCCP SaMD · EU AI Act Article 72 §4',
    desc:'Metric value, alert threshold, threshold breach flag, and required remediation trigger state sealed per monitoring cycle as a wear-epoch-rooted attestation receipt. FDA\'s Predetermined Change Control Plan (PCCP) framework for AI/ML SaMD defines the conditions under which a modification to a deployed AI system requires a new FDA submission vs. falls within pre-approved change boundaries. The THR-AR seals the threshold breach event — whether the performance metric crossed the PCCP-defined boundary — at detection time. The manufacturer cannot retroactively adjust the threshold that applied at the time of breach.',
    ext:'Extends rtosPCM FAM-V WEC wear-epoch alert (GP-#097)',
    color:'text-orange-400', border:'border-orange-500/50', bg:'bg-orange-500/12',
    icon:<AlertTriangle className="w-5 h-5"/>,
  },
  {
    id:'GP-#249', code:'RTG-CR', family:'FAM-MDS',
    title:'Retraining Guard CRTA Receipt',
    standard:'FDA PCCP SaMD · EU AI Act Article 83',
    desc:'Retraining trigger event, new model version hash, training data delta hash, and performance delta sealed per retraining cycle as a CRTA receipt. EU AI Act Article 83 requires that "substantial modifications" to high-risk AI systems be treated as new systems subject to conformity assessment. FDA\'s PCCP framework for AI/ML SaMD requires pre-specification of which changes fall within the approved plan and which require new submission. The RTG-CR seals each retraining event: what triggered the retrain, what changed in the training data, what the new model artifact hash is, and what performance change resulted. The gap between "within PCCP boundaries" and "requires new submission" is adversarially verifiable.',
    ext:'Extends Nucleus prevNormCrtaTag chain epoch (GP-#154)',
    color:'text-amber-400', border:'border-amber-500/50', bg:'bg-amber-500/12',
    icon:<RefreshCw className="w-5 h-5"/>,
  },
  {
    id:'GP-#250', code:'SRV-BR', family:'FAM-MDS',
    title:'Model Surveillance Bridge Receipt',
    standard:'FDA 21 CFR Part 820 · EU AI Act Article 72 · ISO 14971',
    desc:'Bridges DRF + PER + THR + RTG receipts into a unified FDA/EU AI Act post-market monitoring package per deployment period. srvHash = sha256(drfRoot ∥ perRoot ∥ thrRoot ∥ rtgRoot ∥ wearEpoch). An FDA investigator auditing a medical AI device manufacturer gets one chain receipt per monitoring period — hardware-rooted evidence of drift detection results, performance metrics, threshold breach events, and retraining history. ISO 14971 requires medical device risk management to include post-market surveillance — the SRV-BR makes that surveillance adversarially verifiable.',
    ext:'Bridges FAM-MDS DRF + PER + THR + RTG into unified surveillance root',
    color:'text-red-400', border:'border-red-500/50', bg:'bg-red-500/12',
    icon:<GitMerge className="w-5 h-5"/>,
  },
  {
    id:'GP-#251', code:'MDS-PR', family:'FAM-MDS',
    title:'Model Drift Safety Receipt',
    standard:'FDA AI/ML SaMD · EU AI Act Article 72 · NIST AI RMF Manage',
    desc:'Cross-maps model drift surveillance chain to FDA AI/ML SaMD post-market requirements, EU AI Act Article 72 continuous monitoring obligations, NIST AI RMF Manage function (incident response and model improvement), and ISO 14971 medical device risk management. A regulatory investigation into a medical AI that may have drifted below approved performance thresholds — without manufacturer notification — finds hardware-rooted, sealed, per-monitoring-cycle evidence in the MDS-PR receipt. No access to the manufacturer\'s own monitoring database required. Bridges FAM-MDS into GPC-CR.',
    ext:'Bridges FAM-MDS into GPC-CR cross-domain root (GP-#143)',
    color:'text-violet-400', border:'border-violet-500/50', bg:'bg-violet-500/12',
    icon:<ShieldCheck className="w-5 h-5"/>,
  },
];

type DriftLevel = 'NOMINAL'|'ELEVATED'|'DRIFT'|'CRITICAL';
type PerfStatus = 'ABOVE_THRESHOLD'|'AT_THRESHOLD'|'BELOW_THRESHOLD'|'BREACH';
const DRF_CLS: Record<DriftLevel,string> = { NOMINAL:'text-emerald-400', ELEVATED:'text-amber-400', DRIFT:'text-orange-400', CRITICAL:'text-red-400' };
const PERF_CLS: Record<PerfStatus,string> = { ABOVE_THRESHOLD:'text-emerald-400', AT_THRESHOLD:'text-amber-400', BELOW_THRESHOLD:'text-orange-400', BREACH:'text-red-400' };

interface MdsTick {
  tick: number;
  driftLevel: DriftLevel;
  klDivergence: number;
  perfStatus: PerfStatus;
  sensitivity: number;
  thresholdBreached: boolean;
  retrainingTriggered: boolean;
  srvTag: string;
  mdsTag: string;
  verdict: 'VERIFIED'|'REJECTED';
}

function buildMdsTick(tick: number): MdsTick {
  const DRIFT_LEVELS: DriftLevel[] = ['NOMINAL','NOMINAL','NOMINAL','ELEVATED','DRIFT','CRITICAL'];
  const PERF_STATUSES: PerfStatus[] = ['ABOVE_THRESHOLD','ABOVE_THRESHOLD','AT_THRESHOLD','BELOW_THRESHOLD','BREACH','BELOW_THRESHOLD'];
  const driftLevel: DriftLevel = DRIFT_LEVELS[djb2(`dl-${tick}`) % 6];
  const klDivergence = driftLevel === 'CRITICAL' ? sf(0.45, 1.2, `kl-${tick}`) :
    driftLevel === 'DRIFT' ? sf(0.18, 0.45, `kl-${tick}`) :
    driftLevel === 'ELEVATED' ? sf(0.05, 0.18, `kl-${tick}`) : sf(0, 0.05, `kl-${tick}`);
  const perfStatus: PerfStatus = PERF_STATUSES[djb2(`ps-${tick}`) % 6];
  const sensitivity = perfStatus === 'BREACH' ? sf(0.78, 0.88, `sn-${tick}`) :
    perfStatus === 'BELOW_THRESHOLD' ? sf(0.88, 0.92, `sn-${tick}`) :
    perfStatus === 'AT_THRESHOLD' ? sf(0.92, 0.94, `sn-${tick}`) : sf(0.94, 0.99, `sn-${tick}`);
  const thresholdBreached = perfStatus === 'BREACH';
  const retrainingTriggered = thresholdBreached && djb2(`rt-${tick}`) % 3 === 0;
  const alarm = thresholdBreached || driftLevel === 'CRITICAL';
  const srvTag = mockTag(`SRV-${tick}-${klDivergence.toFixed(3)}-${perfStatus}`);
  const mdsTag = mockTag(`MDS-${tick}-${srvTag}-${driftLevel}`);
  const verdict: MdsTick['verdict'] = alarm && djb2(`vt-${tick}`) % 3 === 0 ? 'REJECTED' : 'VERIFIED';
  return { tick, driftLevel, klDivergence, perfStatus, sensitivity, thresholdBreached, retrainingTriggered, srvTag, mdsTag, verdict };
}

function ModelDriftDemo() {
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  const [history, setHistory] = useState<MdsTick[]>([]);
  const tickRef = useRef(0);
  const runTick = useCallback(() => { const t = ++tickRef.current; setTick(t); setHistory(prev => [buildMdsTick(t), ...prev].slice(0, 16)); }, []);
  useEffect(() => { runTick(); if (!running) return; const id = setInterval(runTick, 1400); return () => clearInterval(id); }, [running, runTick]);
  const latest = history[0];

  return (
    <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-rose-500/50 bg-rose-500/14 px-3 py-1 text-xs font-mono text-rose-400 mb-2">
            <Activity className="w-3 h-3 animate-pulse"/>DRF-CR · PER-SR · THR-AR · RTG-CR · browser-simulated
          </div>
          <h2 className="text-xl font-bold">Drift Surveillance Gate — FDA SaMD Post-Market Demo</h2>
          <p className="text-xs text-muted-foreground mt-1">KL divergence · sensitivity · threshold breach · retraining trigger · SRV-BR receipt per monitoring cycle</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground/50">tick #{tick}</span>
          <button onClick={() => setRunning(v => !v)} className={`text-xs font-mono border rounded px-3 py-1.5 transition-colors ${running ? 'border-rose-500/40 text-rose-400 hover:bg-rose-500/10' : 'border-border text-muted-foreground'}`}>
            {running ? '⏸ PAUSE' : '▶ RUN'}
          </button>
        </div>
      </div>

      {latest && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          {[
            { label:'Drift Level', value:latest.driftLevel, cls:DRF_CLS[latest.driftLevel], sub:`KL divergence: ${latest.klDivergence.toFixed(3)}`, alarm:latest.driftLevel==='CRITICAL'||latest.driftLevel==='DRIFT' },
            { label:'Performance', value:latest.perfStatus.replace('_',' '), cls:PERF_CLS[latest.perfStatus], sub:`Sensitivity: ${(latest.sensitivity*100).toFixed(1)}%`, alarm:latest.thresholdBreached },
            { label:'Threshold Breach', value:latest.thresholdBreached?'BREACHED':'CLEAR', cls:latest.thresholdBreached?'text-red-400 font-bold':'text-emerald-400', sub:'FDA PCCP boundary', alarm:latest.thresholdBreached },
            { label:'Retrain Trigger', value:latest.retrainingTriggered?'TRIGGERED':'NONE', cls:latest.retrainingTriggered?'text-amber-400':'text-muted-foreground', sub:'RTG-CR sealed per event', alarm:false },
          ].map(({ label, value, cls, sub, alarm }) => (
            <div key={label} className={`rounded-xl border p-4 ${alarm ? 'border-red-500/40 bg-red-500/5' : 'border-border/40 bg-muted/5'}`}>
              <p className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-wider mb-1">{label}</p>
              <p className={`font-mono text-sm font-bold ${cls}`}>{value}</p>
              <p className="text-[13px] text-muted-foreground/60 mt-1">{sub}</p>
            </div>
          ))}
        </div>
      )}

      {latest && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-5 mb-5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest">SRV-BR Receipt — FDA/EU AI Act Inspector View</p>
            <span className={`text-[13px] font-mono border rounded px-2 py-0.5 ${latest.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/50':'text-red-400 border-red-500/50'}`}>{latest.verdict}</span>
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[13px] font-mono">
            {[
              { k:'srvTag', v:latest.srvTag, cls:'text-rose-400' },
              { k:'mdsTag', v:latest.mdsTag, cls:'text-violet-400' },
              { k:'receipt', v:'SRV-BR · FAM-MDS · GP-#250', cls:'text-red-400' },
              { k:'standard', v:'FDA AI/ML SaMD · EU AI Act Article 72', cls:'' },
              { k:'driftLevel', v:`${latest.driftLevel} (KL: ${latest.klDivergence.toFixed(3)})`, cls:DRF_CLS[latest.driftLevel] },
              { k:'breach', v:latest.thresholdBreached?`BREACH — sensitivity ${(latest.sensitivity*100).toFixed(1)}%`:'none', cls:latest.thresholdBreached?'text-red-400 font-bold':'' },
            ].map(({ k, v, cls }) => (
              <div key={k} className="flex justify-between gap-2"><span className="opacity-50 shrink-0">{k}</span><span className={`truncate ${cls}`}>{v}</span></div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border/40 bg-background/50 overflow-hidden">
        <div className="px-4 py-2 border-b border-border/40 flex items-center justify-between">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/60">SRV-BR chain log — model drift surveillance per monitoring cycle</span>
          <span className="text-[13px] font-mono text-muted-foreground/40">DRF+PER+THR+RTG · CRTA per cycle</span>
        </div>
        <div className="max-h-48 overflow-y-auto">
          <AnimatePresence initial={false}>
            {history.map((m, i) => (
              <motion.div key={m.tick} initial={{ opacity:0, x:-8 }} animate={{ opacity:1, x:0 }} transition={{ duration:0.25 }}
                className={`flex items-center gap-3 px-4 py-2 text-[13px] font-mono border-b border-border/20 last:border-0 ${i===0?'bg-rose-500/10':''}`}>
                <span className="text-muted-foreground/40 shrink-0">#{m.tick.toString().padStart(4,'0')}</span>
                <span className={`shrink-0 px-1.5 py-px rounded border text-[13px] ${m.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/50':'text-red-400 border-red-500/50'}`}>{m.verdict}</span>
                <span className={`shrink-0 ${DRF_CLS[m.driftLevel]}`}>{m.driftLevel}</span>
                <span className={`shrink-0 ${PERF_CLS[m.perfStatus]}`}>{(m.sensitivity*100).toFixed(1)}%</span>
                {m.thresholdBreached && <span className="shrink-0 text-red-400 font-bold text-[13px]">BREACH!</span>}
                {m.retrainingTriggered && <span className="shrink-0 text-amber-400 text-[13px]">RETRAIN</span>}
                <span className="text-rose-400/70 truncate">{m.srvTag}</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

const COMPLIANCE_ROWS = [
  { std:'FDA AI/ML SaMD Post-Market', clause:'Distribution shift monitoring', pcm:'DRF-CR', id:'GP-#246', color:'text-rose-400' },
  { std:'EU AI Act Article 72', clause:'High-risk AI continuous monitoring', pcm:'DRF-CR', id:'GP-#246', color:'text-rose-400' },
  { std:'FDA 21 CFR Part 820', clause:'Post-market surveillance records', pcm:'PER-SR', id:'GP-#247', color:'text-pink-400' },
  { std:'EU AI Act Article 72 §5', clause:'Performance monitoring obligations', pcm:'PER-SR', id:'GP-#247', color:'text-pink-400' },
  { std:'FDA PCCP SaMD Framework', clause:'Threshold breach determination', pcm:'THR-AR', id:'GP-#248', color:'text-orange-400' },
  { std:'EU AI Act Article 72 §4', clause:'Incident and malfunction reporting', pcm:'THR-AR', id:'GP-#248', color:'text-orange-400' },
  { std:'FDA PCCP SaMD', clause:'Retraining within approved boundaries', pcm:'RTG-CR', id:'GP-#249', color:'text-amber-400' },
  { std:'EU AI Act Article 83', clause:'Substantial modification determination', pcm:'RTG-CR', id:'GP-#249', color:'text-amber-400' },
  { std:'FDA 21 CFR 820 + EU AI Act 72', clause:'Unified post-market surveillance', pcm:'SRV-BR', id:'GP-#250', color:'text-red-400' },
  { std:'ISO 14971 + NIST AI RMF Manage', clause:'Full model drift safety receipt', pcm:'MDS-PR', id:'GP-#251', color:'text-violet-400' },
];

const CHAIN_BRIDGES = [
  { from:'FAM-MDS DRF + PER + THR + RTG', to:'SRV-BR · GP-#250', desc:'Four model surveillance families fused into a unified FDA post-market monitoring package per deployment period. An FDA investigator auditing whether a medical AI manufacturer properly reported a performance decline gets one chain receipt — hardware-rooted evidence of drift measurements, performance metrics, the threshold breach that should have triggered regulatory notification, and whether a retraining event occurred within or outside PCCP boundaries. Not reconstructed from the manufacturer\'s periodic adverse event reports.', color:'border-red-500/50 text-red-400' },
  { from:'FAM-MDS PER-SR + FAM-AIG INF-CR', to:'AI Runtime Performance Root', desc:'Per-inference CRTA receipts from FAM-AIG aggregate into per-period performance metrics in FAM-MDS PER-SR. The same model version hash binds both chains — connecting individual inference events to the population-level performance monitoring that FDA requires. An investigator can trace from a single declined patient decision to the model\'s sensitivity statistics for that deployment period.', color:'border-rose-500/50 text-rose-400' },
  { from:'FAM-MDS MDS-PR #251 + FAM-AIG + FAM-TDP', to:'GPC-CR AI Lifecycle Governance Root', desc:'Model drift surveillance bridges into the GPC-CR alongside inference governance and training data provenance — completing the EU AI Act AI lifecycle chain. Training data quality seals where the model came from. Inference governance seals what it decides. Drift surveillance seals whether it\'s still deciding correctly. All three under one Guardian Posse cross-domain root per wear epoch.', color:'border-violet-500/50 text-violet-400' },
];

function ComplianceTicker() {
  const items = [
    { std:'FDA AI/ML SaMD Post-Market Monitor', receipt:'DRF-CR', color:'text-rose-400' },
    { std:'EU AI Act Article 72 Continuous', receipt:'DRF-CR', color:'text-rose-400' },
    { std:'FDA 21 CFR Part 820 Surveillance', receipt:'PER-SR', color:'text-pink-400' },
    { std:'FDA PCCP SaMD Threshold Breach', receipt:'THR-AR', color:'text-orange-400' },
    { std:'EU AI Act Article 72 §4 Incident', receipt:'THR-AR', color:'text-orange-400' },
    { std:'FDA PCCP Retraining Boundaries', receipt:'RTG-CR', color:'text-amber-400' },
    { std:'EU AI Act Article 83 Substantial Mod', receipt:'RTG-CR', color:'text-amber-400' },
    { std:'ISO 14971 + NIST AI RMF Manage', receipt:'MDS-PR', color:'text-violet-400' },
  ];
  const all = [...items, ...items];
  return (
    <div className="overflow-hidden border-t border-b border-border/30 bg-muted/4 py-3 my-6 relative">
      <div className="absolute left-0 top-0 bottom-0 w-12 bg-gradient-to-r from-background to-transparent z-10 pointer-events-none"/>
      <div className="absolute right-0 top-0 bottom-0 w-12 bg-gradient-to-l from-background to-transparent z-10 pointer-events-none"/>
      <motion.div className="flex gap-6 w-max" animate={{ x:['0%','-50%'] }} transition={{ duration:28, repeat:Infinity, ease:'linear' }}>
        {all.map((item, i) => (
          <div key={i} className="flex items-center gap-2 shrink-0">
            <span className={`font-mono text-[13px] uppercase tracking-widest ${item.color}`}>{item.std}</span>
            <span className="text-muted-foreground/30">·</span>
            <span className="font-mono text-[13px] text-foreground/60">{item.receipt}</span>
          </div>
        ))}
      </motion.div>
    </div>
  );
}

export default function ModelDriftChain() {
  const [selected, setSelected] = useState<InnovationItem | null>(null);
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />
      <section className="relative pt-32 pb-20 overflow-hidden">
        <HeroDrift />
        <div className="relative z-10 text-center max-w-4xl mx-auto px-6">
          <motion.div variants={fade} initial="hidden" animate="show"
            className="inline-flex items-center gap-2 rounded-full border border-rose-500/50 bg-rose-500/14 px-4 py-1.5 text-xs font-mono text-rose-400 mb-6">
            <TrendingDown className="w-3.5 h-3.5 animate-pulse"/>FAM-MDS · GP-#246–#251 · preparing
          </motion.div>
          <motion.h1 variants={fade} initial="hidden" animate="show" transition={{ delay:0.08 }}
            className="text-4xl sm:text-6xl font-bold tracking-tight mb-4">
            Model Drift <span className="text-rose-400">Surveillance</span> Chain
          </motion.h1>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{ delay:0.14 }}
            className="text-base sm:text-lg font-semibold text-foreground/70 tracking-wide mb-2">
            <PcmRtos />-Sealed Drift Detection · Performance Metrics · Threshold Breach · Retraining Events
          </motion.p>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{ delay:0.22 }}
            className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed">
            A diagnostic AI was FDA-cleared at 94% sensitivity for lung nodule detection. Three months
            after deployment at a community hospital, actual sensitivity is 87% — the training data
            was from a different patient population. The manufacturer holds the monitoring data.
            The DRF-CR seals the distributional distance at each monitoring cycle, before the results
            reach any system the manufacturer controls.
          </motion.p>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ delay:0.28 }}
            className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {['6 FAM-MDS Inventions','FDA AI/ML SaMD','FDA PCCP Framework','EU AI Act Article 72','ISO 14971'].map(label => (
              <span key={label} className="inline-flex items-center gap-1.5 border border-rose-500/40 rounded-full px-3 py-1 text-xs font-mono text-rose-400 bg-rose-500/12">
                <ShieldCheck className="w-3 h-3"/>{label}
              </span>
            ))}
          </motion.div>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ delay:0.34 }}
            className="mt-8 max-w-2xl mx-auto rounded-xl border border-red-500/45 bg-red-500/5 p-5 text-left">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5"/>
              <div>
                <p className="text-sm font-semibold text-red-400 mb-1">FDA AI/ML SaMD Action Plan 2021 — post-market drift identified as primary unresolved risk</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  FDA's 2021 Action Plan for AI/ML-Based Software as a Medical Device identified post-market
                  performance drift as the primary unresolved challenge in deployed medical AI. A model
                  approved at one performance level can degrade after deployment due to population shift,
                  equipment differences, or protocol changes — without any malicious action by the manufacturer.
                  The post-market surveillance data is collected and reported by the manufacturer.
                  The DRF-CR seals drift measurements per cycle before they enter any manufacturer system.
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <ComplianceTicker />
      <ModelDriftDemo />

      <section className="max-w-5xl mx-auto px-6 py-12 border-t border-border/30">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-rose-500/50 bg-rose-500/14 px-4 py-1.5 text-xs font-mono text-rose-400 mb-4">
            <Zap className="w-3.5 h-3.5"/>FAM-MDS — 6 model drift surveillance innovations
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold"><PcmRtos /> Model Drift Innovations</h2>
        </div>
        <motion.div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
          variants={{ show:{ transition:{ staggerChildren:0.07 } } }} initial="hidden" whileInView="show" viewport={{ once:true, margin:'-60px' }}>
          {MDS_INNOVATIONS.map(inv => (
            <motion.div key={inv.id} variants={fade} onClick={() => setSelected(inv as InnovationItem)} role="button" tabIndex={0} className={`rounded-2xl border p-5 space-y-3 cursor-pointer hover:bg-muted/14 transition-colors ${inv.border} ${inv.bg}`}>
              <div className="flex items-start justify-between gap-2">
                <div className={`inline-flex items-center justify-center w-9 h-9 rounded-lg bg-background/50 ${inv.color}`}>{inv.icon}</div>
                <div className="flex flex-col items-end gap-1">
                  <span className={`text-[13px] font-mono border rounded px-1.5 py-px ${inv.color} ${inv.border}`}>{inv.id}</span>
                  <span className="text-[13px] font-mono text-muted-foreground/50">{inv.family}</span>
                </div>
              </div>
              <div>
                <span className={`text-[13px] font-bold font-mono ${inv.color}`}>{inv.code}</span>
                <h3 className="text-sm font-semibold text-foreground mt-0.5 leading-snug">{inv.title}</h3>
                <p className="text-[13px] font-mono text-muted-foreground/60 mt-1">{inv.standard}</p>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">{inv.desc}</p>
              <p className={`text-[13px] font-mono ${inv.color} opacity-70`}>{inv.ext}</p>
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
          <div className="grid grid-cols-12 px-4 py-2 border-b border-border/40 bg-muted/10 text-[13px] font-mono uppercase tracking-widest text-muted-foreground/60">
            <span className="col-span-4">Standard</span><span className="col-span-4">Clause</span><span className="col-span-2">Receipt</span><span className="col-span-2 text-right">Patent</span>
          </div>
          {COMPLIANCE_ROWS.map((r, i) => (
            <div key={i} className={`grid grid-cols-12 px-4 py-2.5 text-[13px] border-b border-border/20 last:border-0 ${i%2===0?'bg-muted/3':''}`}>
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
            Demo is browser-simulated — no live FDA connection, SaMD monitoring system, or real model inference data.
            FAM-MDS inventions GP-#246–#251 are in <span className="font-mono text-rose-400">preparing</span> stage.
            FDA's 2021 AI/ML SaMD Action Plan and the PCCP framework are published FDA guidance documents.
            EU AI Act Article 72 monitoring obligations apply from August 2026. ISO 14971 is current standard.
            Production deployment requires integration with the AI model's inference runtime and monitoring
            pipeline at the inference and evaluation cycle level — before results reach any manufacturer system.
          </p>
        </div>
      </section>

      <footer className="border-t border-border/30 mt-8 py-8 text-center text-xs text-muted-foreground/40 font-mono">
        Guardian Posse™ Model Drift Chain · FAM-MDS · GP-#246–#251 · FDA AI/ML SaMD · EU AI Act Article 72 · FDA PCCP · ISO 14971
      </footer>
      <InnovationModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
