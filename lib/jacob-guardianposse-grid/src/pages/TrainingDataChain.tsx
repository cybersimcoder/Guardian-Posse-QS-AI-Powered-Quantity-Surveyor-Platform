// TrainingDataChain.tsx
// PCM^rtos × Training Data Provenance Chain
// FAM-TDP inventions GP-#240–#245 (preparing)
// Inspector viewpoint: EU AI Act Article 10, FTC AI, EEOC automated hiring

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity, GitMerge, ShieldCheck, Zap, Eye,
  ArrowRight, AlertTriangle, Database, FileText, Scale, BarChart2,
} from 'lucide-react';
import { AIGovAmbient } from "@/components/AIGovAmbient";
import { InnovationModal, type InnovationItem } from "@/components/InnovationModal";

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function mockTag(d: string): string {
  const h = djb2(d), h2 = djb2(d + '|tdp');
  return h.toString(16).padStart(8,'0') + djb2(d+'ch').toString(16).padStart(4,'0') + '…' + h2.toString(16).slice(-4);
}
function sf(min: number, max: number, seed: string): number {
  return min + (djb2(seed) % 10000) / 10000 * (max - min);
}

function PcmRtos() {
  return <span>PCM<sup className="font-mono text-cyan-400 text-[0.55em] tracking-wider align-super">rtos</sup></span>;
}
const fade = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };

function HeroData() {
  const [t, setT] = useState(0);
  useEffect(() => { const id = setInterval(() => setT(p => p + 1), 45); return () => clearInterval(id); }, []);
  return (
    <>
      <div className="absolute inset-0 pointer-events-none opacity-15 overflow-hidden flex items-center justify-center">
        <svg width="600" height="110" viewBox="0 0 600 110">
          {/* Data pipeline: collection → label → split → train */}
          {['COLLECT','LABEL','SPLIT','TRAIN','AUDIT'].map((label, i) => {
            const x = 60 + i * 110;
            const active = Math.floor(t / 22) % 5 === i;
            return (
              <g key={i}>
                <rect x={x} y="35" width="80" height="40" rx="5"
                  fill={active ? 'rgba(34,211,238,0.15)' : 'rgba(34,211,238,0.04)'}
                  stroke={active ? 'rgba(34,211,238,0.8)' : 'rgba(34,211,238,0.25)'}
                  strokeWidth={active ? 1.2 : 0.6}/>
                <text x={x+40} y="59" fontSize="7" fill="rgba(34,211,238,0.7)" textAnchor="middle" fontFamily="monospace">{label}</text>
                {i < 4 && <line x1={x+80} y1="55" x2={x+110} y2="55" stroke="rgba(34,211,238,0.3)" strokeWidth="0.8" strokeDasharray="3 2"/>}
              </g>
            );
          })}
          {/* CRTA tag */}
          <text x="540" y="86" fontSize="6" fill="rgba(34,211,238,0.6)" textAnchor="middle" fontFamily="monospace">DSC-CR</text>
        </svg>
      </div>
      <div className="absolute inset-0 pointer-events-none">
        {[0,1,2,3].map(n => (
          <motion.div key={n} className="absolute rounded-full border border-cyan-500/12"
            style={{ top:'50%', left:'50%', transform:'translate(-50%,-50%)' }}
            animate={{ width:['30px','750px'], height:['30px','750px'], opacity:[0.4,0] }}
            transition={{ duration:5, repeat:Infinity, delay:n*1.25, ease:'linear' }}/>
        ))}
      </div>
    </>
  );
}

