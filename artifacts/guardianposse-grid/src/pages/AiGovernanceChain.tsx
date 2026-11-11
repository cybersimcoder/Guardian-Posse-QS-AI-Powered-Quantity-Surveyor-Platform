// AiGovernanceChain.tsx
// PCM^rtos × AI Inference Governance Chain
// FAM-AIG inventions GP-#234–#239 (preparing)
// Inspector viewpoint: EU AI Act Article 72, NYC LL144, operator-controlled logs

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity, GitMerge, ShieldCheck, Zap, Eye,
  ArrowRight, AlertTriangle, Cpu, FileText, Scale, BarChart2,
} from 'lucide-react';
import { AIGovAmbient } from "@/components/AIGovAmbient";
import { InnovationModal, type InnovationItem } from "@/components/InnovationModal";
import { GpAiBrandBar } from "@/components/GpAiBrandBar";

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function mockTag(d: string): string {
  const h = djb2(d), h2 = djb2(d + '|aig');
  return h.toString(16).padStart(8,'0') + djb2(d+'ch').toString(16).padStart(4,'0') + '…' + h2.toString(16).slice(-4);
}
function sf(min: number, max: number, seed: string): number {
  return min + (djb2(seed) % 10000) / 10000 * (max - min);
}

function PcmRtos() {
  return <span>PCM<sup className="font-mono text-violet-400 text-[0.55em] tracking-wider align-super">rtos</sup></span>;
}
const fade = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };

function HeroAI() {
  const [t, setT] = useState(0);
  useEffect(() => { const id = setInterval(() => setT(p => p + 1), 40); return () => clearInterval(id); }, []);
  return (
    <>
      <div className="absolute inset-0 pointer-events-none opacity-15 overflow-hidden flex items-center justify-center">
        <svg width="600" height="110" viewBox="0 0 600 110">
          {/* Neural net suggestion */}
          {[80, 180, 300, 420, 520].map((x, col) => {
            const nodes = col === 0 ? [25,45,65,85] : col === 4 ? [45, 65] : [30,50,70,90];
            return nodes.map((y, ni) => (
              <circle key={`${col}-${ni}`} cx={x} cy={y} r="6"
                fill={col === 4 ? 'rgba(167,139,250,0.4)' : 'rgba(167,139,250,0.12)'}
                stroke="rgba(167,139,250,0.5)" strokeWidth="1"
                opacity={0.4 + Math.sin((t / 30 + col * 0.7 + ni * 0.5)) * 0.3}/>
            ));
          })}
          {/* Edges */}
          {[[80,45,180,50],[80,65,180,70],[180,50,300,50],[180,70,300,70],[300,50,420,50],[300,70,420,70],[420,50,520,55],[420,70,520,55]].map(([x1,y1,x2,y2],i) => (
            <line key={i} x1={x1} y1={y1} x2={x2} y2={y2}
              stroke="rgba(167,139,250,0.25)" strokeWidth="0.8"
              opacity={0.3 + Math.sin(t / 20 + i * 0.4) * 0.2}/>
          ))}
          {/* CRTA tag pulsing at output */}
          <rect x="490" y="38" width="70" height="34" rx="4" fill="rgba(167,139,250,0.1)" stroke="rgba(167,139,250,0.5)" strokeWidth="0.8"
            opacity={0.5 + Math.sin(t / 25) * 0.3}/>
          <text x="525" y="58" fontSize="7" fill="rgba(167,139,250,0.8)" textAnchor="middle" fontFamily="monospace">CRTA</text>
          <text x="525" y="66" fontSize="6" fill="rgba(167,139,250,0.5)" textAnchor="middle" fontFamily="monospace">INF-CR</text>
        </svg>
      </div>
      <div className="absolute inset-0 pointer-events-none">
        {[0,1,2,3].map(n => (
          <motion.div key={n} className="absolute rounded-full border border-violet-500/12"
            style={{ top:'50%', left:'50%', transform:'translate(-50%,-50%)' }}
            animate={{ width:['30px','750px'], height:['30px','750px'], opacity:[0.4,0] }}
            transition={{ duration:5.5, repeat:Infinity, delay:n*1.37, ease:'linear' }}/>
        ))}
      </div>
    </>
  );
}

