// AiIncidentChain.tsx
// PCM^rtos × AI Regulatory Incident Reporting Chain
// FAM-ARI inventions GP-#258–#263 (preparing)
// Inspector viewpoint: EU AI Act Article 73, FDA MedWatch, Epic Deterioration Index racial disparity

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity, GitMerge, ShieldCheck, Zap,
  ArrowRight, AlertTriangle, Bell, FileText, Scale, Clock,
} from 'lucide-react';
import { AIGovAmbient } from "@/components/AIGovAmbient";
import { InnovationModal, type InnovationItem } from "@/components/InnovationModal";

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function mockTag(d: string): string {
  const h = djb2(d), h2 = djb2(d + '|ari');
  return h.toString(16).padStart(8,'0') + djb2(d+'ir').toString(16).padStart(4,'0') + '…' + h2.toString(16).slice(-4);
}
function sf(min: number, max: number, seed: string): number {
  return min + (djb2(seed) % 10000) / 10000 * (max - min);
}

function PcmRtos() {
  return <span>PCM<sup className="font-mono text-orange-400 text-[0.55em] tracking-wider align-super">rtos</sup></span>;
}
const fade = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };

function HeroARI() {
  const [t, setT] = useState(0);
  useEffect(() => { const id = setInterval(() => setT(p => p + 1), 40); return () => clearInterval(id); }, []);
  return (
    <>
      <div className="absolute inset-0 pointer-events-none opacity-15 overflow-hidden flex items-center justify-center">
        <svg width="620" height="110" viewBox="0 0 620 110">
          {[0,1,2,3,4].map((i) => (
            <circle key={i} cx={80 + i * 110} cy={55} r={8 + i * 2}
              fill="none" stroke="rgba(251,146,60,0.4)" strokeWidth="1.2"
              opacity={0.3 + Math.sin(t / 25 + i * 0.8) * 0.3}/>
          ))}
          {[0,1,2,3].map((i) => (
            <line key={i} x1={80 + i*110 + 10} y1={55} x2={80 + (i+1)*110 - 10} y2={55}
              stroke="rgba(251,146,60,0.3)" strokeWidth="1"
              strokeDasharray="4 3"
              opacity={0.4 + Math.sin(t / 20 + i * 0.5) * 0.2}/>
          ))}
          <rect x="525" y="39" width="80" height="34" rx="4" fill="rgba(251,146,60,0.1)" stroke="rgba(251,146,60,0.5)" strokeWidth="0.8"
            opacity={0.5 + Math.sin(t / 25) * 0.3}/>
          <text x="565" y="59" fontSize="7" fill="rgba(251,146,60,0.8)" textAnchor="middle" fontFamily="monospace">CRTA</text>
          <text x="565" y="67" fontSize="6" fill="rgba(251,146,60,0.5)" textAnchor="middle" fontFamily="monospace">INC-CR</text>
        </svg>
      </div>
      <div className="absolute inset-0 pointer-events-none">
        {[0,1,2,3].map(n => (
          <motion.div key={n} className="absolute rounded-full border border-orange-500/12"
            style={{ top:'50%', left:'50%', transform:'translate(-50%,-50%)' }}
            animate={{ width:['30px','750px'], height:['30px','750px'], opacity:[0.4,0] }}
            transition={{ duration:5.5, repeat:Infinity, delay:n*1.37, ease:'linear' }}/>
        ))}
      </div>
    </>
  );
}

