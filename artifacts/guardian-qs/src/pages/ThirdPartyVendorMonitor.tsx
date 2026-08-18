/**
 * FAM-TVM — Third-Party Vendor Monitor Dashboard
 * GP-#2565–#2574 · GP-NP-163
 *
 * Vendor registry & tiering, 20-question security questionnaire,
 * contract compliance, fourth-party risk, vendor incidents, SLA monitoring,
 * risk scoring, regulatory alignment, exec brief.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface Vendor {
  vendor_id: string; name: string; category: string; tier: string;
  data_access: string[]; risk_score: number; last_assessed: string | null; is_active: boolean;
}
interface Stats {
  total_vendors: number; critical_vendors: number; avg_risk_score: number;
  unassessed_vendors: number; open_incidents: number; total_sla_breaches: number;
}
interface Brief {
  total_vendors: number; critical_tier_vendors: number; avg_risk_score: number;
  unassessed_vendors: number; open_incidents: number; data_exposed_incidents: number;
  contracts_expiring_30d: number; sla_breaches_90d: number;
  regulatory_refs: string[]; receipt_crta: string; generated_at: string;
}

interface SQQuestion { id: string; text: string; weight: number; category: string; }

function fmt(iso: string | null) {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }); }
  catch { return iso; }
}

const TIER_STYLE: Record<string, string> = {
  critical: "text-red-400 border-red-500/30 bg-red-500/5",
  high:     "text-orange-400 border-orange-500/30",
  medium:   "text-amber-400 border-amber-500/30",
  low:      "text-emerald-400 border-emerald-500/20",
};
const RISK_COLOR = (score: number) =>
  score >= 70 ? "text-red-400" : score >= 50 ? "text-orange-400" : score >= 30 ? "text-amber-400" : "text-emerald-400";

export default function ThirdPartyVendorMonitor() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [questions, setQuestions] = useState<SQQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"vendors"|"assess"|"contracts"|"incidents"|"brief">("vendors");

  // Vendor form
  const [vendorForm, setVendorForm] = useState({ name: "", category: "software", tier: "", data_access: "", services: "", primary_contact: "" });
  const [creatingVendor, setCreatingVendor] = useState(false);
  const [vendorResult, setVendorResult] = useState<string | null>(null);

  // Assessment
  const [asmtVendorId, setAsmtVendorId] = useState("");
  const [answers, setAnswers] = useState<Record<string, boolean | null>>({});
  const [asmtResult, setAsmtResult] = useState<{ pct: number; risk_band: string; score: number } | null>(null);
  const [submittingAsmt, setSubmittingAsmt] = useState(false);

  // Contract form
  const [contractForm, setContractForm] = useState({
    vendor_id: "", title: "", contract_type: "MSA",
    has_right_to_audit: false, has_breach_notification: false, has_security_clause: false,
    expires_at: "",
  });
  const [contractResult, setContractResult] = useState<string | null>(null);

  // Incident form
  const [incForm, setIncForm] = useState({ vendor_id: "", title: "", severity: "medium", data_exposed: false });
  const [incResult, setIncResult] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [sd, vd, bd, qd] = await Promise.all([
        fetch(`${BASE}/tvm/stats`).then(r => r.json()),
        fetch(`${BASE}/tvm/vendors?limit=20`).then(r => r.json()),
        fetch(`${BASE}/tvm/brief`).then(r => r.json()),
        fetch(`${BASE}/tvm/questionnaire`).then(r => r.json()),
      ]);
      setStats(sd as Stats);
      setVendors((vd.vendors ?? []) as Vendor[]);
      setBrief(bd as Brief);
      setQuestions((qd.questions ?? []) as SQQuestion[]);
    } catch { /* non-fatal */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function createVendor() {
    setCreatingVendor(true); setVendorResult(null);
    try {
      const da = vendorForm.data_access ? vendorForm.data_access.split(",").map(s => s.trim()) : [];
      const r = await fetch(`${BASE}/tvm/vendors`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...vendorForm, data_access: da }),
      }).then(d => d.json()) as { vendor_id?: string; tier?: string };
      setVendorResult(`Added: ${r.vendor_id} · Tier: ${r.tier}`);
      setVendorForm({ name: "", category: "software", tier: "", data_access: "", services: "", primary_contact: "" });
      await load();
    } finally { setCreatingVendor(false); }
  }

  async function submitAssessment() {
    if (!asmtVendorId) return;
    setSubmittingAsmt(true); setAsmtResult(null);
    try {
      const cleanAnswers: Record<string, boolean> = {};
      for (const [k, v] of Object.entries(answers)) { if (v !== null) cleanAnswers[k] = v === true; }
      const r = await fetch(`${BASE}/tvm/assessments`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vendor_id: asmtVendorId, answers: cleanAnswers, assessor: "operator" }),
      }).then(d => d.json()) as { pct?: number; risk_band?: string; score?: number };
      setAsmtResult({ pct: r.pct ?? 0, risk_band: r.risk_band ?? "unknown", score: r.score ?? 0 });
      setAnswers({});
      setAsmtVendorId("");
      await load();
    } finally { setSubmittingAsmt(false); }
  }

  async function addContract() {
    if (!contractForm.vendor_id || !contractForm.title) return;
    const r = await fetch(`${BASE}/tvm/contracts`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(contractForm),
    }).then(d => d.json()) as { contract_id?: string };
    setContractResult(`Contract: ${r.contract_id}`);
    await load();
  }

  async function addIncident() {
    if (!incForm.vendor_id || !incForm.title) return;
    const r = await fetch(`${BASE}/tvm/incidents`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(incForm),
    }).then(d => d.json()) as { incident_id?: string };
    setIncResult(`Incident: ${r.incident_id}`);
    await load();
  }

  async function scoreVendor(id: string) {
    await fetch(`${BASE}/tvm/vendors/${id}/score`, { method: "POST" });
    await load();
  }

  const TABS = ["vendors","assess","contracts","incidents","brief"] as const;
  const CATEGORIES = ["software","cloud","hardware","services","logistics","financial","legal","other"] as const;
  const CONTRACT_TYPES = ["MSA","DPA","SLA","NDA","BAA","other"] as const;
  const BY_CATEGORY = (q: SQQuestion, cat: string) => q.category === cat;
  const CATEGORIES_UNIQUE = [...new Set(questions.map(q => q.category))];

  return (
    <>
      <SiteMeta title="Vendor Monitor · GP" description="FAM-TVM — Third-party vendor risk: registry, 20-Q assessment, contracts, incidents, SLA, regulatory alignment." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">

        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-TVM · GP-#2565–#2574 · GP-NP-163</p>
          <h1 className="text-2xl font-bold">Third-Party Vendor Monitor</h1>
          <p className="text-white/40 text-sm mt-1">Vendor registry · 20-Q assessment · Contract compliance · Fourth-party risk · SLA monitor · NIST SP 800-161r1 C-SCRM · CMMC SR.1.016/SR.2.002</p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-cyan-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading vendor risk posture…</p>
          </div>
        ) : (
          <>
            {stats && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 mb-8">
                {[
                  { label: "Vendors",      value: stats.total_vendors,      color: "text-white/50" },
                  { label: "Critical Tier",value: stats.critical_vendors,   color: stats.critical_vendors > 0 ? "text-red-400" : "text-emerald-400" },
                  { label: "Avg Risk",     value: Math.round(stats.avg_risk_score), color: RISK_COLOR(stats.avg_risk_score) },
                  { label: "Unassessed",   value: stats.unassessed_vendors, color: stats.unassessed_vendors > 0 ? "text-orange-400" : "text-emerald-400" },
                  { label: "Open Incidents",value: stats.open_incidents,   color: stats.open_incidents > 0 ? "text-orange-400" : "text-emerald-400" },
                  { label: "SLA Breaches", value: stats.total_sla_breaches, color: stats.total_sla_breaches > 0 ? "text-amber-400" : "text-emerald-400" },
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
                    tab === t ? "border-cyan-400 text-cyan-400" : "border-transparent text-white/40 hover:text-white/60"
                  }`}>{t}</button>
              ))}
            </div>

            {/* Vendors */}
            {tab === "vendors" && (
              <div>
                <p className="text-sm text-white/40 mb-4">TVMA · Vendor Registry — {vendors.filter(v => v.tier === "critical").length} critical tier</p>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-5">
                  {vendors.map(v => (
                    <div key={v.vendor_id} className={`border rounded-xl p-4 ${v.tier === "critical" ? "border-red-500/25" : "border-white/8"}`}>
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <div className="flex items-center gap-1.5 mb-0.5">
                            <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${TIER_STYLE[v.tier] ?? "text-white/30 border-white/8"}`}>{v.tier}</span>
                            <span className="text-[9px] font-mono text-white/20 border border-white/8 px-1 py-0.5 rounded">{v.category}</span>
                          </div>
                          <p className="text-sm font-semibold text-white/70">{v.name}</p>
                          <p className="text-[9px] font-mono text-white/20">Last assessed: {fmt(v.last_assessed)}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className={`text-lg font-bold font-mono ${RISK_COLOR(v.risk_score)}`}>{v.risk_score}</p>
                          <p className="text-[9px] text-white/15 font-mono">risk</p>
                        </div>
                      </div>
                      {v.data_access?.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {v.data_access.slice(0,3).map(d => (
                            <span key={d} className="text-[9px] font-mono border border-red-500/15 text-red-400/60 px-1 py-0.5 rounded">{d}</span>
                          ))}
                        </div>
                      )}
                      <button onClick={() => scoreVendor(v.vendor_id)}
                        className="mt-2 text-[9px] font-mono border border-white/8 text-white/20 px-2 py-0.5 rounded hover:text-white/40 hover:border-white/15 transition-all">
                        Recalculate Score (TVMG)
                      </button>
                    </div>
                  ))}
                  {vendors.length === 0 && (
                    <div className="col-span-full text-center py-12 border border-white/8 rounded-xl text-white/25 text-sm">
                      No vendors yet — use the form below.
                    </div>
                  )}
                </div>

                {/* Add vendor */}
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">TVMA · Register Vendor</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={vendorForm.name} onChange={e => setVendorForm(p => ({ ...p, name: e.target.value }))}
                      placeholder="Vendor name" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-cyan-400" />
                    <select value={vendorForm.category} onChange={e => setVendorForm(p => ({ ...p, category: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <input type="text" value={vendorForm.data_access} onChange={e => setVendorForm(p => ({ ...p, data_access: e.target.value }))}
                      placeholder="Data access (PII, PHI, CUI — comma separated)"
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={vendorForm.primary_contact} onChange={e => setVendorForm(p => ({ ...p, primary_contact: e.target.value }))}
                      placeholder="Primary contact (optional)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={createVendor} disabled={creatingVendor || !vendorForm.name}
                    className="py-2 px-5 bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 text-xs font-mono rounded-lg hover:bg-cyan-500/25 transition-all disabled:opacity-50">
                    {creatingVendor ? "Registering…" : "Register Vendor (TVMA)"}
                  </button>
                  {vendorResult && <p className="text-xs text-emerald-400 font-mono">{vendorResult}</p>}
                </div>
              </div>
            )}

            {/* Assessment */}
            {tab === "assess" && (
              <div>
                <p className="text-sm text-white/40 mb-4">TVMB · Security Questionnaire — {questions.length} questions · Max {questions.reduce((s,q) => s + q.weight, 0)} pts</p>
                <div className="grid sm:grid-cols-3 gap-5">
                  <div className="sm:col-span-2 space-y-3">
                    <input type="text" value={asmtVendorId} onChange={e => setAsmtVendorId(e.target.value)}
                      placeholder="Vendor ID (VND-…)" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-cyan-400" />
                    <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-2 max-h-96 overflow-y-auto">
                      {CATEGORIES_UNIQUE.map(cat => (
                        <div key={cat} className="mb-3">
                          <p className="text-[9px] font-mono text-cyan-400/40 uppercase tracking-widest mb-1.5">{cat.replace("_"," ")}</p>
                          {questions.filter(q => BY_CATEGORY(q, cat)).map(q => (
                            <div key={q.id} className="flex items-start gap-2 mb-1.5">
                              <div className="flex gap-1 shrink-0 mt-0.5">
                                <button onClick={() => setAnswers(p => ({ ...p, [q.id]: true }))}
                                  className={`text-[9px] font-mono px-1.5 py-0.5 rounded border transition-all ${answers[q.id] === true ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-400" : "border-white/10 text-white/20 hover:border-white/20"}`}>
                                  Y
                                </button>
                                <button onClick={() => setAnswers(p => ({ ...p, [q.id]: false }))}
                                  className={`text-[9px] font-mono px-1.5 py-0.5 rounded border transition-all ${answers[q.id] === false ? "bg-red-500/20 border-red-500/40 text-red-400" : "border-white/10 text-white/20 hover:border-white/20"}`}>
                                  N
                                </button>
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-[10px] text-white/50 leading-tight">{q.text}</p>
                                <p className="text-[9px] text-white/15 font-mono">{q.id} · {q.weight}pts</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-3 items-center">
                      <button onClick={submitAssessment} disabled={submittingAsmt || !asmtVendorId || Object.keys(answers).length === 0}
                        className="py-2 px-5 bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 text-xs font-mono rounded-lg hover:bg-cyan-500/25 transition-all disabled:opacity-50">
                        {submittingAsmt ? "Scoring…" : "Submit Assessment (TVMB)"}
                      </button>
                      <span className="text-[10px] text-white/20 font-mono">{Object.keys(answers).length}/{questions.length} answered</span>
                    </div>
                    {asmtResult && (
                      <div className={`border rounded-xl p-4 ${asmtResult.risk_band === "low" ? "border-emerald-500/25" : asmtResult.risk_band === "medium" ? "border-amber-500/25" : "border-red-500/25"}`}>
                        <p className="text-sm font-bold font-mono">Score: {asmtResult.score}/{questions.reduce((s,q) => s+q.weight,0)} ({asmtResult.pct}%)</p>
                        <p className={`text-lg font-bold capitalize ${asmtResult.risk_band === "low" ? "text-emerald-400" : asmtResult.risk_band === "medium" ? "text-amber-400" : "text-red-400"}`}>
                          {asmtResult.risk_band} risk
                        </p>
                      </div>
                    )}
                  </div>
                  <div className="border border-white/8 bg-white/2 rounded-xl p-4">
                    <p className="text-[10px] font-mono text-white/20 mb-2 uppercase tracking-widest">Score Bands</p>
                    {[["≥80%","Low risk","emerald"],["60–79%","Medium risk","amber"],["40–59%","High risk","orange"],["<40%","Critical risk","red"]].map(([range, label, color]) => (
                      <div key={range} className="mb-2">
                        <p className={`text-xs font-mono font-bold text-${color}-400`}>{range}</p>
                        <p className="text-[9px] text-white/30">{label}</p>
                      </div>
                    ))}
                    <div className="border-t border-white/8 pt-3 mt-3">
                      <p className="text-[9px] text-white/20 font-mono">NIST SP 800-161r1 C-SCRM</p>
                      <p className="text-[9px] text-white/20 font-mono">CMMC SR.1.016/SR.2.002</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Contracts */}
            {tab === "contracts" && (
              <div>
                <p className="text-sm text-white/40 mb-4">TVMC · Contract Compliance Tracker</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3 mb-4">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Add Contract</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={contractForm.vendor_id} onChange={e => setContractForm(p => ({ ...p, vendor_id: e.target.value }))}
                      placeholder="Vendor ID (VND-…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-cyan-400" />
                    <input type="text" value={contractForm.title} onChange={e => setContractForm(p => ({ ...p, title: e.target.value }))}
                      placeholder="Contract title" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <select value={contractForm.contract_type} onChange={e => setContractForm(p => ({ ...p, contract_type: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {CONTRACT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                    <input type="date" value={contractForm.expires_at} onChange={e => setContractForm(p => ({ ...p, expires_at: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none" />
                  </div>
                  <div className="flex flex-wrap gap-4">
                    {([["has_right_to_audit","Right to Audit"],["has_breach_notification","72-hr Breach Notice"],["has_security_clause","Security Clause"]] as const).map(([key, label]) => (
                      <label key={key} className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" checked={contractForm[key]} onChange={e => setContractForm(p => ({ ...p, [key]: e.target.checked }))}
                          className="rounded border-white/20" />
                        <span className="text-xs text-white/40">{label}</span>
                      </label>
                    ))}
                  </div>
                  <button onClick={addContract} disabled={!contractForm.vendor_id || !contractForm.title}
                    className="py-2 px-5 bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 text-xs font-mono rounded-lg hover:bg-cyan-500/25 transition-all disabled:opacity-50">
                    Add Contract (TVMC)
                  </button>
                  {contractResult && <p className="text-xs text-emerald-400 font-mono">{contractResult}</p>}
                </div>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4">
                  <p className="text-[10px] font-mono text-white/20 mb-2">Required Contract Clauses (PCI DSS 12.8 / ISO 27036)</p>
                  {[
                    ["Right to Audit","Allows onsite or remote audit of vendor security controls"],
                    ["Breach Notification","Vendor must notify within 72 hours of a security incident"],
                    ["Security Clause","Minimum security requirements vendor must maintain"],
                    ["Data Handling","Rules for storage, transfer, deletion of your data"],
                    ["Sub-contractor Restriction","Vendor must obtain approval before sub-contracting your data"],
                  ].map(([c, d]) => (
                    <div key={c} className="mb-1.5 flex gap-2">
                      <span className="text-cyan-400/50 text-[10px]">✓</span>
                      <div>
                        <p className="text-[10px] font-semibold text-white/50">{c}</p>
                        <p className="text-[9px] text-white/25">{d}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Incidents */}
            {tab === "incidents" && (
              <div>
                <p className="text-sm text-white/40 mb-4">TVME · Vendor Incident Reporter</p>
                <div className="grid sm:grid-cols-2 gap-5">
                  <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Log Vendor Incident</p>
                    <input type="text" value={incForm.vendor_id} onChange={e => setIncForm(p => ({ ...p, vendor_id: e.target.value }))}
                      placeholder="Vendor ID (VND-…)" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-red-400" />
                    <input type="text" value={incForm.title} onChange={e => setIncForm(p => ({ ...p, title: e.target.value }))}
                      placeholder="Incident description" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <div className="grid grid-cols-2 gap-2">
                      <select value={incForm.severity} onChange={e => setIncForm(p => ({ ...p, severity: e.target.value }))}
                        className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                        {["critical","high","medium","low"].map(s => <option key={s} value={s}>{s}</option>)}
                      </select>
                      <label className="flex items-center gap-2 cursor-pointer px-2">
                        <input type="checkbox" checked={incForm.data_exposed} onChange={e => setIncForm(p => ({ ...p, data_exposed: e.target.checked }))} />
                        <span className="text-xs text-red-400">Data exposed</span>
                      </label>
                    </div>
                    <button onClick={addIncident} disabled={!incForm.vendor_id || !incForm.title}
                      className="w-full py-2 bg-red-500/15 border border-red-500/30 text-red-400 text-xs font-mono rounded-lg hover:bg-red-500/25 transition-all disabled:opacity-50">
                      Log Incident (TVME)
                    </button>
                    {incResult && <p className="text-xs text-emerald-400 font-mono">{incResult}</p>}
                  </div>
                  <div className="border border-white/8 bg-white/2 rounded-xl p-5">
                    <p className="text-[10px] font-mono text-white/20 mb-3 uppercase tracking-widest">Vendor Incident Severity Guide</p>
                    {[
                      ["critical","Breach or loss of classified/financial data; regulatory notification required"],
                      ["high","Unauthorized access to your systems or data via vendor"],
                      ["medium","Vendor service outage affecting your operations >1h; suspicious activity"],
                      ["low","Minor SLA miss; vendor policy violation; low-impact anomaly"],
                    ].map(([sev, desc]) => (
                      <div key={sev} className="mb-2">
                        <p className={`text-[10px] font-mono font-bold ${sev === "critical" ? "text-red-400" : sev === "high" ? "text-orange-400" : sev === "medium" ? "text-amber-400" : "text-emerald-400"}`}>{sev.toUpperCase()}</p>
                        <p className="text-[10px] text-white/35">{desc}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Brief */}
            {tab === "brief" && brief && (
              <div className="space-y-4">
                <p className="text-sm text-white/40">TVMI · Vendor Exec Risk Brief — {fmt(brief.generated_at)}</p>
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    { label: "Total Vendors",     value: brief.total_vendors,           color: "text-white/50" },
                    { label: "Critical Tier",     value: brief.critical_tier_vendors,   color: brief.critical_tier_vendors > 0 ? "text-red-400" : "text-emerald-400" },
                    { label: "Avg Risk Score",    value: Math.round(brief.avg_risk_score), color: RISK_COLOR(brief.avg_risk_score) },
                    { label: "Unassessed",        value: brief.unassessed_vendors,      color: brief.unassessed_vendors > 0 ? "text-orange-400" : "text-emerald-400" },
                    { label: "Open Incidents",    value: brief.open_incidents,          color: brief.open_incidents > 0 ? "text-orange-400" : "text-emerald-400" },
                    { label: "Data Exposure Inc.",value: brief.data_exposed_incidents,  color: brief.data_exposed_incidents > 0 ? "text-red-400" : "text-emerald-400" },
                    { label: "Contracts Expiring",value: brief.contracts_expiring_30d,  color: brief.contracts_expiring_30d > 0 ? "text-amber-400" : "text-emerald-400" },
                    { label: "SLA Breaches 90d",  value: brief.sla_breaches_90d,        color: brief.sla_breaches_90d > 0 ? "text-amber-400" : "text-emerald-400" },
                  ].map(s => (
                    <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-4 text-center">
                      <div className={`text-xl font-bold font-mono mb-0.5 ${s.color}`}>{s.value}</div>
                      <div className="text-[9px] text-white/20 uppercase tracking-wider font-mono">{s.label}</div>
                    </div>
                  ))}
                </div>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4">
                  <p className="text-[10px] font-mono text-white/20 mb-2">Regulatory Coverage</p>
                  <div className="flex flex-wrap gap-2">
                    {(brief.regulatory_refs ?? []).map(r => (
                      <span key={r} className="text-[10px] font-mono border border-white/8 text-white/30 px-2 py-0.5 rounded">{r}</span>
                    ))}
                  </div>
                  <p className="text-[9px] font-mono text-white/10 mt-3 break-all">{brief.receipt_crta?.slice(0,28)}…</p>
                </div>
              </div>
            )}

            {/* Manifest */}
            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-TVM Invention Manifest · GP-NP-163</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[
                  ["TVMA","GP-#2565","Vendor Registry & Tiering — catalog + auto-tier by data-access sensitivity"],
                  ["TVMB","GP-#2566","Security Questionnaire Engine — 20-question scored assessment (124 max pts)"],
                  ["TVMC","GP-#2567","Contract Compliance Tracker — SLA/audit/breach clauses + expiry alerts"],
                  ["TVMD","GP-#2568","Fourth-Party Risk Mapper — vendor sub-contractor cascade risk mapping"],
                  ["TVME","GP-#2569","Vendor Incident Reporter — vendor-caused incident log with data-exposed flag"],
                  ["TVMF","GP-#2570","SLA Performance Monitor — uptime/response SLA tracking per vendor per period"],
                  ["TVMG","GP-#2571","Vendor Risk Score Engine — 0–100 composite (assessment+incidents+SLA+4th-party)"],
                  ["TVMH","GP-#2572","Regulatory Alignment Reporter — NIST/CMMC/PCI per-vendor coverage matrix"],
                  ["TVMI","GP-#2573","Vendor Exec Risk Brief — CRTA-sealed board-ready C-SCRM brief"],
                  ["TVMJ","GP-#2574","Vendor Evidence Bundle — CRTA-sealed full vendor audit pack"],
                ].map(([id, gp, desc]) => (
                  <div key={`${id}-${gp}`} className="flex gap-2 text-xs">
                    <span className="font-mono text-cyan-400/60 w-10 shrink-0">{id}</span>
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
