import { useState, useMemo, useCallback } from "react";
import { AlertTriangle, Plus, Trash2, TrendingUp, Info, BarChart2, Shield } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

type RAG = "green" | "yellow" | "red";
const RAG_STYLE: Record<RAG, { border: string; bg: string; text: string; badge: string; label: string }> = {
  green:  { border: "border-green-500/30",  bg: "bg-green-500/10",  text: "text-green-400",  badge: "bg-green-500/20 text-green-300",  label: "Low" },
  yellow: { border: "border-yellow-500/30", bg: "bg-yellow-500/10", text: "text-yellow-400", badge: "bg-yellow-500/20 text-yellow-300", label: "Medium" },
  red:    { border: "border-red-500/30",    bg: "bg-red-500/10",    text: "text-red-400",    badge: "bg-red-500/20 text-red-300",    label: "High" },
};

const CATEGORIES = ["Cost", "Schedule", "Scope", "Technical", "Regulatory/Compliance", "Environmental", "Safety", "Resource", "Contractor", "Force Majeure"];

interface Risk {
  id: string;
  description: string;
  category: string;
  probability: string;
  costImpact: string;
  scheduleDays: string;
  treatment: string;
  owner: string;
}

const emptyRisk = (): Risk => ({
  id: crypto.randomUUID(),
  description: "",
  category: "Cost",
  probability: "",
  costImpact: "",
  scheduleDays: "",
  treatment: "Mitigate",
  owner: "",
});

function ragFromScore(score: number): RAG {
  if (score <= 5)  return "green";
  if (score <= 15) return "yellow";
  return "red";
}

function parseNum(s: string) { return parseFloat(s.replace(/,/g, "")) || 0; }

function monteCarlo(risks: { prob: number; impact: number }[], trials = 50000): { p50: number; p80: number; p90: number; mean: number } {
  const results: number[] = [];
  for (let t = 0; t < trials; t++) {
    let total = 0;
    for (const r of risks) {
      if (Math.random() < r.prob) total += r.impact;
    }
    results.push(total);
  }
  results.sort((a, b) => a - b);
  const mean = results.reduce((s, v) => s + v, 0) / results.length;
  return {
    mean,
    p50: results[Math.floor(trials * 0.50)],
    p80: results[Math.floor(trials * 0.80)],
    p90: results[Math.floor(trials * 0.90)],
  };
}