const ARI_INNOVATIONS = [
  {
    id:'GP-#258', code:'INC-CR', family:'FAM-ARI',
    title:'Incident CRTA Receipt',
    standard:'EU AI Act Article 73 · FDA AI/ML SaMD · NIST AI RMF Manage',
    desc:'Incident event (incidentId, systemVersion, affectedPopulationHash, detectionTimestamp, incidentDescription) sealed at incident detection time as a CRTA receipt — before the incident enters any system the provider controls for reporting preparation. EU AI Act Article 73 requires providers of high-risk AI systems to notify the relevant market surveillance authority of any serious incident. The notification obligation is triggered by the provider\'s own detection and classification of the incident. Epic Systems deployed a "Deterioration Index" AI at Stanford and other hospitals. A 2021 internal study at Stanford found the model performed substantially worse for Black patients than white patients — it was trained predominantly on data from a healthier, wealthier patient population. No public incident report was filed under any mandatory framework. The INC-CR seals the incident detection event at the moment of internal discovery — the detection timestamp is adversarially verifiable, not reconstructable from the reporting timeline.',
    ext:'Extends Nucleus CRTA iterative chain (GP-#154)',
    color:'text-orange-400', border:'border-orange-500/50', bg:'bg-orange-500/12',
    icon:<Bell className="w-5 h-5"/>,
  },
  {
    id:'GP-#259', code:'SEV-SR', family:'FAM-ARI',
    title:'Severity Classification Sync Receipt',
    standard:'EU AI Act Article 73(1) · FDA MedWatch · ISO 14971',
    desc:'Incident severity tier (CRITICAL/HIGH/MEDIUM/LOW), regulatory reporting threshold applicable, threshold-breach flag, and classification timestamp sealed per classification event. EU AI Act Article 73(1) defines a "serious incident" as one causing death, serious harm, or significant disruption. The severity classification is made by the provider — the same party that faces significant costs (recall, remediation, reputational harm) if the incident is classified as "serious." When the Epic Deterioration Index study found worse performance for Black patients, the question of whether this constituted a "serious incident" under any applicable FDA framework was never publicly answered. The SEV-SR seals the severity tier at classification time — retroactive reclassification from "serious" to "expected performance variation" produces a divergent sevTag.',
    ext:'Extends VeriGate decision binding (GP-#143)',
    color:'text-amber-400', border:'border-amber-500/50', bg:'bg-amber-500/12',
    icon:<Scale className="w-5 h-5"/>,
  },
  {
    id:'GP-#260', code:'NTF-AR', family:'FAM-ARI',
    title:'Notification Attestation Receipt',
    standard:'EU AI Act Article 73 · FDA 21 CFR Part 803 · NIST AI RMF',
    desc:'Notification event (notificationId, regulatoryAuthorityId, notificationTimestamp, incidentId, detectionToNotificationDays, notificationMethod) sealed per regulatory notification cycle. EU AI Act Article 73 requires notification "without undue delay" after the provider becomes aware of a serious incident, and in any event within 15 days for life-threatening incidents. The notification timeline — how long elapsed between internal detection and external notification — is reported by the provider. The NTF-AR seals the notification event against the INC-CR detection timestamp, creating an adversarially verifiable detection-to-notification elapsed time. Any retroactive adjustment to the claimed detection date produces a divergent nfTag.',
    ext:'Extends OPM-CR compliance manifest (GP-#162)',
    color:'text-yellow-400', border:'border-yellow-500/30', bg:'bg-yellow-500/6',
    icon:<Clock className="w-5 h-5"/>,
  },
  {
    id:'GP-#261', code:'REM-CR', family:'FAM-ARI',
    title:'Remediation CRTA Receipt',
    standard:'EU AI Act Article 73(5) · FDA PCCP · NIST AI RMF Respond',
    desc:'Remediation action (RETRAINED/SUSPENDED/PATCHED/MONITORING_ENHANCED), affected-decision rollback count, affected population notification status, and remediation timestamp sealed per remediation cycle. EU AI Act Article 73(5) requires providers to take corrective action and keep authorities informed of remediation progress. The remediation record — how many decisions were reviewed, how many patients were notified, what corrective action was taken — is maintained by the provider under investigation. The REM-CR seals the remediation commitment at action time. Any retroactive adjustment to the affected-decision count (e.g., narrowing the population of affected patients after the regulator closes its inquiry) produces a divergent remTag.',
    ext:'Extends VeriGate CRTA evidence family (GP-#27)',
    color:'text-lime-400', border:'border-lime-500/50', bg:'bg-lime-500/12',
    icon:<Activity className="w-5 h-5"/>,
  },
  {
    id:'GP-#262', code:'IRI-BR', family:'FAM-ARI',
    title:'Incident Response Investigation Bridge',
    standard:'EU AI Act Article 73 · FDA AI/ML SaMD · NIST AI RMF',
    desc:'Bridges INC-CR incident + SEV-SR severity + NTF-AR notification + REM-CR remediation into a unified EU AI Act Article 73 investigation package per incident period. iriHash = sha256(incRoot ∥ sevRoot ∥ nfRoot ∥ remRoot ∥ wearEpoch). A market surveillance authority investigating a provider\'s incident reporting compliance gets one chain receipt per incident: the detection timestamp sealed at discovery, the severity classification sealed at classification, the notification event sealed at filing, and the remediation commitment sealed at action time. Any post-hoc modification to any component produces a divergent iriHash. The IRI-BR closes the regulatory investigation gap — not whether the AI caused harm, but whether the provider\'s incident reporting was adversarially verifiable.',
    ext:'Bridges FAM-ARI INC + SEV + NTF + REM into unified incident response root',
    color:'text-sky-400', border:'border-sky-500/50', bg:'bg-sky-500/12',
    icon:<GitMerge className="w-5 h-5"/>,
  },
  {
    id:'GP-#263', code:'ARI-PR', family:'FAM-ARI',
    title:'AI Regulatory Incident Receipt',
    standard:'EU AI Act Article 73 · FDA MedWatch · NIST AI RMF Manage',
    desc:'Cross-maps AI regulatory incident chain to EU AI Act Article 73 (serious incident notification), FDA MedWatch for AI/ML Software as a Medical Device, and NIST AI RMF Manage function (incident response). The compliance receipt binds the specific AI system version, incident classification, and regulatory authority to the incident chain per reporting period. A market surveillance authority investigating whether an AI provider met its mandatory incident reporting obligations gets one adversarially verifiable chain covering: when the incident was detected internally, how it was classified, when the authority was notified, and what remediation was committed to. Bridges FAM-ARI into GPC-CR cross-domain root.',
    ext:'Bridges FAM-ARI into GPC-CR cross-domain root (GP-#143)',
    color:'text-cyan-400', border:'border-cyan-500/50', bg:'bg-cyan-500/12',
    icon:<ShieldCheck className="w-5 h-5"/>,
  },
];

