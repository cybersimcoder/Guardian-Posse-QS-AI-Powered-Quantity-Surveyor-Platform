// MedicalDevice.tsx
// PCM^rtos × Hospital Medical Device Integrity Chain
// FAM-MD inventions GP-#156–#161 (preparing)

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Header } from '@/components/Header';
import {
  Activity, GitMerge, ShieldCheck, Zap, Eye,
  Heart, Droplets, Wind, Image, Network, ArrowRight, Lock,
} from 'lucide-react';

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function mockTag(d: string): string {
  const h = djb2(d), h2 = djb2(d + '|md');
  return h.toString(16).padStart(8,'0') + djb2(d+'ch').toString(16).padStart(4,'0') + '…' + h2.toString(16).slice(-4);
}
function sf(min: number, max: number, seed: string): number {
  return min + (djb2(seed) % 10000) / 10000 * (max - min);
}

function PcmRtos() {
  return <span>PCM<sup className="font-mono text-pink-400 text-[0.55em] tracking-wider align-super">rtos</sup></span>;
}

const fade = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };

// ── Hero — ECG waveform animation ────────────────────────────────────────────

function HeroEcgGrid() {
  const [phase, setPhase] = useState(0);
  const [cells, setCells] = useState<number[]>(() => Array.from({ length: 48 }, (_, i) => i % 3));
  useEffect(() => {
    const pid = setInterval(() => setPhase(p => (p + 1) % 100), 60);
    const cid = setInterval(() => {
      setCells(prev => prev.map((c, i) => Math.random() < 0.04 ? (c + 1) % 3 : c));
    }, 700);
    return () => { clearInterval(pid); clearInterval(cid); };
  }, []);

  const SHADES = ['bg-slate-900/20', 'bg-pink-900/15', 'bg-rose-900/10'];

  // Build a simple ECG-like path
  const ecgPath = () => {
    const pts: string[] = [];
    const W = 300, H = 40;
    for (let x = 0; x <= W; x += 2) {
      const t = ((x + phase * 3) % W) / W;
      let y = H / 2;
      const frac = (t * 10) % 1;
      if (frac < 0.05) y = H / 2 - 15;
      else if (frac < 0.1) y = H / 2 + 8;
      else if (frac < 0.15) y = H / 2 - 30;
      else if (frac < 0.2) y = H / 2 + 5;
      else if (frac < 0.25) y = H / 2;
      pts.push(`${x},${y}`);
    }
    return 'M' + pts.join(' L');
  };

  return (
    <>
      <div className="absolute inset-0 grid grid-cols-8 grid-rows-6 opacity-25 pointer-events-none">
        {cells.map((c, i) => (
          <motion.div key={i} className={`${SHADES[c]} transition-colors duration-700 rounded-sm m-0.5`}
            animate={{ opacity: [0.2, 0.6, 0.3] }}
            transition={{ duration: 4 + (i%5)*0.4, repeat: Infinity, delay: i*0.02, ease:'easeInOut' }} />
        ))}
      </div>
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden opacity-30">
        <svg width="300" height="40" viewBox="0 0 300 40">
          <path d={ecgPath()} fill="none" stroke="rgb(244,114,182)" strokeWidth="1.5" />
        </svg>
      </div>
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden">
        {[0,1,2].map(n => (
          <motion.div key={n} className="absolute rounded-full border border-pink-500/12"
            animate={{ width:['30px','700px'], height:['30px','700px'], opacity:[0.4,0] }}
            transition={{ duration:5, repeat:Infinity, delay:n*1.67, ease:'linear' }} />
        ))}
      </div>
    </>
  );
}

// ── FAM-MD innovations ───────────────────────────────────────────────────────

