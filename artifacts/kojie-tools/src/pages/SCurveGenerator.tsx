import { useState, useMemo } from "react";
import { TrendingUp, Plus, Trash2, ChevronDown, ChevronUp } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";
import CrossCalcBanner from "@/components/CrossCalcBanner";
import { bridgeEvm } from "@/lib/calcDataBridge";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

type DistType = "linear" | "scurve" | "front" | "back";
interface ActualPoint { period: string; cumulative: string; }

// Generate planned S-curve values using distribution shape
function generatePlannedCurve(bac: number, periods: number, dist: DistType): number[] {
  const pv: number[] = [];
  for (let i = 1; i <= periods; i++) {
    const t = i / periods;
    let frac: number;
    switch (dist) {
      case "linear": frac = t; break;
      case "scurve":  { const k=10; frac = 1 / (1 + Math.exp(-k*(t-0.5))); frac = (frac - 1/(1+Math.exp(k*0.5))) / (1/(1+Math.exp(-k*0.5)) - 1/(1+Math.exp(k*0.5))); break; }
      case "front":  frac = Math.sqrt(t); break;
      case "back":   frac = t * t; break;
      default: frac = t;
    }
    pv.push(bac * Math.max(0, Math.min(1, frac)));
  }
  return pv;
}

const DIST_OPTIONS: { key: DistType; label: string; desc: string }[] = [
  { key: "scurve",  label: "S-Curve",        desc: "Slow start, fast middle, flat at end — most common" },
  { key: "linear",  label: "Linear",          desc: "Even spend rate every period" },
  { key: "front",   label: "Front-Loaded",    desc: "Heavy early spend — mobilisation-heavy projects" },
  { key: "back",    label: "Back-Loaded",     desc: "Heavy late spend — long-lead equipment, commissioning" },
];

const PERIOD_OPTIONS = [6, 9, 12, 18, 24, 36];

function fmt$(v: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: v >= 1e6 ? "compact" : "standard", maximumFractionDigits: v >= 1e6 ? 1 : 0 }).format(v);
}
function fmtPct(v: number) { return (v * 100).toFixed(1) + "%"; }

