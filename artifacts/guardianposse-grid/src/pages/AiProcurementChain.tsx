// AiProcurementChain.tsx
// PCM^rtos × AI Procurement & Vendor Audit Chain
// FAM-APV inventions GP-#264–#269 (preparing)
// Inspector viewpoint: OMB M-24-10, EU AI Act Article 25, COMPAS recidivism scoring (Northpointe/Broward County)

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity, GitMerge, ShieldCheck, Zap,
  ArrowRight, AlertTriangle, Package, FileText, Scale, BarChart2,
} from 'lucide-react';
import { AIGovAmbient } from "@/components/AIGovAmbient";
import { InnovationModal, type InnovationItem } from "@/components/InnovationModal";

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function mockTag(d: string): string {
  const h = djb2(d), h2 = djb2(d + '|apv');
  return h.toString(16).padStart(8,'0') + djb2(d+'pv').toString(16).padStart(4,'0') + '…' + h2.toString(16).slice(-4);
}
function sf(min: number, max: number, seed: string): number {
  return min + (djb2(seed) % 10000) / 10000 * (max - min);
}

function PcmRtos() {
  return <span>PCM<sup className="font-mono text-indigo-400 text-[0.55em] tracking-wider align-super">rtos</sup></span>;
}
const fade = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };

function HeroAPV() {
  const [t, setT] = useState(0);
  useEffect(() => { const id = setInterval(() => setT(p => p + 1), 40); return () => clearInterval(id); }, []);
  return (
    <>
      <div className="absolute inset-0 pointer-events-none opacity-15 overflow-hidden flex items-center justify-center">
        <svg width="620" height="120" viewBox="0 0 620 120">
          {/* Vendor ↔ Buyer procurement topology */}
          <rect x="30" y="40" width="100" height="40" rx="6" fill="rgba(129,140,248,0.08)" stroke="rgba(129,140,248,0.4)" strokeWidth="1"/>
          <text x="80" y="64" fontSize="8" fill="rgba(129,140,248,0.7)" textAnchor="middle" fontFamily="monospace">VENDOR</text>
          <rect x="250" y="40" width="120" height="40" rx="6" fill="rgba(129,140,248,0.05)" stroke="rgba(129,140,248,0.3)" strokeWidth="1"
            opacity={0.5 + Math.sin(t / 30) * 0.2}/>
          <text x="310" y="58" fontSize="7" fill="rgba(129,140,248,0.6)" textAnchor="middle" fontFamily="monospace">CLAIM</text>
          <text x="310" y="69" fontSize="6" fill="rgba(129,140,248,0.4)" textAnchor="middle" fontFamily="monospace">VND-CR</text>
          <rect x="490" y="40" width="100" height="40" rx="6" fill="rgba(129,140,248,0.08)" stroke="rgba(129,140,248,0.4)" strokeWidth="1"/>
          <text x="540" y="64" fontSize="8" fill="rgba(129,140,248,0.7)" textAnchor="middle" fontFamily="monospace">BUYER</text>
          <line x1="130" y1="60" x2="250" y2="60" stroke="rgba(129,140,248,0.3)" strokeWidth="1" strokeDasharray="4 3"
            opacity={0.4 + Math.sin(t / 20) * 0.2}/>
          <line x1="370" y1="60" x2="490" y2="60" stroke="rgba(129,140,248,0.3)" strokeWidth="1" strokeDasharray="4 3"
            opacity={0.4 + Math.sin(t / 20 + 1) * 0.2}/>
          <text x="190" y="55" fontSize="6" fill="rgba(129,140,248,0.5)" textAnchor="middle" fontFamily="monospace">sealed</text>
          <text x="430" y="55" fontSize="6" fill="rgba(129,140,248,0.5)" textAnchor="middle" fontFamily="monospace">verifiable</text>
        </svg>
      </div>
      <div className="absolute inset-0 pointer-events-none">
        {[0,1,2,3].map(n => (
          <motion.div key={n} className="absolute rounded-full border border-indigo-500/12"
            style={{ top:'50%', left:'50%', transform:'translate(-50%,-50%)' }}
            animate={{ width:['30px','750px'], height:['30px','750px'], opacity:[0.4,0] }}
            transition={{ duration:5.5, repeat:Infinity, delay:n*1.37, ease:'linear' }}/>
        ))}
      </div>
    </>
  );
}

