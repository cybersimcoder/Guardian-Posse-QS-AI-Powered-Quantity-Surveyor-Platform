// PcmBotRoi.tsx
// PCM^bot ROI Calculator
// What does cognitive state loss cost you per year?
// /pcm-bot-roi · GP-DOC-BOT-002 · 2026-07-13

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Header } from '@/components/Header';
import { Link } from 'wouter';
import { ArrowLeft, ArrowRight, Calculator, DollarSign, Clock, RefreshCw } from 'lucide-react';

const fade = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } };

// ── Robot profiles ─────────────────────────────────────────────────────────────
const PROFILES = [
  { id: 'humanoid',    label: 'Humanoid / Industrial Robot',    cyclesPerDay: 1,    retrainHrs: 8,   retrainCost: 2400,  liabilityMultiplier: 1.0, unit: 'robot' },
  { id: 'prosthetic',  label: 'Adaptive Prosthetic Limb',       cyclesPerDay: 1,    retrainHrs: 4,   retrainCost: 1200,  liabilityMultiplier: 3.0, unit: 'patient' },
  { id: 'surgical',    label: 'Surgical Robot',                 cyclesPerDay: 0.5,  retrainHrs: 0.5, retrainCost: 800,   liabilityMultiplier: 8.0, unit: 'OR unit' },
  { id: 'space',       label: 'Space / Orbital Robot (LEO)',    cyclesPerDay: 16,   retrainHrs: 0,   retrainCost: 50000, liabilityMultiplier: 0,   unit: 'mission' },
  { id: 'underwater',  label: 'Underwater ROV',                 cyclesPerDay: 2,    retrainHrs: 3,   retrainCost: 1500,  liabilityMultiplier: 2.0, unit: 'vehicle' },
];

function fmt(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000)     return `$${Math.round(n / 1000)}K`;
  return `$${Math.round(n)}`;
}
function fmtHrs(n: number): string {
  if (n >= 1000) return `${Math.round(n / 1000)}K hrs`;
  return `${Math.round(n)} hrs`;
}

