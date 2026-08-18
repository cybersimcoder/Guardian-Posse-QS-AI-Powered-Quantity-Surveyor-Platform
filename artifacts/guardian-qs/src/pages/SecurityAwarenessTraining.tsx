import { useState, useEffect } from "react";
import { getApiBase } from "@/lib/api";

const API = getApiBase();

export default function SecurityAwarenessTraining() {
  const [tab, setTab] = useState("dashboard");
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [modules, setModules] = useState<any[]>([]);
  const [attestations, setAttestations] = useState<any[]>([]);
  const [risk, setRisk] = useState<any>(null);
  const [brief, setBrief] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const loadTab = async (t: string) => {
    setTab(t); setLoading(true);
    try {
      if (t === "dashboard") {
        const [r, m] = await Promise.all([
          fetch(`${API}/saw/risk-reduction`, { credentials: "include" }).then(r => r.json()),
          fetch(`${API}/saw/campaigns`, { credentials: "include" }).then(r => r.json()),
        ]);
        setRisk(r);
        setCampaigns(m.campaigns ?? []);
      } else if (t === "modules") {
        const r = await fetch(`${API}/saw/modules`, { credentials: "include" });
        setModules((await r.json()).modules ?? []);
      } else if (t === "attestations") {
        const r = await fetch(`${API}/saw/attestations`, { credentials: "include" });
        setAttestations((await r.json()).attestations ?? []);
      } else if (t === "brief") {
        const r = await fetch(`${API}/saw/exec-brief`, { credentials: "include" });
        setBrief((await r.json()).brief);
      }
    } finally { setLoading(false); }
  };

  useEffect(() => { loadTab("dashboard"); }, []);

  const riskColor = (score: number) => score < 30 ? "text-green-600" : score < 60 ? "text-yellow-600" : "text-red-600";
  const riskBg = (tier: string) => tier === "low" ? "bg-green-50 border-green-200" : tier === "medium" ? "bg-yellow-50 border-yellow-200" : "bg-red-50 border-red-200";

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Security Awareness & Training</h1>
      <p className="text-sm text-gray-500 mb-6">FAM-SAW · GP-#2905–#2914 · GP-NP-197 · Phishing sims · Training modules · Policy attestation</p>

      <div className="flex gap-2 mb-6 flex-wrap">
        {["dashboard","modules","attestations","brief"].map(t => (
          <button key={t} onClick={() => loadTab(t)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors capitalize
              ${tab === t ? "bg-cyan-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}>
            {t === "dashboard" ? "Campaigns & Risk" : t === "modules" ? "Training Modules" : t === "attestations" ? "Policy Attestations" : "Executive Brief"}
          </button>
        ))}
      </div>

      {loading && <div className="text-center py-12 text-gray-400">Loading…</div>}

      {!loading && tab === "dashboard" && risk && (
        <div className="space-y-6">
          <div className={`rounded-xl border p-6 ${riskBg(risk.risk_tier)}`}>
            <div className="flex items-center gap-6">
              <div className={`text-6xl font-bold ${riskColor(risk.human_risk_score)}`}>{risk.human_risk_score}</div>
              <div>
                <div className="font-semibold text-gray-700 text-lg">Human Risk Score</div>
                <div className={`text-sm font-bold capitalize ${riskColor(risk.human_risk_score)}`}>{risk.risk_tier} Risk</div>
                <div className="text-xs text-gray-500 mt-1">Lower is better — target below 30</div>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              ["Avg Module Score", `${risk.avg_module_score}%`, "bg-blue-50"],
              ["Phish Click Rate", `${risk.phish_click_rate}%`, "bg-orange-50"],
              ["Completions", risk.training_completions, "bg-green-50"],
              ["Attestations", risk.attestations_on_file, "bg-purple-50"],
            ].map(([k, v, bg]) => (
              <div key={k as string} className={`rounded-xl ${bg} border border-gray-200 p-4 text-center`}>
                <div className="text-2xl font-bold text-gray-800">{v}</div>
                <div className="text-sm text-gray-500">{k}</div>
              </div>
            ))}
          </div>
          <div>
            <h3 className="font-semibold text-gray-700 mb-3">Active Campaigns</h3>
            <div className="space-y-3">
              {campaigns.map(c => (
                <div key={c.id} className={`rounded-xl border p-4 ${c.status === "active" ? "border-cyan-200 bg-cyan-50" : "border-gray-200"}`}>
                  <div className="flex justify-between items-start mb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs uppercase bg-gray-100 text-gray-600 px-2 py-0.5 rounded font-medium">{c.campaign_type}</span>
                      <span className="text-xs text-gray-400">{c.target_dept} · {c.target_count} targets</span>
                    </div>
                    <span className={`text-xs px-2 py-0.5 rounded font-bold ${c.status === "active" ? "bg-cyan-100 text-cyan-700" : "bg-green-100 text-green-700"}`}>{c.status}</span>
                  </div>
                  <div className="font-semibold text-gray-800 mb-2">{c.name}</div>
                  {c.campaign_type === "phishing" && (
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="bg-white rounded p-2 text-center">
                        <div className={`font-bold text-lg ${Number(c.click_rate) > 20 ? "text-red-600" : Number(c.click_rate) > 10 ? "text-yellow-600" : "text-green-600"}`}>{c.click_rate}%</div>
                        <div className="text-gray-400">Click Rate</div>
                      </div>
                      <div className="bg-white rounded p-2 text-center">
                        <div className="font-bold text-lg text-green-600">{c.report_rate}%</div>
                        <div className="text-gray-400">Report Rate</div>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
          <div className="text-xs text-gray-400 font-mono">CRTA: {risk.crta_tag}</div>
        </div>
      )}

      {!loading && tab === "modules" && (
        <div className="space-y-3">
          {modules.map(m => (
            <div key={m.id} className={`rounded-xl border p-4 ${m.mandatory ? "border-cyan-200" : "border-gray-200"}`}>
              <div className="flex justify-between items-start mb-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-gray-400">{m.module_id}</span>
                  {m.mandatory && <span className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded font-bold">Mandatory</span>}
                  <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded capitalize">{m.category.replace(/_/g," ")}</span>
                </div>
                <div className="text-sm text-gray-500">{m.duration_min} min · {m.format}</div>
              </div>
              <div className="font-semibold text-gray-800 mb-2">{m.title}</div>
              <div className="flex items-center gap-3">
                <div className="flex-1 h-2 bg-gray-200 rounded-full">
                  <div className={`h-2 rounded-full ${Number(m.completion_rate) >= 80 ? "bg-green-500" : Number(m.completion_rate) >= 60 ? "bg-yellow-400" : "bg-red-400"}`}
                    style={{ width: `${m.completion_rate}%` }} />
                </div>
                <span className="text-sm font-medium text-gray-600">{m.completion_rate}%</span>
              </div>
              <div className="flex flex-wrap gap-1 mt-2">
                {(m.compliance_tags as string[])?.map(tag => (
                  <span key={tag} className="bg-cyan-50 text-cyan-700 text-xs px-2 py-0.5 rounded">{tag.replace(/_/g," ")}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && tab === "attestations" && (
        <div className="overflow-auto rounded-xl border border-gray-200">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-xs text-gray-500 uppercase">
              <tr>{["Policy","Version","User","Department","Status","Attested","Expires"].map(h => <th key={h} className="px-3 py-2 text-left">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {attestations.map(a => {
                const expired = a.expires_at && new Date(a.expires_at) < new Date();
                return (
                  <tr key={a.id} className={`hover:bg-gray-50 ${expired ? "bg-red-50" : ""}`}>
                    <td className="px-3 py-2 font-medium">{a.policy_name}</td>
                    <td className="px-3 py-2 font-mono text-xs">{a.version}</td>
                    <td className="px-3 py-2 font-mono text-xs">{a.user_email}</td>
                    <td className="px-3 py-2">{a.department}</td>
                    <td className="px-3 py-2">
                      {expired
                        ? <span className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded font-bold">EXPIRED</span>
                        : <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded font-bold">Active</span>}
                    </td>
                    <td className="px-3 py-2 text-xs text-gray-500">{new Date(a.attested_at).toLocaleDateString()}</td>
                    <td className="px-3 py-2 text-xs text-gray-500">{a.expires_at ? new Date(a.expires_at).toLocaleDateString() : "Never"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {!loading && tab === "brief" && brief && (
        <div className="space-y-6">
          <div>
            <h3 className="font-semibold text-gray-700 mb-3">Key Findings</h3>
            <div className="space-y-2">
              {brief.key_findings?.map((f: string, i: number) => (
                <div key={i} className="flex gap-3 bg-gray-50 rounded-lg p-3">
                  <span className="text-cyan-600 font-bold">→</span>
                  <span className="text-sm text-gray-700">{f}</span>
                </div>
              ))}
            </div>
          </div>
          <div>
            <h3 className="font-semibold text-gray-700 mb-3">Recommended Actions</h3>
            <div className="space-y-2">
              {brief.recommended_actions?.map((a: any, i: number) => (
                <div key={i} className="flex gap-3 items-start rounded-lg border border-gray-200 p-3">
                  <span className={`text-xs px-2 py-0.5 rounded font-bold shrink-0
                    ${a.priority === "immediate" ? "bg-red-100 text-red-700" : a.priority === "30_day" ? "bg-orange-100 text-orange-700" : "bg-yellow-100 text-yellow-700"}`}>
                    {a.priority.replace(/_/g," ")}
                  </span>
                  <span className="text-sm text-gray-700">{a.action}</span>
                </div>
              ))}
            </div>
          </div>
          {brief.department_performance?.length > 0 && (
            <div>
              <h3 className="font-semibold text-gray-700 mb-3">Department Performance</h3>
              <div className="space-y-2">
                {brief.department_performance.map((d: any) => (
                  <div key={d.department} className="flex justify-between items-center bg-gray-50 rounded-lg px-3 py-2">
                    <span className="text-sm font-medium">{d.department}</span>
                    <div className="flex items-center gap-3 text-sm">
                      <span className="text-gray-500">{d.completions} completions</span>
                      <span className={`font-bold ${Number(d.avg_score) < 70 ? "text-red-600" : "text-green-600"}`}>{Math.round(Number(d.avg_score))}% avg</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="text-xs text-gray-400 font-mono">Generated: {new Date(brief.generated_at).toLocaleString()} · CRTA: {brief.crta_tag}</div>
        </div>
      )}
    </div>
  );
}