const MD_INNOVATIONS = [
  {
    id:'GP-#156', code:'VTL-CR', family:'FAM-MD',
    title:'Vital Signs CRTA Receipt',
    standard:'FDA 21 CFR Part 11 · HIPAA §164.312(e)',
    desc:'Patient vital signs (HR, SpO₂, blood pressure, temperature, respiratory rate) sealed as a rtosPCM wear-epoch-rooted CRTA receipt per device scan cycle. Tampered or substituted vitals diverge the chain — detected at the next EHR sync, not during an adverse event investigation.',
    ext:'Extends rtosPCM FAM-T STC chain (GP-#93)',
    color:'text-pink-400', border:'border-pink-500/30', bg:'bg-pink-500/6',
    icon:<Heart className="w-5 h-5" />,
  },
  {
    id:'GP-#157', code:'IFP-SR', family:'FAM-MD',
    title:'Infusion Pump Sync Receipt',
    standard:'FDA 21 CFR Part 11 · IEC 62304 §7',
    desc:'IV pump delivery parameters (rate, volume, drug identifier, concentration) co-bound in a sync receipt per cycle. No delivery parameter can be silently altered between receipts — an incorrect drug or concentration change diverges the IFP chain before the next nursing verification cycle.',
    ext:'Extends FAM-NW WQA-SR sync pattern (GP-#133)',
    color:'text-rose-400', border:'border-rose-500/30', bg:'bg-rose-500/6',
    icon:<Droplets className="w-5 h-5" />,
  },
  {
    id:'GP-#158', code:'DIM-CR', family:'FAM-MD',
    title:'DICOM Image Integrity CRTA Receipt',
    standard:'DICOM PS3.15 · FDA 21 CFR Part 11',
    desc:'Extends VeriGate image anchor (GP-#02) with patient-identity binding. DICOM frame hash + patient MRN hash sealed as a CRTA receipt — image substitution, patient-identity mismatch, or metadata tampering diverges the chain. DICOM PS3.15 cryptographic provenance at the image level.',
    ext:'Extends VeriGate image anchor (GP-#02)',
    color:'text-violet-400', border:'border-violet-500/30', bg:'bg-violet-500/6',
    icon:<Image className="w-5 h-5" />,
  },
  {
    id:'GP-#159', code:'ZTA-MR', family:'FAM-MD',
    title:'Zero Trust Medical Attestation Receipt',
    standard:'NIST SP 800-207 §6 · HIPAA §164.312(e)',
    desc:'Extends ZeroClaw ZTA-SR (GP-#142) for hospital network micro-segmentation. Per-hop attestation from IoT medical device → ward switch → EHR server — each network segment crossing is receipted. No hop can be silently bypassed, satisfying NIST SP 800-207 §6 continuous verification for healthcare networks.',
    ext:'Extends ZeroClaw ZTA-SR (GP-#142) into healthcare network',
    color:'text-teal-400', border:'border-teal-500/30', bg:'bg-teal-500/6',
    icon:<Network className="w-5 h-5" />,
  },
  {
    id:'GP-#160', code:'EHR-BR', family:'FAM-MD',
    title:'EHR Bridge Receipt',
    standard:'HIPAA §164.312 · FDA 21 CFR Part 11',
    desc:'Bridges VTL + IFP + DIM receipts into a unified Electronic Health Record bridge receipt per epoch. bridgeHash = sha256(vtlRoot ∥ ifpRoot ∥ dimRoot ∥ wearEpoch). One receipt — the complete patient data provenance posture across vitals, infusion, and imaging for any FDA audit or HIPAA compliance review.',
    ext:'Bridges FAM-MD VTL + IFP + DIM',
    color:'text-emerald-400', border:'border-emerald-500/30', bg:'bg-emerald-500/6',
    icon:<GitMerge className="w-5 h-5" />,
  },
  {
    id:'GP-#161', code:'FDA-CR', family:'FAM-MD',
    title:'FDA Cybersecurity Compliance CRTA Receipt',
    standard:'FDA Cybersecurity Guidance 2023 · 21st Century Cures Act',
    desc:'Cross-maps medical device chain receipts to FDA 2023 cybersecurity guidance controls (premarket, postmarket, SBOM, vulnerability disclosure). Turns device premarket submission cybersecurity evidence into a hardware-rooted receipt chain — the chain IS the Section 524B evidence package.',
    ext:'Bridges FAM-MD into GPC-CR cross-domain root (GP-#143)',
    color:'text-sky-400', border:'border-sky-500/30', bg:'bg-sky-500/6',
    icon:<ShieldCheck className="w-5 h-5" />,
  },
];