type SevTier = 'CRITICAL'|'HIGH'|'MEDIUM'|'LOW';
type RemAction = 'RETRAINED'|'SUSPENDED'|'PATCHED'|'MONITORING_ENHANCED';
const SEV_CLS: Record<SevTier,string> = { CRITICAL:'text-red-400 font-bold', HIGH:'text-orange-400', MEDIUM:'text-amber-400', LOW:'text-emerald-400' };
const REM_CLS: Record<RemAction,string> = { RETRAINED:'text-emerald-400', SUSPENDED:'text-red-400', PATCHED:'text-amber-400', MONITORING_ENHANCED:'text-sky-400' };

interface AriTick {
  tick: number;
  systemVersion: string;
  affectedCount: number;
  demographicDisparity: number;
  severity: SevTier;
  detectionToNotificationDays: number;
  reported: boolean;
  remAction: RemAction;
  incTag: string;
  iriBrTag: string;
  verdict: 'VERIFIED'|'BREACH';
}

function buildAriTick(tick: number): AriTick {
  const SEVS: SevTier[] = ['CRITICAL','HIGH','MEDIUM','LOW','HIGH','CRITICAL'];
  const REMS: RemAction[] = ['RETRAINED','SUSPENDED','PATCHED','MONITORING_ENHANCED','PATCHED','SUSPENDED'];
  const systemVersion = `DI-v${1 + djb2(`sv-${tick}`) % 3}.${djb2(`sv2-${tick}`) % 10}.${djb2(`sv3-${tick}`) % 5}`;
  const affectedCount = 200 + (djb2(`ac-${tick}`) % 800) * 10;
  const demographicDisparity = sf(0.60, 1.05, `dd-${tick}`);
  const severity: SevTier = SEVS[djb2(`sv-${tick}`) % 6];
  const detectionToNotificationDays = 2 + djb2(`dn-${tick}`) % 60;
  const reported = djb2(`rp-${tick}`) % 3 !== 0;
  const remAction: RemAction = REMS[djb2(`ra-${tick}`) % 6];
  const alarm = demographicDisparity < 0.75 || detectionToNotificationDays > 15;
  const incTag = mockTag(`INC-${tick}-${systemVersion}-${affectedCount}`);
  const iriBrTag = mockTag(`IRI-BR-${tick}-${incTag}-${severity}`);
  const verdict: AriTick['verdict'] = alarm && !reported ? 'BREACH' : 'VERIFIED';
  return { tick, systemVersion, affectedCount, demographicDisparity, severity, detectionToNotificationDays, reported, remAction, incTag, iriBrTag, verdict };
}