export default function PcmBotRoi() {
  const [profileId, setProfileId]   = useState('humanoid');
  const [fleetSize, setFleetSize]   = useState(10);
  const [lossRate, setLossRate]     = useState(0.3);   // fraction of cycles that result in cognitive loss
  const [hourlyRate, setHourlyRate] = useState(150);   // $/hr for retraining labor
  const [pcmCostPerUnit, setPcmCostPerUnit] = useState(5000); // estimated PCM^bot integration cost

  const profile = PROFILES.find(p => p.id === profileId) ?? PROFILES[0];

  // ── Calculations ──────────────────────────────────────────────────────────
  const cyclesPerYearPerUnit = profile.cyclesPerDay * 365;
  const lossEventsPerYearPerUnit = cyclesPerYearPerUnit * lossRate;
  const lossEventsFleet = lossEventsPerYearPerUnit * fleetSize;

  const retrainHrsPerLoss = profile.retrainHrs;
  const retrainHrsFleetYear = lossEventsFleet * retrainHrsPerLoss;
  const retrainLaborCost = retrainHrsFleetYear * hourlyRate;
  const retrainDirectCost = lossEventsFleet * profile.retrainCost;

  const liabilityCostEstimate = profile.liabilityMultiplier > 0
    ? lossEventsFleet * 0.01 * profile.retrainCost * profile.liabilityMultiplier * 10
    : 0;

  const totalAnnualLoss = retrainLaborCost + retrainDirectCost + liabilityCostEstimate;

  const pcmTotalCost = fleetSize * pcmCostPerUnit;
  const paybackMonths = pcmTotalCost > 0 && totalAnnualLoss > 0
    ? Math.max(0.5, (pcmTotalCost / totalAnnualLoss) * 12)
    : 0;
  const fiveYearSavings = totalAnnualLoss * 5 - pcmTotalCost;

  const SliderRow = ({
    label, value, setValue, min, max, step, format,
  }: {
    label: string; value: number; setValue: (v: number) => void;
    min: number; max: number; step: number; format: (v: number) => string;
  }) => (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">{label}</label>
        <span className="font-mono text-xs text-lime-400">{format(value)}</span>
      </div>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={e => setValue(Number(e.target.value))}
        className="w-full h-1.5 bg-border rounded-full appearance-none cursor-pointer accent-lime-400"
      />
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <div className="max-w-5xl mx-auto px-6 pt-28 pb-24">

        {/* Back */}
        <Link href="/pcm-bot">
          <span className="inline-flex items-center gap-2 font-mono text-xs text-muted-foreground hover:text-foreground transition-colors mb-8 cursor-pointer">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to PCM<sup className="text-lime-400 text-[0.55em]">bot</sup> hub
          </span>
        </Link>

        {/* Masthead */}
        <motion.div initial="hidden" animate="show" variants={fade} className="mb-10">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Guardian Posse, LLC · GP-DOC-BOT-002</p>
              <h1 className="text-2xl font-bold mt-1 flex items-center gap-2">
                <Calculator className="w-5 h-5 text-lime-400" />
                PCM<sup className="text-lime-400 text-[0.5em]">bot</sup> ROI Calculator
              </h1>
              <p className="text-sm text-muted-foreground mt-1">
                Estimate the annual cost of cognitive state loss — and how quickly PCM<sup className="text-lime-400 text-[0.65em]">bot</sup> pays back.
              </p>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-widest border border-amber-500/40 text-amber-400 bg-amber-500/10 px-3 py-1.5 shrink-0">
              Illustrative · Not financial advice
            </span>
          </div>
        </motion.div>

        <div className="grid lg:grid-cols-5 gap-6">

          {/* Inputs — 2 cols */}
          <div className="lg:col-span-2 space-y-5">
            <div className="border border-border bg-card/20 p-5 space-y-4">
              <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">1. Robot type</p>
              <div className="space-y-1.5">
                {PROFILES.map(p => (
                  <button
                    key={p.id}
                    onClick={() => setProfileId(p.id)}
                    className={`w-full text-left font-mono text-[10px] px-3 py-2 border transition-all ${
                      profileId === p.id
                        ? 'border-lime-400/40 text-lime-400 bg-lime-400/5'
                        : 'border-border/50 text-muted-foreground hover:border-border hover:text-foreground'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="border border-border bg-card/20 p-5 space-y-5">
              <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">2. Fleet and loss parameters</p>
              <SliderRow label={`Fleet size (${profile.unit}s)`} value={fleetSize} setValue={setFleetSize} min={1} max={500} step={1} format={v => `${v}`} />
              <SliderRow label="Cognitive loss rate per cycle" value={lossRate} setValue={setLossRate} min={0.05} max={1} step={0.05} format={v => `${Math.round(v * 100)}%`} />
              <SliderRow label="Retraining labor ($/hr)" value={hourlyRate} setValue={setHourlyRate} min={50} max={500} step={10} format={v => `$${v}`} />
              <SliderRow label="PCM^bot integration cost / unit" value={pcmCostPerUnit} setValue={setPcmCostPerUnit} min={1000} max={100000} step={1000} format={v => fmt(v)} />
            </div>
          </div>

          {/* Results — 3 cols */}
          <div className="lg:col-span-3 space-y-4">

            {/* Annual loss breakdown */}
            <div className="border border-red-500/20 bg-red-500/5 p-5 space-y-4">
              <p className="font-mono text-[10px] uppercase tracking-widest text-red-400">Annual cognitive state loss cost</p>
              <div className="space-y-3">
                {[
                  { label: 'Loss events / year (fleet)',  value: Math.round(lossEventsFleet).toLocaleString(), suffix: 'events' },
                  { label: 'Retraining hours / year',     value: fmtHrs(retrainHrsFleetYear),                  suffix: '' },
                  { label: 'Retraining labor cost',       value: fmt(retrainLaborCost),                        suffix: '' },
                  { label: 'Direct retraining cost',      value: fmt(retrainDirectCost),                       suffix: '' },
                  ...(liabilityCostEstimate > 0 ? [{ label: 'Liability exposure estimate', value: fmt(liabilityCostEstimate), suffix: '†' }] : []),
                ].map(r => (
                  <div key={r.label} className="flex items-center justify-between border-b border-border/30 pb-2 last:border-0 last:pb-0">
                    <span className="font-mono text-[10px] text-muted-foreground">{r.label}</span>
                    <span className="font-mono text-sm text-red-400">{r.value} {r.suffix}</span>
                  </div>
                ))}
                <div className="flex items-center justify-between pt-2 border-t border-red-500/30">
                  <span className="font-mono text-[10px] font-semibold text-red-400 uppercase tracking-widest">Total annual loss</span>
                  <span className="font-mono text-xl font-bold text-red-400">{fmt(totalAnnualLoss)}</span>
                </div>
              </div>
            </div>

            {/* PCM^bot payback */}
            <div className="border border-lime-400/20 bg-lime-400/5 p-5 space-y-4">
              <p className="font-mono text-[10px] uppercase tracking-widest text-lime-400">PCM^bot payback analysis</p>
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: 'Total integration cost', value: fmt(pcmTotalCost), color: 'text-amber-400' },
                  { label: 'Payback period',          value: paybackMonths < 1 ? '<1 mo' : paybackMonths < 24 ? `${paybackMonths.toFixed(1)} mo` : `${(paybackMonths/12).toFixed(1)} yrs`, color: 'text-lime-400' },
                  { label: '5-year net savings',      value: fiveYearSavings > 0 ? fmt(fiveYearSavings) : '—', color: fiveYearSavings > 0 ? 'text-emerald-400' : 'text-muted-foreground' },
                ].map(m => (
                  <div key={m.label} className="border border-border/50 p-3 text-center">
                    <p className="font-mono text-[8px] uppercase tracking-widest text-muted-foreground mb-1">{m.label}</p>
                    <p className={`font-mono text-base font-bold ${m.color}`}>{m.value}</p>
                  </div>
                ))}
              </div>

              {/* Payback bar */}
              {paybackMonths > 0 && (
                <div className="space-y-1.5">
                  <div className="flex justify-between font-mono text-[9px] text-muted-foreground">
                    <span>Break-even at {paybackMonths.toFixed(1)} months</span>
                    <span>5-year horizon</span>
                  </div>
                  <div className="h-2 bg-border rounded-full overflow-hidden">
                    <div
                      className="h-full bg-lime-400 transition-all duration-500"
                      style={{ width: `${Math.min(100, (paybackMonths / 60) * 100)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Per-unit summary */}
            <div className="border border-border bg-card/20 p-4 grid grid-cols-2 gap-3">
              <div>
                <p className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">Annual loss per {profile.unit}</p>
                <p className="font-mono text-lg text-red-400 mt-0.5">{fmt(totalAnnualLoss / fleetSize)}</p>
              </div>
              <div>
                <p className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">Loss events per {profile.unit}/year</p>
                <p className="font-mono text-lg text-amber-400 mt-0.5">{Math.round(lossEventsPerYearPerUnit)}</p>
              </div>
              <div>
                <p className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">Power cycles / year per unit</p>
                <p className="font-mono text-lg text-foreground mt-0.5">{Math.round(cyclesPerYearPerUnit).toLocaleString()}</p>
              </div>
              <div>
                <p className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">PCM^bot cost per {profile.unit}</p>
                <p className="font-mono text-lg text-lime-400 mt-0.5">{fmt(pcmCostPerUnit)}</p>
              </div>
            </div>

            {/* Assumptions */}
            <div className="border border-border/40 p-4 space-y-2">
              <p className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">Model assumptions</p>
              <ul className="space-y-1 text-[9px] font-mono text-muted-foreground/60 leading-relaxed">
                <li>† Liability estimate = 10× direct cost × liability multiplier × 1% annual event rate. Illustrative only — not legal or actuarial advice.</li>
                <li>Direct retraining cost uses profile defaults. Adjust by substituting your own figures.</li>
                <li>PCM^bot integration cost is a rough order-of-magnitude estimate for firmware + receipt-chain integration. Actual cost depends on RTOS target and system complexity.</li>
                <li>All figures are illustrative. No warranty of accuracy. Consult your finance team for an actual business case.</li>
              </ul>
            </div>
          </div>
        </div>

        {/* CTAs */}
        <div className="flex flex-wrap gap-4 mt-8">
          <Link href="/pcm-humanoid-demo">
            <span className="inline-flex items-center gap-2 bg-lime-400 text-black font-bold font-mono uppercase tracking-widest text-xs px-6 py-3 cursor-pointer hover:bg-lime-300 transition-colors">
              Live Demo <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>
          <Link href="/pcm-bot">
            <span className="font-mono text-xs uppercase tracking-widest border border-border text-muted-foreground px-5 py-3 hover:text-foreground transition-colors cursor-pointer inline-block">
              Family Hub →
            </span>
          </Link>
          <Link href="/pcm-humanoid-spec">
            <span className="font-mono text-xs uppercase tracking-widest border border-border text-muted-foreground px-5 py-3 hover:text-foreground transition-colors cursor-pointer inline-block">
              Technical Spec →
            </span>
          </Link>
        </div>

        <p className="font-mono text-[10px] text-muted-foreground/40 mt-8 text-center">
          Guardian Posse, LLC · GP-DOC-BOT-002 · Illustrative · Not financial, legal, or actuarial advice · 2026
        </p>
      </div>
    </div>
  );
}