const TDP_INNOVATIONS = [
  {
    id:'GP-#240', code:'DSC-CR', family:'FAM-TDP',
    title:'Dataset Composition CRTA Receipt',
    standard:'EU AI Act Article 10 · FTC AI Guidance 2024',
    desc:'Dataset item count, demographic stratification hash (race, gender, age, protected-class distribution), and label distribution sealed at dataset construction time as a wear-epoch-rooted CRTA receipt — before any model training begins. EU AI Act Article 10 requires high-risk AI systems to use training data that is "relevant, sufficiently representative, and to the best extent possible, free of errors." The documentation is self-reported by the operator. FTC\'s 2024 AI guidance requires companies to have a "reasonable basis" for claims about AI performance across demographic groups. The DSC-CR seals the demographic composition at construction time — the regulator doesn\'t need to ask the company what was in the dataset.',
    ext:'Extends VeriGate evidence family A composition anchor (GP-#01)',
    color:'text-cyan-400', border:'border-cyan-500/50', bg:'bg-cyan-500/12',
    icon:<Database className="w-5 h-5"/>,
  },
  {
    id:'GP-#241', code:'LAB-SR', family:'FAM-TDP',
    title:'Labeling Process Sync Receipt',
    standard:'EU AI Act Article 10 §3 · ISO/IEC 42001',
    desc:'Inter-annotator agreement metric (Fleiss κ), label revision count, quality threshold pass/fail state, and labeler instruction version hash co-bound per labeling cycle as a sync receipt. The quality of training labels is the primary determinant of model quality — and is entirely self-reported. A model trained on labels with κ = 0.43 (moderate agreement) will behave differently from one trained with κ = 0.81 (almost perfect) on the same task. ISO/IEC 42001 (AI management systems standard) requires organizations to document their data quality processes. The LAB-SR seals the actual agreement metric at the labeling cycle, not in the operator\'s process documentation.',
    ext:'Extends FAM-SC multi-channel sensor sync (GP-#145)',
    color:'text-teal-400', border:'border-teal-500/50', bg:'bg-teal-500/12',
    icon:<Activity className="w-5 h-5"/>,
  },
  {
    id:'GP-#242', code:'SPL-AR', family:'FAM-TDP',
    title:'Train/Val/Test Split Attestation Receipt',
    standard:'EU AI Act Article 10 §4 · NIST AI RMF Measure',
    desc:'Split index set hash, dataset version, and data contamination check result (overlap between training and test sets) sealed per split event as a wear-epoch-rooted attestation receipt. Data leakage — where examples from the test set appear in training — is the most common source of fraudulently inflated benchmark performance in published AI research and commercial deployments. GPT-3\'s benchmark performance on several standard NLP tasks was later found to include test set contamination. When an AI vendor claims 96% accuracy on an independent test, the SPL-AR is the only way a regulator can verify the test set was truly independent at split time.',
    ext:'Extends OPM-CR compliance manifest seed (GP-#162)',
    color:'text-emerald-400', border:'border-emerald-500/50', bg:'bg-emerald-500/12',
    icon:<FileText className="w-5 h-5"/>,
  },
  {
    id:'GP-#243', code:'BIA-CR', family:'FAM-TDP',
    title:'Bias Assessment CRTA Receipt',
    standard:'EU AI Act Article 10 §5 · EEOC Uniform Guidelines',
    desc:'Demographic parity difference, equalized odds gap, disparate impact ratio (4/5ths rule), and calibration error per group sealed per bias evaluation run as a CRTA receipt. EU AI Act Article 10 §5 requires that datasets used for high-risk AI be "examined in view of possible biases." The examination report is self-prepared by the operator or their chosen auditor. The BIA-CR seals the bias metrics at evaluation time — the regulator sees what the bias assessment actually found, not a summary prepared for them. EEOC Uniform Guidelines on Employee Selection Procedures: the 4/5ths rule requires disparate impact ratio ≥ 0.80.',
    ext:'Extends Nucleus cohortFitness Ω computation (GP-#154)',
    color:'text-amber-400', border:'border-amber-500/50', bg:'bg-amber-500/12',
    icon:<Scale className="w-5 h-5"/>,
  },
  {
    id:'GP-#244', code:'PRV-BR', family:'FAM-TDP',
    title:'Data Provenance Bridge Receipt',
    standard:'EU AI Act Article 10 · FTC AI · ISO/IEC 42001',
    desc:'Bridges DSC + LAB + SPL + BIA receipts into a unified training data package per dataset version. provHash = sha256(dscRoot ∥ labRoot ∥ splRoot ∥ biaRoot ∥ wearEpoch). A regulator auditing a high-risk AI system\'s training data gets one chain receipt per dataset version — hardware-rooted evidence covering dataset demographic composition, labeling process quality metrics, train/test split integrity, and bias assessment results. The model artifact hash in FAM-AIG INF-CR can be traced to this provenance receipt via the model version chain — connecting inference governance to training data provenance in one chain.',
    ext:'Bridges FAM-TDP DSC + LAB + SPL + BIA into unified data root',
    color:'text-blue-400', border:'border-blue-500/50', bg:'bg-blue-500/12',
    icon:<GitMerge className="w-5 h-5"/>,
  },
  {
    id:'GP-#245', code:'TDA-PR', family:'FAM-TDP',
    title:'Training Data Audit Receipt',
    standard:'EU AI Act Article 10 · FTC Act §5 · EEOC Uniform Guidelines',
    desc:'Cross-maps training data provenance chain to EU AI Act Article 10 data governance requirements for high-risk AI, FTC Act Section 5 (unfair or deceptive acts) applied to AI performance claims, and EEOC Uniform Guidelines on Employee Selection Procedures (29 CFR Part 1607). A company claiming its hiring AI "achieves 92% recall with no disparate impact" without an adversarially verifiable training data provenance chain is making a claim the regulator cannot independently verify. The TDA-PR binds the claim to the sealed evidence. Bridges FAM-TDP into GPC-CR.',
    ext:'Bridges FAM-TDP into GPC-CR cross-domain root (GP-#143)',
    color:'text-violet-400', border:'border-violet-500/50', bg:'bg-violet-500/12',
    icon:<ShieldCheck className="w-5 h-5"/>,
  },
];

