import { useState, useEffect } from "react";
import { getApiBase } from "@/lib/api";

const API = getApiBase();

function RiskBadge({ tier }: { tier: string }) {
  const m: Record<string, string> = { critical: "bg-red-100 text-red-700", high: "bg-orange-100 text-orange-700", medium: "bg-yellow-100 text-yellow-700", low: "bg-green-100 text-green-700" };
  return <span className={`px-2 py-0.5 rounded text-xs font-bold ${m[tier] ?? "bg-gray-100 text-gray-600"}`}>{tier}</span>;
}

function PassBadge({ passed }: { passed: boolean }) {
  return <span className={`px-2 py-0.5 rounded text-xs font-bold ${passed ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>{passed ? "PASS" : "FAIL"}</span>;
}

export default function AIRiskGovernance() {
  const [tab, setTab] = useState("models");
  const [models, setModels] = useState<any[]>([]);
  const [biasAudits, setBiasAudits] = useState<any[]>([]);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [scorecard, setScorecard] = useState<any>(null);
  const [regulations, setRegulations] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const loadTab = async (t: string) => {
    setTab(t); setLoading(true);
    try {
      if (t === "models") {
        const r = await fetch(`${API}/air/models`, { credentials: "include" });
        setModels((await r.json()).models ?? []);
      } else if (t === "bias") {
        const r = await fetch(`${API}/air/bias-audits`, { credentials: "include" });
        setBiasAudits((await r.json()).audits ?? []);
      } else if (t === "incidents") {
        const r = await fetch(`${API}/air/incidents`, { credentials: "include" });
        setIncidents((await r.json()).incidents ?? []);
      } else if (t === "scorecard") {
        const [sc, reg] = await Promise.all([
          fetch(`${API}/air/governance-scorecard`, { credentials: "include" }).then(r => r.json()),
          fetch(`${API}/air/regulations`, { credentials: "include" }).then(r => r.json()),
        ]);
        setScorecard(sc);
        setRegulations(reg);
      }
    } finally { setLoading(false); }
  };

  useEffect(() => { loadTab("models"); }, []);

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">AI Risk Governance</h1>
      <p className="text-sm text-gray-500 mb-6">FAM-AIR · GP-#2875–#2884 · GP-NP-194 · Model inventory · Bias audits · EU AI Act · NIST AI RMF</p>

      <div className="flex gap-2 mb-6 flex-wrap">
        {["models","bias","incidents","scorecard"].map(t => (
          <button key={t} onClick={() => loadTab(t)}
            className={`px-4 py-2 rounded-lg text-sm font-medium capitalize transition-colors
              ${tab === t ? "bg-violet-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}>
            {t === "models" ? "Model Inventory" : t === "bias" ? "Bias Audits" : t === "incidents" ? "AI Incidents" : "Governance Scorecard"}
          </button>
        ))}
      </div>

      {loading && <div className="text-center py-12 text-gray-400">Loading…</div>}

      {!loading && tab === "models" && (
        <div className="space-y-3">
          {models.map(m => (
            <div key={m.id} className="rounded-xl border border-gray-200 p-4">
              <div className="flex justify-between items-start mb-2">
                <div>
                  <span className="font-mono text-xs text-gray-400 mr-2">{m.model_id}</span>
                  <span className="text-xs text-gray-400">{m.version}</span>
                </div>
                <div className="flex items-center gap-2">
                  <RiskBadge tier={m.risk_tier} />
                  <span className={`text-xs px-2 py-0.5 rounded font-bold ${m.status === "active" ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"}`}>{m.status}</span>
                </div>
              </div>
              <div className="font-semibold text-gray-800 mb-1">{m.name}</div>
              <div className="text-xs text-gray-500 mb-2">{m.use_case} · {m.model_type} · {m.vendor ?? "Internal"}</div>
              <div className="flex flex-wrap gap-1 mb-2">
                {(m.regulations as string[])?.map((r: string) => (
                  <span key={r} className="bg-violet-50 text-violet-700 text-xs px-2 py-0.5 rounded">{r.replace(/_/g," ")}</span>
                ))}
              </div>
              {m.bias_score !== null && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-gray-500">Bias Score:</span>
                  <span className={`font-bold ${Number(m.bias_score) > 0.15 ? "text-red-600" : Number(m.bias_score) > 0.1 ? "text-yellow-600" : "text-green-600"}`}>
                    {(Number(m.bias_score) * 100).toFixed(1)}%
                  </span>
                  <span className="text-gray-400">Explainability: {m.explainability}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {!loading && tab === "bias" && (
        <div>
          <div className="grid grid-cols-2 gap-4 mb-6">
            <div className="rounded-xl bg-green-50 border border-green-200 p-4 text-center">
              <div className="text-2xl font-bold text-green-700">{biasAudits.filter(a => a.passed).length}</div>
              <div className="text-sm text-green-600">Passed Audits</div>
            </div>
            <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-center">
              <div className="text-2xl font-bold text-red-700">{biasAudits.filter(a => !a.passed).length}</div>
              <div className="text-sm text-red-600">Failed Audits</div>
            </div>
          </div>
          <div className="space-y-3">
            {biasAudits.map(a => (
              <div key={a.id} className={`rounded-xl border p-4 ${!a.passed ? "border-red-200 bg-red-50" : "border-gray-200"}`}>
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <span className="font-semibold">{a.model_name}</span>
                    <span className="text-xs text-gray-400 ml-2">{a.use_case}</span>
                  </div>
                  <PassBadge passed={a.passed} />
                </div>
                <div className="grid grid-cols-3 gap-3 text-xs mb-2">
                  <div><span className="text-gray-500">Audit Type: </span>{a.audit_type}</div>
                  <div><span className="text-gray-500">Metric: </span>{a.metric}</div>
                  <div><span className="text-gray-500">Group: </span>{a.group_tested}</div>
                </div>
                <div className="flex items-center gap-4 text-xs">
                  <span>Score: <span className={`font-bold ${Number(a.score) < Number(a.threshold) ? "text-red-600" : "text-green-600"}`}>{(Number(a.score) * 100).toFixed(1)}%</span></span>
                  <span>Threshold: <span className="font-medium">{(Number(a.threshold) * 100).toFixed(1)}%</span></span>
                </div>
                {a.remediation && <div className="mt-2 text-xs bg-yellow-50 border border-yellow-200 rounded p-2 text-yellow-800">Remediation: {a.remediation}</div>}
              </div>
            ))}
          </div>
        </div>
      )}

      {!loading && tab === "incidents" && (
        <div className="space-y-3">
          {incidents.map(inc => (
            <div key={inc.id} className={`rounded-xl border p-4 ${inc.severity === "critical" ? "border-red-200 bg-red-50" : inc.severity === "high" ? "border-orange-200 bg-orange-50" : "border-gray-200"}`}>
              <div className="flex justify-between items-start mb-2">
                <div className="flex items-center gap-2">
                  <RiskBadge tier={inc.severity} />
                  <span className="text-xs text-gray-500 capitalize">{inc.incident_type.replace(/_/g," ")}</span>
                  <span className="text-xs text-gray-400">· {inc.model_name}</span>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded font-bold ${inc.status === "open" ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"}`}>{inc.status}</span>
              </div>
              <div className="font-semibold text-gray-800 mb-1">{inc.title}</div>
              <div className="text-sm text-gray-600">{inc.description}</div>
              <div className="text-xs text-gray-400 mt-2">{new Date(inc.occurred_at).toLocaleString()}</div>
            </div>
          ))}
        </div>
      )}

      {!loading && tab === "scorecard" && scorecard && (
        <div className="space-y-6">
          <div className="flex items-center gap-4">
            <div className={`text-6xl font-bold ${scorecard.scorecard_grade === "A" ? "text-green-600" : scorecard.scorecard_grade === "B" ? "text-yellow-600" : "text-red-600"}`}>
              {scorecard.scorecard_grade}
            </div>
            <div>
              <div className="font-semibold text-gray-700">AI Governance Score</div>
              <div className="text-sm text-gray-500">{scorecard.bias_audit_pass_rate}% bias audit pass rate</div>
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {[
              ["Open Incidents",scorecard.open_incidents,"bg-red-50"],
              ["Unaudited High-Risk",scorecard.unaudited_high_risk,"bg-orange-50"],
            ].map(([k,v,bg]) => (
              <div key={k as string} className={`rounded-xl ${bg} border border-gray-200 p-4 text-center`}>
                <div className="text-2xl font-bold text-gray-800">{v}</div>
                <div className="text-sm text-gray-500">{k}</div>
              </div>
            ))}
          </div>
          <div>
            <h3 className="font-semibold text-gray-700 mb-3">Regulated Frameworks</h3>
            <div className="flex flex-wrap gap-2">
              {scorecard.regulatory_frameworks?.map((f: string) => (
                <span key={f} className="bg-violet-50 text-violet-700 text-sm px-3 py-1 rounded-full border border-violet-200">{f}</span>
              ))}
            </div>
          </div>
          {regulations && (
            <div>
              <h3 className="font-semibold text-gray-700 mb-3">Framework Coverage</h3>
              <div className="space-y-2">
                {regulations.coverage?.map((c: any) => (
                  <div key={c.framework} className="rounded-xl border border-gray-200 p-3">
                    <div className="font-semibold text-sm mb-2">{c.framework}</div>
                    <div className="flex flex-wrap gap-1">
                      {(c.articles ?? c.functions ?? c.clauses ?? []).map((a: string) => (
                        <span key={a} className="bg-gray-50 text-gray-600 text-xs px-2 py-0.5 rounded">{a}</span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="text-xs text-gray-400 font-mono">CRTA: {scorecard.crta_tag}</div>
        </div>
      )}
    </div>
  );
}
