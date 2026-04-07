import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Building2, DollarSign, Calendar, TrendingUp, Info, ChevronRight } from "lucide-react";

const PROJECT_TYPES: { label: string; costLow: number; costMid: number; costHigh: number; months: number }[] = [
  { label: "Commercial Office (Class A)",        costLow: 280, costMid: 380, costHigh: 520, months: 18 },
  { label: "Commercial Office (Class B)",        costLow: 180, costMid: 260, costHigh: 340, months: 14 },
  { label: "Industrial / Warehouse",             costLow: 90,  costMid: 140, costHigh: 200, months: 10 },
  { label: "Light Industrial / Flex",            costLow: 120, costMid: 180, costHigh: 240, months: 12 },
  { label: "Retail / Mixed-Use",                 costLow: 200, costMid: 290, costHigh: 400, months: 14 },
  { label: "Multi-Family Residential (mid-rise)",costLow: 220, costMid: 310, costHigh: 420, months: 20 },
  { label: "Data Center / Mission-Critical",     costLow: 450, costMid: 700, costHigh: 1100, months: 24 },
  { label: "Healthcare / Medical Office",        costLow: 350, costMid: 500, costHigh: 700, months: 22 },
  { label: "Educational / Institutional",        costLow: 280, costMid: 380, costHigh: 500, months: 20 },
  { label: "Laboratory / R&D",                   costLow: 400, costMid: 600, costHigh: 900, months: 24 },
  { label: "Industrial Process / Plant",         costLow: 300, costMid: 500, costHigh: 800, months: 30 },
];

const QUALITY_FACTORS: Record<string, number> = {
  "Economy":  0.80,
  "Standard": 1.00,
  "Premium":  1.25,
  "Luxury / Signature": 1.60,
};

const LOCATION_FACTORS: { city: string; factor: number }[] = [
  { city: "National Average",  factor: 1.00 },
  { city: "New York, NY",      factor: 1.45 },
  { city: "San Francisco, CA", factor: 1.40 },
  { city: "Boston, MA",        factor: 1.30 },
  { city: "Seattle, WA",       factor: 1.25 },
  { city: "Chicago, IL",       factor: 1.15 },
  { city: "Washington, DC",    factor: 1.20 },
  { city: "Los Angeles, CA",   factor: 1.30 },
  { city: "Miami, FL",         factor: 1.05 },
  { city: "Dallas, TX",        factor: 0.95 },
  { city: "Houston, TX",       factor: 0.90 },
  { city: "Phoenix, AZ",       factor: 0.92 },
  { city: "Atlanta, GA",       factor: 0.88 },
  { city: "Denver, CO",        factor: 1.02 },
  { city: "Kansas City, MO",   factor: 0.88 },
  { city: "Rural / Midwest",   factor: 0.80 },
];

const BREAKDOWN_PCT = [
  { phase: "Site Work & Demo",          pct: 0.08 },
  { phase: "Structural / Foundation",   pct: 0.18 },
  { phase: "Envelope (Roof + Exterior)",pct: 0.14 },
  { phase: "MEP Systems",               pct: 0.28 },
  { phase: "Interior Finishes",         pct: 0.20 },
  { phase: "General Conditions & OH",   pct: 0.12 },
];

const MILESTONES = [
  { phase: "Site Acquisition / Pre-Dev", wks: 0 },
  { phase: "Schematic Design (SD)",      wks: 8 },
  { phase: "Design Development (DD)",    wks: 16 },
  { phase: "Construction Documents (CD)",wks: 28 },
  { phase: "Permitting & Bidding",       wks: 36 },
  { phase: "Construction Start",        wks: 44 },
];

function fmt(n: number) {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000)     return `$${(n / 1_000).toFixed(0)}K`;
  return `$${n.toFixed(0)}`;
}

