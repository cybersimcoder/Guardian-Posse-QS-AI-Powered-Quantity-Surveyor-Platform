// AtoRoiCalculator.tsx
// FAM-RI — Regulatory Cost Intelligence
// GP-#581–#584  ·  PCM-CCCCLXVIII–CCCCLXXI

import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  DollarSign, Clock, Users, BarChart3,
  CheckCircle2, ArrowRight, TrendingDown,
  TrendingUp, Package, FileText, ShieldCheck,
  AlertCircle, Layers,
} from 'lucide-react';

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmt$(n: number) {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000)    return `$${(n / 1_000).toFixed(0)}K`;
  return `$${n.toFixed(0)}`;
}
function fmtN(n: number) {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}K` : `${n.toFixed(0)}`;
}

const fade = { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { duration: 0.35 } } };

// ── Slider ────────────────────────────────────────────────────────────────────

interface SliderProps {
  label: string; sub?: string; value: number;
  min: number; max: number; step: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
  color?: string;
}
function Slider({ label, sub, value, min, max, step, format, onChange, color = 'accent-violet-500' }: SliderProps) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between">
        <div>
          <p className="text-xs font-semibold text-foreground/80">{label}</p>
          {sub && <p className="text-[13px] font-mono text-muted-foreground/40">{sub}</p>}
        </div>
        <span className="text-sm font-bold text-foreground">{format(value)}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(Number(e.target.value))}
        className={`w-full h-1.5 rounded-full appearance-none bg-muted/30 cursor-pointer ${color}`}
        style={{ backgroundImage: `linear-gradient(to right, hsl(var(--violet-500,265,100%,60%)) 0%, hsl(var(--violet-500,265,100%,60%)) ${pct}%, transparent ${pct}%)` }}
      />
      <div className="flex justify-between text-[8px] font-mono text-muted-foreground/30">
        <span>{format(min)}</span><span>{format(max)}</span>
      </div>
    </div>
  );
}

// ── Computation ───────────────────────────────────────────────────────────────

interface Inputs {
  systems:      number;   // ATO boundaries
  issoRate:     number;   // $/hr
  sspHours:     number;   // hours per SSP
  assessorRate: number;   // $/day
  assessorDays: number;   // days per SAR
  poamHours:    number;   // hours/month POAM management
  reCycles:     number;   // re-authorization cycles/year
  platformFee:  number;   // $/system/year platform cost
}

interface Results {
  sspCostPerSystem:     number;
  sapSarCostPerSystem:  number;
  poamCostPerSystem:    number;
  reCostPerSystem:      number;
  manualTotalPerSystem: number;
  manualTotal:          number;
  platformTotal:        number;
  annualSavings:        number;
  roi:                  number;   // %
  paybackMonths:        number;
  fteSaved:             number;   // hours/year
  threeYearSavings:     number;
}

function compute(inp: Inputs): Results {
  const sspCostPerSystem     = inp.sspHours * inp.issoRate;
  const sapSarCostPerSystem  = inp.assessorDays * inp.assessorRate;
  const poamCostPerSystem    = inp.poamHours * 12 * inp.issoRate;
  const reCostPerSystem      = inp.reCycles * (inp.sspHours * 0.6) * inp.issoRate;
  const manualTotalPerSystem = sspCostPerSystem + sapSarCostPerSystem + poamCostPerSystem + reCostPerSystem;
  const manualTotal          = manualTotalPerSystem * inp.systems;
  const platformTotal        = inp.platformFee * inp.systems;
  const annualSavings        = manualTotal - platformTotal;
  const roi                  = platformTotal > 0 ? (annualSavings / platformTotal) * 100 : 0;
  const paybackMonths        = annualSavings > 0 ? (platformTotal / (annualSavings / 12)) : 0;
  const fteSaved             = (inp.sspHours + inp.poamHours * 12 + inp.reCycles * inp.sspHours * 0.6) * inp.systems;
  const threeYearSavings     = annualSavings * 3;
  return { sspCostPerSystem, sapSarCostPerSystem, poamCostPerSystem, reCostPerSystem,
           manualTotalPerSystem, manualTotal, platformTotal, annualSavings, roi,
           paybackMonths, fteSaved, threeYearSavings };
}

// ── Inventions ────────────────────────────────────────────────────────────────

const FAM_RI = [
  {
    gp: 'GP-#581', code: 'RI-CC-CR', pcm: 'PCM-CCCCLXVIII',
    title: 'Compliance Cost Intelligence Receipt',
    standard: 'OMB A-130 · OMB M-22-09 · FISMA efficiency mandates · FAR 15.305',
    desc: 'Seals actual staff hours, assessor days, and document pages displaced by chain automation per epoch. Cost displacement is chain-verifiable — procurement officers and IG auditors accept the receipt without trusting a vendor estimate.',
    color: 'text-violet-400', border: 'border-violet-500/30', bg: 'bg-violet-500/5',
    icon: <DollarSign className="w-4 h-4" />,
  },
  {
    gp: 'GP-#582', code: 'RI-ROI-CR', pcm: 'PCM-CCCCLXIX',
    title: 'Chain-Proven ROI Evidence Receipt',
    standard: 'FAR 15.305 · OMB A-131 (cost-benefit analysis) · NIST SP 800-55',
    desc: 'Binds an ROI calculation to chain evidence — numerator (cost displaced, by RI-CC-CR) and denominator (platform cost, by deployment receipts) are both receipted. ROI is reproducible and auditable. Can be submitted as a contract deliverable.',
    color: 'text-cyan-400', border: 'border-cyan-500/30', bg: 'bg-cyan-500/5',
    icon: <TrendingUp className="w-4 h-4" />,
  },
  {
    gp: 'GP-#583', code: 'RI-BD-CR', pcm: 'PCM-CCCCLXX',
    title: 'Budget Displacement Evidence Receipt',
    standard: 'DoD FMR Vol. 3 · OMB Circular A-11 · 10 USC § 2808 (reprogramming)',
    desc: 'Documents budget displacement by appropriation color (O&M FTE, contract labor, other direct costs) per fiscal period. Provides evidentiary basis for comptroller reprogramming actions under DoD FMR.',
    color: 'text-orange-400', border: 'border-orange-500/30', bg: 'bg-orange-500/5',
    icon: <BarChart3 className="w-4 h-4" />,
  },
  {
    gp: 'GP-#584', code: 'RI-LE-CR', pcm: 'PCM-CCCCLXXI',
    title: 'Lead-to-Evidence Binding Receipt',
    standard: 'FAR 15.305 (evaluation factors) · FAR 42.1503 (past performance) · DFARS 215.305',
    desc: 'Maps a vendor capability claim (e.g., "ATO in 4 weeks") to chain receipts that support it. Contracting officers verify claims without vendor assistance. Supports both technical proposals and past performance submissions.',
    color: 'text-emerald-400', border: 'border-emerald-500/30', bg: 'bg-emerald-500/5',
    icon: <CheckCircle2 className="w-4 h-4" />,
  },
  // ── FAM-RI Extension · GP-#733 ────────────────────────────────────────────────
  {
    gp: 'GP-#733', code: 'SCAE', pcm: 'PCM-DCXX',
    title: 'Supply Chain ATO Extension Receipt',
    standard: 'NIST SP 800-161 (C-SCRM) · NIST SP 800-53 SR-3 · EO 14028 §4(d) (SBOM) · CMMC L2 SR.L2-3.14.1',
    desc: 'Seals each SBOM change touching an active ATO boundary — componentHash, controlsAffected[], newPoamItems, estimatedRemediationCost. SCAE feeds RI-CC-CR (cost tracking) and CA-SC-CR (control re-mapping) automatically. Every supply chain event becomes a governance event with a receipted POAM item and cost estimate — no human triage required.',
    color: 'text-rose-400', border: 'border-rose-500/30', bg: 'bg-rose-500/5',
    icon: <Package className="w-4 h-4" />,
  },
  // ── FAM-RI Extension · GP-#738 ────────────────────────────────────────────────
  {
    gp: 'GP-#738', code: 'CFCR', pcm: 'PCM-DCXXV',
    title: 'Compliance Forecast Receipt',
    standard: 'OMB Circular A-11 (budget submission) · DoD FMR Vol. 3 · NIST SP 800-55 (performance metrics) · FAR 15.305',
    desc: 'Seals a chain-derived compliance forecast — projectedPoamItems (from SCAE trend), projectedRemediationCost (from RI-CC-CR and SCAE trend lines), projectedAssessmentDays (from ATCX historical data), confidenceInterval, forecastPeriod. Chain-provable, not a spreadsheet estimate. Supports budget submissions, contract proposals, and IG cost reviews with receipted forward projections.',
    color: 'text-indigo-400', border: 'border-indigo-500/30', bg: 'bg-indigo-500/5',
    icon: <TrendingDown className="w-4 h-4" />,
  },
  // ── FAM-RI Extension · GP-#743 ────────────────────────────────────────────────
  {
    gp: 'GP-#743', code: 'SRVR', pcm: 'PCM-DCXXX',
    title: 'Savings Realization Verification Receipt',
    standard: 'OMB Circular A-11 (budget execution) · DoD FMR Vol. 3 · NIST SP 800-55 · FAR 42.1503 (past performance)',
    desc: 'Seals the post-implementation savings comparison against the projected RI-ROI-CR receipt — projectedRoiTag, actualStaffHoursDisplaced, actualAssessmentDays, actualCostDisplaced, verificationPeriod, varianceExplanation. Variance is chain-committed, not self-reported. Forward projections not followed by an SRVR are chain-trackable as unverified claims — IGs and comptrollers verify actuals from the receipt alone.',
    color: 'text-lime-400', border: 'border-lime-500/30', bg: 'bg-lime-500/5',
    icon: <CheckCircle2 className="w-4 h-4" />,
  },
];

// ── Activities breakdown ──────────────────────────────────────────────────────

function ActivitiesBreakdown({ inp, res }: { inp: Inputs; res: Results }) {
  const rows = [
    {
      activity: 'SSP Assembly',
      receipt: 'SC-DOC-CR',
      manual: `${fmtN(inp.sspHours)} hrs × ${fmt$(inp.issoRate)}/hr`,
      cost: res.sspCostPerSystem,
      chain: 'Auto-generated from chain state',
      icon: <FileText className="w-3 h-3" />,
      color: 'text-violet-400',
    },
    {
      activity: 'SAP & SAR (Assessment)',
      receipt: 'ZC-AUT-CR',
      manual: `${fmtN(inp.assessorDays)} days × ${fmt$(inp.assessorRate)}/day`,
      cost: res.sapSarCostPerSystem,
      chain: 'SpiderClaw audit bundle replaces 3PAO',
      icon: <ShieldCheck className="w-3 h-3" />,
      color: 'text-cyan-400',
    },
    {
      activity: 'POAM Management',
      receipt: 'SC-POAM-CR',
      manual: `${fmtN(inp.poamHours)} hrs/mo × 12 × ${fmt$(inp.issoRate)}/hr`,
      cost: res.poamCostPerSystem,
      chain: 'Receipt-driven POAM, always current',
      icon: <AlertCircle className="w-3 h-3" />,
      color: 'text-orange-400',
    },
    {
      activity: 'Re-Authorization Cycles',
      receipt: 'CA-EP-CR',
      manual: `${inp.reCycles}×/yr at 60% SSP effort`,
      cost: res.reCostPerSystem,
      chain: 'Continuous — no discrete re-auth cycle',
      icon: <Layers className="w-3 h-3" />,
      color: 'text-emerald-400',
    },
  ];
  return (
    <div className="rounded-xl border border-border/30 overflow-hidden">
      <div className="grid grid-cols-[1fr_120px_100px_1fr] gap-0 text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest bg-muted/20 px-4 py-2 border-b border-border/20">
        <span>Activity (per system)</span><span>Receipt</span><span className="text-right">Manual cost</span><span className="pl-4">Chain-native</span>
      </div>
      {rows.map((r, i) => (
        <div key={r.activity} className={`grid grid-cols-[1fr_120px_100px_1fr] gap-0 px-4 py-3 items-start ${i % 2 === 0 ? 'bg-background' : 'bg-muted/5'} border-b border-border/10 last:border-0`}>
          <div className="flex items-center gap-1.5">
            <span className={r.color}>{r.icon}</span>
            <span className="text-xs text-foreground/70">{r.activity}</span>
          </div>
          <span className={`text-[13px] font-mono ${r.color}`}>{r.receipt}</span>
          <div className="text-right">
            <p className="text-xs font-bold text-red-400">{fmt$(r.cost)}</p>
            <p className="text-[8px] font-mono text-muted-foreground/30">{r.manual}</p>
          </div>
          <div className="pl-4">
            <p className="text-[13px] text-emerald-400/80">{r.chain}</p>
            <p className="text-[13px] font-mono text-emerald-400 font-bold">$0 marginal</p>
          </div>
        </div>
      ))}
      <div className={`grid grid-cols-[1fr_120px_100px_1fr] gap-0 px-4 py-3 items-center bg-muted/10 border-t border-border/20`}>
        <span className="text-xs font-bold text-foreground">Total per system / year</span>
        <span />
        <p className="text-sm font-black text-red-400 text-right">{fmt$(res.manualTotalPerSystem)}</p>
        <p className="text-sm font-black text-emerald-400 pl-4">{fmt$(inp.platformFee)} <span className="text-[13px] font-mono text-muted-foreground/40 font-normal">platform fee</span></p>
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

const DEFAULTS: Inputs = {
  systems:      3,
  issoRate:     145,
  sspHours:     320,
  assessorRate: 2800,
  assessorDays: 35,
  poamHours:    12,
  reCycles:     1,
  platformFee:  48000,
};

export default function AtoRoiCalculator() {
  const [inp, setInp] = useState<Inputs>(DEFAULTS);
  const res = useMemo(() => compute(inp), [inp]);

  const set = (k: keyof Inputs) => (v: number) => setInp(p => ({ ...p, [k]: v }));

  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border/30 pt-16 pb-12 px-6">
        <div className="absolute inset-0 bg-gradient-to-br from-cyan-950/20 via-background to-background pointer-events-none" />
        <div className="relative max-w-4xl mx-auto text-center space-y-5">
          <div className="flex flex-wrap gap-2 justify-center">
            <span className="text-[13px] font-mono border border-cyan-500/50 text-cyan-400 rounded px-2 py-1">FAM-RI · GP-#581–#584 · #733 · #738 · #743</span>
            <span className="text-[13px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-1">PCM-CCCCLXVIII–CCCCLXXI · DCXX · DCXXV · DCXXX</span>
            <span className="text-[13px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-1">7 INVENTIONS</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight">
            ATO & Compliance<br />
            <span className="text-cyan-500">ROI Calculator</span>
          </h1>
          <p className="text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            Model what your program spends on manual ATO compliance today — SSP assembly,
            3PAO assessments, POAM management, re-authorization — versus the cost of running
            the governance receipt chain. Adjust the sliders and see the savings live.
          </p>
          <p className="text-[13px] font-mono text-muted-foreground/30">
            RI-CC-CR · RI-ROI-CR · RI-BD-CR · RI-LE-CR
          </p>
        </div>
      </section>

      {/* Calculator */}
      <section className="max-w-6xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-8">

          {/* Inputs panel */}
          <div className="space-y-6">
            <div>
              <p className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest mb-3">Your Program</p>
              <div className="space-y-5">
                <Slider label="ATO Boundaries" sub="number of systems seeking ATO/FedRAMP"
                  value={inp.systems} min={1} max={20} step={1}
                  format={v => `${v} system${v !== 1 ? 's' : ''}`} onChange={set('systems')} />
                <Slider label="ISSO / Security Staff Rate" sub="fully burdened $/hour"
                  value={inp.issoRate} min={75} max={300} step={5}
                  format={v => `$${v}/hr`} onChange={set('issoRate')} />
              </div>
            </div>
            <div className="border-t border-border/20 pt-5">
              <p className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest mb-3">Manual Effort (per system)</p>
              <div className="space-y-5">
                <Slider label="SSP Assembly Hours" sub="hours to write/update SSP from scratch"
                  value={inp.sspHours} min={40} max={800} step={20}
                  format={v => `${v} hrs`} onChange={set('sspHours')} />
                <Slider label="3PAO Assessor Days" sub="days per SAP+SAR assessment cycle"
                  value={inp.assessorDays} min={10} max={120} step={5}
                  format={v => `${v} days`} onChange={set('assessorDays')} />
                <Slider label="Assessor Day Rate"
                  value={inp.assessorRate} min={1500} max={6000} step={100}
                  format={v => `$${(v/1000).toFixed(1)}K/day`} onChange={set('assessorRate')} />
                <Slider label="POAM Management Hours / Month"
                  value={inp.poamHours} min={2} max={60} step={1}
                  format={v => `${v} hrs/mo`} onChange={set('poamHours')} />
                <Slider label="Re-Authorization Cycles / Year"
                  value={inp.reCycles} min={0} max={3} step={1}
                  format={v => `${v}×/yr`} onChange={set('reCycles')} />
              </div>
            </div>
            <div className="border-t border-border/20 pt-5">
              <p className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest mb-3">Platform Cost</p>
              <Slider label="Chain Platform Fee" sub="per system per year (RI-ROI-CR denominator)"
                value={inp.platformFee} min={12000} max={250000} step={1000}
                format={v => fmt$(v)} onChange={set('platformFee')} />
            </div>
          </div>

          {/* Results panel */}
          <div className="space-y-5">
            {/* Big numbers */}
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-5 text-center">
                <p className="text-[13px] font-mono text-muted-foreground/40 uppercase tracking-widest mb-2">Manual ATO Cost / Year</p>
                <p className="text-3xl font-black text-red-400">{fmt$(res.manualTotal)}</p>
                <p className="text-[13px] font-mono text-muted-foreground/40 mt-1">{inp.systems} system{inp.systems !== 1 ? 's' : ''} · {fmtN(res.fteSaved)} hrs reclaimed</p>
              </div>
              <div className="rounded-2xl border border-cyan-500/20 bg-cyan-500/5 p-5 text-center">
                <p className="text-[13px] font-mono text-muted-foreground/40 uppercase tracking-widest mb-2">Chain-Native Cost / Year</p>
                <p className="text-3xl font-black text-cyan-400">{fmt$(res.platformTotal)}</p>
                <p className="text-[13px] font-mono text-muted-foreground/40 mt-1">platform fee only · $0 marginal per artifact</p>
              </div>
            </div>

            {/* ROI row */}
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 p-4 text-center">
                <p className="text-[13px] font-mono text-muted-foreground/40 uppercase tracking-widest mb-1">Annual Savings</p>
                <p className={`text-2xl font-black ${res.annualSavings >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>{fmt$(Math.abs(res.annualSavings))}</p>
                {res.annualSavings < 0 && <p className="text-[8px] text-red-400/70">reduce platform fee</p>}
              </div>
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 p-4 text-center">
                <p className="text-[13px] font-mono text-muted-foreground/40 uppercase tracking-widest mb-1">3-Year Savings</p>
                <p className={`text-2xl font-black ${res.threeYearSavings >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>{fmt$(Math.abs(res.threeYearSavings))}</p>
              </div>
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 p-4 text-center">
                <p className="text-[13px] font-mono text-muted-foreground/40 uppercase tracking-widest mb-1">Payback Period</p>
                <p className="text-2xl font-black text-emerald-400">
                  {res.paybackMonths <= 0 ? '—' : res.paybackMonths < 1 ? '< 1 mo' : `${res.paybackMonths.toFixed(1)} mo`}
                </p>
              </div>
            </div>

            {/* ROI percentage bar */}
            <div className="rounded-xl border border-border/30 bg-background/40 p-4">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold text-foreground/70">RI-ROI-CR · Chain-Proven ROI</p>
                <p className={`text-lg font-black ${res.roi >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>{res.roi >= 0 ? '+' : ''}{res.roi.toFixed(0)}%</p>
              </div>
              <div className="h-2 rounded-full bg-muted/20 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${res.roi >= 0 ? 'bg-emerald-500' : 'bg-red-500'}`}
                  style={{ width: `${Math.min(100, Math.abs(res.roi) / 10)}%` }}
                />
              </div>
              <p className="text-[13px] font-mono text-muted-foreground/30 mt-2">
                ROI = (Annual savings) / (Platform cost) · Numerator and denominator both chain-receipted (RI-CC-CR + deployment receipts)
              </p>
            </div>

            {/* FTE saved */}
            <div className="rounded-xl border border-border/30 bg-background/40 p-4">
              <div className="flex items-center gap-3">
                <Users className="w-4 h-4 text-cyan-400 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-foreground/70">FTE Hours Reclaimed / Year</p>
                  <p className="text-[13px] font-mono text-muted-foreground/40">SSP + POAM + re-auth across {inp.systems} system{inp.systems !== 1 ? 's' : ''}</p>
                </div>
                <p className="text-xl font-black text-cyan-400 shrink-0">{fmtN(res.fteSaved)} hrs</p>
              </div>
              <div className="mt-2 text-[13px] font-mono text-muted-foreground/30">
                ≈ {(res.fteSaved / 2080).toFixed(1)} FTE / year redirected to mission — documented by RI-BD-CR budget displacement receipt
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Activity breakdown */}
      <section className="max-w-6xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="mb-5">
          <h2 className="text-lg font-bold">Cost Breakdown — Manual vs. Chain-Native</h2>
          <p className="text-xs text-muted-foreground mt-1">Per system per year — all figures update with the sliders above.</p>
        </div>
        <ActivitiesBreakdown inp={inp} res={res} />
      </section>

      {/* How procurement uses this */}
      <section className="max-w-6xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="text-center mb-6">
          <h2 className="text-xl font-bold">How This Enters the Procurement Process</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          {[
            { step: '01', title: 'Market Research', desc: 'Contracting officer uses RI-LE-CR receipts to verify capability claims before RFI. "ATO in 4 weeks" is chain-evidenced.', color: 'text-violet-400', border: 'border-violet-500/30' },
            { step: '02', title: 'Technical Proposal', desc: 'RI-ROI-CR receipts attach to Section L/M. Evaluators score cost-benefit claims from chain evidence, not vendor assertions.', color: 'text-cyan-400', border: 'border-cyan-500/30' },
            { step: '03', title: 'Contract Performance', desc: 'RI-CC-CR receipts are contract deliverables — CO and COR verify cost displacement monthly without a site visit.', color: 'text-orange-400', border: 'border-orange-500/30' },
            { step: '04', title: 'Budget Execution', desc: 'RI-BD-CR receipts support comptroller reprogramming — freed O&M budget is evidenced, not estimated.', color: 'text-emerald-400', border: 'border-emerald-500/30' },
          ].map(b => (
            <div key={b.step} className={`rounded-xl border p-4 ${b.border} bg-background/40`}>
              <p className={`text-2xl font-black ${b.color} mb-2`}>{b.step}</p>
              <h3 className={`text-sm font-semibold ${b.color} mb-2`}>{b.title}</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">{b.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* FAM-RI inventions */}
      <section className="max-w-6xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="text-center mb-8">
          <p className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest mb-2">FAM-RI · GP-#581–#584 · #733 · #738 · #743</p>
          <h2 className="text-2xl font-bold">Regulatory Cost Intelligence Inventions</h2>
          <p className="text-sm text-muted-foreground mt-1">The patent layer covering chain-proven compliance cost evidence — 7 inventions</p>
        </div>
        <motion.div
          className="grid grid-cols-1 sm:grid-cols-2 gap-5"
          variants={{ show: { transition: { staggerChildren: 0.07 } } }}
          initial="hidden" whileInView="show" viewport={{ once: true, margin: '-60px' }}
        >
          {FAM_RI.map(inv => (
            <motion.div key={inv.gp} variants={fade}
              className={`rounded-2xl border p-5 space-y-3 ${inv.border} ${inv.bg}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className={`inline-flex items-center justify-center w-9 h-9 rounded-lg bg-background/50 ${inv.color}`}>{inv.icon}</div>
                <div className="flex flex-col items-end gap-1">
                  <span className={`text-[13px] font-mono border rounded px-1.5 py-px ${inv.color} ${inv.border}`}>{inv.gp}</span>
                  <span className="text-[13px] font-mono text-muted-foreground/40">{inv.pcm}</span>
                </div>
              </div>
              <div>
                <span className={`text-[13px] font-bold font-mono ${inv.color}`}>{inv.code}</span>
                <h3 className="text-sm font-semibold text-foreground mt-0.5">{inv.title}</h3>
                <p className="text-[13px] font-mono text-muted-foreground/50 mt-1">{inv.standard}</p>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">{inv.desc}</p>
            </motion.div>
          ))}
        </motion.div>
      </section>

      {/* Bridge */}
      <section className="max-w-6xl mx-auto px-6 py-10">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          {[
            { label: 'Continuous ATO (cATO)',    href: '/continuous-ato',    sub: 'The authorization engine',     color: 'text-emerald-400' },
            { label: 'Federal ATO Package',      href: '/fed-ato-package',   sub: '502-page → 4 hashes',          color: 'text-violet-400' },
            { label: 'AutoReport & POAM',        href: '/spiderclaw-autoreport', sub: 'SC-POAM-CR source',        color: 'text-orange-400' },
            { label: 'PCM Calculators',          href: '/pcm-calculators',   sub: 'Codec ROI sizing',             color: 'text-cyan-400' },
          ].map(b => (
            <a key={b.label} href={b.href}
              className="flex items-center justify-between rounded-xl border border-border/30 p-4 hover:bg-muted/10 transition-colors group"
            >
              <div>
                <p className={`text-sm font-semibold ${b.color}`}>{b.label}</p>
                <p className="text-[13px] font-mono text-muted-foreground/50 mt-0.5">{b.sub}</p>
              </div>
              <ArrowRight className="w-4 h-4 text-muted-foreground/30 group-hover:text-muted-foreground/60 shrink-0 transition-colors" />
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