function AiIncidentDemo() {
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  const [history, setHistory] = useState<AriTick[]>([]);
  const tickRef = useRef(0);
  const runTick = useCallback(() => { const t = ++tickRef.current; setTick(t); setHistory(prev => [buildAriTick(t), ...prev].slice(0, 16)); }, []);
  useEffect(() => { runTick(); if (!running) return; const id = setInterval(runTick, 1500); return () => clearInterval(id); }, [running, runTick]);
  const latest = history[0];

  return (
    <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-orange-500/50 bg-orange-500/14 px-3 py-1 text-xs font-mono text-orange-400 mb-2">
            <Activity className="w-3 h-3 animate-pulse"/>INC-CR · SEV-SR · NTF-AR · REM-CR · browser-simulated
          </div>
          <h2 className="text-xl font-bold">Incident Reporting Gate — EU AI Act Article 73 Demo</h2>
          <p className="text-xs text-muted-foreground mt-1">Detection timestamp · severity tier · notification timeline · remediation commitment · IRI-BR receipt per incident cycle</p>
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
            { label:'Severity', value:latest.severity, cls:SEV_CLS[latest.severity], sub:`System: ${latest.systemVersion}`, alarm:latest.severity==='CRITICAL'||latest.severity==='HIGH' },
            { label:'Demographic Disparity', value:latest.demographicDisparity.toFixed(3), cls:latest.demographicDisparity<0.75?'text-red-400 font-bold':latest.demographicDisparity<0.85?'text-orange-400':'text-emerald-400', sub:'Performance ratio Black/white', alarm:latest.demographicDisparity<0.75 },
            { label:'Detect → Notify', value:`${latest.detectionToNotificationDays}d`, cls:latest.detectionToNotificationDays>15?'text-red-400 font-bold':latest.detectionToNotificationDays>10?'text-amber-400':'text-emerald-400', sub:'EU Art. 73: ≤15d for life-threatening', alarm:latest.detectionToNotificationDays>15 },
            { label:'Reported', value:latest.reported?'YES':'NO', cls:latest.reported?'text-emerald-400':'text-red-400 font-bold', sub:latest.remAction, alarm:!latest.reported },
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
        <div className="rounded-xl border border-orange-500/40 bg-orange-500/10 p-5 mb-5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest">IRI-BR Receipt — EU AI Act Article 73 Regulator View</p>
            <span className={`text-[13px] font-mono border rounded px-2 py-0.5 ${latest.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/50':'text-red-400 border-red-500/50'}`}>{latest.verdict}</span>
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[13px] font-mono">
            {[
              { k:'incTag', v:latest.incTag, cls:'text-orange-400' },
              { k:'iriBrTag', v:latest.iriBrTag, cls:'text-sky-400' },
              { k:'receipt', v:'IRI-BR · FAM-ARI · GP-#262', cls:'text-cyan-400' },
              { k:'severity', v:latest.severity, cls:SEV_CLS[latest.severity] },
              { k:'demographicDisparity', v:latest.demographicDisparity<0.75?`${latest.demographicDisparity.toFixed(3)} — BELOW THRESHOLD`:`${latest.demographicDisparity.toFixed(3)}`, cls:latest.demographicDisparity<0.75?'text-red-400 font-bold':'' },
              { k:'detectToNotify', v:`${latest.detectionToNotificationDays}d${latest.detectionToNotificationDays>15?' — EXCEEDS 15d LIMIT':''}`, cls:latest.detectionToNotificationDays>15?'text-red-400 font-bold':'' },
            ].map(({ k, v, cls }) => (
              <div key={k} className="flex justify-between gap-2"><span className="opacity-50 shrink-0">{k}</span><span className={`truncate ${cls}`}>{v}</span></div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border/40 bg-background/50 overflow-hidden">
        <div className="px-4 py-2 border-b border-border/40 flex items-center justify-between">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/60">IRI-BR chain log — incident reporting receipt per detection cycle</span>
          <span className="text-[13px] font-mono text-muted-foreground/40">INC+SEV+NTF+REM · CRTA per incident</span>
        </div>
        <div className="max-h-48 overflow-y-auto">
          <AnimatePresence initial={false}>
            {history.map((m, i) => (
              <motion.div key={m.tick} initial={{ opacity:0, x:-8 }} animate={{ opacity:1, x:0 }} transition={{ duration:0.25 }}
                className={`flex items-center gap-3 px-4 py-2 text-[13px] font-mono border-b border-border/20 last:border-0 ${i===0?'bg-orange-500/10':''}`}>
                <span className="text-muted-foreground/40 shrink-0">#{m.tick.toString().padStart(4,'0')}</span>
                <span className={`shrink-0 px-1.5 py-px rounded border text-[13px] ${m.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/50':'text-red-400 border-red-500/50'}`}>{m.verdict}</span>
                <span className={`shrink-0 font-bold ${SEV_CLS[m.severity]}`}>{m.severity}</span>
                <span className="shrink-0 text-muted-foreground/60">{m.systemVersion}</span>
                {m.detectionToNotificationDays > 15 && <span className="shrink-0 text-red-400 font-bold text-[13px]">LATE!</span>}
                {!m.reported && <span className="shrink-0 text-red-400 text-[13px]">UNREPORTED</span>}
                {m.demographicDisparity < 0.75 && <span className="shrink-0 text-orange-400 text-[13px]">DISPARITY!</span>}
                <span className="text-orange-400/70 truncate">{m.iriBrTag}</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

const COMPLIANCE_ROWS = [
  { std:'EU AI Act Article 73(1)', clause:'Serious incident notification obligation', pcm:'INC-CR', id:'GP-#258', color:'text-orange-400' },
  { std:'FDA AI/ML SaMD Action Plan', clause:'Post-market performance monitoring', pcm:'INC-CR', id:'GP-#258', color:'text-orange-400' },
  { std:'EU AI Act Article 73(1)', clause:'Severity classification — "serious incident" definition', pcm:'SEV-SR', id:'GP-#259', color:'text-amber-400' },
  { std:'ISO 14971', clause:'Risk management incident classification', pcm:'SEV-SR', id:'GP-#259', color:'text-amber-400' },
  { std:'EU AI Act Article 73', clause:'15-day notification timeline for life-threatening incidents', pcm:'NTF-AR', id:'GP-#260', color:'text-yellow-400' },
  { std:'FDA 21 CFR Part 803', clause:'MDR notification timeline', pcm:'NTF-AR', id:'GP-#260', color:'text-yellow-400' },
  { std:'EU AI Act Article 73(5)', clause:'Corrective action and remediation reporting', pcm:'REM-CR', id:'GP-#261', color:'text-lime-400' },
  { std:'NIST AI RMF Respond', clause:'Unified incident response package', pcm:'IRI-BR', id:'GP-#262', color:'text-sky-400' },
  { std:'EU AI Act / FDA / NIST RMF', clause:'Cross-domain incident bridge', pcm:'ARI-PR', id:'GP-#263', color:'text-cyan-400' },
];

const CHAIN_BRIDGES = [
  { from:'FAM-ARI INC + SEV + NTF + REM', to:'IRI-BR · GP-#262', desc:'Detection, severity classification, notification timeline, and remediation commitment sealed into one EU AI Act Article 73 investigation package. A market surveillance authority gets one chain receipt per incident — the INC-CR proves when Epic\'s Deterioration Index disparity was internally detected; the SEV-SR proves how it was classified; the NTF-AR proves when (or whether) authorities were notified. Retroactive adjustment to any component produces a divergent iriBrTag.', color:'border-sky-500/50 text-sky-400' },
  { from:'FAM-ARI INC-CR + FAM-MDS drift chain', to:'Detection-to-Incident Root', desc:'Incident reporting chains back to model drift surveillance: the INC-CR detection timestamp is bound to the DRF-CR drift detection event from FAM-MDS. A regulator can verify that an incident was reported after (not before) the drift threshold breach was sealed — closing the gap where a provider might claim to have "just discovered" an incident they had detected weeks earlier via drift monitoring.', color:'border-orange-500/50 text-orange-400' },
  { from:'FAM-ARI ARI-PR + FAM-AIG + FAM-MDS + FAM-TDP', to:'GPC-CR Full AI Lifecycle Incident Root', desc:'Training data provenance, inference governance, drift surveillance, and incident reporting all bridge into GPC-CR. EU AI Act requires high-risk AI systems to address all four lifecycle phases. One GPC-CR receipt covers: what the model was trained on, what it computed today, whether its performance degraded, and whether every incident was reported on time — all adversarially verifiable per wear epoch.', color:'border-cyan-500/50 text-cyan-400' },
];

function ComplianceTicker() {
  const items = [
    { std:'EU AI Act Article 73 Serious Incident', receipt:'INC-CR', color:'text-orange-400' },
    { std:'FDA AI/ML SaMD Post-Market Monitoring', receipt:'INC-CR', color:'text-orange-400' },
    { std:'EU Art. 73(1) Severity Classification', receipt:'SEV-SR', color:'text-amber-400' },
    { std:'ISO 14971 Risk Management', receipt:'SEV-SR', color:'text-amber-400' },
    { std:'EU Art. 73 15-Day Notification', receipt:'NTF-AR', color:'text-yellow-400' },
    { std:'FDA 21 CFR Part 803 MDR', receipt:'NTF-AR', color:'text-yellow-400' },
    { std:'EU Art. 73(5) Corrective Action', receipt:'REM-CR', color:'text-lime-400' },
    { std:'NIST AI RMF Respond Function', receipt:'IRI-BR', color:'text-sky-400' },
  ];
  const [pos, setPos] = useState(0);
  useEffect(() => { const id = setInterval(() => setPos(p => p - 1), 28); return () => clearInterval(id); }, []);
  const repeated = [...items, ...items, ...items];
  return (
    <div className="overflow-hidden border-t border-b border-orange-500/15 py-2.5 mb-10 bg-orange-500/3">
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

export default function AiIncidentChain() {
  const [selected, setSelected] = useState<InnovationItem | null>(null);
  const [activeCard, setActiveCard] = useState<string|null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      <section className="relative overflow-hidden border-b border-border/30 pt-20 md:pt-24 pb-16">
        <HeroARI />
        <div className="relative z-10 max-w-5xl mx-auto px-6 text-center">
          <motion.div initial="hidden" animate="show" variants={fade} transition={{ duration:0.5 }}>
            <div className="inline-flex items-center gap-2 rounded-full border border-orange-500/50 bg-orange-500/14 px-4 py-1.5 text-xs font-mono text-orange-400 mb-6">
              <Zap className="w-3 h-3"/>FAM-ARI · GP-#258–#263 · preparing
            </div>
            <h1 className="text-5xl sm:text-6xl font-black tracking-tight mb-4 leading-none">
              AI Incident <span className="text-orange-400">Reporting</span> Chain
            </h1>
            <p className="text-base font-mono text-muted-foreground/80 mb-3">
              <PcmRtos/>-Sealed Incident Detection · Severity Classification · Notification Timeline · Remediation Commitment
            </p>
            <p className="max-w-3xl mx-auto text-muted-foreground/70 text-sm leading-relaxed mb-8">
              Epic Systems' Deterioration Index AI performed substantially worse for Black patients at Stanford and other hospitals. An internal 2021 study identified the disparity. No mandatory incident report was filed under any applicable framework. EU AI Act Article 73 requires notification of serious incidents — but the notification is triggered by the provider's own determination that an incident is "serious." The INC-CR seals the detection timestamp at discovery — before the incident enters any incident management system the provider controls for reporting preparation.
            </p>
            <div className="flex flex-wrap gap-2 justify-center">
              {['6 FAM-ARI Inventions','EU AI Act Article 73','FDA AI/ML SaMD','ISO 14971','NIST AI RMF Manage'].map(t => (
                <span key={t} className="inline-flex items-center gap-1.5 rounded-full border border-orange-500/45 bg-orange-500/12 px-3 py-1 text-xs font-mono text-orange-400/80">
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
              <p className="text-sm font-bold text-red-400">Epic Deterioration Index — 2021 · racial performance disparity · internal study · no public incident report</p>
              <p className="text-sm text-muted-foreground/80 mt-1 leading-relaxed">
                Epic Systems' Deterioration Index AI was widely deployed to predict clinical deterioration in hospital patients. A 2021 study by Stanford researchers published in JAMA Internal Medicine found that the model's performance was substantially worse for Black patients than white patients — the model was trained on data from Epic's largest hospital customers, which skewed toward healthier, wealthier, majority-white patient populations. The performance gap meant Black patients were less likely to be flagged before deteriorating. Despite the FDA's 2021 Action Plan for AI/ML-Based Software as a Medical Device identifying post-market performance drift as a primary unresolved challenge, no public incident report was filed under any mandatory framework. The incident reporting determination — whether this constituted a "serious incident" requiring notification — remained with Epic.
              </p>
            </div>
          </div>
        </div>
        <p className="text-xs font-mono text-muted-foreground/40 px-1 mb-8">Source: Nestor et al., JAMA Internal Medicine (2021) · FDA AI/ML SaMD Action Plan (January 2021) · MIT Technology Review reporting</p>
      </div>

      <ComplianceTicker />
      <AiIncidentDemo />

      <section className="max-w-5xl mx-auto px-6 py-12 border-t border-border/30">
        <div className="text-center mb-8">
          <p className="text-xs font-mono uppercase tracking-[0.25em] text-orange-400/70 mb-2">FAM-ARI · 6 Inventions</p>
          <h2 className="text-2xl font-bold mb-2">Incident Reporting Chain Inventions</h2>
          <p className="text-sm text-muted-foreground/60">Inspector viewpoint: the provider who must report decides whether the event meets the threshold, sets the detection date, and controls the remediation record</p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {ARI_INNOVATIONS.map(inv => (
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
            Incident detection timestamps (detectionTimestamp) are system-generated at the time the monitoring system flags the anomaly — in production this requires the monitoring system to write the INC-CR before the incident enters any human review queue. Severity classification (sevTier) is caller-asserted at classification time; the SEV-CR seals the classification against the INC-CR, not against the ground truth of harm. Demographic disparity values (demographicDisparity) in this demo are simulated; production requires the model's performance stratification to be sealed at evaluation time. The Epic Deterioration Index study findings cited on this page are sourced from the referenced JAMA Internal Medicine publication — this page asserts that the absence of mandatory incident reporting is the gap, not that Epic caused harm. This demo uses browser-local simulated data; production receipts require a PCM-keyed HMAC chain.
          </p>
        </div>
      </section>
      <InnovationModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
