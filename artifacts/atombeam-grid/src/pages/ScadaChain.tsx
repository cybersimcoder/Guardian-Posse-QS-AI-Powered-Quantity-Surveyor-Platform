// ScadaChain.tsx
// PCM^rtos × Nuclear Plant SCADA Sensor Chain
// FAM-SC inventions GP-#144–#149 (preparing)

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Header } from '@/components/Header';
import {
  Activity, GitMerge, ShieldCheck, Zap, Eye,
  Thermometer, Gauge, Cpu, AlertTriangle, ArrowRight, Radio,
} from 'lucide-react';

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function mockTag(d: string): string {
  const h = djb2(d), h2 = djb2(d + '|sc');
  return h.toString(16).padStart(8,'0') + djb2(d+'ch').toString(16).padStart(4,'0') + '…' + h2.toString(16).slice(-4);
}
function sf(min: number, max: number, seed: string): number {
  return min + (djb2(seed) % 10000) / 10000 * (max - min);
}

function PcmRtos() {
  return <span>PCM<sup className="font-mono text-rose-400 text-[0.55em] tracking-wider align-super">rtos</sup></span>;
}

const fade = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };

// ── Hero — SCADA HMI grid ────────────────────────────────────────────────────

function HeroScadaGrid() {
  const [cells, setCells] = useState<number[]>(() => Array.from({ length: 48 }, (_, i) => i % 4));
  useEffect(() => {
    const id = setInterval(() => {
      setCells(p => p.map((c, i) => Math.random() < 0.05 + (i % 6) * 0.008 ? (c + 1) % 4 : c));
    }, 600);
    return () => clearInterval(id);
  }, []);
  const SHADES = ['bg-slate-900/25', 'bg-orange-900/20', 'bg-amber-800/20', 'bg-red-900/15'];
  return (
    <>
      <div className="absolute inset-0 grid grid-cols-8 grid-rows-6 opacity-30 pointer-events-none">
        {cells.map((c, i) => (
          <motion.div key={i} className={`${SHADES[c]} transition-colors duration-700 rounded-sm m-0.5`}
            animate={{ opacity: [0.3, 0.7, 0.35] }}
            transition={{ duration: 4 + (i%5)*0.4, repeat: Infinity, delay: i*0.02, ease:'easeInOut' }} />
        ))}
      </div>
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden">
        {[0,1,2,3].map(n => (
          <motion.div key={n} className="absolute rounded-full border border-orange-500/15"
            animate={{ width:['30px','700px'], height:['30px','700px'], opacity:[0.5,0] }}
            transition={{ duration:5, repeat:Infinity, delay:n*1.25, ease:'linear' }} />
        ))}
      </div>
    </>
  );
}

// ── FAM-SC innovations ───────────────────────────────────────────────────────

