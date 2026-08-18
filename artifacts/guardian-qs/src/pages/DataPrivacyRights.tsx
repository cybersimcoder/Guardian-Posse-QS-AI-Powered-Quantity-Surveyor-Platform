/**
 * FAM-DPR — Data Privacy & Rights Engine Dashboard
 * GP-#2695–#2704 · GP-NP-176
 *
 * GDPR/CCPA/HIPAA full lifecycle: 18 data categories,
 * consent ledger, DSAR tracker, DPIA risk assessor,
 * retention policies, breach reporter (72h clock),
 * cross-border transfers, privacy notice manager,
 * data minimization scanner.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface Stats { inventory_records: number; pending_dsars: number; overdue_dsars: number; open_breaches: number; consent_records: number; active_consents: number; data_categories: number; retention_policies: number; }
interface InventoryRow { inventory_id: string; category_id: string; system_name: string; location: string; subjects: string; encryption: boolean; access_control: string; recorded_at: string; }
interface ConsentRow { consent_id: string; data_subject: string; purpose: string; legal_basis: string; opt_out: boolean; expires_at: string | null; recorded_at: string; }
interface DsarRow { request_id: string; request_type: string; data_subject: string; status: string; due_date: string; overdue: boolean; received_at: string; }
interface DpiaRow { dpia_id: string; title: string; likelihood: number; severity: number; risk_score: number; status: string; created_at: string; }
interface BreachRow { breach_id: string; title: string; severity: string; status: string; notified_dpa: boolean; dpa_deadline: string; hours_remaining_to_notify: number; notification_overdue: boolean; }
interface DataCat { id: string; name: string; sensitivity: string; examples: string[]; retention_default: string; }
interface RetPolicy { id: string; name: string; category: string; duration_months: number; legal_basis: string; }

function fmt(iso: string | null) {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }); } catch { return iso; }
}
const SENS_STYLE: Record<string, string> = {
  Special: "text-red-400 border-red-500/25", High: "text-orange-400 border-orange-500/20",
  Standard: "text-white/30 border-white/10",
};
const LEGAL_BASES = ["consent","contract","legal_obligation","vital_interest","public_task","legitimate_interest"] as const;
const REQ_TYPES = ["access","deletion","portability","rectification","objection","restriction"] as const;
const MECHANISMS = ["adequacy","scc","bcr","derogation","binding_arrangement"] as const;
const DSAR_STATUS_STYLE: Record<string, string> = {
  received: "text-sky-400 border-sky-500/20", verifying: "text-amber-400 border-amber-500/20",
  processing: "text-yellow-400 border-yellow-500/20", complete: "text-emerald-400 border-emerald-500/20",
  denied: "text-red-400/50 border-red-500/15", extended: "text-purple-400 border-purple-500/20",
};

export default function DataPrivacyRights() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [inventory, setInventory] = useState<InventoryRow[]>([]);
  const [consent, setConsent] = useState<ConsentRow[]>([]);
  const [dsar, setDsar] = useState<DsarRow[]>([]);
  const [dpias, setDpias] = useState<DpiaRow[]>([]);
  const [breaches, setBreaches] = useState<BreachRow[]>([]);
  const [categories, setCategories] = useState<DataCat[]>([]);
  const [retPolicies, setRetPolicies] = useState<RetPolicy[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"overview"|"inventory"|"consent"|"dsar"|"breaches">("overview");

  // Inventory form
  const [invForm, setInvForm] = useState({ category_id: "", system_name: "", location: "", subjects: "customers", encryption: false, access_control: "internal" });
  const [invResult, setInvResult] = useState<{ category_name?: string; sensitivity?: string } | null>(null);

  // Consent form
  const [cstForm, setCstForm] = useState({ data_subject: "", purpose: "", legal_basis: "consent", categories: "", expires_months: "" });
  const [cstResult, setCstResult] = useState<string | null>(null);

  // DSAR form
  const [dsarForm, setDsarForm] = useState({ request_type: "access", data_subject: "", email: "", description: "" });
  const [dsarResult, setDsarResult] = useState<{ request_id?: string; due_date?: string } | null>(null);

  // Breach form
  const [breachForm, setBreachForm] = useState({ title: "", description: "", severity: "high", subjects_affected: "" });
  const [breachResult, setBreachResult] = useState<{ breach_id?: string; hours_remaining?: number } | null>(null);

  // DPIA form
  const [dpiaForm, setDpiaForm] = useState({ title: "", likelihood: 3, severity: 3, description: "" });
  const [dpiaResult, setDpiaResult] = useState<{ risk_level?: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const [sd, invd, cstd, dsard, dpiad, brd, catd, retd] = await Promise.all([
        fetch(`${BASE}/dpr/stats`).then(r => r.json()),
        fetch(`${BASE}/dpr/inventory`).then(r => r.json()),
        fetch(`${BASE}/dpr/consent`).then(r => r.json()),
        fetch(`${BASE}/dpr/dsar`).then(r => r.json()),
        fetch(`${BASE}/dpr/dpia`).then(r => r.json()),
        fetch(`${BASE}/dpr/breaches`).then(r => r.json()),
        fetch(`${BASE}/dpr/categories`).then(r => r.json()),
        fetch(`${BASE}/dpr/retention`).then(r => r.json()),
      ]);
      setStats(sd as Stats);
      setInventory((invd.records ?? []) as InventoryRow[]);
      setConsent((cstd.records ?? []) as ConsentRow[]);
      setDsar((dsard.requests ?? []) as DsarRow[]);
      setDpias((dpiad.assessments ?? []) as DpiaRow[]);
      setBreaches((brd.breaches ?? []) as BreachRow[]);
      setCategories((catd.categories ?? []) as DataCat[]);
      setRetPolicies((retd.policies ?? []) as RetPolicy[]);
    } catch { /* non-fatal */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function addInventory() {
    if (!invForm.category_id || !invForm.system_name || !invForm.location) return;
    const r = await fetch(`${BASE}/dpr/inventory`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(invForm),
    }).then(d => d.json());
    setInvResult(r as { category_name?: string; sensitivity?: string });
    await load();
  }

  async function recordConsent() {
    if (!cstForm.data_subject || !cstForm.purpose) return;
    const cats = cstForm.categories.split(",").map(s => s.trim()).filter(Boolean);
    const r = await fetch(`${BASE}/dpr/consent`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...cstForm, categories: cats, expires_months: cstForm.expires_months ? Number(cstForm.expires_months) : undefined }),
    }).then(d => d.json()) as { consent_id?: string };
    setCstResult(`Consent: ${r.consent_id}`);
    await load();
  }

  async function submitDsar() {
    if (!dsarForm.data_subject) return;
    const r = await fetch(`${BASE}/dpr/dsar`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dsarForm),
    }).then(d => d.json());
    setDsarResult(r as { request_id?: string; due_date?: string });
    await load();
  }

  async function advanceDsar(id: string, next: string) {
    await fetch(`${BASE}/dpr/dsar/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    await load();
  }

  async function reportBreach() {
    if (!breachForm.title || !breachForm.description) return;
    const r = await fetch(`${BASE}/dpr/breaches`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...breachForm, subjects_affected: breachForm.subjects_affected ? Number(breachForm.subjects_affected) : undefined }),
    }).then(d => d.json());
    setBreachResult(r as { breach_id?: string; hours_remaining?: number });
    await load();
  }

  async function notifyDpa(id: string) {
    await fetch(`${BASE}/dpr/breaches/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notified_dpa: true }),
    });
    await load();
  }

  async function runDpia() {
    if (!dpiaForm.title) return;
    const r = await fetch(`${BASE}/dpr/dpia`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dpiaForm),
    }).then(d => d.json());
    setDpiaResult(r as { risk_level?: string });
    await load();
  }

  const TABS = ["overview","inventory","consent","dsar","breaches"] as const;
  const SUBJECTS = ["customers","employees","vendors","all"] as const;
  const ACCESS_CONTROLS = ["public","internal","confidential","restricted"] as const;
  const SEVERITIES = ["low","medium","high","critical"] as const;

  const inhColor = (v: number) => v >= 20 ? "text-red-400" : v >= 12 ? "text-orange-400" : v >= 6 ? "text-amber-400" : "text-sky-400";

  return (
    <>
      <SiteMeta title="Data Privacy & Rights Engine · GP" description="FAM-DPR — GDPR/CCPA/HIPAA: 18 data categories, consent ledger, DSAR tracker, DPIA, breach 72h reporter, cross-border transfers. NIST Privacy Framework, ISO 27701." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">
        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-DPR · GP-#2695–#2704 · GP-NP-176</p>
          <h1 className="text-2xl font-bold">Data Privacy & Rights Engine</h1>
          <p className="text-white/40 text-sm mt-1">18 data categories · Consent ledger (GDPR Art.6/7) · DSAR 30-day clock · DPIA risk assessor · Retention engine · 72-hour breach reporter · Cross-border transfers · Privacy notice manager · GDPR · CCPA/CPRA · HIPAA · ISO 27701:2019</p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-indigo-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading privacy posture…</p>
          </div>
        ) : (
          <>
            {stats && (
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 mb-8">
                {[
                  { label: "Data Categories",  value: stats.data_categories,    color: "text-white/30" },
                  { label: "Ret. Policies",    value: stats.retention_policies, color: "text-white/20" },
                  { label: "Inventory Records",value: stats.inventory_records,  color: "text-white/40" },
                  { label: "Active Consents",  value: stats.active_consents,    color: "text-emerald-400" },
                  { label: "Pending DSARs",    value: stats.pending_dsars,      color: stats.pending_dsars > 0 ? "text-amber-400" : "text-white/20" },
                  { label: "Overdue DSARs",    value: stats.overdue_dsars,      color: stats.overdue_dsars > 0 ? "text-red-400" : "text-emerald-400" },
                  { label: "Open Breaches",    value: stats.open_breaches,      color: stats.open_breaches > 0 ? "text-red-400" : "text-emerald-400" },
                  { label: "Consent Records",  value: stats.consent_records,    color: "text-indigo-400" },
                ].map(s => (
                  <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-2.5 text-center">
                    <div className={`text-sm font-bold font-mono mb-0.5 ${s.color}`}>{s.value}</div>
                    <div className="text-[9px] text-white/20 uppercase tracking-wider font-mono leading-tight">{s.label}</div>
                  </div>
                ))}
              </div>
            )}

            {/* Open breach alerts */}
            {breaches.filter(b => b.notification_overdue || Number(b.hours_remaining_to_notify) < 12).length > 0 && (
              <div className="border border-red-500/30 bg-red-500/5 rounded-xl p-4 mb-5">
                <p className="text-xs font-bold text-red-400 mb-2">⚠ DPA NOTIFICATION REQUIRED</p>
                {breaches.filter(b => b.notification_overdue || Number(b.hours_remaining_to_notify) < 12).map(b => (
                  <div key={b.breach_id} className="flex items-center gap-3 text-[10px]">
                    <span className="text-red-400 font-mono">{b.breach_id}</span>
                    <span className="text-white/40">{b.title}</span>
                    <span className={`font-bold font-mono ml-auto ${b.notification_overdue ? "text-red-400" : "text-orange-400"}`}>
                      {b.notification_overdue ? "OVERDUE" : `${b.hours_remaining_to_notify}h left`}
                    </span>
                    <button onClick={() => notifyDpa(b.breach_id)}
                      className="text-[8px] font-mono border border-emerald-500/25 text-emerald-400/60 px-2 py-0.5 rounded hover:bg-emerald-500/10 transition-all">
                      Mark DPA Notified
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-1 mb-5 border-b border-white/8 overflow-x-auto">
              {TABS.map(t => (
                <button key={t} onClick={() => setTab(t)}
                  className={`px-4 py-2 text-xs font-mono capitalize whitespace-nowrap transition-colors border-b-2 -mb-px ${
                    tab === t ? "border-indigo-400 text-indigo-400" : "border-transparent text-white/40 hover:text-white/60"
                  }`}>{t}</button>
              ))}
            </div>

            {/* Overview */}
            {tab === "overview" && (
              <div className="space-y-5">
                {/* Data categories */}
                <div>
                  <p className="text-sm text-white/40 mb-3">DPRA · Personal Data Categories — {categories.length} categories</p>
                  <div className="grid sm:grid-cols-3 gap-2">
                    {categories.map(c => (
                      <div key={c.id} className={`border rounded-xl p-3 ${c.sensitivity === "Special" ? "border-red-500/15" : c.sensitivity === "High" ? "border-orange-500/15" : "border-white/8"}`}>
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-[9px] font-mono text-white/15 border border-white/8 px-1 py-0.5 rounded">{c.id}</span>
                          <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${SENS_STYLE[c.sensitivity] ?? "border-white/8 text-white/20"}`}>{c.sensitivity}</span>
                        </div>
                        <p className="text-[10px] font-semibold text-white/50">{c.name}</p>
                        <p className="text-[8px] text-white/15 mt-0.5 font-mono">Retention: {c.retention_default}</p>
                        <div className="flex flex-wrap gap-0.5 mt-1">
                          {c.examples.slice(0, 2).map(e => <span key={e} className="text-[7px] text-white/10 border border-white/5 px-1 rounded">{e}</span>)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Retention policies */}
                <div>
                  <p className="text-sm text-white/40 mb-3">DPRE · Retention Policies — {retPolicies.length} seeded policies</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {retPolicies.map(r => (
                      <div key={r.id} className="border border-white/8 rounded-xl p-3 flex items-start gap-3">
                        <span className="text-[9px] font-mono text-white/15 border border-white/8 px-1.5 py-1 rounded shrink-0">{r.id}</span>
                        <div className="flex-1">
                          <p className="text-[10px] font-semibold text-white/50">{r.name}</p>
                          <p className="text-[8px] text-white/20 font-mono">{r.duration_months}mo · {r.legal_basis}</p>
                        </div>
                        <span className="text-[9px] font-mono text-white/15 shrink-0">{r.category}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* DPIA */}
                <div>
                  <p className="text-sm text-white/40 mb-3">DPRD · DPIA Risk Assessor — {dpias.length} assessments</p>
                  <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-3">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Run DPIA (DPRD)</p>
                    <div className="grid sm:grid-cols-2 gap-2">
                      <input type="text" value={dpiaForm.title} onChange={e => setDpiaForm(p => ({ ...p, title: e.target.value }))}
                        placeholder="Processing activity title" className="col-span-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-indigo-400" />
                      {[
                        { label: "Likelihood (1–5)", field: "likelihood" as const },
                        { label: "Severity (1–5)", field: "severity" as const },
                      ].map(f => (
                        <div key={f.field}>
                          <p className="text-[9px] font-mono text-white/20 mb-0.5">{f.label}</p>
                          <div className="flex items-center gap-2">
                            <input type="range" min={1} max={5} value={dpiaForm[f.field]} onChange={e => setDpiaForm(p => ({ ...p, [f.field]: Number(e.target.value) }))} className="flex-1 accent-indigo-400 h-1" />
                            <span className={`text-xs font-bold font-mono w-4 ${inhColor(dpiaForm[f.field])}`}>{dpiaForm[f.field]}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center gap-3">
                      <div className={`text-xs font-bold font-mono ${inhColor(dpiaForm.likelihood * dpiaForm.severity)}`}>Risk: {dpiaForm.likelihood * dpiaForm.severity}/25</div>
                      <button onClick={runDpia} disabled={!dpiaForm.title}
                        className="py-2 px-5 bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 text-xs font-mono rounded-lg hover:bg-indigo-500/25 transition-all disabled:opacity-50">
                        Run DPIA (DPRD) — GDPR Art.35
                      </button>
                      {dpiaResult?.risk_level && <p className="text-xs font-bold text-amber-400 font-mono">{dpiaResult.risk_level}</p>}
                    </div>
                  </div>
                  <div className="space-y-2">
                    {dpias.map(d => (
                      <div key={d.dpia_id} className={`border rounded-xl p-3 flex items-center gap-3 ${d.risk_score >= 20 ? "border-red-500/20" : d.risk_score >= 12 ? "border-orange-500/15" : "border-white/8"}`}>
                        <div className="flex-1">
                          <p className="text-xs font-semibold text-white/50">{d.title}</p>
                          <p className="text-[9px] text-white/15 font-mono mt-0.5">L{d.likelihood}×S{d.severity} · {d.dpia_id}</p>
                        </div>
                        <div className={`text-lg font-bold font-mono ${inhColor(d.risk_score)}`}>{d.risk_score}</div>
                      </div>
                    ))}
                    {dpias.length === 0 && <div className="text-center py-6 text-white/25 text-sm border border-white/8 rounded-xl">No DPIAs yet.</div>}
                  </div>
                </div>
              </div>
            )}

            {/* Inventory */}
            {tab === "inventory" && (
              <div>
                <p className="text-sm text-white/40 mb-4">DPRA · Personal Data Inventory — {inventory.length} records (GDPR Art.30 RoPA)</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Register Data Asset (DPRA)</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <select value={invForm.category_id} onChange={e => setInvForm(p => ({ ...p, category_id: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">Select data category…</option>
                      {categories.map(c => <option key={c.id} value={c.id}>{c.id} [{c.sensitivity}] — {c.name}</option>)}
                    </select>
                    <input type="text" value={invForm.system_name} onChange={e => setInvForm(p => ({ ...p, system_name: e.target.value }))}
                      placeholder="System name (CRM, ERP, S3 bucket…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-indigo-400" />
                    <input type="text" value={invForm.location} onChange={e => setInvForm(p => ({ ...p, location: e.target.value }))}
                      placeholder="Location (AWS us-east-1, file-server-01…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <select value={invForm.subjects} onChange={e => setInvForm(p => ({ ...p, subjects: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {SUBJECTS.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <select value={invForm.access_control} onChange={e => setInvForm(p => ({ ...p, access_control: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {ACCESS_CONTROLS.map(a => <option key={a} value={a}>{a}</option>)}
                    </select>
                    <label className="flex items-center gap-2 px-3 py-2 bg-white/3 border border-white/8 rounded-lg cursor-pointer">
                      <input type="checkbox" checked={invForm.encryption} onChange={e => setInvForm(p => ({ ...p, encryption: e.target.checked }))} className="accent-indigo-400" />
                      <span className="text-[10px] font-mono text-white/40">Encrypted at rest</span>
                    </label>
                  </div>
                  <button onClick={addInventory} disabled={!invForm.category_id || !invForm.system_name || !invForm.location}
                    className="py-2 px-5 bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 text-xs font-mono rounded-lg hover:bg-indigo-500/25 transition-all disabled:opacity-50">
                    Register Asset (DPRA) — GDPR Art.30 Records of Processing
                  </button>
                  {invResult?.category_name && (
                    <p className="text-xs text-emerald-400 font-mono">{invResult.category_name} [{invResult.sensitivity}] recorded.</p>
                  )}
                </div>
                <div className="space-y-2">
                  {inventory.map(i => {
                    const cat = categories.find(c => c.id === i.category_id);
                    return (
                      <div key={i.inventory_id} className={`border rounded-xl p-4 ${cat?.sensitivity === "Special" ? "border-red-500/15" : cat?.sensitivity === "High" ? "border-orange-500/10" : "border-white/8"}`}>
                        <div className="flex items-center gap-2 mb-1">
                          {cat && <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${SENS_STYLE[cat.sensitivity] ?? "border-white/8"}`}>{cat.sensitivity}</span>}
                          <span className="text-[9px] font-mono text-white/20">{i.subjects}</span>
                          <span className={`text-[9px] font-mono ml-auto ${i.encryption ? "text-emerald-400/50" : "text-red-400/40"}`}>{i.encryption ? "encrypted" : "unencrypted"}</span>
                          <span className={`text-[9px] font-mono border px-1 py-0.5 rounded ${i.access_control === "public" ? "text-red-400 border-red-500/20" : "text-white/15 border-white/8"}`}>{i.access_control}</span>
                        </div>
                        <p className="text-xs font-semibold text-white/60">{i.system_name}</p>
                        <p className="text-[9px] text-white/20 font-mono">{i.location} · {cat?.name ?? i.category_id}</p>
                      </div>
                    );
                  })}
                  {inventory.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No data inventory records. Register your first asset above.</div>}
                </div>
              </div>
            )}

            {/* Consent */}
            {tab === "consent" && (
              <div>
                <p className="text-sm text-white/40 mb-4">DPRB · Consent Ledger — {consent.length} records</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Record Consent (DPRB)</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={cstForm.data_subject} onChange={e => setCstForm(p => ({ ...p, data_subject: e.target.value }))}
                      placeholder="Data subject (email, ID, pseudonym)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-indigo-400" />
                    <input type="text" value={cstForm.purpose} onChange={e => setCstForm(p => ({ ...p, purpose: e.target.value }))}
                      placeholder="Processing purpose (Marketing, Analytics…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <select value={cstForm.legal_basis} onChange={e => setCstForm(p => ({ ...p, legal_basis: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {LEGAL_BASES.map(b => <option key={b} value={b}>{b.replace(/_/g," ")}</option>)}
                    </select>
                    <input type="number" value={cstForm.expires_months} onChange={e => setCstForm(p => ({ ...p, expires_months: e.target.value }))}
                      placeholder="Expires in months (blank = indefinite)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={recordConsent} disabled={!cstForm.data_subject || !cstForm.purpose}
                    className="py-2 px-5 bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 text-xs font-mono rounded-lg hover:bg-indigo-500/25 transition-all disabled:opacity-50">
                    Record Consent (DPRB) — GDPR Art.6/7
                  </button>
                  {cstResult && <p className="text-xs text-emerald-400 font-mono">{cstResult}</p>}
                </div>
                <div className="space-y-2">
                  {consent.map(c => (
                    <div key={c.consent_id} className={`border rounded-xl p-4 ${c.opt_out ? "border-red-500/15" : "border-white/8"}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[9px] font-mono text-white/20 border border-white/8 px-1.5 py-0.5 rounded">{c.legal_basis.replace(/_/g," ")}</span>
                        {c.opt_out && <span className="text-[9px] font-mono text-red-400 border border-red-500/20 px-1.5 py-0.5 rounded">OPT-OUT</span>}
                        {c.expires_at && <span className="text-[9px] font-mono text-white/15 ml-auto">Exp: {fmt(c.expires_at)}</span>}
                      </div>
                      <p className="text-xs font-semibold text-white/60">{c.data_subject}</p>
                      <p className="text-[9px] text-white/20">{c.purpose}</p>
                    </div>
                  ))}
                  {consent.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No consent records. Record your first consent above.</div>}
                </div>
              </div>
            )}

            {/* DSAR */}
            {tab === "dsar" && (
              <div>
                <p className="text-sm text-white/40 mb-4">DPRC · DSAR Request Tracker — {dsar.length} requests ({dsar.filter(d => d.overdue).length} overdue)</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Submit DSAR (DPRC) — 30-Day Response Window</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <select value={dsarForm.request_type} onChange={e => setDsarForm(p => ({ ...p, request_type: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {REQ_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                    <input type="text" value={dsarForm.data_subject} onChange={e => setDsarForm(p => ({ ...p, data_subject: e.target.value }))}
                      placeholder="Data subject name" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-indigo-400" />
                    <input type="text" value={dsarForm.email} onChange={e => setDsarForm(p => ({ ...p, email: e.target.value }))}
                      placeholder="Contact email" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <textarea value={dsarForm.description} onChange={e => setDsarForm(p => ({ ...p, description: e.target.value }))} rows={2}
                      placeholder="Request details" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none resize-none" />
                  </div>
                  <button onClick={submitDsar} disabled={!dsarForm.data_subject}
                    className="py-2 px-5 bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 text-xs font-mono rounded-lg hover:bg-indigo-500/25 transition-all disabled:opacity-50">
                    Submit DSAR (DPRC) — GDPR Arts.12–23
                  </button>
                  {dsarResult?.request_id && (
                    <p className="text-xs text-emerald-400 font-mono">{dsarResult.request_id} — Due: {fmt(dsarResult.due_date ?? null)}</p>
                  )}
                </div>
                <div className="space-y-2">
                  {dsar.map(d => (
                    <div key={d.request_id} className={`border rounded-xl p-4 ${d.overdue ? "border-red-500/25" : "border-white/8"}`}>
                      <div className="flex items-start gap-3">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${DSAR_STATUS_STYLE[d.status] ?? "border-white/8"}`}>{d.status}</span>
                            <span className="text-[9px] font-mono text-indigo-400/50">{d.request_type}</span>
                            {d.overdue && <span className="text-[9px] font-mono text-red-400 border border-red-500/20 px-1 py-0.5 rounded">OVERDUE</span>}
                            <span className="text-[9px] text-white/15 ml-auto font-mono">Due: {fmt(d.due_date)}</span>
                          </div>
                          <p className="text-xs font-semibold text-white/60">{d.data_subject}</p>
                          <p className="text-[9px] font-mono text-white/15">{d.request_id}</p>
                        </div>
                        {d.status !== "complete" && d.status !== "denied" && (
                          <div className="flex flex-col gap-1 shrink-0">
                            {["verifying","processing","complete"].filter(s => s !== d.status).slice(0,2).map(next => (
                              <button key={next} onClick={() => advanceDsar(d.request_id, next)}
                                className="text-[8px] font-mono border border-white/8 text-white/20 px-1.5 py-0.5 rounded hover:text-white/40 transition-all">
                                →{next}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  {dsar.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No DSAR requests. Submit the first one above.</div>}
                </div>
              </div>
            )}

            {/* Breaches */}
            {tab === "breaches" && (
              <div>
                <p className="text-sm text-white/40 mb-4">DPRF · Data Breach Reporter — {breaches.length} open breaches</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Report Breach (DPRF) — 72h GDPR Art.33 Clock Starts Now</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={breachForm.title} onChange={e => setBreachForm(p => ({ ...p, title: e.target.value }))}
                      placeholder="Breach title" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-red-400" />
                    <select value={breachForm.severity} onChange={e => setBreachForm(p => ({ ...p, severity: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {SEVERITIES.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <input type="number" value={breachForm.subjects_affected} onChange={e => setBreachForm(p => ({ ...p, subjects_affected: e.target.value }))}
                      placeholder="Data subjects affected (count)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <textarea value={breachForm.description} onChange={e => setBreachForm(p => ({ ...p, description: e.target.value }))} rows={2}
                      placeholder="Breach description" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none resize-none" />
                  </div>
                  <button onClick={reportBreach} disabled={!breachForm.title || !breachForm.description}
                    className="py-2 px-5 bg-red-500/10 border border-red-500/25 text-red-400 text-xs font-mono rounded-lg hover:bg-red-500/15 transition-all disabled:opacity-50">
                    Report Breach (DPRF) — GDPR Art.33 72h DPA Notification Window
                  </button>
                  {breachResult?.breach_id && (
                    <div className="border border-orange-500/25 rounded-lg p-2">
                      <p className="text-[10px] font-mono text-orange-400">⏱ {breachResult.breach_id} — 72-hour DPA notification window started</p>
                    </div>
                  )}
                </div>
                <div className="space-y-2">
                  {breaches.map(b => (
                    <div key={b.breach_id} className={`border rounded-xl p-4 ${b.notification_overdue ? "border-red-500/35" : Number(b.hours_remaining_to_notify) < 24 ? "border-orange-500/30" : "border-white/8"}`}>
                      <div className="flex items-start gap-3">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${b.severity === "critical" ? "text-red-400 border-red-500/30" : b.severity === "high" ? "text-orange-400 border-orange-500/20" : "text-amber-400 border-amber-500/20"}`}>{b.severity}</span>
                            {b.notified_dpa && <span className="text-[9px] font-mono text-emerald-400/50">DPA Notified</span>}
                            {b.notification_overdue && <span className="text-[9px] font-mono text-red-400 border border-red-500/25 px-1 py-0.5 rounded">OVERDUE</span>}
                            <span className={`text-[9px] font-mono ml-auto font-bold ${Number(b.hours_remaining_to_notify) < 12 ? "text-red-400" : Number(b.hours_remaining_to_notify) < 36 ? "text-orange-400" : "text-white/20"}`}>
                              {b.notification_overdue ? "OVERDUE" : `${b.hours_remaining_to_notify}h remaining`}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-white/60">{b.title}</p>
                          <p className="text-[9px] text-white/15 font-mono">{b.breach_id}</p>
                        </div>
                        {!b.notified_dpa && (
                          <button onClick={() => notifyDpa(b.breach_id)}
                            className="shrink-0 text-[8px] font-mono border border-emerald-500/20 text-emerald-400/50 px-2 py-1 rounded hover:bg-emerald-500/10 transition-all">
                            Notify DPA
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                  {breaches.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No open breaches reported.</div>}
                </div>
              </div>
            )}

            {/* Manifest */}
            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-DPR Invention Manifest · GP-NP-176</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[
                  ["DPRA","GP-#2695","Personal Data Inventory — 18 categories (9 Special) + GDPR Art.30 RoPA records"],
                  ["DPRB","GP-#2696","Consent Ledger — GDPR Art.6/7 legal bases, opt-out tracking, expiry management"],
                  ["DPRC","GP-#2697","DSAR Request Tracker — 5 types, 30-day SLA clock, overdue alerts GDPR Arts.12–23"],
                  ["DPRD","GP-#2698","Privacy Impact Assessor — DPIA risk score 0–25 + level GDPR Art.35"],
                  ["DPRE","GP-#2699","Retention Policy Engine — 12 seeded policies with legal basis GDPR Art.5(1)(e)"],
                  ["DPRF","GP-#2700","Data Breach Reporter — 72-hour GDPR Art.33 DPA notification clock + subject alerts"],
                  ["DPRG","GP-#2701","Cross-Border Transfer Tracker — adequacy/SCC/BCR/derogation GDPR Arts.44–50"],
                  ["DPRH","GP-#2702","Privacy Notice Manager — version-controlled notice store GDPR Arts.13/14"],
                  ["DPRI","GP-#2703","Data Minimization Scanner — unencrypted special-category + public access finder"],
                  ["DPRJ","GP-#2704","Privacy Evidence Bundle — CRTA-sealed full GDPR/CCPA/HIPAA compliance pack"],
                ].map(([id, gp, desc]) => (
                  <div key={`${id}-${gp}`} className="flex gap-2 text-xs">
                    <span className="font-mono text-indigo-400/60 w-10 shrink-0">{id}</span>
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