// ── Medical device demo ──────────────────────────────────────────────────────

const DEVICES = [
  { id:'PT-A', type:'Cardiac Monitor',   vitals:['HR','SpO₂','SBP'] },
  { id:'PT-B', type:'Ventilator',        vitals:['RR','PEEP','FiO₂'] },
  { id:'PT-C', type:'Infusion Pump',     vitals:['Rate','Vol','Drug'] },
  { id:'PT-D', type:'Glucose Monitor',   vitals:['BGL','Trend','IoB'] },
];

interface PatientDevice {
  id: string;
  type: string;
  readings: { label: string; value: string; alert: boolean }[];
  chainOk: boolean;
  vtlTag: string;
  hopCount: number;
}

function buildDevice(id: string, type: string, vitals: string[], tick: number): PatientDevice {
  const readings = vitals.map((label, i) => {
    const seed = `${id}-${label}-${tick}`;
    let value = '';
    let alert = false;
    if (label === 'HR') { const v = Math.round(sf(52, 118, seed)); alert = v > 100 || v < 60; value = `${v} bpm`; }
    else if (label === 'SpO₂') { const v = Math.round(sf(91, 100, seed)); alert = v < 95; value = `${v}%`; }
    else if (label === 'SBP') { const v = Math.round(sf(88, 162, seed)); alert = v > 140 || v < 90; value = `${v} mmHg`; }
    else if (label === 'RR') { const v = Math.round(sf(10, 26, seed)); alert = v > 20; value = `${v}/min`; }
    else if (label === 'PEEP') { const v = sf(4, 12, seed).toFixed(1); value = `${v} cmH₂O`; }
    else if (label === 'FiO₂') { const v = Math.round(sf(21, 80, seed)); alert = v > 60; value = `${v}%`; }
    else if (label === 'Rate') { const v = sf(10, 125, seed).toFixed(1); value = `${v} mL/h`; }
    else if (label === 'Vol') { const v = Math.round(sf(50, 500, seed)); value = `${v} mL`; }
    else if (label === 'Drug') { value = ['NaCl 0.9%','D5W','Heparin','Vanc'][djb2(seed)%4]; }
    else if (label === 'BGL') { const v = Math.round(sf(62, 218, seed)); alert = v > 180 || v < 70; value = `${v} mg/dL`; }
    else if (label === 'Trend') { value = ['↑','↔','↓','↑↑'][djb2(seed)%4]; }
    else if (label === 'IoB') { value = `${sf(0, 4.2, seed).toFixed(1)} U`; }
    else value = `${Math.round(sf(10, 99, seed))}`;
    return { label, value, alert };
  });
  const sig = readings.map(r => `${r.label}:${r.value}`).join('|');
  const vtlTag = mockTag(`VTL-${id}-${tick}-${sig}`);
  const chainOk = !(djb2(`chain-${id}-${tick}`) % 14 === 0);
  const hopCount = 1 + (djb2(`hops-${id}-${tick}`) % 3);
  return { id, type, readings, chainOk, vtlTag, hopCount };
}

interface MedTick {
  tick: number;
  devices: PatientDevice[];
  ehrTag: string;
  ehrBridgeTag: string;
  verdict: 'VERIFIED' | 'REJECTED';
}

function buildMedTick(tick: number): MedTick {
  const devices = DEVICES.map(d => buildDevice(d.id, d.type, d.vitals, tick));
  const allTags = devices.map(d => d.vtlTag).join('|');
  const ehrTag = mockTag(`EHR-${tick}-${allTags}`);
  const ehrBridgeTag = mockTag(`EHR-BR-${tick}-${ehrTag}`);
  const verdict: MedTick['verdict'] = devices.some(d => !d.chainOk) && djb2(`mv-${tick}`) % 3 === 0 ? 'REJECTED' : 'VERIFIED';
  return { tick, devices, ehrTag, ehrBridgeTag, verdict };
}