const SC_INNOVATIONS = [
  {
    id:'GP-#144', code:'SSR-CR', family:'FAM-SC',
    title:'SCADA Sensor Scan CRTA Receipt',
    standard:'NERC CIP-007 R1 · IEC 62443 §3.3.4',
    desc:'Per-scan-cycle sensor reading (coolant temp, pressure, neutron flux, rod position) sealed as a wear-epoch-rooted CRTA receipt. Tampered or backdated readings diverge the chain at the next historian sync — detected before the next NRC inspection.',
    ext:'Extends rtosPCM FAM-T STC chain (GP-#93)',
    color:'text-orange-400', border:'border-orange-500/30', bg:'bg-orange-500/6',
    icon:<Thermometer className="w-5 h-5" />,
  },
  {
    id:'GP-#145', code:'NFC-SR', family:'FAM-SC',
    title:'Neutron Flux Channel Sync Receipt',
    standard:'10 CFR 50.55a · IEEE Std 603',
    desc:'Full reactor neutron flux array co-bound in a single sync receipt per cycle. No channel can silently report below trip threshold while a neighbor is elevated — the NFC root covers the full instrumentation array per evaluation period.',
    ext:'Extends FAM-NW WQA-SR sync pattern (GP-#133)',
    color:'text-amber-400', border:'border-amber-500/30', bg:'bg-amber-500/6',
    icon:<Activity className="w-5 h-5" />,
  },
  {
    id:'GP-#146', code:'SIS-CR', family:'FAM-SC',
    title:'Safety Instrumented System CRTA Receipt',
    standard:'IEC 61511 SIL-2 · 10 CFR 50 App. A GDC-20',
    desc:'SIS trip logic state (demand/no-demand/bypass/trip) sealed per evaluation cycle. IEC 61511 SIL-2 safety function integrity — a tampered bypass state changes the SIS-CR tag, making unauthorized bypass detectable before the next proof test.',
    ext:'Extends rtosPCM FAM-U RIS integrity seal (GP-#99)',
    color:'text-red-400', border:'border-red-500/30', bg:'bg-red-500/6',
    icon:<AlertTriangle className="w-5 h-5" />,
  },
  {
    id:'GP-#147', code:'PLC-AR', family:'FAM-SC',
    title:'PLC Program Attestation Receipt',
    standard:'IEC 62443 §3.3.4 · NERC CIP-007 R6',
    desc:'PLC ladder logic checksum bound into the SCADA chain at each scan cycle. Logic integrity is continuously receipted — firmware or logic change detection happens at the next chain verification, not the next scheduled audit or change management review.',
    ext:'Extends rtosPCM FAM-V HAR firmware attestation (GP-#101)',
    color:'text-violet-400', border:'border-violet-500/30', bg:'bg-violet-500/6',
    icon:<Cpu className="w-5 h-5" />,
  },
  {
    id:'GP-#148', code:'HSB-BR', family:'FAM-SC',
    title:'Historian Sync Bridge Receipt',
    standard:'NRC RG 5.71 · 10 CFR 73.54',
    desc:'Bridges SSR + NFC + SIS receipts into a unified historian sync receipt. bridgeHash = sha256(ssrRoot ∥ nfcRoot ∥ sisRoot ∥ wearEpoch). One receipt — the complete SCADA posture for any NRC inspection or NERC CIP audit.',
    ext:'Bridges FAM-SC SSR + NFC + SIS',
    color:'text-teal-400', border:'border-teal-500/30', bg:'bg-teal-500/6',
    icon:<GitMerge className="w-5 h-5" />,
  },
  {
    id:'GP-#149', code:'CIP-CR', family:'FAM-SC',
    title:'NERC CIP-007 Compliance CRTA Receipt',
    standard:'NERC CIP-007 R1/R5/R6 · 10 CFR 73.54',
    desc:'Cross-maps SCADA chain receipts to NERC CIP-007 R1 (ports/services), R5 (accounts), and R6 (security patches) controls. Recurring compliance filing becomes a hardware-rooted receipt chain — not a spreadsheet submitted quarterly.',
    ext:'Bridges FAM-SC into GPC-CR cross-domain root (GP-#143)',
    color:'text-sky-400', border:'border-sky-500/30', bg:'bg-sky-500/6',
    icon:<ShieldCheck className="w-5 h-5" />,
  },
];

// ── SCADA sensor demo ────────────────────────────────────────────────────────

const SENSORS = [
  { id:'TI-101', name:'Coolant Temp',   unit:'°F', lo:540, hi:620, trip:612, nominal:558, tripLabel:'High-High' },
  { id:'PI-201', name:'RCS Pressure',   unit:'psia', lo:2190, hi:2310, trip:2305, nominal:2235, tripLabel:'High' },
  { id:'NI-301', name:'Neutron Flux %', unit:'%FP', lo:0, hi:110, trip:107, nominal:78, tripLabel:'High-High' },
  { id:'FI-401', name:'Coolant Flow',   unit:'gpm', lo:82000, hi:96000, trip:83000, nominal:91000, tripLabel:'Low' },
  { id:'LI-501', name:'Pressurizer Lvl',unit:'%', lo:20, hi:80, trip:75, nominal:48, tripLabel:'High' },
  { id:'TI-601', name:'Reactor Vessel', unit:'°F', lo:535, hi:615, trip:610, nominal:552, tripLabel:'High-High' },
];