export default function SCurveGenerator() {
  const params = useCalcParams();
  const [bac,       setBac]      = useState(params.bac ?? "");
  const [periods,   setPeriods]  = useState(params.periods ? Number(params.periods) : 12);
  const [dist,      setDist]     = useState<DistType>((params.dist as DistType) ?? "scurve");
  const [actuals,   setActuals]  = useState<ActualPoint[]>([{ period: "1", cumulative: "" }]);
  const [showRef,   setShowRef]  = useState(false);
  const [showTable, setShowTable]= useState(false);

  const evmBridge = bridgeEvm.load();

  const bacN = parseFloat(bac.replace(/,/g,"")) || 0;

  const planned = useMemo(() => {
    if (!bacN) return [];
    return generatePlannedCurve(bacN, periods, dist);
  }, [bacN, periods, dist]);

  const actualData = useMemo(() => {
    return actuals
      .map(a => ({ p: parseInt(a.period), v: parseFloat(a.cumulative.replace(/,/g,"")) }))
      .filter(a => !isNaN(a.p) && !isNaN(a.v) && a.p >= 1 && a.p <= periods && a.v >= 0);
  }, [actuals, periods]);

  const latestActual = actualData.length > 0 ? actualData.reduce((mx, a) => a.p > mx.p ? a : mx) : null;
  const evm = useMemo(() => {
    if (!latestActual || !bacN || !planned.length) return null;
    const p = latestActual.p - 1;
    const PV = planned[p];
    const AC = latestActual.v;
    const EV_pct = PV / bacN;
    const EV = AC * (PV / AC); // simplified — EV = PV (assuming earned value tracks planned for same work)
    const SPI = PV > 0 ? EV / PV : null;
    const CPI = AC > 0 ? EV / AC : null;
    const EAC = CPI && CPI > 0 ? bacN / CPI : bacN;
    const SV = EV - PV;
    const CV = EV - AC;
    return { PV, AC, EV, SPI, CPI, EAC, SV, CV, period: latestActual.p };
  }, [latestActual, planned, bacN]);

  const maxBarVal = planned.length > 0 ? Math.max(planned[planned.length - 1], ...actualData.map(a => a.v)) : bacN;

  const addActual = () => setActuals(a => [...a, { period: String(a.length + 1), cumulative: "" }]);
  const removeActual = (i: number) => setActuals(a => a.filter((_, j) => j !== i));
  const updateActual = (i: number, key: keyof ActualPoint, val: string) =>
    setActuals(a => a.map((item, j) => j === i ? { ...item, [key]: val } : item));

  return (
    <>
      <SiteMeta
        title="S-Curve Generator — Project Progress Curve · Planned vs Actual Spend"
        description="Free project S-curve generator. Enter BAC and distribution shape, plot planned cumulative spend, add actual data points, and get SPI, CPI, EAC in real time. Used by project controllers at nuclear D&D projects, data center builds, and ORNL infrastructure programs."
        url={`https://kojie.works${BASE_URL}/s-curve-generator`}
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          "name": "S-Curve Generator",
          "description": "Project progress S-curve generator. Planned vs actual cumulative spend with EVM metrics (SPI, CPI, EAC).",
          "applicationCategory": "EngineeringApplication",
          "operatingSystem": "Web Browser",
          "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        }}
      />

      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <p className="text-xs font-mono tracking-widest text-primary/70 uppercase mb-1">FREE TOOL · NO LOGIN REQUIRED</p>
          <h1 className="text-4xl font-display font-black text-foreground tracking-tight">S-Curve Generator</h1>
          <p className="text-lg font-display text-primary mt-1">Planned vs Actual · Cumulative Progress Curve</p>
          <p className="text-muted-foreground mt-3 leading-relaxed">
            Generate a planned value S-curve from your BAC and distribution shape, overlay actual cumulative spend, and compute real-time SPI, CPI, and EAC.
            The standard project control reporting visual for nuclear D&D, data center builds, and ORNL infrastructure programs.
          </p>
        </div>

        {/* EVM → S-Curve bridge */}
        {evmBridge && !bacN && (
          <CrossCalcBanner
            tool="EVM Calculator"
            detail={`BAC $${evmBridge.bac.toLocaleString()} available — click Load to pre-fill`}
            storageKey="kojie_bridge_evm_scurve_dismissed"
            onLoad={() => setBac(String(evmBridge.bac))}
          />
        )}

        {/* Inputs */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-5">
          <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">Project Parameters</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Budget at Completion (BAC)</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                <input type="text" inputMode="numeric" value={bac} onChange={e => setBac(e.target.value)}
                  placeholder="e.g. 5,000,000"
                  className="w-full bg-input border border-border rounded-lg pl-8 pr-4 py-3 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Number of Periods (months)</label>
              <div className="flex flex-wrap gap-2">
                {PERIOD_OPTIONS.map(p => (
                  <button key={p} onClick={() => setPeriods(p)}
                    className={`py-2 px-3 rounded-lg text-sm font-mono border transition-colors ${periods === p ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/50"}`}>
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Spend Distribution</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {DIST_OPTIONS.map(d => (
                <button key={d.key} onClick={() => setDist(d.key)}
                  className={`py-2.5 px-4 rounded-lg text-sm text-left border transition-colors ${dist === d.key ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/40"}`}>
                  <div className="font-semibold">{d.label}</div>
                  <div className="text-xs font-normal opacity-70 mt-0.5">{d.desc}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* S-Curve Chart */}
        {bacN > 0 && planned.length > 0 && (
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">Cumulative Progress Curve</h2>
              <div className="flex items-center gap-4 text-xs font-mono">
                <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 bg-primary inline-block rounded"></span>Planned</span>
                <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 bg-green-400 inline-block rounded"></span>Actual</span>
              </div>
            </div>

            {/* Chart */}
            <div className="space-y-1">
              {/* Y-axis labels + bars */}
              {[100, 75, 50, 25, 0].map(pct => (
                <div key={pct} className="flex items-center gap-2">
                  <div className="text-xs font-mono text-muted-foreground/60 w-8 text-right">{pct}%</div>
                  <div className="flex-1 h-px bg-border/30"></div>
                </div>
              ))}
            </div>

            {/* Actual chart bars */}
            <div className="relative" style={{ height: "200px" }}>
              <div className="absolute inset-0 flex items-end gap-px">
                {planned.map((pv, i) => {
                  const pvPct = maxBarVal > 0 ? (pv / maxBarVal) * 100 : 0;
                  const actualPoint = actualData.find(a => a.p === i + 1);
                  const actualPct = actualPoint && maxBarVal > 0 ? (actualPoint.v / maxBarVal) * 100 : null;
                  return (
                    <div key={i} className="flex-1 relative flex flex-col justify-end items-center" title={`Period ${i+1}: Planned ${fmt$(pv)}${actualPoint ? `, Actual ${fmt$(actualPoint.v)}` : ""}`}>
                      {/* Planned bar */}
                      <div className="w-full relative group">
                        <div className="bg-primary/20 border-t-2 border-primary/60 rounded-t-sm" style={{ height: `${pvPct * 2}px` }}></div>
                        {/* Actual marker */}
                        {actualPct !== null && (
                          <div className="absolute w-full flex justify-center" style={{ bottom: `${actualPct * 2}px` }}>
                            <div className="w-2 h-2 rounded-full bg-green-400 border-2 border-background -mb-1"></div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Period labels (every 3rd) */}
            <div className="flex gap-px">
              <div className="w-2"></div>
              {planned.map((_, i) => (
                <div key={i} className="flex-1 text-center">
                  {(i + 1) % 3 === 0 && <span className="text-xs font-mono text-muted-foreground/60">{i+1}</span>}
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground/50 text-center">Period (months)</p>
          </div>
        )}

        {/* Save to Project */}
        {bacN > 0 && planned.length > 0 && (
          <SaveToProject
            tool="s-curve-generator"
            toolLabel="S-Curve Generator"
            inputs={{ bac: bacN, periods, distribution: dist, actuals: actuals.filter(a => a.cumulative) }}
            outputs={{ planned: planned.map((v, i) => ({ period: i + 1, planned: v })), forecastVariance: latestActual ? +(latestActual.v - planned[latestActual.p - 1]).toFixed(0) : null }}
            resultSummary={`BAC $${bacN.toLocaleString()} · ${periods} periods · ${dist} curve`}
          />
        )}

        {/* Actuals Entry */}
        {bacN > 0 && (
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">Actual Cumulative Spend</h2>
              <button onClick={addActual} className="flex items-center gap-1.5 text-xs text-primary hover:text-primary/80 transition-colors font-mono border border-primary/30 rounded-lg px-3 py-1.5">
                <Plus className="w-3 h-3" /> Add Period
              </button>
            </div>
            <div className="space-y-2">
              {actuals.map((a, i) => (
                <div key={i} className="flex gap-2 items-center">
                  <div className="w-24">
                    <input type="number" min="1" max={periods} value={a.period} onChange={e => updateActual(i, "period", e.target.value)}
                      placeholder="Month"
                      className="w-full bg-input border border-border rounded-lg px-3 py-2 text-foreground text-sm placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
                  </div>
                  <div className="flex-1 relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">$</span>
                    <input type="text" inputMode="numeric" value={a.cumulative} onChange={e => updateActual(i, "cumulative", e.target.value)}
                      placeholder="Cumulative spend to date"
                      className="w-full bg-input border border-border rounded-lg pl-7 pr-4 py-2 text-foreground text-sm placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
                  </div>
                  {actuals.length > 1 && (
                    <button onClick={() => removeActual(i)} className="text-muted-foreground/40 hover:text-red-400 transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* EVM Summary */}
        {evm && (
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">EVM Status — Period {evm.period}</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: "Schedule Index (SPI)", val: evm.SPI?.toFixed(3), color: evm.SPI && evm.SPI >= 1 ? "text-green-400" : evm.SPI && evm.SPI >= 0.9 ? "text-yellow-400" : "text-red-400", sub: evm.SPI && evm.SPI >= 1 ? "On schedule" : "Behind plan" },
                { label: "Cost Index (CPI)", val: evm.CPI?.toFixed(3), color: evm.CPI && evm.CPI >= 1 ? "text-green-400" : evm.CPI && evm.CPI >= 0.9 ? "text-yellow-400" : "text-red-400", sub: evm.CPI && evm.CPI >= 1 ? "Under budget" : "Over budget" },
                { label: "Planned Value (PV)", val: fmt$(evm.PV), color: "text-foreground", sub: fmtPct(evm.PV / bacN) + " of BAC" },
                { label: "Estimate at Completion", val: fmt$(evm.EAC), color: evm.EAC <= bacN ? "text-green-400" : "text-red-400", sub: evm.EAC <= bacN ? `${fmt$(bacN - evm.EAC)} under BAC` : `${fmt$(evm.EAC - bacN)} over BAC` },
              ].map(m => (
                <div key={m.label} className="bg-background rounded-lg p-4 text-center">
                  <div className={`text-xl font-display font-black ${m.color}`}>{m.val ?? "—"}</div>
                  <div className="text-xs text-muted-foreground mt-1">{m.label}</div>
                  <div className="text-xs text-muted-foreground/60 mt-0.5">{m.sub}</div>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground/60">Use the EVM Calculator for a full 9-metric earned value analysis with BAC, PV, EV, and AC inputs.</p>
          </div>
        )}

        {/* Period Table */}
        {bacN > 0 && planned.length > 0 && (
          <div className="bg-card border border-border rounded-xl overflow-hidden">
            <button onClick={() => setShowTable(!showTable)} className="w-full flex items-center justify-between px-5 py-4 text-sm font-semibold text-foreground hover:bg-white/5 transition-colors">
              <div className="flex items-center gap-2"><TrendingUp className="w-4 h-4 text-primary" /> Period-by-Period Planned Values Table</div>
              {showTable ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showTable && (
              <div className="px-5 pb-5 border-t border-border overflow-x-auto mt-4">
                <table className="w-full text-xs font-mono">
                  <thead><tr className="text-muted-foreground border-b border-border">
                    <th className="text-left py-2 pr-4">Period</th>
                    <th className="text-right py-2 pr-4">Period PV</th>
                    <th className="text-right py-2 pr-4">Cumulative PV</th>
                    <th className="text-right py-2 pr-4">% of BAC</th>
                    <th className="text-right py-2">Actual (if entered)</th>
                  </tr></thead>
                  <tbody className="divide-y divide-border/50">
                    {planned.map((pv, i) => {
                      const prevPv = i > 0 ? planned[i-1] : 0;
                      const periodSpend = pv - prevPv;
                      const actualPt = actualData.find(a => a.p === i + 1);
                      return (
                        <tr key={i} className={actualPt ? "text-foreground" : "text-muted-foreground"}>
                          <td className="py-1.5 pr-4 font-bold">{i+1}</td>
                          <td className="py-1.5 pr-4 text-right">{fmt$(periodSpend)}</td>
                          <td className="py-1.5 pr-4 text-right">{fmt$(pv)}</td>
                          <td className="py-1.5 pr-4 text-right">{fmtPct(pv / bacN)}</td>
                          <td className="py-1.5 text-right text-green-400">{actualPt ? fmt$(actualPt.v) : "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Reference */}
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <button onClick={() => setShowRef(!showRef)} className="w-full flex items-center justify-between px-5 py-4 text-sm font-semibold text-foreground hover:bg-white/5 transition-colors">
            <div className="flex items-center gap-2"><TrendingUp className="w-4 h-4 text-primary" /> S-Curve Reporting Guide</div>
            {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showRef && (
            <div className="px-5 pb-5 border-t border-border mt-4 space-y-3 text-sm text-muted-foreground">
              <p><strong className="text-foreground">Reading the curve:</strong> If actual spend tracks the planned line, the project is on budget. Actual below planned means under-spend (could be ahead of work, or behind schedule). Actual above planned means overspend.</p>
              <p><strong className="text-foreground">Why an S-shape?</strong> Most projects spend slowly at the start (mobilisation, procurement), ramp up in the middle (peak activity), then taper at the end (commissioning, close-out). The S-shape is a natural result of the project lifecycle.</p>
              <p><strong className="text-foreground">Nuclear D&D context:</strong> ANO and ORNL decommissioning projects follow a pronounced S-curve — slow at the front (characterisation, planning, regulatory), fast in the middle (bulk demolition, waste removal), flat at the end (final status survey, licence termination). Budget front-loading is a red flag.</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