function MedicalDemo() {
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  const [history, setHistory] = useState<MedTick[]>([]);
  const tickRef = useRef(0);

  const runTick = useCallback(() => {
    const t = ++tickRef.current;
    const m = buildMedTick(t);
    setTick(t);
    setHistory(prev => [m, ...prev].slice(0, 16));
  }, []);

  useEffect(() => {
    runTick();
    if (!running) return;
    const id = setInterval(runTick, 1600);
    return () => clearInterval(id);
  }, [running, runTick]);

  const latest = history[0];

  return (
    <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-pink-500/30 bg-pink-500/8 px-3 py-1 text-xs font-mono text-pink-400 mb-2">
            <Activity className="w-3 h-3 animate-pulse" />
            VTL-CR · IFP-SR · ZTA-MR chain · browser-simulated
          </div>
          <h2 className="text-xl font-bold">Medical Device Gate — Vital Signs Chain Demo</h2>
          <p className="text-xs text-muted-foreground mt-1">4 patient devices · vitals + infusion + imaging · VTL-CR receipt per scan cycle</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground/50">tick #{tick}</span>
          <button onClick={() => setRunning(v => !v)}
            className={`text-xs font-mono border rounded px-3 py-1.5 transition-colors ${running ? 'border-pink-500/40 text-pink-400 hover:bg-pink-500/10' : 'border-border text-muted-foreground'}`}>
            {running ? '⏸ PAUSE' : '▶ RUN'}
          </button>
        </div>
      </div>

      {/* Device cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        {(latest?.devices ?? []).map(d => {
          const hasAlert = d.readings.some(r => r.alert);
          const cls = !d.chainOk ? 'border-red-500/40 bg-red-500/6' : hasAlert ? 'border-amber-500/40 bg-amber-500/6' : 'border-emerald-500/40 bg-emerald-500/6';
          return (
            <div key={d.id} className={`rounded-xl border p-4 space-y-2 ${cls}`}>
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold">{d.id}</span>
                <span className={`text-[9px] font-mono border rounded px-1 py-px ${d.chainOk ? 'text-emerald-400 border-emerald-500/30' : 'text-red-400 border-red-500/30'}`}>
                  {d.chainOk ? 'CHAIN OK' : 'CHAIN ERR'}
                </span>
              </div>
              <p className="text-[9px] text-muted-foreground/60">{d.type}</p>
              <div className="space-y-1">
                {d.readings.map(r => (
                  <div key={r.label} className="flex justify-between text-[10px] font-mono">
                    <span className="opacity-50">{r.label}</span>
                    <span className={r.alert ? 'text-amber-400 font-bold' : ''}>{r.value}</span>
                  </div>
                ))}
              </div>
              <p className="text-[9px] font-mono text-muted-foreground/50 truncate">{d.vtlTag}</p>
              <p className="text-[9px] text-muted-foreground/40">{d.hopCount} ZTA hop{d.hopCount>1?'s':''}</p>
            </div>
          );
        })}
      </div>

      {latest && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
          <div className="rounded-xl border border-border/40 bg-muted/5 p-5">
            <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest mb-3">EHR Bridge Posture</p>
            <div className="space-y-2 text-[11px] font-mono">
              {[
                { k:'devices',   v:'4 active', cls:'' },
                { k:'chain err', v:`${latest.devices.filter(d=>!d.chainOk).length}`, cls:latest.devices.some(d=>!d.chainOk)?'text-red-400':'' },
                { k:'alerts',    v:`${latest.devices.flatMap(d=>d.readings).filter(r=>r.alert).length} readings`, cls:'' },
                { k:'ehrTag',    v:latest.ehrTag, cls:'text-pink-400' },
                { k:'bridgeTag', v:latest.ehrBridgeTag, cls:'text-emerald-400' },
              ].map(({ k, v, cls }) => (
                <div key={k} className="flex justify-between gap-4">
                  <span className="text-muted-foreground/50 shrink-0">{k}</span>
                  <span className={`truncate ${cls}`}>{v}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-pink-500/20 bg-pink-500/4 p-5">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest">EHR-BR Receipt</p>
              <span className={`text-[10px] font-mono border rounded px-2 py-0.5 ${latest.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/30':'text-red-400 border-red-500/30'}`}>{latest.verdict}</span>
            </div>
            <div className="space-y-1.5 text-[11px] font-mono">
              {[
                { k:'ehrBridge', v:latest.ehrBridgeTag, cls:'text-pink-400' },
                { k:'receipt',   v:'EHR-BR · FAM-MD · GP-#160', cls:'text-emerald-400' },
                { k:'standard',  v:'HIPAA §164.312 · FDA 21 CFR 11', cls:'' },
                { k:'covers',    v:'VTL + IFP + DIM receipts', cls:'text-violet-400' },
              ].map(({ k, v, cls }) => (
                <div key={k} className="flex justify-between gap-4">
                  <span className="text-muted-foreground/50 shrink-0">{k}</span>
                  <span className={`truncate ${cls}`}>{v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border/40 bg-background/50 overflow-hidden">
        <div className="px-4 py-2 border-b border-border/40 flex items-center justify-between">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/60">EHR-BR chain log</span>
          <span className="text-[10px] font-mono text-muted-foreground/40">4 devices · VTL+IFP+DIM · ZTA hop receipts</span>
        </div>
        <div className="max-h-48 overflow-y-auto">
          <AnimatePresence initial={false}>
            {history.map((m, i) => (
              <motion.div key={m.tick} initial={{ opacity:0, x:-8 }} animate={{ opacity:1, x:0 }} transition={{ duration:0.25 }}
                className={`flex items-center gap-3 px-4 py-2 text-[11px] font-mono border-b border-border/20 last:border-0 ${i===0?'bg-pink-500/4':''}`}>
                <span className="text-muted-foreground/40 shrink-0">#{m.tick.toString().padStart(4,'0')}</span>
                <span className={`shrink-0 px-1.5 py-px rounded border text-[10px] ${m.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/30':'text-red-400 border-red-500/30'}`}>{m.verdict}</span>
                <span className="text-pink-400/80 truncate">{m.ehrBridgeTag}</span>
                <span className="text-muted-foreground/40 shrink-0 ml-auto">{m.devices.filter(d=>!d.chainOk).length}E</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

// ── Compliance + bridges ─────────────────────────────────────────────────────

const COMPLIANCE_ROWS = [
  { std:'FDA 21 CFR Part 11',          clause:'Electronic records integrity',        pcm:'VTL-CR', id:'GP-#156', color:'text-pink-400' },
  { std:'HIPAA §164.312(e)',            clause:'Transmission integrity controls',     pcm:'VTL-CR', id:'GP-#156', color:'text-pink-400' },
  { std:'IEC 62304 §7',                clause:'Medical device software lifecycle',   pcm:'IFP-SR', id:'GP-#157', color:'text-rose-400' },
  { std:'DICOM PS3.15',                clause:'Cryptographic image provenance',      pcm:'DIM-CR', id:'GP-#158', color:'text-violet-400' },
  { std:'NIST SP 800-207 §6',          clause:'Continuous ZTA verification',         pcm:'ZTA-MR', id:'GP-#159', color:'text-teal-400' },
  { std:'HIPAA §164.312(e)',            clause:'Network micro-segmentation',         pcm:'ZTA-MR', id:'GP-#159', color:'text-teal-400' },
  { std:'HIPAA §164.312',              clause:'EHR data integrity posture',          pcm:'EHR-BR', id:'GP-#160', color:'text-emerald-400' },
  { std:'FDA Cybersecurity Guid. 2023', clause:'Section 524B premarket evidence',   pcm:'FDA-CR', id:'GP-#161', color:'text-sky-400' },
  { std:'21st Century Cures Act',      clause:'Medical device cybersecurity',        pcm:'FDA-CR', id:'GP-#161', color:'text-sky-400' },
];

const CHAIN_BRIDGES = [
  { from:'FAM-MD VTL + IFP + DIM', to:'EHR-BR · GP-#160', desc:'Three medical device receipt families fused into a unified EHR Bridge Receipt. bridgeHash = sha256(vtlRoot ∥ ifpRoot ∥ dimRoot ∥ wearEpoch). One receipt — complete patient data provenance across vitals, infusion, and imaging for FDA audit or HIPAA compliance review.', color:'border-emerald-500/30 text-emerald-400' },
  { from:'ZeroClaw ZTA-SR (GP-#142) + FAM-MD ZTA-MR', to:'Healthcare ZTA Chain', desc:'NIST SP 800-207 §6 continuous verification extended into hospital network micro-segmentation. Per-hop receipts from IoT medical device → ward switch → EHR server — same ZTA-SR construction that guards the ZeroClaw C2 relay, now guarding patient data in transit.', color:'border-teal-500/30 text-teal-400' },
  { from:'FAM-MD FDA-CR #161 + FAM-ZC #143 + FAM-SC #149', to:'GPC-CR Cross-Domain', desc:'Guardian Posse Cross-Domain root spans medical device chain + SCADA sensor chain + ZeroClaw cyber chain. A single GPC receipt covers clinical, industrial control, and cyber operations — one audit-ready root for all three domains per wear epoch.', color:'border-sky-500/30 text-sky-400' },
];

function ComplianceTicker() {
  const items = [
    { std:'FDA 21 CFR Part 11',   receipt:'VTL-CR', color:'text-pink-400' },
    { std:'HIPAA §164.312',       receipt:'EHR-BR', color:'text-emerald-400' },
    { std:'DICOM PS3.15',         receipt:'DIM-CR', color:'text-violet-400' },
    { std:'NIST SP 800-207 §6',   receipt:'ZTA-MR', color:'text-teal-400' },
    { std:'IEC 62304 §7',         receipt:'IFP-SR', color:'text-rose-400' },
    { std:'FDA Cyber Guid. 2023', receipt:'FDA-CR', color:'text-sky-400' },
    { std:'21st Century Cures',   receipt:'FDA-CR', color:'text-sky-400' },
    { std:'HIPAA Transmission',   receipt:'ZTA-MR', color:'text-teal-400' },
  ];
  const all = [...items, ...items];
  return (
    <div className="overflow-hidden border-t border-b border-border/30 bg-muted/4 py-3 my-6 relative">
      <div className="absolute left-0 top-0 bottom-0 w-12 bg-gradient-to-r from-background to-transparent z-10 pointer-events-none" />
      <div className="absolute right-0 top-0 bottom-0 w-12 bg-gradient-to-l from-background to-transparent z-10 pointer-events-none" />
      <motion.div className="flex gap-6 w-max" animate={{ x:['0%','-50%'] }} transition={{ duration:30, repeat:Infinity, ease:'linear' }}>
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

export default function MedicalDevice() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <section className="relative pt-32 pb-20 overflow-hidden">
        <HeroEcgGrid />
        <div className="relative z-10 text-center max-w-4xl mx-auto px-6">
          <motion.div variants={fade} initial="hidden" animate="show"
            className="inline-flex items-center gap-2 rounded-full border border-pink-500/30 bg-pink-500/8 px-4 py-1.5 text-xs font-mono text-pink-400 mb-6">
            <Heart className="w-3.5 h-3.5 animate-pulse" />
            FAM-MD · GP-#156–#161 · preparing
          </motion.div>
          <motion.h1 variants={fade} initial="hidden" animate="show" transition={{ delay:0.08 }}
            className="text-4xl sm:text-6xl font-bold tracking-tight mb-4">
            Medical <span className="text-pink-400">Device</span> Integrity Chain
          </motion.h1>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{ delay:0.14 }}
            className="text-base sm:text-lg font-semibold text-foreground/70 tracking-wide mb-2">
            <PcmRtos />-Sealed Vitals · DICOM Chain · FDA Section 524B Evidence
          </motion.p>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{ delay:0.22 }}
            className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed">
            Every patient vital sealed as a wear-epoch-rooted CRTA receipt per device scan cycle.
            DICOM images carry VeriGate-compatible provenance. Hospital network hops receipted
            per ZTA-MR. One EHR bridge receipt — complete FDA Section 524B cybersecurity evidence.
          </motion.p>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ delay:0.28 }}
            className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {['6 FAM-MD Inventions','FDA 21 CFR Part 11','HIPAA §164.312','DICOM PS3.15','ZeroClaw ZTA Bridge'].map(label => (
              <span key={label} className="inline-flex items-center gap-1.5 border border-pink-500/40 rounded-full px-3 py-1 text-xs font-mono text-pink-400 bg-pink-500/6">
                <ShieldCheck className="w-3 h-3" />{label}
              </span>
            ))}
          </motion.div>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ delay:0.34 }}
            className="mt-8 max-w-2xl mx-auto rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-5 text-left">
            <div className="flex items-start gap-3">
              <Lock className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-emerald-400 mb-1">FDA Section 524B — the chain IS the evidence</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  FDA-CR (#161) maps FAM-MD receipts to FDA 2023 cybersecurity guidance controls.
                  The receipt chain becomes the premarket submission cybersecurity evidence package —
                  hardware-rooted provenance, not a spreadsheet.
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <ComplianceTicker />
      <MedicalDemo />

      <section className="max-w-5xl mx-auto px-6 py-12 border-t border-border/30">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-pink-500/30 bg-pink-500/8 px-4 py-1.5 text-xs font-mono text-pink-400 mb-4">
            <Zap className="w-3.5 h-3.5" />FAM-MD — 6 medical device chain innovations
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold"><PcmRtos /> Medical Device Innovations</h2>
        </div>
        <motion.div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
          variants={{ show:{ transition:{ staggerChildren:0.07 } } }} initial="hidden" whileInView="show" viewport={{ once:true, margin:'-60px' }}>
          {MD_INNOVATIONS.map(inv => (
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
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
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
            <span className="col-span-5">Standard</span><span className="col-span-3">Clause</span><span className="col-span-2">Receipt</span><span className="col-span-2 text-right">Patent</span>
          </div>
          {COMPLIANCE_ROWS.map((r, i) => (
            <div key={i} className={`grid grid-cols-12 px-4 py-2.5 text-[11px] border-b border-border/20 last:border-0 ${i%2===0?'bg-muted/3':''}`}>
              <span className="col-span-5 font-mono text-foreground/70">{r.std}</span>
              <span className="col-span-3 text-muted-foreground">{r.clause}</span>
              <span className={`col-span-2 font-mono font-bold ${r.color}`}>{r.pcm}</span>
              <span className={`col-span-2 text-right font-mono ${r.color}`}>{r.id}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="max-w-5xl mx-auto px-6 py-8 border-t border-border/30">
        <div className="flex items-start gap-3 rounded-xl border border-border/30 bg-muted/5 p-5">
          <Eye className="w-4 h-4 text-muted-foreground/50 shrink-0 mt-0.5" />
          <p className="text-xs text-muted-foreground leading-relaxed">
            <span className="font-semibold text-foreground/70">Honesty tier. </span>
            Demo is browser-simulated — no live patient data, EHR, or real medical devices.
            Patient IDs are illustrative (PT-A…D). FAM-MD inventions GP-#156–#161 are in{' '}
            <span className="font-mono text-pink-400">preparing</span> stage.
            Production deployment requires server-side rtosPCM integration with the device's
            embedded RTOS firmware and hospital network FHIR/HL7 data pipeline.
          </p>
        </div>
      </section>

      <section className="max-w-5xl mx-auto px-6 py-8 border-t border-border/30">
        <p className="text-center font-mono text-[9px] uppercase tracking-widest text-muted-foreground mb-4">Related verticals</p>
        <div className="flex flex-wrap justify-center gap-3">
          {[
            { label: 'PCM × Surgical Robots', href: '/pcm-surgical', color: 'text-purple-400 border-purple-500/30' },
            { label: 'PCM^bot Hub',           href: '/pcm-bot',      color: 'text-lime-400 border-lime-500/30' },
          ].map(({ label, href, color }) => (
            <a key={href} href={`${import.meta.env.BASE_URL}${href.slice(1)}`}
              className={`font-mono text-[10px] uppercase tracking-widest border px-4 py-2 hover:opacity-80 transition-opacity ${color}`}>
              {label} →
            </a>
          ))}
        </div>
      </section>
      <footer className="border-t border-border/30 mt-8 py-8 text-center text-xs text-muted-foreground/40 font-mono">
        Guardian Posse™ Medical Device Chain · FAM-MD · GP-#156–#161 · FDA 2023 · HIPAA · IEC 62304
      </footer>
    </div>
  );
}