const fmtM = (v: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(v);

const PROBABILITY_LEVELS = [0.1, 0.3, 0.5, 0.7, 0.9];
const IMPACT_LEVELS      = [0.1, 0.3, 0.5, 0.7, 0.9];
const HEAT_LABEL = ["Very Low", "Low", "Medium", "High", "Very High"];

function heatColor(p: number, i: number): string {
  const score = p * i;
  if (score <= 0.06) return "bg-green-700/60";
  if (score <= 0.16) return "bg-yellow-600/60";
  if (score <= 0.35) return "bg-orange-600/60";
  return "bg-red-700/60";
}

export default function RiskRegister() {
  const [risks, setRisks] = useState<Risk[]>([emptyRisk()]);
  const [showMatrix, setShowMatrix] = useState(false);
  const [showRef, setShowRef] = useState(false);
  const [ran, setRan] = useState(false);

  const addRisk = useCallback(() => setRisks(r => [...r, emptyRisk()]), []);
  const removeRisk = useCallback((id: string) => setRisks(r => r.filter(x => x.id !== id)), []);
  const updateRisk = useCallback((id: string, field: keyof Risk, val: string) =>
    setRisks(r => r.map(x => x.id === id ? { ...x, [field]: val } : x)), []);

  const parsed = useMemo(() => risks.map(r => {
    const prob   = parseNum(r.probability) / 100;
    const impact = parseNum(r.costImpact);
    const days   = parseNum(r.scheduleDays);
    const ev     = prob * impact;
    const probScore  = Math.ceil(prob / 0.2);
    const impScore   = impact === 0 ? 0 : Math.ceil(Math.min(impact / (Math.max(...risks.map(x => parseNum(x.costImpact))) || 1), 1) * 5);
    const score  = probScore * impScore;
    const rag    = ragFromScore(score);
    return { ...r, prob, impact, days, ev, score, rag };
  }), [risks]);

  const totalEV    = parsed.reduce((s, r) => s + r.ev, 0);
  const totalDays  = parsed.reduce((s, r) => s + r.prob * r.days, 0);
  const validRisks = parsed.filter(r => r.prob > 0 && r.impact > 0);

  const mc = useMemo(() => {
    if (!ran || validRisks.length === 0) return null;
    return monteCarlo(validRisks.map(r => ({ prob: r.prob, impact: r.impact })));
  }, [ran, validRisks]);

  const highRisks = parsed.filter(r => r.rag === "red").length;
  const medRisks  = parsed.filter(r => r.rag === "yellow").length;

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-gray-100 py-8 px-4">
      <SiteMeta
        title="Risk Register & Monte Carlo Simulator | Project Controls | kojie.works"
        description="Project risk register with probability × impact matrix, Expected Value (EV) calculation, and Monte Carlo simulation producing P50/P80/P90 contingency ranges. Per ISO 31000 and AACE RP 40R-08."
        canonical={`${BASE_URL}/risk-register`}
      />

      {/* Header */}
      <div className="max-w-7xl mx-auto mb-8">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-xl bg-orange-500/10 border border-orange-500/20">
            <Shield className="w-7 h-7 text-orange-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">Risk Register & Monte Carlo Simulator</h1>
            <p className="text-gray-400 mt-1">Probability × Impact matrix · Expected Value (EV) · P50/P80/P90 contingency · Per ISO 31000 & AACE RP 40R-08</p>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto space-y-6">

        {/* Summary Tiles */}
        {validRisks.length > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: "Risks Registered", value: String(risks.length), sub: `${highRisks} high / ${medRisks} medium` },
              { label: "Total Expected Value", value: fmtM(totalEV), sub: "Probability-weighted cost" },
              { label: "Expected Schedule Impact", value: `${totalDays.toFixed(1)} days`, sub: "Probability-weighted delay" },
              { label: "P90 Contingency", value: mc ? fmtM(mc.p90) : "Run simulation →", sub: mc ? "90th percentile Monte Carlo" : "50,000 trials" },
            ].map(t => (
              <div key={t.label} className="bg-[#111] border border-gray-800 rounded-xl p-4">
                <div className="text-xs text-gray-500 uppercase tracking-wider mb-1">{t.label}</div>
                <div className="text-xl font-bold text-orange-400">{t.value}</div>
                <div className="text-xs text-gray-500 mt-1">{t.sub}</div>
              </div>
            ))}
          </div>
        )}

        {/* Risk Register Table */}
        <div className="bg-[#111] border border-gray-800 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-orange-400" />
              <span className="font-semibold text-white">Risk Register</span>
            </div>
            <button onClick={addRisk} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-orange-500/10 border border-orange-500/30 text-orange-400 text-sm hover:bg-orange-500/20 transition-colors">
              <Plus className="w-4 h-4" /> Add Risk
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-800 text-gray-400 text-xs uppercase tracking-wider">
                  <th className="text-left px-3 py-3 w-8">#</th>
                  <th className="text-left px-3 py-3 min-w-[220px]">Risk Description</th>
                  <th className="text-left px-3 py-3 w-36">Category</th>
                  <th className="text-left px-3 py-3 w-24">Prob %</th>
                  <th className="text-left px-3 py-3 w-32">Cost Impact $</th>
                  <th className="text-left px-3 py-3 w-28">Sched Days</th>
                  <th className="text-left px-3 py-3 w-28">Treatment</th>
                  <th className="text-left px-3 py-3 w-28">Owner</th>
                  <th className="text-center px-3 py-3 w-20">EV</th>
                  <th className="text-center px-3 py-3 w-20">Status</th>
                  <th className="w-8 px-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800/50">
                {parsed.map((risk, i) => {
                  const s = RAG_STYLE[risk.rag];
                  return (
                    <tr key={risk.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="px-3 py-2 text-gray-500">{i + 1}</td>
                      <td className="px-3 py-2">
                        <input
                          className="w-full bg-transparent border-b border-gray-700 focus:border-orange-500 outline-none text-gray-200 placeholder-gray-600 py-0.5"
                          placeholder="Describe the risk event…"
                          value={risk.description}
                          onChange={e => updateRisk(risk.id, "description", e.target.value)}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <select
                          className="w-full bg-[#0a0a0a] border border-gray-700 rounded px-2 py-1 text-gray-200 text-xs focus:border-orange-500 outline-none"
                          value={risk.category}
                          onChange={e => updateRisk(risk.id, "category", e.target.value)}
                        >
                          {CATEGORIES.map(c => <option key={c}>{c}</option>)}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number" min="0" max="100" step="5"
                          className="w-full bg-[#0a0a0a] border border-gray-700 rounded px-2 py-1 text-gray-200 text-xs focus:border-orange-500 outline-none"
                          placeholder="35"
                          value={risk.probability}
                          onChange={e => updateRisk(risk.id, "probability", e.target.value)}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number" min="0"
                          className="w-full bg-[#0a0a0a] border border-gray-700 rounded px-2 py-1 text-gray-200 text-xs focus:border-orange-500 outline-none"
                          placeholder="250000"
                          value={risk.costImpact}
                          onChange={e => updateRisk(risk.id, "costImpact", e.target.value)}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number" min="0"
                          className="w-full bg-[#0a0a0a] border border-gray-700 rounded px-2 py-1 text-gray-200 text-xs focus:border-orange-500 outline-none"
                          placeholder="14"
                          value={risk.scheduleDays}
                          onChange={e => updateRisk(risk.id, "scheduleDays", e.target.value)}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <select
                          className="w-full bg-[#0a0a0a] border border-gray-700 rounded px-2 py-1 text-gray-200 text-xs focus:border-orange-500 outline-none"
                          value={risk.treatment}
                          onChange={e => updateRisk(risk.id, "treatment", e.target.value)}
                        >
                          {["Avoid", "Mitigate", "Transfer", "Accept"].map(t => <option key={t}>{t}</option>)}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <input
                          className="w-full bg-transparent border-b border-gray-700 focus:border-orange-500 outline-none text-gray-200 placeholder-gray-600 py-0.5 text-xs"
                          placeholder="Owner name"
                          value={risk.owner}
                          onChange={e => updateRisk(risk.id, "owner", e.target.value)}
                        />
                      </td>
                      <td className="px-3 py-2 text-center">
                        {risk.ev > 0 ? (
                          <span className="text-xs font-mono text-gray-300">{fmtM(risk.ev)}</span>
                        ) : <span className="text-gray-600">—</span>}
                      </td>
                      <td className="px-3 py-2 text-center">
                        {risk.prob > 0 && risk.impact > 0 ? (
                          <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${s.badge}`}>{s.label}</span>
                        ) : <span className="text-gray-600 text-xs">—</span>}
                      </td>
                      <td className="px-2 py-2">
                        {risks.length > 1 && (
                          <button onClick={() => removeRisk(risk.id)} className="text-gray-600 hover:text-red-400 transition-colors">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {validRisks.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-gray-700 bg-[#0d0d0d]">
                    <td colSpan={8} className="px-3 py-2 text-right text-gray-400 text-xs font-semibold uppercase tracking-wider">Total Expected Value</td>
                    <td className="px-3 py-2 text-center text-orange-400 font-bold text-sm">{fmtM(totalEV)}</td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>

        {/* Monte Carlo */}
        {validRisks.length > 0 && (
          <div className="bg-[#111] border border-gray-800 rounded-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800">
              <div className="flex items-center gap-2">
                <BarChart2 className="w-4 h-4 text-orange-400" />
                <span className="font-semibold text-white">Monte Carlo Contingency Simulation</span>
                <span className="text-xs text-gray-500">50,000 trials · AACE RP 40R-08</span>
              </div>
              <button
                onClick={() => { setRan(false); setTimeout(() => setRan(true), 10); }}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-orange-500 text-black text-sm font-semibold hover:bg-orange-400 transition-colors"
              >
                <TrendingUp className="w-4 h-4" /> Run Simulation
              </button>
            </div>

            {mc ? (
              <div className="p-5">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                  {[
                    { label: "Mean (Expected)", value: fmtM(mc.mean), sub: "Arithmetic mean of all trials", rag: "yellow" as RAG },
                    { label: "P50 Contingency", value: fmtM(mc.p50), sub: "50% confidence — median outcome", rag: "yellow" as RAG },
                    { label: "P80 Contingency", value: fmtM(mc.p80), sub: "80% confidence — AACE Class 3 target", rag: "yellow" as RAG },
                    { label: "P90 Contingency", value: fmtM(mc.p90), sub: "90% confidence — conservative reserve", rag: "red" as RAG },
                  ].map(item => (
                    <div key={item.label} className={`rounded-xl p-4 border ${RAG_STYLE[item.rag].border} ${RAG_STYLE[item.rag].bg}`}>
                      <div className="text-xs text-gray-400 mb-1">{item.label}</div>
                      <div className={`text-xl font-bold ${RAG_STYLE[item.rag].text}`}>{item.value}</div>
                      <div className="text-xs text-gray-500 mt-1">{item.sub}</div>
                    </div>
                  ))}
                </div>

                {/* Bar chart representation */}
                {(() => {
                  const bars = [
                    { label: "Deterministic EV", value: totalEV, color: "bg-blue-500" },
                    { label: "P50", value: mc.p50, color: "bg-yellow-500" },
                    { label: "P80", value: mc.p80, color: "bg-orange-500" },
                    { label: "P90", value: mc.p90, color: "bg-red-500" },
                  ];
                  const max = Math.max(...bars.map(b => b.value));
                  return (
                    <div className="space-y-3">
                      {bars.map(b => (
                        <div key={b.label} className="flex items-center gap-3">
                          <div className="w-32 text-xs text-gray-400 text-right">{b.label}</div>
                          <div className="flex-1 bg-gray-800 rounded-full h-5 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${b.color} transition-all duration-700 flex items-center pl-2`}
                              style={{ width: `${(b.value / max) * 100}%` }}
                            >
                              <span className="text-xs text-white font-semibold whitespace-nowrap">{fmtM(b.value)}</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}

                <div className="mt-5 p-4 bg-[#0d0d0d] rounded-xl border border-gray-800">
                  <p className="text-xs text-gray-400">
                    <span className="text-orange-400 font-semibold">Recommended contingency: {fmtM(mc.p80)}</span> (P80 — 80% confidence).
                    This is the AACE RP 40R-08 standard recommendation for Class 2–3 estimates. Use P90 ({fmtM(mc.p90)}) for
                    high-consequence projects (nuclear D&D, DOE, federal fixed-price). The deterministic Expected Value of {fmtM(totalEV)} represents
                    the statistical mean but has only ~50% probability of being sufficient. Monte Carlo results are based on
                    independent risk events — correlated risks should be modelled with a risk correlation matrix.
                  </p>
                </div>
              </div>
            ) : (
              <div className="p-8 text-center text-gray-500">
                <BarChart2 className="w-8 h-8 mx-auto mb-3 opacity-30" />
                <p className="text-sm">Enter probabilities and cost impacts above, then run the simulation to generate P50/P80/P90 contingency ranges.</p>
              </div>
            )}
          </div>
        )}

        {/* Risk Heat Matrix */}
        <div className="bg-[#111] border border-gray-800 rounded-xl overflow-hidden">
          <button
            className="w-full flex items-center justify-between px-5 py-4 border-b border-gray-800 hover:bg-white/[0.02] transition-colors"
            onClick={() => setShowMatrix(m => !m)}
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-orange-400" />
              <span className="font-semibold text-white">5×5 Probability × Impact Heat Map</span>
              <span className="text-xs text-gray-500">ISO 31000 standard matrix</span>
            </div>
            <span className="text-gray-500 text-sm">{showMatrix ? "Hide" : "Show"}</span>
          </button>
          {showMatrix && (
            <div className="p-5 overflow-x-auto">
              <div className="min-w-[420px]">
                <div className="mb-3 text-xs text-gray-400 text-center">Impact →</div>
                <div className="flex">
                  <div className="flex flex-col justify-around items-end pr-3 text-xs text-gray-400" style={{ minWidth: 72 }}>
                    {[...PROBABILITY_LEVELS].reverse().map((_, i) => (
                      <span key={i}>{HEAT_LABEL[[...PROBABILITY_LEVELS].length - 1 - i]}</span>
                    ))}
                  </div>
                  <div className="flex-1">
                    {[...PROBABILITY_LEVELS].reverse().map((p, pi) => (
                      <div key={pi} className="flex gap-1 mb-1">
                        {IMPACT_LEVELS.map((imp, ii) => (
                          <div
                            key={ii}
                            className={`flex-1 h-10 rounded flex items-center justify-center text-xs font-mono text-white/70 ${heatColor(p, imp)}`}
                            title={`P=${Math.round(p * 100)}% × I=${HEAT_LABEL[ii]} → EV factor: ${(p * imp).toFixed(2)}`}
                          >
                            {(p * imp).toFixed(2)}
                          </div>
                        ))}
                      </div>
                    ))}
                    <div className="flex gap-1 mt-1">
                      {HEAT_LABEL.map(l => (
                        <div key={l} className="flex-1 text-center text-xs text-gray-500">{l}</div>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="flex gap-4 mt-4 text-xs">
                  <div className="flex items-center gap-1"><div className="w-3 h-3 rounded bg-green-700/60" /> Low (≤ 0.06)</div>
                  <div className="flex items-center gap-1"><div className="w-3 h-3 rounded bg-yellow-600/60" /> Medium (≤ 0.16)</div>
                  <div className="flex items-center gap-1"><div className="w-3 h-3 rounded bg-orange-600/60" /> High (≤ 0.35)</div>
                  <div className="flex items-center gap-1"><div className="w-3 h-3 rounded bg-red-700/60" /> Very High (&gt; 0.35)</div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Reference */}
        <div className="bg-[#111] border border-gray-800 rounded-xl overflow-hidden">
          <button
            className="w-full flex items-center justify-between px-5 py-4 hover:bg-white/[0.02] transition-colors"
            onClick={() => setShowRef(r => !r)}
          >
            <div className="flex items-center gap-2">
              <Info className="w-4 h-4 text-gray-400" />
              <span className="text-sm font-semibold text-gray-300">Methodology & Standards Reference</span>
            </div>
            <span className="text-gray-500 text-sm">{showRef ? "Hide" : "Show"}</span>
          </button>
          {showRef && (
            <div className="px-5 pb-5 text-xs text-gray-400 space-y-2 border-t border-gray-800 pt-4">
              <p><span className="text-white font-semibold">Expected Value (EV)</span> = Probability × Cost Impact. This is the deterministic probability-weighted cost. It represents the mean outcome but has only ~50% probability of being sufficient as contingency.</p>
              <p><span className="text-white font-semibold">Monte Carlo Simulation</span>: For each of 50,000 trials, each risk is modelled as a Bernoulli event — a random number is drawn (0–1). If it falls below the risk probability, the full cost impact is added to the trial total. Results are sorted to produce percentile values.</p>
              <p><span className="text-white font-semibold">P50</span> = 50th percentile — the median outcome. Half of trials fall below this value.</p>
              <p><span className="text-white font-semibold">P80</span> = 80th percentile — recommended contingency for Class 2–3 estimates per AACE RP 40R-08. Standard for most commercial and government project cost reserves.</p>
              <p><span className="text-white font-semibold">P90</span> = 90th percentile — appropriate for high-stakes nuclear D&D, DOE, or fixed-price federal contracts where budget overruns are unacceptable.</p>
              <p><span className="text-white font-semibold">Treatment options (ISO 31000)</span>: Avoid (eliminate the risk source), Mitigate (reduce probability or impact), Transfer (insurance, subcontract risk, bonding), Accept (acknowledge and carry contingency).</p>
              <p><span className="text-white font-semibold">Standards</span>: ISO 31000:2018 (Risk Management Principles), AACE RP 40R-08 (Contingency Estimating), AACE RP 10S-90 (Expected Value definition), DOE O 413.3B Risk Contingency requirements.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
