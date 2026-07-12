// NuclearWaterWells.tsx
// PCM^rtos × Nuclear Operations — Water & Wells use case page
// FAM-NW inventions GP-#132–#137 (preparing)

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Header } from '@/components/Header';
import {
  Droplets, GitMerge, CheckCircle2, Activity,
  Thermometer, Radiation, FlaskConical, MapPin,
  AlertTriangle, ShieldCheck,
} from 'lucide-react';

// ── Helpers ────────────────────────────────────────────────────────────────────

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}

function mockTag(data: string): string {
  const h = djb2(data);
  const h2 = djb2(data + '|nw');
  return h.toString(16).padStart(8, '0') + djb2(data + 'chain').toString(16).padStart(4, '0') + '…' + h2.toString(16).slice(-4);
}

function seededRng(min: number, max: number, seed: string): number {
  const h = djb2(seed);
  return min + (h % 10000) / 10000 * (max - min);
}

function PcmRtos() {
  return (
    <span>
      PCM<sup className="font-mono text-rose-400 text-[0.55em] tracking-wider align-super">rtos</sup>
    </span>
  );
}

const fade = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };

// ── Hero — sonar / well-ring grid ──────────────────────────────────────────────

function HeroWellGrid() {
  const [rings, setRings] = useState<number[]>([0, 1, 2, 3]);
  const [cells, setCells] = useState<number[]>(() =>
    Array.from({ length: 48 }, (_, i) => i % 4)
  );

  useEffect(() => {
    const id = setInterval(() => {
      setCells(prev => prev.map((c, i) => {
        const row = Math.floor(i / 8), col = i % 8;
        const dist = Math.abs(row - 2.5) + Math.abs(col - 3.5);
        return Math.random() < 0.06 + (8 - dist) * 0.015 ? (c + 1) % 4 : c;
      }));
    }, 500);
    return () => clearInterval(id);
  }, []);

  const SHADES = [
    'bg-amber-900/20', 'bg-teal-900/25', 'bg-blue-900/30', 'bg-emerald-900/20',
  ];

  return (
    <>
      {/* Cell grid */}
      <div className="absolute inset-0 grid grid-cols-8 grid-rows-6 opacity-35 pointer-events-none">
        {cells.map((c, i) => (
          <motion.div
            key={i}
            className={`${SHADES[c]} transition-colors duration-1000 rounded-sm m-0.5`}
            animate={{ opacity: [0.3, 0.7, 0.4] }}
            transition={{ duration: 4 + (i % 5) * 0.4, repeat: Infinity, delay: i * 0.02, ease: 'easeInOut' }}
          />
        ))}
      </div>
      {/* Sonar rings */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden">
        {[0, 1, 2, 3].map((n) => (
          <motion.div
            key={n}
            className="absolute rounded-full border border-teal-500/20"
            animate={{ width: ['40px', '700px'], height: ['40px', '700px'], opacity: [0.5, 0] }}
            transition={{ duration: 5, repeat: Infinity, delay: n * 1.25, ease: 'linear' }}
          />
        ))}
      </div>
    </>
  );
}

// ── FAM-NW innovations ─────────────────────────────────────────────────────────

const NW_INNOVATIONS = [
  {
    id: 'GP-#132', code: 'GWC-CR', family: 'FAM-NW',
    title: 'Groundwater Contamination CRTA Receipt',
    standard: 'NRC 10 CFR 50 App. A · EPA GDC-60',
    desc: 'Real-time groundwater monitoring readings (tritium, Sr-90, Cs-137) sealed as a PCM wear-epoch-rooted CRTA receipt per sample cycle. Tampered or backdated sample results diverge the chain — detected on the next verification, not the next NRC inspection.',
    ext: 'Extends FAM-X ECR',
    color: 'text-amber-400', border: 'border-amber-500/30', bg: 'bg-amber-500/6',
    icon: <FlaskConical className="w-5 h-5" />,
  },
  {
    id: 'GP-#133', code: 'WQA-SR', family: 'FAM-NW',
    title: 'Well Water Quality Attestation Sync Receipt',
    standard: 'NRC RG 4.15 · EPA MCL (40 CFR 141)',
    desc: 'All wells in a site monitoring array co-bound in a single sync receipt. No well can silently report clean while a neighbor is elevated — the WQA root covers the full array per cycle.',
    ext: 'Extends FAM-T STC chain',
    color: 'text-blue-400', border: 'border-blue-500/30', bg: 'bg-blue-500/6',
    icon: <MapPin className="w-5 h-5" />,
  },
  {
    id: 'GP-#134', code: 'TDR-CR', family: 'FAM-NW',
    title: 'Thermal Discharge Rate CRTA Receipt',
    standard: 'CWA §316(a) · NPDES thermal variance',
    desc: 'Cooling water thermal discharge rate (temperature + flow GPM) sealed per RTOS tick. CWA thermal variance commitments become verifiable receipts — not self-reported quarterly averages.',
    ext: 'Extends FAM-X THR',
    color: 'text-teal-400', border: 'border-teal-500/30', bg: 'bg-teal-500/6',
    icon: <Thermometer className="w-5 h-5" />,
  },
  {
    id: 'GP-#135', code: 'RTW-AR', family: 'FAM-NW',
    title: 'Radiological Trace-in-Water Attestation Receipt',
    standard: 'MARSSIM §8 · NRC RG 1.21',
    desc: 'Per-sample radiological measurement sealed with the PCM wear-epoch at the moment of reading. Sample tampering or chain-of-custody substitution diverges the RTW receipt — MARSSIM-compatible provenance at the sample level.',
    ext: 'Extends FAM-W DTA',
    color: 'text-rose-400', border: 'border-rose-500/30', bg: 'bg-rose-500/6',
    icon: <Radiation className="w-5 h-5" />,
  },
  {
    id: 'GP-#136', code: 'WMP-BR', family: 'FAM-NW',
    title: 'Water Monitoring Plan Balance Receipt',
    standard: 'NRC License §4.3 · 10 CFR 50.75',
    desc: 'Bridges GWC + WQA + TDR receipts into a single unified water monitoring plan receipt. bridgeHash = sha256(gwcRoot ∥ wqaRoot ∥ tdrRoot ∥ wearEpoch). One receipt — the full water compliance posture.',
    ext: 'Bridges FAM-NW GWC + WQA + TDR',
    color: 'text-sky-400', border: 'border-sky-500/30', bg: 'bg-sky-500/6',
    icon: <GitMerge className="w-5 h-5" />,
  },
  {
    id: 'GP-#137', code: 'DCW-SR', family: 'FAM-NW',
    title: 'Decommissioning Contamination-in-Water Survey Receipt',
    standard: 'MARSSIM Rev. 1 · DCGL_W · NRC NUREG-1575',
    desc: 'MARSSIM-grade decommissioning survey receipt for water bodies and monitoring wells. DCGL_W compliance sealed per survey unit — turns the final status survey\'s water component into a hardware-rooted receipt chain, not a paper report.',
    ext: 'Extends FAM-W CRR',
    color: 'text-emerald-400', border: 'border-emerald-500/30', bg: 'bg-emerald-500/6',
    icon: <ShieldCheck className="w-5 h-5" />,
  },
];

// ── Well monitoring demo ───────────────────────────────────────────────────────

type WellStatus = 'NORMAL' | 'ELEVATED' | 'NEAR-LIMIT' | 'ACTION';

interface WellState {
  id: string;
  tritiumPci: number;   // MCL: 20,000 pCi/L
  sr90Pci: number;      // MCL (gross beta proxy): ~8 pCi/L
  cs137Pci: number;     // indicative reference: ~3 pCi/L
  phLevel: number;
  status: WellStatus;
  mlcState: 'RESET' | 'LOW' | 'MID' | 'HIGH';
  pctMcl: number;       // % of most-limiting MCL
}

interface WellReceipt {
  tick: number;
  wellId: string;
  gwcTag: string;
  chainTag: string;
  verdict: 'VERIFIED' | 'REJECTED';
  maxPctMcl: number;
}

function buildWell(id: string, tick: number): WellState {
  const tritiumPci = Math.round(seededRng(50, 22000, `${id}-tri-${tick}`));
  const sr90Pci = Math.round(seededRng(0.1, 10, `${id}-sr90-${tick}`) * 10) / 10;
  const cs137Pci = Math.round(seededRng(0.01, 4.5, `${id}-cs-${tick}`) * 100) / 100;
  const phLevel = Math.round(seededRng(6.5, 8.5, `${id}-ph-${tick}`) * 10) / 10;

  const tritiumPct = tritiumPci / 20000;
  const sr90Pct = sr90Pci / 8;
  const pctMcl = Math.round(Math.max(tritiumPct, sr90Pct) * 100);

  let status: WellStatus =
    pctMcl >= 100 ? 'ACTION' :
    pctMcl >= 80  ? 'NEAR-LIMIT' :
    pctMcl >= 50  ? 'ELEVATED' : 'NORMAL';

  let mlcState: WellState['mlcState'] =
    pctMcl >= 100 ? 'HIGH' :
    pctMcl >= 80  ? 'MID' :
    pctMcl >= 50  ? 'LOW' : 'RESET';

  return { id, tritiumPci, sr90Pci, cs137Pci, phLevel, status, mlcState, pctMcl };
}

const STATUS_CLS: Record<WellStatus, string> = {
  NORMAL:      'text-emerald-400 border-emerald-500/40 bg-emerald-500/6',
  ELEVATED:    'text-amber-400 border-amber-500/40 bg-amber-500/6',
  'NEAR-LIMIT':'text-orange-400 border-orange-500/40 bg-orange-500/6',
  ACTION:      'text-red-400 border-red-500/40 bg-red-500/6',
};

const MLC_CLS: Record<string, string> = {
  RESET: 'bg-slate-800 text-slate-400 border-slate-600',
  LOW:   'bg-amber-900/60 text-amber-300 border-amber-700',
  MID:   'bg-orange-900/60 text-orange-300 border-orange-600',
  HIGH:  'bg-red-900/70 text-red-200 border-red-500',
};

function WellMonitorDemo() {
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  const [wells, setWells] = useState<WellState[]>([]);
  const [receipts, setReceipts] = useState<WellReceipt[]>([]);
  const prevChainRef = useRef('0000000000000000');
  const tickRef = useRef(0);

  const runTick = useCallback(() => {
    const t = ++tickRef.current;
    const newWells = ['W-1', 'W-2', 'W-3', 'W-4', 'W-5', 'W-6'].map(id => buildWell(id, t));
    setWells(newWells);

    // One GWC-CR receipt per cycle — covers entire well array
    const maxPctMcl = Math.max(...newWells.map(w => w.pctMcl));
    const arraySignature = newWells.map(w => `${w.id}:${w.tritiumPci}:${w.sr90Pci}:${w.mlcState}`).join('|');
    const gwcTag = mockTag(`GWC-${t}-${arraySignature}`);
    const chainTag = mockTag(`${prevChainRef.current}|${gwcTag}|${t}`);
    const hasAction = newWells.some(w => w.status === 'ACTION');
    const verdict: WellReceipt['verdict'] = hasAction && djb2(`nwv-${t}`) % 3 === 0 ? 'REJECTED' : 'VERIFIED';

    prevChainRef.current = chainTag;
    setTick(t);
    setReceipts(prev =>
      [{ tick: t, wellId: 'ARRAY', gwcTag, chainTag, verdict, maxPctMcl }, ...prev].slice(0, 14)
    );
  }, []);

  useEffect(() => {
    runTick();
    if (!running) return;
    const id = setInterval(runTick, 1800);
    return () => clearInterval(id);
  }, [running, runTick]);

  const latest = receipts[0];
  const avgPct = receipts.length > 0
    ? Math.round(receipts.reduce((s, r) => s + r.maxPctMcl, 0) / receipts.length)
    : 0;

  const pctColor = (p: number) =>
    p >= 100 ? 'text-red-400' : p >= 80 ? 'text-orange-400' : p >= 50 ? 'text-amber-400' : 'text-emerald-400';
  const pctBg = (p: number) =>
    p >= 100 ? 'bg-red-500' : p >= 80 ? 'bg-orange-500' : p >= 50 ? 'bg-amber-500' : 'bg-emerald-500';
  const pctLabel = (p: number) =>
    p >= 100 ? 'ACTION LEVEL' : p >= 80 ? 'NEAR LIMIT' : p >= 50 ? 'ELEVATED' : 'NORMAL';

  return (
    <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/8 px-3 py-1 text-xs font-mono text-amber-400 mb-2">
            <Activity className="w-3 h-3" />
            GWC-CR · WQA-SR · RTW-AR chain · browser-simulated
          </div>
          <h2 className="text-xl font-bold">Well Monitoring Gate — RTOS Tick Demo</h2>
          <p className="text-xs text-muted-foreground mt-1">
            6-well monitoring array · tritium / Sr-90 / Cs-137 · GWC-CR receipt per cycle
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono text-xs text-muted-foreground/50">tick #{tick}</span>
          <button
            onClick={() => setRunning(v => !v)}
            className={`flex items-center gap-1.5 text-xs font-mono border rounded px-3 py-1.5 transition-colors ${
              running
                ? 'border-amber-500/40 text-amber-400 hover:bg-amber-500/10'
                : 'border-border text-muted-foreground hover:text-foreground'
            }`}
          >
            {running ? '⏸ PAUSE' : '▶ RUN'}
          </button>
        </div>
      </div>

      {/* Well array — 6 wells */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-5">
        {wells.map((w) => (
          <div key={w.id} className={`rounded-xl border p-3 space-y-2 ${STATUS_CLS[w.status]}`}>
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-bold">{w.id}</span>
              <span className={`font-mono text-[9px] border rounded px-1 py-px ${STATUS_CLS[w.status]}`}>
                {w.status}
              </span>
            </div>
            <div className="space-y-1 text-[10px] font-mono">
              <div className="flex justify-between gap-1">
                <span className="opacity-50">³H</span>
                <span className={w.tritiumPci > 16000 ? 'text-red-400' : w.tritiumPci > 10000 ? 'text-amber-400' : ''}>
                  {w.tritiumPci.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between gap-1">
                <span className="opacity-50">Sr-90</span>
                <span className={w.sr90Pci > 6.4 ? 'text-orange-400' : ''}>{w.sr90Pci}</span>
              </div>
              <div className="flex justify-between gap-1">
                <span className="opacity-50">Cs-137</span>
                <span>{w.cs137Pci}</span>
              </div>
              <div className="flex justify-between gap-1">
                <span className="opacity-50">pH</span>
                <span>{w.phLevel}</span>
              </div>
              <div className="flex justify-between gap-1">
                <span className="opacity-50">% MCL</span>
                <span className={pctColor(w.pctMcl)}>{w.pctMcl}%</span>
              </div>
            </div>
            <div className={`rounded border px-1.5 py-1 text-center text-[9px] font-mono font-bold ${MLC_CLS[w.mlcState]}`}>
              MLC: {w.mlcState}
            </div>
          </div>
        ))}
      </div>

      {/* Array posture + latest receipt */}
      {latest && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
          {/* Array posture */}
          <div className="rounded-xl border border-border/40 bg-muted/8 p-5">
            <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest mb-3">
              Array Posture — max % MCL
            </p>
            <div className="flex items-end gap-3 mb-3">
              <span className={`text-4xl font-bold font-mono ${pctColor(latest.maxPctMcl)}`}>
                {latest.maxPctMcl}%
              </span>
              <span className="text-sm text-muted-foreground mb-1.5">of MCL</span>
              <span className={`ml-auto text-[10px] font-mono border rounded px-2 py-0.5 ${
                latest.maxPctMcl >= 100 ? 'text-red-400 border-red-500/30' :
                latest.maxPctMcl >= 80  ? 'text-orange-400 border-orange-500/30' :
                latest.maxPctMcl >= 50  ? 'text-amber-400 border-amber-500/30' :
                'text-emerald-400 border-emerald-500/30'
              }`}>
                {pctLabel(latest.maxPctMcl)}
              </span>
            </div>
            <div className="h-2 bg-muted/20 rounded-full overflow-hidden mb-4">
              <motion.div
                className={`h-full rounded-full ${pctBg(latest.maxPctMcl)}`}
                animate={{ width: `${Math.min(100, latest.maxPctMcl)}%` }}
                transition={{ duration: 0.6 }}
              />
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono">
              <div className="flex justify-between"><span className="opacity-50">Wells</span><span>6 active</span></div>
              <div className="flex justify-between"><span className="opacity-50">MCL ³H</span><span>20,000 pCi/L</span></div>
              <div className="flex justify-between"><span className="opacity-50">Session avg</span><span>{avgPct}% MCL</span></div>
              <div className="flex justify-between"><span className="opacity-50">MCL Sr-90</span><span>8 pCi/L</span></div>
            </div>
          </div>

          {/* Latest GWC-CR receipt */}
          <div className="rounded-xl border border-amber-500/20 bg-amber-500/4 p-5">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest">GWC-CR Receipt</p>
              <span className={`text-[10px] font-mono border rounded px-2 py-0.5 ${latest.verdict === 'VERIFIED' ? 'text-emerald-400 border-emerald-500/30' : 'text-red-400 border-red-500/30'}`}>
                {latest.verdict}
              </span>
            </div>
            <div className="space-y-2 text-[11px] font-mono">
              {[
                { k: 'gwcTag',   v: latest.gwcTag,   cls: 'text-amber-400' },
                { k: 'chainTag', v: latest.chainTag,  cls: 'text-teal-400' },
                { k: 'receipt',  v: 'GWC-CR · FAM-NW · GP-#132', cls: 'text-blue-400' },
                { k: 'standard', v: 'NRC 10 CFR 50 App. A · EPA GDC-60', cls: '' },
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

      {/* Chain log */}
      <div className="rounded-xl border border-border/40 bg-background/50 overflow-hidden">
        <div className="px-4 py-2 border-b border-border/40 flex items-center justify-between">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/60">GWC-CR chain log</span>
          <span className="text-[10px] font-mono text-muted-foreground/40">full 6-well array bound per tick</span>
        </div>
        <div className="max-h-48 overflow-y-auto">
          {receipts.map((r, i) => (
            <div
              key={r.tick}
              className={`flex items-center gap-3 px-4 py-2 text-[11px] font-mono border-b border-border/20 last:border-0 ${i === 0 ? 'bg-amber-500/4' : ''}`}
            >
              <span className="text-muted-foreground/40 shrink-0">#{r.tick.toString().padStart(4, '0')}</span>
              <span className={`shrink-0 px-1.5 py-px rounded border text-[10px] ${r.verdict === 'VERIFIED' ? 'text-emerald-400 border-emerald-500/30' : 'text-red-400 border-red-500/30'}`}>
                {r.verdict}
              </span>
              <span className={`shrink-0 ${pctColor(r.maxPctMcl)}`}>{r.maxPctMcl}% MCL</span>
              <span className="text-amber-400/80 truncate">{r.chainTag}</span>
              <span className="text-muted-foreground/40 shrink-0 ml-auto">6 wells</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ── Compliance mapping ─────────────────────────────────────────────────────────

const COMPLIANCE_ROWS = [
  { std: 'NRC 10 CFR 50 App. A',   clause: 'GDC-60 offsite dose control',   pcm: 'GWC-CR', id: 'GP-#132', color: 'text-amber-400' },
  { std: 'EPA GDC-60',             clause: 'Groundwater protection',         pcm: 'GWC-CR', id: 'GP-#132', color: 'text-amber-400' },
  { std: 'NRC RG 4.15',            clause: 'Environmental monitoring',       pcm: 'WQA-SR', id: 'GP-#133', color: 'text-blue-400' },
  { std: 'EPA 40 CFR 141',         clause: 'MCL — tritium, gross beta',     pcm: 'WQA-SR', id: 'GP-#133', color: 'text-blue-400' },
  { std: 'CWA §316(a)',            clause: 'Thermal variance requirements',  pcm: 'TDR-CR', id: 'GP-#134', color: 'text-teal-400' },
  { std: 'NPDES',                  clause: 'Thermal discharge permit',       pcm: 'TDR-CR', id: 'GP-#134', color: 'text-teal-400' },
  { std: 'MARSSIM Rev. 1 §8',      clause: 'Water/soil media sampling',     pcm: 'RTW-AR', id: 'GP-#135', color: 'text-rose-400' },
  { std: 'NRC RG 1.21',            clause: 'Radiological effluent reporting',pcm: 'RTW-AR', id: 'GP-#135', color: 'text-rose-400' },
  { std: 'NRC License §4.3',       clause: 'Water monitoring plan',         pcm: 'WMP-BR', id: 'GP-#136', color: 'text-sky-400' },
  { std: 'NRC NUREG-1575',         clause: 'DCGL_W — water decommission',   pcm: 'DCW-SR', id: 'GP-#137', color: 'text-emerald-400' },
];

// ── Chain bridges ──────────────────────────────────────────────────────────────

const CHAIN_BRIDGES = [
  {
    from: 'FAM-NW GWC + WQA + TDR', to: 'WMP-BR · GP-#136',
    desc: 'Three water receipt families fused into a unified Water Monitoring Plan receipt. bridgeHash = sha256(gwcRoot ∥ wqaRoot ∥ tdrRoot ∥ wearEpoch). One root — the complete water compliance posture for any NRC inspection.',
    color: 'border-sky-500/30 text-sky-400',
  },
  {
    from: 'FAM-W DTA', to: 'RTW-AR · GP-#135',
    desc: 'Data Transparency Attestation chain extended with radiological trace-in-water provenance. Each physical water sample gets a hardware-bound receipt at the moment of reading — MARSSIM-compatible sample-level chain-of-custody.',
    color: 'border-rose-500/30 text-rose-400',
  },
  {
    from: 'FAM-W CRR + FAM-NW RTW', to: 'DCW-SR · GP-#137',
    desc: 'Compliance Review Receipt chain + RTW attestation extended with DCGL_W survey unit provenance. Final status survey water component becomes a hardware-rooted receipt — not a paper report submitted years after measurement.',
    color: 'border-emerald-500/30 text-emerald-400',
  },
];

// ── Compliance ticker ──────────────────────────────────────────────────────────

const TICKER_EVENTS = [
  { std: 'NRC 10 CFR 50 App. A', receipt: 'GWC-CR', color: 'text-amber-400' },
  { std: 'EPA MCL 40 CFR 141', receipt: 'WQA-SR', color: 'text-blue-400' },
  { std: 'MARSSIM Rev. 1 §8', receipt: 'RTW-AR', color: 'text-rose-400' },
  { std: 'CWA §316(a)', receipt: 'TDR-CR', color: 'text-teal-400' },
  { std: 'NRC License §4.3', receipt: 'WMP-BR', color: 'text-sky-400' },
  { std: 'NRC NUREG-1575 DCGL_W', receipt: 'DCW-SR', color: 'text-emerald-400' },
  { std: 'NRC RG 4.15', receipt: 'WQA-SR', color: 'text-blue-400' },
  { std: 'NPDES Thermal Permit', receipt: 'TDR-CR', color: 'text-teal-400' },
];

function ComplianceTicker() {
  const all = [...TICKER_EVENTS, ...TICKER_EVENTS];
  return (
    <div className="overflow-hidden border-t border-b border-border/30 bg-muted/4 py-3 my-6 relative">
      <div className="absolute left-0 top-0 bottom-0 w-12 bg-gradient-to-r from-background to-transparent z-10 pointer-events-none" />
      <div className="absolute right-0 top-0 bottom-0 w-12 bg-gradient-to-l from-background to-transparent z-10 pointer-events-none" />
      <motion.div
        className="flex gap-6 w-max"
        animate={{ x: ['0%', '-50%'] }}
        transition={{ duration: 32, repeat: Infinity, ease: 'linear' }}
      >
        {all.map((item, i) => (
          <div key={i} className="flex items-center gap-2 shrink-0">
            <span className={`font-mono text-[10px] uppercase tracking-widest ${item.color}`}>
              {item.std}
            </span>
            <span className="text-muted-foreground/30">·</span>
            <span className="font-mono text-[10px] text-foreground/60">{item.receipt}</span>
            <span className="font-mono text-[10px] border border-emerald-500/30 bg-emerald-500/8 text-emerald-400 rounded px-1.5 py-px">
              VERIFIED
            </span>
            <span className="text-border/50 ml-3">|</span>
          </div>
        ))}
      </motion.div>
    </div>
  );
}

// ── Main export ────────────────────────────────────────────────────────────────

export default function NuclearWaterWells() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      {/* ── Hero ── */}
      <section className="relative overflow-hidden border-b border-border/40 py-20 px-6">
        <HeroWellGrid />
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-0 left-1/4 w-96 h-96 rounded-full bg-amber-600/8 blur-3xl" />
          <div className="absolute bottom-0 right-1/4 w-96 h-96 rounded-full bg-teal-600/8 blur-3xl" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[280px] rounded-full bg-blue-600/5 blur-3xl" />
        </div>
        <div className="relative max-w-5xl mx-auto text-center space-y-6">
          <motion.div
            variants={fade} initial="hidden" animate="show" transition={{ duration: 0.5 }}
            className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/8 px-4 py-1.5 text-xs font-mono text-amber-400"
          >
            <Droplets className="w-3 h-3" /> FAM-NW · GP-#132–#137 (preparing) · Nuclear Water & Wells
          </motion.div>
          <motion.h1
            variants={fade} initial="hidden" animate="show" transition={{ duration: 0.5, delay: 0.08 }}
            className="font-serif text-4xl md:text-6xl font-bold tracking-tight"
          >
            <PcmRtos />
            <br />
            for <span className="text-amber-400">Nuclear</span>
            <br />
            <span className="text-teal-400">Water & Wells</span>
          </motion.h1>
          <motion.p
            variants={fade} initial="hidden" animate="show" transition={{ duration: 0.5, delay: 0.16 }}
            className="text-muted-foreground text-base md:text-lg max-w-2xl mx-auto leading-relaxed"
          >
            Nuclear sites maintain monitoring well arrays that serve as the{' '}
            <strong className="text-foreground">earliest warning system</strong> for groundwater
            contamination. Today those readings are self-reported, batch-submitted, and audited
            annually. <PcmRtos /> seals every sample as a hardware-rooted CRTA receipt — tritium
            readings, thermal discharge rates, and MARSSIM water surveys bound by PCM wear-epoch
            physics at the moment of measurement.
          </motion.p>
          <motion.div
            variants={fade} initial="hidden" animate="show" transition={{ duration: 0.5, delay: 0.24 }}
            className="flex flex-wrap justify-center gap-3 text-xs font-mono"
          >
            {[
              '6 new inventions', 'FAM-NW family', 'GP-#132–#137',
              'NRC · EPA · MARSSIM · CWA §316', '< 1ms per receipt',
            ].map((b) => (
              <span key={b} className="border border-border/50 rounded-full px-3 py-1.5 text-muted-foreground">
                {b}
              </span>
            ))}
          </motion.div>
        </div>
      </section>

      {/* ── Problem stats ── */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-6">
          {[
            {
              val: '~93', label: 'operating nuclear reactors in the US',
              sub: 'Each maintains a groundwater monitoring well program under NRC license',
              color: 'text-amber-400',
            },
            {
              val: 'Annual', label: 'NRC groundwater audit cycle',
              sub: 'Quarterly reports aggregated annually — contamination can persist months before action',
              color: 'text-orange-400',
            },
            {
              val: 'Self-attested', label: 'well sampling chain-of-custody',
              sub: 'No hardware-rooted receipt ties the sample reading to the moment and sensor it came from',
              color: 'text-muted-foreground',
            },
          ].map((s, i) => (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }} transition={{ duration: 0.4, delay: 0.1 * i }}
              className="rounded-xl border border-border/40 bg-muted/8 p-5 text-center"
            >
              <p className={`text-3xl font-bold font-mono ${s.color} mb-1`}>{s.val}</p>
              <p className="text-sm font-semibold mb-1">{s.label}</p>
              <p className="text-xs text-muted-foreground/60">{s.sub}</p>
            </motion.div>
          ))}
        </div>
        <motion.div
          initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.3 }}
          className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-5 text-sm text-muted-foreground leading-relaxed"
        >
          <strong className="text-foreground">The gap FAM-NW closes: </strong>
          Every tritium reading, every Sr-90 sample, every thermal discharge log is currently a
          number in a report — submitted on a quarterly schedule, auditable only after the fact.
          By the time an NRC inspector sees an anomaly, the contamination event may be months old
          and the chain of custody unverifiable. FAM-NW seals each measurement as a CRTA receipt at
          the moment of reading. Tampered samples, backdated logs, or silent sensor substitutions
          diverge the chain immediately — not at the next scheduled inspection.
        </motion.div>
      </section>

      {/* ── 6 FAM-NW innovations ── */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
        <motion.div
          initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }} transition={{ duration: 0.5 }}
          className="mb-8"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/8 px-4 py-1.5 text-xs font-mono text-amber-400 mb-4">
            <Droplets className="w-3 h-3" /> FAM-NW · 6 new receipt types · GP-#132–#137 · preparing
          </div>
          <h2 className="text-2xl font-bold mb-2">Nuclear Water & Wells Bridge Inventions</h2>
          <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
            Six new PCM receipt types extending existing FAM-X, FAM-T, and FAM-W chains with
            nuclear water and groundwater monitoring provenance. Each bridges a regulatory
            sampling obligation to a hardware-rooted compliance receipt.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {NW_INNOVATIONS.map((inv, i) => (
            <motion.div
              key={inv.id}
              initial={{ opacity: 0, y: 28 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.45, delay: 0.08 * i }}
              className={`rounded-xl border ${inv.border} ${inv.bg} p-5 space-y-3 hover:scale-[1.02] transition-transform duration-200`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className={`p-2 rounded-lg border ${inv.border} ${inv.color}`}>{inv.icon}</div>
                <div className="text-right">
                  <span className={`font-mono text-xs font-bold ${inv.color} block`}>{inv.code}</span>
                  <span className="font-mono text-[9px] text-muted-foreground/50">{inv.id} · preparing</span>
                </div>
              </div>
              <div>
                <p className="font-semibold text-sm mb-1">{inv.title}</p>
                <p className={`font-mono text-[10px] ${inv.color} mb-2`}>{inv.standard}</p>
                <p className="text-xs text-muted-foreground leading-relaxed">{inv.desc}</p>
              </div>
              <div className="flex items-center gap-1.5 pt-1 border-t border-border/20">
                <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                <span className="text-[10px] font-mono text-muted-foreground/50">{inv.ext} · {inv.family}</span>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ── Live well demo ── */}
      <WellMonitorDemo />

      {/* ── Compliance mapping ── */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
        <motion.div
          initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }} transition={{ duration: 0.5 }}
          className="mb-4"
        >
          <h2 className="text-2xl font-bold mb-2">Compliance Mapping</h2>
          <p className="text-sm text-muted-foreground">
            FAM-NW receipt types mapped to nuclear water regulations and monitoring standards.
          </p>
        </motion.div>

        <ComplianceTicker />

        <div className="rounded-xl border border-border/40 overflow-hidden">
          <div className="hidden sm:grid grid-cols-4 gap-0 bg-muted/20 border-b border-border/40 px-4 py-2 text-[11px] font-mono uppercase tracking-widest text-muted-foreground/60">
            <span>Standard</span><span>Clause</span><span>PCM Receipt</span><span>Patent ID</span>
          </div>
          {COMPLIANCE_ROWS.map((row, i) => (
            <motion.div
              key={`${row.std}-${row.pcm}`}
              initial={{ opacity: 0 }} whileInView={{ opacity: 1 }}
              viewport={{ once: true }} transition={{ duration: 0.25, delay: 0.04 * i }}
              className="grid grid-cols-2 sm:grid-cols-4 gap-0 px-4 py-3 border-b border-border/20 last:border-0 hover:bg-muted/8 transition-colors text-xs"
            >
              <span className="font-semibold col-span-2 sm:col-span-1 text-foreground/90 mb-1 sm:mb-0">{row.std}</span>
              <span className="text-muted-foreground/60 hidden sm:block">{row.clause}</span>
              <span className={`font-mono font-bold ${row.color}`}>{row.pcm}</span>
              <span className="font-mono text-muted-foreground/50">{row.id}</span>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ── Chain architecture ── */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
        <motion.div
          initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }} transition={{ duration: 0.5 }}
          className="mb-6"
        >
          <h2 className="text-xl font-bold mb-2">How FAM-NW bridges existing chains</h2>
          <p className="text-sm text-muted-foreground max-w-2xl">
            Nuclear water receipts extend FAM-W compliance chains and FAM-X environmental
            receipts — the full site water posture is accessible from a single CAB bundle.
          </p>
        </motion.div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {CHAIN_BRIDGES.map((b, i) => (
            <motion.div
              key={b.to}
              initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }} transition={{ duration: 0.4, delay: 0.1 * i }}
              className={`rounded-xl border ${b.color} bg-muted/8 p-5`}
            >
              <div className={`font-mono text-xs mb-3 ${b.color}`}>
                <span className="opacity-50">{b.from}</span>
                <span className="mx-2">→</span>
                <strong>{b.to}</strong>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">{b.desc}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ── MARSSIM connection ── */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
        <motion.div
          initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="rounded-xl border border-border/40 bg-muted/8 p-6 grid grid-cols-1 md:grid-cols-2 gap-6"
        >
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-rose-500/30 bg-rose-500/8 px-3 py-1 text-xs font-mono text-rose-400 mb-4">
              MARSSIM · NRC · DoD · Decommissioning
            </div>
            <h2 className="text-xl font-bold mb-2">Decommissioning Water Surveys</h2>
            <p className="text-xs text-muted-foreground leading-relaxed">
              MARSSIM (Multi-Agency Radiation Survey and Site Investigation Manual) governs the final
              status survey that determines whether a decommissioned nuclear site meets unrestricted
              release criteria. The water component — DCGL_W compliance for monitoring wells, ponds,
              and drainage paths — is currently a paper report submitted to the NRC. DCW-SR turns it
              into a per-survey-unit CRTA receipt chain: every reading that contributes to the
              DCGL_W determination is sealed at measurement time, not assembled from logs months later.
            </p>
          </div>
          <div className="space-y-3">
            {[
              { label: 'DCGL_W compliance', val: 'DCW-SR receipt per survey unit', color: 'text-emerald-400' },
              { label: 'Final status survey', val: 'RTW-AR sample-level chain', color: 'text-rose-400' },
              { label: 'NRC license termination', val: 'WMP-BR unified posture', color: 'text-sky-400' },
              { label: 'Tritium groundwater plume', val: 'GWC-CR + WQA-SR array', color: 'text-amber-400' },
              { label: 'Thermal effluent permit', val: 'TDR-CR per RTOS tick', color: 'text-teal-400' },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-between border-b border-border/20 pb-2 last:border-0 last:pb-0 text-xs">
                <span className="text-muted-foreground/70">{item.label}</span>
                <span className={`font-mono font-bold ${item.color}`}>{item.val}</span>
              </div>
            ))}
          </div>
        </motion.div>
      </section>

      {/* ── Honesty boundary ── */}
      <section className="max-w-5xl mx-auto px-6 py-8 border-t border-border/30">
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/6 p-4 text-sm text-amber-300 space-y-1">
          <p className="font-semibold">Honesty boundary</p>
          <p className="text-xs leading-relaxed text-amber-300/80">
            FAM-NW (GP-#132–#137) are <strong>preparing</strong> inventions — conceived, not yet filed.
            All well monitoring data is browser-simulated (djb2 pseudo-hash; not WebCrypto, not real sensors
            or physical samples). MCL thresholds cited are from NRC/EPA published standards as understood
            at time of authorship; they should be verified against current regulatory text for any operational use.
            This page does not constitute NRC licensing advice, radiation safety guidance, or legal counsel.
            MARSSIM references are to the publicly available Rev. 1 manual; site-specific survey design
            requires qualified health physics professionals.
          </p>
        </div>
      </section>
    </div>
  );
}
