// AiExplainabilityChain.tsx
// PCM^rtos × AI Explainability & Right to Contestation Chain
// FAM-AEX inventions GP-#252–#257 (preparing)
// Inspector viewpoint: EU AI Act Article 86, GDPR Article 22, FCRA, Apple Card 2019

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity, GitMerge, ShieldCheck, Zap, Eye,
  ArrowRight, AlertTriangle, Cpu, FileText, Scale, MessageSquare,
} from 'lucide-react';
import { AIGovAmbient } from "@/components/AIGovAmbient";
import { InnovationModal, type InnovationItem } from "@/components/InnovationModal";

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function mockTag(d: string): string {
  const h = djb2(d), h2 = djb2(d + '|aex');
  return h.toString(16).padStart(8,'0') + djb2(d+'cx').toString(16).padStart(4,'0') + '…' + h2.toString(16).slice(-4);
}
function sf(min: number, max: number, seed: string): number {
  return min + (djb2(seed) % 10000) / 10000 * (max - min);
}

function PcmRtos() {
  return <span>PCM<sup className="font-mono text-pink-400 text-[0.55em] tracking-wider align-super">rtos</sup></span>;
}
const fade = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };

function HeroAEX() {
  const [t, setT] = useState(0);
  useEffect(() => { const id = setInterval(() => setT(p => p + 1), 40); return () => clearInterval(id); }, []);
  return (
    <>
      <div className="absolute inset-0 pointer-events-none opacity-15 overflow-hidden flex items-center justify-center">
        <svg width="620" height="110" viewBox="0 0 620 110">
          {/* Decision tree suggestion */}
          {[80, 220, 360, 500].map((x, col) => {
            const nodes = col === 0 ? [55] : col === 1 ? [30, 80] : col === 2 ? [20, 55, 90] : [30, 55, 80];
            return nodes.map((y, ni) => (
              <circle key={`${col}-${ni}`} cx={x} cy={y} r="8"
                fill={col === 3 ? 'rgba(244,114,182,0.35)' : 'rgba(244,114,182,0.08)'}
                stroke="rgba(244,114,182,0.5)" strokeWidth="1"
                opacity={0.4 + Math.sin((t / 30 + col * 0.8 + ni * 0.6)) * 0.3}/>
            ));
          })}
          {[[80,55,220,30],[80,55,220,80],[220,30,360,20],[220,30,360,55],[220,80,360,55],[220,80,360,90],
            [360,20,500,30],[360,55,500,55],[360,90,500,80]].map(([x1,y1,x2,y2],i) => (
            <line key={i} x1={x1} y1={y1} x2={x2} y2={y2}
              stroke="rgba(244,114,182,0.25)" strokeWidth="0.8"
              opacity={0.3 + Math.sin(t / 20 + i * 0.4) * 0.2}/>
          ))}
          <rect x="475" y="39" width="80" height="34" rx="4" fill="rgba(244,114,182,0.1)" stroke="rgba(244,114,182,0.5)" strokeWidth="0.8"
            opacity={0.5 + Math.sin(t / 25) * 0.3}/>
          <text x="515" y="59" fontSize="7" fill="rgba(244,114,182,0.8)" textAnchor="middle" fontFamily="monospace">CRTA</text>
          <text x="515" y="67" fontSize="6" fill="rgba(244,114,182,0.5)" textAnchor="middle" fontFamily="monospace">CFD-CR</text>
        </svg>
      </div>
      <div className="absolute inset-0 pointer-events-none">
        {[0,1,2,3].map(n => (
          <motion.div key={n} className="absolute rounded-full border border-pink-500/12"
            style={{ top:'50%', left:'50%', transform:'translate(-50%,-50%)' }}
            animate={{ width:['30px','750px'], height:['30px','750px'], opacity:[0.4,0] }}
            transition={{ duration:5.5, repeat:Infinity, delay:n*1.37, ease:'linear' }}/>
        ))}
      </div>
    </>
  );
}

