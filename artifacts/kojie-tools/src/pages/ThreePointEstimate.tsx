import { useState, useMemo, useCallback } from "react";
import { Calculator, Plus, Trash2, Info, TrendingUp, BarChart2 } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

const fmtM = (v: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(v);

const parseNum = (s: string) => parseFloat(s.replace(/,/g, "")) || 0;

interface WorkPackage {
  id: string;
  name: string;
  optimistic: string;
  mostLikely: string;
  pessimistic: string;
  confidence: string;
}

const emptyWP = (): WorkPackage => ({
  id: crypto.randomUUID(),
  name: "",
  optimistic: "",
  mostLikely: "",
  pessimistic: "",
  confidence: "80",
});

const DIST_OPTIONS = [
  { label: "PERT / Beta (default)", value: "pert" },
  { label: "Triangular", value: "triangular" },
];

function normalInv(p: number): number {
  const a1 = -3.969683028665376e+01, a2 = 2.209460984245205e+02;
  const a3 = -2.759285104469687e+02, a4 = 1.383577518672690e+02;
  const a5 = -3.066479806614716e+01, a6 = 2.506628277459239e+00;
  const b1 = -5.447609879822406e+01, b2 = 1.615858368580409e+02;
  const b3 = -1.556989798598866e+02, b4 = 6.680131188771972e+01;
  const b5 = -1.328068155288572e+01;
  const c1 = -7.784894002430293e-03, c2 = -3.223964580411365e-01;
  const c3 = -2.400758277161838e+00, c4 = -2.549732539343734e+00;
  const c5 = 4.374664141464968e+00, c6 = 2.938163982698783e+00;
  const d1 = 7.784695709041462e-03, d2 = 3.224671290700398e-01;
  const d3 = 2.445134137142996e+00, d4 = 3.754408661907416e+00;
  const pLow = 0.02425, pHigh = 1 - pLow;
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  if (p < pLow) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c1*q+c2)*q+c3)*q+c4)*q+c5)*q+c6) / ((((d1*q+d2)*q+d3)*q+d4)*q+1);
  }
  if (p <= pHigh) {
    const q = p - 0.5, r = q*q;
    return (((((a1*r+a2)*r+a3)*r+a4)*r+a5)*r+a6)*q / (((((b1*r+b2)*r+b3)*r+b4)*r+b5)*r+1);
  }
  const q = Math.sqrt(-2*Math.log(1-p));
  return -(((((c1*q+c2)*q+c3)*q+c4)*q+c5)*q+c6) / ((((d1*q+d2)*q+d3)*q+d4)*q+1);
}

