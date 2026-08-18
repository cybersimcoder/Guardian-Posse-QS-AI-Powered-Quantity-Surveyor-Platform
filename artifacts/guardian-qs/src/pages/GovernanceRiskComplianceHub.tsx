/**
 * FAM-GRC-M — Governance Risk & Compliance Management Hub Dashboard
 * GP-#2815–#2824 · GP-NP-188
 *
 * Policy registry, risk register, audit schedule, board reports, frameworks.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface Stats { total_policies:number; active_policies:number; overdue_reviews:number; total_risks:number; open_risks:number; critical_risks:number; avg_residual_risk:number; scheduled_audits:number; avg_audit_score:number; board_reports:number; frameworks:number; }
interface Policy { policy_id:string; title:string; category:string; version:string; owner:string|null; review_months:number; next_review:string|null; status:string; }
interface Risk { risk_id:string; title:string; category:string; inherent:number; likelihood:number; impact:number; residual:number; status:string; owner:string|null; }
interface Audit { audit_id:string; title:string; framework:string; auditor:string|null; total_controls:number; passed:number; failed:number; exceptions:number; score:number; status:string; scheduled_at:string|null; completed_at:string|null; }
interface BoardReport { report_id:string; period:string; risk_score:number; open_risks:number; critical_risks:number; policy_compliance_pct:number; audit_score:number; highlights:string[]; generated_at:string; }

const CAT_COLOR: Record<string,string> = { Cybersecurity:"text-red-400/60",Compliance:"text-indigo-400/60","Third-Party":"text-amber-400/50",Operational:"text-sky-400/40",Physical:"text-emerald-400/30",Technology:"text-purple-400/40",IT:"text-sky-400/50",Data:"text-cyan-400/40",Security:"text-red-400/40",Operations:"text-white/25",Privacy:"text-indigo-400/30",HR:"text-emerald-400/30" };
const riskColor = (r:number) => r>=70?"text-red-400":r>=50?"text-orange-400":r>=30?"text-amber-400":"text-emerald-400";
const fmt = (iso:string|null) => iso ? new Date(iso).toLocaleDateString() : "—";
const RISK_CATEGORIES = ["Cybersecurity","Compliance","Third-Party","Operational","Physical","Technology","Reputational","Financial","Strategic"];
const POLICY_CATS = ["IT","Data","Security","Operations","Third-Party","Privacy","HR","Finance","Legal","General"];
const FRAMEWORKS = ["NIST CSF 2.0","ISO 27001:2022","SOC 2 Type II","CMMC L2","FedRAMP","PCI DSS v4","HIPAA","GDPR","NERC CIP","IEC 62443","DISA STIG","NIST SP 800-53"];
const TABS = ["policies","risks","audits","board","frameworks"] as const;

export default function GovernanceRiskComplianceHub() {
  const [stats, setStats] = useState<Stats|null>(null);
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [risks, setRisks] = useState<Risk[]>([]);
  const [audits, setAudits] = useState<Audit[]>([]);
  const [reports, setReports] = useState<BoardReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<typeof TABS[number]>("policies");
  const [generating, setGenerating] = useState(false);

  const [polForm, setPolForm] = useState({ title:"", category:"IT", version:"1.0", owner:"", review_months:"12" });
  const [riskForm, setRiskForm] = useState({ title:"", category:"Cybersecurity", inherent:"60", likelihood:"3", impact:"4", residual:"40", owner:"" });
  const [auditForm, setAuditForm] = useState({ title:"", framework:"NIST CSF 2.0", auditor:"", scope:"", total_controls:"0", scheduled_at:"" });

  const load = useCallback(async () => {
    try {
      const [sd,pd,rd,ad,bd] = await Promise.all([
        fetch(`${BASE}/grcm/stats`).then(r=>r.json()),
        fetch(`${BASE}/grcm/policies`).then(r=>r.json()),
        fetch(`${BASE}/grcm/risks`).then(r=>r.json()),
        fetch(`${BASE}/grcm/audits`).then(r=>r.json()),
        fetch(`${BASE}/grcm/board-reports`).then(r=>r.json()),
      ]);
      setStats(sd as Stats); setPolicies((pd.policies??[]) as Policy[]);
      setRisks((rd.risks??[]) as Risk[]); setAudits((ad.audits??[]) as Audit[]);
      setReports((bd.reports??[]) as BoardReport[]);
    } catch { /* non-fatal */ } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const addPolicy = async () => {
    if (!polForm.title) return;
    await fetch(`${BASE}/grcm/policies`,{ method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...polForm,review_months:Number(polForm.review_months)}) });
    setPolForm(p=>({...p,title:"",owner:""})); await load();
  };
  const archivePolicy = async (id:string) => {
    await fetch(`${BASE}/grcm/policies/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({status:"archived"}) });
    await load();
  };
  const addRisk = async () => {
    if (!riskForm.title) return;
    await fetch(`${BASE}/grcm/risks`,{ method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...riskForm,inherent:Number(riskForm.inherent),likelihood:Number(riskForm.likelihood),impact:Number(riskForm.impact),residual:Number(riskForm.residual)}) });
    setRiskForm(p=>({...p,title:"",owner:""})); await load();
  };
  const mitigateRisk = async (id:string) => {
    await fetch(`${BASE}/grcm/risks/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({status:"mitigated"}) });
    await load();
  };
  const acceptRisk = async (id:string) => {
    await fetch(`${BASE}/grcm/risks/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({status:"accepted"}) });
    await load();
  };
  const addAudit = async () => {
    if (!auditForm.title) return;
    await fetch(`${BASE}/grcm/audits`,{ method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...auditForm,total_controls:Number(auditForm.total_controls)}) });
    setAuditForm(p=>({...p,title:"",auditor:"",scope:""})); await load();
  };
  const completeAudit = async (id:string, passed:number, failed:number, total:number) => {
    const score = total > 0 ? Math.round((passed / total) * 100) : 0;
    await fetch(`${BASE}/grcm/audits/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({status:"complete",passed,failed,exceptions:total-passed-failed,score}) });
    await load();
  };
  const generateReport = async () => {
    setGenerating(true);
    try { await fetch(`${BASE}/grcm/board-reports`,{ method:"POST" }); await load(); } finally { setGenerating(false); }
  };

  const statusColor: Record<string,string> = { active:"text-emerald-400",draft:"text-amber-400/60",under_review:"text-sky-400/60",archived:"text-white/15" };
  const auditStatusColor: Record<string,string> = { scheduled:"text-sky-400/60",in_progress:"text-amber-400",complete:"text-emerald-400",cancelled:"text-white/20" };

  return (
    <>
      <SiteMeta title="Governance, Risk & Compliance Hub · GP" description="FAM-GRC-M — ISO 31000 + NIST CSF 2.0 + ISO 27001:2022 + COSO ERM: Policy registry, risk register, audit schedule, board reporting, 12 frameworks." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">
        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-GRC-M · GP-#2815–#2824 · GP-NP-188</p>
          <h1 className="text-2xl font-bold">Governance, Risk & Compliance Hub</h1>
          <p className="text-white/40 text-sm mt-1">ISO 31000:2018 · NIST CSF 2.0 · ISO 27001:2022 · COSO ERM · OCEG GRC · Policy registry · Risk register · Audit schedule · Board reporting · 12 frameworks</p>
        </div>
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-indigo-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading GRC posture…</p>
          </div>
        ) : (
          <>
            {stats && (
              <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-11 gap-2 mb-8">
                {[
                  { label:"Policies",       value:stats.total_policies,     color:"text-white/30" },
                  { label:"Active",         value:stats.active_policies,    color:"text-emerald-400/60" },
                  { label:"Overdue Review", value:stats.overdue_reviews,    color:stats.overdue_reviews>0?"text-orange-400":"text-emerald-400" },
                  { label:"Total Risks",    value:stats.total_risks,        color:"text-white/20" },
                  { label:"Open Risks",     value:stats.open_risks,         color:stats.open_risks>0?"text-amber-400":"text-emerald-400" },
                  { label:"Critical Risks", value:stats.critical_risks,     color:stats.critical_risks>0?"text-red-400":"text-emerald-400" },
                  { label:"Avg Residual",   value:stats.avg_residual_risk,  color:riskColor(stats.avg_residual_risk) },
                  { label:"Sched Audits",   value:stats.scheduled_audits,   color:"text-sky-400/40" },
                  { label:"Avg Audit Score",value:stats.avg_audit_score,    color:stats.avg_audit_score>=80?"text-emerald-400":stats.avg_audit_score>=60?"text-amber-400":"text-red-400/40" },
                  { label:"Board Reports",  value:stats.board_reports,      color:"text-indigo-400/40" },
                  { label:"Frameworks",     value:stats.frameworks,         color:"text-white/10" },
                ].map(s=>(
                  <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-2.5 text-center">
                    <div className={`text-sm font-bold font-mono mb-0.5 ${s.color}`}>{s.value}</div>
                    <div className="text-[8px] text-white/15 uppercase tracking-wider font-mono leading-tight">{s.label}</div>
                  </div>
                ))}
              </div>
            )}
            <div className="flex gap-1 mb-5 border-b border-white/8 overflow-x-auto">
              {TABS.map(t=>(
                <button key={t} onClick={()=>setTab(t)}
                  className={`px-4 py-2 text-xs font-mono capitalize whitespace-nowrap transition-colors border-b-2 -mb-px ${tab===t?"border-indigo-400 text-indigo-400":"border-transparent text-white/40 hover:text-white/60"}`}>{t}</button>
              ))}
            </div>

            {/* Policies */}
            {tab==="policies" && (
              <div>
                <p className="text-sm text-white/40 mb-4">GRCMA · Policy Registry — {policies.length} policies ({policies.filter(p=>p.status==="active").length} active)</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Register Policy (GRCMA) — CRTA-Sealed</p>
                  <div className="grid sm:grid-cols-3 gap-2">
                    <input type="text" value={polForm.title} onChange={e=>setPolForm(p=>({...p,title:e.target.value}))}
                      placeholder="Policy title" className="col-span-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-indigo-400" />
                    <select value={polForm.category} onChange={e=>setPolForm(p=>({...p,category:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {POLICY_CATS.map(c=><option key={c} value={c}>{c}</option>)}
                    </select>
                    <input type="text" value={polForm.version} onChange={e=>setPolForm(p=>({...p,version:e.target.value}))}
                      placeholder="Version (e.g. 1.0)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={polForm.owner} onChange={e=>setPolForm(p=>({...p,owner:e.target.value}))}
                      placeholder="Owner (e.g. CISO)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-white/30 font-mono">Review months:</span>
                      <input type="number" value={polForm.review_months} onChange={e=>setPolForm(p=>({...p,review_months:e.target.value}))}
                        className="w-16 bg-white/5 border border-white/15 rounded-lg px-2 py-2 text-xs text-white font-mono focus:outline-none" />
                    </div>
                  </div>
                  <button onClick={addPolicy} disabled={!polForm.title}
                    className="py-2 px-5 bg-indigo-500/10 border border-indigo-500/25 text-indigo-400 text-xs font-mono rounded-lg hover:bg-indigo-500/15 transition-all disabled:opacity-50">
                    Register Policy (GRCMA) — CRTA-Sealed
                  </button>
                </div>
                <div className="grid sm:grid-cols-2 gap-2">
                  {policies.map(p=>(
                    <div key={p.policy_id} className={`border rounded-xl p-3 ${p.next_review&&new Date(p.next_review)<new Date()?"border-orange-500/15":"border-white/8"}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[9px] font-mono ${CAT_COLOR[p.category]??""}`}>{p.category}</span>
                        <span className="text-[8px] font-mono text-white/10">v{p.version}</span>
                        <span className={`text-[9px] font-mono ml-auto ${statusColor[p.status]}`}>{p.status}</span>
                      </div>
                      <p className="text-xs font-semibold text-white/60">{p.title}</p>
                      <div className="flex gap-3 text-[8px] font-mono text-white/10 mt-0.5">
                        {p.owner && <span>{p.owner}</span>}
                        <span>Review {fmt(p.next_review)}</span>
                        {p.next_review && new Date(p.next_review)<new Date() && <span className="text-orange-400/60">OVERDUE</span>}
                        {p.status==="active" && <button onClick={()=>archivePolicy(p.policy_id)}
                          className="ml-auto border border-white/8 text-white/15 px-1.5 py-0.5 rounded hover:text-white/30 transition-all">Archive</button>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Risks */}
            {tab==="risks" && (
              <div>
                <p className="text-sm text-white/40 mb-4">GRCMB · Risk Register — {risks.length} risks ({risks.filter(r=>r.status==="open").length} open)</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Register Risk (GRCMB) — CRTA-Sealed</p>
                  <div className="grid sm:grid-cols-3 gap-2">
                    <input type="text" value={riskForm.title} onChange={e=>setRiskForm(p=>({...p,title:e.target.value}))}
                      placeholder="Risk title" className="col-span-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-indigo-400" />
                    <select value={riskForm.category} onChange={e=>setRiskForm(p=>({...p,category:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {RISK_CATEGORIES.map(c=><option key={c} value={c}>{c}</option>)}
                    </select>
                    <input type="text" value={riskForm.owner} onChange={e=>setRiskForm(p=>({...p,owner:e.target.value}))}
                      placeholder="Risk owner" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <div className="col-span-full grid grid-cols-4 gap-2">
                      {[
                        { label:"Inherent (0-100)", key:"inherent" as const, max:100 },
                        { label:"Likelihood (1-5)", key:"likelihood" as const, max:5 },
                        { label:"Impact (1-5)",     key:"impact" as const, max:5 },
                        { label:"Residual (0-100)", key:"residual" as const, max:100 },
                      ].map(f=>(
                        <div key={f.key} className="flex flex-col gap-1">
                          <span className="text-[8px] font-mono text-white/15">{f.label}</span>
                          <input type="number" min={1} max={f.max} value={riskForm[f.key]}
                            onChange={e=>setRiskForm(p=>({...p,[f.key]:e.target.value}))}
                            className="bg-white/5 border border-white/15 rounded-lg px-2 py-2 text-xs text-white font-mono focus:outline-none text-center" />
                        </div>
                      ))}
                    </div>
                  </div>
                  <button onClick={addRisk} disabled={!riskForm.title}
                    className="py-2 px-5 bg-indigo-500/10 border border-indigo-500/25 text-indigo-400 text-xs font-mono rounded-lg hover:bg-indigo-500/15 transition-all disabled:opacity-50">
                    Register Risk (GRCMB) — CRTA-Sealed
                  </button>
                </div>
                <div className="space-y-2">
                  {risks.map(r=>(
                    <div key={r.risk_id} className={`border rounded-xl p-4 flex items-start gap-3 ${r.residual>=70?"border-red-500/20":r.residual>=50?"border-orange-500/15":"border-white/8"}`}>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <span className={`text-[9px] font-mono ${CAT_COLOR[r.category]??""}`}>{r.category}</span>
                          <span className="text-[9px] font-mono text-white/10">{r.status}</span>
                          {r.owner && <span className="text-[9px] font-mono text-white/10">{r.owner}</span>}
                        </div>
                        <p className="text-xs font-semibold text-white/60 mb-2">{r.title}</p>
                        <div className="flex gap-3 text-[8px] font-mono">
                          <span className="text-white/15">Inherent: <span className={riskColor(r.inherent)}>{r.inherent}</span></span>
                          <span className="text-white/15">L×I: <span className="text-white/25">{r.likelihood}×{r.impact}</span></span>
                          <span className="text-white/15">Residual: <span className={riskColor(r.residual)}>{r.residual}</span></span>
                        </div>
                        <div className="mt-2 bg-white/5 rounded-full h-1">
                          <div className="h-1 rounded-full" style={{width:`${r.residual}%`,backgroundColor:r.residual>=70?"#f87171":r.residual>=50?"#f97316":"#fbbf24"}} />
                        </div>
                      </div>
                      {r.status==="open" && (
                        <div className="flex flex-col gap-1 shrink-0">
                          <button onClick={()=>mitigateRisk(r.risk_id)}
                            className="text-[7px] font-mono border border-emerald-500/15 text-emerald-400/40 px-1.5 py-0.5 rounded hover:bg-emerald-500/8 transition-all">Mitigate</button>
                          <button onClick={()=>acceptRisk(r.risk_id)}
                            className="text-[7px] font-mono border border-white/10 text-white/20 px-1.5 py-0.5 rounded hover:bg-white/5 transition-all">Accept</button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Audits */}
            {tab==="audits" && (
              <div>
                <p className="text-sm text-white/40 mb-4">GRCMC · Audit Schedule — {audits.length} audits</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Schedule Audit (GRCMC) — CRTA-Sealed</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={auditForm.title} onChange={e=>setAuditForm(p=>({...p,title:e.target.value}))}
                      placeholder="Audit title" className="col-span-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-indigo-400" />
                    <select value={auditForm.framework} onChange={e=>setAuditForm(p=>({...p,framework:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {FRAMEWORKS.map(f=><option key={f} value={f}>{f}</option>)}
                    </select>
                    <input type="text" value={auditForm.auditor} onChange={e=>setAuditForm(p=>({...p,auditor:e.target.value}))}
                      placeholder="Auditor name" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={auditForm.scope} onChange={e=>setAuditForm(p=>({...p,scope:e.target.value}))}
                      placeholder="Scope" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="number" value={auditForm.total_controls} onChange={e=>setAuditForm(p=>({...p,total_controls:e.target.value}))}
                      placeholder="Total controls" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={addAudit} disabled={!auditForm.title}
                    className="py-2 px-5 bg-indigo-500/10 border border-indigo-500/25 text-indigo-400 text-xs font-mono rounded-lg hover:bg-indigo-500/15 transition-all disabled:opacity-50">
                    Schedule Audit (GRCMC) — CRTA-Sealed
                  </button>
                </div>
                <div className="space-y-2">
                  {audits.map(a=>(
                    <div key={a.audit_id} className={`border rounded-xl p-4 ${a.status==="scheduled"?"border-sky-500/15":a.status==="complete"?"border-white/8":"border-amber-500/10"}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[9px] font-mono text-indigo-400/50">{a.framework}</span>
                        <span className={`text-[9px] font-mono ml-auto ${auditStatusColor[a.status]}`}>{a.status}</span>
                        {a.score > 0 && <span className={`text-[9px] font-bold font-mono ${a.score>=80?"text-emerald-400":a.score>=60?"text-amber-400":"text-red-400"}`}>{a.score}%</span>}
                      </div>
                      <p className="text-xs font-semibold text-white/60">{a.title}</p>
                      <div className="flex gap-3 text-[8px] font-mono text-white/10 mt-0.5">
                        {a.auditor && <span>{a.auditor}</span>}
                        <span>{a.total_controls} controls</span>
                        {a.status==="complete" && <><span className="text-emerald-400/50">{a.passed} passed</span><span className="text-red-400/40">{a.failed} failed</span></>}
                        <span className="ml-auto">{a.status==="complete"?`Completed ${fmt(a.completed_at)}`:`Scheduled ${fmt(a.scheduled_at)}`}</span>
                      </div>
                      {a.total_controls > 0 && a.status==="complete" && (
                        <div className="mt-2 bg-white/5 rounded-full h-1">
                          <div className="h-1 rounded-full bg-emerald-400/40" style={{width:`${a.score}%`}} />
                        </div>
                      )}
                      {a.status==="scheduled" && a.total_controls > 0 && (
                        <button onClick={()=>completeAudit(a.audit_id,Math.round(a.total_controls*0.85),Math.round(a.total_controls*0.10),a.total_controls)}
                          className="mt-2 text-[7px] font-mono border border-emerald-500/15 text-emerald-400/40 px-2 py-0.5 rounded hover:bg-emerald-500/8 transition-all">
                          Complete (85% pass simulation)
                        </button>
                      )}
                    </div>
                  ))}
                  {audits.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No audits scheduled. Add one above.</div>}
                </div>
              </div>
            )}

            {/* Board Reports */}
            {tab==="board" && (
              <div>
                <div className="flex items-center gap-3 mb-4">
                  <p className="text-sm text-white/40">GRCMD · Board-Level Reports — {reports.length} reports</p>
                  <button onClick={generateReport} disabled={generating}
                    className="ml-auto py-1.5 px-4 bg-indigo-500/10 border border-indigo-500/25 text-indigo-400 text-xs font-mono rounded-lg hover:bg-indigo-500/15 transition-all disabled:opacity-50">
                    {generating?"Generating…":"Generate Report (GRCMD) — CRTA-Sealed"}
                  </button>
                </div>
                <div className="space-y-3">
                  {reports.map(r=>(
                    <div key={r.report_id} className="border border-white/8 rounded-xl p-5">
                      <div className="flex items-center gap-3 mb-3">
                        <p className="text-sm font-bold text-white/60">{r.period} — Board Risk Summary</p>
                        <span className="text-[8px] font-mono text-white/10 ml-auto">{fmt(r.generated_at)}</span>
                      </div>
                      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 mb-3">
                        {[
                          { label:"Risk Score",    value:r.risk_score,              color:riskColor(r.risk_score) },
                          { label:"Open Risks",    value:r.open_risks,              color:r.open_risks>5?"text-red-400":"text-amber-400/60" },
                          { label:"Critical",      value:r.critical_risks,          color:r.critical_risks>0?"text-red-400":"text-emerald-400" },
                          { label:"Policy Compl.", value:`${r.policy_compliance_pct}%`, color:"text-emerald-400/60" },
                          { label:"Audit Score",   value:`${r.audit_score}%`,       color:r.audit_score>=80?"text-emerald-400":r.audit_score>=60?"text-amber-400":"text-red-400/60" },
                        ].map(s=>(
                          <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-2 text-center">
                            <div className={`text-xs font-bold font-mono mb-0.5 ${s.color}`}>{s.value}</div>
                            <div className="text-[8px] text-white/10 font-mono">{s.label}</div>
                          </div>
                        ))}
                      </div>
                      <div className="space-y-1">
                        {((r.highlights??[]) as string[]).map((h:string,i:number)=>(
                          <p key={i} className="text-[9px] font-mono text-white/15">· {h}</p>
                        ))}
                      </div>
                    </div>
                  ))}
                  {reports.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No board reports. Generate one above.</div>}
                </div>
              </div>
            )}

            {/* Frameworks */}
            {tab==="frameworks" && (
              <div>
                <p className="text-sm text-white/40 mb-4">GRCME · Framework Catalog — {FRAMEWORKS.length} frameworks</p>
                <div className="grid sm:grid-cols-3 gap-2">
                  {FRAMEWORKS.map(f=>(
                    <div key={f} className="border border-white/8 bg-white/2 rounded-xl p-3 flex items-center gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-indigo-400/40 shrink-0" />
                      <span className="text-xs font-mono text-white/40">{f}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