type SisState = 'NO-DEMAND' | 'DEMAND' | 'BYPASS' | 'TRIP';

interface ScanResult {
  tick: number;
  readings: { id: string; val: number; pct: number; tripped: boolean }[];
  sisState: SisState;
  ssrTag: string;
  chainTag: string;
  verdict: 'VERIFIED' | 'REJECTED';
}

function buildScan(tick: number): ScanResult {
  const readings = SENSORS.map(s => {
    const val = Math.round(sf(s.lo, s.hi, `${s.id}-${tick}`) * 10) / 10;
    const range = s.hi - s.lo;
    const pct = Math.round((val - s.lo) / range * 100);
    const tripped = s.tripLabel.includes('High') ? val >= s.trip : val <= s.trip;
    return { id: s.id, val, pct, tripped };
  });
  const trippedCount = readings.filter(r => r.tripped).length;
  const sisState: SisState =
    trippedCount >= 2 ? 'TRIP' :
    trippedCount === 1 ? 'DEMAND' :
    djb2(`byp-${tick}`) % 20 === 0 ? 'BYPASS' : 'NO-DEMAND';
  const sig = readings.map(r => `${r.id}:${r.val}`).join('|');
  const ssrTag = mockTag(`SSR-${tick}-${sig}`);
  const chainTag = mockTag(`CHAIN-${tick}-${ssrTag}`);
  const verdict: ScanResult['verdict'] =
    sisState === 'BYPASS' && djb2(`vt-${tick}`) % 4 === 0 ? 'REJECTED' : 'VERIFIED';
  return { tick, readings, sisState, ssrTag, chainTag, verdict };
}

const SIS_CLS: Record<SisState, string> = {
  'NO-DEMAND': 'text-emerald-400 border-emerald-500/40',
  'DEMAND':    'text-amber-400 border-amber-500/40',
  'BYPASS':    'text-orange-400 border-orange-500/40',
  'TRIP':      'text-red-400 border-red-500/40',
};