export default function ConstructionFeasibility() {
  const [projectType, setProjectType] = useState(0);
  const [areaStr, setAreaStr] = useState("");
  const [quality, setQuality] = useState("Standard");
  const [locationIdx, setLocationIdx] = useState(0);
  const [contingencyPct, setContingencyPct] = useState(10);
  const [softCostPct, setSoftCostPct] = useState(18);
  const [interestRate, setInterestRate] = useState(6.5);
  const [loanPct, setLoanPct] = useState(65);

  const area = parseFloat(areaStr) || 0;
  const pt = PROJECT_TYPES[projectType];
  const qf = QUALITY_FACTORS[quality];
  const lf = LOCATION_FACTORS[locationIdx].factor;

  const results = useMemo(() => {
    if (area <= 0) return null;
    const low  = pt.costLow  * qf * lf * area;
    const mid  = pt.costMid  * qf * lf * area;
    const high = pt.costHigh * qf * lf * area;

    const contingMid  = mid * (contingencyPct / 100);
    const softCostMid = (mid + contingMid) * (softCostPct / 100);
    const totalMid    = mid + contingMid + softCostMid;

    const contingLow  = low  * (contingencyPct / 100);
    const softCostLow = (low + contingLow) * (softCostPct / 100);
    const totalLow    = low + contingLow + softCostLow;

    const contingHigh  = high * (contingencyPct / 100);
    const softCostHigh = (high + contingHigh) * (softCostPct / 100);
    const totalHigh    = high + contingHigh + softCostHigh;

    const loanAmt  = totalMid * (loanPct / 100);
    const monthlyR = interestRate / 100 / 12;
    const constrMonths = pt.months;
    const interestDuringConstruction = loanAmt * monthlyR * constrMonths;

    const breakdownMid = BREAKDOWN_PCT.map(b => ({
      phase: b.phase,
      amount: mid * b.pct,
    }));

    const milestones = MILESTONES.map((m, i) => ({
      phase: m.phase,
      week:  m.wks,
      month: Math.round(m.wks / 4.33),
    }));
    milestones.push({ phase: "Construction Complete / TCO", week: 44 + constrMonths * 4, month: 11 + constrMonths });

    return {
      low, mid, high,
      totalLow, totalMid, totalHigh,
      contingMid, softCostMid,
      loanAmt, interestDuringConstruction,
      constrMonths,
      breakdownMid,
      milestones,
      costPerSfLow:  pt.costLow * qf * lf,
      costPerSfMid:  pt.costMid * qf * lf,
      costPerSfHigh: pt.costHigh * qf * lf,
    };
  }, [area, projectType, quality, locationIdx, contingencyPct, softCostPct, interestRate, loanPct]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="Construction Project Feasibility Estimator — Initial Design Budget & Schedule | Kojie"
        description="Executive-grade construction feasibility estimator. Project type, area, quality tier, location → full budget range, cost/SF, soft costs, contingency, financing carry, construction schedule, and milestone plan. Board-ready."
        keywords="construction feasibility calculator, construction cost estimator, building cost per square foot, construction project budget, initial design cost estimate, commercial construction cost, construction schedule estimator, executive construction planning"
        canonical="https://kojie.works/kojie-tools/construction-feasibility"
      />

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
        <div className="mb-8">
          <p className="text-xs font-bold font-mono tracking-widest text-primary mb-3 flex items-center gap-2">
            <Building2 className="w-4 h-4" /> FREE TOOL · NO LOGIN REQUIRED
          </p>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-foreground mb-3">
            Construction Project<br />
            <span className="text-primary">Feasibility Estimator</span>
          </h1>
          <p className="text-muted-foreground text-base max-w-2xl">
            Executive initial design tool. Enter project type, gross area, quality tier, and location — get a full budget range, soft costs, contingency, financing carry, construction schedule, and phase milestone plan for C-suite go/no-go decisions.
          </p>
        </div>

        <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 mb-8 text-sm text-primary/80 flex gap-3">
          <Info className="w-5 h-5 mt-0.5 shrink-0 text-primary" />
          <span>
            <strong>Executive Design Phase Tool (RIBA Stage 1 / DBIA Pre-Project Planning)</strong> — Cost ranges based on RSMeans commercial data, adjusted for quality tier and regional location factors. Suitable for capital budget requests, board presentations, and lender feasibility packages. For detailed estimates, proceed to schematic design with a QS or CM-at-risk.
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
          <div className="lg:col-span-2 space-y-6">
            <div className="rounded-xl border border-border bg-card p-6 space-y-5">
              <h2 className="text-sm font-bold font-mono tracking-widest text-muted-foreground uppercase">Project Parameters</h2>

              <div>
                <label className="block text-sm font-semibold text-foreground mb-1">Project Type</label>
                <select
                  value={projectType}
                  onChange={e => setProjectType(Number(e.target.value))}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                >
                  {PROJECT_TYPES.map((p, i) => (
                    <option key={i} value={i}>{p.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-foreground mb-1">Gross Building Area (SF)</label>
                <input
                  type="number"
                  placeholder="e.g. 50000"
                  value={areaStr}
                  onChange={e => setAreaStr(e.target.value)}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                />
                <p className="text-xs text-muted-foreground mt-1">Gross above-grade square footage</p>
              </div>

              <div>
                <label className="block text-sm font-semibold text-foreground mb-1">Quality Tier</label>
                <div className="grid grid-cols-2 gap-2">
                  {Object.keys(QUALITY_FACTORS).map(q => (
                    <button
                      key={q}
                      onClick={() => setQuality(q)}
                      className={`px-3 py-2 rounded-lg text-xs font-bold border transition-colors ${quality === q ? "bg-primary text-white border-primary" : "bg-background border-border text-muted-foreground hover:border-primary/50"}`}
                    >{q}</button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-foreground mb-1">Location</label>
                <select
                  value={locationIdx}
                  onChange={e => setLocationIdx(Number(e.target.value))}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                >
                  {LOCATION_FACTORS.map((l, i) => (
                    <option key={i} value={i}>{l.city} (×{l.factor.toFixed(2)})</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-6 space-y-5">
              <h2 className="text-sm font-bold font-mono tracking-widest text-muted-foreground uppercase">Financial Assumptions</h2>

              <div>
                <label className="block text-sm font-semibold text-foreground mb-1">
                  Contingency — {contingencyPct}%
                </label>
                <input
                  type="range" min={5} max={25} step={1}
                  value={contingencyPct}
                  onChange={e => setContingencyPct(Number(e.target.value))}
                  className="w-full accent-primary"
                />
                <p className="text-xs text-muted-foreground mt-1">10% = design development stage typical</p>
              </div>

              <div>
                <label className="block text-sm font-semibold text-foreground mb-1">
                  Soft Costs — {softCostPct}%
                </label>
                <input
                  type="range" min={10} max={30} step={1}
                  value={softCostPct}
                  onChange={e => setSoftCostPct(Number(e.target.value))}
                  className="w-full accent-primary"
                />
                <p className="text-xs text-muted-foreground mt-1">A/E fees, permits, legal, testing — typically 15–22%</p>
              </div>

              <div>
                <label className="block text-sm font-semibold text-foreground mb-1">
                  Construction Loan % — {loanPct}%
                </label>
                <input
                  type="range" min={40} max={80} step={5}
                  value={loanPct}
                  onChange={e => setLoanPct(Number(e.target.value))}
                  className="w-full accent-primary"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-foreground mb-1">
                  Interest Rate — {interestRate}%
                </label>
                <input
                  type="number"
                  step={0.1} min={3} max={15}
                  value={interestRate}
                  onChange={e => setInterestRate(Number(e.target.value))}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-3 space-y-5">
            {!results ? (
              <div className="rounded-xl border border-border bg-card p-12 text-center">
                <Building2 className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4" />
                <p className="text-muted-foreground text-sm">Enter project area to generate feasibility estimate</p>
              </div>
            ) : (
              <>
                <div className="rounded-xl border border-primary/30 bg-primary/5 p-6">
                  <p className="text-xs font-bold font-mono tracking-widest text-primary mb-4 uppercase">Hard Construction Cost Range</p>
                  <div className="grid grid-cols-3 gap-3 mb-4">
                    {[
                      { label: "Low Estimate", val: results.low, psf: results.costPerSfLow, color: "text-emerald-400", border: "border-emerald-500/20" },
                      { label: "Mid Estimate", val: results.mid, psf: results.costPerSfMid, color: "text-primary", border: "border-primary/30" },
                      { label: "High Estimate", val: results.high, psf: results.costPerSfHigh, color: "text-red-400", border: "border-red-500/20" },
                    ].map(c => (
                      <div key={c.label} className={`rounded-lg border ${c.border} bg-card p-4 text-center`}>
                        <p className="text-xs text-muted-foreground mb-1">{c.label}</p>
                        <p className={`text-xl font-black ${c.color}`}>{fmt(c.val)}</p>
                        <p className={`text-xs font-mono mt-1 ${c.color}`}>${c.psf.toFixed(0)}/SF</p>
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-lg bg-background border border-border p-3">
                      <p className="text-xs text-muted-foreground">Contingency ({contingencyPct}%)</p>
                      <p className="text-sm font-bold text-foreground">{fmt(results.contingMid)}</p>
                    </div>
                    <div className="rounded-lg bg-background border border-border p-3">
                      <p className="text-xs text-muted-foreground">Soft Costs ({softCostPct}%)</p>
                      <p className="text-sm font-bold text-foreground">{fmt(results.softCostMid)}</p>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-secondary/30 bg-secondary/5 p-6">
                  <p className="text-xs font-bold font-mono tracking-widest text-secondary mb-4 uppercase">Total Project Investment</p>
                  <div className="grid grid-cols-3 gap-3 mb-4">
                    {[
                      { label: "Total Low", val: results.totalLow, color: "text-emerald-400" },
                      { label: "Total Mid",  val: results.totalMid,  color: "text-secondary" },
                      { label: "Total High", val: results.totalHigh, color: "text-red-400" },
                    ].map(c => (
                      <div key={c.label} className="rounded-lg bg-card border border-border p-4 text-center">
                        <p className="text-xs text-muted-foreground mb-1">{c.label}</p>
                        <p className={`text-xl font-black ${c.color}`}>{fmt(c.val)}</p>
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-lg bg-background border border-border p-3">
                      <p className="text-xs text-muted-foreground">Construction Loan ({loanPct}%)</p>
                      <p className="text-sm font-bold text-foreground">{fmt(results.loanAmt)}</p>
                    </div>
                    <div className="rounded-lg bg-background border border-border p-3">
                      <p className="text-xs text-muted-foreground">Interest During Construction</p>
                      <p className="text-sm font-bold text-foreground">{fmt(results.interestDuringConstruction)}</p>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-border bg-card p-6">
                  <p className="text-xs font-bold font-mono tracking-widest text-muted-foreground mb-4 uppercase">Hard Cost Breakdown (Mid Estimate)</p>
                  <div className="space-y-2">
                    {results.breakdownMid.map(b => (
                      <div key={b.phase} className="flex items-center gap-3">
                        <div className="w-40 text-xs text-muted-foreground shrink-0">{b.phase}</div>
                        <div className="flex-1 bg-muted rounded-full h-2">
                          <div
                            className="bg-primary h-2 rounded-full"
                            style={{ width: `${(b.amount / results.mid * 100).toFixed(0)}%` }}
                          />
                        </div>
                        <div className="w-20 text-xs font-mono text-right text-foreground">{fmt(b.amount)}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-border bg-card p-6">
                  <p className="text-xs font-bold font-mono tracking-widest text-muted-foreground mb-4 uppercase">
                    Project Schedule — Est. {results.constrMonths} Months Construction
                  </p>
                  <div className="space-y-2">
                    {results.milestones.map((m, i) => (
                      <div key={i} className="flex items-center gap-3">
                        <div className="w-6 h-6 rounded-full bg-primary/10 border border-primary/30 flex items-center justify-center shrink-0">
                          <div className="w-2 h-2 rounded-full bg-primary" />
                        </div>
                        <div className="flex-1 text-sm text-foreground">{m.phase}</div>
                        <div className="text-xs font-mono text-muted-foreground">Month {m.month}</div>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground mt-4">
                    Schedule based on RSMeans project duration data for {PROJECT_TYPES[projectType].label}. Add 15–25% for permitting complexity and supply chain conditions.
                  </p>
                </div>

                <div className="rounded-xl border border-border bg-card p-6">
                  <p className="text-xs font-bold font-mono tracking-widest text-muted-foreground mb-3 uppercase">
                    Continue Your Design with These Tools
                  </p>
                  <div className="space-y-2">
                    {[
                      { label: "EVM Calculator", path: "/evm-calculator", desc: "Track budget vs actuals during construction" },
                      { label: "Post Footing Calculator", path: "/carpenter-post-footing", desc: "Structural foundation sizing" },
                      { label: "Structural Fastener Torque", path: "/carpenter-fastener-torque", desc: "Steel connection and bolt specs" },
                      { label: "Wire Sizing Calculator", path: "/wire-sizing-calculator", desc: "NEC service entrance and distribution sizing" },
                      { label: "Transformer Sizing (NEC 450)", path: "/transformer-sizing", desc: "Building electrical service design" },
                    ].map(t => (
                      <a key={t.path} href={t.path} className="flex items-center gap-3 p-3 rounded-lg border border-border hover:border-primary/50 hover:bg-primary/5 transition-colors group">
                        <ChevronRight className="w-4 h-4 text-primary shrink-0" />
                        <div>
                          <p className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">{t.label}</p>
                          <p className="text-xs text-muted-foreground">{t.desc}</p>
                        </div>
                      </a>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="mt-10 rounded-xl border border-border bg-card p-6 text-xs text-muted-foreground leading-relaxed">
          <strong className="text-foreground">Methodology:</strong> Construction cost ranges based on RSMeans Building Construction Cost Data (2024). Quality factors: Economy ×0.80, Standard ×1.00, Premium ×1.25, Luxury ×1.60. Location factors from RS Means City Cost Index. Soft costs (A/E, permits, testing, legal, FF&E) typically run 15–22% of hard cost plus contingency. Contingency reflects design stage uncertainty: 5–10% at DD, 10–20% at SD, 15–25% at conceptual. Financing carry is a simple interest approximation on total loan amount over the construction period.{" "}
          <strong>Not for bid purposes.</strong> Suitable for capital budget requests, board approvals, lender feasibility reviews, and go/no-go decisions at RIBA Stage 1 / DBIA Stage 1.
        </div>
      </div>
    </div>
  );
}