const AEX_INNOVATIONS = [
  {
    id:'GP-#252', code:'CFD-CR', family:'FAM-AEX',
    title:'Counterfactual Decision CRTA Receipt',
    standard:'EU AI Act Article 86 · GDPR Article 22 · FCRA §615',
    desc:'Counterfactual inputs (minimum feature change to reverse the decision), decision boundary distance, and sensitivity score sealed at inference time as a CRTA receipt bound to the same model version and input hash as the inference record. EU AI Act Article 86 requires providers of high-risk AI systems to explain decisions to affected persons. The explanation is typically generated post-hoc by the operator\'s interpretability tools from systems the operator controls. When Goldman Sachs\'s credit scoring algorithm in the Apple Card gave women dramatically lower limits than their husbands with identical finances (2019), the algorithm\'s explanation mechanism was proprietary and post-hoc. There was no adversarially verifiable chain from the credit decision to the counterfactual explanation provided. The CFD-CR seals the counterfactual at inference time — bound to model version, input hash, and output logits — before any operator system receives the result.',
    ext:'Extends Nucleus CRTA iterative chain (GP-#154)',
    color:'text-pink-400', border:'border-pink-500/50', bg:'bg-pink-500/12',
    icon:<Cpu className="w-5 h-5"/>,
  },
  {
    id:'GP-#253', code:'ADV-SR', family:'FAM-AEX',
    title:'Adverse Action Sync Receipt',
    standard:'FCRA §615 · ECOA Reg B · EU AI Act Article 86',
    desc:'Adverse action code, specific input factor weights, statistical basis, and applicable regulation citation sealed at decision time per adverse action event. FCRA §615 requires creditors to send adverse action notices stating the principal reasons for a credit denial. ECOA Regulation B §202.9 requires similar notices for credit applications. In the Apple Card case, a New York state banking regulator opened an investigation. The investigation found that the algorithm\'s adverse action codes stated reasons like "spending patterns" without verifiable binding to actual model feature weights. Retroactive selection of the adverse action codes to match a legally defensible narrative could not be excluded. The ADV-SR seals the top adverse action factors and their model-computed weights at decision time — the stated reason must match the computed reason at the moment the decision was made.',
    ext:'Extends VeriGate decision binding (GP-#143)',
    color:'text-rose-400', border:'border-rose-500/50', bg:'bg-rose-500/12',
    icon:<Activity className="w-5 h-5"/>,
  },
  {
    id:'GP-#254', code:'CON-AR', family:'FAM-AEX',
    title:'Contestation Attestation Receipt',
    standard:'EU AI Act Article 86 · GDPR Article 22(3) · FCRA §623',
    desc:'Contestation event (subjectId, decisionId, contestationReason, filedAt), operator response type, outcome classification, and resolution timeline sealed per contestation cycle. GDPR Article 22(3) requires controllers to implement the right to obtain human intervention, express the subject\'s point of view, and contest the decision. EU AI Act Article 86 reinforces this for high-risk AI. In practice, a human reviewing a contested AI credit decision has access to the AI\'s output and logs — both controlled by the creditor. There is no adversarially verifiable chain proving (a) that the human reviewer actually looked at the specific inference receipt, (b) that the stated reason for the original decision matches the model\'s actual computation, or (c) that the contestation outcome was not influenced by retroactive log adjustment. The CON-AR seals the contestation chain at filing time — contestation is filed against the cryptographic receipt of the decision, not against a mutable log.',
    ext:'Extends OPM-CR compliance manifest (GP-#162)',
    color:'text-fuchsia-400', border:'border-fuchsia-500/50', bg:'bg-fuchsia-500/12',
    icon:<MessageSquare className="w-5 h-5"/>,
  },
  {
    id:'GP-#255', code:'AUD-CR', family:'FAM-AEX',
    title:'Audit Log CRTA Receipt',
    standard:'FCRA §620 · EU AI Act Article 72 · NIST AI RMF Govern',
    desc:'Decision audit log entry (logEntryId, decisionId, requestingPartyId, accessTimestamp, accessPurpose) sealed per regulatory audit request cycle. When a regulator or court subpoenas credit decision logs, those logs are produced by the institution under investigation. The audit trail of who accessed the logs, when, and for what purpose is also maintained by the same institution. An institution that becomes aware of a regulatory inquiry has a window to review and potentially adjust log metadata before production. The AUD-CR seals each log access event — a regulator can verify that the logs presented match the logs that existed before the inquiry.',
    ext:'Extends VeriGate CRTA evidence family (GP-#27)',
    color:'text-orange-400', border:'border-orange-500/50', bg:'bg-orange-500/12',
    icon:<Eye className="w-5 h-5"/>,
  },
  {
    id:'GP-#256', code:'EXP-BR', family:'FAM-AEX',
    title:'Explainability Bridge Receipt',
    standard:'EU AI Act Article 86 · GDPR Article 22 · FCRA · ECOA',
    desc:'Bridges CFD-CR counterfactual + ADV-SR adverse action + CON-AR contestation + AUD-CR audit log into a unified right-to-explanation package per affected person per decision period. expHash = sha256(cfdRoot ∥ advRoot ∥ conRoot ∥ audRoot ∥ wearEpoch). A regulator auditing an institution\'s AI explainability compliance gets one chain receipt per affected person: the exact counterfactual explanation generated at inference time, the adverse action codes sealed to model weights, the contestation chain with timeline, and the audit log access chain. Any post-hoc modification to any of the four components produces a divergent expHash.',
    ext:'Bridges FAM-AEX CFD + ADV + CON + AUD into unified explainability root',
    color:'text-sky-400', border:'border-sky-500/50', bg:'bg-sky-500/12',
    icon:<GitMerge className="w-5 h-5"/>,
  },
  {
    id:'GP-#257', code:'AEX-PR', family:'FAM-AEX',
    title:'AI Explainability Receipt',
    standard:'EU AI Act Title III · GDPR Article 22 · FCRA · ECOA Reg B',
    desc:'Cross-maps AI explainability chain to EU AI Act Title III high-risk AI requirements (Article 86 right to explanation), GDPR Article 22(3) right to contestation, FCRA §615 adverse action notice requirements, and ECOA Regulation B credit explanation requirements. The compliance receipt binds the specific regulatory category (credit, employment, essential services) to the explainability chain per affected decision. Bridges FAM-AEX into the GPC-CR cross-domain root — a regulator investigating disparate impact in AI-assisted credit decisions gets one adversarially verifiable chain covering: what the model computed, what explanation was provided at the time, what adverse action codes were issued, and what happened when the decision was contested.',
    ext:'Bridges FAM-AEX into GPC-CR cross-domain root (GP-#143)',
    color:'text-cyan-400', border:'border-cyan-500/50', bg:'bg-cyan-500/12',
    icon:<ShieldCheck className="w-5 h-5"/>,
  },
];

