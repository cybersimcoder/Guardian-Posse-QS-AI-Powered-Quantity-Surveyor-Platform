// MaritimeChain.tsx
// PCM^rtos × Maritime MARPOL Integrity Chain
// FAM-MT inventions GP-#198–#203 (preparing)
// Inspector viewpoint: Oil record book fraud, ballast water, MARPOL

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Header } from '@/components/Header';
import {
  Activity, GitMerge, ShieldCheck, Zap, Eye,
  Anchor, Waves, ArrowRight, AlertTriangle, Droplets, FileText, BarChart2,
} from 'lucide-react';

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function mockTag(d: string): string {
  const h = djb2(d), h2 = djb2(d + '|mt');
  return h.toString(16).padStart(8,'0') + djb2(d+'ch').toString(16).padStart(4,'0') + '…' + h2.toString(16).slice(-4);
}
function sf(min: number, max: number, seed: string): number {
  return min + (djb2(seed) % 10000) / 10000 * (max - min);
}

function PcmRtos() {
  return <span>PCM<sup className="font-mono text-teal-400 text-[0.55em] tracking-wider align-super">rtos</sup></span>;
}

const fade = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };

function HeroWave() {
  const [phase, setPhase] = useState(0);
  useEffect(() => { const id = setInterval(() => setPhase(p => (p + 1.5) % 360), 30); return () => clearInterval(id); }, []);
  const W = 600, H = 120;
  const buildPath = (amp: number, freq: number, phOff: number, yBase: number) => {
    const pts: string[] = [];
    for (let x = 0; x <= W; x += 3) {
      const t = (x / W) * Math.PI * 2 * freq + (phase + phOff) * Math.PI / 180;
      const y = yBase - Math.sin(t) * amp;
      pts.push(`${x},${y}`);
    }
    return 'M' + pts.join(' L') + ` L${W},${H} L0,${H} Z`;
  };
  return (
    <>
      <div className="absolute inset-0 pointer-events-none opacity-15 overflow-hidden flex items-end justify-center">
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          <path d={buildPath(18, 2.5, 0, 70)} fill="rgba(20,184,166,0.4)"/>
          <path d={buildPath(12, 3.5, 90, 80)} fill="rgba(6,182,212,0.3)"/>
          <path d={buildPath(8, 5, 180, 90)} fill="rgba(14,116,144,0.3)"/>
        </svg>
      </div>
      <div className="absolute inset-0 pointer-events-none">
        {[0,1,2,3].map(n => (
          <motion.div key={n} className="absolute rounded-full border border-teal-500/12"
            style={{ top:'50%', left:'50%', transform:'translate(-50%,-50%)' }}
            animate={{ width:['30px','800px'], height:['30px','800px'], opacity:[0.4,0] }}
            transition={{ duration:5.5, repeat:Infinity, delay:n*1.35, ease:'linear' }}/>
        ))}
      </div>
    </>
  );
}

