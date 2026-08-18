/**
 * FAM-CRI — Cyber Risk Intelligence Dashboard
 * GP-#2505–#2514 · GP-NP-157
 *
 * FAIR-lite risk register, 5×5 likelihood/impact matrix, residual risk calculator,
 * risk treatment tracker, acceptance workflow, board-ready executive brief.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface Risk {
  risk_id: string; asset_name: string; asset_type: string; threat: string;
  vulnerability: string; likelihood: number; impact: number; ale: number;
  risk_score: number; zone: string; treatment: string; treatment_status: string;
  owner: string | null; accepted: boolean; created_at: string;
}
interface Stats {
  total: number; critical: number; high: number; elevated: number; open_risks: number;
}
interface Brief {
  total_risks: number; by_zone: Record<string, number>; open_risks: number;
  avg_ale: number; overall_posture: string; top_risks: Risk[]; receipt_crta: string;
}

function fmt(iso: string | null) {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleDateString(); } catch { return iso; }
}

const ZONE_STYLE: Record<string, string> = {
  critical:   "text-red-400 border-red-500/30 bg-red-500/5",
  high:       "text-orange-400 border-orange-500/30 bg-orange-500/5",
  elevated:   "text-amber-400 border-amber-500/30 bg-amber-500/5",
  acceptable: "text-emerald-400 border-emerald-500/20 bg-emerald-500/3",
};

const MATRIX_ZONE = (l: number, i: number) => {
  const s = l * i;
  if (s >= 16) return "bg-red-500/25 border-red-500/30";
  if (s >= 11) return "bg-orange-500/20 border-orange-500/20";
  if (s >= 5)  return "bg-amber-500/15 border-amber-500/20";
  return "bg-emerald-500/10 border-emerald-500/15";
};

export default function CyberRiskIntelligence() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [risks, setRisks] = useState<Risk[]>([]);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [matrix, setMatrix] = useState<number[][] | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"register"|"matrix"|"brief"|"add"|"tools">("register");

  // Add risk form
  const [riskForm, setRiskForm] = useState({
    asset_name: "", asset_type: "system", threat: "", vulnerability: "",
    likelihood: "3", impact: "3", lef: "1", mag: "50000", owner: "", treatment: "mitigate",
  });
  const [submitting, setSubmitting] = useState(false);
  const [addResult, setAddResult] = useState<Record<string,unknown> | null>(null);

  // FAIR quantifier
  const [qForm, setQForm] = useState({ lef: "2", mag: "100000", likelihood: "3", impact: "3" });
  const [qResult, setQResult] = useState<{
    ale: number; ale_formatted: string; risk_score: number; zone: string; interpretation: string;
  } | null>(null);

  // Residual calc
  const [rForm, setRForm] = useState({ risk_score: "60", control_effectiveness: "0.6" });
  const [rResult, setRResult] = useState<{
    inherent_score: number; residual_score: number; residual_zone: string;
  } | null>(null);

  const load = useCallback(async () => {
    try {
      const [sd, rd, brd, md] = await Promise.all([
        fetch(`${BASE}/cri/stats`).then(r => r.json()),
        fetch(`${BASE}/cri/risks?limit=25`).then(r => r.json()),
        fetch(`${BASE}/cri/brief`).then(r => r.json()),
        fetch(`${BASE}/cri/matrix`).then(r => r.json()),
      ]);
      setStats(sd as Stats);
      setRisks((rd.risks ?? []) as Risk[]);
      setBrief(brd as Brief);
      setMatrix((md.matrix ?? null) as number[][] | null);
    } catch { /* non-fatal */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function addRisk() {
    setSubmitting(true); setAddResult(null);
    try {
      const r = await fetch(`${BASE}/cri/risks`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...riskForm,
          likelihood: Number(riskForm.likelihood),
          impact: Number(riskForm.impact),
          lef: Number(riskForm.lef),
          mag: Number(riskForm.mag),
        }),
      }).then(d => d.json());
      setAddResult(r as Record<string,unknown>);
      setRiskForm({ asset_name: "", asset_type: "system", threat: "", vulnerability: "", likelihood: "3", impact: "3", lef: "1", mag: "50000", owner: "", treatment: "mitigate" });
      await load();
    } finally { setSubmitting(false); }
  }

  async function quantify() {
    const r = await fetch(`${BASE}/cri/quantify`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lef: Number(qForm.lef), mag: Number(qForm.mag),
        likelihood: Number(qForm.likelihood), impact: Number(qForm.impact),
      }),
    }).then(d => d.json());
    setQResult(r as typeof qResult);
  }

  async function calcResidual() {
    const r = await fetch(`${BASE}/cri/residual`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ risk_score: Number(rForm.risk_score), control_effectiveness: Number(rForm.control_effectiveness) }),
    }).then(d => d.json());
    setRResult(r as typeof rResult);
  }

  const TABS = ["register","matrix","brief","add","tools"] as const;
  const LEVELS = [1,2,3,4,5];

  return (
    <>
      <SiteMeta title="Cyber Risk Intelligence · GP" description="FAM-CRI — FAIR-lite risk register, 5×5 matrix, residual calculator, treatment tracking, executive brief." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">

        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-CRI · GP-#2505–#2514 · GP-NP-157</p>
          <h1 className="text-2xl font-bold">Cyber Risk Intelligence</h1>
          <p className="text-white/40 text-sm mt-1">FAIR-lite ALE quantification · 5×5 matrix · Residual risk · NIST SP 800-39 / SP 800-53 RA-2/RA-3 · CMMC RA.2.141</p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-rose-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading risk register…</p>
          </div>
        ) : (
          <>
            {/* Stats */}
            {stats && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-8">
                {[
                  { label: "Total Risks",  value: stats.total,     color: "text-white/50" },
                  { label: "Critical",     value: stats.critical,  color: stats.critical > 0 ? "text-red-400" : "text-emerald-400" },
                  { label: "High",         value: stats.high,      color: stats.high > 0 ? "text-orange-400" : "text-emerald-400" },
                  { label: "Elevated",     value: stats.elevated,  color: stats.elevated > 0 ? "text-amber-400" : "text-emerald-400" },
                  { label: "Open / Untreated", value: stats.open_risks, color: stats.open_risks > 0 ? "text-orange-400" : "text-emerald-400" },
                ].map(s => (
                  <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-3 text-center">
                    <div className={`text-xl font-bold font-mono mb-0.5 ${s.color}`}>{s.value}</div>
                    <div className="text-[9px] text-white/25 uppercase tracking-wider font-mono leading-tight">{s.label}</div>
                  </div>
                ))}
              </div>
            )}

            {/* Tabs */}
            <div className="flex gap-1 mb-5 border-b border-white/8 overflow-x-auto">
              {TABS.map(t => (
                <button key={t} onClick={() => setTab(t)}
                  className={`px-4 py-2 text-xs font-mono capitalize whitespace-nowrap transition-colors border-b-2 -mb-px ${
                    tab === t ? "border-rose-400 text-rose-400" : "border-transparent text-white/40 hover:text-white/60"
                  }`}>{t}</button>
              ))}
            </div>

            {/* Register */}
            {tab === "register" && (
              <div>
                <p className="text-sm text-white/40 mb-4">CRIA · Risk Register — sorted by FAIR-lite risk score</p>
                {risks.length === 0 ? (
                  <div className="text-center py-16 border border-white/8 rounded-xl text-white/30 text-sm">
                    No risks yet — add them using the Add tab.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {risks.map(r => (
                      <div key={r.risk_id} className={`border rounded-xl p-4 ${
                        r.zone === "critical" ? "border-red-500/25" :
                        r.zone === "high" ? "border-orange-500/20" :
                        r.zone === "elevated" ? "border-amber-500/15" : "border-white/8"
                      }`}>
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${ZONE_STYLE[r.zone] ?? "text-white/30 border-white/8"}`}>
                                {r.zone.toUpperCase()}
                              </span>
                              <span className="text-xs font-mono text-white/25">{r.risk_id}</span>
                            </div>
                            <p className="text-sm text-white/70 font-semibold">{r.asset_name}</p>
                            <p className="text-xs text-white/40">{r.threat}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <div className={`text-2xl font-bold font-mono ${
                              r.zone === "critical" ? "text-red-400" : r.zone === "high" ? "text-orange-400" :
                              r.zone === "elevated" ? "text-amber-400" : "text-emerald-400"
                            }`}>{r.risk_score}</div>
                            <div className="text-[10px] text-white/25">ALE: ${Number(r.ale ?? 0).toLocaleString()}</div>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2 mt-2 text-[10px] text-white/25 font-mono">
                          <span>L{r.likelihood}×I{r.impact}</span>
                          <span>{r.treatment}</span>
                          <span>{r.treatment_status}</span>
                          {r.owner && <span>{r.owner}</span>}
                          <span className="ml-auto">{fmt(r.created_at)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Matrix */}
            {tab === "matrix" && (
              <div>
                <p className="text-sm text-white/40 mb-4">CRIC · 5×5 Threat Likelihood × Impact Heat Map</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 overflow-x-auto">
                  <div className="inline-grid gap-1" style={{ gridTemplateColumns: "auto repeat(5, 1fr)" }}>
                    <div className="w-8" />
                    {["I1\nNeg","I2\nMin","I3\nMod","I4\nSig","I5\nCrit"].map(l => (
                      <div key={l} className="text-[9px] font-mono text-white/20 text-center whitespace-pre-line leading-tight px-2 py-1">{l}</div>
                    ))}
                    {LEVELS.slice().reverse().map(row => (
                      <>
                        <div key={`l-${row}`} className="text-[9px] font-mono text-white/20 flex items-center justify-end pr-2">L{row}</div>
                        {LEVELS.map(col => {
                          const cnt = matrix ? (matrix[row-1]?.[col-1] ?? 0) : 0;
                          return (
                            <div key={`${row}-${col}`} className={`w-14 h-14 border rounded-lg flex items-center justify-center font-mono font-bold text-sm transition-all ${
                              MATRIX_ZONE(row, col)
                            } ${cnt > 0 ? "opacity-100" : "opacity-30"}`}>
                              {cnt || ""}
                            </div>
                          );
                        })}
                      </>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-4 mt-4 text-[10px] font-mono">
                    {[
                      { z: "critical",   c: "bg-red-500/30",    l: "Critical (L×I ≥ 16)" },
                      { z: "high",       c: "bg-orange-500/25", l: "High (L×I 11–15)" },
                      { z: "elevated",   c: "bg-amber-500/20",  l: "Elevated (L×I 5–10)" },
                      { z: "acceptable", c: "bg-emerald-500/15",l: "Acceptable (L×I ≤ 4)" },
                    ].map(z => (
                      <div key={z.z} className="flex items-center gap-1.5">
                        <div className={`w-3 h-3 rounded ${z.c}`} />
                        <span className="text-white/30">{z.l}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Executive brief */}
            {tab === "brief" && brief && (
              <div className="space-y-4">
                <p className="text-sm text-white/40">CRII · Board-Ready Executive Brief</p>
                <div className="grid sm:grid-cols-3 gap-4">
                  <div className="border border-white/8 bg-white/2 rounded-xl p-5">
                    <p className="text-[10px] font-mono text-white/20 mb-2">Overall Posture</p>
                    <p className={`text-2xl font-bold capitalize ${
                      brief.overall_posture === "critical" ? "text-red-400" :
                      brief.overall_posture === "elevated" ? "text-amber-400" :
                      brief.overall_posture === "managed" ? "text-emerald-400" : "text-white/30"
                    }`}>{brief.overall_posture}</p>
                    <p className="text-[10px] text-white/20 font-mono mt-2 break-all">{brief.receipt_crta?.slice(0,28)}…</p>
                  </div>
                  <div className="border border-white/8 bg-white/2 rounded-xl p-5">
                    <p className="text-[10px] font-mono text-white/20 mb-2">Risk Distribution</p>
                    {Object.entries(brief.by_zone ?? {}).map(([z, n]) => (
                      <div key={z} className="flex justify-between text-xs mb-1">
                        <span className={`font-mono capitalize ${ZONE_STYLE[z]?.split(" ")[0] ?? "text-white/30"}`}>{z}</span>
                        <span className="text-white/40 font-mono">{n}</span>
                      </div>
                    ))}
                  </div>
                  <div className="border border-white/8 bg-white/2 rounded-xl p-5">
                    <p className="text-[10px] font-mono text-white/20 mb-2">FAIR-Lite Avg ALE</p>
                    <p className="text-xl font-bold font-mono text-amber-400">${Math.round(brief.avg_ale).toLocaleString()}</p>
                    <p className="text-[10px] text-white/20 mt-1">Annual loss expectancy</p>
                    <p className="text-[10px] text-white/20 mt-3">Open risks: {brief.open_risks}</p>
                  </div>
                </div>
                {brief.top_risks?.length > 0 && (
                  <div className="border border-white/8 bg-white/2 rounded-xl p-5">
                    <p className="text-[10px] font-mono text-white/20 mb-3 uppercase tracking-widest">Top 5 Risks by Score</p>
                    <div className="space-y-2">
                      {brief.top_risks.map(r => (
                        <div key={r.risk_id} className="flex items-center gap-3">
                          <span className={`text-[10px] font-mono border px-1.5 py-0.5 rounded w-16 text-center ${ZONE_STYLE[r.zone] ?? "text-white/30 border-white/8"}`}>{r.zone}</span>
                          <span className="text-xs text-white/60 flex-1 truncate">{r.asset_name} — {r.threat}</span>
                          <span className={`text-sm font-bold font-mono ${
                            r.zone === "critical" ? "text-red-400" : r.zone === "high" ? "text-orange-400" : "text-amber-400"
                          }`}>{r.risk_score}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <div className="border border-white/8 bg-white/2 rounded-xl p-4">
                  <p className="text-[10px] font-mono text-white/20 mb-2">Regulatory References</p>
                  <div className="flex flex-wrap gap-2">
                    {["NIST SP 800-39 §3.2–3.4","NIST SP 800-53 RA-2/RA-3/RA-5","CMMC RA.2.141/RA.2.142","ISO 27005 §8.3","FedRAMP RA-3","CISA CPG 2.B"].map(r => (
                      <span key={r} className="text-[10px] font-mono border border-white/8 text-white/30 px-2 py-0.5 rounded">{r}</span>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Add risk */}
            {tab === "add" && (
              <div className="grid sm:grid-cols-2 gap-5">
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">CRIA · Add Risk to Register</p>
                  <input type="text" value={riskForm.asset_name} onChange={e => setRiskForm(p => ({ ...p, asset_name: e.target.value }))}
                    placeholder="Asset name (e.g. Patient Records DB)"
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-rose-400" />
                  <select value={riskForm.asset_type} onChange={e => setRiskForm(p => ({ ...p, asset_type: e.target.value }))}
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                    {["system","data","process","vendor"].map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <input type="text" value={riskForm.threat} onChange={e => setRiskForm(p => ({ ...p, threat: e.target.value }))}
                    placeholder="Threat (e.g. Ransomware attack)"
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  <input type="text" value={riskForm.vulnerability} onChange={e => setRiskForm(p => ({ ...p, vulnerability: e.target.value }))}
                    placeholder="Vulnerability (e.g. Unpatched RDP)"
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[9px] text-white/25 font-mono block mb-1">Likelihood (1–5)</label>
                      <select value={riskForm.likelihood} onChange={e => setRiskForm(p => ({ ...p, likelihood: e.target.value }))}
                        className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                        {[1,2,3,4,5].map(n => <option key={n} value={n}>{n}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="text-[9px] text-white/25 font-mono block mb-1">Impact (1–5)</label>
                      <select value={riskForm.impact} onChange={e => setRiskForm(p => ({ ...p, impact: e.target.value }))}
                        className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                        {[1,2,3,4,5].map(n => <option key={n} value={n}>{n}</option>)}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[9px] text-white/25 font-mono block mb-1">LEF (events/yr)</label>
                      <input type="number" step="0.1" value={riskForm.lef} onChange={e => setRiskForm(p => ({ ...p, lef: e.target.value }))}
                        className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    </div>
                    <div>
                      <label className="text-[9px] text-white/25 font-mono block mb-1">Loss Magnitude ($)</label>
                      <input type="number" value={riskForm.mag} onChange={e => setRiskForm(p => ({ ...p, mag: e.target.value }))}
                        className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    </div>
                  </div>
                  <input type="text" value={riskForm.owner} onChange={e => setRiskForm(p => ({ ...p, owner: e.target.value }))}
                    placeholder="Risk Owner (optional)"
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  <select value={riskForm.treatment} onChange={e => setRiskForm(p => ({ ...p, treatment: e.target.value }))}
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                    {["mitigate","transfer","avoid","accept"].map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <button onClick={addRisk} disabled={submitting || !riskForm.asset_name || !riskForm.threat || !riskForm.vulnerability}
                    className="w-full py-2 bg-rose-500/15 border border-rose-500/30 text-rose-400 text-xs font-mono rounded-lg hover:bg-rose-500/25 transition-all disabled:opacity-50">
                    {submitting ? "Adding…" : "Add Risk"}
                  </button>
                  {addResult && (
                    <div className="border border-white/8 rounded-lg p-3 text-xs space-y-1">
                      {Object.entries(addResult).map(([k,v]) => (
                        <div key={k} className="flex justify-between gap-2">
                          <span className="text-white/25">{k}</span>
                          <span className="font-mono text-white/50">{String(v)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div className="border border-white/8 bg-white/2 rounded-xl p-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-2">CRIE · Risk Appetite</p>
                  {[
                    { zone: "Acceptable", max: 20,  color: "bg-emerald-500", desc: "Accept / monitor" },
                    { zone: "Elevated",   max: 50,  color: "bg-amber-500",   desc: "Plan controls within 90 days" },
                    { zone: "High",       max: 75,  color: "bg-orange-500",  desc: "Remediate within 30 days" },
                    { zone: "Critical",   max: 100, color: "bg-red-500",     desc: "Immediate escalation" },
                  ].map(z => (
                    <div key={z.zone} className="mb-3">
                      <div className="flex justify-between text-[10px] mb-0.5">
                        <span className="text-white/40">{z.zone}</span>
                        <span className="font-mono text-white/25">≤ {z.max}</span>
                      </div>
                      <div className="h-1 bg-white/5 rounded-full overflow-hidden mb-0.5">
                        <div className={`h-full ${z.color} opacity-50`} style={{ width: `${z.max}%` }} />
                      </div>
                      <p className="text-[9px] text-white/20">{z.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Tools (FAIR + Residual) */}
            {tab === "tools" && (
              <div className="grid sm:grid-cols-2 gap-5">
                {/* FAIR-lite quantifier */}
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">CRIB · FAIR-Lite Quantifier</p>
                  <p className="text-[10px] text-white/20">ALE = Loss Event Frequency × Loss Magnitude</p>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[9px] text-white/25 font-mono block mb-1">LEF (events/yr)</label>
                      <input type="number" step="0.1" value={qForm.lef} onChange={e => setQForm(p => ({ ...p, lef: e.target.value }))}
                        className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    </div>
                    <div>
                      <label className="text-[9px] text-white/25 font-mono block mb-1">Loss Magnitude ($)</label>
                      <input type="number" value={qForm.mag} onChange={e => setQForm(p => ({ ...p, mag: e.target.value }))}
                        className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[9px] text-white/25 font-mono block mb-1">Likelihood (1–5)</label>
                      <select value={qForm.likelihood} onChange={e => setQForm(p => ({ ...p, likelihood: e.target.value }))}
                        className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                        {[1,2,3,4,5].map(n => <option key={n} value={n}>{n}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="text-[9px] text-white/25 font-mono block mb-1">Impact (1–5)</label>
                      <select value={qForm.impact} onChange={e => setQForm(p => ({ ...p, impact: e.target.value }))}
                        className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                        {[1,2,3,4,5].map(n => <option key={n} value={n}>{n}</option>)}
                      </select>
                    </div>
                  </div>
                  <button onClick={quantify}
                    className="w-full py-2 bg-rose-500/15 border border-rose-500/30 text-rose-400 text-xs font-mono rounded-lg hover:bg-rose-500/25 transition-all">
                    Quantify
                  </button>
                  {qResult && (
                    <div className={`border rounded-lg p-4 space-y-1 ${ZONE_STYLE[qResult.zone] ?? "border-white/8"}`}>
                      <div className="flex justify-between text-xs"><span className="text-white/40">ALE</span><span className="font-mono font-bold">{qResult.ale_formatted}</span></div>
                      <div className="flex justify-between text-xs"><span className="text-white/40">Risk Score</span><span className="font-mono">{qResult.risk_score}</span></div>
                      <div className="flex justify-between text-xs"><span className="text-white/40">Zone</span><span className="font-mono capitalize">{qResult.zone}</span></div>
                      <p className="text-[10px] text-white/40 pt-1">{qResult.interpretation}</p>
                    </div>
                  )}
                </div>

                {/* Residual risk */}
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">CRID · Residual Risk Calculator</p>
                  <p className="text-[10px] text-white/20">Residual = Inherent × (1 − Control Effectiveness)</p>
                  <div>
                    <label className="text-[9px] text-white/25 font-mono block mb-1">Inherent Risk Score (0–100)</label>
                    <input type="range" min={0} max={100} value={rForm.risk_score}
                      onChange={e => setRForm(p => ({ ...p, risk_score: e.target.value }))}
                      className="w-full accent-rose-500" />
                    <p className="text-xs text-white/40 font-mono mt-0.5">{rForm.risk_score}</p>
                  </div>
                  <div>
                    <label className="text-[9px] text-white/25 font-mono block mb-1">Control Effectiveness (0.0–1.0)</label>
                    <input type="range" min={0} max={1} step={0.05} value={rForm.control_effectiveness}
                      onChange={e => setRForm(p => ({ ...p, control_effectiveness: e.target.value }))}
                      className="w-full accent-emerald-500" />
                    <p className="text-xs text-white/40 font-mono mt-0.5">{Math.round(Number(rForm.control_effectiveness)*100)}%</p>
                  </div>
                  <button onClick={calcResidual}
                    className="w-full py-2 bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-xs font-mono rounded-lg hover:bg-emerald-500/20 transition-all">
                    Calculate Residual
                  </button>
                  {rResult && (
                    <div className="border border-white/8 rounded-lg p-4">
                      <div className="flex justify-between items-center mb-3">
                        <div>
                          <p className="text-[9px] text-white/20 font-mono">INHERENT</p>
                          <p className="text-xl font-bold font-mono text-orange-400">{rResult.inherent_score}</p>
                        </div>
                        <span className="text-white/20">→</span>
                        <div className="text-right">
                          <p className="text-[9px] text-white/20 font-mono">RESIDUAL</p>
                          <p className={`text-xl font-bold font-mono ${
                            rResult.residual_zone === "critical" ? "text-red-400" :
                            rResult.residual_zone === "high" ? "text-orange-400" :
                            rResult.residual_zone === "elevated" ? "text-amber-400" : "text-emerald-400"
                          }`}>{rResult.residual_score}</p>
                        </div>
                      </div>
                      <p className={`text-[10px] font-mono text-center capitalize ${ZONE_STYLE[rResult.residual_zone]?.split(" ")[0] ?? "text-white/30"}`}>{rResult.residual_zone}</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Invention manifest */}
            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-CRI Invention Manifest · GP-NP-157</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[
                  ["CRIA","GP-#2505","Risk Register Engine — asset-tied risk records with FAIR inputs"],
                  ["CRIB","GP-#2506","FAIR-Lite Quantification — Lef×Mag = ALE; normalized 0–100 score"],
                  ["CRIC","GP-#2507","Threat Likelihood×Impact Matrix — 5×5 matrix heat map"],
                  ["CRID","GP-#2508","Residual Risk Calculator — ALE after control effectiveness applied"],
                  ["CRIE","GP-#2509","Risk Appetite Framework — org thresholds + zone mapping"],
                  ["CRIF","GP-#2510","Risk Acceptance Workflow — approve/reject with configurable expiry"],
                  ["CRIG","GP-#2511","Risk Treatment Tracker — mitigate/transfer/avoid/accept lifecycle"],
                  ["CRIH","GP-#2512","Aggregated Risk Heat Map — 5×5 grid JSON with zone coloring"],
                  ["CRII","GP-#2513","Board-Ready Risk Executive Brief — CRTA-sealed exec summary"],
                  ["CRIJ","GP-#2514","Evidence Bundle — CRTA-sealed risk posture snapshot"],
                ].map(([id, gp, desc]) => (
                  <div key={`${id}-${gp}`} className="flex gap-2 text-xs">
                    <span className="font-mono text-rose-400/60 w-10 shrink-0">{id}</span>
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
