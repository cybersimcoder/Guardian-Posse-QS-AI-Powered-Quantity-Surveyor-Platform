import { useState, useEffect } from "react";
import { getApiBase } from "@/lib/api";

const API = getApiBase();

function StatusBadge({ status }: { status: string }) {
  const cls = status === "RED" ? "bg-red-100 text-red-700" :
              status === "AMBER" ? "bg-yellow-100 text-yellow-700" :
              "bg-green-100 text-green-700";
  return <span className={`px-2 py-0.5 rounded text-xs font-bold ${cls}`}>{status}</span>;
}

function TrendBadge({ trend }: { trend: string }) {
  return <span className={`text-xs font-medium ${trend === "worsening" ? "text-red-600" : trend === "improving" ? "text-green-600" : "text-gray-500"}`}>
    {trend === "worsening" ? "↑ Worsening" : trend === "improving" ? "↓ Improving" : "→ Stable"}
  </span>;
}

export default function SecurityRiskMetrics() {
  const [tab, setTab] = useState("kris");
  const [kris, setKris] = useState<any[]>([]);
  const [mttd, setMttd] = useState<any[]>([]);
  const [heatmap, setHeatmap] = useState<any[]>([]);
  const [scorecard, setScorecard] = useState<any>(null);
  const [forecasts, setForecasts] = useState<any[]>([]);
  const [appetite, setAppetite] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const loadTab = async (t: string) => {
    setTab(t); setLoading(true);
    try {
      if (t === "kris") {
        const r = await fetch(`${API}/srm/kris`, { credentials: "include" });
        setKris((await r.json()).kris ?? []);
      } else if (t === "mttd") {
        const r = await fetch(`${API}/srm/mttd`, { credentials: "include" });
        setMttd((await r.json()).metrics ?? []);
      } else if (t === "heatmap") {
        const [hm, app] = await Promise.all([
          fetch(`${API}/srm/heatmap`, { credentials: "include" }).then(r => r.json()),
          fetch(`${API}/srm/appetite`, { credentials: "include" }).then(r => r.json()),
        ]);
        setHeatmap(hm.cells ?? []);
        setAppetite(app.appetite ?? []);
      } else if (t === "scorecard") {
        const r = await fetch(`${API}/srm/scorecard`, { credentials: "include" });
        setScorecard(await r.json());
      } else if (t === "forecast") {
        const r = await fetch(`${API}/srm/predictive`, { credentials: "include" });
        setForecasts((await r.json()).forecasts ?? []);
      }
    } finally { setLoading(false); }
  };

  useEffect(() => { loadTab("kris"); }, []);

  const tabs = ["kris", "mttd", "heatmap", "scorecard", "forecast"];

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Security Risk Metrics</h1>
      <p className="text-sm text-gray-500 mb-6">FAM-SRM · GP-#2825–#2834 · GP-NP-189 · CRTA-sealed KRI engine</p>

      <div className="flex gap-2 mb-6 flex-wrap">
        {tabs.map(t => (
          <button key={t} onClick={() => loadTab(t)}
            className={`px-4 py-2 rounded-lg text-sm font-medium capitalize transition-colors
              ${tab === t ? "bg-indigo-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}>
            {t === "kris" ? "KRI Dashboard" : t === "mttd" ? "MTTD/MTTR" : t === "heatmap" ? "Risk Heatmap" : t === "scorecard" ? "Board Scorecard" : "Predictive Forecast"}
          </button>
        ))}
      </div>

      {loading && <div className="text-center py-12 text-gray-400">Loading…</div>}

      {/* KRIs */}
      {!loading && tab === "kris" && (
        <div>
          <div className="grid grid-cols-3 gap-4 mb-6">
            {["RED","AMBER","GREEN"].map(s => (
              <div key={s} className={`rounded-xl p-4 border ${s==="RED"?"border-red-200 bg-red-50":s==="AMBER"?"border-yellow-200 bg-yellow-50":"border-green-200 bg-green-50"}`}>
                <div className="text-2xl font-bold">{kris.filter(k => k.status === s).length}</div>
                <div className="text-sm text-gray-600">{s} KRIs</div>
              </div>
            ))}
          </div>
          <div className="overflow-auto rounded-xl border border-gray-200">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500 uppercase">
                <tr>
                  {["Code","KRI Name","Category","Value","Green ≤","Amber ≤","Red >","Unit","Status"].map(h => (
                    <th key={h} className="px-3 py-2 text-left">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {kris.map(k => (
                  <tr key={k.id} className="hover:bg-gray-50">
                    <td className="px-3 py-2 font-mono text-xs">{k.kri_code}</td>
                    <td className="px-3 py-2 font-medium">{k.name}</td>
                    <td className="px-3 py-2 text-gray-500 capitalize">{k.category}</td>
                    <td className="px-3 py-2 font-bold">{k.value}</td>
                    <td className="px-3 py-2 text-green-600">{k.threshold_g}</td>
                    <td className="px-3 py-2 text-yellow-600">{k.threshold_a}</td>
                    <td className="px-3 py-2 text-red-600">{k.threshold_r}</td>
                    <td className="px-3 py-2 text-gray-400">{k.unit}</td>
                    <td className="px-3 py-2"><StatusBadge status={k.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MTTD/MTTR */}
      {!loading && tab === "mttd" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {mttd.map(m => (
            <div key={m.id} className="rounded-xl border border-gray-200 p-4">
              <div className="font-semibold text-gray-800 capitalize mb-3">{m.incident_type.replace(/_/g," ")}</div>
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-blue-50 rounded-lg p-3 text-center">
                  <div className="text-2xl font-bold text-blue-700">{Number(m.mttd_hours).toFixed(1)}h</div>
                  <div className="text-xs text-blue-500">Mean Time to Detect</div>
                </div>
                <div className="bg-purple-50 rounded-lg p-3 text-center">
                  <div className="text-2xl font-bold text-purple-700">{Number(m.mttr_hours).toFixed(1)}h</div>
                  <div className="text-xs text-purple-500">Mean Time to Respond</div>
                </div>
              </div>
              <div className="text-xs text-gray-400 mt-2">Sample: {m.sample_count} incidents</div>
            </div>
          ))}
        </div>
      )}

      {/* Heatmap */}
      {!loading && tab === "heatmap" && (
        <div className="space-y-6">
          <div>
            <h3 className="font-semibold text-gray-700 mb-3">5×5 Risk Heatmap (Likelihood × Impact)</h3>
            <div className="grid grid-cols-5 gap-1 w-fit">
              {[5,4,3,2,1].map(lk => [1,2,3,4,5].map(imp => {
                const cell = heatmap.find(c => Number(c.likelihood)===lk && Number(c.impact)===imp);
                const score = lk * imp;
                const bg = score >= 20 ? "bg-red-500" : score >= 12 ? "bg-orange-400" : score >= 6 ? "bg-yellow-300" : "bg-green-300";
                return (
                  <div key={`${lk}-${imp}`} className={`${bg} w-14 h-14 rounded flex flex-col items-center justify-center text-xs font-bold text-white`}>
                    <div>{lk}×{imp}</div>
                    {cell && <div className="text-[10px]">{cell.events} evt</div>}
                  </div>
                );
              }))}
            </div>
            <div className="flex gap-4 mt-3 text-xs text-gray-500">
              <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-red-500 inline-block"/>Critical (≥20)</span>
              <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-orange-400 inline-block"/>High (12–19)</span>
              <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-yellow-300 inline-block"/>Medium (6–11)</span>
              <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-green-300 inline-block"/>Low (&lt;6)</span>
            </div>
          </div>
          <div>
            <h3 className="font-semibold text-gray-700 mb-3">Risk Appetite by Category</h3>
            <div className="grid grid-cols-2 gap-3">
              {appetite.map(a => (
                <div key={a.id} className="rounded-xl border border-gray-200 p-3">
                  <div className="flex justify-between items-start mb-1">
                    <span className="font-medium capitalize">{a.category}</span>
                    <span className={`text-xs px-2 py-0.5 rounded font-bold ${a.tolerance==="low"?"bg-red-100 text-red-700":"bg-yellow-100 text-yellow-700"}`}>{a.tolerance}</span>
                  </div>
                  <div className="text-xs text-gray-500 mb-2">{a.rationale}</div>
                  <div className="text-xs text-gray-400">Approved by: {a.approved_by}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Scorecard */}
      {!loading && tab === "scorecard" && scorecard && (
        <div className="space-y-6">
          <div className="grid grid-cols-3 gap-4">
            {scorecard.kri_summary?.map((k: any) => (
              <div key={k.status} className="rounded-xl border p-4 text-center">
                <StatusBadge status={k.status} />
                <div className="text-3xl font-bold mt-2">{k.cnt}</div>
                <div className="text-sm text-gray-500">KRIs</div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div className="rounded-xl bg-blue-50 p-4 text-center">
              <div className="text-2xl font-bold text-blue-700">{Number(scorecard.avg_mttd_hours).toFixed(1)}h</div>
              <div className="text-sm text-blue-500">Avg MTTD</div>
            </div>
            <div className="rounded-xl bg-purple-50 p-4 text-center">
              <div className="text-2xl font-bold text-purple-700">{Number(scorecard.avg_mttr_hours).toFixed(1)}h</div>
              <div className="text-sm text-purple-500">Avg MTTR</div>
            </div>
            <div className="rounded-xl bg-orange-50 p-4 text-center">
              <div className="text-2xl font-bold text-orange-700">{scorecard.open_op_events}</div>
              <div className="text-sm text-orange-500">Open Op Events</div>
            </div>
          </div>
          <div className="text-xs text-gray-400 mt-2 font-mono">CRTA: {scorecard.crta_tag}</div>
        </div>
      )}

      {/* Predictive Forecast */}
      {!loading && tab === "forecast" && (
        <div className="overflow-auto rounded-xl border border-gray-200">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-xs text-gray-500 uppercase">
              <tr>
                {["KRI Code","Name","Current Status","Risk Score","30-Day Forecast","Trend"].map(h => (
                  <th key={h} className="px-3 py-2 text-left">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {forecasts.map(f => (
                <tr key={f.kri_code} className="hover:bg-gray-50">
                  <td className="px-3 py-2 font-mono text-xs">{f.kri_code}</td>
                  <td className="px-3 py-2 font-medium">{f.name}</td>
                  <td className="px-3 py-2"><StatusBadge status={f.current_status} /></td>
                  <td className="px-3 py-2 font-bold">{f.risk_score}</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <div className="w-24 h-2 rounded-full bg-gray-200">
                        <div className={`h-2 rounded-full ${f.forecast_30d > 70 ? "bg-red-500" : f.forecast_30d > 40 ? "bg-yellow-400" : "bg-green-500"}`}
                          style={{ width: `${f.forecast_30d}%` }} />
                      </div>
                      <span className="font-medium">{f.forecast_30d}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2"><TrendBadge trend={f.trend} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