const MT_INNOVATIONS = [
  {
    id:'GP-#198', code:'ORB-CR', family:'FAM-MT',
    title:'Oil Record Book CRTA Receipt',
    standard:'MARPOL Annex I Reg. 17 · USCG 33 CFR §151',
    desc:'Bilge pump activation time, oily water separator bypass valve state, and overboard discharge volume sealed per operation cycle as a wear-epoch-rooted CRTA receipt. Carnival Corporation paid $20 million and accepted five years of federal probation in 2016 for using "magic pipes" to bypass OWS and falsify oil record book entries. The ORB-CR is formed at the pump — the record is sealed before any human touches a logbook.',
    ext:'Extends rtosPCM FAM-T STC scan-cycle chain (GP-#93)',
    color:'text-teal-400', border:'border-teal-500/30', bg:'bg-teal-500/6',
    icon:<Anchor className="w-5 h-5"/>,
  },
  {
    id:'GP-#199', code:'SEP-SR', family:'FAM-MT',
    title:'Oily Water Separator Sync Receipt',
    standard:'MARPOL Annex I Reg. 14 · IMO Resolution MEPC.107(49)',
    desc:'Separator inlet and outlet oil content (ppm), treatment flow rate, and 15 ppm alarm status co-bound in a sync receipt per discharge cycle. MARPOL requires overboard discharge at ≤15 ppm oil content. The SEP-SR co-binds the ppm reading, the flow rate, and the discharge valve state — a bypass that routes around the separator changes the receipt at the exact cycle, not in the record book hours later.',
    ext:'Extends FAM-WT FLW-CR flow sync pattern (GP-#176)',
    color:'text-cyan-400', border:'border-cyan-500/30', bg:'bg-cyan-500/6',
    icon:<Droplets className="w-5 h-5"/>,
  },
  {
    id:'GP-#200', code:'BWM-CR', family:'FAM-MT',
    title:'Ballast Water Treatment CRTA Receipt',
    standard:'IMO BWM Convention D-2 · USCG 33 CFR §151.2035',
    desc:'Ballast water treatment system flow rate, UV dose (mJ/cm²) or chemical injection concentration, and discharge port valve state sealed per ballast exchange cycle. The IMO BWM Convention D-2 standard requires ≤10 viable organisms per m³. Port state control inspectors cannot verify treatment log authenticity — they can only check paper. The BWM-CR is the treatment record sealed at the sensor bus, not in the treatment system\'s proprietary log.',
    ext:'Extends FAM-WT DOS-CR dosing integrity (GP-#177)',
    color:'text-sky-400', border:'border-sky-500/30', bg:'bg-sky-500/6',
    icon:<Waves className="w-5 h-5"/>,
  },
  {
    id:'GP-#201', code:'FUE-AR', family:'FAM-MT',
    title:'Fuel Oil Sulfur Attestation Receipt',
    standard:'MARPOL Annex VI Reg. 14 · IMO 2020 0.5% Global Cap',
    desc:'Bunker delivery note sulfur content, fuel oil consumption rate, and fuel switchover completion time sealed per bunkering event as a wear-epoch-rooted attestation receipt. IMO 2020 requires ≤0.5% sulfur globally, ≤0.1% in ECAs. Fuel oil record book fraud is a documented pattern — ships carrying compliant fuel for inspections and burning non-compliant HFO at sea. The FUE-AR seals the fuel switchover event at the sensor level before any record book entry.',
    ext:'Extends ZeroClaw TIA-CR attestation chain (GP-#140)',
    color:'text-amber-400', border:'border-amber-500/30', bg:'bg-amber-500/6',
    icon:<BarChart2 className="w-5 h-5"/>,
  },
  {
    id:'GP-#202', code:'PSC-BR', family:'FAM-MT',
    title:'Port State Control Bridge Receipt',
    standard:'IMO Port State Control · Paris MOU · Tokyo MOU',
    desc:'Bridges ORB + SEP + BWM receipts into a unified port state control evidence package per voyage. bridgeHash = sha256(orbRoot ∥ sepRoot ∥ bwmRoot ∥ wearEpoch). The USCG or port state control inspector boards the vessel and requests the PSC-BR. One receipt — complete environmental compliance posture for the voyage. Instead of comparing log entries to sensor data, the inspector verifies one chain receipt against one hash.',
    ext:'Bridges FAM-MT ORB + SEP + BWM into unified voyage root',
    color:'text-indigo-400', border:'border-indigo-500/30', bg:'bg-indigo-500/6',
    icon:<GitMerge className="w-5 h-5"/>,
  },
  {
    id:'GP-#203', code:'MAR-PR', family:'FAM-MT',
    title:'MARPOL Compliance CRTA Receipt',
    standard:'MARPOL Annex I + VI · IMO BWM Convention · Clean Water Act',
    desc:'Cross-maps maritime chain receipts to MARPOL Annex I (oil), Annex VI (air emissions), IMO BWM Convention (ballast water), and US Clean Water Act §312. The inspector\'s evidence package is hardware-rooted, wear-epoch-sequenced, and verifiable without trusting the ship\'s own record-keeping systems. Bridges FAM-MT into the GPC-CR cross-domain root.',
    ext:'Bridges FAM-MT into GPC-CR cross-domain root (GP-#143)',
    color:'text-violet-400', border:'border-violet-500/30', bg:'bg-violet-500/6',
    icon:<ShieldCheck className="w-5 h-5"/>,
  },
];