type ContestOutcome = 'PENDING'|'UPHELD'|'REVERSED'|'PARTIALLY_REVERSED';
type AEXDecision = 'APPROVED'|'REJECTED'|'FLAGGED';
const DEC_CLS: Record<AEXDecision,string> = { APPROVED:'text-emerald-400', REJECTED:'text-red-400', FLAGGED:'text-amber-400' };
const OUT_CLS: Record<ContestOutcome,string> = { PENDING:'text-amber-400', UPHELD:'text-red-400', REVERSED:'text-emerald-400', PARTIALLY_REVERSED:'text-orange-400' };

interface AexTick {
  tick: number;
  decision: AEXDecision;
  creditLimit: number;
  spouseLimit: number;
  counterfactualDelta: number;
  adverseFactors: string[];
  contestFiled: boolean;
  contestOutcome: ContestOutcome;
  cfdTag: string;
  expBrTag: string;
  verdict: 'VERIFIED'|'REJECTED';
}

function buildAexTick(tick: number): AexTick {
  const DECISIONS: AEXDecision[] = ['APPROVED','REJECTED','REJECTED','FLAGGED','APPROVED','REJECTED'];
  const FACTORS = [['spending_pattern','income_ratio'],['credit_utilization','payment_history'],['account_age','debt_ratio'],['spending_pattern','account_diversity']];
  const OUTCOMES: ContestOutcome[] = ['PENDING','UPHELD','REVERSED','PARTIALLY_REVERSED','UPHELD','PENDING'];
  const decision: AEXDecision = DECISIONS[djb2(`dc-${tick}`) % 6];
  const creditLimit = 1000 + (djb2(`cl-${tick}`) % 20) * 250;
  const spouseLimit = creditLimit * (1.5 + (djb2(`sp-${tick}`) % 100) / 100);
  const counterfactualDelta = sf(1200, 8000, `cf-${tick}`);
  const adverseFactors = FACTORS[djb2(`af-${tick}`) % 4];
  const contestFiled = decision === 'REJECTED' && djb2(`ct-${tick}`) % 3 === 0;
  const contestOutcome: ContestOutcome = OUTCOMES[djb2(`co-${tick}`) % 6];
  const disparity = spouseLimit / creditLimit;
  const alarm = disparity > 1.8 || decision === 'REJECTED';
  const cfdTag = mockTag(`CFD-${tick}-${decision}-${counterfactualDelta.toFixed(0)}`);
  const expBrTag = mockTag(`EXP-BR-${tick}-${cfdTag}`);
  const verdict: AexTick['verdict'] = alarm && djb2(`vt-${tick}`) % 3 === 0 ? 'REJECTED' : 'VERIFIED';
  return { tick, decision, creditLimit, spouseLimit, counterfactualDelta, adverseFactors, contestFiled, contestOutcome, cfdTag, expBrTag, verdict };
}