const AIG_INNOVATIONS = [
  {
    id:'GP-#234', code:'INF-CR', family:'FAM-AIG',
    title:'Inference CRTA Receipt',
    standard:'EU AI Act Article 72 · NIST AI RMF Measure',
    desc:'Model version hash (SHA-256 of ONNX artifact), input feature vector hash, inference output logits, and confidence score sealed at inference time as a wear-epoch-rooted CRTA receipt — before the result is written to any operator database. EU AI Act Article 72 requires high-risk AI systems to maintain logs of their operation. The logs are maintained by the system operator. A regulator investigating why a hiring AI systematically rejected candidates from certain universities reviews logs the employer controls. The INF-CR is sealed at the inference runtime — model artifact, inputs, and output in one tamper-evident chain receipt per decision.',
    ext:'Extends Nucleus CRTA iterative chain (GP-#154)',
    color:'text-violet-400', border:'border-violet-500/50', bg:'bg-violet-500/12',
    icon:<Cpu className="w-5 h-5"/>,
  },
  {
    id:'GP-#235', code:'MVR-SR', family:'FAM-AIG',
    title:'Model Version Registry Sync Receipt',
    standard:'EU AI Act Article 72 · NYC Local Law 144',
    desc:'Model artifact SHA-256, ONNX export hash, deployment timestamp, and environment configuration hash co-bound in a sync receipt per model deployment event. NYC Local Law 144 (effective 2023) requires employers using automated employment decision tools to conduct bias audits by an "independent" auditor. The independent auditor tests a model the employer provides for testing. There is no adversarially verifiable chain confirming the model provided for audit matches the model deployed in production hiring decisions. The MVR-SR binds artifact hash to deployment event at registry write time.',
    ext:'Extends SpiderClaw GPC-CR deployment attestation (GP-#143)',
    color:'text-purple-400', border:'border-purple-500/50', bg:'bg-purple-500/12',
    icon:<Activity className="w-5 h-5"/>,
  },
  {
    id:'GP-#236', code:'DEC-AR', family:'FAM-AIG',
    title:'Decision Attestation Receipt',
    standard:'EU AI Act Article 86 · EEOC AI Hiring Guidance',
    desc:'Inference output class (HIRE / REJECT / REVIEW), human override flag, override reason code, and decision timestamp sealed per employment decision event. EEOC\'s 2023 Technical Assistance on automated systems in employment: employers must be able to identify decisions made by AI and demonstrate the system doesn\'t create unlawful disparate impact. When an employer is sued for discriminatory AI-assisted hiring, the question "was this applicant rejected by the AI or by a human overriding the AI" is answered from records the employer maintains. The DEC-AR seals the decision with the model version and human-override flag at decision time.',
    ext:'Extends OPM-CR compliance manifest binding (GP-#162)',
    color:'text-indigo-400', border:'border-indigo-500/50', bg:'bg-indigo-500/12',
    icon:<Scale className="w-5 h-5"/>,
  },
  {
    id:'GP-#237', code:'EXP-CR', family:'FAM-AIG',
    title:'Explanation CRTA Receipt',
    standard:'EU AI Act Article 86 · GDPR Article 22',
    desc:'SHAP feature attribution scores, decision boundary description, top adverse action factors, and counterfactual distance sealed with the inference decision as a CRTA receipt. EU AI Act Article 86 grants persons subject to high-risk AI decisions the right to explanation. GDPR Article 22 provides similar rights for automated decisions with significant effects. The explanation is typically generated post-hoc by the operator\'s interpretability tools — LIME, SHAP, integrated gradients — from systems the operator controls. The EXP-CR seals the attribution scores at inference time, bound to the same model version and input hash as the INF-CR.',
    ext:'Extends VeriGate CRTA evidence family (GP-#27)',
    color:'text-fuchsia-400', border:'border-fuchsia-500/50', bg:'bg-fuchsia-500/12',
    icon:<FileText className="w-5 h-5"/>,
  },
  {
    id:'GP-#238', code:'GOV-BR', family:'FAM-AIG',
    title:'AI Governance Bridge Receipt',
    standard:'EU AI Act Article 72 · NIST AI RMF · OMB M-24-10',
    desc:'Bridges INF + MVR + DEC + EXP receipts into a unified EU AI Act / NIST AI RMF investigation package per model deployment period. govHash = sha256(infRoot ∥ mvrRoot ∥ decRoot ∥ expRoot ∥ wearEpoch). A regulator auditing a high-risk AI system gets one chain receipt per deployment period — hardware-rooted evidence covering inference runtime, model version verification, decision records with human override flags, and explanation attributions. OMB M-24-10 (March 2024) requires federal agencies to maintain AI use case inventories and impact assessments — the GOV-BR makes those impact assessments adversarially verifiable.',
    ext:'Bridges FAM-AIG INF + MVR + DEC + EXP into unified governance root',
    color:'text-sky-400', border:'border-sky-500/50', bg:'bg-sky-500/12',
    icon:<GitMerge className="w-5 h-5"/>,
  },
  {
    id:'GP-#239', code:'AIA-PR', family:'FAM-AIG',
    title:'AI Act Compliance Receipt',
    standard:'EU AI Act Title III · NIST AI RMF · OMB M-24-10',
    desc:'Cross-maps AI inference governance chain to EU AI Act Title III (high-risk AI system requirements), NIST AI Risk Management Framework Govern/Map/Measure/Manage functions, and OMB M-24-10 federal AI governance requirements. The compliance receipt binds the specific EU AI Act Annex III high-risk category (employment, credit, essential services, law enforcement) to the inference chain per deployment period. A regulator gets one receipt that identifies the risk category, binds the model artifact hash, and maps each governance requirement to a sealed chain receipt. Bridges FAM-AIG into the GPC-CR cross-domain root.',
    ext:'Bridges FAM-AIG into GPC-CR cross-domain root (GP-#143)',
    color:'text-cyan-400', border:'border-cyan-500/50', bg:'bg-cyan-500/12',
    icon:<ShieldCheck className="w-5 h-5"/>,
  },
];

