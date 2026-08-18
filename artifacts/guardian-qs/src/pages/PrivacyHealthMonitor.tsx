/**
 * FAM-PHM — PHI/PII Privacy & Health Monitor Dashboard
 * GP-#2585–#2594 · GP-NP-165
 *
 * 20-category PII/PHI catalog, consent management, data flow mapper,
 * HIPAA breach calculator, GDPR/CCPA rights tracker, retention enforcer,
 * anonymization audit log, privacy impact assessment.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface Stats { total_subjects: number; consented_subjects: number; pending_rights: number; overdue_rights: number; open_breaches: number; }
interface CatalogEntry { id: string; name: string; sensitivity: string; regulation: string; examples: string[]; }
interface Breach { breach_id: string; title: string; severity: string; affected_count: number; notif_deadline: string | null; notif_sent_at: string | null; status: string; discovered_at: string; }
interface RightsRequest { request_id: string; subject_id: string; request_type: string; regulation: string; status: string; due_date: string | null; }

function fmt(iso: string | null) {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }); }
  catch { return iso; }
}
const SEV_STYLE: Record<string, string> = {
  critical: "text-red-400 border-red-500/30",
  high:     "text-orange-400 border-orange-500/30",
  medium:   "text-amber-400 border-amber-500/30",
  low:      "text-emerald-400 border-emerald-500/20",
};
const SENS_BADGE = (s: string) =>
  s === "critical" ? "bg-red-500/10 text-red-400 border-red-500/30" :
  s === "high" ? "bg-orange-500/10 text-orange-400 border-orange-500/25" :
  "bg-amber-500/10 text-amber-400 border-amber-500/20";

export default function PrivacyHealthMonitor() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [catalog, setCatalog] = useState<CatalogEntry[]>([]);
  const [breaches, setBreaches] = useState<Breach[]>([]);
  const [rights, setRights] = useState<RightsRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"overview"|"catalog"|"breaches"|"rights"|"tools">("overview");

  // Subject form
  const [subjForm, setSubjForm] = useState({ subject_id: "", jurisdiction: "US", data_categories: "" });
  const [subjResult, setSubjResult] = useState<string | null>(null);

  // Consent form
  const [cnsForm, setCnsForm] = useState({ subject_id: "", purpose: "treatment", granted: true, legal_basis: "consent" });
  const [cnsResult, setCnsResult] = useState<string | null>(null);

  // Breach form
  const [breachForm, setBreachForm] = useState({ title: "", severity: "medium", affected_count: 0 });
  const [breachResult, setBreachResult] = useState<{ timelines?: Record<string,string>; hhs_reportable?: boolean } | null>(null);

  // Rights form
  const [rightsForm, setRightsForm] = useState({ subject_id: "", request_type: "access", regulation: "GDPR" });
  const [rightsResult, setRightsResult] = useState<string | null>(null);

  // PIA form
  const [piaForm, setPiaForm] = useState({ system_name: "", processes_phi: false, cross_border_transfer: false, uses_ai: false, third_party_processors: 0 });
  const [piaResult, setRiaResult] = useState<{ pia_risk_score?: number; risk_level?: string; gdpr_pia_mandatory?: boolean; recommendations?: string[]; applicable_regulations?: string[] } | null>(null);

  const load = useCallback(async () => {
    try {
      const [sd, cd, bd, rd] = await Promise.all([
        fetch(`${BASE}/phm/stats`).then(r => r.json()),
        fetch(`${BASE}/phm/catalog`).then(r => r.json()),
        fetch(`${BASE}/phm/breaches`).then(r => r.json()),
        fetch(`${BASE}/phm/rights`).then(r => r.json()),
      ]);
      setStats(sd as Stats);
      setCatalog((cd.categories ?? []) as CatalogEntry[]);
      setBreaches((bd.breaches ?? []) as Breach[]);
      setRights((rd.requests ?? []) as RightsRequest[]);
    } catch { /* non-fatal */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function addSubject() {
    if (!subjForm.subject_id) return;
    const cats = subjForm.data_categories ? subjForm.data_categories.split(",").map(s => s.trim()) : [];
    const r = await fetch(`${BASE}/phm/subjects`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...subjForm, data_categories: cats }),
    }).then(d => d.json()) as { subject_id?: string };
    setSubjResult(`Registered: ${r.subject_id}`);
    await load();
  }

  async function addConsent() {
    if (!cnsForm.subject_id) return;
    const r = await fetch(`${BASE}/phm/consents`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cnsForm),
    }).then(d => d.json()) as { consent_id?: string };
    setCnsResult(`Consent: ${r.consent_id}`);
    await load();
  }

  async function reportBreach() {
    if (!breachForm.title) return;
    const r = await fetch(`${BASE}/phm/breaches`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(breachForm),
    }).then(d => d.json());
    setBreachResult(r as typeof breachResult);
    await load();
  }

  async function requestRight() {
    if (!rightsForm.subject_id) return;
    const r = await fetch(`${BASE}/phm/rights`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(rightsForm),
    }).then(d => d.json()) as { request_id?: string; due_date?: string };
    setRightsResult(`${r.request_id} — due ${fmt(r.due_date ?? null)}`);
    await load();
  }

  async function runPia() {
    if (!piaForm.system_name) return;
    const r = await fetch(`${BASE}/phm/pia`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(piaForm),
    }).then(d => d.json());
    setRiaResult(r as typeof piaResult);
  }

  const TABS = ["overview","catalog","breaches","rights","tools"] as const;
  const PURPOSES = ["treatment","research","marketing","analytics","legal","third_party","other"] as const;
  const RIGHTS_TYPES = ["access","deletion","rectification","portability","restriction","objection"] as const;
  const REGS = ["GDPR","CCPA","HIPAA","other"] as const;

  return (
    <>
      <SiteMeta title="Privacy Monitor · GP" description="FAM-PHM — PHI/PII privacy: 20-category catalog, consent management, HIPAA breach, GDPR/CCPA rights, PIA." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">
        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-PHM · GP-#2585–#2594 · GP-NP-165</p>
          <h1 className="text-2xl font-bold">PHI/PII Privacy & Health Monitor</h1>
          <p className="text-white/40 text-sm mt-1">20-category data classification · Consent management · HIPAA/GDPR breach calculator · Rights tracker · Privacy Impact Assessment · NIST SP 800-53 PT-1–8</p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-violet-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading privacy posture…</p>
          </div>
        ) : (
          <>
            {stats && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-8">
                {[
                  { label: "Data Subjects",    value: stats.total_subjects,        color: "text-white/40" },
                  { label: "Consented",        value: stats.consented_subjects,    color: "text-emerald-400" },
                  { label: "Pending Rights",   value: stats.pending_rights,        color: stats.pending_rights > 0 ? "text-amber-400" : "text-white/30" },
                  { label: "Overdue Rights",   value: stats.overdue_rights,        color: stats.overdue_rights > 0 ? "text-red-400" : "text-emerald-400" },
                  { label: "Open Breaches",    value: stats.open_breaches,         color: stats.open_breaches > 0 ? "text-red-400" : "text-emerald-400" },
                ].map(s => (
                  <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-2.5 text-center">
                    <div className={`text-xl font-bold font-mono mb-0.5 ${s.color}`}>{s.value}</div>
                    <div className="text-[9px] text-white/20 uppercase tracking-wider font-mono">{s.label}</div>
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

            {/* Overview */}
            {tab === "overview" && (
              <div className="grid sm:grid-cols-2 gap-5">
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">PHMA · Register Data Subject</p>
                  <input type="text" value={subjForm.subject_id} onChange={e => setSubjForm(p => ({ ...p, subject_id: e.target.value }))}
                    placeholder="Subject ID (internal, no PII)" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-violet-400" />
                  <div className="grid grid-cols-2 gap-2">
                    <select value={subjForm.jurisdiction} onChange={e => setSubjForm(p => ({ ...p, jurisdiction: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {["US","EU","CA","UK","other"].map(j => <option key={j} value={j}>{j}</option>)}
                    </select>
                    <input type="text" value={subjForm.data_categories} onChange={e => setSubjForm(p => ({ ...p, data_categories: e.target.value }))}
                      placeholder="Categories (D01,D04…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={addSubject} disabled={!subjForm.subject_id}
                    className="w-full py-2 bg-violet-500/15 border border-violet-500/30 text-violet-400 text-xs font-mono rounded-lg hover:bg-violet-500/25 transition-all disabled:opacity-50">
                    Register Subject
                  </button>
                  {subjResult && <p className="text-xs text-emerald-400 font-mono">{subjResult}</p>}
                </div>
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">PHMC · Record Consent</p>
                  <input type="text" value={cnsForm.subject_id} onChange={e => setCnsForm(p => ({ ...p, subject_id: e.target.value }))}
                    placeholder="Subject ID" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-violet-400" />
                  <div className="grid grid-cols-2 gap-2">
                    <select value={cnsForm.purpose} onChange={e => setCnsForm(p => ({ ...p, purpose: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {PURPOSES.map(p => <option key={p} value={p}>{p}</option>)}
                    </select>
                    <select value={String(cnsForm.granted)} onChange={e => setCnsForm(p => ({ ...p, granted: e.target.value === "true" }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="true">Granted</option>
                      <option value="false">Withdrawn</option>
                    </select>
                  </div>
                  <button onClick={addConsent} disabled={!cnsForm.subject_id}
                    className="w-full py-2 bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-mono rounded-lg hover:bg-emerald-500/25 transition-all disabled:opacity-50">
                    Record Consent (Art.7 GDPR)
                  </button>
                  {cnsResult && <p className="text-xs text-emerald-400 font-mono">{cnsResult}</p>}
                </div>
              </div>
            )}

            {/* Catalog */}
            {tab === "catalog" && (
              <div>
                <p className="text-sm text-white/40 mb-4">PHMB · PII/PHI Classification Catalog — {catalog.length} categories</p>
                <div className="grid sm:grid-cols-2 gap-2">
                  {catalog.map(c => (
                    <div key={c.id} className="border border-white/8 rounded-xl p-3">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[9px] font-mono text-white/20 border border-white/8 px-1 py-0.5 rounded">{c.id}</span>
                        <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${SENS_BADGE(c.sensitivity)}`}>{c.sensitivity}</span>
                        <span className="text-[9px] font-mono text-white/20 ml-auto">{c.regulation}</span>
                      </div>
                      <p className="text-xs font-semibold text-white/60 mb-0.5">{c.name}</p>
                      <p className="text-[9px] text-white/25 font-mono">{c.examples.slice(0,3).join(" · ")}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Breaches */}
            {tab === "breaches" && (
              <div>
                <p className="text-sm text-white/40 mb-4">PHME · HIPAA Breach Calculator — 72-h notification timer</p>
                <div className="grid sm:grid-cols-2 gap-5 mb-5">
                  <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-2">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Report Breach</p>
                    <input type="text" value={breachForm.title} onChange={e => setBreachForm(p => ({ ...p, title: e.target.value }))}
                      placeholder="Breach description" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-red-400" />
                    <div className="grid grid-cols-2 gap-2">
                      <select value={breachForm.severity} onChange={e => setBreachForm(p => ({ ...p, severity: e.target.value }))}
                        className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                        {["critical","high","medium","low"].map(s => <option key={s} value={s}>{s}</option>)}
                      </select>
                      <input type="number" value={breachForm.affected_count} onChange={e => setBreachForm(p => ({ ...p, affected_count: Number(e.target.value) }))}
                        placeholder="Affected individuals" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    </div>
                    <button onClick={reportBreach} disabled={!breachForm.title}
                      className="w-full py-1.5 bg-red-500/15 border border-red-500/30 text-red-400 text-xs font-mono rounded-lg hover:bg-red-500/25 transition-all disabled:opacity-50">
                      Report Breach (PHME)
                    </button>
                    {breachResult?.timelines && (
                      <div className="border border-red-500/20 rounded-lg p-3 space-y-1">
                        {Object.entries(breachResult.timelines).map(([k, v]) => (
                          <div key={k} className="flex gap-2 text-[9px]">
                            <span className="text-red-400/60 shrink-0">{k}:</span>
                            <span className="text-white/40 font-mono">{fmt(v)}</span>
                          </div>
                        ))}
                        {breachResult.hhs_reportable && <p className="text-[9px] text-orange-400 font-mono">⚠ HHS OCR reportable (≥500 individuals)</p>}
                      </div>
                    )}
                  </div>
                  <div className="border border-white/8 bg-white/2 rounded-xl p-4">
                    <p className="text-[10px] font-mono text-white/20 mb-2">Breach Notification Timelines</p>
                    {[
                      ["HIPAA/HITECH","72 hours to covered entities; 60 days to HHS; Media if >500 in state"],
                      ["GDPR","72 hours to supervisory authority (Art.33); prompt notice to individuals (Art.34)"],
                      ["CCPA","Prompt notice to individuals; 72h if material under AB 2273"],
                      ["CMMC","Report via DIBCAC within 72h of identification"],
                    ].map(([reg, rule]) => (
                      <div key={reg} className="mb-2">
                        <p className="text-[10px] font-mono font-bold text-violet-400/70">{reg}</p>
                        <p className="text-[9px] text-white/30">{rule}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  {breaches.map(b => (
                    <div key={b.breach_id} className={`border rounded-xl p-4 ${b.status === "open" ? "border-red-500/25" : "border-white/8"}`}>
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${SEV_STYLE[b.severity] ?? "text-white/30 border-white/8"}`}>{b.severity}</span>
                        <span className="text-[9px] font-mono text-white/20">{b.affected_count} affected</span>
                        {b.notif_deadline && !b.notif_sent_at && new Date(b.notif_deadline) < new Date() && (
                          <span className="text-[9px] font-mono text-red-400 border border-red-500/30 px-1.5 py-0.5 rounded">NOTIFICATION OVERDUE</span>
                        )}
                        <span className="text-[9px] text-white/15 ml-auto font-mono">{fmt(b.discovered_at)}</span>
                      </div>
                      <p className="text-xs text-white/60 font-semibold">{b.title}</p>
                      {b.notif_deadline && <p className="text-[9px] font-mono text-white/25">72h deadline: {fmt(b.notif_deadline)}</p>}
                    </div>
                  ))}
                  {breaches.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No breaches reported.</div>}
                </div>
              </div>
            )}

            {/* Rights */}
            {tab === "rights" && (
              <div>
                <p className="text-sm text-white/40 mb-4">PHMF · GDPR/CCPA Rights Tracker — {rights.filter(r => r.status === "pending").length} pending</p>
                <div className="grid sm:grid-cols-2 gap-5 mb-5">
                  <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-2">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Submit Rights Request</p>
                    <input type="text" value={rightsForm.subject_id} onChange={e => setRightsForm(p => ({ ...p, subject_id: e.target.value }))}
                      placeholder="Subject ID" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-violet-400" />
                    <div className="grid grid-cols-2 gap-2">
                      <select value={rightsForm.request_type} onChange={e => setRightsForm(p => ({ ...p, request_type: e.target.value }))}
                        className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                        {RIGHTS_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                      </select>
                      <select value={rightsForm.regulation} onChange={e => setRightsForm(p => ({ ...p, regulation: e.target.value }))}
                        className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                        {REGS.map(r => <option key={r} value={r}>{r}</option>)}
                      </select>
                    </div>
                    <button onClick={requestRight} disabled={!rightsForm.subject_id}
                      className="w-full py-1.5 bg-violet-500/15 border border-violet-500/30 text-violet-400 text-xs font-mono rounded-lg hover:bg-violet-500/25 transition-all disabled:opacity-50">
                      Submit Request (PHMF)
                    </button>
                    {rightsResult && <p className="text-xs text-emerald-400 font-mono">{rightsResult}</p>}
                  </div>
                  <div className="border border-white/8 bg-white/2 rounded-xl p-4">
                    <p className="text-[10px] font-mono text-white/20 mb-2">Response Deadlines</p>
                    {[["GDPR (Access/Deletion)","30 days (Art.12)"],["CCPA","45 calendar days"],["HIPAA (Access)","30 days (45 CFR §164.524)"],["CCPA extension","+ 45 days with notice"]].map(([reg, dl]) => (
                      <div key={reg} className="mb-2 flex gap-3">
                        <span className="text-[10px] font-mono text-violet-400/60 w-36 shrink-0">{reg}</span>
                        <span className="text-[10px] text-white/40">{dl}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  {rights.map(r => {
                    const overdue = r.due_date && r.status !== "completed" && r.status !== "denied" && new Date(r.due_date) < new Date();
                    return (
                      <div key={r.request_id} className={`border rounded-xl p-4 ${overdue ? "border-red-500/25" : "border-white/8"}`}>
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${r.status === "completed" ? "text-emerald-400 border-emerald-500/30" : r.status === "pending" ? "text-amber-400 border-amber-500/30" : "text-white/30 border-white/8"}`}>{r.status}</span>
                          <span className="text-[9px] font-mono border border-white/8 text-white/20 px-1 py-0.5 rounded">{r.request_type}</span>
                          <span className="text-[9px] font-mono text-white/20">{r.regulation}</span>
                          {overdue && <span className="text-[9px] font-mono text-red-400 border border-red-500/30 px-1.5 py-0.5 rounded">OVERDUE</span>}
                          <span className="text-[9px] text-white/15 ml-auto font-mono">Due: {fmt(r.due_date)}</span>
                        </div>
                        <p className="text-[10px] font-mono text-white/30">{r.subject_id} · {r.request_id}</p>
                      </div>
                    );
                  })}
                  {rights.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No rights requests yet.</div>}
                </div>
              </div>
            )}

            {/* Tools */}
            {tab === "tools" && (
              <div className="space-y-5">
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">PHMI · Privacy Impact Assessment (PIA)</p>
                  <p className="text-[10px] text-white/25">Automated DPIA risk score per GDPR Art.35 + NIST SP 800-53 PT-5.</p>
                  <input type="text" value={piaForm.system_name} onChange={e => setPiaForm(p => ({ ...p, system_name: e.target.value }))}
                    placeholder="System or project name" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-violet-400" />
                  <div className="grid sm:grid-cols-2 gap-3">
                    {([["processes_phi","Processes PHI (HIPAA)"],["cross_border_transfer","Cross-border data transfer"],["uses_ai","Uses AI/ML on personal data"]] as const).map(([key, label]) => (
                      <label key={key} className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" checked={piaForm[key]} onChange={e => setPiaForm(p => ({ ...p, [key]: e.target.checked }))} />
                        <span className="text-xs text-white/40">{label}</span>
                      </label>
                    ))}
                    <label className="flex items-center gap-2">
                      <span className="text-xs text-white/40 shrink-0">3rd-party processors:</span>
                      <input type="number" min="0" value={piaForm.third_party_processors} onChange={e => setPiaForm(p => ({ ...p, third_party_processors: Number(e.target.value) }))}
                        className="w-16 bg-white/5 border border-white/15 rounded px-2 py-1 text-xs text-white font-mono focus:outline-none" />
                    </label>
                  </div>
                  <button onClick={runPia} disabled={!piaForm.system_name}
                    className="py-2 px-5 bg-violet-500/15 border border-violet-500/30 text-violet-400 text-xs font-mono rounded-lg hover:bg-violet-500/25 transition-all disabled:opacity-50">
                    Run PIA (PHMI)
                  </button>
                  {piaResult && (
                    <div className={`border rounded-xl p-4 space-y-2 ${(piaResult.pia_risk_score ?? 0) >= 70 ? "border-red-500/25" : (piaResult.pia_risk_score ?? 0) >= 40 ? "border-amber-500/25" : "border-emerald-500/20"}`}>
                      <div className="flex items-center gap-3">
                        <div>
                          <p className="text-xs font-mono text-white/30">PIA Risk Score</p>
                          <p className={`text-2xl font-bold font-mono ${(piaResult.pia_risk_score ?? 0) >= 70 ? "text-red-400" : (piaResult.pia_risk_score ?? 0) >= 40 ? "text-amber-400" : "text-emerald-400"}`}>{piaResult.pia_risk_score}/100</p>
                        </div>
                        <div>
                          <p className="text-[9px] font-mono text-white/20">Risk Level</p>
                          <p className={`text-sm font-bold capitalize ${(piaResult.pia_risk_score ?? 0) >= 70 ? "text-red-400" : (piaResult.pia_risk_score ?? 0) >= 40 ? "text-amber-400" : "text-emerald-400"}`}>{piaResult.risk_level}</p>
                          {piaResult.gdpr_pia_mandatory && <p className="text-[9px] text-red-400 font-mono">DPIA mandatory (Art.35)</p>}
                        </div>
                      </div>
                      {(piaResult.recommendations ?? []).length > 0 && (
                        <div>
                          <p className="text-[9px] font-mono text-white/20 mb-1">Recommendations</p>
                          {(piaResult.recommendations ?? []).map((r, i) => (
                            <p key={i} className="text-[10px] text-white/40 flex gap-2"><span className="text-amber-400">→</span>{r}</p>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Manifest */}
            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-PHM Invention Manifest · GP-NP-165</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[
                  ["PHMA","GP-#2585","Data Subject Registry — consent+rights per person, no PII stored in plaintext"],
                  ["PHMB","GP-#2586","PII/PHI Classification Catalog — 20-category sensitivity grid with regulatory mapping"],
                  ["PHMC","GP-#2587","Consent Management Engine — purpose-specific consent CRUD per GDPR Art.7"],
                  ["PHMD","GP-#2588","Data Flow Mapper — data element × system map with cross-border flag"],
                  ["PHME","GP-#2589","HIPAA Breach Calculator — HITECH 72-h notification timer + HHS OCR threshold"],
                  ["PHMF","GP-#2590","GDPR/CCPA Rights Tracker — SAR/deletion/portability 30/45-day queue"],
                  ["PHMG","GP-#2591","Data Retention Enforcer — policy-based TTL + annual review alerts"],
                  ["PHMH","GP-#2592","Anonymization Audit Log — de-ID action ledger per NIST SP 800-188"],
                  ["PHMI","GP-#2593","Privacy Impact Assessment — automated DPIA risk score per GDPR Art.35"],
                  ["PHMJ","GP-#2594","Privacy Evidence Bundle — CRTA-sealed full privacy compliance pack"],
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