function AiExplainabilityDemo() {
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  const [history, setHistory] = useState<AexTick[]>([]);
  const tickRef = useRef(0);
  const runTick = useCallback(() => { const t = ++tickRef.current; setTick(t); setHistory(prev => [buildAexTick(t), ...prev].slice(0, 16)); }, []);
  useEffect(() => { runTick(); if (!running) return; const id = setInterval(runTick, 1600); return () => clearInterval(id); }, [running, runTick]);
  const latest = history[0];

  return (
    <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-pink-500/50 bg-pink-500/14 px-3 py-1 text-xs font-mono text-pink-400 mb-2">
            <Activity className="w-3 h-3 animate-pulse"/>CFD-CR · ADV-SR · CON-AR · EXP-BR · browser-simulated
          </div>
          <h2 className="text-xl font-bold">Explainability Audit Gate — Credit Decision Contestation Demo</h2>
          <p className="text-xs text-muted-foreground mt-1">Counterfactual delta · adverse action factors · contestation outcome · EXP-BR receipt per decision cycle</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground/50">tick #{tick}</span>
          <button onClick={() => setRunning(v => !v)} className={`text-xs font-mono border rounded px-3 py-1.5 transition-colors ${running ? 'border-pink-500/40 text-pink-400 hover:bg-pink-500/10' : 'border-border text-muted-foreground'}`}>
            {running ? '⏸ PAUSE' : '▶ RUN'}
          </button>
        </div>
      </div>

      {latest && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          {[
            { label:'Decision', value:latest.decision, cls:DEC_CLS[latest.decision], sub:`Limit: $${latest.creditLimit.toLocaleString()}`, alarm:latest.decision==='REJECTED' },
            { label:'Credit Limit Disparity', value:`${(latest.spouseLimit/latest.creditLimit).toFixed(2)}×`, cls:latest.spouseLimit/latest.creditLimit>1.8?'text-red-400 font-bold':'text-emerald-400', sub:'Spouse same income, same assets', alarm:latest.spouseLimit/latest.creditLimit>1.8 },
            { label:'Counterfactual Δ', value:`$${latest.counterfactualDelta.toFixed(0)}`, cls:'text-pink-400', sub:'Income to reverse rejection', alarm:false },
            { label:'Contestation', value:latest.contestFiled?latest.contestOutcome:'NONE', cls:latest.contestFiled?OUT_CLS[latest.contestOutcome]:'text-muted-foreground', sub:latest.contestFiled?'Filed against CFD-CR':'No contestation', alarm:latest.contestFiled&&latest.contestOutcome==='UPHELD' },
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
        <div className="rounded-xl border border-pink-500/40 bg-pink-500/10 p-5 mb-5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest">EXP-BR Receipt — FCRA / EU AI Act Regulator View</p>
            <span className={`text-[13px] font-mono border rounded px-2 py-0.5 ${latest.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/50':'text-red-400 border-red-500/50'}`}>{latest.verdict}</span>
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[13px] font-mono">
            {[
              { k:'cfdTag', v:latest.cfdTag, cls:'text-pink-400' },
              { k:'expBrTag', v:latest.expBrTag, cls:'text-sky-400' },
              { k:'receipt', v:'EXP-BR · FAM-AEX · GP-#256', cls:'text-cyan-400' },
              { k:'adverseFactors', v:latest.adverseFactors.join(' + '), cls:'text-orange-400' },
              { k:'limitDisparity', v:`${(latest.spouseLimit/latest.creditLimit).toFixed(2)}× (${latest.spouseLimit/latest.creditLimit>1.8?'FLAG':'PASS'})`, cls:latest.spouseLimit/latest.creditLimit>1.8?'text-red-400 font-bold':'' },
              { k:'contestation', v:latest.contestFiled?latest.contestOutcome:'none filed', cls:latest.contestFiled?OUT_CLS[latest.contestOutcome]:'' },
            ].map(({ k, v, cls }) => (
              <div key={k} className="flex justify-between gap-2"><span className="opacity-50 shrink-0">{k}</span><span className={`truncate ${cls}`}>{v}</span></div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border/40 bg-background/50 overflow-hidden">
        <div className="px-4 py-2 border-b border-border/40 flex items-center justify-between">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/60">EXP-BR chain log — explainability receipt per credit decision cycle</span>
          <span className="text-[13px] font-mono text-muted-foreground/40">CFD+ADV+CON+AUD · CRTA per decision</span>
        </div>
        <div className="max-h-48 overflow-y-auto">
          <AnimatePresence initial={false}>
            {history.map((m, i) => (
              <motion.div key={m.tick} initial={{ opacity:0, x:-8 }} animate={{ opacity:1, x:0 }} transition={{ duration:0.25 }}
                className={`flex items-center gap-3 px-4 py-2 text-[13px] font-mono border-b border-border/20 last:border-0 ${i===0?'bg-pink-500/10':''}`}>
                <span className="text-muted-foreground/40 shrink-0">#{m.tick.toString().padStart(4,'0')}</span>
                <span className={`shrink-0 px-1.5 py-px rounded border text-[13px] ${m.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/50':'text-red-400 border-red-500/50'}`}>{m.verdict}</span>
                <span className={`shrink-0 font-bold ${DEC_CLS[m.decision]}`}>{m.decision}</span>
                <span className="shrink-0 text-muted-foreground/60">${m.creditLimit.toLocaleString()}</span>
                {m.spouseLimit/m.creditLimit > 1.8 && <span className="shrink-0 text-red-400 font-bold text-[13px]">DISPARITY!</span>}
                {m.contestFiled && <span className={`shrink-0 text-[13px] ${OUT_CLS[m.contestOutcome]}`}>CONTEST:{m.contestOutcome}</span>}
                <span className="text-pink-400/70 truncate">{m.expBrTag}</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

const COMPLIANCE_ROWS = [
  { std:'EU AI Act Article 86', clause:'Right to explanation for high-risk AI decisions', pcm:'CFD-CR', id:'GP-#252', color:'text-pink-400' },
  { std:'GDPR Article 22(3)', clause:'Right to obtain human intervention / contest decisions', pcm:'CFD-CR', id:'GP-#252', color:'text-pink-400' },
  { std:'FCRA §615', clause:'Adverse action notice — principal reasons', pcm:'ADV-SR', id:'GP-#253', color:'text-rose-400' },
  { std:'ECOA Regulation B §202.9', clause:'Specific credit denial reasons', pcm:'ADV-SR', id:'GP-#253', color:'text-rose-400' },
  { std:'GDPR Article 22(3)', clause:'Contestation chain attestation', pcm:'CON-AR', id:'GP-#254', color:'text-fuchsia-400' },
  { std:'FCRA §623', clause:'Dispute investigation attestation', pcm:'CON-AR', id:'GP-#254', color:'text-fuchsia-400' },
  { std:'EU AI Act Article 72 + NIST RMF', clause:'Audit log access chain', pcm:'AUD-CR', id:'GP-#255', color:'text-orange-400' },
  { std:'EU AI Act Title III + GDPR + FCRA', clause:'Unified explainability package', pcm:'EXP-BR', id:'GP-#256', color:'text-sky-400' },
  { std:'EU AI Act / GDPR / FCRA / ECOA', clause:'Cross-domain explainability bridge', pcm:'AEX-PR', id:'GP-#257', color:'text-cyan-400' },
];

const CHAIN_BRIDGES = [
  { from:'FAM-AEX CFD + ADV + CON + AUD', to:'EXP-BR · GP-#256', desc:'Counterfactual, adverse action, contestation, and audit access sealed into one explainability package per affected person. A regulator investigating Apple Card-style credit disparities gets one chain receipt per applicant — the exact counterfactual computed at inference time, adverse action codes bound to model weights, and the contestation chain. Any post-hoc modification to the explanation produces a divergent expBrTag.', color:'border-sky-500/50 text-sky-400' },
  { from:'FAM-AEX EXP-BR + FAM-AIG INF-CR', to:'Decision-to-Explanation Root', desc:'Explainability chains back to inference: the CFD-CR is bound to the same model version hash and input hash as the INF-CR inference receipt. A regulator can verify that the counterfactual explanation provided to the applicant corresponds to the actual inference record — not to a different model run or a retroactively generated explanation.', color:'border-pink-500/50 text-pink-400' },
  { from:'FAM-AEX AEX-PR + FAM-AIG + FAM-TDP', to:'GPC-CR Full AI Lifecycle Explainability Root', desc:'Training data provenance, inference governance, and explainability all bridge into GPC-CR. EU AI Act requires high-risk AI systems to address all three lifecycle phases. A single GPC-CR receipt covers: what the model was trained on, what it computed today, and what explanation it gave to the affected person — all adversarially verifiable per wear epoch.', color:'border-cyan-500/50 text-cyan-400' },
];

function ComplianceTicker() {
  const items = [
    { std:'EU AI Act Article 86 Explanation Rights', receipt:'CFD-CR', color:'text-pink-400' },
    { std:'FCRA §615 Adverse Action Notice', receipt:'ADV-SR', color:'text-rose-400' },
    { std:'GDPR Article 22(3) Right to Contest', receipt:'CON-AR', color:'text-fuchsia-400' },
    { std:'EU AI Act Article 72 Audit Chain', receipt:'AUD-CR', color:'text-orange-400' },
    { std:'ECOA Reg B Credit Denial Reasons', receipt:'ADV-SR', color:'text-rose-400' },
    { std:'EU AI Act + GDPR + FCRA Bundle', receipt:'EXP-BR', color:'text-sky-400' },
    { std:'OMB M-24-10 Federal AI Explanation', receipt:'AEX-PR', color:'text-cyan-400' },
  ];
  const [pos, setPos] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const id = setInterval(() => setPos(p => p - 1), 28);
    return () => clearInterval(id);
  }, []);
  const repeated = [...items, ...items, ...items];
  return (
    <div className="overflow-hidden border-t border-b border-pink-500/15 py-2.5 mb-10 bg-pink-500/3">
      <div ref={ref} className="flex gap-10 whitespace-nowrap text-[13px] font-mono" style={{ transform:`translateX(${pos % 900}px)`, transition:'none' }}>
        {repeated.map((item, i) => (
          <span key={i} className="flex items-center gap-2 shrink-0">
            <span className={item.color}>{item.receipt}</span>
            <span className="text-muted-foreground/50">·</span>
            <span className="text-muted-foreground/70">{item.std}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export default function AiExplainabilityChain() {
  const [selected, setSelected] = useState<InnovationItem | null>(null);
  const [activeCard, setActiveCard] = useState<string|null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border/30 pt-20 md:pt-24 pb-16">
        <HeroAEX />
        <div className="relative z-10 max-w-5xl mx-auto px-6 text-center">
          <motion.div initial="hidden" animate="show" variants={fade} transition={{ duration:0.5 }}>
            <div className="inline-flex items-center gap-2 rounded-full border border-pink-500/50 bg-pink-500/14 px-4 py-1.5 text-xs font-mono text-pink-400 mb-6">
              <Zap className="w-3 h-3"/>FAM-AEX · GP-#252–#257 · preparing
            </div>
            <h1 className="text-5xl sm:text-6xl font-black tracking-tight mb-4 leading-none">
              AI Explainability <span className="text-pink-400">Contestation</span> Chain
            </h1>
            <p className="text-base font-mono text-muted-foreground/80 mb-3">
              <PcmRtos/>-Sealed Counterfactual Decision · Adverse Action · Contestation Attestation · Audit Log
            </p>
            <p className="max-w-3xl mx-auto text-muted-foreground/70 text-sm leading-relaxed mb-8">
              Goldman Sachs's Apple Card algorithm in 2019 gave women dramatically lower credit limits than their husbands with identical financial profiles. When the New York DFS investigated, Goldman could only produce logs and adverse action codes it had generated. There was no adversarially verifiable chain from the credit algorithm's computation to the explanation provided. The CFD-CR seals the counterfactual at inference time — before the result reaches any system Goldman controls.
            </p>
            <div className="flex flex-wrap gap-2 justify-center">
              {['6 FAM-AEX Inventions','EU AI Act Article 86','FCRA §615 Adverse Action','GDPR Article 22','ECOA Regulation B'].map(t => (
                <span key={t} className="inline-flex items-center gap-1.5 rounded-full border border-pink-500/45 bg-pink-500/12 px-3 py-1 text-xs font-mono text-pink-400/80">
                  <ShieldCheck className="w-3 h-3"/>{t}
                </span>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* Incident alert */}
      <div className="max-w-5xl mx-auto px-6 pt-10">
        <div className="rounded-xl border border-red-500/50 bg-red-500/5 p-5 mb-2">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5"/>
            <div>
              <p className="text-sm font-bold text-red-400">Apple Card — 2019 · credit limit gender disparity · no public audit of algorithm · NYDFS investigation</p>
              <p className="text-sm text-muted-foreground/80 mt-1 leading-relaxed">
                Goldman Sachs deployed a credit scoring algorithm for the Apple Card. Steve Wozniak's wife received a credit limit 10× lower than his despite shared assets and no separate credit score. Viral complaints revealed a pattern: women consistently received lower limits than male family members with identical or weaker financial profiles. The NYDFS investigated. Goldman produced logs. The adverse action codes cited "spending patterns" and "credit utilization" — categories defined by Goldman's own data processing, using Goldman's own weights, reported by Goldman to the regulator. No adversarially verifiable chain existed from the model's feature importance computation to the adverse action code delivered to the applicant. The investigation found no discrimination — based on Goldman's own logs.
              </p>
            </div>
          </div>
        </div>
        <p className="text-xs font-mono text-muted-foreground/40 px-1 mb-8">Source: NYDFS Investigation (November 2019) · Reuters reporting · Twitter thread by David Heinemeier Hansson (November 2019)</p>
      </div>

      <ComplianceTicker />

      <AiExplainabilityDemo />

      {/* Innovation cards */}
      <section className="max-w-5xl mx-auto px-6 py-12 border-t border-border/30">
        <div className="text-center mb-8">
          <p className="text-xs font-mono uppercase tracking-[0.25em] text-pink-400/70 mb-2">FAM-AEX · 6 Inventions</p>
          <h2 className="text-2xl font-bold mb-2">Explainability Chain Inventions</h2>
          <p className="text-sm text-muted-foreground/60">Inspector viewpoint: the explanation was generated after the decision was made, by the party with motive to select a defensible narrative</p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {AEX_INNOVATIONS.map(inv => (
            <motion.button key={inv.id} onClick={() => setActiveCard(activeCard===inv.id?null:inv.id)}
              className={`text-left rounded-xl border p-5 transition-all ${inv.border} ${activeCard===inv.id?inv.bg:'bg-muted/3 hover:'+inv.bg}`}
              whileHover={{ scale:1.01 }} whileTap={{ scale:0.99 }}>
              <div className="flex items-start justify-between mb-3">
                <div className={`p-2 rounded-lg ${inv.bg} ${inv.color}`}>{inv.icon}</div>
                <div className="text-right">
                  <span className={`text-[13px] font-mono border rounded px-2 py-0.5 ${inv.border} ${inv.color}`}>{inv.standard.split('·')[0].trim()}</span>
                </div>
              </div>
              <p className={`text-xs font-mono font-bold mb-0.5 ${inv.color}`}>{inv.code}</p>
              <p className="text-[13px] font-mono text-muted-foreground/50 mb-2">{inv.family} · {inv.id}</p>
              <h3 className="text-sm font-bold mb-2">{inv.title}</h3>
              <AnimatePresence>
                {activeCard===inv.id && (
                  <motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:'auto'}} exit={{opacity:0,height:0}}>
                    <p className="text-xs text-muted-foreground/75 leading-relaxed mb-3">{inv.desc}</p>
                    <p className={`text-[13px] font-mono ${inv.color} opacity-70`}>{inv.ext}</p>
                  </motion.div>
                )}
              </AnimatePresence>
              <div className="mt-3 flex items-center gap-1.5">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-400"/>
                <span className="text-[13px] font-mono text-emerald-400 uppercase tracking-wider">Receipt-Backed</span>
              </div>
            </motion.button>
          ))}
        </div>
      </section>

      {/* Chain bridges */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
        <p className="text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground/50 mb-6">Chain Bridges</p>
        <div className="space-y-4">
          {CHAIN_BRIDGES.map(b => (
            <div key={b.from} className={`rounded-xl border p-5 ${b.color}`}>
              <div className="flex items-center gap-3 mb-2 flex-wrap">
                <span className="text-xs font-mono font-bold">{b.from}</span>
                <ArrowRight className="w-3 h-3 shrink-0"/>
                <span className="text-xs font-mono font-bold">{b.to}</span>
              </div>
              <p className="text-xs text-muted-foreground/70 leading-relaxed">{b.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Compliance table */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
        <p className="text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground/50 mb-4">Compliance Mapping</p>
        <div className="rounded-xl border border-border/40 overflow-hidden">
          <table className="w-full text-xs">
            <thead><tr className="border-b border-border/40 bg-muted/5">
              <th className="text-left px-4 py-3 font-mono text-muted-foreground/60 uppercase tracking-widest text-[13px]">Standard / Clause</th>
              <th className="text-left px-4 py-3 font-mono text-muted-foreground/60 uppercase tracking-widest text-[13px]">Requirement</th>
              <th className="text-left px-4 py-3 font-mono text-muted-foreground/60 uppercase tracking-widest text-[13px]">PCM Receipt</th>
              <th className="text-left px-4 py-3 font-mono text-muted-foreground/60 uppercase tracking-widest text-[13px]">ID</th>
            </tr></thead>
            <tbody>
              {COMPLIANCE_ROWS.map((row, i) => (
                <tr key={i} className="border-b border-border/20 last:border-0 hover:bg-muted/3">
                  <td className="px-4 py-3 font-mono text-muted-foreground/80">{row.std}</td>
                  <td className="px-4 py-3 text-muted-foreground/60">{row.clause}</td>
                  <td className={`px-4 py-3 font-mono font-bold ${row.color}`}>{row.pcm}</td>
                  <td className={`px-4 py-3 font-mono ${row.color} opacity-70`}>{row.id}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Honesty footer */}
      <section className="max-w-5xl mx-auto px-6 py-8 border-t border-amber-500/40 mb-16">
        <div className="rounded-xl border border-amber-500/45 bg-amber-500/10 p-5">
          <p className="text-xs font-bold text-amber-400 uppercase tracking-widest mb-2">Honesty boundary</p>
          <p className="text-xs text-muted-foreground/70 leading-relaxed">
            Counterfactual inputs (counterfactualDelta) are caller-asserted in this demo; in production the CFD-CR seals the output of the explainability tool (SHAP/LIME/integrated gradients) as run at inference time. The adverse action factor weights (adverseFactors) are model-computed at inference time — the ADV-SR seals the actual weights, not a post-hoc narrative. Contestation outcomes (contestOutcome) reflect the record sealed at contestation filing, not a projection of future outcome. This demo uses browser-local simulated decisions; production receipts require a PCM-keyed HMAC chain. The NYDFS Apple Card investigation concluded Goldman did not violate New York law — this page asserts that the investigation's conclusion was limited by the fact that Goldman's logs were Goldman's logs, not that discrimination occurred.
          </p>
        </div>
      </section>
      <InnovationModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
