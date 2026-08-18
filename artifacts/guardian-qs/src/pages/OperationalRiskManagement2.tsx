import { useState, useEffect } from "react";
import { getApiBase } from "@/lib/api";

const API = getApiBase();

export default function OperationalRiskManagement2() {
  const [tab, setTab] = useState("kri");
  const [kri, setKri] = useState<any>(null);
  const [events, setEvents] = useState<any[]>([]);
  const [scenarios, setScenarios] = useState<any[]>([]);
  const [report, setReport] = useState<any>(null);
  const [brief, setBrief] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const load = async (t: string) => {
    setTab(t); setLoading(true);
    try {
      if (t === "kri") {
        const r = await fetch(`${API}/orm2/kri`, { credentials: "include" }).then(r => r.json());
        setKri(r);
      } else if (t === "events") {
        const r = await fetch(`${API}/orm2/loss-events`, { credentials: "include" }).then(r => r.json());
        setEvents(r.events ?? []);
      } else if (t === "scenarios") {
        const r = await fetch(`${API}/orm2/scenarios`, { credentials: "include" }).then(r => r.json());
        setScenarios(r.scenarios ?? []);
      } else if (t === "report") {
        const r = await fetch(`${API}/orm2/report`, { credentials: "include" }).then(r => r.json());
        setReport(r.report);
      } else if (t === "brief") {
        const r = await fetch(`${API}/orm2/exec-brief`, { credentials: "include" }).then(r => r.json());
        setBrief(r.brief);
      }
    } finally { setLoading(false); }
  };

  useEffect(() => { load("kri"); }, []);

  const statusColor = (s: string) => s === "green" ? "text-green-600 bg-green-50 border-green-200" : s === "amber" ? "text-amber-600 bg-amber-50 border-amber-200" : "text-red-600 bg-red-50 border-red-200";
  const riskColor = (r: string) => r === "low" ? "bg-green-100 text-green-800" : r === "medium" ? "bg-yellow-100 text-yellow-800" : r === "high" ? "bg-orange-100 text-orange-800" : "bg-red-100 text-red-800";

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Operational Risk Management 2.0</h1>
      <p className="text-sm text-gray-500 mb-6">FAM-ORM2 · GP-#2915–#2924 · GP-NP-198 · KRI dashboard · Loss events · Risk scenarios · Acceptance ledger</p>

      <div className="flex gap-2 mb-6 flex-wrap">
        {[
          { key: "kri", label: "KRI Dashboard" },
          { key: "events", label: "Loss Events" },
          { key: "scenarios", label: "Risk Scenarios" },
          { key: "report", label: "Risk Report" },
          { key: "brief", label: "Executive Brief" },
        ].map(({ key, label }) => (
          <button key={key} onClick={() => load(key)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors
              ${tab === key ? "bg-indigo-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}>
            {label}
          </button>
        ))}
      </div>

      {loading && <div className="text-center py-12 text-gray-400">Loading…</div>}

      {!loading && tab === "kri" && kri && (
        <div className="space-y-6">
          <div className="grid grid-cols-3 gap-4">
            {[
              { label: "Green", count: kri.summary?.green ?? 0, color: "bg-green-50 border-green-200 text-green-700" },
              { label: "Amber", count: kri.summary?.amber ?? 0, color: "bg-amber-50 border-amber-200 text-amber-700" },
              { label: "Red",   count: kri.summary?.red ?? 0,   color: "bg-red-50 border-red-200 text-red-700" },
            ].map(({ label, count, color }) => (
              <div key={label} className={`rounded-xl border p-4 text-center ${color}`}>
                <div className="text-3xl font-bold">{count}</div>
                <div className="text-sm font-medium mt-1">{label} KRIs</div>
              </div>
            ))}
          </div>
          <div className="space-y-3">
            {(kri.kris ?? []).map((k: any) => (
              <div key={k.id} className={`rounded-xl border p-4 ${statusColor(k.status)}`}>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-gray-800">{k.name}</div>
                    <div className="text-xs text-gray-500 mt-0.5 capitalize">{k.category.replace(/_/g, " ")} · {k.frequency}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xl font-bold">{k.current_value}{k.unit}</div>
                    <div className={`text-xs font-bold uppercase px-2 py-0.5 rounded-full border ${statusColor(k.status)}`}>{k.status}</div>
                  </div>
                </div>
                <div className="mt-2 text-xs text-gray-500">
                  Thresholds: Green ≤{k.green_threshold} · Amber ≤{k.amber_threshold} · Red &gt;{k.amber_threshold}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {!loading && tab === "events" && (
        <div className="space-y-3">
          {events.length === 0 && <div className="text-gray-400 text-center py-12">No loss events recorded</div>}
          {events.map((e: any) => (
            <div key={e.id} className="rounded-xl border border-gray-200 bg-white p-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="font-semibold text-gray-800">{e.description}</div>
                  <div className="text-xs text-gray-500 mt-0.5">{e.business_line} · {e.category.replace(/_/g, " ")} · {new Date(e.event_date).toLocaleDateString()}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-bold text-red-700">${Number(e.net_loss).toLocaleString()} net</div>
                  <div className="text-xs text-gray-500">${Number(e.gross_loss).toLocaleString()} gross</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && tab === "scenarios" && (
        <div className="space-y-3">
          {scenarios.map((s: any) => (
            <div key={s.id} className="rounded-xl border border-gray-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-semibold text-gray-800">{s.title}</div>
                  <div className="text-xs text-gray-500 mt-0.5 capitalize">{s.category} · Owner: {s.owner}</div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-center">
                    <div className="text-2xl font-bold text-gray-800">{s.risk_score}</div>
                    <div className="text-xs text-gray-500">Score</div>
                  </div>
                  <span className={`px-2 py-1 rounded-full text-xs font-bold ${riskColor(s.residual_risk)}`}>{s.residual_risk}</span>
                </div>
              </div>
              <div className="mt-2 text-xs text-gray-500">Likelihood {s.likelihood}/5 × Impact {s.impact}/5</div>
            </div>
          ))}
        </div>
      )}

      {!loading && tab === "report" && report && (
        <div className="space-y-6">
          <div className="rounded-xl border border-gray-200 bg-white p-6">
            <div className="font-semibold text-gray-700 mb-4">KRI Status Distribution</div>
            <div className="flex gap-4">
              {Object.entries(report.kri_summary ?? {}).map(([k, v]) => (
                <div key={k} className={`rounded-lg px-4 py-3 text-center ${k === "green" ? "bg-green-50" : k === "amber" ? "bg-amber-50" : "bg-red-50"}`}>
                  <div className="text-2xl font-bold">{v as number}</div>
                  <div className="text-xs font-medium capitalize">{k}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-gray-200 bg-white p-6">
            <div className="font-semibold text-gray-700 mb-4">Top Loss Categories</div>
            <div className="space-y-2">
              {(report.top_loss_categories ?? []).map((c: any) => (
                <div key={c.category} className="flex items-center justify-between text-sm">
                  <span className="capitalize text-gray-700">{c.category.replace(/_/g, " ")}</span>
                  <span className="font-bold text-red-700">${Number(c.total_loss).toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {!loading && tab === "brief" && brief && (
        <div className="space-y-6">
          <div className="rounded-xl border border-gray-200 bg-white p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="font-semibold text-gray-700">{brief.period} Summary</div>
              <span className={`px-3 py-1 rounded-full text-sm font-bold ${brief.posture === "Controlled" ? "bg-green-100 text-green-800" : brief.posture === "Moderate" ? "bg-yellow-100 text-yellow-800" : "bg-red-100 text-red-800"}`}>{brief.posture}</span>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                ["Green KRIs", brief.kri_green, "bg-green-50"],
                ["Amber KRIs", brief.kri_amber, "bg-amber-50"],
                ["Red KRIs", brief.kri_red, "bg-red-50"],
                ["Loss Events", brief.loss_events, "bg-blue-50"],
              ].map(([k, v, bg]) => (
                <div key={k as string} className={`rounded-xl ${bg} border border-gray-200 p-4 text-center`}>
                  <div className="text-2xl font-bold text-gray-800">{v}</div>
                  <div className="text-xs text-gray-600 mt-1">{k}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-gray-200 bg-white p-6">
            <div className="font-semibold text-gray-700 mb-3">Recommendations</div>
            <ul className="space-y-2">
              {(brief.recommendations ?? []).map((r: string, i: number) => (
                <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                  <span className="text-indigo-500 mt-0.5">›</span>{r}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
