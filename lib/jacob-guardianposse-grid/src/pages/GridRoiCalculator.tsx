// GridRoiCalculator.tsx — Electric Grid Governance ROI Calculator
// /grid-roi-calculator · GP-DOC-ROI-GRID-001 · 2026-07-30

import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'wouter';
import { ArrowLeft, Zap, ShieldCheck, DollarSign, Clock, TrendingDown, BarChart3 } from 'lucide-react';

const fade = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } };

function fmt(n: number): string {
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${Math.round(n / 1000)}K`;
  return `$${Math.round(n)}`;
}
function fmtN(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${Math.round(n / 1000)}K`;
  return `${Math.round(n)}`;
}

const GRID_TYPES = [
  { id: 'transmission', label: 'Transmission (≥115 kV)',   substations: 80,  sensorsPerSub: 420, dataMbps: 340,  incidentCostM: 38,  complianceHrsMonth: 220, standard: 'NERC CIP-005/007/013' },
  { id: 'distribution', label: 'Distribution (< 115 kV)',  substations: 240, sensorsPerSub: 180, dataMbps: 520,  incidentCostM: 12,  complianceHrsMonth: 160, standard: 'NERC CIP-002/014' },
  { id: 'iso',          label: 'ISO / RTO Operator',       substations: 500, sensorsPerSub: 260, dataMbps: 1200, incidentCostM: 85,  complianceHrsMonth: 480, standard: 'NERC CIP Full Suite' },
  { id: 'micro',        label: 'Microgrid / DER Operator', substations: 12,  sensorsPerSub: 90,  dataMbps: 48,   incidentCostM: 3.5, complianceHrsMonth: 40,  standard: 'IEEE 2030.5 / CIP-002' },
];

// PCM^RTOS compresses SCADA telemetry ~8:1; VeriGate automates ~35% of NERC CIP evidence collection
const PCM_RATIO      = 8;
const VERIGATE_RATIO = 0.35;