const APV_INNOVATIONS = [
  {
    id:'GP-#264', code:'VND-CR', family:'FAM-APV',
    title:'Vendor Claim CRTA Receipt',
    standard:'EU AI Act Article 25 · OMB M-24-10 · NIST AI RMF Govern',
    desc:'Claimed accuracy, claimed demographic parity, claimed training data composition, and applicable evaluation benchmark version sealed at vendor claim time per model version — bound to the contract version hash. EU AI Act Article 25 assigns obligations to deployers of high-risk AI systems, requiring them to ensure the AI performs as intended. OMB M-24-10 (March 2024) requires federal agencies to assess AI vendor claims. The COMPAS recidivism scoring tool (Correctional Offender Management Profiling for Alternative Sanctions, by Northpointe) was deployed by hundreds of jurisdictions including Broward County, Florida. Northpointe never disclosed the model or its training data composition to purchasing jurisdictions. When ProPublica published a 2016 analysis showing COMPAS was biased against Black defendants — falsely flagging Black defendants as high risk at twice the rate of white defendants — Northpointe had never provided Broward County with adversarially verifiable evidence of the model\'s demographic parity on the specific population it would be applied to. The VND-CR seals every claim at the time the claim is made — bound to the model artifact hash and the contract version.',
    ext:'Extends Nucleus CRTA iterative chain (GP-#154)',
    color:'text-indigo-400', border:'border-indigo-500/50', bg:'bg-indigo-500/12',
    icon:<Package className="w-5 h-5"/>,
  },
  {
    id:'GP-#265', code:'BNK-SR', family:'FAM-APV',
    title:'Benchmark Sync Receipt',
    standard:'EU AI Act Article 25 · NIST AI RMF Measure · ISO/IEC 42001',
    desc:'Third-party benchmark results, benchmark dataset hash, benchmark conditions (population composition, evaluation period), and benchmarking organization identifier sealed per evaluation cycle. Independent benchmarking of AI vendor claims is a governance requirement under EU AI Act and NIST AI RMF. The independence is qualified — the vendor typically selects which benchmarking organization to use, provides the model and datasets for testing, and may negotiate with the benchmarking organization over which results are disclosed. COMPAS was evaluated in multiple academic studies using data from Broward County — data that Northpointe did not provide to Broward County as part of procurement. The BNK-SR seals the benchmark dataset hash at evaluation time — a buyer can verify the model was tested on the benchmark dataset claimed, not a curated subset.',
    ext:'Extends VeriGate evidence family (GP-#27)',
    color:'text-violet-400', border:'border-violet-500/50', bg:'bg-violet-500/12',
    icon:<BarChart2 className="w-5 h-5"/>,
  },
  {
    id:'GP-#266', code:'LOC-AR', family:'FAM-APV',
    title:'Local Population Attestation Receipt',
    standard:'EU AI Act Article 9 · EEOC 4/5ths Rule · OMB M-24-10',
    desc:'Deployed performance on the buyer\'s actual population, demographic breakdown by protected class, drift from vendor\'s claimed performance, and evaluation period sealed per local evaluation cycle. A buyer agency (e.g., Broward County) deploying a vendor AI against its specific local population has no adversarially verifiable way to confirm the model performs as claimed on that population. The LOC-AR seals the local performance evaluation results at evaluation time — the buyer\'s actual population breakdown, the model\'s actual accuracy and parity on that population, and the gap from vendor claims. ShotSpotter (acoustic gunshot detection AI) was deployed by Chicago PD; a 2021 case revealed that SoundThinking analysts retroactively changed the location and time of alerts. No adversarially verifiable chain existed from the original algorithm output to the report presented to prosecutors.',
    ext:'Extends OPM-CR compliance manifest (GP-#162)',
    color:'text-blue-400', border:'border-blue-500/50', bg:'bg-blue-500/12',
    icon:<Scale className="w-5 h-5"/>,
  },
  {
    id:'GP-#267', code:'CTR-CR', family:'FAM-APV',
    title:'Contract Binding CRTA Receipt',
    standard:'EU AI Act Article 25 · OMB M-24-10 · FAR AI provisions',
    desc:'SLA performance terms hash, auditability obligations, model update notification requirements, compliance representations, and contract version sealed at contract signing. When a vendor updates the underlying model without notifying the buyer, a new model applies to real decisions under the original contract\'s terms and compliance representations. The CTR-CR seals the exact contract terms — performance SLA, auditability obligations, model change notification requirements — at signing. Any subsequent model change without a new CTR-CR produces a chain divergence that the buyer can detect: the model artifact hash in the VND-CR no longer matches the model artifact the vendor deployed. COMPAS was updated multiple times during multi-year contracts with jurisdictions — there was no adversarially verifiable way for a jurisdiction to confirm that the model scoring defendants today was the model evaluated at contract signing.',
    ext:'Extends SpiderClaw GPC-CR deployment attestation (GP-#143)',
    color:'text-sky-400', border:'border-sky-500/50', bg:'bg-sky-500/12',
    icon:<FileText className="w-5 h-5"/>,
  },
  {
    id:'GP-#268', code:'PRC-BR', family:'FAM-APV',
    title:'Procurement Assurance Bridge',
    standard:'EU AI Act Article 25 · OMB M-24-10 · NIST AI RMF Govern',
    desc:'Bridges VND-CR vendor claim + BNK-SR benchmark + LOC-AR local population + CTR-CR contract binding into a unified procurement verification package per deployment period. prcHash = sha256(vndRoot ∥ bnkRoot ∥ locRoot ∥ ctrRoot ∥ wearEpoch). A procurement oversight authority gets one chain receipt per procurement period: vendor claims sealed at claim time, benchmark results sealed at evaluation time, local population performance sealed at local evaluation time, and contract obligations sealed at signing. Any post-hoc modification to any component — retroactive improvement of claimed performance, retrospective addition of benchmark caveats, local evaluation result adjustment — produces a divergent prcHash.',
    ext:'Bridges FAM-APV VND + BNK + LOC + CTR into unified procurement root',
    color:'text-cyan-400', border:'border-cyan-500/50', bg:'bg-cyan-500/12',
    icon:<GitMerge className="w-5 h-5"/>,
  },
  {
    id:'GP-#269', code:'APV-PR', family:'FAM-APV',
    title:'AI Procurement Verification Receipt',
    standard:'EU AI Act Article 25 · OMB M-24-10 · FAR Part 39',
    desc:'Cross-maps AI procurement chain to EU AI Act Article 25 (deployer obligations for high-risk AI), OMB M-24-10 federal AI governance and procurement requirements, and FAR Part 39 (Federal Acquisition Regulation information technology). The compliance receipt binds the specific procurement category, vendor model version, and applicable regulatory framework to the procurement chain per contract period. A procurement oversight authority (GAO, IG office, EU market surveillance authority) investigating whether an agency adequately verified AI vendor claims gets one adversarially verifiable package: what was claimed, what was benchmarked, what the local population evaluation showed, and what the contract required — all sealed at the time each event occurred. Bridges FAM-APV into GPC-CR cross-domain root.',
    ext:'Bridges FAM-APV into GPC-CR cross-domain root (GP-#143)',
    color:'text-emerald-400', border:'border-emerald-500/50', bg:'bg-emerald-500/12',
    icon:<ShieldCheck className="w-5 h-5"/>,
  },
];

