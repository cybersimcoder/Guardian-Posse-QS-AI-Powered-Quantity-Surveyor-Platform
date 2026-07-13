// PcmCalculators.tsx
// NeurPac PCM Calculator Suite — 3 live interactive calculators
// 1. PCM Compaction Calculator — bandwidth savings, NeurPac ratio vs raw
// 2. PCM Wear Budget Calculator — deployment lifetime, epoch budget
// 3. PCM Compliance Cost Calculator — attestation overhead, CRTA storage, regulatory coverage

import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Header } from '@/components/Header';
import {
  Zap, Activity, ShieldCheck, Info,
  TrendingDown, Clock, Database, Scale,
} from 'lucide-react';

// ────────────────────────────────────────────────────────────────────────────
// Shared helpers
// ────────────────────────────────────────────────────────────────────────────
function fmtData(mb: number): string {
  if (mb >= 1_000_000) return `${(mb / 1_000_000).toFixed(2)} TB`;
  if (mb >= 1_000) return `${(mb / 1_000).toFixed(1)} GB`;
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${(mb * 1024).toFixed(0)} KB`;
}
function fmtMoney(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}k`;
  return `$${n.toFixed(2)}`;
}
function fmtNum(n: number): string {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return n.toLocaleString();
}

function Slider({ value, min, max, step, onChange, label, unit }:
  { value: number; min: number; max: number; step: number; onChange: (v: number) => void; label: string; unit: string }) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="space-y-2">
      <div className="flex justify-between items-center">
        <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground/70">{label}</label>
        <span className="text-xs font-mono font-bold text-primary">{value.toLocaleString()} {unit}</span>
      </div>
      <div className="relative h-2">
        <div className="absolute inset-0 rounded-full bg-border/50"/>
        <div className="absolute inset-y-0 left-0 rounded-full bg-primary/60" style={{ width:`${pct}%` }}/>
        <input type="range" min={min} max={max} step={step} value={value}
          onChange={e => onChange(Number(e.target.value))}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"/>
        <div className="absolute top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-primary border-2 border-background shadow pointer-events-none"
          style={{ left:`calc(${pct}% - 8px)` }}/>
      </div>
    </div>
  );
}

function StatCard({ label, value, sub, color = 'text-primary', accent = false }:
  { label: string; value: string; sub?: string; color?: string; accent?: boolean }) {
  return (
    <div className={`rounded-xl border p-5 ${accent ? 'border-primary/30 bg-primary/8' : 'border-border/40 bg-muted/4'}`}>
      <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60 mb-1">{label}</p>
      <p className={`font-mono text-xl font-bold ${color}`}>{value}</p>
      {sub && <p className="text-[10px] text-muted-foreground/60 mt-1">{sub}</p>}
    </div>
  );
}