function ScadaDemo() {
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  const [scans, setScans] = useState<ScanResult[]>([]);
  const tickRef = useRef(0);

  const runTick = useCallback(() => {
    const t = ++tickRef.current;
    const scan = buildScan(t);
    setTick(t);
    setScans(prev => [scan, ...prev].slice(0, 16));
  }, []);

  useEffect(() => {
    runTick();
    if (!running) return;
    const id = setInterval(runTick, 1600);
    return () => clearInterval(id);
  }, [running, runTick]);

  const latest = scans[0];

  return (
    <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/8 px-3 py-1 text-xs font-mono text-orange-400 mb-2">
            <Activity className="w-3 h-3 animate-pulse" />
            SSR-CR · NFC-SR · SIS-CR chain · browser-simulated
          </div>
          <h2 className="text-xl font-bold">SCADA Sensor Gate — RTOS Scan Demo</h2>
          <p className="text-xs text-muted-foreground mt-1">6-channel sensor array · neutron flux · SIS trip logic · SSR-CR receipt per cycle</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground/50">tick #{tick}</span>
          <button onClick={() => setRunning(v => !v)}
            className={`text-xs font-mono border rounded px-3 py-1.5 transition-colors ${running ? 'border-orange-500/40 text-orange-400 hover:bg-orange-500/10' : 'border-border text-muted-foreground hover:text-foreground'}`}>
            {running ? '⏸ PAUSE' : '▶ RUN'}
          </button>
        </div>
      </div>

      {/* Sensor grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-5">
        {(latest?.readings ?? []).map((r, i) => {
          const s = SENSORS[i];
          const tripped = r.tripped;
          const cls = tripped ? 'text-red-400 border-red-500/40 bg-red-500/6' : 'text-emerald-400 border-emerald-500/40 bg-emerald-500/6';
          const barPct = Math.min(100, Math.max(0, r.pct));
          const barCls = tripped ? 'bg-red-500' : r.pct > 80 ? 'bg-amber-500' : 'bg-emerald-500';
          return (
            <div key={r.id} className={`rounded-xl border p-3 space-y-2 ${cls}`}>
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold">{r.id}</span>
                {tripped && <AlertTriangle className="w-3 h-3 text-red-400" />}
              </div>
              <p className="text-[9px] text-muted-foreground/60 leading-tight">{s.name}</p>
              <p className="font-mono text-sm font-bold">{r.val}<span className="text-[9px] opacity-60 ml-0.5">{s.unit}</span></p>
              <div className="h-1.5 bg-muted/20 rounded-full overflow-hidden">
                <motion.div className={`h-full rounded-full ${barCls}`} animate={{ width:`${barPct}%` }} transition={{ duration:0.5 }} />
              </div>
              <div className={`text-center text-[9px] font-mono border rounded px-1 py-px ${cls}`}>
                {tripped ? `⚠ ${s.tripLabel}` : 'NORMAL'}
              </div>
            </div>
          );
        })}
      </div>

      {latest && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
          <div className="rounded-xl border border-border/40 bg-muted/5 p-5">
            <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest mb-3">SIS Posture</p>
            <div className={`text-2xl font-bold font-mono mb-3 ${SIS_CLS[latest.sisState].split(' ')[0]}`}>
              {latest.sisState}
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono">
              <div className="flex justify-between"><span className="opacity-50">Channels</span><span>6 active</span></div>
              <div className="flex justify-between"><span className="opacity-50">Tripped</span><span className={latest.readings.filter(r=>r.tripped).length > 0 ? 'text-red-400' : ''}>{latest.readings.filter(r=>r.tripped).length}</span></div>
            </div>
          </div>
          <div className="rounded-xl border border-orange-500/20 bg-orange-500/4 p-5">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest">SSR-CR Receipt</p>
              <span className={`text-[10px] font-mono border rounded px-2 py-0.5 ${latest.verdict === 'VERIFIED' ? 'text-emerald-400 border-emerald-500/30' : 'text-red-400 border-red-500/30'}`}>{latest.verdict}</span>
            </div>
            <div className="space-y-1.5 text-[11px] font-mono">
              {[
                { k:'ssrTag',   v:latest.ssrTag,   cls:'text-orange-400' },
                { k:'chainTag', v:latest.chainTag, cls:'text-teal-400' },
                { k:'receipt',  v:'SSR-CR · FAM-SC · GP-#144', cls:'text-sky-400' },
                { k:'standard', v:'NERC CIP-007 R1 · IEC 62443', cls:'' },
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
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/60">SSR-CR chain log</span>
          <span className="text-[10px] font-mono text-muted-foreground/40">6-channel array · CRTA per scan</span>
        </div>
        <div className="max-h-48 overflow-y-auto">
          <AnimatePresence initial={false}>
            {scans.map((s, i) => (
              <motion.div key={s.tick} initial={{ opacity:0, x:-8 }} animate={{ opacity:1, x:0 }} transition={{ duration:0.25 }}
                className={`flex items-center gap-3 px-4 py-2 text-[11px] font-mono border-b border-border/20 last:border-0 ${i===0?'bg-orange-500/4':''}`}>
                <span className="text-muted-foreground/40 shrink-0">#{s.tick.toString().padStart(4,'0')}</span>
                <span className={`shrink-0 px-1.5 py-px rounded border text-[10px] ${s.verdict==='VERIFIED'?'text-emerald-400 border-emerald-500/30':'text-red-400 border-red-500/30'}`}>{s.verdict}</span>
                <span className={`shrink-0 font-mono text-[10px] ${SIS_CLS[s.sisState].split(' ')[0]}`}>{s.sisState}</span>
                <span className="text-orange-400/80 truncate">{s.chainTag}</span>
                <span className="text-muted-foreground/40 shrink-0 ml-auto">{s.readings.filter(r=>r.tripped).length}T</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

// ── Compliance rows ──────────────────────────────────────────────────────────

const COMPLIANCE_ROWS = [
  { std:'NERC CIP-007 R1',      clause:'Ports & services integrity',       pcm:'SSR-CR', id:'GP-#144', color:'text-orange-400' },
  { std:'IEC 62443 §3.3.4',     clause:'Hardware state verification',      pcm:'SSR-CR', id:'GP-#144', color:'text-orange-400' },
  { std:'10 CFR 50.55a',        clause:'Instrumentation standards',        pcm:'NFC-SR', id:'GP-#145', color:'text-amber-400' },
  { std:'IEEE Std 603',         clause:'Safety system instrumentation',    pcm:'NFC-SR', id:'GP-#145', color:'text-amber-400' },
  { std:'IEC 61511 SIL-2',      clause:'SIS functional safety',            pcm:'SIS-CR', id:'GP-#146', color:'text-red-400' },
  { std:'10 CFR 50 App. A GDC-20',clause:'Reactor protection system',     pcm:'SIS-CR', id:'GP-#146', color:'text-red-400' },
  { std:'IEC 62443 §3.3.4',     clause:'PLC program integrity',            pcm:'PLC-AR', id:'GP-#147', color:'text-violet-400' },
  { std:'NERC CIP-007 R6',      clause:'Security patch management',        pcm:'PLC-AR', id:'GP-#147', color:'text-violet-400' },
  { std:'NRC RG 5.71',          clause:'Cyber security programs',          pcm:'HSB-BR', id:'GP-#148', color:'text-teal-400' },
  { std:'NERC CIP-007 R1/R5/R6',clause:'Full CIP-007 control coverage',   pcm:'CIP-CR', id:'GP-#149', color:'text-sky-400' },
];

const CHAIN_BRIDGES = [
  { from:'FAM-SC SSR + NFC + SIS', to:'HSB-BR · GP-#148', desc:'Three SCADA receipt families fused into a unified Historian Sync Bridge Receipt. bridgeHash = sha256(ssrRoot ∥ nfcRoot ∥ sisRoot ∥ wearEpoch). One receipt — the complete SCADA posture for NRC inspection or NERC CIP audit.', color:'border-teal-500/30 text-teal-400' },
  { from:'rtosPCM FAM-T STC + FAM-V HAR + FAM-SC SSR', to:'CIP-CR · GP-#149', desc:'Hardware-rooted SCADA receipts cross-mapped to NERC CIP-007 controls. The CIP-CR bridges the rtosPCM hardware chain into the nuclear regulatory compliance posture — filing becomes a chain verification, not a manual audit.', color:'border-sky-500/30 text-sky-400' },
  { from:'FAM-SC #149 + FAM-NW #137 + FAM-ZC #143', to:'GPC-CR Cross-Domain', desc:'The Guardian Posse Cross-Domain root (GP-#143) spans all three operational domains: SCADA sensor chain + nuclear water wells chain + ZeroClaw cyber chain — one audit-ready root per epoch.', color:'border-violet-500/30 text-violet-400' },
];

function ComplianceTicker() {
  const items = [
    { std:'NERC CIP-007 R1', receipt:'SSR-CR', color:'text-orange-400' },
    { std:'IEC 61511 SIL-2', receipt:'SIS-CR', color:'text-red-400' },
    { std:'10 CFR 50.55a',   receipt:'NFC-SR', color:'text-amber-400' },
    { std:'IEC 62443 §3.3.4',receipt:'PLC-AR', color:'text-violet-400' },
    { std:'NRC RG 5.71',     receipt:'HSB-BR', color:'text-teal-400' },
    { std:'10 CFR 50 GDC-20',receipt:'SIS-CR', color:'text-red-400' },
    { std:'NERC CIP-007 R6', receipt:'CIP-CR', color:'text-sky-400' },
    { std:'IEEE Std 603',    receipt:'NFC-SR', color:'text-amber-400' },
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

export default function ScadaChain() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <section className="relative pt-32 pb-20 overflow-hidden">
        <HeroScadaGrid />
        <div className="relative z-10 text-center max-w-4xl mx-auto px-6">
          <motion.div variants={fade} initial="hidden" animate="show"
            className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/8 px-4 py-1.5 text-xs font-mono text-orange-400 mb-6">
            <Gauge className="w-3.5 h-3.5 animate-pulse" />
            FAM-SC · GP-#144–#149 · preparing
          </motion.div>
          <motion.h1 variants={fade} initial="hidden" animate="show" transition={{ delay:0.08 }}
            className="text-4xl sm:text-6xl font-bold tracking-tight mb-4">
            Nuclear <span className="text-orange-400">SCADA</span> Sensor Chain
          </motion.h1>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{ delay:0.14 }}
            className="text-base sm:text-lg font-semibold text-foreground/70 tracking-wide mb-2">
            <PcmRtos />-Sealed Scan Cycles · SIS Trip Integrity · NERC CIP-007 Receipts
          </motion.p>
          <motion.p variants={fade} initial="hidden" animate="show" transition={{ delay:0.22 }}
            className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed">
            Every SCADA sensor scan sealed as a wear-epoch-rooted CRTA receipt — the same hardware-bound
            chain running nuclear water wells compliance, now spanning the plant control domain.
            Tampered historian readings diverge the chain before the next NRC inspection.
          </motion.p>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ delay:0.28 }}
            className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {['6 FAM-SC Inventions','NERC CIP-007','IEC 61511 SIL-2','10 CFR 73.54','NW Wells Bridge'].map(label => (
              <span key={label} className="inline-flex items-center gap-1.5 border border-orange-500/40 rounded-full px-3 py-1 text-xs font-mono text-orange-400 bg-orange-500/6">
                <ShieldCheck className="w-3 h-3" />{label}
              </span>
            ))}
          </motion.div>
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ delay:0.34 }}
            className="mt-8 max-w-2xl mx-auto rounded-xl border border-teal-500/25 bg-teal-500/5 p-5 text-left">
            <div className="flex items-start gap-3">
              <GitMerge className="w-5 h-5 text-teal-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-teal-400 mb-1">Same chain — SCADA + water wells + cyber ops</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  GPC-CR (#143) fuses the SCADA sensor chain with nuclear water wells (FAM-NW) and the ZeroClaw C2 chain
                  under one Guardian Posse Cross-Domain root per wear epoch.
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <ComplianceTicker />
      <ScadaDemo />

      <section className="max-w-5xl mx-auto px-6 py-12 border-t border-border/30">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/8 px-4 py-1.5 text-xs font-mono text-orange-400 mb-4">
            <Zap className="w-3.5 h-3.5" />FAM-SC — 6 SCADA chain innovations
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold"><PcmRtos /> SCADA Innovations</h2>
        </div>
        <motion.div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
          variants={{ show:{ transition:{ staggerChildren:0.07 } } }} initial="hidden" whileInView="show" viewport={{ once:true, margin:'-60px' }}>
          {SC_INNOVATIONS.map(inv => (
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
          <Eye className="w-4 h-4 text-muted-foreground/50 shrink-0 mt-0.5" />
          <p className="text-xs text-muted-foreground leading-relaxed">
            <span className="font-semibold text-foreground/70">Honesty tier. </span>
            Demo is browser-simulated using DJB2-seeded deterministic mock — no live SCADA historian or PLC connection.
            FAM-SC inventions GP-#144–#149 are in <span className="font-mono text-orange-400">preparing</span> stage.
            CRTA math and receipt structure are real PCM constructions; production deployment requires server-side rtosPCM integration with the plant DCS/SCADA historian.
          </p>
        </div>
      </section>

      <footer className="border-t border-border/30 mt-8 py-8 text-center text-xs text-muted-foreground/40 font-mono">
        Guardian Posse™ SCADA Chain · FAM-SC · GP-#144–#149 · NERC CIP-007 · IEC 61511
      </footer>
    </div>
  );
}