type SepState = 'TREATING' | 'BYPASS' | 'STANDBY' | 'FAULT';
type BwmState = 'TREATING' | 'FLOW-STOP' | 'DOSE-LOW' | 'COMPLIANT';
const SEP_CLS: Record<SepState,string> = { TREATING:'text-emerald-400', BYPASS:'text-red-400', STANDBY:'text-muted-foreground', FAULT:'text-red-400' };
const BWM_CLS: Record<BwmState,string> = { TREATING:'text-emerald-400', 'FLOW-STOP':'text-amber-400', 'DOSE-LOW':'text-red-400', COMPLIANT:'text-teal-400' };

interface VoyageTick {
  tick: number;
  bilgePumpActive: boolean;
  bypassed: boolean;
  sepState: SepState;
  oilPpm: number;
  bwState: BwmState;
  bwFlowM3h: number;
  uvDose: number;
  fuelSulfurPct: number;
  inEca: boolean;
  orbTag: string;
  pscTag: string;
  verdict: 'VERIFIED' | 'REJECTED';
}

function buildVoyageTick(tick: number): VoyageTick {
  const SEP_STATES: SepState[] = ['TREATING','TREATING','TREATING','BYPASS','STANDBY','FAULT'];
  const BWM_STATES: BwmState[] = ['TREATING','COMPLIANT','COMPLIANT','FLOW-STOP','DOSE-LOW'];
  const bilgePumpActive = djb2(`bp-${tick}`) % 3 !== 0;
  const bypassed = djb2(`by-${tick}`) % 7 === 0;
  const sepState: SepState = bypassed ? 'BYPASS' : SEP_STATES[djb2(`ss-${tick}`) % 6];
  const oilPpm = sepState === 'BYPASS' ? Math.round(sf(80, 400, `op-${tick}`)) : Math.round(sf(3, 18, `op-${tick}`));
  const bwState: BwmState = BWM_STATES[djb2(`bw-${tick}`) % 5];
  const bwFlowM3h = bwState === 'FLOW-STOP' ? 0 : Math.round(sf(200, 800, `bf-${tick}`));
  const uvDose = bwState === 'DOSE-LOW' ? sf(5, 30, `uv-${tick}`) : sf(45, 120, `uv-${tick}`);
  const inEca = djb2(`ec-${tick}`) % 2 === 0;
  const fuelSulfurPct = inEca ? sf(0.05, 0.14, `fs-${tick}`) : sf(0.2, 0.6, `fs-${tick}`);
  const alarm = bypassed || oilPpm > 15 || bwState === 'DOSE-LOW' || (inEca && fuelSulfurPct > 0.1);
  const orbTag = mockTag(`ORB-${tick}-${sepState}-${oilPpm}`);
  const pscTag = mockTag(`PSC-${tick}-${orbTag}-${bwFlowM3h}`);
  const verdict: VoyageTick['verdict'] = alarm && djb2(`vt-${tick}`) % 3 === 0 ? 'REJECTED' : 'VERIFIED';
  return { tick, bilgePumpActive, bypassed, sepState, oilPpm, bwState, bwFlowM3h, uvDose, fuelSulfurPct, inEca, orbTag, pscTag, verdict };
}

