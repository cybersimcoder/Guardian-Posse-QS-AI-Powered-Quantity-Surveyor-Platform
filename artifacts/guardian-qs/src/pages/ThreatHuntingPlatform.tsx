import { useState, useEffect } from "react";
import { getApiBase } from "@/lib/api";

const API = getApiBase();

function SevBadge({ s }: { s: string }) {
  const m: Record<string, string> = { critical: "bg-red-100 text-red-700", high: "bg-orange-100 text-orange-700", medium: "bg-yellow-100 text-yellow-700", low: "bg-green-100 text-green-700" };
  return <span className={`px-2 py-0.5 rounded text-xs font-bold ${m[s] ?? "bg-gray-100 text-gray-600"}`}>{s}</span>;
}

export default function ThreatHuntingPlatform() {
  const [tab, setTab] = useState("missions");
  const [missions, setMissions] = useState<any[]>([]);
  const [iocs, setIocs] = useState<any[]>([]);
  const [baselines, setBaselines] = useState<any[]>([]);
  const [scorecard, setScorecard] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const loadTab = async (t: string) => {
    setTab(t); setLoading(true);
    try {
      if (t === "missions") {
        const r = await fetch(`${API}/thr/missions`, { credentials: "include" });
        setMissions((await r.json()).missions ?? []);
      } else if (t === "iocs") {
        const r = await fetch(`${API}/thr/iocs`, { credentials: "include" });
        setIocs((await r.json()).iocs ?? []);
      } else if (t === "baselines") {
        const r = await fetch(`${API}/thr/baselines`, { credentials: "include" });
        setBaselines((await r.json()).baselines ?? []);
      } else if (t === "scorecard") {
        const r = await fetch(`${API}/thr/scorecard`, { credentials: "include" });
        setScorecard(await r.json());
      }
    } finally { setLoading(false); }
  };

  useEffect(() => { loadTab("missions"); }, []);

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Threat Hunting Platform</h1>
      <p className="text-sm text-gray-500 mb-6">FAM-THR · GP-#2865–#2874 · GP-NP-193 · Hunt missions · IOC library · Behavioral baselines</p>

      <div className="flex gap-2 mb-6 flex-wrap">
        {["missions","iocs","baselines","scorecard"].map(t => (
          <button key={t} onClick={() => loadTab(t)}
            className={`px-4 py-2 rounded-lg text-sm font-medium capitalize transition-colors
              ${tab === t ? "bg-purple-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}>
            {t === "missions" ? "Hunt Missions" : t === "iocs" ? "IOC Library" : t === "baselines" ? "Behavioral Baselines" : "Hunt Scorecard"}
          </button>
        ))}
      </div>

      {loading && <div className="text-center py-12 text-gray-400">Loading…</div>}

      {!loading && tab === "missions" && (
        <div className="space-y-4">
          {missions.map(m => (
            <div key={m.id} className={`rounded-xl border p-4 ${m.status === "active" ? "border-purple-200 bg-purple-50" : "border-gray-200"}`}>
              <div className="flex justify-between items-start mb-2">
                <span className="font-mono text-xs text-gray-400">{m.mission_id}</span>
                <span className={`text-xs px-2 py-0.5 rounded font-bold ${m.status === "active" ? "bg-purple-100 text-purple-700" : m.status === "completed" ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-600"}`}>{m.status}</span>
              </div>
              <div className="font-semibold text-gray-800 mb-1">{m.name}</div>
              <div className="text-sm text-gray-600 mb-2 italic">"{m.hypothesis}"</div>
              <div className="flex flex-wrap gap-3 text-xs text-gray-500">
                <span>Scope: {m.scope}</span>
                <span>Analyst: {m.analyst ?? "Unassigned"}</span>
                <span>Findings: {m.findings_count}</span>
                <span>Type: {m.hunt_type}</span>
              </div>
              {(m.mitre_tids as string[])?.length > 0 && (
                <div className="flex gap-1 mt-2 flex-wrap">
                  {(m.mitre_tids as string[]).map(tid => (
                    <span key={tid} className="bg-gray-100 text-gray-600 text-xs px-2 py-0.5 rounded font-mono">{tid}</span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {!loading && tab === "iocs" && (
        <div className="overflow-auto rounded-xl border border-gray-200">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-xs text-gray-500 uppercase">
              <tr>{["Type","Value","Threat Actor","Confidence","Source","Expires"].map(h => <th key={h} className="px-3 py-2 text-left">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {iocs.map(ioc => (
                <tr key={ioc.id} className="hover:bg-gray-50">
                  <td className="px-3 py-2 uppercase text-xs font-mono font-bold">{ioc.ioc_type}</td>
                  <td className="px-3 py-2 font-mono text-xs max-w-xs truncate">{ioc.ioc_value}</td>
                  <td className="px-3 py-2 font-medium">{ioc.threat_actor ?? "Unknown"}</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <div className="w-16 h-1.5 bg-gray-200 rounded-full">
                        <div className={`h-1.5 rounded-full ${Number(ioc.confidence) >= 80 ? "bg-red-500" : Number(ioc.confidence) >= 60 ? "bg-yellow-400" : "bg-green-500"}`}
                          style={{ width: `${ioc.confidence}%` }} />
                      </div>
                      <span className="text-xs font-medium">{ioc.confidence}%</span>
                    </div>
                  </td>
                  <td className="px-3 py-2 text-gray-500">{ioc.source}</td>
                  <td className="px-3 py-2 text-xs text-gray-400">{ioc.expires_at ? new Date(ioc.expires_at).toLocaleDateString() : "Never"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!loading && tab === "baselines" && (
        <div className="space-y-3">
          {baselines.map(b => (
            <div key={b.id} className={`rounded-xl border p-4 ${b.anomalous ? "border-red-200 bg-red-50" : "border-gray-200"}`}>
              <div className="flex justify-between items-start mb-2">
                <div>
                  <span className="font-mono font-semibold text-sm">{b.asset_id}</span>
                  <span className="text-xs text-gray-400 ml-2 capitalize">({b.asset_type.replace(/_/g," ")})</span>
                </div>
                {b.anomalous && <span className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded font-bold">⚠ ANOMALOUS</span>}
              </div>
              <div className="text-sm font-medium text-gray-700 mb-2">{b.metric.replace(/_/g," ")}</div>
              <div className="grid grid-cols-4 gap-3 text-xs">
                <div className="bg-gray-50 rounded p-2 text-center">
                  <div className="font-bold text-gray-800">{Number(b.baseline_val).toLocaleString()}</div>
                  <div className="text-gray-400">Baseline</div>
                </div>
                <div className="bg-gray-50 rounded p-2 text-center">
                  <div className="font-bold text-gray-600">±{Number(b.std_dev).toLocaleString()}</div>
                  <div className="text-gray-400">Std Dev</div>
                </div>
                <div className="bg-gray-50 rounded p-2 text-center">
                  <div className="font-bold text-gray-600">{b.sample_count}</div>
                  <div className="text-gray-400">Samples</div>
                </div>
                <div className={`rounded p-2 text-center ${Number(b.deviation_pct) > 100 ? "bg-red-100" : "bg-gray-50"}`}>
                  <div className={`font-bold ${Number(b.deviation_pct) > 100 ? "text-red-700" : "text-gray-600"}`}>{b.deviation_pct}%</div>
                  <div className="text-gray-400">Deviation</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && tab === "scorecard" && scorecard && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[["Active IOCs",scorecard.active_iocs,"bg-red-50"],["Anomalous Baselines",scorecard.anomalous_baselines,"bg-orange-50"]].map(([k,v,bg]) => (
              <div key={k as string} className={`rounded-xl ${bg} border border-gray-200 p-4 text-center`}>
                <div className="text-2xl font-bold text-gray-800">{v}</div>
                <div className="text-sm text-gray-500">{k}</div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <h3 className="font-semibold text-gray-700 mb-3">Missions by Status</h3>
              <div className="space-y-2">
                {(scorecard.missions_by_status ?? []).map((s: any) => (
                  <div key={s.status} className="flex justify-between items-center bg-gray-50 rounded-lg px-3 py-2">
                    <span className="capitalize text-sm">{s.status}</span>
                    <span className="font-bold">{s.cnt}</span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h3 className="font-semibold text-gray-700 mb-3">Findings by Severity</h3>
              <div className="space-y-2">
                {(scorecard.findings_by_severity ?? []).map((s: any) => (
                  <div key={s.severity} className="flex justify-between items-center bg-gray-50 rounded-lg px-3 py-2">
                    <SevBadge s={s.severity} />
                    <span className="font-bold">{s.cnt}</span>
                  </div>
                ))}
                {(scorecard.findings_by_severity ?? []).length === 0 && <div className="text-sm text-gray-400 italic">No findings yet</div>}
              </div>
            </div>
          </div>
          <div className="text-xs text-gray-400 font-mono">CRTA: {scorecard.crta_tag}</div>
        </div>
      )}
    </div>
  );
}
