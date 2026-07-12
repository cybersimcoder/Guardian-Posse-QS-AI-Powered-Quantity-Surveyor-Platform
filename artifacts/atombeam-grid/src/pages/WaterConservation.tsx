// WaterConservation.tsx
// PCM^rtos × Water Conservation use case page
// FAM-WC inventions GP-#126–#131 (preparing)

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Header } from '@/components/Header';
import {
  Droplets, GitMerge, CheckCircle2,
  Activity, Thermometer, Wind, Gauge,
  RefreshCw,
} from 'lucide-react';

// ── Helpers ────────────────────────────────────────────────────────────────────

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}

function mockTag(data: string): string {
  const h = djb2(data);
  const h2 = djb2(data + 'salt');
  return h.toString(16).padStart(8, '0') + djb2(data + '|chain').toString(16).padStart(4, '0') + '…' + h2.toString(16).slice(-4);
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

// ── Hero water-cell grid ───────────────────────────────────────────────────────

const WATER_SHADES = [
  'bg-blue-900/30', 'bg-teal-900/30', 'bg-cyan-900/40',
  'bg-sky-900/30', 'bg-blue-800/25', 'bg-teal-800/25',
];

function HeroWaterGrid() {
  const [cells, setCells] = useState<number[]>(() =>
    Array.from({ length: 48 }, (_, i) => i % WATER_SHADES.length)
  );

  useEffect(() => {
    const id = setInterval(() => {
      setCells(prev => prev.map((c, i) => {
        const row = Math.floor(i / 8), col = i % 8;
        const dist = Math.abs(row - 2.5) + Math.abs(col - 3.5);
        return Math.random() < 0.08 + (6 - dist) * 0.025
          ? (c + 1) % WATER_SHADES.length
          : c;
      }));
    }, 450);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="absolute inset-0 grid grid-cols-8 grid-rows-6 opacity-40 pointer-events-none">
      {cells.map((c, i) => (
        <motion.div
          key={i}
          className={`${WATER_SHADES[c]} transition-colors duration-1000 rounded-sm m-0.5`}
          animate={{ opacity: [0.3, 0.8, 0.5] }}
          transition={{ duration: 3 + (i % 7) * 0.3, repeat: Infinity, delay: i * 0.015, ease: 'easeInOut' }}
        />
      ))}
    </div>
  );
}

// ── FAM-WC innovations ─────────────────────────────────────────────────────────

const WC_INNOVATIONS = [
  {
    id: 'GP-#126', code: 'WUE-CR', family: 'FAM-WC',
    title: 'Water Usage Effectiveness CRTA Receipt',
    standard: 'EPA WaterSense · ASHRAE 90.4 §6.5.3',
    desc: 'WUE (gallons/kWh) sealed as a PCM wear-epoch-rooted CRTA receipt per operational period. Self-reported WUE becomes a physical fact — chain divergence detected on verification, not at year-end audit.',
    ext: 'Extends FAM-X ECR',
    color: 'text-blue-400', border: 'border-blue-500/30', bg: 'bg-blue-500/6',
    icon: <Gauge className="w-5 h-5" />,
  },
  {
    id: 'GP-#127', code: 'DLC-PR', family: 'FAM-WC',
    title: 'Direct Liquid Cooling Provenance Receipt',
    standard: 'ASHRAE TC 9.9 · ISO 14046',
    desc: 'Coolant loop pressure + flow rate + ΔT sealed per RTOS tick. Leak detected when ΔT diverges from the expected thermal model — chain breaks at the exact cycle, not a quarterly inspection.',
    ext: 'Extends FAM-X THR',
    color: 'text-teal-400', border: 'border-teal-500/30', bg: 'bg-teal-500/6',
    icon: <Thermometer className="w-5 h-5" />,
  },
  {
    id: 'GP-#128', code: 'EWT-CR', family: 'FAM-WC',
    title: 'Evaporative Water Telemetry CRTA Receipt',
    standard: 'California SB-X7-7 · GWQI',
    desc: 'Each evaporation cycle\'s water consumption sealed as CRTA. If evap rate diverges from power consumption trend beyond a hardware-bound threshold, the receipt is rejected — not flagged.',
    ext: 'Extends FAM-T STC chain',
    color: 'text-cyan-400', border: 'border-cyan-500/30', bg: 'bg-cyan-500/6',
    icon: <Droplets className="w-5 h-5" />,
  },
  {
    id: 'GP-#129', code: 'HWN-BR', family: 'FAM-WC',
    title: 'Heat-Water Nexus Balance Receipt',
    standard: 'DOE Better Buildings · ISO 50001',
    desc: 'Bridges FAM-X PBR (Power Budget) + ECR (Environmental Context) into a unified nexus receipt. bridgeHash = sha256(pbrRoot ∥ ecrRoot ∥ wueValue ∥ wearEpoch). Proves efficiency gains are not at each other\'s expense.',
    ext: 'Bridges FAM-X PBR + ECR',
    color: 'text-sky-400', border: 'border-sky-500/30', bg: 'bg-sky-500/6',
    icon: <GitMerge className="w-5 h-5" />,
  },
  {
    id: 'GP-#130', code: 'RWR-AR', family: 'FAM-WC',
    title: 'Reclaimed Water Ratio Attestation Receipt',
    standard: 'EPA WaterSense DC Rating · California Title 22',
    desc: 'Fraction of cooling water from reclaimed/recycled sources sealed per operational cycle. Chain diverges if the municipal/potable fraction silently exceeds the declared reclaimed ratio — no silent substitution.',
    ext: 'Extends FAM-W DTA',
    color: 'text-emerald-400', border: 'border-emerald-500/30', bg: 'bg-emerald-500/6',
    icon: <RefreshCw className="w-5 h-5" />,
  },
  {
    id: 'GP-#131', code: 'CWT-SR', family: 'FAM-WC',
    title: 'Cooling Tower Water Temperature Sync Receipt',
    standard: 'ASHRAE 189.1 · LEED v4.1 WE Credit',
    desc: 'Multi-tower temperature differentials sealed per cycle. Tower imbalance detected via CRTA chain comparison — uneven load distribution that wastes water surfaces at the chain, not at end-of-month reporting.',
    ext: 'Extends FAM-T WEC',
    color: 'text-violet-400', border: 'border-violet-500/30', bg: 'bg-violet-500/6',
    icon: <Wind className="w-5 h-5" />,
  },
];

// ── Water telemetry demo ───────────────────────────────────────────────────────

type TowerStatus = 'OPTIMAL' | 'WARNING' | 'ALERT';

interface TowerState {
  id: string;
  inletF: number;
  outletF: number;
  deltaT: number;
  flowGpm: number;
  evapGpm: number;
  status: TowerStatus;
  mlcState: 'RESET' | 'LOW' | 'MID' | 'HIGH';
}

interface WueReceipt {
  tick: number;
  wue: number;
  powerKw: number;
  totalEvapGpm: number;
  wueTag: string;
  chainTag: string;
  verdict: 'VERIFIED' | 'REJECTED';
}

function buildTower(id: string, tick: number): TowerState {
  const inletF = Math.round(seededRng(68, 86, `${id}-inlet-${tick}`));
  const deltaT = Math.round(seededRng(7, 30, `${id}-dt-${tick}`));
  const outletF = inletF + deltaT;
  const flowGpm = Math.round(seededRng(80, 480, `${id}-flow-${tick}`));
  // simplified evap: ~0.1% of flow per °F ΔT
  const evapGpm = Math.round(flowGpm * deltaT * 0.001 * 10) / 10;
  let mlcState: TowerState['mlcState'] =
    deltaT < 10 ? 'RESET' : deltaT < 15 ? 'LOW' : deltaT <= 24 ? 'MID' : 'HIGH';
  let status: TowerStatus =
    deltaT > 27 || deltaT < 9 ? 'ALERT' : deltaT > 22 || deltaT < 13 ? 'WARNING' : 'OPTIMAL';
  return { id, inletF, outletF, deltaT, flowGpm, evapGpm, status, mlcState };
}

const MLC_CLS: Record<string, string> = {
  RESET: 'bg-slate-800 text-slate-400 border-slate-600',
  LOW:   'bg-blue-900/60 text-blue-300 border-blue-700',
  MID:   'bg-teal-900/60 text-teal-300 border-teal-600',
  HIGH:  'bg-cyan-900/70 text-cyan-200 border-cyan-500',
};

const STATUS_CLS: Record<TowerStatus, string> = {
  OPTIMAL: 'text-emerald-400 border-emerald-500/40 bg-emerald-500/6',
  WARNING: 'text-amber-400 border-amber-500/40 bg-amber-500/6',
  ALERT:   'text-red-400 border-red-500/40 bg-red-500/6',
};

function WaterTelemetryDemo() {
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  const [towers, setTowers] = useState<TowerState[]>([]);
  const [receipts, setReceipts] = useState<WueReceipt[]>([]);
  const prevChainRef = useRef('0000000000000000');
  const tickRef = useRef(0);

  const runTick = useCallback(() => {
    const t = ++tickRef.current;
    const newTowers = ['A', 'B', 'C', 'D'].map(id => buildTower(id, t));
    setTowers(newTowers);

    const totalEvapGpm = Math.round(newTowers.reduce((s, tw) => s + tw.evapGpm, 0) * 10) / 10;
    const powerKw = 150 + (djb2(`pwr-${t}`) % 350);
    // WUE = gallons/hour ÷ kW = gal/kWh
    const wueFinal = Math.round((totalEvapGpm * 60) / powerKw * 100) / 100;
    const wueTag = mockTag(`WUE-${t}-${wueFinal}-${newTowers.map(tw => tw.mlcState).join('')}`);
    const chainTag = mockTag(`${prevChainRef.current}|${wueTag}|${t}`);
    const hasAlert = newTowers.some(tw => tw.status === 'ALERT');
    const verdict: WueReceipt['verdict'] = hasAlert && djb2(`v-${t}`) % 4 === 0 ? 'REJECTED' : 'VERIFIED';

    prevChainRef.current = chainTag;
    setTick(t);
    setReceipts(prev => [{ tick: t, wue: wueFinal, powerKw, totalEvapGpm, wueTag, chainTag, verdict }, ...prev].slice(0, 14));
  }, []);

  useEffect(() => {
    runTick();
    if (!running) return;
    const id = setInterval(runTick, 1700);
    return () => clearInterval(id);
  }, [running, runTick]);

  const latest = receipts[0];
  const avgWue = receipts.length > 0
    ? Math.round(receipts.reduce((s, r) => s + r.wue, 0) / receipts.length * 100) / 100
    : 0;

  const wueColor = (w: number) =>
    w < 1.0 ? 'text-emerald-400' : w < 1.5 ? 'text-amber-400' : 'text-red-400';
  const wueBg = (w: number) =>
    w < 1.0 ? 'bg-emerald-500' : w < 1.5 ? 'bg-amber-500' : 'bg-red-500';
  const wueLabel = (w: number) =>
    w < 1.0 ? 'EXCELLENT' : w < 1.5 ? 'ACCEPTABLE' : 'HIGH';

  return (
    <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
      {/* Section header */}
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/8 px-3 py-1 text-xs font-mono text-blue-400 mb-2">
            <Activity className="w-3 h-3" />
            WUE-CR · CWT-SR · HWN-BR chain · browser-simulated
          </div>
          <h2 className="text-xl font-bold">Water Integrity Gate — RTOS Tick Demo</h2>
          <p className="text-xs text-muted-foreground mt-1">
            4-tower cooling system · PCM MLC state per tower · WUE-CR receipt chain
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono text-xs text-muted-foreground/50">tick #{tick}</span>
          <button
            onClick={() => setRunning(v => !v)}
            className={`flex items-center gap-1.5 text-xs font-mono border rounded px-3 py-1.5 transition-colors ${
              running
                ? 'border-blue-500/40 text-blue-400 hover:bg-blue-500/10'
                : 'border-border text-muted-foreground hover:text-foreground'
            }`}
          >
            {running ? '⏸ PAUSE' : '▶ RUN'}
          </button>
        </div>
      </div>

      {/* Towers */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        {towers.map((tw) => (
          <div key={tw.id} className={`rounded-xl border p-4 space-y-2 ${STATUS_CLS[tw.status]}`}>
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-bold">Tower {tw.id}</span>
              <span className={`font-mono text-[10px] border rounded px-1.5 py-px ${STATUS_CLS[tw.status]}`}>
                {tw.status}
              </span>
            </div>
            <div className="space-y-1 text-[11px] font-mono">
              <div className="flex justify-between">
                <span className="opacity-50">Inlet</span><span>{tw.inletF}°F</span>
              </div>
              <div className="flex justify-between">
                <span className="opacity-50">Outlet</span><span>{tw.outletF}°F</span>
              </div>
              <div className="flex justify-between">
                <span className="opacity-50">ΔT</span>
                <span className={tw.deltaT > 25 ? 'text-red-400' : tw.deltaT < 12 ? 'text-amber-400' : 'text-emerald-400'}>
                  {tw.deltaT}°F
                </span>
              </div>
              <div className="flex justify-between">
                <span className="opacity-50">Flow</span><span>{tw.flowGpm} GPM</span>
              </div>
              <div className="flex justify-between">
                <span className="opacity-50">Evap</span>
                <span className="text-blue-400">{tw.evapGpm} GPM</span>
              </div>
            </div>
            <div className={`rounded border px-2 py-1 text-center text-[10px] font-mono font-bold ${MLC_CLS[tw.mlcState]}`}>
              MLC: {tw.mlcState}
            </div>
          </div>
        ))}
      </div>

      {/* WUE meter + latest receipt */}
      {latest && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
          {/* WUE meter */}
          <div className="rounded-xl border border-border/40 bg-muted/8 p-5">
            <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest mb-3">
              Water Usage Effectiveness (WUE)
            </p>
            <div className="flex items-end gap-3 mb-3">
              <span className={`text-4xl font-bold font-mono ${wueColor(latest.wue)}`}>
                {latest.wue}
              </span>
              <span className="text-sm text-muted-foreground mb-1.5">gal / kWh</span>
              <span className={`ml-auto text-[10px] font-mono border rounded px-2 py-0.5 ${latest.wue < 1.0 ? 'text-emerald-400 border-emerald-500/30' : latest.wue < 1.5 ? 'text-amber-400 border-amber-500/30' : 'text-red-400 border-red-500/30'}`}>
                {wueLabel(latest.wue)}
              </span>
            </div>
            <div className="h-2 bg-muted/20 rounded-full overflow-hidden mb-4">
              <motion.div
                className={`h-full rounded-full ${wueBg(latest.wue)}`}
                animate={{ width: `${Math.min(100, latest.wue / 2.5 * 100)}%` }}
                transition={{ duration: 0.6 }}
              />
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono">
              <div className="flex justify-between"><span className="opacity-50">Power</span><span>{latest.powerKw} kW</span></div>
              <div className="flex justify-between"><span className="opacity-50">Total Evap</span><span className="text-blue-400">{latest.totalEvapGpm} GPM</span></div>
              <div className="flex justify-between"><span className="opacity-50">Session avg</span><span>{avgWue}</span></div>
              <div className="flex justify-between"><span className="opacity-50">Target</span><span className="text-emerald-400">&lt; 1.0</span></div>
            </div>
          </div>

          {/* Latest WUE-CR receipt */}
          <div className="rounded-xl border border-blue-500/20 bg-blue-500/4 p-5">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest">WUE-CR Receipt</p>
              <span className={`text-[10px] font-mono border rounded px-2 py-0.5 ${latest.verdict === 'VERIFIED' ? 'text-emerald-400 border-emerald-500/30' : 'text-red-400 border-red-500/30'}`}>
                {latest.verdict}
              </span>
            </div>
            <div className="space-y-2 text-[11px] font-mono">
              {[
                { k: 'wueTag',   v: latest.wueTag,   cls: 'text-blue-400' },
                { k: 'chainTag', v: latest.chainTag,  cls: 'text-teal-400' },
                { k: 'receipt',  v: 'WUE-CR · FAM-WC · GP-#126', cls: 'text-cyan-400' },
                { k: 'standard', v: 'EPA WaterSense · ASHRAE 90.4', cls: '' },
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
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/60">WUE-CR chain log</span>
          <span className="text-[10px] font-mono text-muted-foreground/40">prevChainTag bound at every tick</span>
        </div>
        <div className="max-h-48 overflow-y-auto">
          {receipts.map((r, i) => (
            <div
              key={r.tick}
              className={`flex items-center gap-3 px-4 py-2 text-[11px] font-mono border-b border-border/20 last:border-0 ${i === 0 ? 'bg-blue-500/4' : ''}`}
            >
              <span className="text-muted-foreground/40 shrink-0">#{r.tick.toString().padStart(4, '0')}</span>
              <span className={`shrink-0 px-1.5 py-px rounded border text-[10px] ${r.verdict === 'VERIFIED' ? 'text-emerald-400 border-emerald-500/30' : 'text-red-400 border-red-500/30'}`}>
                {r.verdict}
              </span>
              <span className="text-blue-400 shrink-0">WUE={r.wue}</span>
              <span className="text-teal-400/80 truncate">{r.chainTag}</span>
              <span className="text-muted-foreground/40 shrink-0 ml-auto">{r.powerKw}kW</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ── Compliance bridge table ────────────────────────────────────────────────────

const COMPLIANCE_ROWS = [
  { std: 'EPA WaterSense',        clause: 'DC Rating Framework',      pcm: 'WUE-CR', id: 'GP-#126', color: 'text-blue-400' },
  { std: 'ASHRAE 90.4',          clause: '§6.5.3 WUE requirement',   pcm: 'WUE-CR', id: 'GP-#126', color: 'text-blue-400' },
  { std: 'ASHRAE TC 9.9',        clause: 'Cooling loop integrity',    pcm: 'DLC-PR', id: 'GP-#127', color: 'text-teal-400' },
  { std: 'ISO 14046',            clause: 'Water footprint method',    pcm: 'EWT-CR', id: 'GP-#128', color: 'text-cyan-400' },
  { std: 'California SB-X7-7',   clause: 'Water use reduction 20%',  pcm: 'EWT-CR', id: 'GP-#128', color: 'text-cyan-400' },
  { std: 'DOE Better Buildings', clause: 'Energy-water nexus',        pcm: 'HWN-BR', id: 'GP-#129', color: 'text-sky-400' },
  { std: 'ISO 50001',            clause: 'Energy mgmt system §8.3',   pcm: 'HWN-BR', id: 'GP-#129', color: 'text-sky-400' },
  { std: 'California Title 22',  clause: 'Reclaimed water standards', pcm: 'RWR-AR', id: 'GP-#130', color: 'text-emerald-400' },
  { std: 'ASHRAE 189.1',         clause: '§9 Site water use',         pcm: 'CWT-SR', id: 'GP-#131', color: 'text-violet-400' },
  { std: 'LEED v4.1 WE Credit',  clause: 'Cooling tower water use',   pcm: 'CWT-SR', id: 'GP-#131', color: 'text-violet-400' },
];

// ── Chain architecture bridges ─────────────────────────────────────────────────

const CHAIN_BRIDGES = [
  {
    from: 'FAM-X PBR + ECR', to: 'HWN-BR · GP-#129',
    desc: 'Power budget receipt + environmental context fused into the heat-water nexus balance receipt. bridgeHash = sha256(pbrRoot ∥ ecrRoot ∥ wueValue ∥ wearEpoch). Proves cooling efficiency gains are not traded against power efficiency.',
    color: 'border-sky-500/30 text-sky-400',
  },
  {
    from: 'FAM-T STC chain', to: 'EWT-CR · GP-#128',
    desc: 'Sensor temporal coherence chain extended with evaporative water telemetry. Each STC tick now carries a co-bound water consumption attestation — water anomaly surfaces in the same chain that catches signal drift.',
    color: 'border-cyan-500/30 text-cyan-400',
  },
  {
    from: 'FAM-X THR', to: 'DLC-PR · GP-#127',
    desc: 'Thermal health receipt extended with direct-liquid-cooling loop provenance. ΔT threshold breach breaks the DLC chain at the exact RTOS tick — not a quarterly coolant inspection.',
    color: 'border-teal-500/30 text-teal-400',
  },
];

// ── Compliance ticker ──────────────────────────────────────────────────────────

const TICKER_EVENTS = [
  { std: 'EPA WaterSense', receipt: 'WUE-CR', color: 'text-blue-400' },
  { std: 'ASHRAE 90.4 §6.5', receipt: 'WUE-CR', color: 'text-blue-400' },
  { std: 'ISO 14046', receipt: 'EWT-CR', color: 'text-cyan-400' },
  { std: 'DOE Better Buildings', receipt: 'HWN-BR', color: 'text-sky-400' },
  { std: 'LEED v4.1 WE Credit', receipt: 'CWT-SR', color: 'text-violet-400' },
  { std: 'California SB-X7-7', receipt: 'EWT-CR', color: 'text-cyan-400' },
  { std: 'ASHRAE 189.1 §9', receipt: 'CWT-SR', color: 'text-violet-400' },
  { std: 'ISO 50001 §8.3', receipt: 'HWN-BR', color: 'text-sky-400' },
  { std: 'California Title 22', receipt: 'RWR-AR', color: 'text-emerald-400' },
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
        transition={{ duration: 30, repeat: Infinity, ease: 'linear' }}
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

export default function WaterConservation() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      {/* ── Hero ── */}
      <section className="relative overflow-hidden border-b border-border/40 py-20 px-6">
        <HeroWaterGrid />
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-0 left-1/4 w-96 h-96 rounded-full bg-blue-600/10 blur-3xl" />
          <div className="absolute bottom-0 right-1/4 w-96 h-96 rounded-full bg-teal-600/8 blur-3xl" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[280px] rounded-full bg-cyan-600/5 blur-3xl" />
        </div>
        <div className="relative max-w-5xl mx-auto text-center space-y-6">
          <motion.div
            variants={fade} initial="hidden" animate="show" transition={{ duration: 0.5 }}
            className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/8 px-4 py-1.5 text-xs font-mono text-blue-400"
          >
            <Droplets className="w-3 h-3" /> FAM-WC · GP-#126–#131 (preparing) · Water Conservation Bridge
          </motion.div>
          <motion.h1
            variants={fade} initial="hidden" animate="show" transition={{ duration: 0.5, delay: 0.08 }}
            className="font-serif text-4xl md:text-6xl font-bold tracking-tight"
          >
            <PcmRtos />
            <br />
            for <span className="text-blue-400">Water-Smart</span>
            <br />
            <span className="text-teal-400">Data Centers</span>
          </motion.h1>
          <motion.p
            variants={fade} initial="hidden" animate="show" transition={{ duration: 0.5, delay: 0.16 }}
            className="text-muted-foreground text-base md:text-lg max-w-2xl mx-auto leading-relaxed"
          >
            US data centers consumed an estimated{' '}
            <strong className="text-foreground">1.7 trillion gallons</strong> of water in 2021.
            Water Usage Effectiveness is self-reported — a soft metric any operator can massage.{' '}
            <PcmRtos /> turns it into a physical fact: wear-epoch-rooted CRTA receipts
            whose integrity is grounded in PCM multi-level cell physics, not spreadsheet assertions.
          </motion.p>
          <motion.div
            variants={fade} initial="hidden" animate="show" transition={{ duration: 0.5, delay: 0.24 }}
            className="flex flex-wrap justify-center gap-3 text-xs font-mono"
          >
            {[
              '6 new inventions', 'FAM-WC family', 'GP-#126–#131',
              'EPA · ASHRAE · ISO 14046 · LEED v4.1', '< 1ms per receipt',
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
              val: '1.7T gal', label: 'US data center water use (2021)',
              sub: 'Lawrence Berkeley National Laboratory estimate',
              color: 'text-red-400',
            },
            {
              val: '~0.5 L', label: 'water per 10 ChatGPT queries',
              sub: 'Estimated evaporative cooling load — UC Riverside study',
              color: 'text-amber-400',
            },
            {
              val: 'Self-reported', label: 'WUE disclosure today',
              sub: 'No hardware-bound verification standard exists',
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
          className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-5 text-sm text-muted-foreground leading-relaxed"
        >
          <strong className="text-foreground">The gap FAM-WC closes: </strong>
          Every WUE improvement claim, every reclaimed water ratio, every cooling tower efficiency upgrade
          is currently a spreadsheet assertion — auditable annually, if at all. FAM-WC seals each
          operational cycle as a tamper-evident CRTA receipt whose provenance is grounded in PCM
          wear-epoch physics. Diverge from declared values and the chain breaks at the exact cycle —
          not at the next scheduled audit.
        </motion.div>
      </section>

      {/* ── 6 WC innovations ── */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
        <motion.div
          initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }} transition={{ duration: 0.5 }}
          className="mb-8"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/8 px-4 py-1.5 text-xs font-mono text-blue-400 mb-4">
            <Droplets className="w-3 h-3" /> FAM-WC · 6 new receipt types · GP-#126–#131 · preparing
          </div>
          <h2 className="text-2xl font-bold mb-2">Water Conservation Bridge Inventions</h2>
          <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
            Six new PCM receipt types extending existing FAM-X, FAM-T, and FAM-W chains with
            water-domain-specific provenance. Each bridges cooling telemetry data to a
            hardware-rooted compliance receipt.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {WC_INNOVATIONS.map((inv, i) => (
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

      {/* ── Live telemetry demo ── */}
      <WaterTelemetryDemo />

      {/* ── Compliance mapping ── */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
        <motion.div
          initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }} transition={{ duration: 0.5 }}
          className="mb-4"
        >
          <h2 className="text-2xl font-bold mb-2">Compliance Mapping</h2>
          <p className="text-sm text-muted-foreground">
            FAM-WC receipt types mapped to water-relevant standards and regulations.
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
          <h2 className="text-xl font-bold mb-2">How FAM-WC bridges existing chains</h2>
          <p className="text-sm text-muted-foreground max-w-2xl">
            Water conservation receipts are not standalone — they extend and bind into
            the existing <PcmRtos /> chain architecture so a single CAB bundle carries
            both the operational and water compliance evidence.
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

      {/* ── Federal / DARPA framing ── */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
        <motion.div
          initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="rounded-xl border border-border/40 bg-muted/8 p-6 grid grid-cols-1 md:grid-cols-2 gap-6"
        >
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-rose-500/30 bg-rose-500/8 px-3 py-1 text-xs font-mono text-rose-400 mb-4">
              DoD · DARPA · Federal Water Mandate
            </div>
            <h2 className="text-xl font-bold mb-2">Water as National Security</h2>
            <p className="text-xs text-muted-foreground leading-relaxed">
              DoD data centers supporting C2, ISR, and AI inference operate in resource-constrained
              environments where water supply is a mission-critical dependency. Executive Order 14057
              (Federal Sustainability) mandates measurable water reduction targets.
              FAM-WC provides the hardware-rooted receipt chain that turns "we reduced WUE by 18%"
              from a self-attestation into a verifiable fact — exactly the posture DARPA BAA
              environments require for trusted mission-system evidence.
            </p>
          </div>
          <div className="space-y-3">
            {[
              { label: 'EO 14057 compliance', val: 'WUE-CR receipt per period', color: 'text-rose-400' },
              { label: 'DoD water reduction target', val: 'HWN-BR nexus bridge', color: 'text-amber-400' },
              { label: 'Military base cooling', val: 'CWT-SR tower sync', color: 'text-blue-400' },
              { label: 'C2 data center water ops', val: 'EWT-CR evap chain', color: 'text-teal-400' },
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
            FAM-WC (GP-#126–#131) are <strong>preparing</strong> inventions — conceived, not yet filed.
            All cooling telemetry is browser-simulated (djb2 pseudo-hash; not WebCrypto, not real sensors).
            WUE figures and tower metrics are illustrative. The compliance mapping reflects published
            standard text as understood at authorship; it is not legal advice and has not been reviewed
            by EPA, ASHRAE, ISO, LEED, or any regulatory body.
            Figures cited (1.7 trillion gallons, 0.5 L/10 queries) are from published research and are
            used for framing only — not guaranteed as precise current values.
          </p>
        </div>
      </section>
    </div>
  );
}