type ClaimStatus = 'VERIFIED'|'UNVERIFIED'|'DISPUTED'|'RETRACTED';
type DriftStatus = 'WITHIN_SLA'|'DEGRADED'|'BELOW_THRESHOLD'|'UNREPORTED';
const CLM_CLS: Record<ClaimStatus,string> = { VERIFIED:'text-emerald-400', UNVERIFIED:'text-amber-400', DISPUTED:'text-orange-400', RETRACTED:'text-red-400 font-bold' };
const DRF_CLS: Record<DriftStatus,string> = { WITHIN_SLA:'text-emerald-400', DEGRADED:'text-amber-400', BELOW_THRESHOLD:'text-red-400 font-bold', UNREPORTED:'text-red-400' };

interface ApvTick {
  tick: number;
  vendorAccuracyClaim: number;
  localAccuracy: number;
  vendorParityClaim: number;
  localParity: number;
  modelUpdated: boolean;
  buyerNotified: boolean;
  claimStatus: ClaimStatus;
  driftStatus: DriftStatus;
  vndTag: string;
  prcBrTag: string;
  verdict: 'VERIFIED'|'BREACH';
}

function buildApvTick(tick: number): ApvTick {
  const CLAIMS: ClaimStatus[] = ['VERIFIED','UNVERIFIED','DISPUTED','RETRACTED','VERIFIED','UNVERIFIED'];
  const DRIFTS: DriftStatus[] = ['WITHIN_SLA','DEGRADED','BELOW_THRESHOLD','UNREPORTED','WITHIN_SLA','DEGRADED'];
  const vendorAccuracyClaim = sf(0.82, 0.94, `va-${tick}`);
  const localAccuracy = vendorAccuracyClaim - sf(0.02, 0.18, `la-${tick}`);
  const vendorParityClaim = sf(0.88, 0.97, `vp-${tick}`);
  const localParity = vendorParityClaim - sf(0.05, 0.32, `lp-${tick}`);
  const modelUpdated = djb2(`mu-${tick}`) % 4 === 0;
  const buyerNotified = modelUpdated && djb2(`bn-${tick}`) % 3 !== 0;
  const claimStatus: ClaimStatus = CLAIMS[djb2(`cs-${tick}`) % 6];
  const driftStatus: DriftStatus = DRIFTS[djb2(`ds-${tick}`) % 6];
  const alarm = localParity < 0.75 || (modelUpdated && !buyerNotified);
  const vndTag = mockTag(`VND-${tick}-${vendorAccuracyClaim.toFixed(3)}-${vendorParityClaim.toFixed(3)}`);
  const prcBrTag = mockTag(`PRC-BR-${tick}-${vndTag}-${claimStatus}`);
  const verdict: ApvTick['verdict'] = alarm ? 'BREACH' : 'VERIFIED';
  return { tick, vendorAccuracyClaim, localAccuracy, vendorParityClaim, localParity, modelUpdated, buyerNotified, claimStatus, driftStatus, vndTag, prcBrTag, verdict };
}