function SelectButton<T extends string>({ options, value, onChange, colorFn }:
  { options: { id: T; label: string; sub?: string }[]; value: T; onChange: (v: T) => void; colorFn?: (id: T) => string }) {
  return (
    <div className="flex flex-col gap-2">
      {options.map(o => (
        <button key={o.id} onClick={() => onChange(o.id)}
          className={`text-left p-3 rounded-lg border text-xs transition-all ${
            value === o.id
              ? `border-primary/50 bg-primary/8 text-primary`
              : 'border-border/40 text-muted-foreground hover:border-primary/30'
          }`}>
          <span className={`font-mono font-bold ${value===o.id?(colorFn?.(o.id)||'text-primary'):'text-foreground/80'}`}>{o.label}</span>
          {o.sub && <span className="ml-2 text-muted-foreground/60 font-mono">{o.sub}</span>}
        </button>
      ))}
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// CALCULATOR 1 — PCM Compaction Calculator
// ────────────────────────────────────────────────────────────────────────────
type CodecMode = 'standard-pcm' | 'neurpac-basic' | 'neurpac-gcq' | 'neurpac-full';
type NetTier = 'satellite' | 'lte' | 'fiveg' | 'wifi';
type DataProfile = 'iot-sensor' | 'nuclear-telemetry' | 'embedded-video' | 'c2-command';

const CODEC_MODES: { id: CodecMode; label: string; sub: string; ratio: [number,number]; chainOverhead: number }[] = [
  { id:'standard-pcm',  label:'Standard PCM',       sub:'PCM-I×II only',          ratio:[8,12],   chainOverhead:0 },
  { id:'neurpac-basic', label:'NeurPac Basic',       sub:'PCM-I through IX',       ratio:[15,22],  chainOverhead:0.03 },
  { id:'neurpac-gcq',   label:'NeurPac + GCQ',       sub:'+ PCM-XV (GP-#234)',     ratio:[20,35],  chainOverhead:0.05 },
  { id:'neurpac-full',  label:'NeurPac Full Suite',  sub:'All PCMs + CRTA chain',  ratio:[22,40],  chainOverhead:0.08 },
];
const NET_TIERS: { id: NetTier; label: string; costPerMB: number; latencyMs: number }[] = [
  { id:'satellite', label:'Satellite / BLOS',    costPerMB:0.18, latencyMs:600 },
  { id:'lte',       label:'LTE / Cellular',      costPerMB:0.008,latencyMs:80 },
  { id:'fiveg',     label:'5G Private Network',  costPerMB:0.003,latencyMs:20 },
  { id:'wifi',      label:'Wi-Fi / Ethernet',    costPerMB:0.0002,latencyMs:5 },
];
const DATA_PROFILES: { id: DataProfile; label: string; payloadBytes: number; hz: number; note: string }[] = [
  { id:'iot-sensor',       label:'IoT Sensor Telemetry',    payloadBytes:48,    hz:1,    note:'48B @ 1 Hz — pressure/temp/vibration float32 × 12' },
  { id:'nuclear-telemetry',label:'Nuclear Instrument Bus',  payloadBytes:256,   hz:10,   note:'256B @ 10 Hz — control rod pos + flux + coolant' },
  { id:'embedded-video',   label:'Embedded Video Frame',    payloadBytes:65536, hz:0.1,  note:'64KB @ 0.1 Hz — compressed surveillance frame' },
  { id:'c2-command',       label:'C2 Command Channel',      payloadBytes:128,   hz:50,   note:'128B @ 50 Hz — NeurPac C2 session telemetry' },
];

function CompactionCalculator() {
  const [devices, setDevices] = useState(500);
  const [profileId, setProfileId] = useState<DataProfile>('iot-sensor');
  const [codecId, setCodecId] = useState<CodecMode>('neurpac-gcq');
  const [netId, setNetId] = useState<NetTier>('lte');

  const profile = DATA_PROFILES.find(d => d.id === profileId)!;
  const codec = CODEC_MODES.find(c => c.id === codecId)!;
  const net = NET_TIERS.find(n => n.id === netId)!;

  const res = useMemo(() => {
    const midRatio = (codec.ratio[0] + codec.ratio[1]) / 2;
    const effectiveRatio = midRatio * (1 - codec.chainOverhead);

    const rawBytesPerDevicePerDay = profile.payloadBytes * profile.hz * 86400;
    const rawMbPerDevicePerDay = rawBytesPerDevicePerDay / (1024 * 1024);
    const totalRawMbPerDay = rawMbPerDevicePerDay * devices;
    const totalCompactedMbPerDay = totalRawMbPerDay / effectiveRatio;

    const rawMbMonth = totalRawMbPerDay * 30;
    const compactedMbMonth = totalCompactedMbPerDay * 30;

    const rawCostMonth = rawMbMonth * net.costPerMB;
    const compactedCostMonth = compactedMbMonth * net.costPerMB;
    const savingsMonth = rawCostMonth - compactedCostMonth;
    const savingsYear = savingsMonth * 12;

    const bandwidthSaved = ((totalRawMbPerDay - totalCompactedMbPerDay) / totalRawMbPerDay) * 100;
    const latencyReduction = net.latencyMs * (1 - 1/effectiveRatio);

    const epochsPerDevicePerDay = profile.hz * 86400;
    const totalEpochsPerDay = epochsPerDevicePerDay * devices;

    return {
      effectiveRatio, totalRawMbPerDay, totalCompactedMbPerDay,
      rawMbMonth, compactedMbMonth, rawCostMonth, compactedCostMonth,
      savingsMonth, savingsYear, bandwidthSaved, latencyReduction, totalEpochsPerDay,
    };
  }, [devices, profile, codec, net]);

  return (
    <div className="grid lg:grid-cols-2 gap-8">
      {/* Inputs */}
      <div className="space-y-7">
        <Slider value={devices} min={10} max={100000} step={10}
          onChange={setDevices} label="Number of Devices" unit="devices"/>

        <div className="space-y-2">
          <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground/70">Data Profile</p>
          <SelectButton options={DATA_PROFILES.map(p => ({ id:p.id as DataProfile, label:p.label, sub:p.note }))}
            value={profileId} onChange={setProfileId}/>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground/70">Codec Mode</p>
          <SelectButton
            options={CODEC_MODES.map(c => ({ id:c.id as CodecMode, label:c.label, sub:`${c.ratio[0]}–${c.ratio[1]}× · ${c.sub}` }))}
            value={codecId} onChange={setCodecId}/>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground/70">Network / Backhaul</p>
          <SelectButton
            options={NET_TIERS.map(n => ({ id:n.id as NetTier, label:n.label, sub:`$${n.costPerMB}/MB · ${n.latencyMs}ms` }))}
            value={netId} onChange={setNetId}/>
        </div>

        <div className="rounded-lg border border-border/30 bg-muted/5 p-3 text-[11px] font-mono text-muted-foreground/60">
          <Info className="w-3.5 h-3.5 inline mr-1.5 text-primary/60"/>
          Compaction ratio midpoint used for cost math. {profile.note}. CRTA chain overhead {(codec.chainOverhead*100).toFixed(0)}%.
          Figures are mathematical estimates — production ratios are benchmarked per deployment.
        </div>
      </div>

      {/* Outputs */}
      <div className="space-y-4">
        {/* Hero savings */}
        <div className="rounded-xl border border-primary/30 bg-primary/6 p-7">
          <p className="text-[10px] font-mono uppercase tracking-[0.25em] text-primary/70 mb-1">Est. Annual Opex Savings</p>
          <p className="text-5xl font-black font-mono text-primary tracking-tight">{fmtMoney(res.savingsYear)}</p>
          <p className="text-xs font-mono text-muted-foreground/60 mt-2">{fmtMoney(res.savingsMonth)}/mo · {devices.toLocaleString()} devices · {net.label}</p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <StatCard label="Raw Bandwidth / day" value={fmtData(res.totalRawMbPerDay)} sub={fmtMoney(res.rawCostMonth)+'/mo raw'} />
          <StatCard label="Compacted / day" value={fmtData(res.totalCompactedMbPerDay)} sub={fmtMoney(res.compactedCostMonth)+'/mo compacted'} accent color="text-primary"/>
          <StatCard label="Effective Ratio" value={`${res.effectiveRatio.toFixed(1)}×`} sub={`${codec.ratio[0]}–${codec.ratio[1]}× range · chain adj.`} color="text-cyan-400"/>
          <StatCard label="Bandwidth Reclaimed" value={`${res.bandwidthSaved.toFixed(1)}%`} sub="vs uncompressed baseline" color="text-emerald-400"/>
          <StatCard label="Latency Reduction" value={`−${res.latencyReduction.toFixed(0)}ms`} sub={`from ${net.latencyMs}ms link budget`} color="text-violet-400"/>
          <StatCard label="PCM Epochs / day" value={fmtNum(res.totalEpochsPerDay)} sub="wear epochs across fleet" color="text-orange-400"/>
        </div>

        {/* Ratio bar */}
        <div className="rounded-xl border border-border/30 p-4">
          <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60 mb-3">Compaction Breakdown</p>
          <div className="h-6 rounded-full overflow-hidden flex">
            <div className="bg-primary/70 flex items-center justify-center text-[10px] font-mono text-background font-bold transition-all duration-500"
              style={{ width:`${Math.min(100/res.effectiveRatio*100,100).toFixed(1)}%` }}>
              {(100/res.effectiveRatio).toFixed(1)}%
            </div>
            <div className="bg-border/20 flex items-center justify-center text-[10px] font-mono text-muted-foreground/70 flex-1">
              {(100-100/res.effectiveRatio).toFixed(1)}% saved
            </div>
          </div>
          <div className="flex justify-between text-[10px] font-mono text-muted-foreground/50 mt-1">
            <span>Compacted wire size</span><span>Eliminated bandwidth</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// CALCULATOR 2 — PCM Wear Budget Calculator
// ────────────────────────────────────────────────────────────────────────────
type WearTolerance = 'conservative' | 'standard' | 'aggressive';
type PcmTier = 'pcm-i-ii' | 'pcm-ix-gcq' | 'pcm-full';

const WEAR_TOLERANCES: { id: WearTolerance; label: string; sub: string; safetyFactor: number }[] = [
  { id:'conservative', label:'Conservative (90/10)',  sub:'10% margin reserved', safetyFactor:0.9 },
  { id:'standard',     label:'Standard (95/5)',       sub:'5% margin reserved',  safetyFactor:0.95 },
  { id:'aggressive',   label:'Aggressive (99/1)',     sub:'1% margin reserved',  safetyFactor:0.99 },
];
const PCM_TIERS: { id: PcmTier; label: string; sub: string; ratedEpochs: number }[] = [
  { id:'pcm-i-ii',   label:'PCM-I×II Standard',   sub:'8–12× compression',  ratedEpochs:1e8 },
  { id:'pcm-ix-gcq', label:'PCM-IX + GCQ (PCM-XV)',sub:'20–35× compression', ratedEpochs:5e8 },
  { id:'pcm-full',   label:'Full NeurPac Suite',   sub:'All PCMs + CRTA',    ratedEpochs:1e9 },
];

function WearBudgetCalculator() {
  const [lifetimeYears, setLifetimeYears] = useState(7);
  const [hz, setHz] = useState(10);
  const [deviceCount, setDeviceCount] = useState(100);
  const [toleranceId, setToleranceId] = useState<WearTolerance>('standard');
  const [tierId, setTierId] = useState<PcmTier>('pcm-ix-gcq');

  const tolerance = WEAR_TOLERANCES.find(t => t.id === toleranceId)!;
  const tier = PCM_TIERS.find(t => t.id === tierId)!;

  const res = useMemo(() => {
    const totalSeconds = lifetimeYears * 365.25 * 86400;
    const epochsPerDeviceLifetime = hz * totalSeconds;
    const safeEpochs = tier.ratedEpochs * tolerance.safetyFactor;

    const epochsPerDay = hz * 86400;
    const daysCapacity = safeEpochs / epochsPerDay;
    const yearsCapacity = daysCapacity / 365.25;

    const fleetEpochsPerDay = epochsPerDay * deviceCount;
    const headroom = yearsCapacity - lifetimeYears;
    const capacityUsedPct = (lifetimeYears / yearsCapacity) * 100;

    const ratedOk = epochsPerDeviceLifetime <= safeEpochs;

    // Codebook evolution rate
    const evolutionsPerDay = epochsPerDay; // 1 evolution = 1 epoch
    const codebookLifetimeDays = safeEpochs / evolutionsPerDay;

    return {
      epochsPerDeviceLifetime, safeEpochs, epochsPerDay, daysCapacity,
      yearsCapacity, fleetEpochsPerDay, headroom, capacityUsedPct,
      ratedOk, codebookLifetimeDays,
    };
  }, [lifetimeYears, hz, deviceCount, toleranceId, tierId]);

  const headroomColor = res.headroom > 3 ? 'text-emerald-400' : res.headroom > 0 ? 'text-amber-400' : 'text-red-400 font-bold';
  const usedColor = res.capacityUsedPct < 70 ? 'text-emerald-400' : res.capacityUsedPct < 90 ? 'text-amber-400' : 'text-red-400';

  return (
    <div className="grid lg:grid-cols-2 gap-8">
      <div className="space-y-7">
        <Slider value={lifetimeYears} min={1} max={30} step={1} onChange={setLifetimeYears} label="Target Deployment Lifetime" unit="years"/>
        <Slider value={hz} min={1} max={1000} step={1} onChange={setHz} label="Chain Epoch Rate" unit="Hz"/>
        <Slider value={deviceCount} min={1} max={10000} step={1} onChange={setDeviceCount} label="Device Count" unit="devices"/>

        <div className="space-y-2">
          <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground/70">PCM Tier</p>
          <SelectButton options={PCM_TIERS.map(t => ({ id:t.id as PcmTier, label:t.label, sub:`${fmtNum(t.ratedEpochs)} rated epochs · ${t.sub}` }))}
            value={tierId} onChange={setTierId}/>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground/70">Wear Tolerance</p>
          <SelectButton options={WEAR_TOLERANCES.map(t => ({ id:t.id as WearTolerance, label:t.label, sub:t.sub }))}
            value={toleranceId} onChange={setToleranceId}/>
        </div>

        <div className="rounded-lg border border-border/30 bg-muted/5 p-3 text-[11px] font-mono text-muted-foreground/60">
          <Info className="w-3.5 h-3.5 inline mr-1.5 text-primary/60"/>
          Rated epoch count is a design parameter of the PCM tier — analogous to NVM endurance cycles.
          Each epoch = one codebook evolution cycle. Real deployment endurance validated per hardware.
        </div>
      </div>

      <div className="space-y-4">
        {/* Status hero */}
        <div className={`rounded-xl border p-7 ${res.ratedOk ? 'border-emerald-500/30 bg-emerald-500/6' : 'border-red-500/30 bg-red-500/6'}`}>
          <p className="text-[10px] font-mono uppercase tracking-[0.25em] text-muted-foreground/60 mb-1">Deployment Verdict</p>
          <p className={`text-4xl font-black font-mono tracking-tight ${res.ratedOk ? 'text-emerald-400' : 'text-red-400'}`}>
            {res.ratedOk ? '✓ WITHIN BUDGET' : '✗ OVER BUDGET'}
          </p>
          <p className="text-xs font-mono text-muted-foreground/60 mt-2">
            {fmtNum(res.epochsPerDeviceLifetime)} epochs needed · {fmtNum(res.safeEpochs)} safe budget
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <StatCard label="Capacity at Target Life" value={`${res.capacityUsedPct.toFixed(1)}%`} sub="of safe epoch budget used" color={usedColor}/>
          <StatCard label="Headroom" value={`${res.headroom > 0 ? '+' : ''}${res.headroom.toFixed(1)} yrs`} sub="beyond target lifetime" color={headroomColor}/>
          <StatCard label="Chain Capacity" value={`${res.yearsCapacity.toFixed(1)} yrs`} sub={`at ${hz} Hz · ${tolerance.label}`} color="text-cyan-400"/>
          <StatCard label="Fleet Epochs / day" value={fmtNum(res.fleetEpochsPerDay)} sub={`${deviceCount.toLocaleString()} devices`} color="text-violet-400"/>
          <StatCard label="Codebook Lifetime" value={`${(res.codebookLifetimeDays/365.25).toFixed(1)} yrs`} sub="single-device codebook" color="text-orange-400"/>
          <StatCard label="Safe Epoch Budget" value={fmtNum(res.safeEpochs)} sub={`${(tolerance.safetyFactor*100).toFixed(0)}% of rated ${fmtNum(tier.ratedEpochs)}`} color="text-primary" accent/>
        </div>

        {/* Epoch budget bar */}
        <div className="rounded-xl border border-border/30 p-4">
          <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60 mb-3">Epoch Budget Utilization</p>
          <div className="h-6 rounded-full overflow-hidden flex bg-border/20">
            <div className={`flex items-center justify-center text-[10px] font-mono text-background font-bold transition-all duration-500 ${
              res.capacityUsedPct < 70 ? 'bg-emerald-400/80' : res.capacityUsedPct < 90 ? 'bg-amber-400/80' : 'bg-red-400/80'
            }`} style={{ width:`${Math.min(res.capacityUsedPct, 100)}%` }}>
              {res.capacityUsedPct.toFixed(0)}%
            </div>
          </div>
          <div className="flex justify-between text-[10px] font-mono text-muted-foreground/50 mt-1">
            <span>Target lifetime epochs</span><span>Remaining budget</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// CALCULATOR 3 — PCM Compliance Cost Calculator
// ────────────────────────────────────────────────────────────────────────────
type RegFramework = 'eu-ai-act' | 'fcra-ecoa' | 'fda-samd' | 'omb-m2410' | 'all';
type ReceiptStore = 'memory' | 'postgres' | 's3';

const REG_FRAMEWORKS: { id: RegFramework; label: string; sub: string; coverageByFamily: Record<string,number> }[] = [
  { id:'eu-ai-act',  label:'EU AI Act',       sub:'Articles 13,72,73,86',
    coverageByFamily:{ AIG:0.95, TDP:0.90, MDS:0.95, AEX:0.85, ARI:0.90, APV:0.80 } },
  { id:'fcra-ecoa',  label:'FCRA / ECOA',     sub:'§615 Adverse Action · Reg B',
    coverageByFamily:{ AIG:0.30, TDP:0.10, MDS:0.20, AEX:0.95, ARI:0.10, APV:0.30 } },
  { id:'fda-samd',   label:'FDA AI/ML SaMD',  sub:'PCCP · Post-market · MDR',
    coverageByFamily:{ AIG:0.70, TDP:0.60, MDS:0.95, AEX:0.20, ARI:0.95, APV:0.50 } },
  { id:'omb-m2410',  label:'OMB M-24-10',     sub:'Federal AI Governance',
    coverageByFamily:{ AIG:0.80, TDP:0.60, MDS:0.70, AEX:0.50, ARI:0.60, APV:0.95 } },
  { id:'all',        label:'All Frameworks',  sub:'Comprehensive coverage',
    coverageByFamily:{ AIG:0.97, TDP:0.95, MDS:0.97, AEX:0.97, ARI:0.97, APV:0.97 } },
];
const RECEIPT_STORES: { id: ReceiptStore; label: string; sub: string; costPerGbMonth: number; bytesOverhead: number; latencyMs: number }[] = [
  { id:'memory',   label:'In-Memory Cache',  sub:'Redis / RAM · ephemeral',  costPerGbMonth:0.10, bytesOverhead:0,   latencyMs:0.5 },
  { id:'postgres', label:'PostgreSQL Row',   sub:'Durable · queryable',      costPerGbMonth:0.23, bytesOverhead:100, latencyMs:5 },
  { id:'s3',       label:'Object Storage',   sub:'S3 · archival · compliant',costPerGbMonth:0.023,bytesOverhead:0,   latencyMs:12 },
];
const CHAIN_FAMILIES = ['AIG','TDP','MDS','AEX','ARI','APV'] as const;
const FAMILY_COLORS: Record<string,string> = {
  AIG:'text-violet-400', TDP:'text-cyan-400', MDS:'text-rose-400',
  AEX:'text-pink-400', ARI:'text-orange-400', APV:'text-indigo-400',
};
const FAMILY_RECEIPT_SIZES: Record<string,number> = {
  AIG:320, TDP:480, MDS:360, AEX:420, ARI:400, APV:440,
};
// Avg regulatory audit cost avoidance per incident (USD)
const AUDIT_COST_PER_INCIDENT: Record<string,number> = {
  AIG:250_000, TDP:180_000, MDS:320_000, AEX:450_000, ARI:800_000, APV:1_200_000,
};

function ComplianceCalculator() {
  const [decisionsPerDay, setDecisionsPerDay] = useState(10_000);
  const [frameworkId, setFrameworkId] = useState<RegFramework>('eu-ai-act');
  const [storeId, setStoreId] = useState<ReceiptStore>('postgres');
  const [enabledFamilies, setEnabledFamilies] = useState<Set<string>>(new Set(['AIG','MDS','AEX']));

  const framework = REG_FRAMEWORKS.find(f => f.id === frameworkId)!;
  const store = RECEIPT_STORES.find(s => s.id === storeId)!;

  const toggle = (f: string) => setEnabledFamilies(prev => {
    const next = new Set(prev);
    next.has(f) ? next.delete(f) : next.add(f);
    return next;
  });

  const res = useMemo(() => {
    const activeFamilies = CHAIN_FAMILIES.filter(f => enabledFamilies.has(f));

    // Receipt size per decision
    const bytesPerReceipt = activeFamilies.reduce((sum, f) => sum + FAMILY_RECEIPT_SIZES[f] + store.bytesOverhead, 0);
    const attestationLatencyMs = activeFamilies.length * store.latencyMs + activeFamilies.length * 0.8; // 0.8ms crypto/receipt
    const attestationOverheadMs = attestationLatencyMs;

    // Storage
    const bytesPerDay = bytesPerReceipt * decisionsPerDay;
    const gbPerDay = bytesPerDay / (1024 ** 3);
    const gbPerMonth = gbPerDay * 30;
    const storageCostPerMonth = gbPerMonth * store.costPerGbMonth;
    const storageCostPerYear = storageCostPerMonth * 12;

    // Coverage score
    const coverageScore = activeFamilies.length === 0 ? 0
      : activeFamilies.reduce((sum, f) => sum + (framework.coverageByFamily[f] ?? 0), 0) / activeFamilies.length;

    // Audit cost avoidance
    const avgAvoidancePerIncident = activeFamilies.reduce((sum, f) => sum + (AUDIT_COST_PER_INCIDENT[f] ?? 0), 0)
      / Math.max(activeFamilies.length, 1);
    const incidentsPerYear = Math.max(1, decisionsPerDay / 100_000); // 1 incident per 100M decisions
    const avoidancePerYear = avgAvoidancePerIncident * incidentsPerYear;

    // Break-even (storage cost vs avoidance)
    const netBenefit = avoidancePerYear - storageCostPerYear;

    return {
      activeFamilies, bytesPerReceipt, attestationOverheadMs,
      bytesPerDay, gbPerDay, gbPerMonth, storageCostPerMonth, storageCostPerYear,
      coverageScore, avoidancePerYear, netBenefit,
    };
  }, [decisionsPerDay, frameworkId, storeId, enabledFamilies, framework, store]);

  const coverageColor = res.coverageScore > 0.8 ? 'text-emerald-400' : res.coverageScore > 0.5 ? 'text-amber-400' : 'text-red-400';

  return (
    <div className="grid lg:grid-cols-2 gap-8">
      <div className="space-y-7">
        <Slider value={decisionsPerDay} min={100} max={10_000_000} step={100}
          onChange={setDecisionsPerDay} label="AI Decisions / Day" unit="decisions"/>

        <div className="space-y-3">
          <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground/70">Chain Families Active</p>
          <div className="grid grid-cols-3 gap-2">
            {CHAIN_FAMILIES.map(f => (
              <button key={f} onClick={() => toggle(f)}
                className={`rounded-lg border py-2.5 text-xs font-mono font-bold transition-all ${
                  enabledFamilies.has(f)
                    ? `border-primary/40 bg-primary/8 ${FAMILY_COLORS[f]}`
                    : 'border-border/30 text-muted-foreground/50 hover:border-border/60'
                }`}>
                FAM-{f}
              </button>
            ))}
          </div>
          <p className="text-[10px] font-mono text-muted-foreground/50">
            {FAMILY_RECEIPT_SIZES[res.activeFamilies[0] ?? 'AIG']}–{FAMILY_RECEIPT_SIZES['APV']}B per receipt · {res.activeFamilies.length} families active
          </p>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground/70">Regulatory Framework</p>
          <SelectButton options={REG_FRAMEWORKS.map(f => ({ id:f.id as RegFramework, label:f.label, sub:f.sub }))}
            value={frameworkId} onChange={setFrameworkId}/>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground/70">Receipt Store</p>
          <SelectButton options={RECEIPT_STORES.map(s => ({ id:s.id as ReceiptStore, label:s.label, sub:`$${s.costPerGbMonth}/GB/mo · ${s.latencyMs}ms` }))}
            value={storeId} onChange={setStoreId}/>
        </div>

        <div className="rounded-lg border border-border/30 bg-muted/5 p-3 text-[11px] font-mono text-muted-foreground/60">
          <Info className="w-3.5 h-3.5 inline mr-1.5 text-primary/60"/>
          Receipt sizes: AIG={FAMILY_RECEIPT_SIZES['AIG']}B, TDP={FAMILY_RECEIPT_SIZES['TDP']}B, MDS={FAMILY_RECEIPT_SIZES['MDS']}B,
          AEX={FAMILY_RECEIPT_SIZES['AEX']}B, ARI={FAMILY_RECEIPT_SIZES['ARI']}B, APV={FAMILY_RECEIPT_SIZES['APV']}B.
          Audit cost avoidance is illustrative (regulatory enforcement cost per incident, not a guarantee).
        </div>
      </div>

      <div className="space-y-4">
        {/* Net benefit hero */}
        <div className={`rounded-xl border p-7 ${res.netBenefit > 0 ? 'border-emerald-500/30 bg-emerald-500/6' : 'border-amber-500/30 bg-amber-500/6'}`}>
          <p className="text-[10px] font-mono uppercase tracking-[0.25em] text-muted-foreground/60 mb-1">Est. Net Benefit / Year</p>
          <p className={`text-4xl font-black font-mono tracking-tight ${res.netBenefit > 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
            {res.netBenefit > 0 ? '+' : ''}{fmtMoney(res.netBenefit)}
          </p>
          <p className="text-xs font-mono text-muted-foreground/60 mt-2">
            Avoidance {fmtMoney(res.avoidancePerYear)} − storage {fmtMoney(res.storageCostPerYear)}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <StatCard label="Coverage Score" value={`${(res.coverageScore * 100).toFixed(0)}%`} sub={`${framework.label} · ${res.activeFamilies.length} families`} color={coverageColor}/>
          <StatCard label="Attestation Overhead" value={`${res.attestationOverheadMs.toFixed(1)}ms`} sub="per decision · crypto + store" color="text-cyan-400"/>
          <StatCard label="Storage / Month" value={fmtMoney(res.storageCostPerMonth)} sub={`${res.gbPerMonth.toFixed(2)} GB · ${store.label}`} color="text-orange-400"/>
          <StatCard label="Receipt Size / Decision" value={`${res.bytesPerReceipt} B`} sub={`${res.activeFamilies.length} families · ${store.label}`} color="text-violet-400"/>
          <StatCard label="Audit Avoidance / yr" value={fmtMoney(res.avoidancePerYear)} sub="illustrative — regulatory enforcement" color="text-emerald-400" accent/>
          <StatCard label="Chain Storage / Day" value={fmtData(res.gbPerDay * 1024)} sub={`${decisionsPerDay.toLocaleString()} decisions`} color="text-primary"/>
        </div>

        {/* Coverage breakdown */}
        <div className="rounded-xl border border-border/30 p-4">
          <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60 mb-3">Coverage by Family — {framework.label}</p>
          <div className="space-y-2">
            {CHAIN_FAMILIES.map(f => {
              const coverage = framework.coverageByFamily[f] ?? 0;
              const active = enabledFamilies.has(f);
              return (
                <div key={f} className="flex items-center gap-3">
                  <span className={`text-[10px] font-mono w-12 shrink-0 ${active ? FAMILY_COLORS[f] : 'text-muted-foreground/30'}`}>
                    FAM-{f}
                  </span>
                  <div className="flex-1 h-2 rounded-full bg-border/30 overflow-hidden">
                    <div className={`h-full rounded-full transition-all duration-500 ${active ? 'bg-primary/60' : 'bg-border/40'}`}
                      style={{ width:`${active ? coverage * 100 : 0}%` }}/>
                  </div>
                  <span className={`text-[10px] font-mono w-10 text-right shrink-0 ${active ? '' : 'text-muted-foreground/30'}`}>
                    {active ? `${(coverage*100).toFixed(0)}%` : '—'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// Page shell
// ────────────────────────────────────────────────────────────────────────────
const TABS = [
  { id:'compaction', label:'PCM Compaction', icon:<TrendingDown className="w-4 h-4"/>,  color:'text-primary', desc:'Bandwidth savings · NeurPac ratio vs raw · latency reduction · annual opex savings' },
  { id:'wear',       label:'Wear Budget',    icon:<Clock className="w-4 h-4"/>,          color:'text-cyan-400', desc:'Deployment lifetime · codebook epoch capacity · PCM tier selection' },
  { id:'compliance', label:'Compliance Cost',icon:<ShieldCheck className="w-4 h-4"/>,    color:'text-violet-400', desc:'CRTA receipt storage · attestation overhead · regulatory coverage score' },
] as const;
type Tab = typeof TABS[number]['id'];

const HONESTY: Record<Tab,string> = {
  compaction: 'Compaction ratios are mathematical estimates from published NeurPac benchmarks and are pending independent third-party validation per deployment. CRTA chain overhead percentages are design targets. Production ratios are calibrated per device type and data profile. Network tariffs are illustrative benchmarks from published operator pricing.',
  wear: 'Rated epoch counts are design parameters of the PCM tier — analogous to NVM endurance specifications. Real deployment wear endurance depends on operating temperature, duty cycle, and hardware substrate. This calculator does not replace a hardware wear-life analysis for safety-critical deployments.',
  compliance: 'Regulatory coverage scores express the fraction of framework requirements addressable by the selected chain families — they are not legal opinions and do not constitute regulatory approval. Audit cost avoidance figures are illustrative estimates of regulatory enforcement costs per public incident, not a guarantee of cost avoidance. Receipt sizes are design targets; production sizes vary by chain parameters.',
};

export default function PcmCalculators() {
  const [tab, setTab] = useState<Tab>('compaction');

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      {/* Hero */}
      <section className="border-b border-border/30 pt-20 pb-12 bg-gradient-to-b from-primary/3 to-transparent">
        <div className="max-w-5xl mx-auto px-6">
          <motion.div initial={{ opacity:0, y:16 }} animate={{ opacity:1, y:0 }} transition={{ duration:0.4 }}>
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/8 px-4 py-1.5 text-xs font-mono text-primary mb-6">
              <Zap className="w-3 h-3"/>NeurPac PCM Calculator Suite · 3 live calculators
            </div>
            <h1 className="text-5xl sm:text-6xl font-black tracking-tight mb-4 leading-none">
              PCM <span className="text-primary">Calculators</span>
            </h1>
            <p className="text-base font-mono text-muted-foreground/70 mb-2">
              Compaction · Wear Budget · Compliance Cost — all live, all technically grounded
            </p>
            <p className="text-sm text-muted-foreground/60 max-w-2xl">
              Estimate bandwidth savings from NeurPac compaction, validate PCM epoch budgets against target deployment lifetimes, and calculate CRTA chain attestation overhead and regulatory coverage for your specific AI decision volume.
            </p>
          </motion.div>
        </div>
      </section>

      {/* Tab switcher */}
      <div className="sticky top-0 z-20 border-b border-border/40 bg-background/95 backdrop-blur">
        <div className="max-w-5xl mx-auto px-6">
          <div className="flex gap-1 py-3">
            {TABS.map(t => (
              <button key={t.id} onClick={() => setTab(t.id)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-mono font-bold transition-all ${
                  tab === t.id
                    ? `bg-primary/10 border border-primary/30 ${t.color}`
                    : 'text-muted-foreground/60 hover:text-foreground'
                }`}>
                {t.icon}{t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Calculator body */}
      <div className="max-w-5xl mx-auto px-6 py-10">
        {TABS.map(t => (
          t.id === tab && (
            <motion.div key={t.id} initial={{ opacity:0, y:8 }} animate={{ opacity:1, y:0 }} transition={{ duration:0.25 }}>
              <div className="mb-7">
                <div className="flex items-center gap-2 mb-1">
                  <span className={t.color}>{t.icon}</span>
                  <h2 className="text-xl font-bold">{t.label} Calculator</h2>
                </div>
                <p className="text-xs font-mono text-muted-foreground/60">{t.desc}</p>
              </div>
              {t.id === 'compaction'  && <CompactionCalculator/>}
              {t.id === 'wear'        && <WearBudgetCalculator/>}
              {t.id === 'compliance'  && <ComplianceCalculator/>}
            </motion.div>
          )
        ))}
      </div>

      {/* Honesty footer */}
      <div className="max-w-5xl mx-auto px-6 pb-16">
        <div className="rounded-xl border border-amber-500/25 bg-amber-500/4 p-5">
          <p className="text-xs font-bold text-amber-400 uppercase tracking-widest mb-2">Honesty boundary — {TABS.find(t=>t.id===tab)?.label}</p>
          <p className="text-xs text-muted-foreground/70 leading-relaxed">{HONESTY[tab]}</p>
        </div>
      </div>
    </div>
  );
}