type BiasStatus = 'PASS'|'BORDERLINE'|'FAIL'|'CRITICAL';
type LabelQuality = 'HIGH'|'ACCEPTABLE'|'LOW'|'CONTAMINATED';
const BIAS_CLS: Record<BiasStatus,string> = { PASS:'text-emerald-400', BORDERLINE:'text-amber-400', FAIL:'text-orange-400', CRITICAL:'text-red-400' };
const LAB_CLS: Record<LabelQuality,string> = { HIGH:'text-emerald-400', ACCEPTABLE:'text-teal-400', LOW:'text-amber-400', CONTAMINATED:'text-red-400' };

interface TdpTick {
  tick: number;
  biasStatus: BiasStatus;
  disparateImpact: number;
  labelQuality: LabelQuality;
  kappa: number;
  splitContaminated: boolean;
  demographicHash: string;
  prvTag: string;
  tdaTag: string;
  verdict: 'VERIFIED'|'REJECTED';
}

function buildTdpTick(tick: number): TdpTick {
  const BIAS_STATUSES: BiasStatus[] = ['PASS','PASS','BORDERLINE','FAIL','CRITICAL','BORDERLINE'];
  const LAB_QUALITIES: LabelQuality[] = ['HIGH','ACCEPTABLE','ACCEPTABLE','LOW','CONTAMINATED','HIGH'];
  const biasStatus: BiasStatus = BIAS_STATUSES[djb2(`bs-${tick}`) % 6];
  const disparateImpact = biasStatus === 'CRITICAL' ? sf(0.50, 0.68, `di-${tick}`) :
    biasStatus === 'FAIL' ? sf(0.68, 0.79, `di-${tick}`) :
    biasStatus === 'BORDERLINE' ? sf(0.79, 0.85, `di-${tick}`) : sf(0.85, 1.05, `di-${tick}`);
  const labelQuality: LabelQuality = LAB_QUALITIES[djb2(`lq-${tick}`) % 6];
  const kappa = labelQuality === 'HIGH' ? sf(0.75, 0.92, `ka-${tick}`) :
    labelQuality === 'ACCEPTABLE' ? sf(0.55, 0.75, `ka-${tick}`) :
    labelQuality === 'LOW' ? sf(0.30, 0.55, `ka-${tick}`) : sf(0.10, 0.30, `ka-${tick}`);
  const splitContaminated = djb2(`sc-${tick}`) % 9 === 0;
  const demographicHash = mockTag(`DSC-${tick}-${disparateImpact.toFixed(3)}`).slice(0, 12);
  const alarm = disparateImpact < 0.8 || labelQuality === 'CONTAMINATED' || splitContaminated;
  const prvTag = mockTag(`PRV-${tick}-${demographicHash}-${biasStatus}`);
  const tdaTag = mockTag(`TDA-${tick}-${prvTag}-${kappa.toFixed(2)}`);
  const verdict: TdpTick['verdict'] = alarm && djb2(`vt-${tick}`) % 3 === 0 ? 'REJECTED' : 'VERIFIED';
  return { tick, biasStatus, disparateImpact, labelQuality, kappa, splitContaminated, demographicHash, prvTag, tdaTag, verdict };
}

