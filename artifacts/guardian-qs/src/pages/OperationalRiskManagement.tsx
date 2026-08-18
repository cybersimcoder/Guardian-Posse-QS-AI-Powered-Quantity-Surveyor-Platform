/**
 * FAM-ORM — Operational Risk Management Dashboard
 * GP-#2595–#2604 · GP-NP-166
 *
 * Risk register (5×5), BIA, BCP tracker, RTO/RPO monitor,
 * risk acceptance workflow, operational events, crisis checklist,
 * KRI engine, resilience brief.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface Risk { risk_id: string; title: string; category: string; likelihood: number; impact: number; risk_score: number; status: string; owner: string | null; }
interface BiaFunc { bia_id: string; function_name: string; criticality: string; rto_target_h: number; rpo_target_h: number; }
interface BcpItem { bcp_id: string; name: string; version: string; status: string; test_result: string | null; next_test_due: string | null; }
interface OrmEvent { event_id: string; event_type: string; title: string; loss_amount: string | null; occurred_at: string; }
interface KriReading { kri_name: string; value: string; threshold: string | null; breached: boolean; period: string | null; }
interface Stats { total_risks: number; open_high_risks: number; bcp_tests_overdue: number; total_events: number; total_event_loss: number; breached_kris_7d: number; }
interface CrisisStep { step: number; action: string; owner: string; timeframe: string; }

function fmt(iso: string | null) {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }); }
  catch { return iso; }
}
const SCORE_COLOR = (s: number) => s >= 20 ? "text-red-400" : s >= 15 ? "text-orange-400" : s >= 8 ? "text-amber-400" : "text-emerald-400";
const CRIT_STYLE: Record<string, string> = {
  critical: "text-red-400 border-red-500/30", high: "text-orange-400 border-orange-500/25",
  medium: "text-amber-400 border-amber-500/20", low: "text-emerald-400 border-emerald-500/15",
};

export default function OperationalRiskManagement() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [risks, setRisks] = useState<Risk[]>([]);
  const [bia, setBia] = useState<BiaFunc[]>([]);
  const [bcps, setBcps] = useState<BcpItem[]>([]);
  const [events, setEvents] = useState<OrmEvent[]>([]);
  const [kri, setKri] = useState<KriReading[]>([]);
  const [checklist, setChecklist] = useState<CrisisStep[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"risks"|"bia"|"bcp"|"events"|"kri">("risks");

  // Risk form
  const [riskForm, setRiskForm] = useState({ title: "", category: "operational", likelihood: 3, impact: 3, owner: "", controls: "" });
  const [riskResult, setRiskResult] = useState<{ risk_id?: string; score?: number; risk_level?: string } | null>(null);

  // BIA form
  const [biaForm, setBiaForm] = useState({ function_name: "", criticality: "high", rto_target_h: 4, rpo_target_h: 1 });
  const [biaResult, setBiaResult] = useState<string | null>(null);

  // BCP form
  const [bcpForm, setBcpForm] = useState({ name: "", scope: "", approved_by: "" });
  const [bcpResult, setBcpResult] = useState<string | null>(null);

  // Event form
  const [evtForm, setEvtForm] = useState({ event_type: "near_miss", title: "", loss_amount: "" });
  const [evtResult, setEvtResult] = useState<string | null>(null);

  // KRI form
  const [kriForm, setKriForm] = useState({ kri_name: "", value: 0, period: "" });
  const [kriResult, setKriResult] = useState<{ breached?: boolean } | null>(null);

  const load = useCallback(async () => {
    try {
      const [sd, rd, bd, bcp, ev, kd, cl] = await Promise.all([
        fetch(`${BASE}/orm/stats`).then(r => r.json()),
        fetch(`${BASE}/orm/risks?limit=20`).then(r => r.json()),
        fetch(`${BASE}/orm/bia`).then(r => r.json()),
        fetch(`${BASE}/orm/bcp`).then(r => r.json()),
        fetch(`${BASE}/orm/events?limit=15`).then(r => r.json()),
        fetch(`${BASE}/orm/kri`).then(r => r.json()),
        fetch(`${BASE}/orm/crisis-checklist`).then(r => r.json()),
      ]);
      setStats(sd as Stats);
      setRisks((rd.risks ?? []) as Risk[]);
      setBia((bd.functions ?? []) as BiaFunc[]);
      setBcps((bcp.bcps ?? []) as BcpItem[]);
      setEvents((ev.events ?? []) as OrmEvent[]);
      setKri((kd.kri_readings ?? []) as KriReading[]);
      setChecklist((cl.checklist ?? []) as CrisisStep[]);
    } catch { /* non-fatal */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function addRisk() {
    if (!riskForm.title) return;
    const r = await fetch(`${BASE}/orm/risks`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(riskForm),
    }).then(d => d.json());
    setRiskResult(r as typeof riskResult);
    setRiskForm({ title: "", category: "operational", likelihood: 3, impact: 3, owner: "", controls: "" });
    await load();
  }

  async function addBia() {
    if (!biaForm.function_name) return;
    const r = await fetch(`${BASE}/orm/bia`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(biaForm),
    }).then(d => d.json()) as { bia_id?: string };
    setBiaResult(`BIA: ${r.bia_id}`);
    await load();
  }

  async function addBcp() {
    if (!bcpForm.name) return;
    const r = await fetch(`${BASE}/orm/bcp`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(bcpForm),
    }).then(d => d.json()) as { bcp_id?: string };
    setBcpResult(`BCP: ${r.bcp_id}`);
    await load();
  }

  async function addEvent() {
    if (!evtForm.title) return;
    const r = await fetch(`${BASE}/orm/events`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...evtForm, loss_amount: evtForm.loss_amount ? Number(evtForm.loss_amount) : undefined }),
    }).then(d => d.json()) as { event_id?: string };
    setEvtResult(`Event: ${r.event_id}`);
    await load();
  }

  async function recordKri() {
    if (!kriForm.kri_name) return;
    const r = await fetch(`${BASE}/orm/kri`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(kriForm),
    }).then(d => d.json());
    setKriResult(r as typeof kriResult);
    await load();
  }

  async function updateRiskStatus(id: string, status: string) {
    await fetch(`${BASE}/orm/risks/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    await load();
  }

  const TABS = ["risks","bia","bcp","events","kri"] as const;
  const CATEGORIES = ["operational","financial","legal","reputational","strategic","technology","people"] as const;
  const EVENT_TYPES = ["near_miss","loss","disruption","near_recovery","test"] as const;
  const KRI_NAMES = ["System Availability","Incident Resolution Time","Failed Change Requests","Open High Risks","Overdue BCP Tests","Staff Turnover (Key Roles)"] as const;

  return (
    <>
      <SiteMeta title="Operational Risk Management · GP" description="FAM-ORM — Risk register (5×5), BIA, BCP tracker, RTO/RPO, crisis checklist, KRI alerting. ISO 22301/31000." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">
        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-ORM · GP-#2595–#2604 · GP-NP-166</p>
          <h1 className="text-2xl font-bold">Operational Risk Management</h1>
          <p className="text-white/40 text-sm mt-1">5×5 risk heat map · Business Impact Analysis · BCP tracker · RTO/RPO monitor · Crisis checklist · KRI engine · NIST SP 800-34/53 CP · ISO 22301/31000</p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-orange-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading operational risk posture…</p>
          </div>
        ) : (
          <>
            {stats && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 mb-8">
                {[
                  { label: "Total Risks",     value: stats.total_risks,         color: "text-white/40" },
                  { label: "Open High",       value: stats.open_high_risks,     color: stats.open_high_risks > 0 ? "text-red-400" : "text-emerald-400" },
                  { label: "BCP Tests Due",   value: stats.bcp_tests_overdue,   color: stats.bcp_tests_overdue > 0 ? "text-amber-400" : "text-emerald-400" },
                  { label: "Events",          value: stats.total_events,        color: "text-white/30" },
                  { label: "Event Loss $",    value: stats.total_event_loss > 0 ? `$${(stats.total_event_loss / 1000).toFixed(0)}K` : "$0", color: stats.total_event_loss > 0 ? "text-orange-400" : "text-white/30" },
                  { label: "KRI Breaches 7d", value: stats.breached_kris_7d,   color: stats.breached_kris_7d > 0 ? "text-red-400" : "text-emerald-400" },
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
                  className={`px-4 py-2 text-xs font-mono uppercase whitespace-nowrap transition-colors border-b-2 -mb-px ${
                    tab === t ? "border-orange-400 text-orange-400" : "border-transparent text-white/40 hover:text-white/60"
                  }`}>{t}</button>
              ))}
            </div>

            {/* Risks */}
            {tab === "risks" && (
              <div>
                <p className="text-sm text-white/40 mb-4">ORMA · Risk Register (5×5 Heat Map) — {risks.filter(r => r.status === "open").length} open</p>
                {/* Heat map visual */}
                <div className="grid grid-cols-4 gap-2 mb-5">
                  {[{ l: "Critical (20–25)", c: "border-red-500/30 text-red-400", score: [20,25] },
                    { l: "High (15–19)", c: "border-orange-500/25 text-orange-400", score: [15,19] },
                    { l: "Medium (8–14)", c: "border-amber-500/20 text-amber-400", score: [8,14] },
                    { l: "Low (1–7)", c: "border-emerald-500/15 text-emerald-400", score: [1,7] }].map(({ l, c, score: [min, max] }) => {
                    const cnt = risks.filter(r => r.risk_score >= min && r.risk_score <= max && r.status === "open").length;
                    return (
                      <div key={l} className={`border rounded-xl p-2.5 text-center ${c}`}>
                        <div className="text-xl font-bold font-mono">{cnt}</div>
                        <div className="text-[9px] opacity-70">{l}</div>
                      </div>
                    );
                  })}
                </div>
                <div className="space-y-2 mb-5">
                  {risks.map(r => (
                    <div key={r.risk_id} className={`border rounded-xl p-3 flex items-start gap-3 ${r.risk_score >= 20 ? "border-red-500/20" : r.risk_score >= 15 ? "border-orange-500/15" : "border-white/8"}`}>
                      <div className="text-center shrink-0 w-12">
                        <p className={`text-xl font-bold font-mono ${SCORE_COLOR(r.risk_score)}`}>{r.risk_score}</p>
                        <p className="text-[8px] font-mono text-white/15">{r.likelihood}×{r.impact}</p>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="text-[9px] font-mono border border-white/8 text-white/20 px-1 py-0.5 rounded">{r.category}</span>
                          <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${r.status === "open" ? "text-amber-400 border-amber-500/25" : "text-emerald-400 border-emerald-500/20"}`}>{r.status}</span>
                          {r.owner && <span className="text-[9px] text-white/20">{r.owner}</span>}
                        </div>
                        <p className="text-xs text-white/60 font-semibold">{r.title}</p>
                      </div>
                      {r.status === "open" && (
                        <div className="flex gap-1 shrink-0">
                          <button onClick={() => updateRiskStatus(r.risk_id, "mitigated")} className="text-[9px] font-mono border border-white/8 text-white/20 px-1.5 py-0.5 rounded hover:text-emerald-400 hover:border-emerald-500/30 transition-all">mitigate</button>
                          <button onClick={() => updateRiskStatus(r.risk_id, "accepted")} className="text-[9px] font-mono border border-white/8 text-white/20 px-1.5 py-0.5 rounded hover:text-amber-400 hover:border-amber-500/30 transition-all">accept</button>
                        </div>
                      )}
                    </div>
                  ))}
                  {risks.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No risks registered yet.</div>}
                </div>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Add Risk (ORMA)</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={riskForm.title} onChange={e => setRiskForm(p => ({ ...p, title: e.target.value }))}
                      placeholder="Risk title" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-orange-400" />
                    <select value={riskForm.category} onChange={e => setRiskForm(p => ({ ...p, category: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    <div>
                      <p className="text-[9px] text-white/25 mb-1 font-mono">Likelihood (1–5)</p>
                      <input type="number" min={1} max={5} value={riskForm.likelihood} onChange={e => setRiskForm(p => ({ ...p, likelihood: Number(e.target.value) }))}
                        className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    </div>
                    <div>
                      <p className="text-[9px] text-white/25 mb-1 font-mono">Impact (1–5)</p>
                      <input type="number" min={1} max={5} value={riskForm.impact} onChange={e => setRiskForm(p => ({ ...p, impact: Number(e.target.value) }))}
                        className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    </div>
                    <div className="col-span-2">
                      <p className="text-[9px] text-white/25 mb-1 font-mono">Owner</p>
                      <input type="text" value={riskForm.owner} onChange={e => setRiskForm(p => ({ ...p, owner: e.target.value }))}
                        placeholder="Risk owner" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <button onClick={addRisk} disabled={!riskForm.title}
                      className="py-2 px-5 bg-orange-500/15 border border-orange-500/30 text-orange-400 text-xs font-mono rounded-lg hover:bg-orange-500/25 transition-all disabled:opacity-50">
                      Add Risk
                    </button>
                    {riskResult && <p className="text-xs font-mono"><span className={SCORE_COLOR(riskResult.score ?? 0)}>Score: {riskResult.score} · {riskResult.risk_level}</span></p>}
                  </div>
                </div>
              </div>
            )}

            {/* BIA */}
            {tab === "bia" && (
              <div>
                <p className="text-sm text-white/40 mb-4">ORMB · Business Impact Analysis — {bia.filter(b => b.criticality === "critical").length} critical functions</p>
                <div className="grid sm:grid-cols-2 gap-2 mb-5">
                  {bia.map(b => (
                    <div key={b.bia_id} className={`border rounded-xl p-4 ${b.criticality === "critical" ? "border-red-500/25" : "border-white/8"}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${CRIT_STYLE[b.criticality] ?? "text-white/30 border-white/8"}`}>{b.criticality}</span>
                      </div>
                      <p className="text-sm font-semibold text-white/60">{b.function_name}</p>
                      <div className="flex gap-4 mt-1">
                        <div>
                          <p className="text-[9px] text-white/20 font-mono">RTO</p>
                          <p className={`text-xs font-mono font-bold ${b.rto_target_h <= 4 ? "text-emerald-400" : b.rto_target_h <= 8 ? "text-amber-400" : "text-orange-400"}`}>{b.rto_target_h}h</p>
                        </div>
                        <div>
                          <p className="text-[9px] text-white/20 font-mono">RPO</p>
                          <p className={`text-xs font-mono font-bold ${b.rpo_target_h <= 1 ? "text-emerald-400" : b.rpo_target_h <= 4 ? "text-amber-400" : "text-orange-400"}`}>{b.rpo_target_h}h</p>
                        </div>
                      </div>
                    </div>
                  ))}
                  {bia.length === 0 && <div className="col-span-full text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No BIA functions defined yet.</div>}
                </div>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Add BIA Function (ORMB)</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={biaForm.function_name} onChange={e => setBiaForm(p => ({ ...p, function_name: e.target.value }))}
                      placeholder="Business function/process" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-orange-400" />
                    <select value={biaForm.criticality} onChange={e => setBiaForm(p => ({ ...p, criticality: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {["critical","high","medium","low"].map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <div>
                      <p className="text-[9px] text-white/20 mb-1 font-mono">RTO (hours)</p>
                      <input type="number" value={biaForm.rto_target_h} onChange={e => setBiaForm(p => ({ ...p, rto_target_h: Number(e.target.value) }))}
                        className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    </div>
                    <div>
                      <p className="text-[9px] text-white/20 mb-1 font-mono">RPO (hours)</p>
                      <input type="number" value={biaForm.rpo_target_h} onChange={e => setBiaForm(p => ({ ...p, rpo_target_h: Number(e.target.value) }))}
                        className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    </div>
                  </div>
                  <button onClick={addBia} disabled={!biaForm.function_name}
                    className="py-2 px-5 bg-orange-500/15 border border-orange-500/30 text-orange-400 text-xs font-mono rounded-lg hover:bg-orange-500/25 transition-all disabled:opacity-50">
                    Add BIA Function
                  </button>
                  {biaResult && <p className="text-xs text-emerald-400 font-mono">{biaResult}</p>}
                </div>
              </div>
            )}

            {/* BCP */}
            {tab === "bcp" && (
              <div>
                <p className="text-sm text-white/40 mb-4">ORMC · BCP Tracker + ORMG Crisis Checklist</p>
                <div className="grid sm:grid-cols-2 gap-5 mb-5">
                  <div className="space-y-2">
                    {bcps.map(b => {
                      const testDue = b.next_test_due && new Date(b.next_test_due) < new Date();
                      return (
                        <div key={b.bcp_id} className={`border rounded-xl p-4 ${testDue ? "border-amber-500/25" : "border-white/8"}`}>
                          <div className="flex items-center gap-2 mb-1">
                            <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${b.status === "active" ? "text-emerald-400 border-emerald-500/25" : "text-white/30 border-white/8"}`}>{b.status}</span>
                            <span className="text-[9px] font-mono text-white/20">v{b.version}</span>
                            {testDue && <span className="text-[9px] font-mono text-amber-400 border border-amber-500/30 px-1 py-0.5 rounded">TEST DUE</span>}
                          </div>
                          <p className="text-sm font-semibold text-white/60">{b.name}</p>
                          {b.test_result && <p className={`text-[9px] font-mono ${b.test_result === "pass" ? "text-emerald-400" : b.test_result === "partial" ? "text-amber-400" : "text-red-400"}`}>Last test: {b.test_result}</p>}
                          <p className="text-[9px] font-mono text-white/15">Next test: {fmt(b.next_test_due)}</p>
                        </div>
                      );
                    })}
                    {bcps.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No BCPs defined yet.</div>}
                    <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-2">
                      <input type="text" value={bcpForm.name} onChange={e => setBcpForm(p => ({ ...p, name: e.target.value }))}
                        placeholder="BCP name" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-orange-400" />
                      <input type="text" value={bcpForm.scope} onChange={e => setBcpForm(p => ({ ...p, scope: e.target.value }))}
                        placeholder="Scope (optional)" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                      <button onClick={addBcp} disabled={!bcpForm.name}
                        className="w-full py-1.5 bg-orange-500/10 border border-orange-500/20 text-orange-400 text-xs font-mono rounded-lg hover:bg-orange-500/20 transition-all disabled:opacity-50">
                        Add BCP
                      </button>
                      {bcpResult && <p className="text-xs text-emerald-400 font-mono">{bcpResult}</p>}
                    </div>
                  </div>
                  <div className="border border-white/8 bg-white/2 rounded-xl p-4">
                    <p className="text-[10px] font-mono text-white/20 mb-3 uppercase tracking-widest">ORMG · Crisis Management Checklist (8 Steps)</p>
                    <div className="space-y-2">
                      {checklist.map(step => (
                        <div key={step.step} className="flex gap-3 items-start">
                          <div className="w-5 h-5 rounded-full border border-white/15 flex items-center justify-center shrink-0 mt-0.5">
                            <span className="text-[9px] font-mono text-white/30">{step.step}</span>
                          </div>
                          <div>
                            <p className="text-[10px] text-white/50 font-semibold">{step.action}</p>
                            <p className="text-[9px] text-white/20 font-mono">{step.owner} · {step.timeframe}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Events */}
            {tab === "events" && (
              <div>
                <p className="text-sm text-white/40 mb-4">ORMF · Operational Event Logger</p>
                <div className="grid sm:grid-cols-2 gap-5 mb-5">
                  <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-2">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Log Operational Event</p>
                    <select value={evtForm.event_type} onChange={e => setEvtForm(p => ({ ...p, event_type: e.target.value }))}
                      className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {EVENT_TYPES.map(t => <option key={t} value={t}>{t.replace("_"," ")}</option>)}
                    </select>
                    <input type="text" value={evtForm.title} onChange={e => setEvtForm(p => ({ ...p, title: e.target.value }))}
                      placeholder="Event description" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-orange-400" />
                    <input type="number" value={evtForm.loss_amount} onChange={e => setEvtForm(p => ({ ...p, loss_amount: e.target.value }))}
                      placeholder="Loss amount $ (optional)" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <button onClick={addEvent} disabled={!evtForm.title}
                      className="w-full py-1.5 bg-orange-500/15 border border-orange-500/30 text-orange-400 text-xs font-mono rounded-lg hover:bg-orange-500/25 transition-all disabled:opacity-50">
                      Log Event (ORMF)
                    </button>
                    {evtResult && <p className="text-xs text-emerald-400 font-mono">{evtResult}</p>}
                  </div>
                  <div className="space-y-2">
                    {events.map(e => (
                      <div key={e.event_id} className="border border-white/8 rounded-xl p-3">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-[9px] font-mono border border-white/8 text-white/20 px-1 py-0.5 rounded">{e.event_type.replace("_"," ")}</span>
                          {e.loss_amount && Number(e.loss_amount) > 0 && <span className="text-[9px] font-mono text-orange-400">${Number(e.loss_amount).toLocaleString()}</span>}
                          <span className="text-[9px] text-white/15 ml-auto font-mono">{fmt(e.occurred_at)}</span>
                        </div>
                        <p className="text-xs text-white/50">{e.title}</p>
                      </div>
                    ))}
                    {events.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No events logged.</div>}
                  </div>
                </div>
              </div>
            )}

            {/* KRI */}
            {tab === "kri" && (
              <div>
                <p className="text-sm text-white/40 mb-4">ORMH · Key Risk Indicator Engine — {kri.filter(k => k.breached).length} breached</p>
                <div className="grid sm:grid-cols-2 gap-5 mb-5">
                  <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-2">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Record KRI Reading</p>
                    <select value={kriForm.kri_name} onChange={e => setKriForm(p => ({ ...p, kri_name: e.target.value }))}
                      className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">Select KRI…</option>
                      {KRI_NAMES.map(k => <option key={k} value={k}>{k}</option>)}
                    </select>
                    <input type="number" step="0.01" value={kriForm.value} onChange={e => setKriForm(p => ({ ...p, value: Number(e.target.value) }))}
                      placeholder="Current value" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-orange-400" />
                    <input type="text" value={kriForm.period} onChange={e => setKriForm(p => ({ ...p, period: e.target.value }))}
                      placeholder="Period (e.g. 2026-08)" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <button onClick={recordKri} disabled={!kriForm.kri_name}
                      className="w-full py-1.5 bg-orange-500/10 border border-orange-500/20 text-orange-400 text-xs font-mono rounded-lg hover:bg-orange-500/20 transition-all disabled:opacity-50">
                      Record KRI (ORMH)
                    </button>
                    {kriResult && <p className={`text-xs font-mono ${kriResult.breached ? "text-red-400" : "text-emerald-400"}`}>{kriResult.breached ? "⚠ KRI BREACHED" : "✓ Within threshold"}</p>}
                  </div>
                  <div className="space-y-2">
                    {kri.map(k => (
                      <div key={k.kri_name} className={`border rounded-xl p-3 flex items-center gap-3 ${k.breached ? "border-red-500/25" : "border-white/8"}`}>
                        <div className="flex-1">
                          <p className="text-[10px] text-white/50 font-semibold">{k.kri_name}</p>
                          <p className="text-[9px] font-mono text-white/20">Period: {k.period ?? "—"}</p>
                        </div>
                        <div className="text-right">
                          <p className={`text-sm font-bold font-mono ${k.breached ? "text-red-400" : "text-emerald-400"}`}>{Number(k.value).toFixed(2)}</p>
                          {k.threshold && <p className="text-[9px] font-mono text-white/15">threshold: {Number(k.threshold).toFixed(2)}</p>}
                        </div>
                        {k.breached && <span className="text-[8px] font-mono text-red-400 border border-red-500/30 px-1 py-0.5 rounded shrink-0">BREACH</span>}
                      </div>
                    ))}
                    {kri.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No KRI readings yet.</div>}
                  </div>
                </div>
              </div>
            )}

            {/* Manifest */}
            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-ORM Invention Manifest · GP-NP-166</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[
                  ["ORMA","GP-#2595","Operational Risk Register — 5×5 heat-map scoring with GENERATED risk_score column"],
                  ["ORMB","GP-#2596","Business Impact Analysis — BIA per function with RTO/RPO targets"],
                  ["ORMC","GP-#2597","BCP Tracker — plan status, test cadence, 6-month test schedule"],
                  ["ORMD","GP-#2598","RTO/RPO Monitor — target vs actual gap view per critical function"],
                  ["ORME","GP-#2599","Risk Acceptance Workflow — RAR approve/deny + auto risk status update"],
                  ["ORMF","GP-#2600","Operational Event Logger — near-miss + loss events with total loss aggregation"],
                  ["ORMG","GP-#2601","Crisis Management Checklist — 8-step ISO 22301-aligned response procedure"],
                  ["ORMH","GP-#2602","Key Risk Indicator Engine — 6 KRI defaults + threshold breach alerting"],
                  ["ORMI","GP-#2603","Operational Resilience Brief — CRTA-sealed exec brief with all KPIs"],
                  ["ORMJ","GP-#2604","Operational Risk Evidence Bundle — CRTA-sealed full pack (ISO 22301/31000)"],
                ].map(([id, gp, desc]) => (
                  <div key={`${id}-${gp}`} className="flex gap-2 text-xs">
                    <span className="font-mono text-orange-400/60 w-10 shrink-0">{id}</span>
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