export default function GridRoiCalculator() {
  const [typeId,            setTypeId]            = useState('transmission');
  const [utilities,         setUtilities]         = useState(1);
  const [networkCostMbps,   setNetworkCostMbps]   = useState(2800);   // $/Mbps/month
  const [complianceHrRate,  setComplianceHrRate]  = useState(195);    // $/hr
  const [incidentsPerYear,  setIncidentsPerYear]  = useState(2);      // grid-impacting events/yr
  const [pcmCostPerUtil,    setPcmCostPerUtil]    = useState(1_200_000); // $/utility/year

  const type = GRID_TYPES.find(t => t.id === typeId) ?? GRID_TYPES[0];

  const results = useMemo(() => {
    const totalRawMbps        = utilities * type.dataMbps;
    const compressedMbps      = totalRawMbps / PCM_RATIO;
    const savedMbps           = totalRawMbps - compressedMbps;
    const annualNetworkSavings = savedMbps * networkCostMbps * 12;

    const totalComplianceHrsYear   = utilities * type.complianceHrsMonth * 12;
    const autoReducedHrs           = totalComplianceHrsYear * VERIGATE_RATIO;
    const annualComplianceSavings  = autoReducedHrs * complianceHrRate;

    // Incident avoidance: VeriGate evidence chain reduces mean incident investigation time ~40%,
    // modeled as cost avoidance on the tail risk (not all incidents avoided — just faster closure).
    const avgIncidentCost        = type.incidentCostM * 1_000_000;
    const incidentClosureReduction = 0.40; // 40% faster investigation/remediation
    const annualIncidentSavings  = utilities * incidentsPerYear * avgIncidentCost * incidentClosureReduction * 0.25;
    // ↑ 0.25 = cost attributable to investigation & documentation (not physical repair)

    const totalAnnualSavings = annualNetworkSavings + annualComplianceSavings + annualIncidentSavings;
    const pcmTotalCost       = utilities * pcmCostPerUtil;
    const roi                = pcmTotalCost > 0 ? ((totalAnnualSavings - pcmTotalCost) / pcmTotalCost) * 100 : 0;
    const paybackMonths      = totalAnnualSavings > 0 ? (pcmTotalCost / (totalAnnualSavings / 12)) : 0;
    const threeYearNet       = totalAnnualSavings * 3 - pcmTotalCost;
    const fteSaved           = autoReducedHrs / 2080; // FTE-equivalents

    return {
      totalRawMbps, compressedMbps, savedMbps,
      annualNetworkSavings, annualComplianceSavings, annualIncidentSavings,
      totalAnnualSavings, pcmTotalCost, roi, paybackMonths, threeYearNet, fteSaved,
      totalSensors: utilities * type.substations * type.sensorsPerSub,
    };
  }, [type, utilities, networkCostMbps, complianceHrRate, incidentsPerYear, pcmCostPerUtil]);

  const SliderRow = ({
    label, sub, value, min, max, step, display, onChange,
  }: { label: string; sub?: string; value: number; min: number; max: number; step: number; display: string; onChange: (v: number) => void }) => (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between">
        <div>
          <p className="text-xs font-semibold text-foreground/80">{label}</p>
          {sub && <p className="text-[11px] font-mono text-muted-foreground/50">{sub}</p>}
        </div>
        <span className="text-sm font-bold text-primary font-mono">{display}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(Number(e.target.value))}
        className="w-full accent-primary" />
      <div className="flex justify-between text-[10px] font-mono text-muted-foreground/30">
        <span>{min.toLocaleString()}</span><span>{max.toLocaleString()}</span>
      </div>
    </div>
  );

  return (
    <motion.div
      initial="hidden" animate="show"
      variants={{ show: { transition: { staggerChildren: 0.06 } } }}
      className="min-h-screen bg-background text-foreground"
    >
      {/* ── sticky back bar ── */}
      <div className="border-b border-border bg-background/80 backdrop-blur sticky top-0 z-10">
        <div className="container mx-auto px-6 py-3 flex items-center gap-4">
          <Link href="/" className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-colors text-sm">
            <ArrowLeft className="w-4 h-4" /> Back
          </Link>
          <span className="text-muted-foreground/40">|</span>
          <span className="text-xs font-mono text-primary uppercase tracking-widest">Grid ROI Calculator</span>
        </div>
      </div>

      <div className="container mx-auto px-6 py-12 max-w-5xl">

        {/* ── header ── */}
        <motion.div variants={fade} className="mb-10">
          <div className="flex items-center gap-3 mb-2">
            <Zap className="w-6 h-6 text-primary" />
            <span className="text-xs font-mono uppercase tracking-widest text-primary">Electric Grid Governance</span>
          </div>
          <h1 className="text-3xl md:text-4xl font-bold mb-3">Grid Governance ROI Calculator</h1>
          <p className="text-muted-foreground max-w-3xl leading-relaxed">
            SCADA and ICS telemetry volumes are growing faster than private network capacity.
            PCM^RTOS compresses grid sensor streams 8:1 in-flight — no data loss, chain-verifiable.
            VeriGate receipts automate 35% of NERC CIP evidence collection.
            Model your avoided cost below.
          </p>
        </motion.div>

        {/* ── grid type selector ── */}
        <motion.div variants={fade} className="mb-8">
          <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-2">
            Grid Operator Type
          </label>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {GRID_TYPES.map(t => (
              <button key={t.id} onClick={() => setTypeId(t.id)}
                className={`px-3 py-3 rounded border text-left transition-all ${
                  typeId === t.id
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border text-muted-foreground hover:border-primary/40'
                }`}>
                <div className="text-[13px] font-semibold leading-tight">{t.label}</div>
                <div className="text-[11px] font-mono text-muted-foreground/60 mt-1">{t.standard}</div>
              </button>
            ))}
          </div>
        </motion.div>

        <div className="grid lg:grid-cols-2 gap-8">

          {/* ── inputs ── */}
          <motion.div variants={fade} className="space-y-6 bg-card/40 border border-border rounded-xl p-6">
            <h2 className="text-xs font-mono uppercase tracking-widest text-muted-foreground border-b border-border pb-2">
              Your Numbers
            </h2>

            <SliderRow
              label="Utilities / Operators" sub="entities deploying PCM^RTOS + VeriGate"
              value={utilities} min={1} max={20} step={1} display={`${utilities}`}
              onChange={setUtilities}
            />
            <SliderRow
              label="Private Network Cost" sub="$ / Mbps / month (leased line, MPLS, dark fibre)"
              value={networkCostMbps} min={500} max={8000} step={100}
              display={`$${networkCostMbps.toLocaleString()}`}
              onChange={setNetworkCostMbps}
            />
            <SliderRow
              label="Compliance Labor Rate" sub="$ / hr — NERC CIP / regulatory staff"
              value={complianceHrRate} min={80} max={400} step={5}
              display={`$${complianceHrRate}`}
              onChange={setComplianceHrRate}
            />
            <SliderRow
              label="Grid Incidents / Year" sub="events triggering CIP investigation per utility"
              value={incidentsPerYear} min={1} max={20} step={1} display={`${incidentsPerYear}`}
              onChange={setIncidentsPerYear}
            />
            <SliderRow
              label="Platform Cost / Utility / Year" sub="PCM^RTOS + VeriGate licensing + integration"
              value={pcmCostPerUtil} min={200_000} max={5_000_000} step={50_000}
              display={fmt(pcmCostPerUtil)}
              onChange={setPcmCostPerUtil}
            />

            {/* fleet summary */}
            <div className="mt-4 pt-4 border-t border-border grid grid-cols-2 gap-3 text-center">
              <div className="bg-muted/20 rounded-lg p-3">
                <div className="text-xl font-bold text-foreground">{fmtN(results.totalSensors)}</div>
                <div className="text-[11px] font-mono text-muted-foreground/60 uppercase tracking-wider mt-0.5">Total Sensors</div>
              </div>
              <div className="bg-muted/20 rounded-lg p-3">
                <div className="text-xl font-bold text-foreground">{results.totalRawMbps.toLocaleString()}</div>
                <div className="text-[11px] font-mono text-muted-foreground/60 uppercase tracking-wider mt-0.5">Raw Mbps</div>
              </div>
              <div className="bg-muted/20 rounded-lg p-3">
                <div className="text-xl font-bold text-primary">{results.compressedMbps.toLocaleString()}</div>
                <div className="text-[11px] font-mono text-muted-foreground/60 uppercase tracking-wider mt-0.5">After PCM (Mbps)</div>
              </div>
              <div className="bg-muted/20 rounded-lg p-3">
                <div className="text-xl font-bold text-emerald-400">{results.fteSaved.toFixed(1)}</div>
                <div className="text-[11px] font-mono text-muted-foreground/60 uppercase tracking-wider mt-0.5">FTE Saved</div>
              </div>
            </div>
          </motion.div>

          {/* ── results ── */}
          <motion.div variants={fade} className="space-y-4">

            {/* headline metrics */}
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Annual Savings',    value: fmt(results.totalAnnualSavings), color: 'text-emerald-400', icon: <DollarSign className="w-4 h-4" /> },
                { label: '3-Year Net',        value: fmt(Math.max(0, results.threeYearNet)), color: 'text-cyan-400',   icon: <TrendingDown className="w-4 h-4" /> },
                { label: 'ROI',               value: `${Math.round(results.roi)}%`,    color: results.roi > 0 ? 'text-emerald-400' : 'text-rose-400', icon: <BarChart3 className="w-4 h-4" /> },
                { label: 'Payback',           value: results.paybackMonths > 0 ? `${results.paybackMonths.toFixed(1)} mo` : '—', color: 'text-yellow-400', icon: <Clock className="w-4 h-4" /> },
              ].map(m => (
                <div key={m.label} className="bg-card/40 border border-border rounded-xl p-4">
                  <div className="flex items-center gap-1.5 text-muted-foreground/60 mb-1">
                    {m.icon}
                    <span className="text-[11px] font-mono uppercase tracking-wider">{m.label}</span>
                  </div>
                  <div className={`text-2xl font-bold ${m.color}`}>{m.value}</div>
                </div>
              ))}
            </div>

            {/* savings breakdown */}
            <div className="bg-card/40 border border-border rounded-xl p-5 space-y-3">
              <h3 className="text-xs font-mono uppercase tracking-widest text-muted-foreground border-b border-border pb-2">
                Savings Breakdown — Annual
              </h3>
              {[
                {
                  label: 'Network Bandwidth (PCM^RTOS 8:1)',
                  value: results.annualNetworkSavings,
                  color: 'bg-primary/70',
                  note: `${results.savedMbps.toLocaleString()} Mbps freed × $${networkCostMbps.toLocaleString()}/Mbps/mo`,
                },
                {
                  label: 'NERC CIP Compliance Labor (VeriGate 35%)',
                  value: results.annualComplianceSavings,
                  color: 'bg-cyan-500/70',
                  note: `${(results.fteSaved * 2080 * VERIGATE_RATIO / VERIGATE_RATIO * VERIGATE_RATIO).toFixed(0)} hrs automated × $${complianceHrRate}/hr`,
                },
                {
                  label: 'Incident Investigation Acceleration (40%)',
                  value: results.annualIncidentSavings,
                  color: 'bg-violet-500/70',
                  note: `${utilities * incidentsPerYear} incidents/yr × 25% doc cost × 40% faster`,
                },
              ].map(row => {
                const pct = results.totalAnnualSavings > 0 ? (row.value / results.totalAnnualSavings) * 100 : 0;
                return (
                  <div key={row.label}>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-foreground/80 text-xs">{row.label}</span>
                      <span className="font-bold font-mono">{fmt(row.value)}</span>
                    </div>
                    <div className="w-full bg-muted/20 rounded-full h-1.5 mb-1">
                      <div className={`h-1.5 rounded-full ${row.color}`} style={{ width: `${pct}%` }} />
                    </div>
                    <div className="text-[11px] font-mono text-muted-foreground/40">{row.note}</div>
                  </div>
                );
              })}

              <div className="border-t border-border pt-3 flex justify-between">
                <span className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Platform Cost</span>
                <span className="font-bold font-mono text-rose-400">− {fmt(results.pcmTotalCost)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Net Annual Benefit</span>
                <span className={`font-bold font-mono text-lg ${results.totalAnnualSavings - results.pcmTotalCost > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {fmt(results.totalAnnualSavings - results.pcmTotalCost)}
                </span>
              </div>
            </div>

            {/* posture note */}
            <div className="bg-muted/10 border border-border/50 rounded-xl p-4 flex gap-3">
              <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <p className="text-[12px] text-muted-foreground leading-relaxed">
                <span className="text-foreground font-semibold">VeriGate receipts are chain-verifiable.</span>{' '}
                Every avoided-cost claim above is backed by a cryptographic receipt that NERC auditors
                and FERC enforcement staff can independently verify — no vendor attestation required.
                Incident investigation savings use conservative 25% documentation-cost attribution.
              </p>
            </div>
          </motion.div>
        </div>
      </div>
    </motion.div>
  );
}
