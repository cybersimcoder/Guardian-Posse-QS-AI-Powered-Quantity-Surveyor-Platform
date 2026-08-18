/**
 * FAM-ERM — Enterprise Risk Management Dashboard
 * GP-#2655–#2664 · GP-NP-172
 *
 * 40-risk universe (8 categories), 12 KRI dashboard,
 * bow-tie analyzer, stress test engine, risk interconnection
 * mapper, appetite statements, committee meeting tracker, board report.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface UniverseRisk { id: string; name: string; category: string; threat_source: string; appetite: string; }
interface KriRow { id: string; name: string; category: string; unit: string; green_max: number; amber_max: number; current_value: number | null; current_status: string; }
interface RiskRow { risk_id: string; name: string; category: string; likelihood: number; impact: number; inherent_score: number; risk_level: string; trend: string; velocity: string; owner: string | null; }
interface StressRow { test_id: string; scenario_name: string; impact_score: number; affected_risks: string[]; }
interface Stats { total_risks: number; high_very_high_risks: number; kris_in_red: number; kris_in_amber: number; stress_scenarios: number; risk_universe: number; kri_catalog: number; }

function fmt(iso: string | null) {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }); }
  catch { return iso; }
}
const LEVEL_STYLE: Record<string, string> = {
  "Very High": "text-red-400 border-red-500/35", "High": "text-orange-400 border-orange-500/30",
  "Moderate": "text-amber-400 border-amber-500/25", "Low": "text-sky-400 border-sky-500/15",
};
const KRI_STATUS: Record<string, string> = {
  green: "text-emerald-400 border-emerald-500/25", amber: "text-amber-400 border-amber-500/25",
  red: "text-red-400 border-red-500/30", unset: "text-white/15 border-white/8",
};
const APPETITE_STYLE: Record<string, string> = {
  zero: "text-red-400", low: "text-orange-400", medium: "text-amber-400", high: "text-emerald-400",
};
const CATEGORIES = ["Strategic","Operational","Financial","Cyber","Compliance","Reputational","Geopolitical","Environmental"] as const;

export default function EnterpriseRiskManagement() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [universe, setUniverse] = useState<UniverseRisk[]>([]);
  const [risks, setRisks] = useState<RiskRow[]>([]);
  const [kris, setKris] = useState<KriRow[]>([]);
  const [stress, setStress] = useState<StressRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"universe"|"risks"|"kri"|"stress"|"tools">("universe");

  // Risk form
  const [riskForm, setRiskForm] = useState({ name: "", category: "Strategic", description: "", owner: "", likelihood: 3, impact: 3, velocity: "medium", trend: "stable" });
  const [riskResult, setRiskResult] = useState<string | null>(null);

  // KRI reading form
  const [kriForm, setKriForm] = useState({ kri_id: "", value: 0, notes: "" });
  const [kriResult, setKriResult] = useState<{ kri_name?: string; status?: string } | null>(null);

  // Stress test form
  const [stressForm, setStressForm] = useState({ scenario_name: "", scenario_desc: "", impact_score: 50, probability: 10, estimated_loss: "" });
  const [stressResult, setStressResult] = useState<{ severity?: string } | null>(null);

  // Appetite form
  const [appForm, setAppForm] = useState({ category: "Cyber", appetite_level: "zero", quantitative_limit: "", approved_by: "" });
  const [appResult, setAppResult] = useState<string | null>(null);

  // Category filter
  const [catFilter, setCatFilter] = useState("");

  const load = useCallback(async () => {
    try {
      const [sd, ud, rd, kd, std] = await Promise.all([
        fetch(`${BASE}/erm/stats`).then(r => r.json()),
        fetch(`${BASE}/erm/universe${catFilter ? `?category=${encodeURIComponent(catFilter)}` : ""}`).then(r => r.json()),
        fetch(`${BASE}/erm/risks?limit=20`).then(r => r.json()),
        fetch(`${BASE}/erm/kri`).then(r => r.json()),
        fetch(`${BASE}/erm/stress`).then(r => r.json()),
      ]);
      setStats(sd as Stats);
      setUniverse((ud.risks ?? []) as UniverseRisk[]);
      setRisks((rd.risks ?? []) as RiskRow[]);
      setKris((kd.kris ?? []) as KriRow[]);
      setStress((std.scenarios ?? []) as StressRow[]);
    } catch { /* non-fatal */ }
    finally { setLoading(false); }
  }, [catFilter]);

  useEffect(() => { load(); }, [load]);

  async function addRisk() {
    if (!riskForm.name) return;
    const r = await fetch(`${BASE}/erm/risks`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(riskForm),
    }).then(d => d.json()) as { risk_id?: string; risk_level?: string };
    setRiskResult(`Risk: ${r.risk_id} · Level: ${r.risk_level}`);
    await load();
  }

  async function recordKri() {
    if (!kriForm.kri_id) return;
    const r = await fetch(`${BASE}/erm/kri`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(kriForm),
    }).then(d => d.json());
    setKriResult(r as { kri_name?: string; status?: string });
    await load();
  }

  async function runStress() {
    if (!stressForm.scenario_name) return;
    const r = await fetch(`${BASE}/erm/stress`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...stressForm, probability: stressForm.probability / 100 }),
    }).then(d => d.json());
    setStressResult(r as { severity?: string });
    await load();
  }

  async function setAppetite() {
    if (!appForm.category || !appForm.appetite_level) return;
    const r = await fetch(`${BASE}/erm/appetite`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(appForm),
    }).then(d => d.json()) as { statement_id?: string };
    setAppResult(`Statement: ${r.statement_id}`);
  }

  const TABS = ["universe","risks","kri","stress","tools"] as const;
  const APPETITE_LEVELS = ["zero","low","medium","high"] as const;
  const VELOCITIES = ["slow","medium","fast","immediate"] as const;
  const TRENDS = ["decreasing","stable","increasing","accelerating"] as const;

  const inhColor = (v: number) => v >= 20 ? "text-red-400" : v >= 12 ? "text-orange-400" : v >= 6 ? "text-amber-400" : "text-sky-400";

  return (
    <>
      <SiteMeta title="Enterprise Risk Management · GP" description="FAM-ERM — COSO ERM 2017, 40-risk universe, 12 KRIs, bow-tie analyzer, stress tests, risk appetite, board report. ISO 31000:2018." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">
        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-ERM · GP-#2655–#2664 · GP-NP-172</p>
          <h1 className="text-2xl font-bold">Enterprise Risk Management</h1>
          <p className="text-white/40 text-sm mt-1">COSO ERM 2017 · 40-risk universe (8 categories) · 12 KRIs · Bow-tie analyzer · Stress test engine · Interconnection mapper · Risk appetite · Board report · ISO 31000:2018 · NIST PM-9/PM-11</p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-yellow-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading enterprise risk posture…</p>
          </div>
        ) : (
          <>
            {stats && (
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 mb-8">
                {[
                  { label: "Risk Universe",     value: stats.risk_universe,        color: "text-white/30" },
                  { label: "KRI Catalog",        value: stats.kri_catalog,          color: "text-white/30" },
                  { label: "Active Risks",       value: stats.total_risks,          color: "text-white/40" },
                  { label: "High/Very High",     value: stats.high_very_high_risks, color: stats.high_very_high_risks > 0 ? "text-red-400" : "text-emerald-400" },
                  { label: "KRIs in Red",        value: stats.kris_in_red,          color: stats.kris_in_red > 0 ? "text-red-400" : "text-emerald-400" },
                  { label: "KRIs in Amber",      value: stats.kris_in_amber,        color: stats.kris_in_amber > 0 ? "text-amber-400" : "text-emerald-400" },
                  { label: "Stress Scenarios",   value: stats.stress_scenarios,     color: "text-white/20" },
                ].map(s => (
                  <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-2.5 text-center">
                    <div className={`text-lg font-bold font-mono mb-0.5 ${s.color}`}>{s.value}</div>
                    <div className="text-[9px] text-white/20 uppercase tracking-wider font-mono leading-tight">{s.label}</div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-1 mb-5 border-b border-white/8 overflow-x-auto">
              {TABS.map(t => (
                <button key={t} onClick={() => setTab(t)}
                  className={`px-4 py-2 text-xs font-mono capitalize whitespace-nowrap transition-colors border-b-2 -mb-px ${
                    tab === t ? "border-yellow-400 text-yellow-400" : "border-transparent text-white/40 hover:text-white/60"
                  }`}>{t}</button>
              ))}
            </div>

            {/* Universe */}
            {tab === "universe" && (
              <div>
                <div className="flex gap-2 items-center mb-4">
                  <p className="text-sm text-white/40">ERMB · Risk Universe — {universe.length} risks</p>
                  <select value={catFilter} onChange={e => setCatFilter(e.target.value)}
                    className="ml-auto bg-white/5 border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none">
                    <option value="">All Categories</option>
                    {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {universe.map(r => {
                    const inherent = 0; // no pre-scored inherent in universe view
                    return (
                      <div key={r.id} className="border border-white/8 rounded-xl p-3">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="text-[9px] font-mono text-white/20 border border-white/8 px-1 py-0.5 rounded">{r.id}</span>
                          <span className="text-[9px] font-mono text-yellow-400/40">{r.category}</span>
                          <span className={`text-[8px] font-mono ml-auto ${APPETITE_STYLE[r.appetite.toLowerCase()] ?? "text-white/20"}`}>appetite:{r.appetite}</span>
                        </div>
                        <p className="text-[10px] font-semibold text-white/50">{r.name}</p>
                        <p className="text-[9px] text-white/20">Source: {r.threat_source}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Active Risks */}
            {tab === "risks" && (
              <div>
                <p className="text-sm text-white/40 mb-4">ERMA · Strategic Risk Register — {risks.length} active risks</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Register Risk (ERMA)</p>
                  <div className="grid sm:grid-cols-3 gap-2">
                    <input type="text" value={riskForm.name} onChange={e => setRiskForm(p => ({ ...p, name: e.target.value }))}
                      placeholder="Risk name" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-yellow-400" />
                    <select value={riskForm.category} onChange={e => setRiskForm(p => ({ ...p, category: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <input type="text" value={riskForm.owner} onChange={e => setRiskForm(p => ({ ...p, owner: e.target.value }))}
                      placeholder="Risk owner" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <div>
                      <p className="text-[9px] font-mono text-white/20 mb-0.5">Likelihood (1–5)</p>
                      <div className="flex items-center gap-2">
                        <input type="range" min={1} max={5} value={riskForm.likelihood} onChange={e => setRiskForm(p => ({ ...p, likelihood: Number(e.target.value) }))} className="flex-1 accent-yellow-400 h-1" />
                        <span className="text-xs font-bold font-mono text-yellow-400 w-4">{riskForm.likelihood}</span>
                      </div>
                    </div>
                    <div>
                      <p className="text-[9px] font-mono text-white/20 mb-0.5">Impact (1–5)</p>
                      <div className="flex items-center gap-2">
                        <input type="range" min={1} max={5} value={riskForm.impact} onChange={e => setRiskForm(p => ({ ...p, impact: Number(e.target.value) }))} className="flex-1 accent-yellow-400 h-1" />
                        <span className="text-xs font-bold font-mono text-yellow-400 w-4">{riskForm.impact}</span>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <select value={riskForm.velocity} onChange={e => setRiskForm(p => ({ ...p, velocity: e.target.value }))}
                        className="flex-1 bg-white/5 border border-white/15 rounded-lg px-2 py-2 text-xs text-white focus:outline-none">
                        {VELOCITIES.map(v => <option key={v} value={v}>{v}</option>)}
                      </select>
                      <select value={riskForm.trend} onChange={e => setRiskForm(p => ({ ...p, trend: e.target.value }))}
                        className="flex-1 bg-white/5 border border-white/15 rounded-lg px-2 py-2 text-xs text-white focus:outline-none">
                        {TRENDS.map(t => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className={`text-xs font-bold font-mono ${inhColor(riskForm.likelihood * riskForm.impact)}`}>
                      Inherent: {riskForm.likelihood * riskForm.impact}/25
                    </div>
                    <button onClick={addRisk} disabled={!riskForm.name}
                      className="py-2 px-5 bg-yellow-500/15 border border-yellow-500/30 text-yellow-400 text-xs font-mono rounded-lg hover:bg-yellow-500/25 transition-all disabled:opacity-50">
                      Register Risk (ERMA) — COSO ERM 2017
                    </button>
                    {riskResult && <p className="text-xs text-emerald-400 font-mono">{riskResult}</p>}
                  </div>
                </div>
                <div className="space-y-2">
                  {risks.map(r => (
                    <div key={r.risk_id} className={`border rounded-xl p-4 ${r.risk_level === "Very High" ? "border-red-500/30" : r.risk_level === "High" ? "border-orange-500/20" : "border-white/8"}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${LEVEL_STYLE[r.risk_level] ?? ""}`}>{r.risk_level}</span>
                        <span className="text-[9px] font-mono text-yellow-400/40">{r.category}</span>
                        <span className={`text-[9px] font-mono ml-2 ${inhColor(r.inherent_score)}`}>L{r.likelihood}×I{r.impact}={r.inherent_score}</span>
                        <span className="text-[9px] font-mono text-white/15 ml-auto">{r.trend} · {r.velocity}</span>
                      </div>
                      <p className="text-xs font-semibold text-white/60">{r.name}</p>
                      {r.owner && <p className="text-[9px] text-white/20 font-mono">Owner: {r.owner}</p>}
                    </div>
                  ))}
                  {risks.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No risks registered yet.</div>}
                </div>
              </div>
            )}

            {/* KRI */}
            {tab === "kri" && (
              <div>
                <p className="text-sm text-white/40 mb-4">ERME · KRI Dashboard — {kris.length} KRIs tracked</p>
                <div className="grid sm:grid-cols-2 gap-5 mb-5">
                  <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Record KRI Reading</p>
                    <select value={kriForm.kri_id} onChange={e => setKriForm(p => ({ ...p, kri_id: e.target.value }))}
                      className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">Select KRI…</option>
                      {kris.map(k => <option key={k.id} value={k.id}>{k.id} — {k.name}</option>)}
                    </select>
                    <div className="flex items-center gap-3">
                      <input type="number" value={kriForm.value} onChange={e => setKriForm(p => ({ ...p, value: Number(e.target.value) }))}
                        placeholder="Value" className="flex-1 bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-yellow-400" />
                      <span className="text-xs text-white/20">{kris.find(k => k.id === kriForm.kri_id)?.unit ?? "—"}</span>
                    </div>
                    <button onClick={recordKri} disabled={!kriForm.kri_id}
                      className="w-full py-2 bg-yellow-500/15 border border-yellow-500/30 text-yellow-400 text-xs font-mono rounded-lg hover:bg-yellow-500/25 transition-all disabled:opacity-50">
                      Record Reading (ERME)
                    </button>
                    {kriResult?.kri_name && (
                      <div className={`border rounded-lg p-2 ${KRI_STATUS[kriResult.status ?? "unset"] ?? "border-white/8"}`}>
                        <p className="text-[10px] font-mono">{kriResult.kri_name}: <span className={`font-bold ${KRI_STATUS[kriResult.status ?? "unset"]?.split(" ")[0] ?? ""}`}>{kriResult.status?.toUpperCase()}</span></p>
                      </div>
                    )}
                  </div>
                  <div className="space-y-2">
                    {kris.slice(0, 6).map(k => (
                      <div key={k.id} className={`border rounded-lg p-2.5 flex items-center gap-3 ${k.current_status === "red" ? "border-red-500/25" : k.current_status === "amber" ? "border-amber-500/20" : "border-white/8"}`}>
                        <div className="flex-1 min-w-0">
                          <p className="text-[9px] font-mono text-white/20">{k.id}</p>
                          <p className="text-[10px] text-white/40 truncate">{k.name}</p>
                        </div>
                        <div className="text-right shrink-0">
                          {k.current_value !== null ? (
                            <>
                              <p className={`text-sm font-bold font-mono ${KRI_STATUS[k.current_status]?.split(" ")[0] ?? "text-white/20"}`}>{k.current_value} {k.unit}</p>
                              <span className={`text-[9px] font-mono border px-1 py-0.5 rounded ${KRI_STATUS[k.current_status] ?? "border-white/8"}`}>{k.current_status}</span>
                            </>
                          ) : <span className="text-[9px] text-white/15 font-mono">unset</span>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {kris.slice(6).map(k => (
                    <div key={k.id} className={`border rounded-xl p-3 flex items-center gap-3 ${k.current_status === "red" ? "border-red-500/25" : k.current_status === "amber" ? "border-amber-500/20" : "border-white/8"}`}>
                      <div className="flex-1 min-w-0">
                        <p className="text-[9px] font-mono text-white/20">{k.id} · {k.category}</p>
                        <p className="text-[10px] text-white/40 truncate">{k.name}</p>
                        <p className="text-[8px] text-white/15 font-mono">Green≤{k.green_max} Amber≤{k.amber_max} {k.unit}</p>
                      </div>
                      {k.current_value !== null ? (
                        <div className="text-right shrink-0">
                          <p className={`text-sm font-bold font-mono ${KRI_STATUS[k.current_status]?.split(" ")[0] ?? "text-white/20"}`}>{k.current_value}</p>
                          <span className={`text-[8px] font-mono border px-1 py-0.5 rounded ${KRI_STATUS[k.current_status] ?? "border-white/8"}`}>{k.current_status}</span>
                        </div>
                      ) : <span className="text-[8px] text-white/10 font-mono shrink-0">unset</span>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Stress Tests */}
            {tab === "stress" && (
              <div>
                <p className="text-sm text-white/40 mb-4">ERMG · Scenario Stress Test Engine — {stress.length} scenarios</p>
                <div className="grid sm:grid-cols-2 gap-5 mb-5">
                  <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Run Stress Test</p>
                    <input type="text" value={stressForm.scenario_name} onChange={e => setStressForm(p => ({ ...p, scenario_name: e.target.value }))}
                      placeholder="Scenario name" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-yellow-400" />
                    <textarea value={stressForm.scenario_desc} onChange={e => setStressForm(p => ({ ...p, scenario_desc: e.target.value }))} rows={2}
                      placeholder="Scenario description" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none resize-none" />
                    {[
                      { label: "Impact Score (0–100)", field: "impact_score", min: 0, max: 100 },
                      { label: "Probability (%)", field: "probability", min: 0, max: 100 },
                    ].map(f => (
                      <div key={f.field}>
                        <p className="text-[9px] font-mono text-white/20 mb-0.5">{f.label}</p>
                        <div className="flex items-center gap-3">
                          <input type="range" min={f.min} max={f.max} value={stressForm[f.field as keyof typeof stressForm] as number}
                            onChange={e => setStressForm(p => ({ ...p, [f.field]: Number(e.target.value) }))}
                            className="flex-1 accent-yellow-400 h-1" />
                          <span className="text-xs font-bold font-mono text-yellow-400 w-8 text-right">{stressForm[f.field as keyof typeof stressForm]}{f.field === "probability" ? "%" : ""}</span>
                        </div>
                      </div>
                    ))}
                    <input type="text" value={stressForm.estimated_loss} onChange={e => setStressForm(p => ({ ...p, estimated_loss: e.target.value }))}
                      placeholder="Estimated loss (e.g. $2M–$5M)" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <button onClick={runStress} disabled={!stressForm.scenario_name}
                      className="w-full py-2 bg-yellow-500/15 border border-yellow-500/30 text-yellow-400 text-xs font-mono rounded-lg hover:bg-yellow-500/25 transition-all disabled:opacity-50">
                      Run Stress Test (ERMG)
                    </button>
                    {stressResult?.severity && (
                      <div className="border border-white/8 rounded-lg p-2">
                        <p className="text-[9px] font-mono text-white/20">Severity: <span className="text-yellow-400 font-bold">{stressResult.severity}</span></p>
                      </div>
                    )}
                  </div>
                  <div className="space-y-2">
                    {stress.map(s => {
                      const severity = s.impact_score >= 75 ? "Severe" : s.impact_score >= 50 ? "Significant" : s.impact_score >= 25 ? "Moderate" : "Minor";
                      return (
                        <div key={s.test_id} className={`border rounded-xl p-3 ${s.impact_score >= 75 ? "border-red-500/25" : s.impact_score >= 50 ? "border-orange-500/20" : "border-white/8"}`}>
                          <div className="flex items-center gap-2 mb-1">
                            <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${s.impact_score >= 75 ? "text-red-400 border-red-500/25" : s.impact_score >= 50 ? "text-orange-400 border-orange-500/20" : "text-amber-400 border-amber-500/15"}`}>{severity}</span>
                            <span className="text-[9px] font-mono text-yellow-400/50">Score: {s.impact_score}/100</span>
                            <span className="text-[9px] text-white/15 ml-auto font-mono">{s.affected_risks?.length ?? 0} risks</span>
                          </div>
                          <p className="text-xs font-semibold text-white/50">{s.scenario_name}</p>
                        </div>
                      );
                    })}
                    {stress.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No stress tests yet.</div>}
                  </div>
                </div>
              </div>
            )}

            {/* Tools */}
            {tab === "tools" && (
              <div className="space-y-5">
                {/* Risk appetite */}
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">ERMD · Risk Appetite Statement</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <select value={appForm.category} onChange={e => setAppForm(p => ({ ...p, category: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <select value={appForm.appetite_level} onChange={e => setAppForm(p => ({ ...p, appetite_level: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {APPETITE_LEVELS.map(a => <option key={a} value={a}>{a.toUpperCase()}</option>)}
                    </select>
                    <input type="text" value={appForm.quantitative_limit} onChange={e => setAppForm(p => ({ ...p, quantitative_limit: e.target.value }))}
                      placeholder="Quantitative limit (e.g. $0 acceptable loss)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-yellow-400" />
                    <input type="text" value={appForm.approved_by} onChange={e => setAppForm(p => ({ ...p, approved_by: e.target.value }))}
                      placeholder="Approved by (Board/CISO/CEO)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={setAppetite}
                    className="py-2 px-5 bg-yellow-500/10 border border-yellow-500/20 text-yellow-400/70 text-xs font-mono rounded-lg hover:bg-yellow-500/20 transition-all">
                    Set Appetite (ERMD) — COSO ERM 2017 Principle 6
                  </button>
                  {appResult && <p className="text-xs text-emerald-400 font-mono">{appResult}</p>}
                </div>
              </div>
            )}

            {/* Manifest */}
            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-ERM Invention Manifest · GP-NP-172</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[
                  ["ERMA","GP-#2655","Strategic Risk Register — inherent score + trend + velocity COSO ERM"],
                  ["ERMB","GP-#2656","Risk Universe Taxonomy — 8 categories, 40 seeded enterprise risks"],
                  ["ERMC","GP-#2657","ERM Governance Committee — meeting tracker + agenda + decisions"],
                  ["ERMD","GP-#2658","Risk Appetite Statement — quantified tolerance bands per category"],
                  ["ERME","GP-#2659","KRI Dashboard — 12 seeded KRIs + green/amber/red threshold alerts"],
                  ["ERMF","GP-#2660","Risk Bow-Tie Analyzer — cause→risk→consequence chain mapping"],
                  ["ERMG","GP-#2661","Scenario Stress Test Engine — macro scenario impact×probability scoring"],
                  ["ERMH","GP-#2662","Risk Interconnection Mapper — risk dependency graph (amplifies/triggers)"],
                  ["ERMI","GP-#2663","Board Risk Report — CRTA-sealed board risk pack (top risks + KRIs + stress)"],
                  ["ERMJ","GP-#2664","ERM Evidence Bundle — CRTA-sealed full enterprise risk management pack"],
                ].map(([id, gp, desc]) => (
                  <div key={`${id}-${gp}`} className="flex gap-2 text-xs">
                    <span className="font-mono text-yellow-400/60 w-10 shrink-0">{id}</span>
                    <span className="text-white/20 font-mono w-16 shrink-0">{gp}</span>
                    <span className="text-white/40">{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