function MaritimeDemo() {
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  const [history, setHistory] = useState<VoyageTick[]>([]);
  const tickRef = useRef(0);
  const runTick = useCallback(() => { const t = ++tickRef.current; setTick(t); setHistory(prev => [buildVoyageTick(t), ...prev].slice(0, 16)); }, []);
  useEffect(() => { runTick(); if (!running) return; const id = setInterval(runTick, 1400); return () => clearInterval(id); }, [running, runTick]);
  const latest = history[0];

  return (
    <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-teal-500/30 bg-teal-500/8 px-3 py-1 text-xs font-mono text-teal-400 mb-2">
            <Activity className="w-3 h-3 animate-pulse"/>ORB-CR · SEP-SR · BWM-CR · FUE-AR · browser-simulated
          </div>
          <h2 className="text-xl font-bold">Engine Room Gate — MARPOL Compliance Demo</h2>
          <p className="text-xs text-muted-foreground mt-1">Oily water separator · ballast treatment · fuel sulfur · PSC-BR receipt per cycle</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground/50">tick #{tick}</span>
          <button onClick={() => setRunning(v => !v)} className={`text-xs font-mono border rounded px-3 py-1.5 transition-colors ${running ? 'border-teal-500/40 text-teal-400 hover:bg-teal-500/10' : 'border-border text-muted-foreground'}`}>
            {running ? '⏸ PAUSE' : '▶ RUN'}
          </button>
        </div>
      </div>

      {latest && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
          {[
            { label:'OWS State', value:latest.sepState, cls:SEP_CLS[latest.sepState], sub:`${latest.oilPpm} ppm oil`, alarm:latest.oilPpm > 15 },
            { label:'BWM State', value:latest.bwState, cls:BWM_CLS[latest.bwState], sub:`UV ${latest.uvDose.toFixed(0)} mJ/cm²`, alarm:latest.bwState === 'DOSE-LOW' },
            { label:'Fuel Sulfur', value:`${(latest.fuelSulfurPct*100).toFixed(2)}%`, cls:latest.inEca && latest.fuelSulfurPct > 0.1 ? 'text-red-400' : 'text-emerald-400', sub:latest.inEca ? 'In ECA (limit 0.1%)' : 'Open sea (limit 0.5%)', alarm:latest.inEca && latest.fuelSulfurPct > 0.1 },
            { label:'Bypass', value:latest.bypassed ? 'DETECTED' : 'NONE', cls:latest.bypassed ? 'text-red-400 font-bold' : 'text-emerald-400', sub:'OWS bypass valve', alarm:latest.bypassed },
          ].map(({ label, value, cls, sub, alarm }) => (
            <div key={label} className={`rounded-xl border p-4 ${alarm ? 'border-red-500/40 bg-red-500/5' : 'border-border/40 bg-muted/5'}`}>
              <p className="text-[10px] font-mono text-muted-foreground/50 uppercase tracking-wider mb-1">{label}</p>
              <p className={`font-mono text-base font-bold ${cls}`}>{value}</p>
              <p className="text-[10px] text-muted-foreground/60 mt-1">{sub}</p>
            </div>
          ))}
        </div>
      )}

      {latest && (
        <div className="rounded-xl border border-teal-500/20 bg-teal-500/4 p-5 mb-5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest">PSC-BR Receipt — Inspector View</p>
            <span className={`text-[10px] font-mono border rounded px-2 py-0.5 ${latest.verdict === 'VERIFIED' ? 'text-emerald-400 border-emerald-500/30' : 'text-red-400 border-red-500/30'}`}>{latest.verdict}</span>
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[11px] font-mono">
            {[
              { k:'orbTag', v:latest.orbTag, cls:'text-teal-400' },
              { k:'pscTag', v:latest.pscTag, cls:'text-indigo-400' },
              { k:'receipt', v:'PSC-BR · FAM-MT · GP-#202', cls:'text-violet-400' },
              { k:'standard', v:'MARPOL Annex I + VI · BWM Convention', cls:'' },
              { k:'oilPpm', v:`${latest.oilPpm} ppm (limit 15)`, cls:latest.oilPpm > 15 ? 'text-red-400' : 'text-emerald-400' },
              { k:'bypassEvent', v:latest.bypassed ? 'YES — CHAIN DIVERGENCE' : 'none', cls:latest.bypassed ? 'text-red-400 font-bold' : '' },
            ].map(({ k, v, cls }) => (
              <div key={k} className="flex justify-between gap-2"><span className="opacity-50 shrink-0">{k}</span><span className={`truncate ${cls}`}>{v}</span></div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border/40 bg-background/50 overflow-hidden">
        <div className="px-4 py-2 border-b border-border/40 flex items-center justify-between">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/60">PSC-BR chain log — voyage posture per cycle</span>
          <span className="text-[10px] font-mono text-muted-foreground/40">ORB+SEP+BWM+FUE · CRTA per cycle</span>
        </div>
        <div className="max-h-48 overflow-y-auto">
          <AnimatePresence initial={false}>
            {history.map((m, i) => (
              <motion.div key={m.tick} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25 }}
                className={`flex items-center gap-3 px-4 py-2 text-[11px] font-mono border-b border-border/20 last:border-0 ${i === 0 ? 'bg-teal-500/4' : ''}`}>
                <span className="text-muted-foreground/40 shrink-0">#{m.tick.toString().padStart(4, '0')}</span>
                <span className={`shrink-0 px-1.5 py-px rounded border text-[10px] ${m.verdict === 'VERIFIED' ? 'text-emerald-400 border-emerald-500/30' : 'text-red-400 border-red-500/30'}`}>{m.verdict}</span>
                <span className={`shrink-0 ${SEP_CLS[m.sepState]}`}>{m.sepState}</span>
                <span className={`shrink-0 ${m.oilPpm > 15 ? 'text-red-400 font-bold' : 'text-teal-400'}`}>{m.oilPpm}ppm</span>
                {m.bypassed && <span className="shrink-0 text-red-400 font-bold text-[10px]">BYPASS!</span>}
                <span className="text-teal-400/70 truncate">{m.pscTag}</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

const COMPLIANCE_ROWS = [
  { std:'MARPOL Annex I Reg. 17', clause:'Oil record book requirements', pcm:'ORB-CR', id:'GP-#198', color:'text-teal-400' },
  { std:'USCG 33 CFR §151', clause:'Discharge of oil regulations', pcm:'ORB-CR', id:'GP-#198', color:'text-teal-400' },
  { std:'MARPOL Annex I Reg. 14', clause:'15 ppm OWS discharge limit', pcm:'SEP-SR', id:'GP-#199', color:'text-cyan-400' },
  { std:'IMO MEPC.107(49)', clause:'OWS performance standard', pcm:'SEP-SR', id:'GP-#199', color:'text-cyan-400' },
  { std:'IMO BWM Convention D-2', clause:'Ballast water treatment standard', pcm:'BWM-CR', id:'GP-#200', color:'text-sky-400' },
  { std:'USCG 33 CFR §151.2035', clause:'Ballast water discharge record', pcm:'BWM-CR', id:'GP-#200', color:'text-sky-400' },
  { std:'MARPOL Annex VI Reg. 14', clause:'Sulfur content fuel oil', pcm:'FUE-AR', id:'GP-#201', color:'text-amber-400' },
  { std:'Paris MOU / Tokyo MOU', clause:'Port state control inspection', pcm:'PSC-BR', id:'GP-#202', color:'text-indigo-400' },
  { std:'Clean Water Act §312', clause:'Marine sanitation/discharge', pcm:'MAR-PR', id:'GP-#203', color:'text-violet-400' },
];

const CHAIN_BRIDGES = [
  { from:'FAM-MT ORB + SEP + BWM', to:'PSC-BR · GP-#202', desc:'Three engine room receipt families fused into a unified Port State Control Bridge Receipt per voyage. The USCG inspector boards and gets one receipt — hardware-rooted, wear-epoch-sequenced, covering OWS operation, separator ppm, and ballast water treatment from departure port to arrival. No logbook comparison. One chain verification.', color:'border-indigo-500/30 text-indigo-400' },
  { from:'FAM-MT ORB-CR + ZeroClaw GPC-CR', to:'Cross-Domain Environmental Root', desc:'The Oil Record Book receipt and the Guardian Posse Cross-Domain root create a unified maritime environmental compliance posture. A vessel operating in port state control regimes across Paris MOU, Tokyo MOU, and USCG jurisdictions carries one GPC receipt per voyage — verifiable by any signatory port without proprietary system access.', color:'border-teal-500/30 text-teal-400' },
  { from:'FAM-MT MAR-PR #203 + FAM-CRW + FAM-WT', to:'GPC-CR Cross-Domain Water Root', desc:'Maritime environmental compliance, Colorado River diversion accounting, and water treatment chain all bridge into the GPC-CR. Water integrity across marine discharge, inland river management, and municipal treatment — one Guardian Posse cross-domain root per wear epoch.', color:'border-cyan-500/30 text-cyan-400' },
];

function ComplianceTicker() {
  const items = [
    { std: 'MARPOL Annex I Reg. 17 Oil Record', receipt: 'ORB-CR', color: 'text-teal-400' },
    { std: 'IMO BWM Convention D-2', receipt: 'BWM-CR', color: 'text-sky-400' },
    { std: 'MARPOL Annex VI 0.5% Sulfur Cap', receipt: 'FUE-AR', color: 'text-amber-400' },
    { std: 'USCG 33 CFR §151 Discharge', receipt: 'ORB-CR', color: 'text-teal-400' },
    { std: 'IMO MEPC.107(49) OWS 15ppm', receipt: 'SEP-SR', color: 'text-cyan-400' },
    { std: 'Paris MOU Port State Control', receipt: 'PSC-BR', color: 'text-indigo-400' },
    { std: 'Tokyo MOU Port State Control', receipt: 'PSC-BR', color: 'text-indigo-400' },
    { std: 'Clean Water Act §312 Marine', receipt: 'MAR-PR', color: 'text-violet-400' },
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

export default function MaritimeChain() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <section className="relative pt-32 pb-20 overflow-hidden">
        <HeroWave />
        <div className="relative z-10 text-center max-w-4xl mx-auto px-6">
          <motion.div variants={fade} initial="hidden" animate="show"
            className="inline-flex items-center gap-2 rounded-full border border-teal-500/30 bg-teal-500/8 px-4 py-1.5 text-xs font-mono text-teal-400 mb-6">
            <Anchor className="w-3.5 h-3.5 animate-pulse"/>FAM-MT · GP-#198–#203 · preparing
          </motion.div>
          <motion.h1 variants={fade} initial="hidden" animate="show" transition={{ delay: 0.08 }}
            className="text-4xl sm:text-6xl font-bold tracking-tight mb-4">
            Maritime <span className="text-teal-400">MARPOL</span> Integrity Chain
          </motion.h1>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{ delay: 0.14 }}
            className="text-base sm:text-lg font-semibold text-foreground/70 tracking-wide mb-2">
            <PcmRtos />-Sealed Oil Records · Ballast Water Treatment · Port State Control Receipts
          </motion.p>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{ delay: 0.22 }}
            className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed">
            An inspector boards a vessel and reviews the Oil Record Book. The entries look right.
            They always do — until they don't. Carnival paid $20 million because the records
            could be written after the fact. The chain is sealed at the pump.
            The inspector verifies one receipt, not one hundred log entries.
          </motion.p>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ delay: 0.28 }}
            className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {['6 FAM-MT Inventions', 'MARPOL Annex I + VI', 'IMO BWM Convention', 'USCG 33 CFR §151', 'Paris/Tokyo MOU'].map(label => (
              <span key={label} className="inline-flex items-center gap-1.5 border border-teal-500/40 rounded-full px-3 py-1 text-xs font-mono text-teal-400 bg-teal-500/6">
                <ShieldCheck className="w-3 h-3"/>{label}
              </span>
            ))}
          </motion.div>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ delay: 0.34 }}
            className="mt-8 max-w-2xl mx-auto rounded-xl border border-red-500/25 bg-red-500/5 p-5 text-left">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5"/>
              <div>
                <p className="text-sm font-semibold text-red-400 mb-1">Carnival Corporation — $20M, "magic pipe," 2016 federal plea</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Ships used bypass pipes to discharge untreated bilge directly overboard, then logged compliant OWS
                  operations that never happened. Port state control inspectors could see the records were clean.
                  They couldn't prove they were false — because the records were written after the discharge.
                  The FAM-MT ORB-CR is sealed at the bilge pump activation, not at the logbook entry.
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <ComplianceTicker />
      <MaritimeDemo />

      <section className="max-w-5xl mx-auto px-6 py-12 border-t border-border/30">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-teal-500/30 bg-teal-500/8 px-4 py-1.5 text-xs font-mono text-teal-400 mb-4">
            <Zap className="w-3.5 h-3.5"/>FAM-MT — 6 maritime MARPOL integrity innovations
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold"><PcmRtos /> Maritime Innovations</h2>
        </div>
        <motion.div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
          variants={{ show: { transition: { staggerChildren: 0.07 } } }} initial="hidden" whileInView="show" viewport={{ once: true, margin: '-60px' }}>
          {MT_INNOVATIONS.map(inv => (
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
            Demo is browser-simulated — no live vessel sensor data, USCG connection, or real OWS telemetry.
            FAM-MT inventions GP-#198–#203 are in <span className="font-mono text-teal-400">preparing</span> stage.
            The Carnival Corporation incident is documented federal court record (Case No. 16-60357, S.D. Fla.).
            Production deployment requires server-side rtosPCM integration with the vessel's engine room automation
            system (EAS) data bus, at or before the oil record book entry generation stage.
          </p>
        </div>
      </section>

      <footer className="border-t border-border/30 mt-8 py-8 text-center text-xs text-muted-foreground/40 font-mono">
        Guardian Posse™ Maritime Chain · FAM-MT · GP-#198–#203 · MARPOL Annex I + VI · IMO BWM Convention · USCG 33 CFR §151
      </footer>
    </div>
  );
}