function AiProcurementDemo() {
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  const [history, setHistory] = useState<ApvTick[]>([]);
  const tickRef = useRef(0);
  const runTick = useCallback(() => { const t = ++tickRef.current; setTick(t); setHistory(prev => [buildApvTick(t), ...prev].slice(0, 16)); }, []);
  useEffect(() => { runTick(); if (!running) return; const id = setInterval(runTick, 1600); return () => clearInterval(id); }, [running, runTick]);
  const latest = history[0];

  return (
    <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/50 bg-indigo-500/14 px-3 py-1 text-xs font-mono text-indigo-400 mb-2">
            <Activity className="w-3 h-3 animate-pulse"/>VND-CR · BNK-SR · LOC-AR · CTR-CR · browser-simulated
          </div>
          <h2 className="text-xl font-bold">Procurement Audit Gate — Vendor Claim Verification Demo</h2>
          <p className="text-xs text-muted-foreground mt-1">Vendor accuracy claim vs local population · parity gap · model update notification · PRC-BR receipt per procurement cycle</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground/50">tick #{tick}</span>
          <button onClick={() => setRunning(v => !v)} className={`text-xs font-mono border rounded px-3 py-1.5 transition-colors ${running ? 'border-indigo-500/40 text-indigo-400 hover:bg-indigo-500/10' : 'border-border text-muted-foreground'}`}>
            {running ? '⏸ PAUSE' : '▶ RUN'}
          </button>
        </div>
      </div>

      {latest && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          {[
            { label:'Accuracy: Claim vs Local', value:`${(latest.vendorAccuracyClaim*100).toFixed(1)}% → ${(latest.localAccuracy*100).toFixed(1)}%`, cls:latest.vendorAccuracyClaim-latest.localAccuracy>0.08?'text-red-400 font-bold':'text-emerald-400', sub:`Gap: ${((latest.vendorAccuracyClaim-latest.localAccuracy)*100).toFixed(1)}pp`, alarm:latest.vendorAccuracyClaim-latest.localAccuracy>0.08 },
            { label:'Parity: Claim vs Local', value:`${(latest.vendorParityClaim).toFixed(3)} → ${(latest.localParity).toFixed(3)}`, cls:latest.localParity<0.75?'text-red-400 font-bold':latest.localParity<0.85?'text-orange-400':'text-emerald-400', sub:'Demographic parity ratio', alarm:latest.localParity<0.75 },
            { label:'Model Updated', value:latest.modelUpdated?'YES':'NO', cls:latest.modelUpdated?latest.buyerNotified?'text-amber-400':'text-red-400 font-bold':'text-muted-foreground', sub:latest.modelUpdated?(latest.buyerNotified?'Buyer notified':'NO NOTIFICATION'):'No update', alarm:latest.modelUpdated&&!latest.buyerNotified },
            { label:'Claim Status', value:latest.claimStatus, cls:CLM_CLS[latest.claimStatus], sub:latest.driftStatus, alarm:latest.claimStatus==='RETRACTED'||latest.claimStatus==='DISPUTED' },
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
        <div className="rounded-xl border border-indigo-500/40 bg-indigo-500/10 p-5 mb-5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest">PRC-BR Receipt — OMB M-24-10 / EU AI Act Art. 25 Oversight View</p>
            <span className={`text-[13px] font-mono border rounded px-2 py-0.5 ${latest.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/50':'text-red-400 border-red-500/50'}`}>{latest.verdict}</span>
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[13px] font-mono">
            {[
              { k:'vndTag', v:latest.vndTag, cls:'text-indigo-400' },
              { k:'prcBrTag', v:latest.prcBrTag, cls:'text-cyan-400' },
              { k:'receipt', v:'PRC-BR · FAM-APV · GP-#268', cls:'text-emerald-400' },
              { k:'claimStatus', v:latest.claimStatus, cls:CLM_CLS[latest.claimStatus] },
              { k:'localParityGap', v:`${(latest.vendorParityClaim-latest.localParity).toFixed(3)}${latest.localParity<0.75?' — BELOW 4/5THS':''}`, cls:latest.localParity<0.75?'text-red-400 font-bold':'' },
              { k:'modelUpdateNotif', v:latest.modelUpdated?(latest.buyerNotified?'notified':'MISSING — BREACH'):'no update', cls:latest.modelUpdated&&!latest.buyerNotified?'text-red-400 font-bold':'' },
            ].map(({ k, v, cls }) => (
              <div key={k} className="flex justify-between gap-2"><span className="opacity-50 shrink-0">{k}</span><span className={`truncate ${cls}`}>{v}</span></div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border/40 bg-background/50 overflow-hidden">
        <div className="px-4 py-2 border-b border-border/40 flex items-center justify-between">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/60">PRC-BR chain log — procurement receipt per evaluation cycle</span>
          <span className="text-[13px] font-mono text-muted-foreground/40">VND+BNK+LOC+CTR · CRTA per procurement period</span>
        </div>
        <div className="max-h-48 overflow-y-auto">
          <AnimatePresence initial={false}>
            {history.map((m, i) => (
              <motion.div key={m.tick} initial={{ opacity:0, x:-8 }} animate={{ opacity:1, x:0 }} transition={{ duration:0.25 }}
                className={`flex items-center gap-3 px-4 py-2 text-[13px] font-mono border-b border-border/20 last:border-0 ${i===0?'bg-indigo-500/10':''}`}>
                <span className="text-muted-foreground/40 shrink-0">#{m.tick.toString().padStart(4,'0')}</span>
                <span className={`shrink-0 px-1.5 py-px rounded border text-[13px] ${m.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/50':'text-red-400 border-red-500/50'}`}>{m.verdict}</span>
                <span className={`shrink-0 font-bold ${CLM_CLS[m.claimStatus]}`}>{m.claimStatus}</span>
                <span className="shrink-0 text-muted-foreground/60">{(m.localAccuracy*100).toFixed(1)}%local</span>
                {m.localParity < 0.75 && <span className="shrink-0 text-red-400 font-bold text-[13px]">PARITY!</span>}
                {m.modelUpdated && !m.buyerNotified && <span className="shrink-0 text-red-400 text-[13px]">NO-NOTIF!</span>}
                <span className="text-indigo-400/70 truncate">{m.prcBrTag}</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

const COMPLIANCE_ROWS = [
  { std:'EU AI Act Article 25', clause:'Deployer obligation to verify vendor AI claims', pcm:'VND-CR', id:'GP-#264', color:'text-indigo-400' },
  { std:'OMB M-24-10', clause:'Federal AI vendor claim assessment', pcm:'VND-CR', id:'GP-#264', color:'text-indigo-400' },
  { std:'NIST AI RMF Measure', clause:'Third-party benchmark integrity', pcm:'BNK-SR', id:'GP-#265', color:'text-violet-400' },
  { std:'ISO/IEC 42001', clause:'AI performance evaluation documentation', pcm:'BNK-SR', id:'GP-#265', color:'text-violet-400' },
  { std:'EU AI Act Article 9', clause:'Local population risk management', pcm:'LOC-AR', id:'GP-#266', color:'text-blue-400' },
  { std:'EEOC 4/5ths Rule', clause:'Adverse impact on protected classes', pcm:'LOC-AR', id:'GP-#266', color:'text-blue-400' },
  { std:'EU AI Act Article 25', clause:'Model update notification obligations', pcm:'CTR-CR', id:'GP-#267', color:'text-sky-400' },
  { std:'FAR Part 39', clause:'Federal IT procurement compliance', pcm:'CTR-CR', id:'GP-#267', color:'text-sky-400' },
  { std:'EU AI Act + OMB M-24-10', clause:'Unified procurement verification package', pcm:'PRC-BR', id:'GP-#268', color:'text-cyan-400' },
  { std:'EU AI Act / OMB / FAR', clause:'Cross-domain procurement bridge', pcm:'APV-PR', id:'GP-#269', color:'text-emerald-400' },
];

const CHAIN_BRIDGES = [
  { from:'FAM-APV VND + BNK + LOC + CTR', to:'PRC-BR · GP-#268', desc:'Vendor claims, benchmark results, local population performance, and contract terms sealed into one procurement verification package. A GAO auditor reviewing whether a federal agency adequately verified a recidivism AI vendor\'s claims gets one chain receipt per procurement period — vendor accuracy claims sealed at pitch time, benchmark dataset hash sealed at evaluation, local population parity on the deploying agency\'s actual population, and contract notification obligations. Any post-hoc modification produces a divergent prcBrTag.', color:'border-cyan-500/50 text-cyan-400' },
  { from:'FAM-APV VND-CR + FAM-AIG INF-CR', to:'Claim-to-Deployment Root', desc:'Procurement chains forward to inference governance: the model artifact hash in VND-CR must match the model artifact hash in the INF-CR inference receipts from FAM-AIG. A buyer can verify that the model scoring defendants in court today is the model the vendor submitted for evaluation — not a different version deployed under the same contract after the benchmark evaluation was completed.', color:'border-indigo-500/50 text-indigo-400' },
  { from:'FAM-APV APV-PR + FAM-AIG + FAM-ARI + FAM-TDP', to:'GPC-CR Full AI Procurement Lifecycle Root', desc:'Procurement, training data, inference governance, and incident reporting all bridge into GPC-CR. A procurement oversight authority investigating an AI vendor gets one adversarially verifiable chain covering: what the vendor claimed, what the training data contained, what the model computed on the actual population, and whether every incident was reported — all sealed per wear epoch, all bridging into one cross-domain root.', color:'border-violet-500/50 text-violet-400' },
];

function ComplianceTicker() {
  const items = [
    { std:'EU AI Act Article 25 Deployer Obligations', receipt:'VND-CR', color:'text-indigo-400' },
    { std:'OMB M-24-10 Federal AI Procurement', receipt:'VND-CR', color:'text-indigo-400' },
    { std:'NIST AI RMF Measure — Benchmark Integrity', receipt:'BNK-SR', color:'text-violet-400' },
    { std:'EU AI Act Article 9 Local Population Risk', receipt:'LOC-AR', color:'text-blue-400' },
    { std:'EEOC 4/5ths Rule Adverse Impact', receipt:'LOC-AR', color:'text-blue-400' },
    { std:'EU Art. 25 Model Update Notification', receipt:'CTR-CR', color:'text-sky-400' },
    { std:'FAR Part 39 Federal IT Procurement', receipt:'CTR-CR', color:'text-sky-400' },
    { std:'EU AI Act + OMB M-24-10 Unified Package', receipt:'PRC-BR', color:'text-cyan-400' },
  ];
  const [pos, setPos] = useState(0);
  useEffect(() => { const id = setInterval(() => setPos(p => p - 1), 28); return () => clearInterval(id); }, []);
  const repeated = [...items, ...items, ...items];
  return (
    <div className="overflow-hidden border-t border-b border-indigo-500/15 py-2.5 mb-10 bg-indigo-500/3">
      <div className="flex gap-10 whitespace-nowrap text-[13px] font-mono" style={{ transform:`translateX(${pos % 900}px)`, transition:'none' }}>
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

export default function AiProcurementChain() {
  const [selected, setSelected] = useState<InnovationItem | null>(null);
  const [activeCard, setActiveCard] = useState<string|null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      <section className="relative overflow-hidden border-b border-border/30 pt-20 md:pt-24 pb-16">
        <HeroAPV />
        <div className="relative z-10 max-w-5xl mx-auto px-6 text-center">
          <motion.div initial="hidden" animate="show" variants={fade} transition={{ duration:0.5 }}>
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/50 bg-indigo-500/14 px-4 py-1.5 text-xs font-mono text-indigo-400 mb-6">
              <Zap className="w-3 h-3"/>FAM-APV · GP-#264–#269 · preparing
            </div>
            <h1 className="text-5xl sm:text-6xl font-black tracking-tight mb-4 leading-none">
              AI Procurement <span className="text-indigo-400">Vendor Audit</span> Chain
            </h1>
            <p className="text-base font-mono text-muted-foreground/80 mb-3">
              <PcmRtos/>-Sealed Vendor Claim · Benchmark Integrity · Local Population · Contract Binding
            </p>
            <p className="max-w-3xl mx-auto text-muted-foreground/70 text-sm leading-relaxed mb-8">
              Northpointe (now Equivant) sold the COMPAS recidivism scoring tool to hundreds of jurisdictions including Broward County, Florida. The company never disclosed the model or training data to purchasing governments. When ProPublica's 2016 analysis revealed the model falsely flagged Black defendants as high risk at twice the rate of white defendants, Broward County had no adversarially verifiable chain confirming what model it was actually running. The VND-CR seals every vendor claim at claim time — bound to the model artifact hash and the contract version.
            </p>
            <div className="flex flex-wrap gap-2 justify-center">
              {['6 FAM-APV Inventions','EU AI Act Article 25','OMB M-24-10','NIST AI RMF Govern','FAR Part 39'].map(t => (
                <span key={t} className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/45 bg-indigo-500/12 px-3 py-1 text-xs font-mono text-indigo-400/80">
                  <ShieldCheck className="w-3 h-3"/>{t}
                </span>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      <div className="max-w-5xl mx-auto px-6 pt-10">
        <div className="rounded-xl border border-red-500/50 bg-red-500/5 p-5 mb-2">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5"/>
            <div>
              <p className="text-sm font-bold text-red-400">COMPAS — 2016 · Broward County, Florida · racial bias in recidivism scoring · model and training data never disclosed to buyer</p>
              <p className="text-sm text-muted-foreground/80 mt-1 leading-relaxed">
                Northpointe sold COMPAS to Broward County and hundreds of other jurisdictions as a recidivism risk scoring tool to inform pretrial detention, sentencing, and parole decisions. ProPublica's 2016 investigation analyzed 7,000 defendants and found COMPAS falsely flagged Black defendants as high recidivism risk at nearly twice the rate of white defendants, while falsely flagging white defendants as low risk at higher rates. Northpointe never provided Broward County with the model, the training data, or the methodology in a form that would allow independent verification. When Northpointe challenged ProPublica's analysis, the debate was conducted entirely at the level of statistical framing — neither party could produce an adversarially verifiable chain from model training data to the specific score computed for any individual defendant. Broward County had been deploying a model affecting freedom and incarceration for years with no way to verify what it was running.
              </p>
            </div>
          </div>
        </div>
        <p className="text-xs font-mono text-muted-foreground/40 px-1 mb-8">Source: ProPublica "Machine Bias" (May 2016) · Northpointe response (July 2016) · Angwin et al., ProPublica analysis of 7,000 Broward County defendants</p>
      </div>

      <ComplianceTicker />
      <AiProcurementDemo />

      <section className="max-w-5xl mx-auto px-6 py-12 border-t border-border/30">
        <div className="text-center mb-8">
          <p className="text-xs font-mono uppercase tracking-[0.25em] text-indigo-400/70 mb-2">FAM-APV · 6 Inventions</p>
          <h2 className="text-2xl font-bold mb-2">Procurement Chain Inventions</h2>
          <p className="text-sm text-muted-foreground/60">Inspector viewpoint: the vendor selects which benchmarks to run, which results to disclose, and which model version to deploy — on a contract the buyer cannot verify</p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {APV_INNOVATIONS.map(inv => (
            <motion.button key={inv.id} onClick={() => setActiveCard(activeCard===inv.id?null:inv.id)}
              className={`text-left rounded-xl border p-5 transition-all ${inv.border} ${activeCard===inv.id?inv.bg:'bg-muted/3 hover:'+inv.bg}`}
              whileHover={{ scale:1.01 }} whileTap={{ scale:0.99 }}>
              <div className="flex items-start justify-between mb-3">
                <div className={`p-2 rounded-lg ${inv.bg} ${inv.color}`}>{inv.icon}</div>
                <span className={`text-[13px] font-mono border rounded px-2 py-0.5 ${inv.border} ${inv.color}`}>{inv.standard.split('·')[0].trim()}</span>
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

      <section className="max-w-5xl mx-auto px-6 py-8 border-t border-amber-500/40 mb-16">
        <div className="rounded-xl border border-amber-500/45 bg-amber-500/10 p-5">
          <p className="text-xs font-bold text-amber-400 uppercase tracking-widest mb-2">Honesty boundary</p>
          <p className="text-xs text-muted-foreground/70 leading-relaxed">
            Vendor accuracy and parity claims (vendorAccuracyClaim, vendorParityClaim) in this demo are simulated; in production these are the values the vendor asserts at contract signing or pitch time, sealed into the VND-CR at that moment. Local population performance (localAccuracy, localParity) requires the buyer to run an independent evaluation on their own population — the LOC-AR seals these results at evaluation time, not at procurement. Contract terms (CTR-CR) are sealed at signing — retroactive amendments not covered by a new CTR-CR produce a chain divergence. The COMPAS racial disparity analysis cited on this page reflects ProPublica's methodology; Northpointe disputed the statistical framing. This page asserts that the absence of adversarially verifiable vendor claim binding was the structural gap — not that any specific defendant was wrongly scored. This demo uses browser-local simulated data; production receipts require a PCM-keyed HMAC chain.
          </p>
        </div>
      </section>
      <InnovationModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