export default function ThreePointEstimate() {
  const [packages, setPackages] = useState<WorkPackage[]>([emptyWP(), emptyWP()]);
  const [distType, setDistType] = useState<"pert" | "triangular">("pert");
  const [showRef, setShowRef] = useState(false);

  const addWP    = useCallback(() => setPackages(p => [...p, emptyWP()]), []);
  const removeWP = useCallback((id: string) => setPackages(p => p.filter(x => x.id !== id)), []);
  const updateWP = useCallback((id: string, field: keyof WorkPackage, val: string) =>
    setPackages(p => p.map(x => x.id === id ? { ...x, [field]: val } : x)), []);

  const parsed = useMemo(() => packages.map(wp => {
    const O = parseNum(wp.optimistic);
    const M = parseNum(wp.mostLikely);
    const P = parseNum(wp.pessimistic);

    if (O <= 0 || M <= 0 || P <= 0 || O > M || M > P) return { ...wp, O, M, P, valid: false, mean: 0, stdDev: 0, variance: 0 };

    const mean    = distType === "pert"
      ? (O + 4 * M + P) / 6
      : (O + M + P) / 3;
    const stdDev  = (P - O) / 6;
    const variance = stdDev * stdDev;

    return { ...wp, O, M, P, valid: true, mean, stdDev, variance };
  }), [packages, distType]);

  const valid = parsed.filter(p => p.valid);

  const totals = useMemo(() => {
    if (valid.length === 0) return null;
    const totalMean = valid.reduce((s, p) => s + p.mean, 0);
    const totalVar  = valid.reduce((s, p) => s + p.variance, 0);
    const totalSD   = Math.sqrt(totalVar);
    const totalMin  = valid.reduce((s, p) => s + p.O, 0);
    const totalMax  = valid.reduce((s, p) => s + p.P, 0);

    const pcts = [0.10, 0.20, 0.50, 0.80, 0.90];
    const percentiles = pcts.map(p => ({
      label: `P${Math.round(p * 100)}`,
      value: totalMean + totalSD * normalInv(p),
    }));

    return { totalMean, totalSD, totalVar, totalMin, totalMax, percentiles };
  }, [valid]);

  const CONFIDENCE_LABELS: Record<string, string> = {
    "80": "P80 — 80% confidence",
    "85": "P85 — 85% confidence",
    "90": "P90 — 90% confidence",
    "95": "P95 — 95% confidence",
  };

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-gray-100 py-8 px-4">
      <SiteMeta
        title="Three-Point PERT Estimating Calculator | Monte Carlo Contingency | kojie.works"
        description="Three-point estimating using PERT (Beta) or Triangular distribution. Calculates mean, standard deviation, and P10/P50/P80/P90 percentile ranges for project cost estimates. Per AACE RP 40R-08 and PMBOK."
        canonical={`${BASE_URL}/three-point-estimate`}
      />

      {/* Header */}
      <div className="max-w-6xl mx-auto mb-8">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-xl bg-purple-500/10 border border-purple-500/20">
            <Calculator className="w-7 h-7 text-purple-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">Three-Point PERT Estimating</h1>
            <p className="text-gray-400 mt-1">PERT (Beta) and Triangular distributions · P10/P50/P80/P90 percentile ranges · Per AACE RP 40R-08, AACE 18R-97, PMBOK 7th</p>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto space-y-6">

        {/* Distribution selector */}
        <div className="bg-[#111] border border-gray-800 rounded-xl p-5">
          <div className="flex items-center gap-4">
            <div className="text-sm text-gray-400 font-semibold uppercase tracking-wider">Distribution Method</div>
            <div className="flex gap-2">
              {DIST_OPTIONS.map(opt => (
                <button
                  key={opt.value}
                  onClick={() => setDistType(opt.value as "pert" | "triangular")}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold border transition-all ${
                    distType === opt.value
                      ? "bg-purple-500/20 border-purple-500/50 text-purple-300"
                      : "bg-transparent border-gray-700 text-gray-400 hover:border-gray-600"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="text-xs text-gray-500 ml-auto">
              {distType === "pert" ? "Mean = (O + 4M + P) / 6 · Used for projects per PMI/AACE" : "Mean = (O + M + P) / 3 · Used when all values equally weighted"}
            </div>
          </div>
        </div>

        {/* Summary Tiles */}
        {totals && (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            {[
              { label: "Estimated Mean", value: fmtM(totals.totalMean), sub: "Most likely project cost", color: "text-purple-400" },
              ...totals.percentiles.map(p => ({
                label: p.label,
                value: fmtM(p.value),
                sub: p.label === "P50" ? "50% confidence (median)" : p.label === "P80" ? "80% confidence — AACE target" : p.label === "P90" ? "90% confidence — conservative" : `${p.label} confidence`,
                color: p.label === "P80" ? "text-orange-400" : p.label === "P90" ? "text-red-400" : "text-purple-400",
              })),
            ].map(t => (
              <div key={t.label} className="bg-[#111] border border-gray-800 rounded-xl p-4">
                <div className="text-xs text-gray-400 uppercase tracking-wider mb-1">{t.label}</div>
                <div className={`text-xl font-bold ${t.color}`}>{t.value}</div>
                <div className="text-xs text-gray-500 mt-1">{t.sub}</div>
              </div>
            ))}
          </div>
        )}

        {/* Work Package Table */}
        <div className="bg-[#111] border border-gray-800 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800">
            <div className="flex items-center gap-2">
              <BarChart2 className="w-4 h-4 text-purple-400" />
              <span className="font-semibold text-white">Work Packages / WBS Elements</span>
            </div>
            <button onClick={addWP} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-purple-500/10 border border-purple-500/30 text-purple-400 text-sm hover:bg-purple-500/20 transition-colors">
              <Plus className="w-4 h-4" /> Add Work Package
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-800 text-gray-400 text-xs uppercase tracking-wider">
                  <th className="text-left px-3 py-3 min-w-[200px]">Work Package</th>
                  <th className="text-right px-3 py-3 w-32">Optimistic (O)</th>
                  <th className="text-right px-3 py-3 w-32">Most Likely (M)</th>
                  <th className="text-right px-3 py-3 w-32">Pessimistic (P)</th>
                  <th className="text-right px-3 py-3 w-28">PERT Mean</th>
                  <th className="text-right px-3 py-3 w-24">Std Dev σ</th>
                  <th className="text-right px-3 py-3 w-28">Range (O–P)</th>
                  <th className="w-8 px-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800/50">
                {parsed.map((wp) => (
                  <tr key={wp.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="px-3 py-2">
                      <input
                        className="w-full bg-transparent border-b border-gray-700 focus:border-purple-500 outline-none text-gray-200 placeholder-gray-600 py-0.5"
                        placeholder="e.g. Decontamination — Level 2 surfaces"
                        value={wp.name}
                        onChange={e => updateWP(wp.id, "name", e.target.value)}
                      />
                    </td>
                    {(["optimistic", "mostLikely", "pessimistic"] as const).map(f => (
                      <td key={f} className="px-3 py-2">
                        <input
                          type="number" min="0"
                          className="w-full bg-[#0a0a0a] border border-gray-700 rounded px-2 py-1 text-right text-gray-200 focus:border-purple-500 outline-none"
                          placeholder={f === "optimistic" ? "50000" : f === "mostLikely" ? "120000" : "300000"}
                          value={wp[f]}
                          onChange={e => updateWP(wp.id, f, e.target.value)}
                        />
                      </td>
                    ))}
                    <td className="px-3 py-2 text-right text-purple-300 font-semibold">
                      {wp.valid ? fmtM(wp.mean) : <span className="text-gray-600">—</span>}
                    </td>
                    <td className="px-3 py-2 text-right text-gray-300">
                      {wp.valid ? fmtM(wp.stdDev) : <span className="text-gray-600">—</span>}
                    </td>
                    <td className="px-3 py-2 text-right text-gray-400 text-xs">
                      {wp.valid ? `${fmtM(wp.O)} – ${fmtM(wp.P)}` : <span className="text-gray-600">—</span>}
                    </td>
                    <td className="px-2 py-2">
                      {packages.length > 1 && (
                        <button onClick={() => removeWP(wp.id)} className="text-gray-600 hover:text-red-400 transition-colors">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              {totals && (
                <tfoot>
                  <tr className="border-t-2 border-gray-700 bg-[#0d0d0d] font-semibold">
                    <td className="px-3 py-2 text-gray-300 uppercase tracking-wider text-xs">Project Total</td>
                    <td className="px-3 py-2 text-right text-gray-400">{fmtM(totals.totalMin)}</td>
                    <td className="px-3 py-2 text-right text-purple-400">{fmtM(totals.totalMean)}</td>
                    <td className="px-3 py-2 text-right text-gray-400">{fmtM(totals.totalMax)}</td>
                    <td className="px-3 py-2 text-right text-purple-300 font-bold">{fmtM(totals.totalMean)}</td>
                    <td className="px-3 py-2 text-right text-gray-300">{fmtM(totals.totalSD)}</td>
                    <td className="px-3 py-2 text-right text-gray-400 text-xs">{fmtM(totals.totalMin)} – {fmtM(totals.totalMax)}</td>
                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>

        {/* Percentile distribution bar */}
        {totals && (
          <div className="bg-[#111] border border-gray-800 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-5">
              <TrendingUp className="w-4 h-4 text-purple-400" />
              <span className="font-semibold text-white">Cost Range Distribution</span>
              <span className="text-xs text-gray-500">Central Limit Theorem applies — sum of work packages approximates Normal distribution</span>
            </div>

            {/* Visual distribution bar */}
            <div className="relative h-16 mb-6">
              {(() => {
                const { totalMean, totalSD, totalMin, totalMax } = totals;
                const p10 = totalMean + totalSD * normalInv(0.10);
                const p50 = totalMean;
                const p80 = totalMean + totalSD * normalInv(0.80);
                const p90 = totalMean + totalSD * normalInv(0.90);
                const range = totalMax - totalMin || 1;
                const toX = (v: number) => Math.max(0, Math.min(100, ((v - totalMin) / range) * 100));

                return (
                  <div className="relative w-full h-full">
                    <div className="absolute bottom-0 left-0 right-0 h-4 rounded-full overflow-hidden bg-gray-800">
                      <div className="h-full w-full" style={{
                        background: "linear-gradient(to right, #dc2626 0%, #f59e0b 25%, #22c55e 50%, #f59e0b 75%, #dc2626 100%)"
                      }} />
                    </div>
                    {[
                      { label: "P10", val: p10, color: "text-red-400" },
                      { label: "P50", val: p50, color: "text-green-400" },
                      { label: "P80", val: p80, color: "text-orange-400" },
                      { label: "P90", val: p90, color: "text-red-400" },
                    ].map(m => (
                      <div key={m.label} className="absolute bottom-4" style={{ left: `${toX(m.val)}%`, transform: "translateX(-50%)" }}>
                        <div className="w-0.5 h-6 bg-white/40 mx-auto" />
                        <div className={`text-xs font-bold ${m.color} whitespace-nowrap mt-0.5 text-center`}>{m.label}</div>
                        <div className="text-xs text-gray-400 whitespace-nowrap text-center">{fmtM(m.val)}</div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mt-4">
              {totals.percentiles.map(p => {
                const delta = p.value - totals.totalMean;
                return (
                  <div key={p.label} className="rounded-lg p-3 bg-[#0d0d0d] border border-gray-800">
                    <div className="text-xs text-gray-400 mb-1">{p.label}</div>
                    <div className="text-lg font-bold text-purple-300">{fmtM(p.value)}</div>
                    <div className={`text-xs mt-1 ${delta >= 0 ? "text-yellow-400" : "text-green-400"}`}>
                      {delta >= 0 ? "+" : ""}{fmtM(delta)} vs mean
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 p-3 bg-[#0d0d0d] rounded-xl border border-purple-500/20 text-xs text-gray-400">
              <span className="text-purple-400 font-semibold">AACE RP 40R-08 contingency recommendation: </span>
              P80 = <span className="text-orange-400 font-bold">{fmtM(totals.totalMean + totals.totalSD * normalInv(0.80))}</span>
              {" "}(contingency = <span className="text-orange-400 font-bold">{fmtM(totals.totalSD * normalInv(0.80) - totals.totalSD * normalInv(0.50))}</span> above P50 median).
              Use P90 for DOE/NRC nuclear D&D projects. The PERT σ = (P − O)/6 per individual package; project-level σ = √(Σσᵢ²) per Central Limit Theorem.
            </div>
          </div>
        )}

        {/* Reference */}
        <div className="bg-[#111] border border-gray-800 rounded-xl overflow-hidden">
          <button className="w-full flex items-center justify-between px-5 py-4 hover:bg-white/[0.02] transition-colors" onClick={() => setShowRef(r => !r)}>
            <div className="flex items-center gap-2">
              <Info className="w-4 h-4 text-gray-400" />
              <span className="text-sm font-semibold text-gray-300">PERT Methodology & Accuracy Reference</span>
            </div>
            <span className="text-gray-500 text-sm">{showRef ? "Hide" : "Show"}</span>
          </button>
          {showRef && (
            <div className="px-5 pb-5 text-xs text-gray-400 space-y-2 border-t border-gray-800 pt-4">
              <p><span className="text-white font-semibold">PERT Mean (Beta distribution)</span>: μ = (O + 4M + P) / 6. The factor of 4 for Most Likely weights it heavily, reflecting the Beta distribution's mode. Used by PMI PMBOK, AACE, and NASA for project cost estimating.</p>
              <p><span className="text-white font-semibold">Triangular Mean</span>: μ = (O + M + P) / 3. Simpler, assumes equal weighting. Use when you have no basis for assuming Most Likely is more probable than the extremes.</p>
              <p><span className="text-white font-semibold">Standard Deviation</span>: σ = (P − O) / 6. Derived from the Beta distribution's six-sigma range. This is the same formula used in network schedule (CPM) critical path uncertainty analysis.</p>
              <p><span className="text-white font-semibold">Project-Level Aggregation</span>: By the Central Limit Theorem, when multiple independent work packages are summed, the project total approximates a Normal distribution with μ_total = Σμᵢ and σ_total = √(Σσᵢ²). This allows calculation of project-level percentiles using the Normal inverse (Φ⁻¹).</p>
              <p><span className="text-white font-semibold">AACE Estimate Class Accuracy</span>: Class 5 (−20%/+50%), Class 4 (−15%/+30%), Class 3 (−10%/+20%), Class 2 (−5%/+15%), Class 1 (−3%/+10%). The optimistic/pessimistic spread should reflect the applicable estimate class range.</p>
              <p><span className="text-white font-semibold">Standards</span>: AACE RP 40R-08 (Contingency Estimating), AACE RP 18R-97 (Estimate Classification), AACE RP 17R-97 (Process industry classification), PMBOK 7th ed Schedule/Cost management, PMI Practice Standard for Scheduling 3rd ed.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
