import { useState, useEffect } from "react";
import { getApiBase } from "@/lib/api";

const API = getApiBase();

function SevBadge({ s }: { s: string }) {
  const m: Record<string, string> = { critical: "bg-red-100 text-red-700", high: "bg-orange-100 text-orange-700", medium: "bg-yellow-100 text-yellow-700", low: "bg-green-100 text-green-700" };
  return <span className={`px-2 py-0.5 rounded text-xs font-bold ${m[s] ?? "bg-gray-100 text-gray-600"}`}>{s}</span>;
}

function StatusPill({ s }: { s: string }) {
  const m: Record<string, string> = { new: "bg-blue-100 text-blue-700", assigned: "bg-yellow-100 text-yellow-700", investigating: "bg-purple-100 text-purple-700", closed: "bg-green-100 text-green-700", healthy: "bg-green-100 text-green-700", degraded: "bg-yellow-100 text-yellow-700", offline: "bg-red-100 text-red-700" };
  return <span className={`px-2 py-0.5 rounded text-xs font-bold ${m[s] ?? "bg-gray-100 text-gray-600"}`}>{s}</span>;
}

export default function CybersecurityOperationsCenter() {
  const [tab, setTab] = useState("alerts");
  const [alerts, setAlerts] = useState<any[]>([]);
  const [alertSummary, setAlertSummary] = useState<any>({});
  const [playbooks, setPlaybooks] = useState<any[]>([]);
  const [sensors, setSensors] = useState<any[]>([]);
  const [rules, setRules] = useState<any[]>([]);
  const [mitre, setMitre] = useState<any>(null);
  const [kpis, setKpis] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const loadTab = async (t: string) => {
    setTab(t); setLoading(true);
    try {
      if (t === "alerts") {
        const r = await fetch(`${API}/cyb/alerts`, { credentials: "include" });
        const d = await r.json();
        setAlerts(d.alerts ?? []);
        setAlertSummary(d.summary ?? {});
      } else if (t === "playbooks") {
        const r = await fetch(`${API}/cyb/playbooks`, { credentials: "include" });
        setPlaybooks((await r.json()).playbooks ?? []);
      } else if (t === "sensors") {
        const r = await fetch(`${API}/cyb/sensors`, { credentials: "include" });
        setSensors((await r.json()).sensors ?? []);
      } else if (t === "rules") {
        const r = await fetch(`${API}/cyb/detection-rules`, { credentials: "include" });
        setRules((await r.json()).rules ?? []);
      } else if (t === "mitre") {
        const r = await fetch(`${API}/cyb/mitre-coverage`, { credentials: "include" });
        setMitre(await r.json());
      } else if (t === "kpis") {
        const r = await fetch(`${API}/cyb/kpis`, { credentials: "include" });
        setKpis(await r.json());
      }
    } finally { setLoading(false); }
  };

  useEffect(() => { loadTab("alerts"); }, []);

  const tabs = ["alerts","playbooks","sensors","rules","mitre","kpis"];

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Cybersecurity Operations Center</h1>
      <p className="text-sm text-gray-500 mb-6">FAM-CYB · GP-#2855–#2864 · GP-NP-192 · Alert triage · Playbooks · MITRE coverage</p>

      <div className="flex gap-2 mb-6 flex-wrap">
        {tabs.map(t => (
          <button key={t} onClick={() => loadTab(t)}
            className={`px-4 py-2 rounded-lg text-sm font-medium capitalize transition-colors
              ${tab === t ? "bg-red-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}>
            {t === "alerts" ? "Alert Triage" : t === "playbooks" ? "Playbooks" : t === "sensors" ? "Sensor Health" : t === "rules" ? "Detection Rules" : t === "mitre" ? "MITRE Coverage" : "SOC KPIs"}
          </button>
        ))}
      </div>

      {loading && <div className="text-center py-12 text-gray-400">Loading…</div>}

      {!loading && tab === "alerts" && (
        <div>
          <div className="grid grid-cols-4 gap-4 mb-6">
            {[["total","Total",alertSummary.total,"bg-gray-50"],["new","New",alertSummary.new,"bg-blue-50"],["assigned","Assigned",alertSummary.assigned,"bg-yellow-50"],["investigating","Investigating",alertSummary.investigating,"bg-purple-50"]].map(([k,label,val,bg]) => (
              <div key={k as string} className={`rounded-xl ${bg} border border-gray-200 p-4 text-center`}>
                <div className="text-2xl font-bold">{val ?? 0}</div>
                <div className="text-sm text-gray-500">{label}</div>
              </div>
            ))}
          </div>
          <div className="space-y-3">
            {alerts.map(a => (
              <div key={a.id} className={`rounded-xl border p-4 ${a.severity === "critical" ? "border-red-200 bg-red-50" : a.severity === "high" ? "border-orange-200 bg-orange-50" : "border-gray-200"}`}>
                <div className="flex justify-between items-start mb-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <SevBadge s={a.severity} />
                    <span className="text-xs text-gray-400">{a.source}</span>
                    <span className="text-xs font-mono text-gray-400">{a.mitre_tid}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-gray-700">Risk: {a.risk_score}</span>
                    <StatusPill s={a.status} />
                  </div>
                </div>
                <div className="font-semibold text-gray-800 mb-1">{a.title}</div>
                <div className="text-sm text-gray-600">{a.description}</div>
                <div className="text-xs text-gray-400 mt-2">{a.mitre_tactic} · {new Date(a.detected_at).toLocaleString()}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {!loading && tab === "playbooks" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {playbooks.map(p => (
            <div key={p.id} className="rounded-xl border border-gray-200 p-4">
              <div className="flex justify-between items-start mb-2">
                <span className="font-mono text-xs text-gray-400">{p.playbook_id}</span>
                <span className={`text-xs px-2 py-0.5 rounded font-bold ${p.enabled ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"}`}>{p.enabled ? "Active" : "Disabled"}</span>
              </div>
              <div className="font-semibold text-gray-800 mb-1">{p.name}</div>
              <div className="text-xs text-gray-500 mb-3">Trigger: {p.trigger_type.replace(/_/g," ")} · Runs: {p.run_count}</div>
              <div className="space-y-1">
                {((p.steps as any[]) ?? []).map((step: any) => (
                  <div key={step.step} className="text-xs bg-gray-50 rounded px-2 py-1 flex items-center gap-2">
                    <span className="text-gray-400 font-mono w-4">{step.step}.</span>
                    <span className="capitalize">{step.action.replace(/_/g," ")}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && tab === "sensors" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sensors.map(s => (
            <div key={s.id} className={`rounded-xl border p-4 ${s.status === "offline" ? "border-red-300 bg-red-50" : s.status === "degraded" ? "border-yellow-300 bg-yellow-50" : "border-gray-200"}`}>
              <div className="flex justify-between items-start mb-2">
                <span className="font-mono text-xs text-gray-400">{s.sensor_id}</span>
                <StatusPill s={s.status} />
              </div>
              <div className="font-semibold text-gray-800 mb-1">{s.name}</div>
              <div className="text-xs text-gray-500 mb-3 capitalize">{s.sensor_type}</div>
              <div className="grid grid-cols-2 gap-2 text-xs text-gray-600">
                <div>Events/hr: <span className="font-bold">{s.events_1h}</span></div>
                <div>Lag: <span className={`font-bold ${s.lag_seconds > 30 ? "text-red-600" : "text-green-600"}`}>{s.lag_seconds}s</span></div>
              </div>
              <div className="text-xs text-gray-400 mt-2 truncate">{s.host}</div>
            </div>
          ))}
        </div>
      )}

      {!loading && tab === "rules" && (
        <div className="overflow-auto rounded-xl border border-gray-200">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-xs text-gray-500 uppercase">
              <tr>{["Rule ID","Name","Type","Severity","Hits","FP","Status"].map(h => <th key={h} className="px-3 py-2 text-left">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rules.map(r => (
                <tr key={r.id} className="hover:bg-gray-50">
                  <td className="px-3 py-2 font-mono text-xs">{r.rule_id}</td>
                  <td className="px-3 py-2 font-medium">{r.name}</td>
                  <td className="px-3 py-2 text-gray-500 uppercase text-xs">{r.rule_type}</td>
                  <td className="px-3 py-2"><SevBadge s={r.severity} /></td>
                  <td className="px-3 py-2 font-bold">{r.hit_count}</td>
                  <td className="px-3 py-2 text-gray-500">{r.fp_count}</td>
                  <td className="px-3 py-2">{r.enabled ? <span className="text-green-600 font-bold">✓</span> : <span className="text-red-500">✗</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!loading && tab === "mitre" && mitre && (
        <div>
          <div className="flex items-center gap-3 mb-4">
            <div className="text-3xl font-bold text-gray-800">{mitre.coverage_pct}%</div>
            <div className="text-sm text-gray-500">MITRE ATT&CK Tactic Coverage</div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {(mitre.tactics ?? []).map((t: any) => (
              <div key={t.tactic} className={`rounded-lg p-3 border flex justify-between items-center ${t.covered ? "border-green-200 bg-green-50" : "border-gray-200 bg-gray-50"}`}>
                <div>
                  <div className="font-medium text-sm">{t.tactic}</div>
                  {t.alert_count > 0 && <div className="text-xs text-gray-500">{t.alert_count} alerts · {t.critical_count} critical</div>}
                </div>
                <span className={`text-xs font-bold ${t.covered ? "text-green-700" : "text-gray-400"}`}>{t.covered ? "Covered" : "Gap"}</span>
              </div>
            ))}
          </div>
          <div className="text-xs text-gray-400 mt-3 font-mono">CRTA: {mitre.crta_tag}</div>
        </div>
      )}

      {!loading && tab === "kpis" && kpis && (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-6">
          {[
            ["Total Alerts", kpis.total_alerts, "bg-gray-50"],
            ["Open Alerts", kpis.open_alerts, "bg-blue-50"],
            ["Critical Unassigned", kpis.critical_unassigned, "bg-red-50"],
            ["Avg Risk Score", kpis.avg_risk_score, "bg-orange-50"],
            ["Total Rule Hits", kpis.total_rule_hits, "bg-purple-50"],
          ].map(([label, val, bg]) => (
            <div key={label as string} className={`rounded-xl ${bg} border border-gray-200 p-6 text-center`}>
              <div className="text-4xl font-bold text-gray-800 mb-2">{val}</div>
              <div className="text-sm text-gray-500">{label}</div>
            </div>
          ))}
          <div className="text-xs text-gray-400 col-span-full font-mono">CRTA: {kpis.crta_tag}</div>
        </div>
      )}
    </div>
  );
}
