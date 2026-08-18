/**
 * FAM-SRA — Security Risk Assessment Dashboard
 * GP-#2635–#2644 · GP-NP-170
 *
 * Scoping, 15 threat scenarios, control effectiveness (0-5 maturity),
 * 5×5 likelihood×impact matrix, residual risk calculator, RAR workflow,
 * treatment planner, 90-day review cadence, stakeholder brief.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface ScopeRow { scope_id: string; name: string; criticality: string; risk_count: number; reviewer: string | null; created_at: string; }
interface ScenarioRow { id: string; name: string; category: string; threat_source: string; likelihood: number; impact: number; }
interface RiskRow { risk_id: string; scope_id: string; scenario_name: string; likelihood: number; impact: number; inherent_score: number; control_credit: number; residual_score: number; risk_level: string; }
interface TreatmentRow { treatment_id: string; risk_id: string; treatment: string; description: string | null; owner: string | null; status: string; }
interface Stats { total_scopes: number; total_risks: number; very_high_risks: number; high_risks: number; pending_rars: number; planned_treatments: number; seeded_scenarios: number; }

function fmt(iso: string | null) {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }); }
  catch { return iso; }
}
const LEVEL_STYLE: Record<string, string> = {
  "Very High": "text-red-400 border-red-500/35 bg-red-500/5",
  "High":      "text-orange-400 border-orange-500/30",
  "Moderate":  "text-amber-400 border-amber-500/25",
  "Low":       "text-sky-400 border-sky-500/15",
  "Very Low":  "text-emerald-400 border-emerald-500/15",
};
const CRIT_STYLE: Record<string, string> = {
  critical: "text-red-400 border-red-500/30",
  high:     "text-orange-400 border-orange-500/25",
  medium:   "text-amber-400 border-amber-500/20",
  low:      "text-emerald-400 border-emerald-500/15",
};
const TREAT_STYLE: Record<string, string> = {
  mitigate: "text-sky-400", transfer: "text-purple-400", avoid: "text-emerald-400", accept: "text-amber-400",
};

export default function SecurityRiskAssessment() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [scopes, setScopes] = useState<ScopeRow[]>([]);
  const [scenarios, setScenarios] = useState<ScenarioRow[]>([]);
  const [risks, setRisks] = useState<RiskRow[]>([]);
  const [treatments, setTreatments] = useState<TreatmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"scopes"|"scenarios"|"risks"|"treatments"|"brief">("scopes");

  // Scope form
  const [scopeForm, setScopeForm] = useState({ name: "", criticality: "medium", boundary: "", reviewer: "" });
  const [scopeResult, setScopeResult] = useState<string | null>(null);

  // Risk score form
  const [scoreForm, setScoreForm] = useState({ scope_id: "", scenario_id: "", scenario_name: "", likelihood: 3, impact: 3, control_credit: 0 });
  const [scoreResult, setScoreResult] = useState<{ risk_level?: string; residual_score?: number; inherent_score?: number } | null>(null);

  // Treatment form
  const [treatForm, setTreatForm] = useState({ risk_id: "", treatment: "mitigate", description: "", owner: "" });
  const [treatResult, setTreatResult] = useState<string | null>(null);

  // RAR form
  const [rarForm, setRarForm] = useState({ risk_id: "", requestor: "", justification: "" });
  const [rarResult, setRarResult] = useState<string | null>(null);

  // Brief
  const [brief, setBrief] = useState<Record<string, number | string | string[]> | null>(null);

  const load = useCallback(async () => {
    try {
      const [sd, scd, scend, rd, td, bd] = await Promise.all([
        fetch(`${BASE}/sra/stats`).then(r => r.json()),
        fetch(`${BASE}/sra/scopes`).then(r => r.json()),
        fetch(`${BASE}/sra/scenarios`).then(r => r.json()),
        fetch(`${BASE}/sra/risks?limit=30`).then(r => r.json()),
        fetch(`${BASE}/sra/treatments`).then(r => r.json()),
        fetch(`${BASE}/sra/brief`).then(r => r.json()),
      ]);
      setStats(sd as Stats);
      setScopes((scd.scopes ?? []) as ScopeRow[]);
      setScenarios((scend.scenarios ?? []) as ScenarioRow[]);
      setRisks((rd.risks ?? []) as RiskRow[]);
      setTreatments((td.plans ?? []) as TreatmentRow[]);
      setBrief(bd as Record<string, number | string | string[]>);
    } catch { /* non-fatal */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function addScope() {
    if (!scopeForm.name) return;
    const r = await fetch(`${BASE}/sra/scopes`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(scopeForm),
    }).then(d => d.json()) as { scope_id?: string };
    setScopeResult(`Scope: ${r.scope_id}`);
    await load();
  }

  async function scoreRisk() {
    if (!scoreForm.scope_id || !scoreForm.scenario_name) return;
    const r = await fetch(`${BASE}/sra/score`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(scoreForm),
    }).then(d => d.json());
    setScoreResult(r as { risk_level?: string; residual_score?: number; inherent_score?: number });
    await load();
  }

  function applyScenario(s: ScenarioRow) {
    setScoreForm(p => ({ ...p, scenario_id: s.id, scenario_name: s.name, likelihood: s.likelihood, impact: s.impact }));
    setTab("risks");
  }

  async function addTreatment() {
    if (!treatForm.risk_id) return;
    const r = await fetch(`${BASE}/sra/treatments`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(treatForm),
    }).then(d => d.json()) as { treatment_id?: string };
    setTreatResult(`Treatment: ${r.treatment_id}`);
    await load();
  }

  async function addRar() {
    if (!rarForm.risk_id) return;
    const r = await fetch(`${BASE}/sra/rars`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(rarForm),
    }).then(d => d.json()) as { rar_id?: string };
    setRarResult(`RAR: ${r.rar_id}`);
  }

  const TABS = ["scopes","scenarios","risks","treatments","brief"] as const;
  const CRITS = ["critical","high","medium","low"] as const;
  const TREATS = ["mitigate","transfer","avoid","accept"] as const;

  const inhColor = (v: number) => v >= 20 ? "text-red-400" : v >= 12 ? "text-orange-400" : v >= 6 ? "text-amber-400" : "text-sky-400";
  const resColor = (v: number) => v >= 16 ? "text-red-400" : v >= 9 ? "text-orange-400" : v >= 4 ? "text-amber-400" : "text-emerald-400";

  return (
    <>
      <SiteMeta title="Security Risk Assessment · GP" description="FAM-SRA — NIST SP 800-30 5×5 matrix, 15 threat scenarios, control effectiveness, residual risk, RAR, treatment planner." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">
        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-SRA · GP-#2635–#2644 · GP-NP-170</p>
          <h1 className="text-2xl font-bold">Security Risk Assessment</h1>
          <p className="text-white/40 text-sm mt-1">NIST SP 800-30 5×5 matrix · 15 threat scenarios · Control maturity 0–5 · Residual risk calculator · RAR workflow · Treatment planner · ISO 27005:2022 · CMMC L2 RA.2.141 · RMF Step 3</p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-violet-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading risk posture…</p>
          </div>
        ) : (
          <>
            {stats && (
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 mb-8">
                {[
                  { label: "Scopes",          value: stats.total_scopes,       color: "text-white/40" },
                  { label: "Risk Scenarios",   value: stats.seeded_scenarios,   color: "text-white/30" },
                  { label: "Scored Risks",     value: stats.total_risks,        color: "text-white/30" },
                  { label: "Very High Risks",  value: stats.very_high_risks,    color: stats.very_high_risks > 0 ? "text-red-400" : "text-emerald-400" },
                  { label: "High Risks",       value: stats.high_risks,         color: stats.high_risks > 0 ? "text-orange-400" : "text-emerald-400" },
                  { label: "Pending RARs",     value: stats.pending_rars,       color: stats.pending_rars > 0 ? "text-amber-400" : "text-emerald-400" },
                  { label: "Planned Treatments",value: stats.planned_treatments, color: stats.planned_treatments > 0 ? "text-sky-400" : "text-emerald-400" },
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
                    tab === t ? "border-violet-400 text-violet-400" : "border-transparent text-white/40 hover:text-white/60"
                  }`}>{t}</button>
              ))}
            </div>

            {/* Scopes */}
            {tab === "scopes" && (
              <div>
                <p className="text-sm text-white/40 mb-4">SRAA · Asset Risk Scoping — {scopes.length} scopes</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Define Assessment Scope</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={scopeForm.name} onChange={e => setScopeForm(p => ({ ...p, name: e.target.value }))}
                      placeholder="Scope name (e.g. CUI Network Enclave)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-violet-400" />
                    <select value={scopeForm.criticality} onChange={e => setScopeForm(p => ({ ...p, criticality: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {CRITS.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <input type="text" value={scopeForm.reviewer} onChange={e => setScopeForm(p => ({ ...p, reviewer: e.target.value }))}
                      placeholder="Reviewer name" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={scopeForm.boundary} onChange={e => setScopeForm(p => ({ ...p, boundary: e.target.value }))}
                      placeholder="Boundary description (optional)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={addScope} disabled={!scopeForm.name}
                    className="py-2 px-5 bg-violet-500/15 border border-violet-500/30 text-violet-400 text-xs font-mono rounded-lg hover:bg-violet-500/25 transition-all disabled:opacity-50">
                    Define Scope (SRAA) — NIST SP 800-30 Step 2
                  </button>
                  {scopeResult && <p className="text-xs text-emerald-400 font-mono">{scopeResult}</p>}
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  {scopes.map(s => (
                    <div key={s.scope_id} className={`border rounded-xl p-4 ${s.criticality === "critical" ? "border-red-500/25" : "border-white/8"}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${CRIT_STYLE[s.criticality] ?? ""}`}>{s.criticality}</span>
                        <span className="text-[9px] font-mono text-white/20">{s.risk_count ?? 0} risks</span>
                        <span className="text-[9px] text-white/15 ml-auto font-mono">{fmt(s.created_at)}</span>
                      </div>
                      <p className="text-xs font-semibold text-white/60">{s.name}</p>
                      {s.reviewer && <p className="text-[9px] text-white/20 font-mono">Reviewer: {s.reviewer}</p>}
                      <p className="text-[9px] font-mono text-white/15">{s.scope_id}</p>
                    </div>
                  ))}
                  {scopes.length === 0 && <div className="col-span-full text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No scopes defined yet.</div>}
                </div>
              </div>
            )}

            {/* Scenarios */}
            {tab === "scenarios" && (
              <div>
                <p className="text-sm text-white/40 mb-4">SRAB · Threat Scenario Library — {scenarios.length} seeded scenarios</p>
                <div className="grid sm:grid-cols-2 gap-3">
                  {scenarios.map(s => {
                    const inherent = s.likelihood * s.impact;
                    return (
                      <div key={s.id} className={`border rounded-xl p-4 cursor-pointer hover:border-violet-500/30 transition-colors ${inherent >= 20 ? "border-red-500/25" : inherent >= 12 ? "border-orange-500/20" : "border-white/8"}`}
                        onClick={() => applyScenario(s)} title="Click to use in risk scoring">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-[9px] font-mono text-white/20 border border-white/8 px-1 py-0.5 rounded">{s.id}</span>
                          <span className="text-[9px] font-mono text-violet-400/40">{s.category}</span>
                          <span className={`text-[9px] font-mono border px-1 py-0.5 rounded ml-auto ${inherent >= 20 ? "text-red-400 border-red-500/25" : inherent >= 12 ? "text-orange-400 border-orange-500/20" : "text-amber-400 border-amber-500/15"}`}>
                            L{s.likelihood}×I{s.impact}={inherent}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-white/60">{s.name}</p>
                        <p className="text-[9px] text-white/20">{s.threat_source}</p>
                        <p className="text-[9px] text-violet-400/30 font-mono mt-0.5">↑ Click to use in risk scoring</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Risk scoring */}
            {tab === "risks" && (
              <div>
                <p className="text-sm text-white/40 mb-4">SRAD/SRAE · Likelihood × Impact Matrix + Residual Risk</p>
                <div className="grid sm:grid-cols-2 gap-5 mb-5">
                  <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Score Risk (NIST SP 800-30 5×5)</p>
                    <input type="text" value={scoreForm.scope_id} onChange={e => setScoreForm(p => ({ ...p, scope_id: e.target.value }))}
                      placeholder="Scope ID (SRA-…)" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-violet-400" />
                    <input type="text" value={scoreForm.scenario_name} onChange={e => setScoreForm(p => ({ ...p, scenario_name: e.target.value }))}
                      placeholder="Scenario name (or select from Scenarios tab)" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    {["likelihood","impact","control_credit"].map(field => (
                      <div key={field}>
                        <p className="text-[9px] font-mono text-white/20 mb-0.5 capitalize">
                          {field === "control_credit" ? "Control Credit (0–inherent)" : `${field} (1–5)`}
                        </p>
                        <div className="flex items-center gap-3">
                          <input type="range" min={field === "control_credit" ? 0 : 1} max={field === "control_credit" ? 25 : 5}
                            value={scoreForm[field as keyof typeof scoreForm] as number}
                            onChange={e => setScoreForm(p => ({ ...p, [field]: Number(e.target.value) }))}
                            className="flex-1 accent-violet-400 h-1" />
                          <span className="text-xs font-bold font-mono text-violet-400 w-6 text-right">{scoreForm[field as keyof typeof scoreForm]}</span>
                        </div>
                      </div>
                    ))}
                    <button onClick={scoreRisk} disabled={!scoreForm.scope_id || !scoreForm.scenario_name}
                      className="w-full py-2 bg-violet-500/15 border border-violet-500/30 text-violet-400 text-xs font-mono rounded-lg hover:bg-violet-500/25 transition-all disabled:opacity-50">
                      Score Risk (SRAD + SRAE)
                    </button>
                    {scoreResult?.risk_level && (
                      <div className={`border rounded-xl p-3 ${LEVEL_STYLE[scoreResult.risk_level] ?? "border-white/8"}`}>
                        <p className={`text-xl font-bold ${LEVEL_STYLE[scoreResult.risk_level]?.split(" ")[0] ?? "text-white"}`}>{scoreResult.risk_level}</p>
                        <p className="text-[9px] font-mono text-white/30 mt-0.5">Inherent: {scoreResult.inherent_score} → Residual: {scoreResult.residual_score}</p>
                      </div>
                    )}
                  </div>
                  <div className="space-y-2">
                    <p className="text-[10px] font-mono text-white/20 mb-2 uppercase tracking-widest">Scored Risks (by residual score)</p>
                    {risks.slice(0,12).map(r => (
                      <div key={r.risk_id} className={`border rounded-xl p-3 ${r.risk_level === "Very High" ? "border-red-500/30" : r.risk_level === "High" ? "border-orange-500/20" : "border-white/8"}`}>
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${LEVEL_STYLE[r.risk_level] ?? "text-white/20 border-white/8"}`}>{r.risk_level}</span>
                          <span className={`text-[9px] font-mono ${inhColor(r.inherent_score)}`}>I:{r.inherent_score}</span>
                          <span className="text-white/10">→</span>
                          <span className={`text-[9px] font-mono font-bold ${resColor(r.residual_score)}`}>R:{r.residual_score}</span>
                          <span className="text-[9px] text-white/10 font-mono ml-auto">L{r.likelihood}×I{r.impact}</span>
                        </div>
                        <p className="text-[10px] text-white/40 truncate">{r.scenario_name}</p>
                      </div>
                    ))}
                    {risks.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No risks scored yet.</div>}
                  </div>
                </div>
                {/* RAR */}
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">SRAF · Risk Acceptance Request (RAR)</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={rarForm.risk_id} onChange={e => setRarForm(p => ({ ...p, risk_id: e.target.value }))}
                      placeholder="Risk ID (RISK-…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-violet-400" />
                    <input type="text" value={rarForm.requestor} onChange={e => setRarForm(p => ({ ...p, requestor: e.target.value }))}
                      placeholder="Requestor" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <textarea value={rarForm.justification} onChange={e => setRarForm(p => ({ ...p, justification: e.target.value }))} rows={2}
                      placeholder="Justification" className="col-span-2 bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none resize-none" />
                  </div>
                  <button onClick={addRar} disabled={!rarForm.risk_id}
                    className="py-2 px-5 bg-violet-500/10 border border-violet-500/20 text-violet-400/70 text-xs font-mono rounded-lg hover:bg-violet-500/20 transition-all disabled:opacity-50">
                    Submit RAR (SRAF) — ISO 27005:2022 §10.5
                  </button>
                  {rarResult && <p className="text-xs text-emerald-400 font-mono">{rarResult}</p>}
                </div>
              </div>
            )}

            {/* Treatments */}
            {tab === "treatments" && (
              <div>
                <p className="text-sm text-white/40 mb-4">SRAG · Risk Treatment Planner — {treatments.length} plans</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Create Treatment Plan</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={treatForm.risk_id} onChange={e => setTreatForm(p => ({ ...p, risk_id: e.target.value }))}
                      placeholder="Risk ID (RISK-…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-violet-400" />
                    <select value={treatForm.treatment} onChange={e => setTreatForm(p => ({ ...p, treatment: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {TREATS.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                    <input type="text" value={treatForm.owner} onChange={e => setTreatForm(p => ({ ...p, owner: e.target.value }))}
                      placeholder="Owner" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <textarea value={treatForm.description} onChange={e => setTreatForm(p => ({ ...p, description: e.target.value }))} rows={2}
                      placeholder="Treatment description" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none resize-none" />
                  </div>
                  <button onClick={addTreatment} disabled={!treatForm.risk_id}
                    className="py-2 px-5 bg-violet-500/15 border border-violet-500/30 text-violet-400 text-xs font-mono rounded-lg hover:bg-violet-500/25 transition-all disabled:opacity-50">
                    Create Treatment (SRAG) — ISO 27005:2022 §10
                  </button>
                  {treatResult && <p className="text-xs text-emerald-400 font-mono">{treatResult}</p>}
                </div>
                <div className="space-y-2">
                  {treatments.map(t => (
                    <div key={t.treatment_id} className="border border-white/8 rounded-xl p-4">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[9px] font-mono font-bold ${TREAT_STYLE[t.treatment] ?? "text-white/30"}`}>{t.treatment.toUpperCase()}</span>
                        <span className={`text-[9px] font-mono border px-1 py-0.5 rounded ${t.status === "complete" ? "text-emerald-400 border-emerald-500/20" : "text-amber-400 border-amber-500/15"}`}>{t.status}</span>
                        {t.owner && <span className="text-[9px] text-white/20 font-mono ml-auto">{t.owner}</span>}
                      </div>
                      {t.description && <p className="text-xs text-white/40">{t.description}</p>}
                      <p className="text-[9px] font-mono text-white/15">{t.risk_id}</p>
                    </div>
                  ))}
                  {treatments.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No treatment plans yet.</div>}
                </div>
              </div>
            )}

            {/* Brief */}
            {tab === "brief" && brief && (
              <div className="space-y-4">
                <p className="text-sm text-white/40">SRAI · Stakeholder Risk Brief</p>
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    { label: "Assessment Scopes",   value: brief.total_scopes,         color: "text-white/40" },
                    { label: "Scored Risks",         value: brief.total_risks,          color: "text-white/30" },
                    { label: "Very High Risks",      value: brief.very_high_risks,      color: Number(brief.very_high_risks) > 0 ? "text-red-400" : "text-emerald-400" },
                    { label: "High Risks",           value: brief.high_risks,           color: Number(brief.high_risks) > 0 ? "text-orange-400" : "text-emerald-400" },
                    { label: "Pending RARs",         value: brief.pending_rars,         color: Number(brief.pending_rars) > 0 ? "text-amber-400" : "text-emerald-400" },
                    { label: "Planned Treatments",   value: brief.planned_treatments,   color: "text-sky-400" },
                    { label: "Completed Treatments", value: brief.completed_treatments, color: "text-emerald-400" },
                    { label: "Threat Scenarios",     value: brief.threat_scenarios_seeded, color: "text-white/25" },
                  ].map(s => (
                    <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-4 text-center">
                      <div className={`text-2xl font-bold font-mono mb-0.5 ${s.color}`}>{String(s.value)}</div>
                      <div className="text-[9px] text-white/20 uppercase tracking-wider font-mono">{s.label}</div>
                    </div>
                  ))}
                </div>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4">
                  <p className="text-[10px] font-mono text-white/20 mb-2">Regulatory Coverage</p>
                  {(Array.isArray(brief.regulatory_refs) ? brief.regulatory_refs : []).map(r => (
                    <span key={String(r)} className="inline-block mr-2 mb-1 text-[9px] font-mono border border-white/8 text-white/30 px-2 py-0.5 rounded">{String(r)}</span>
                  ))}
                </div>
              </div>
            )}

            {/* Manifest */}
            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-SRA Invention Manifest · GP-NP-170</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[
                  ["SRAA","GP-#2635","Asset Risk Scoping — scope boundaries, criticality, reviewer, boundary definition"],
                  ["SRAB","GP-#2636","Threat Scenario Library — 15 seeded scenarios with inherent L×I scores"],
                  ["SRAC","GP-#2637","Control Effectiveness Scorer — CMMC 0–5 maturity → control credit %"],
                  ["SRAD","GP-#2638","Likelihood × Impact Matrix — NIST SP 800-30 5×5 inherent score engine"],
                  ["SRAE","GP-#2639","Residual Risk Calculator — inherent − control credit = residual + level label"],
                  ["SRAF","GP-#2640","Risk Acceptance Workflow — RAR approve/deny queue (ISO 27005 §10.5)"],
                  ["SRAG","GP-#2641","Risk Treatment Planner — mitigate/transfer/avoid/accept per risk (ISO 27005 §10)"],
                  ["SRAH","GP-#2642","Risk Review Cadence Tracker — 90-day cycle with next-review date tracking"],
                  ["SRAI","GP-#2643","Stakeholder Risk Brief — CRTA-sealed exec risk summary"],
                  ["SRAJ","GP-#2644","Risk Assessment Evidence Bundle — CRTA-sealed full risk assessment pack"],
                ].map(([id, gp, desc]) => (
                  <div key={`${id}-${gp}`} className="flex gap-2 text-xs">
                    <span className="font-mono text-violet-400/60 w-10 shrink-0">{id}</span>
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