type DecisionClass = 'HIRE'|'REJECT'|'REVIEW';
type ModelStatus = 'PRODUCTION'|'SHADOW'|'DRIFT'|'RETRAINED';
const DEC_CLS: Record<DecisionClass,string> = { HIRE:'text-emerald-400', REJECT:'text-red-400', REVIEW:'text-amber-400' };
const MDL_CLS: Record<ModelStatus,string> = { PRODUCTION:'text-emerald-400', SHADOW:'text-amber-400', DRIFT:'text-orange-400', RETRAINED:'text-violet-400' };

interface AigTick {
  tick: number;
  decision: DecisionClass;
  modelStatus: ModelStatus;
  modelVersionHash: string;
  confidence: number;
  humanOverride: boolean;
  disparateImpact: number;
  expTag: string;
  govTag: string;
  verdict: 'VERIFIED'|'REJECTED';
}

function buildAigTick(tick: number): AigTick {
  const DECISIONS: DecisionClass[] = ['HIRE','REJECT','REJECT','REVIEW','HIRE','REJECT'];
  const MDL_STATUSES: ModelStatus[] = ['PRODUCTION','PRODUCTION','PRODUCTION','SHADOW','DRIFT','RETRAINED'];
  const decision: DecisionClass = DECISIONS[djb2(`dc-${tick}`) % 6];
  const modelStatus: ModelStatus = MDL_STATUSES[djb2(`ms-${tick}`) % 6];
  const modelVersionHash = 'sha256:' + mockTag(`mv-${tick}-${modelStatus}`).slice(0, 12);
  const confidence = sf(0.51, 0.99, `cf-${tick}`);
  const humanOverride = djb2(`ho-${tick}`) % 7 === 0;
  const disparateImpact = sf(0.68, 1.12, `di-${tick}`);
  const alarm = disparateImpact < 0.8 || modelStatus === 'DRIFT';
  const expTag = mockTag(`EXP-${tick}-${decision}-${confidence.toFixed(3)}`);
  const govTag = mockTag(`GOV-${tick}-${expTag}-${modelStatus}`);
  const verdict: AigTick['verdict'] = alarm && djb2(`vt-${tick}`) % 3 === 0 ? 'REJECTED' : 'VERIFIED';
  return { tick, decision, modelStatus, modelVersionHash, confidence, humanOverride, disparateImpact, expTag, govTag, verdict };
}