function TrainingDataDemo() {
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  const [history, setHistory] = useState<TdpTick[]>([]);
  const tickRef = useRef(0);
  const runTick = useCallback(() => { const t = ++tickRef.current; setTick(t); setHistory(prev => [buildTdpTick(t), ...prev].slice(0, 16)); }, []);
  useEffect(() => { runTick(); if (!running) return; const id = setInterval(runTick, 1400); return () => clearInterval(id); }, [running, runTick]);
  const latest = history[0];

  return (
    <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/50 bg-cyan-500/14 px-3 py-1 text-xs font-mono text-cyan-400 mb-2">
            <Activity className="w-3 h-3 animate-pulse"/>DSC-CR · LAB-SR · SPL-AR · BIA-CR · browser-simulated
          </div>
          <h2 className="text-xl font-bold">Data Provenance Gate — EU AI Act Article 10 Demo</h2>
          <p className="text-xs text-muted-foreground mt-1">Demographic composition · labeling quality · split integrity · bias assessment · PRV-BR receipt per dataset cycle</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground/50">tick #{tick}</span>
          <button onClick={() => setRunning(v => !v)} className={`text-xs font-mono border rounded px-3 py-1.5 transition-colors ${running ? 'border-cyan-500/40 text-cyan-400 hover:bg-cyan-500/10' : 'border-border text-muted-foreground'}`}>
            {running ? '⏸ PAUSE' : '▶ RUN'}
          </button>
        </div>
      </div>

      {latest && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          {[
            { label:'Bias Status', value:latest.biasStatus, cls:BIAS_CLS[latest.biasStatus], sub:`Disparate impact: ${latest.disparateImpact.toFixed(3)}`, alarm:latest.biasStatus==='FAIL'||latest.biasStatus==='CRITICAL' },
            { label:'Label Quality', value:latest.labelQuality, cls:LAB_CLS[latest.labelQuality], sub:`Fleiss κ: ${latest.kappa.toFixed(3)}`, alarm:latest.labelQuality==='CONTAMINATED' },
            { label:'Split Integrity', value:latest.splitContaminated?'CONTAMINATED':'CLEAN', cls:latest.splitContaminated?'text-red-400 font-bold':'text-emerald-400', sub:'Train/test overlap check', alarm:latest.splitContaminated },
            { label:'Demo Hash', value:latest.demographicHash+'…', cls:'text-cyan-400', sub:'Dataset demographic anchor', alarm:false },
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
        <div className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 p-5 mb-5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest">PRV-BR Receipt — EU AI Act Article 10 Regulator View</p>
            <span className={`text-[13px] font-mono border rounded px-2 py-0.5 ${latest.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/50':'text-red-400 border-red-500/50'}`}>{latest.verdict}</span>
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[13px] font-mono">
            {[
              { k:'prvTag', v:latest.prvTag, cls:'text-cyan-400' },
              { k:'tdaTag', v:latest.tdaTag, cls:'text-violet-400' },
              { k:'receipt', v:'PRV-BR · FAM-TDP · GP-#244', cls:'text-blue-400' },
              { k:'standard', v:'EU AI Act Article 10 · FTC Act §5', cls:'' },
              { k:'biasStatus', v:`${latest.biasStatus} (DI: ${latest.disparateImpact.toFixed(3)})`, cls:BIAS_CLS[latest.biasStatus] },
              { k:'splitIntegrity', v:latest.splitContaminated?'CONTAMINATED — CHAIN DIVERGENCE':'clean', cls:latest.splitContaminated?'text-red-400 font-bold':'' },
            ].map(({ k, v, cls }) => (
              <div key={k} className="flex justify-between gap-2"><span className="opacity-50 shrink-0">{k}</span><span className={`truncate ${cls}`}>{v}</span></div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border/40 bg-background/50 overflow-hidden">
        <div className="px-4 py-2 border-b border-border/40 flex items-center justify-between">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/60">PRV-BR chain log — data provenance per dataset construction cycle</span>
          <span className="text-[13px] font-mono text-muted-foreground/40">DSC+LAB+SPL+BIA · CRTA per version</span>
        </div>
        <div className="max-h-48 overflow-y-auto">
          <AnimatePresence initial={false}>
            {history.map((m, i) => (
              <motion.div key={m.tick} initial={{ opacity:0, x:-8 }} animate={{ opacity:1, x:0 }} transition={{ duration:0.25 }}
                className={`flex items-center gap-3 px-4 py-2 text-[13px] font-mono border-b border-border/20 last:border-0 ${i===0?'bg-cyan-500/10':''}`}>
                <span className="text-muted-foreground/40 shrink-0">#{m.tick.toString().padStart(4,'0')}</span>
                <span className={`shrink-0 px-1.5 py-px rounded border text-[13px] ${m.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/50':'text-red-400 border-red-500/50'}`}>{m.verdict}</span>
                <span className={`shrink-0 ${BIAS_CLS[m.biasStatus]}`}>{m.biasStatus}</span>
                <span className={`shrink-0 ${LAB_CLS[m.labelQuality]}`}>κ={m.kappa.toFixed(2)}</span>
                {m.splitContaminated && <span className="shrink-0 text-red-400 font-bold text-[13px]">CONTAM!</span>}
                {m.disparateImpact < 0.8 && <span className="shrink-0 text-red-400 font-bold text-[13px]">DI!</span>}
                <span className="text-cyan-400/70 truncate">{m.prvTag}</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

const COMPLIANCE_ROWS = [
  { std:'EU AI Act Article 10', clause:'Training data governance documentation', pcm:'DSC-CR', id:'GP-#240', color:'text-cyan-400' },
  { std:'FTC AI Guidance 2024', clause:'Demographic representativeness basis', pcm:'DSC-CR', id:'GP-#240', color:'text-cyan-400' },
  { std:'EU AI Act Article 10 §3', clause:'Data quality labeling documentation', pcm:'LAB-SR', id:'GP-#241', color:'text-teal-400' },
  { std:'ISO/IEC 42001', clause:'AI management data quality process', pcm:'LAB-SR', id:'GP-#241', color:'text-teal-400' },
  { std:'EU AI Act Article 10 §4', clause:'Test set independence verification', pcm:'SPL-AR', id:'GP-#242', color:'text-emerald-400' },
  { std:'NIST AI RMF Measure 2.5', clause:'AI system performance evaluation', pcm:'SPL-AR', id:'GP-#242', color:'text-emerald-400' },
  { std:'EU AI Act Article 10 §5', clause:'Bias examination requirement', pcm:'BIA-CR', id:'GP-#243', color:'text-amber-400' },
  { std:'EEOC Uniform Guidelines 29 CFR 1607', clause:'4/5ths disparate impact rule', pcm:'BIA-CR', id:'GP-#243', color:'text-amber-400' },
  { std:'EU AI Act Article 10 + FTC Act §5', clause:'Unified data provenance package', pcm:'PRV-BR', id:'GP-#244', color:'text-blue-400' },
  { std:'EU AI Act + FTC + EEOC', clause:'Full training data audit receipt', pcm:'TDA-PR', id:'GP-#245', color:'text-violet-400' },
];

const CHAIN_BRIDGES = [
  { from:'FAM-TDP DSC + LAB + SPL + BIA', to:'PRV-BR · GP-#244', desc:'Four training data governance families fused into a unified EU AI Act Article 10 investigation package per dataset version. An EEOC investigator examining a hiring AI for disparate impact gets one receipt — sealed evidence of the training data\'s demographic composition, labeling quality, split integrity, and bias assessment results. Not a self-prepared documentation package. Not a report from an auditor the operator selected. Hardware-rooted and adversarially verifiable.', color:'border-blue-500/50 text-blue-400' },
  { from:'FAM-TDP PRV-BR + FAM-AIG MVR-SR', to:'AI Lifecycle End-to-End Chain', desc:'Training data provenance and inference governance bridge together. The model artifact hash in FAM-AIG INF-CR traces to the FAM-TDP PRV-BR via MVR-SR — connecting inference governance to training data provenance in one continuous chain. A regulator can verify not just how a model decided today, but that the model that decided was built on data with the documented demographic composition and bias metrics.', color:'border-cyan-500/50 text-cyan-400' },
  { from:'FAM-TDP TDA-PR #245 + FAM-AIG + FAM-MDS', to:'GPC-CR AI Lifecycle Governance Root', desc:'Training data provenance bridges into the GPC-CR alongside inference governance (FAM-AIG) and model drift surveillance (FAM-MDS). EU AI Act lifecycle requirements — training data, runtime governance, and post-deployment monitoring — all adversarially verifiable under one Guardian Posse cross-domain root per wear epoch.', color:'border-violet-500/50 text-violet-400' },
];

function ComplianceTicker() {
  const items = [
    { std:'EU AI Act Article 10 Data Governance', receipt:'DSC-CR', color:'text-cyan-400' },
    { std:'FTC AI Guidance Representativeness', receipt:'DSC-CR', color:'text-cyan-400' },
    { std:'EU AI Act Article 10 §3 Labeling', receipt:'LAB-SR', color:'text-teal-400' },
    { std:'ISO/IEC 42001 AI Management', receipt:'LAB-SR', color:'text-teal-400' },
    { std:'EU AI Act Article 10 §4 Test Set', receipt:'SPL-AR', color:'text-emerald-400' },
    { std:'EU AI Act Article 10 §5 Bias', receipt:'BIA-CR', color:'text-amber-400' },
    { std:'EEOC 29 CFR Part 1607 4/5ths Rule', receipt:'BIA-CR', color:'text-amber-400' },
    { std:'EU AI Act + FTC + EEOC Unified', receipt:'TDA-PR', color:'text-violet-400' },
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

export default function TrainingDataChain() {
  const [selected, setSelected] = useState<InnovationItem | null>(null);
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />
      <section className="relative pt-32 pb-20 overflow-hidden">
        <HeroData />
        <div className="relative z-10 text-center max-w-4xl mx-auto px-6">
          <motion.div variants={fade} initial="hidden" animate="show"
            className="inline-flex items-center gap-2 rounded-full border border-cyan-500/50 bg-cyan-500/14 px-4 py-1.5 text-xs font-mono text-cyan-400 mb-6">
            <Database className="w-3.5 h-3.5 animate-pulse"/>FAM-TDP · GP-#240–#245 · preparing
          </motion.div>
          <motion.h1 variants={fade} initial="hidden" animate="show" transition={{ delay:0.08 }}
            className="text-4xl sm:text-6xl font-bold tracking-tight mb-4">
            Training Data <span className="text-cyan-400">Provenance</span> Chain
          </motion.h1>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{ delay:0.14 }}
            className="text-base sm:text-lg font-semibold text-foreground/70 tracking-wide mb-2">
            <PcmRtos />-Sealed Dataset Composition · Labeling Quality · Split Integrity · Bias Assessment
          </motion.p>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{ delay:0.22 }}
            className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed">
            Amazon's recruiting AI encoded gender bias because it was trained on historically male-dominated
            resume data. The training data provenance was entirely internal. No external regulator
            could verify what was in the dataset, how it was labeled, or whether the bias assessment
            claimed was accurate. The DSC-CR seals demographic composition at dataset construction time —
            before any model training begins.
          </motion.p>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ delay:0.28 }}
            className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {['6 FAM-TDP Inventions','EU AI Act Article 10','FTC AI Guidance 2024','EEOC 4/5ths Rule','ISO/IEC 42001'].map(label => (
              <span key={label} className="inline-flex items-center gap-1.5 border border-cyan-500/40 rounded-full px-3 py-1 text-xs font-mono text-cyan-400 bg-cyan-500/12">
                <ShieldCheck className="w-3 h-3"/>{label}
              </span>
            ))}
          </motion.div>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ delay:0.34 }}
            className="mt-8 max-w-2xl mx-auto rounded-xl border border-red-500/45 bg-red-500/5 p-5 text-left">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5"/>
              <div>
                <p className="text-sm font-semibold text-red-400 mb-1">Amazon recruiting AI — 2018 · gender bias in training data · no external audit path existed</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Amazon trained a machine learning recruiting tool on a decade of hiring decisions — a dataset
                  that was predominantly male because the tech industry was predominantly male. The model learned
                  to penalize applications that included "women's" and downgraded graduates of all-women's colleges.
                  Amazon discovered this through internal testing and scrapped the project in 2018.
                  EU AI Act Article 10 now requires documentation of training data composition.
                  That documentation is still self-reported. The DSC-CR seals it at construction time.
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <ComplianceTicker />
      <TrainingDataDemo />

      <section className="max-w-5xl mx-auto px-6 py-12 border-t border-border/30">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/50 bg-cyan-500/14 px-4 py-1.5 text-xs font-mono text-cyan-400 mb-4">
            <Zap className="w-3.5 h-3.5"/>FAM-TDP — 6 training data provenance innovations
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold"><PcmRtos /> Training Data Provenance Innovations</h2>
        </div>
        <motion.div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
          variants={{ show:{ transition:{ staggerChildren:0.07 } } }} initial="hidden" whileInView="show" viewport={{ once:true, margin:'-60px' }}>
          {TDP_INNOVATIONS.map(inv => (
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
            Demo is browser-simulated — no live EU AI Act registry, FTC enforcement system, or real training dataset.
            FAM-TDP inventions GP-#240–#245 are in <span className="font-mono text-cyan-400">preparing</span> stage.
            The Amazon recruiting AI incident is documented (Reuters, October 2018). EU AI Act Article 10 
            is in effect with enforcement beginning August 2026. EEOC 29 CFR Part 1607 is current law.
            Production deployment requires integration with the dataset construction pipeline at dataset
            build time — before any training run begins.
          </p>
        </div>
      </section>

      <footer className="border-t border-border/30 mt-8 py-8 text-center text-xs text-muted-foreground/40 font-mono">
        Guardian Posse™ Training Data Chain · FAM-TDP · GP-#240–#245 · EU AI Act Article 10 · FTC Act §5 · EEOC 29 CFR Part 1607
      </footer>
      <InnovationModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
