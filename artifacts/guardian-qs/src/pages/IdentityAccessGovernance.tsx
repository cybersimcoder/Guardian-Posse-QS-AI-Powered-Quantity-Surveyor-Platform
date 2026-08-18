/**
 * FAM-IDM — Identity & Access Governance Dashboard
 * GP-#2765–#2774 · GP-NP-183
 *
 * Role catalog, account registry, SOD violations, access certification campaigns,
 * access request workflow, orphan account finder.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface Stats { total_roles:number; privileged_roles:number; avg_role_risk:number; total_accounts:number; orphan_accounts:number; privileged_accounts:number; overdue_certs:number; sod_violations:number; critical_sod:number; active_campaigns:number; pending_requests:number; }
interface Role { role_id:string; role_name:string; category:string; risk:number; user_count:number; permissions:number; status:string; }
interface Account { account_id:string; email:string|null; display_name:string|null; department:string|null; account_type:string; is_privileged:boolean; is_orphan:boolean; status:string; certify_due:string|null; }
interface SodViolation { violation_id:string; email:string|null; role_a:string; role_b:string; reason:string|null; severity:string; status:string; detected_at:string; }
interface Campaign { cert_id:string; campaign_name:string; reviewer:string; total_accounts:number; certified:number; revoked:number; status:string; due_date:string|null; }
interface AccessReq { req_id:string; requester:string; target_email:string; role_requested:string; business_justification:string|null; risk_score:number; status:string; created_at:string; }
interface ConflictPair { role_a:string; role_b:string; reason:string; severity:string; }

const CAT_COLOR: Record<string,string> = { privileged:"text-red-400 border-red-500/20", functional:"text-sky-400/60 border-sky-500/15", security:"text-emerald-400/60 border-emerald-500/15", compliance:"text-indigo-400/60 border-indigo-500/15", technical:"text-amber-400/40 border-amber-500/10", external:"text-orange-400/50 border-orange-500/15" };
const SEV_COLOR: Record<string,string> = { critical:"text-red-400", high:"text-orange-400", medium:"text-amber-400/60", low:"text-white/20" };
const STATUS_COLOR: Record<string,string> = { open:"text-red-400", remediated:"text-emerald-400", accepted_risk:"text-white/20", escalated:"text-orange-400" };
const riskColor = (r:number) => r>=70?"text-red-400":r>=50?"text-orange-400":r>=30?"text-amber-400":"text-emerald-400";
const fmt = (iso:string|null) => iso ? new Date(iso).toLocaleDateString() : "—";
const ACCOUNT_TYPES = ["human","service","shared","orphan","external"];
const TABS = ["roles","accounts","sod","campaigns","requests"] as const;

export default function IdentityAccessGovernance() {
  const [stats, setStats] = useState<Stats|null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [violations, setViolations] = useState<SodViolation[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [requests, setRequests] = useState<AccessReq[]>([]);
  const [conflicts, setConflicts] = useState<ConflictPair[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<typeof TABS[number]>("roles");

  const [accForm, setAccForm] = useState({ email:"", display_name:"", department:"", account_type:"human", is_privileged:false, is_orphan:false });
  const [sodForm, setSodForm] = useState({ account_id:"", role_a:"", role_b:"", reason:"", severity:"high" });
  const [campForm, setCampForm] = useState({ campaign_name:"", reviewer:"", total_accounts:"", due_days:"30" });
  const [reqForm, setReqForm] = useState({ requester:"", target_email:"", role_requested:"", business_justification:"" });

  const load = useCallback(async () => {
    try {
      const [sd,rd,ad,vd,cd,rqd] = await Promise.all([
        fetch(`${BASE}/idm/stats`).then(r=>r.json()),
        fetch(`${BASE}/idm/roles`).then(r=>r.json()),
        fetch(`${BASE}/idm/accounts`).then(r=>r.json()),
        fetch(`${BASE}/idm/sod`).then(r=>r.json()),
        fetch(`${BASE}/idm/certifications`).then(r=>r.json()),
        fetch(`${BASE}/idm/requests`).then(r=>r.json()),
      ]);
      setStats(sd as Stats); setRoles((rd.roles??[]) as Role[]);
      setAccounts((ad.accounts??[]) as Account[]); setViolations((vd.violations??[]) as SodViolation[]);
      setConflicts((vd.known_conflicts??[]) as ConflictPair[]);
      setCampaigns((cd.campaigns??[]) as Campaign[]); setRequests((rqd.requests??[]) as AccessReq[]);
    } catch { /* non-fatal */ } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const addAccount = async () => {
    if (!accForm.email) return;
    await fetch(`${BASE}/idm/accounts`,{ method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(accForm) });
    setAccForm({ email:"", display_name:"", department:"", account_type:"human", is_privileged:false, is_orphan:false }); await load();
  };
  const patchAccount = async (id:string, status:string) => {
    await fetch(`${BASE}/idm/accounts/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({status}) });
    await load();
  };
  const addSod = async () => {
    if (!sodForm.role_a||!sodForm.role_b) return;
    await fetch(`${BASE}/idm/sod`,{ method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(sodForm) });
    await load();
  };
  const remediateSod = async (id:string) => {
    await fetch(`${BASE}/idm/sod/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({status:"remediated"}) });
    await load();
  };
  const addCampaign = async () => {
    if (!campForm.campaign_name||!campForm.reviewer) return;
    await fetch(`${BASE}/idm/certifications`,{ method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...campForm,total_accounts:Number(campForm.total_accounts||0),due_days:Number(campForm.due_days)}) });
    setCampForm(p=>({...p,campaign_name:"",reviewer:""})); await load();
  };
  const certifyCampaign = async (id:string, certified:number, revoked:number) => {
    await fetch(`${BASE}/idm/certifications/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({certified,revoked,status:"complete"}) });
    await load();
  };
  const addRequest = async () => {
    if (!reqForm.requester||!reqForm.target_email||!reqForm.role_requested) return;
    await fetch(`${BASE}/idm/requests`,{ method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(reqForm) });
    setReqForm({ requester:"", target_email:"", role_requested:"", business_justification:"" }); await load();
  };
  const reviewRequest = async (id:string, status:"approved"|"denied") => {
    await fetch(`${BASE}/idm/requests/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({status,reviewed_by:"IDG Governance Team"}) });
    await load();
  };

  return (
    <>
      <SiteMeta title="Identity & Access Governance · GP" description="FAM-IDM — NIST SP 800-63 + CMMC AC.L2 + ISO 27001 A.9: Role mining, SOD detection, access certifications, request workflow, orphan account finder." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">
        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-IDM · GP-#2765–#2774 · GP-NP-183</p>
          <h1 className="text-2xl font-bold">Identity & Access Governance</h1>
          <p className="text-white/40 text-sm mt-1">NIST SP 800-63 · CMMC AC.L2 · ISO 27001 A.9 · IEC 62443-3-3 · Role mining · SOD detection · Access certifications · Request workflow · Orphan account finder · Privileged access vault</p>
        </div>
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-violet-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading identity posture…</p>
          </div>
        ) : (
          <>
            {stats && (
              <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-11 gap-2 mb-8">
                {[
                  { label:"Total Roles",     value:stats.total_roles,          color:"text-white/30" },
                  { label:"Privileged Roles",value:stats.privileged_roles,     color:"text-red-400/60" },
                  { label:"Avg Risk",        value:stats.avg_role_risk,        color:riskColor(stats.avg_role_risk) },
                  { label:"Accounts",        value:stats.total_accounts,       color:"text-white/20" },
                  { label:"Orphans",         value:stats.orphan_accounts,      color:stats.orphan_accounts>0?"text-red-400":"text-emerald-400" },
                  { label:"Priv. Accts",     value:stats.privileged_accounts,  color:"text-orange-400/60" },
                  { label:"Overdue Certs",   value:stats.overdue_certs,        color:stats.overdue_certs>0?"text-orange-400":"text-emerald-400" },
                  { label:"SOD Violations",  value:stats.sod_violations,       color:stats.sod_violations>0?"text-red-400":"text-emerald-400" },
                  { label:"Critical SOD",    value:stats.critical_sod,         color:stats.critical_sod>0?"text-red-400":"text-emerald-400" },
                  { label:"Campaigns",       value:stats.active_campaigns,     color:"text-indigo-400/60" },
                  { label:"Pending Reqs",    value:stats.pending_requests,     color:stats.pending_requests>0?"text-amber-400":"text-emerald-400" },
                ].map(s=>(
                  <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-2.5 text-center">
                    <div className={`text-sm font-bold font-mono mb-0.5 ${s.color}`}>{s.value}</div>
                    <div className="text-[8px] text-white/15 uppercase tracking-wider font-mono leading-tight">{s.label}</div>
                  </div>
                ))}
              </div>
            )}
            {stats && (stats.orphan_accounts > 0 || stats.critical_sod > 0) && (
              <div className="border border-red-500/25 bg-red-500/5 rounded-xl p-3 mb-5">
                <p className="text-xs font-bold text-red-400">⚠ Identity risk detected:
                  {stats.orphan_accounts > 0 && ` ${stats.orphan_accounts} orphan account(s)`}
                  {stats.critical_sod > 0 && ` · ${stats.critical_sod} critical SOD violation(s)`}
                  — action required
                </p>
              </div>
            )}
            <div className="flex gap-1 mb-5 border-b border-white/8 overflow-x-auto">
              {TABS.map(t=>(
                <button key={t} onClick={()=>setTab(t)}
                  className={`px-4 py-2 text-xs font-mono capitalize whitespace-nowrap transition-colors border-b-2 -mb-px ${tab===t?"border-violet-400 text-violet-400":"border-transparent text-white/40 hover:text-white/60"}`}>{t.replace("_"," ")}</button>
              ))}
            </div>

            {/* Roles */}
            {tab==="roles" && (
              <div>
                <p className="text-sm text-white/40 mb-4">IDMA · Role Catalog — {roles.length} roles</p>
                <div className="grid sm:grid-cols-2 gap-2">
                  {roles.map(r=>(
                    <div key={r.role_id} className={`border rounded-xl p-4 ${r.category==="privileged"?"border-red-500/15":"border-white/8"}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${CAT_COLOR[r.category]??""}`}>{r.category}</span>
                        <span className={`text-[9px] font-bold font-mono ml-auto ${riskColor(r.risk)}`}>Risk {r.risk}</span>
                      </div>
                      <p className="text-xs font-mono font-semibold text-white/60">{r.role_name}</p>
                      <div className="flex gap-3 text-[8px] font-mono text-white/15 mt-0.5">
                        <span>{r.user_count} users</span>
                        <span>{r.permissions} permissions</span>
                      </div>
                      <div className="mt-2 bg-white/5 rounded-full h-1">
                        <div className="h-1 rounded-full" style={{width:`${r.risk}%`,backgroundColor:r.risk>=70?"#f87171":r.risk>=50?"#f97316":"#fbbf24"}} />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-5 border border-white/8 bg-white/2 rounded-xl p-4">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">Known SOD Conflict Pairs (IDMC)</p>
                  <div className="space-y-1.5">
                    {conflicts.map((c,i)=>(
                      <div key={i} className="flex items-center gap-2 text-xs">
                        <span className="font-mono text-red-400/50">{c.role_a}</span>
                        <span className="text-white/10">+</span>
                        <span className="font-mono text-red-400/50">{c.role_b}</span>
                        <span className={`text-[8px] font-mono ml-auto ${SEV_COLOR[c.severity]}`}>{c.severity}</span>
                        <span className="text-[8px] text-white/15 max-w-[200px] truncate">{c.reason}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Accounts */}
            {tab==="accounts" && (
              <div>
                <p className="text-sm text-white/40 mb-4">IDMB · Account Registry — {accounts.length} accounts ({accounts.filter(a=>a.is_orphan).length} orphans)</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Provision Account (IDMB) — CRTA-Sealed</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={accForm.email} onChange={e=>setAccForm(p=>({...p,email:e.target.value}))}
                      placeholder="Email address" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-violet-400" />
                    <input type="text" value={accForm.display_name} onChange={e=>setAccForm(p=>({...p,display_name:e.target.value}))}
                      placeholder="Display name" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={accForm.department} onChange={e=>setAccForm(p=>({...p,department:e.target.value}))}
                      placeholder="Department" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <select value={accForm.account_type} onChange={e=>setAccForm(p=>({...p,account_type:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {ACCOUNT_TYPES.map(t=><option key={t} value={t}>{t}</option>)}
                    </select>
                    <label className="flex items-center gap-2 text-xs text-white/40 cursor-pointer">
                      <input type="checkbox" checked={accForm.is_privileged} onChange={e=>setAccForm(p=>({...p,is_privileged:e.target.checked}))} className="accent-violet-400" />Privileged account
                    </label>
                    <label className="flex items-center gap-2 text-xs text-white/40 cursor-pointer">
                      <input type="checkbox" checked={accForm.is_orphan} onChange={e=>setAccForm(p=>({...p,is_orphan:e.target.checked}))} className="accent-red-400" />Orphan (no owner)
                    </label>
                  </div>
                  <button onClick={addAccount} disabled={!accForm.email}
                    className="py-2 px-5 bg-violet-500/10 border border-violet-500/25 text-violet-400 text-xs font-mono rounded-lg hover:bg-violet-500/15 transition-all disabled:opacity-50">
                    Provision Account (IDMB) — CRTA-Sealed
                  </button>
                </div>
                <div className="space-y-2">
                  {accounts.map(a=>(
                    <div key={a.account_id} className={`border rounded-xl p-3 flex items-center gap-3 ${a.is_orphan?"border-red-500/25":a.is_privileged?"border-orange-500/15":"border-white/8"}`}>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="text-[9px] font-mono text-violet-400/40">{a.account_type}</span>
                          {a.is_privileged && <span className="text-[9px] font-mono text-orange-400/50">PRIVILEGED</span>}
                          {a.is_orphan && <span className="text-[9px] font-mono text-red-400 border border-red-500/20 px-1 py-0.5 rounded">ORPHAN</span>}
                          {a.certify_due && <span className={`text-[8px] font-mono ml-auto ${new Date(a.certify_due)<new Date()?"text-orange-400":"text-white/10"}`}>Cert due {fmt(a.certify_due)}</span>}
                        </div>
                        <p className="text-xs font-mono text-white/60">{a.email ?? a.display_name ?? a.account_id}</p>
                        {a.department && <p className="text-[9px] text-white/15">{a.department}</p>}
                      </div>
                      {a.status==="active" && <button onClick={()=>patchAccount(a.account_id,"disabled")}
                        className="shrink-0 text-[7px] font-mono border border-red-500/15 text-red-400/40 px-1.5 py-0.5 rounded hover:bg-red-500/8 transition-all">Disable</button>}
                    </div>
                  ))}
                  {accounts.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No accounts provisioned. Add one above.</div>}
                </div>
              </div>
            )}

            {/* SOD */}
            {tab==="sod" && (
              <div>
                <p className="text-sm text-white/40 mb-4">IDMC · SOD Violations — {violations.length} violations ({violations.filter(v=>v.status==="open").length} open)</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Log SOD Violation (IDMC) — CRTA-Sealed</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <select value={sodForm.account_id} onChange={e=>setSodForm(p=>({...p,account_id:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">Account (optional)</option>
                      {accounts.map(a=><option key={a.account_id} value={a.account_id}>{a.email??a.account_id}</option>)}
                    </select>
                    <select value={sodForm.severity} onChange={e=>setSodForm(p=>({...p,severity:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {["low","medium","high","critical"].map(s=><option key={s} value={s}>{s}</option>)}
                    </select>
                    <input type="text" value={sodForm.role_a} onChange={e=>setSodForm(p=>({...p,role_a:e.target.value}))}
                      placeholder="Role A (e.g. finance_manager)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-violet-400" />
                    <input type="text" value={sodForm.role_b} onChange={e=>setSodForm(p=>({...p,role_b:e.target.value}))}
                      placeholder="Role B (e.g. admin)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={sodForm.reason} onChange={e=>setSodForm(p=>({...p,reason:e.target.value}))}
                      placeholder="Reason" className="col-span-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={addSod} disabled={!sodForm.role_a||!sodForm.role_b}
                    className="py-2 px-5 bg-violet-500/10 border border-violet-500/25 text-violet-400 text-xs font-mono rounded-lg hover:bg-violet-500/15 transition-all disabled:opacity-50">
                    Log SOD Violation (IDMC) — CRTA-Sealed
                  </button>
                </div>
                <div className="space-y-2">
                  {violations.map(v=>(
                    <div key={v.violation_id} className={`border rounded-xl p-4 flex items-start gap-3 ${v.status==="open"?(v.severity==="critical"?"border-red-500/25":"border-orange-500/15"):"border-white/8"}`}>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`text-[9px] font-mono ${SEV_COLOR[v.severity]}`}>{v.severity}</span>
                          <span className={`text-[9px] font-mono ${STATUS_COLOR[v.status]}`}>{v.status}</span>
                          {v.email && <span className="text-[9px] font-mono text-white/15">{v.email}</span>}
                        </div>
                        <p className="text-xs font-mono font-semibold text-white/60">{v.role_a} + {v.role_b}</p>
                        {v.reason && <p className="text-[9px] text-white/20 mt-0.5">{v.reason}</p>}
                      </div>
                      {v.status==="open" && <button onClick={()=>remediateSod(v.violation_id)}
                        className="shrink-0 text-[7px] font-mono border border-emerald-500/15 text-emerald-400/40 px-1.5 py-0.5 rounded hover:bg-emerald-500/8 transition-all">Remediate</button>}
                    </div>
                  ))}
                  {violations.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No SOD violations detected. Log one above.</div>}
                </div>
              </div>
            )}

            {/* Campaigns */}
            {tab==="campaigns" && (
              <div>
                <p className="text-sm text-white/40 mb-4">IDMD · Access Certification Campaigns — {campaigns.length} campaigns</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Create Campaign (IDMD) — CRTA-Sealed</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={campForm.campaign_name} onChange={e=>setCampForm(p=>({...p,campaign_name:e.target.value}))}
                      placeholder="Campaign name (e.g. Q3 2026 Access Review)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-violet-400" />
                    <input type="text" value={campForm.reviewer} onChange={e=>setCampForm(p=>({...p,reviewer:e.target.value}))}
                      placeholder="Reviewer name/email" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="number" value={campForm.total_accounts} onChange={e=>setCampForm(p=>({...p,total_accounts:e.target.value}))}
                      placeholder="Total accounts to certify" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="number" value={campForm.due_days} onChange={e=>setCampForm(p=>({...p,due_days:e.target.value}))}
                      placeholder="Due in days (default 30)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={addCampaign} disabled={!campForm.campaign_name||!campForm.reviewer}
                    className="py-2 px-5 bg-violet-500/10 border border-violet-500/25 text-violet-400 text-xs font-mono rounded-lg hover:bg-violet-500/15 transition-all disabled:opacity-50">
                    Create Campaign (IDMD) — CRTA-Sealed
                  </button>
                </div>
                <div className="space-y-2">
                  {campaigns.map(c=>(
                    <div key={c.cert_id} className={`border rounded-xl p-4 ${c.status==="active"?"border-violet-500/15":"border-white/8"}`}>
                      <div className="flex items-center gap-2 mb-2">
                        <p className="text-xs font-bold text-white/60 flex-1">{c.campaign_name}</p>
                        <span className={`text-[9px] font-mono ${c.status==="active"?"text-violet-400":"c.status"==="complete"?"text-emerald-400":"text-white/20"}`}>{c.status}</span>
                        {c.due_date && <span className="text-[8px] font-mono text-white/10">Due {fmt(c.due_date)}</span>}
                      </div>
                      <div className="flex gap-4 text-[9px] font-mono">
                        <span className="text-white/20">Reviewer: {c.reviewer}</span>
                        <span className="text-white/15">{c.total_accounts} total</span>
                        <span className="text-emerald-400/50">{c.certified} certified</span>
                        <span className="text-red-400/40">{c.revoked} revoked</span>
                      </div>
                      {c.total_accounts > 0 && (
                        <div className="mt-2 bg-white/5 rounded-full h-1">
                          <div className="h-1 rounded-full bg-emerald-400/40" style={{width:`${Math.round((c.certified+c.revoked)/c.total_accounts*100)}%`}} />
                        </div>
                      )}
                      {c.status==="active" && (
                        <button onClick={()=>certifyCampaign(c.cert_id,c.total_accounts,0)}
                          className="mt-2 text-[7px] font-mono border border-emerald-500/15 text-emerald-400/40 px-2 py-0.5 rounded hover:bg-emerald-500/8 transition-all">
                          Complete (certify all)
                        </button>
                      )}
                    </div>
                  ))}
                  {campaigns.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No campaigns. Create one above.</div>}
                </div>
              </div>
            )}

            {/* Requests */}
            {tab==="requests" && (
              <div>
                <p className="text-sm text-white/40 mb-4">IDME · Access Request Workflow — {requests.length} requests ({requests.filter(r=>r.status==="pending").length} pending)</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Submit Access Request (IDME) — Auto-Risk-Scored</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={reqForm.requester} onChange={e=>setReqForm(p=>({...p,requester:e.target.value}))}
                      placeholder="Requester name" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-violet-400" />
                    <input type="text" value={reqForm.target_email} onChange={e=>setReqForm(p=>({...p,target_email:e.target.value}))}
                      placeholder="Target user email" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <select value={reqForm.role_requested} onChange={e=>setReqForm(p=>({...p,role_requested:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">Select role…</option>
                      {roles.map(r=><option key={r.role_id} value={r.role_name}>{r.role_name} (risk {r.risk})</option>)}
                    </select>
                    <input type="text" value={reqForm.business_justification} onChange={e=>setReqForm(p=>({...p,business_justification:e.target.value}))}
                      placeholder="Business justification" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={addRequest} disabled={!reqForm.requester||!reqForm.target_email||!reqForm.role_requested}
                    className="py-2 px-5 bg-violet-500/10 border border-violet-500/25 text-violet-400 text-xs font-mono rounded-lg hover:bg-violet-500/15 transition-all disabled:opacity-50">
                    Submit Request (IDME) — Auto-approve if risk &lt;40
                  </button>
                </div>
                <div className="space-y-2">
                  {requests.map(r=>(
                    <div key={r.req_id} className={`border rounded-xl p-3 flex items-center gap-3 ${r.status==="pending"?"border-amber-500/15":"border-white/8"}`}>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="text-[9px] font-mono text-violet-400/50">{r.role_requested}</span>
                          <span className={`text-[9px] font-mono ${riskColor(r.risk_score)}`}>Risk {r.risk_score}</span>
                          <span className={`text-[9px] font-mono ml-auto ${r.status==="pending"?"text-amber-400":r.status==="approved"?"text-emerald-400":"text-red-400/40"}`}>{r.status}</span>
                        </div>
                        <p className="text-xs text-white/40">{r.requester} → {r.target_email}</p>
                        {r.business_justification && <p className="text-[8px] text-white/15 mt-0.5">{r.business_justification}</p>}
                      </div>
                      {r.status==="pending" && (
                        <div className="flex gap-1 shrink-0">
                          <button onClick={()=>reviewRequest(r.req_id,"approved")}
                            className="text-[7px] font-mono border border-emerald-500/15 text-emerald-400/40 px-1.5 py-0.5 rounded hover:bg-emerald-500/8 transition-all">Approve</button>
                          <button onClick={()=>reviewRequest(r.req_id,"denied")}
                            className="text-[7px] font-mono border border-red-500/15 text-red-400/40 px-1.5 py-0.5 rounded hover:bg-red-500/8 transition-all">Deny</button>
                        </div>
                      )}
                    </div>
                  ))}
                  {requests.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No access requests. Submit one above.</div>}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