function AiGovernanceDemo() {
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  const [history, setHistory] = useState<AigTick[]>([]);
  const tickRef = useRef(0);
  const runTick = useCallback(() => { const t = ++tickRef.current; setTick(t); setHistory(prev => [buildAigTick(t), ...prev].slice(0, 16)); }, []);
  useEffect(() => { runTick(); if (!running) return; const id = setInterval(runTick, 1400); return () => clearInterval(id); }, [running, runTick]);
  const latest = history[0];

  return (
    <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/50 bg-violet-500/14 px-3 py-1 text-xs font-mono text-violet-400 mb-2">
            <Activity className="w-3 h-3 animate-pulse"/>INF-CR · MVR-SR · DEC-AR · EXP-CR · browser-simulated
          </div>
          <h2 className="text-xl font-bold">Inference Audit Gate — EU AI Act Governance Demo</h2>
          <p className="text-xs text-muted-foreground mt-1">Model version · decision class · human override · disparate impact · GOV-BR receipt per inference cycle</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground/50">tick #{tick}</span>
          <button onClick={() => setRunning(v => !v)} className={`text-xs font-mono border rounded px-3 py-1.5 transition-colors ${running ? 'border-violet-500/40 text-violet-400 hover:bg-violet-500/10' : 'border-border text-muted-foreground'}`}>
            {running ? '⏸ PAUSE' : '▶ RUN'}
          </button>
        </div>
      </div>

      {latest && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          {[
            { label:'Decision', value:latest.decision, cls:DEC_CLS[latest.decision], sub:`${(latest.confidence*100).toFixed(1)}% confidence`, alarm:false },
            { label:'Model Status', value:latest.modelStatus, cls:MDL_CLS[latest.modelStatus], sub:latest.modelVersionHash.slice(0,20)+'…', alarm:latest.modelStatus==='DRIFT' },
            { label:'Human Override', value:latest.humanOverride?'YES':'NO', cls:latest.humanOverride?'text-amber-400':'text-muted-foreground', sub:'Override flag co-bound', alarm:latest.humanOverride },
            { label:'Disparate Impact', value:latest.disparateImpact.toFixed(3), cls:latest.disparateImpact<0.8?'text-red-400 font-bold':latest.disparateImpact<0.9?'text-amber-400':'text-emerald-400', sub:'Threshold: 0.80 (4/5ths rule)', alarm:latest.disparateImpact<0.8 },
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
        <div className="rounded-xl border border-violet-500/40 bg-violet-500/10 p-5 mb-5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest">GOV-BR Receipt — EU AI Act Regulator View</p>
            <span className={`text-[13px] font-mono border rounded px-2 py-0.5 ${latest.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/50':'text-red-400 border-red-500/50'}`}>{latest.verdict}</span>
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[13px] font-mono">
            {[
              { k:'expTag', v:latest.expTag, cls:'text-violet-400' },
              { k:'govTag', v:latest.govTag, cls:'text-sky-400' },
              { k:'receipt', v:'GOV-BR · FAM-AIG · GP-#238', cls:'text-cyan-400' },
              { k:'standard', v:'EU AI Act Article 72 · NIST AI RMF', cls:'' },
              { k:'modelStatus', v:latest.modelStatus, cls:MDL_CLS[latest.modelStatus] },
              { k:'disparateImpact', v:latest.disparateImpact<0.8?`${latest.disparateImpact.toFixed(3)} — BELOW 4/5THS`:latest.disparateImpact.toFixed(3), cls:latest.disparateImpact<0.8?'text-red-400 font-bold':'' },
            ].map(({ k, v, cls }) => (
              <div key={k} className="flex justify-between gap-2"><span className="opacity-50 shrink-0">{k}</span><span className={`truncate ${cls}`}>{v}</span></div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border/40 bg-background/50 overflow-hidden">
        <div className="px-4 py-2 border-b border-border/40 flex items-center justify-between">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/60">GOV-BR chain log — AI inference governance per decision cycle</span>
          <span className="text-[13px] font-mono text-muted-foreground/40">INF+MVR+DEC+EXP · CRTA per inference</span>
        </div>
        <div className="max-h-48 overflow-y-auto">
          <AnimatePresence initial={false}>
            {history.map((m, i) => (
              <motion.div key={m.tick} initial={{ opacity:0, x:-8 }} animate={{ opacity:1, x:0 }} transition={{ duration:0.25 }}
                className={`flex items-center gap-3 px-4 py-2 text-[13px] font-mono border-b border-border/20 last:border-0 ${i===0?'bg-violet-500/10':''}`}>
                <span className="text-muted-foreground/40 shrink-0">#{m.tick.toString().padStart(4,'0')}</span>
                <span className={`shrink-0 px-1.5 py-px rounded border text-[13px] ${m.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/50':'text-red-400 border-red-500/50'}`}>{m.verdict}</span>
                <span className={`shrink-0 font-bold ${DEC_CLS[m.decision]}`}>{m.decision}</span>
                <span className={`shrink-0 ${MDL_CLS[m.modelStatus]}`}>{m.modelStatus}</span>
                {m.humanOverride && <span className="shrink-0 text-amber-400 text-[13px]">OVERRIDE</span>}
                {m.disparateImpact < 0.8 && <span className="shrink-0 text-red-400 font-bold text-[13px]">DI!</span>}
                <span className="text-violet-400/70 truncate">{m.govTag}</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

const COMPLIANCE_ROWS = [
  { std:'EU AI Act Article 72', clause:'High-risk AI system logging', pcm:'INF-CR', id:'GP-#234', color:'text-violet-400' },
  { std:'NIST AI RMF Measure', clause:'AI performance measurement', pcm:'INF-CR', id:'GP-#234', color:'text-violet-400' },
  { std:'NYC Local Law 144', clause:'AEDT bias audit model verification', pcm:'MVR-SR', id:'GP-#235', color:'text-purple-400' },
  { std:'EU AI Act Article 72 §5', clause:'Automated decision logging', pcm:'DEC-AR', id:'GP-#236', color:'text-indigo-400' },
  { std:'EEOC AI Hiring Guidance 2023', clause:'Disparate impact demonstration', pcm:'DEC-AR', id:'GP-#236', color:'text-indigo-400' },
  { std:'EU AI Act Article 86', clause:'Right to explanation', pcm:'EXP-CR', id:'GP-#237', color:'text-fuchsia-400' },
  { std:'GDPR Article 22', clause:'Automated decision rights', pcm:'EXP-CR', id:'GP-#237', color:'text-fuchsia-400' },
  { std:'EU AI Act Title III + NIST RMF', clause:'Unified governance package', pcm:'GOV-BR', id:'GP-#238', color:'text-sky-400' },
  { std:'OMB M-24-10', clause:'Federal AI governance inventory', pcm:'AIA-PR', id:'GP-#239', color:'text-cyan-400' },
];

const CHAIN_BRIDGES = [
  { from:'FAM-AIG INF + MVR + DEC + EXP', to:'GOV-BR · GP-#238', desc:'Four AI inference governance families fused into a unified EU AI Act Article 72 investigation package per deployment period. A regulator investigating whether an employer\'s hiring AI created unlawful disparate impact gets one chain receipt — model artifact hash, inference runtime receipts, decision records with human override flags, and explanation attributions. All sealed at runtime, not reconstructed from the employer\'s logs.', color:'border-sky-500/50 text-sky-400' },
  { from:'FAM-AIG INF-CR + FAM-TDP training chain', to:'AI Lifecycle Governance Root', desc:'Inference governance and training data provenance bridge together: the model artifact hash in INF-CR traces back to the training data provenance chain via MVR-SR. A regulator can verify not just how a model decided today, but that the model that decided was trained on the dataset documented in the provenance chain. End-to-end AI lifecycle under one GPC-CR receipt.', color:'border-violet-500/50 text-violet-400' },
  { from:'FAM-AIG AIA-PR #239 + FAM-TDP + FAM-MDS', to:'GPC-CR Cross-Domain AI Governance Root', desc:'AI inference governance, training data provenance, and model drift surveillance all bridge into the GPC-CR. The EU AI Act requires high-risk AI systems to address all three — how the model was trained, how it\'s running, and whether its performance is being monitored. One Guardian Posse cross-domain root makes all three adversarially verifiable per wear epoch.', color:'border-cyan-500/50 text-cyan-400' },
];

function ComplianceTicker() {
  const items = [
    { std:'EU AI Act Article 72 Logging', receipt:'INF-CR', color:'text-violet-400' },
    { std:'NYC Local Law 144 AEDT Audit', receipt:'MVR-SR', color:'text-purple-400' },
    { std:'EEOC AI Hiring Guidance 2023', receipt:'DEC-AR', color:'text-indigo-400' },
    { std:'EU AI Act Article 86 Explanation', receipt:'EXP-CR', color:'text-fuchsia-400' },
    { std:'GDPR Article 22 Automated Decision', receipt:'EXP-CR', color:'text-fuchsia-400' },
    { std:'NIST AI RMF Govern/Measure', receipt:'GOV-BR', color:'text-sky-400' },
    { std:'OMB M-24-10 Federal AI Governance', receipt:'AIA-PR', color:'text-cyan-400' },
    { std:'EU AI Act Title III High-Risk', receipt:'AIA-PR', color:'text-cyan-400' },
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

export default function AiGovernanceChain() {
  const [selected, setSelected] = useState<InnovationItem | null>(null);
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />
      <section className="relative pt-32 pb-20 overflow-hidden">
        <HeroAI />
        <div className="relative z-10 text-center max-w-4xl mx-auto px-6">
          <motion.div variants={fade} initial="hidden" animate="show"
            className="inline-flex items-center gap-2 rounded-full border border-violet-500/50 bg-violet-500/14 px-4 py-1.5 text-xs font-mono text-violet-400 mb-6">
            <Cpu className="w-3.5 h-3.5 animate-pulse"/>FAM-AIG · GP-#234–#239 · preparing
          </motion.div>
          <motion.h1 variants={fade} initial="hidden" animate="show" transition={{ delay:0.08 }}
            className="text-4xl sm:text-6xl font-bold tracking-tight mb-4">
            AI Inference <span className="text-violet-400">Governance</span> Chain
          </motion.h1>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{ delay:0.14 }}
            className="text-base sm:text-lg font-semibold text-foreground/70 tracking-wide mb-2">
            <PcmRtos />-Sealed Inference Runtime · Model Version · Decision Record · Explanation Attribution
          </motion.p>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{ delay:0.22 }}
            className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed">
            A regulator investigates a hiring AI for disparate impact. The employer produces logs.
            The logs show the model ran correctly. The logs are maintained by the employer.
            There is no adversarially verifiable chain from model artifact to decision output.
            The INF-CR is sealed at inference time — model version, inputs, and output in one receipt,
            before the result reaches any system the employer controls.
          </motion.p>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ delay:0.28 }}
            className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {['6 FAM-AIG Inventions','EU AI Act Article 72','NYC Local Law 144','GDPR Article 22','OMB M-24-10'].map(label => (
              <span key={label} className="inline-flex items-center gap-1.5 border border-violet-500/40 rounded-full px-3 py-1 text-xs font-mono text-violet-400 bg-violet-500/12">
                <ShieldCheck className="w-3 h-3"/>{label}
              </span>
            ))}
          </motion.div>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ delay:0.34 }}
            className="mt-8 max-w-2xl mx-auto rounded-xl border border-red-500/45 bg-red-500/5 p-5 text-left">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5"/>
              <div>
                <p className="text-sm font-semibold text-red-400 mb-1">Amazon recruiting AI — 2018 · systematic gender bias · internal discovery, never public audit</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Amazon built a machine learning recruiting tool trained on a decade of resumes — mostly from men.
                  The system learned to penalize resumes that included the word "women's" and downgraded
                  graduates of all-women's colleges. Amazon discovered this internally and scrapped the system.
                  No external regulator audited it. No independent party could have verified what model ran,
                  on what inputs, or what it decided — the entire chain lived in Amazon's own systems.
                  The INF-CR would seal each inference before it reached the recruiting database.
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <div className="max-w-5xl mx-auto px-6 py-6">
        <GpAiBrandBar accent="violet" context="AI inference governance chain" />
      </div>
      <ComplianceTicker />
      <AiGovernanceDemo />

      <section className="max-w-5xl mx-auto px-6 py-12 border-t border-border/30">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/50 bg-violet-500/14 px-4 py-1.5 text-xs font-mono text-violet-400 mb-4">
            <Zap className="w-3.5 h-3.5"/>FAM-AIG — 6 AI inference governance innovations
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold"><PcmRtos /> AI Governance Innovations</h2>
        </div>
        <motion.div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
          variants={{ show:{ transition:{ staggerChildren:0.07 } } }} initial="hidden" whileInView="show" viewport={{ once:true, margin:'-60px' }}>
          {AIG_INNOVATIONS.map(inv => (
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
            Demo is browser-simulated — no live EU AI Act registry, EEOC system, or real inference runtime.
            FAM-AIG inventions GP-#234–#239 are in <span className="font-mono text-violet-400">preparing</span> stage.
            The Amazon recruiting AI incident is documented (Reuters, October 2018). EU AI Act enforcement
            begins August 2026. NYC Local Law 144 is in effect. Production deployment requires integration
            with the AI inference runtime at the decision point — before outputs reach any operator-controlled
            logging system.
          </p>
        </div>
      </section>

      <footer className="border-t border-border/30 mt-8 py-8 text-center text-xs text-muted-foreground/40 font-mono">
        Guardian Posse™ AI Governance Chain · FAM-AIG · GP-#234–#239 · EU AI Act Article 72 · NIST AI RMF · OMB M-24-10
      </footer>
      <InnovationModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
